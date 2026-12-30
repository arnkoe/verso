<?php
// Receives bug reports and suggestions sent from the Verso app (About panel)
// and messages from the website contact form (home page), and forwards
// them by e-mail. Deployed with the website on versoprojection.app.
//
// Request: POST multipart/form-data with
//   kind        "bug", "idea" or "question" (website contact form)
//   message     free text, required
//   email       optional, used as Reply-To
//   version     app version, platform: OS name ("Website" from the contact
//               form), lang: interface language
//   attachments[]  up to 5 files: images (PNG, JPEG, WebP), PDF, text, XML,
//               JSON, Verso files (.vsongs, .vbible) or ZIP
//   website     honeypot, must stay empty
// Response: JSON {"ok": true} or {"ok": false, "error": "<code>"}.

declare(strict_types=1);

const FEEDBACK_TO      = 'verso@akurba.com';
const FEEDBACK_FROM    = 'verso@akurba.com';
const MAX_MESSAGE      = 5000;
const MAX_FILES        = 5;
const MAX_FILE_BYTES   = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES  = 20 * 1024 * 1024;
const MAX_PER_IP_HOUR  = 5;
const MAX_PER_DAY      = 100;

// A PHP notice printed before the JSON would make a sent message look failed.
ini_set('display_errors', '0');

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Cache-Control: no-store');

function reply(int $status, ?string $error = null): never {
    http_response_code($status);
    echo json_encode($error === null ? ['ok' => true] : ['ok' => false, 'error' => $error]);
    exit;
}

function field(string $name, int $max): string {
    $value = $_POST[$name] ?? '';
    if (!is_string($value)) return '';
    $value = trim(str_replace("\r\n", "\n", $value));
    return mb_substr($value, 0, $max);
}

// One line of metadata: no control characters, so nothing can leak into headers.
function oneLine(string $value): string {
    return trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $value) ?? '');
}

// Keeps request timestamps in files under the system temp directory. Returns
// false when the limit is reached; the request is not counted then.
function withinLimit(string $key, int $max, int $window): bool {
    $dir = sys_get_temp_dir() . '/verso-feedback';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) return true;
    $file = $dir . '/' . hash('sha256', $key);
    $handle = @fopen($file, 'c+');
    if ($handle === false) return true;
    flock($handle, LOCK_EX);
    $now = time();
    $stamps = array_filter(
        array_map('intval', explode(',', (string) stream_get_contents($handle))),
        fn (int $t) => $t > $now - $window
    );
    $allowed = count($stamps) < $max;
    if ($allowed) $stamps[] = $now;
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, implode(',', $stamps));
    flock($handle, LOCK_UN);
    fclose($handle);
    return $allowed;
}

// Accepted extensions: the content types the file may be detected as (null: any
// text), and the type announced in the e-mail. Same list as _FEEDBACK_EXTS in
// about.js. Text is only checked not to be binary: a log with commas is detected
// as CSV, a pasted e-mail as message/rfc822, and so on.
const ATTACHMENT_TYPES = [
    'png'    => [['image/png'], 'image/png'],
    'jpg'    => [['image/jpeg'], 'image/jpeg'],
    'jpeg'   => [['image/jpeg'], 'image/jpeg'],
    'webp'   => [['image/webp'], 'image/webp'],
    'pdf'    => [['application/pdf'], 'application/pdf'],
    'zip'    => [['application/zip', 'application/x-zip-compressed'], 'application/zip'],
    'txt'    => [null, 'text/plain'],
    'log'    => [null, 'text/plain'],
    'xml'    => [null, 'application/xml'],
    'json'   => [null, 'application/json'],
    'vsongs' => [null, 'application/json'],
    'vbible' => [null, 'application/json'],
];

// No NUL byte, except in UTF-16 text, which starts with a byte order mark.
function isText(string $path): bool {
    $data = (string) file_get_contents($path);
    return !str_contains($data, "\0") || in_array(substr($data, 0, 2), ["\xFF\xFE", "\xFE\xFF"], true);
}

// Uploaded files as a flat list, whether PHP received one or several.
function uploadedFiles(string $field): array {
    $raw = $_FILES[$field] ?? null;
    if (!is_array($raw) || !isset($raw['name'])) return [];
    if (!is_array($raw['name'])) return [$raw];
    $files = [];
    foreach (array_keys($raw['name']) as $i) {
        $file = [];
        foreach ($raw as $key => $values) $file[$key] = is_array($values) ? ($values[$i] ?? null) : null;
        $files[] = $file;
    }
    return $files;
}

// ASCII file name safe for a MIME header, keeping the extension.
function safeName(string $name, string $ext, int $index): string {
    $base = pathinfo($name, PATHINFO_FILENAME);
    $base = trim((string) preg_replace('/[^A-Za-z0-9._-]+/', '_', (string) iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $base)), '._');
    if ($base === '') $base = 'attachment-' . ($index + 1);
    return substr($base, 0, 60) . '.' . $ext;
}

