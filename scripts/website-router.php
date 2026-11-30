<?php
// Router for PHP's built-in server, doing what website/.htaccess does on
// Apache: /guide.html runs guide.php, _partials/ is not served and the old
// contact page redirects to the home page's form.
//   php -S 127.0.0.1:4180 -t website scripts/website-router.php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/_partials/')) {
    http_response_code(403);
    return true;
}
if (preg_match('#^/(fr/)?contact\.html$#', $path, $m)) {
    header('Location: /' . $m[1] . '#contact', true, 301);
    return true;
}
if (preg_match('#^(/.+)\.html$#', $path, $m)) {
    $file = $_SERVER['DOCUMENT_ROOT'] . $m[1] . '.php';
    if (is_file($file)) {
        require $file;
        return true;
    }
}
return false;