function encodeHeader(string $text): string {
    return mb_encode_mimeheader($text, 'UTF-8', 'B', "\r\n");
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') reply(204);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') reply(405, 'method');

// Bots fill every field; pretend it worked so they do not retry.
if (field('website', 200) !== '') reply(200);

$kind = match (field('kind', 10)) { 'idea' => 'idea', 'question' => 'question', default => 'bug' };
$message = field('message', MAX_MESSAGE);
if ($message === '') reply(400, 'empty');

$email = oneLine(field('email', 254));
if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL) === false) reply(400, 'email');

$version  = oneLine(field('version', 32));
$platform = oneLine(field('platform', 64));
$lang     = field('lang', 5) === 'fr' ? 'fr' : 'en';

$uploads = array_values(array_filter(uploadedFiles('attachments'), fn ($f) => ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE));
if (count($uploads) > MAX_FILES) reply(400, 'count');
$attachments = [];
$total = 0;
$finfo = new finfo(FILEINFO_MIME_TYPE);
foreach ($uploads as $i => $upload) {
    if ($upload['error'] === UPLOAD_ERR_INI_SIZE || $upload['error'] === UPLOAD_ERR_FORM_SIZE
        || $upload['size'] > MAX_FILE_BYTES) reply(413, 'too_large');
    if ($upload['error'] !== UPLOAD_ERR_OK || $upload['size'] <= 0 || !is_uploaded_file($upload['tmp_name'])) reply(400, 'upload');
    $total += $upload['size'];
    if ($total > MAX_TOTAL_BYTES) reply(413, 'too_large');
    $ext = strtolower(pathinfo((string) $upload['name'], PATHINFO_EXTENSION));
    if (!isset(ATTACHMENT_TYPES[$ext])) reply(415, 'type');
    $types = ATTACHMENT_TYPES[$ext][0];
    $valid = $types === null
        ? isText($upload['tmp_name'])
        : in_array($finfo->file($upload['tmp_name']), $types, true);
    if (!$valid) reply(415, 'type');
    $attachments[] = [
        'mime' => ATTACHMENT_TYPES[$ext][1],
        'name' => safeName((string) $upload['name'], $ext, $i),
        'utf8' => rawurlencode(oneLine(str_replace(['/', '\\', '"'], '_', basename((string) $upload['name'])))),
        'size' => (int) $upload['size'],
        'data' => (string) file_get_contents($upload['tmp_name']),
    ];
}

$ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
// The address first: once blocked, it must not use up the daily limit of everyone.
if (!withinLimit('ip:' . $ip, MAX_PER_IP_HOUR, 3600) || !withinLimit('day', MAX_PER_DAY, 86400)) {
    reply(429, 'rate');
}

$label = ['bug' => 'Bug', 'idea' => 'Suggestion', 'question' => 'Question'][$kind];
$summary = oneLine(mb_substr(strtok($message, "\n") ?: $message, 0, 60));
$subject = "[Verso] $label: $summary";

$body = $message . "\n\n-- \n"
    . 'Type: ' . $label . "\n"
    . 'Version: ' . ($version !== '' ? $version : '?') . "\n"
    . 'System: ' . ($platform !== '' ? $platform : '?') . "\n"
    . 'Language: ' . $lang . "\n"
    . 'Reply to: ' . ($email !== '' ? $email : '(none)') . "\n"
    . 'Attachments: ' . (count($attachments) ? implode(', ', array_map(
        fn ($a) => $a['name'] . ' (' . max(1, (int) round($a['size'] / 1024)) . ' KB)', $attachments)) : '(none)') . "\n"
    . 'Sent: ' . gmdate('Y-m-d H:i') . " UTC\n";

$headers = [
    'From: ' . encodeHeader('Verso') . ' <' . FEEDBACK_FROM . '>',
    'MIME-Version: 1.0',
];
if ($email !== '') $headers[] = 'Reply-To: ' . $email;

if (!$attachments) {
    $headers[] = 'Content-Type: text/plain; charset=UTF-8';
    $headers[] = 'Content-Transfer-Encoding: base64';
    $content = chunk_split(base64_encode($body));
} else {
    $boundary = 'verso-' . bin2hex(random_bytes(12));
    $headers[] = 'Content-Type: multipart/mixed; boundary="' . $boundary . '"';
    $content = "--$boundary\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($body));
    foreach ($attachments as $a) {
        $content .= "--$boundary\r\n"
            . "Content-Type: {$a['mime']}; name=\"{$a['name']}\"\r\n"
            . "Content-Disposition: attachment; filename=\"{$a['name']}\"; filename*=UTF-8''{$a['utf8']}\r\n"
            . "Content-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($a['data']));
    }
    $content .= "--$boundary--\r\n";
}

$sent = mail(FEEDBACK_TO, encodeHeader($subject), $content, implode("\r\n", $headers), '-f' . FEEDBACK_FROM);
reply($sent ? 200 : 500, $sent ? null : 'mail');
