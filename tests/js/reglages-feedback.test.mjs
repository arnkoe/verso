// website/feedback.php, servi en local par `php -S` : rien n'est envoyé, les messages
// sont écrits dans un dossier temporaire. Ignoré si PHP n'est pas installé, et sous
// Windows : le faux sendmail est un script sh et le dossier temporaire passe par TMPDIR.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skip = process.platform === 'win32' ? 'faux sendmail en sh, Unix seulement'
  : spawnSync('php', ['-v']).status === 0 ? false : 'PHP absent';
const website = fileURLToPath(new URL('../../website', import.meta.url));
const MB = 1024 * 1024;
let dir, php, url;

before(async () => {
  if (skip) return;
  dir = mkdtempSync(join(tmpdir(), 'verso-feedback-test-'));
  const sendmail = join(dir, 'sendmail.sh');
  writeFileSync(sendmail, `#!/bin/sh\nprintf '%s\\n' "$@" > "${dir}/args"\ncat > "${dir}/mail"\n`);
  chmodSync(sendmail, 0o755);
  const port = await new Promise(resolve => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
  url = `http://127.0.0.1:${port}/feedback.php`;
  // Limites d'envoi au moins égales à celles du script ; mémoire par défaut de PHP.
  php = spawn('php', ['-d', `sendmail_path=${sendmail}`, '-d', 'upload_max_filesize=11M', '-d', 'post_max_size=60M',
    '-d', 'max_file_uploads=20', '-d', 'memory_limit=128M', '-d', 'display_errors=1', '-S', `127.0.0.1:${port}`, '-t', website],
  { env: { ...process.env, TMPDIR: dir }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { await fetch(url); return; } catch { await new Promise(r => setTimeout(r, 50)); }
  }
  throw new Error('php -S ne répond pas');
});
after(() => { php?.kill(); if (dir) rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => {
  if (skip) return;
  for (const name of ['mail', 'args', 'verso-feedback']) rmSync(join(dir, name), { recursive: true, force: true });
});

async function send(fields = {}, files = [], fileField = 'attachments[]') {
  const form = new FormData();
  for (const [key, value] of Object.entries({ kind: 'bug', message: 'Bonjour', ...fields })) form.append(key, value);
  for (const [name, content] of files) form.append(fileField, new Blob([content]), name);
  const res = await fetch(url, { method: 'POST', body: form });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { assert.fail(`réponse illisible (${res.status}) : ${text.slice(0, 300)}`); }
  return { status: res.status, ...data };
}
const mailed = () => existsSync(join(dir, 'mail'));
// Message reçu : en-têtes, et parties décodées.
function mail() {
  const raw = readFileSync(join(dir, 'mail'), 'latin1').replace(/\r\n/g, '\n');
  const [head, ...rest] = raw.split('\n\n');
  const headers = head.split('\n');
  const boundary = /boundary="([^"]+)"/.exec(head)?.[1];
  const decode = b64 => Buffer.from(b64.replace(/\s/g, ''), 'base64');
  const body = rest.join('\n\n');
  if (!boundary) return { headers, body: decode(body).toString(), parts: [] };
  const parts = body.split(`--${boundary}`).slice(1, -1).map(part => {
    const i = part.indexOf('\n\n');
    return { head: part.slice(0, i), data: decode(part.slice(i)) };
  });
  return { headers, body: parts[0].data.toString(), parts: parts.slice(1) };
}
const subject = headers => {
  const start = headers.findIndex(h => h.startsWith('Subject: '));
  let text = headers[start].slice(9);
  for (let i = start + 1; headers[i]?.startsWith(' '); i++) text += headers[i];
  return text.replace(/\?=\s+=\?UTF-8\?B\?/g, '\0').split('\0')
    .map(s => s.replace(/=\?UTF-8\?B\?([^?]*)(\?=)?/g, (_, b) => Buffer.from(b, 'base64').toString())).join('');
};

test('message simple, tous les champs', { skip }, async () => {
  const res = await send({ kind: 'idea', message: 'Une idée\r\nseconde ligne', email: 'moi@exemple.fr', version: '1.2.3', platform: 'macOS', lang: 'fr' });
  assert.deepEqual(res, { status: 200, ok: true });
  const { headers, body } = mail();
  assert.equal(subject(headers), '[Verso] Suggestion: Une idée');
  assert.ok(headers.includes('Reply-To: moi@exemple.fr'));
  assert.ok(headers.includes('To: verso@akurba.com'));
  assert.match(body, /^Une idée\nseconde ligne\n\n-- \nType: Suggestion\nVersion: 1\.2\.3\nSystem: macOS\nLanguage: fr\nReply to: moi@exemple\.fr\nAttachments: \(none\)\nSent: /);
});

test('méthodes, champs vides ou invalides', { skip }, async () => {
  assert.equal((await fetch(url)).status, 405);
  const options = await fetch(url, { method: 'OPTIONS' });
  assert.equal(options.status, 204);
  assert.equal(options.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await send({ message: ' \n ' }), { status: 400, ok: false, error: 'empty' });
  assert.deepEqual(await send({ email: 'pas une adresse' }), { status: 400, ok: false, error: 'email' });
  assert.equal(mailed(), false);
  await send({ kind: 'autre', version: '', platform: '', lang: 'xx' });
  assert.match(mail().body, /Type: Bug\nVersion: \?\nSystem: \?\nLanguage: en\nReply to: \(none\)/);
});

test('champs envoyés en tableau', { skip }, async () => {
  const form = new FormData();
  form.append('message[]', 'x');
  form.append('email[a]', 'x');
  const res = await fetch(url, { method: 'POST', body: form });
  assert.deepEqual(await res.json(), { ok: false, error: 'empty' });
});

test('piège à robots : réponse ok, rien envoyé', { skip }, async () => {
  assert.deepEqual(await send({ website: 'http://spam' }), { status: 200, ok: true });
  assert.equal(mailed(), false);
});

test("injection d'en-têtes", { skip }, async () => {
  for (const email of ['a@b.fr\r\nBcc: x@y.fr', 'a@b.fr\nBcc: x@y.fr', 'a@b.fr%0ABcc: x@y.fr', '"a\r\nBcc: x@y.fr"@b.fr']) {
    assert.equal((await send({ email })).error, 'email', email);
  }
  const res = await send({ message: 'Titre\rBcc: x@y.fr\r\nBcc: x@y.fr', version: '1\r\nBcc: x@y.fr', platform: 'x\nBcc: x@y.fr' },
    [['a"\r\nBcc: x@y.fr.txt', 'texte']]);
  assert.equal(res.ok, true);
  const { headers, parts } = mail();
  assert.equal([...headers, ...parts.flatMap(p => p.head.split('\n'))].filter(h => /^\s*bcc/i.test(h)).length, 0);
});

test('message trop long coupé, UTF-8 abîmé accepté', { skip }, async () => {
  await send({ message: 'é'.repeat(6000) });
  assert.equal(mail().body.split('\n')[0].length, 5000);
  const boundary = 'xx';
  const raw = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="message"\r\n\r\nabc `), Buffer.from([0xff, 0xfe]),
    Buffer.from(` def\r\n--${boundary}\r\nContent-Disposition: form-data; name="attachments[]"; filename="n`), Buffer.from([0xe9]), Buffer.from(`.txt"\r\nContent-Type: text/plain\r\n\r\ntexte\r\n--${boundary}--\r\n`)]);
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` }, body: raw });
  assert.deepEqual(await res.json(), { ok: true });
  assert.ok(mailed());
});

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from('JFIF\0'), Buffer.from([1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([26, 0, 0, 0]), Buffer.from('WEBPVP8L'), Buffer.from([13, 0, 0, 0, 0x2f, 0, 0, 0, 0x10, 7, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 7, 0])]);
const ZIP = Buffer.from('UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==', 'base64');
const songs = readFileSync(new URL('../../examples/openlyrics-abc.xml', import.meta.url));

// Contenus que l'application laisse joindre : chacun doit passer.
for (const [name, content] of [
  ['a.png', PNG], ['a.JPG', JPEG], ['a.jpeg', JPEG], ['a.webp', WEBP], ['a.pdf', '%PDF-1.4\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\n'], ['a.zip', ZIP],
  ['a.txt', 'Bonjour à tous'], ['utf16.txt', Buffer.from('\ufeffBonjour', 'utf16le')], ['latin1.txt', Buffer.from('été à Noël', 'latin1')],
  ['tableau.txt', 'nom,code,date\nHymnes,HEC,2026\nReflets,REF,2025\nAutre,AU,2024\n'],
  ['journal.log', '2026-11-29 10:00:00, INFO, start\n2026-11-29 10:00:01, WARN, x\n2026-11-29 10:00:02, INFO, y\n'],
  ['script.txt', '#!/bin/sh\necho ok\n'], ['code.txt', '#include <stdio.h>\nint main(void) { return 0; }\n'], ['page.txt', '<!DOCTYPE html><html></html>'],
  ['courriel.txt', 'From: a@b.fr\nTo: c@d.fr\nSubject: x\n\nBonjour\n'], ['trace.log', 'Traceback (most recent call last):\n  File "a.py", line 1, in <module>\nimport os\n'],
  ['lignes.json', '{"a":1}\n{"a":2}\n'], ['a.json', '{"a":1}'], ['bom.json', '\ufeff{"a":1}'],
  ['a.vsongs', '{"songbook_code":"ABC","songs":[]}'], ['a.vbible', '{"bible_code":"ABC","books":{}}'],
  ['openlyrics.xml', songs], ['zefania.xml', '<?xml version="1.0"?><XMLBIBLE biblename="x"></XMLBIBLE>'], ['sans-prologue.xml', '<song/>'],
]) {
  test(`pièce jointe acceptée : ${name}`, { skip }, async () => {
    assert.deepEqual(await send({}, [[name, content]]), { status: 200, ok: true });
    const [part] = mail().parts;
    assert.deepEqual(part.data, Buffer.from(content), 'contenu intact');
    assert.match(part.head, new RegExp(`filename="[^"]+\\.${name.split('.').pop().toLowerCase()}"`));
  });
}

test('pièces jointes refusées', { skip }, async () => {
  for (const [name, content] of [['a.exe', 'MZ'], ['a.png', 'pas une image'], ['a.png', JPEG], ['a.pdf', PNG], ['a.txt', PNG], ['a.txt', ZIP],
    ['a.json', Buffer.from('7f454c4602010100', 'hex')], ['a.php', '<?php echo 1;'], ['sans-extension', 'x']]) {
    assert.deepEqual(await send({}, [[name, content]]), { status: 415, ok: false, error: 'type' }, name);
  }
  assert.equal((await send({}, Array.from({ length: 6 }, (_, i) => [`${i}.txt`, 'x']))).error, 'count');
  assert.equal((await send({}, [['vide.txt', '']])).error, 'upload');
  assert.equal(mailed(), false);
});

test('un seul fichier sans crochets, noms accentués', { skip }, async () => {
  assert.equal((await send({}, [['Capture d’écran é "1".txt', 'x']], 'attachments')).ok, true);
  const [part] = mail().parts;
  assert.match(part.head, /filename="[\x20-\x7e]+\.txt"; filename\*=UTF-8''Capture%20d%E2%80%99%C3%A9cran/);
});

test('10 Mo par fichier, 20 Mo au total', { skip }, async () => {
  const text = size => Buffer.alloc(size, 'Bonjour à tous.\n');
  assert.deepEqual(await send({}, [['a.txt', text(10 * MB + 1)]]), { status: 413, ok: false, error: 'too_large' });
  assert.deepEqual(await send({}, [['a.txt', text(10 * MB)], ['b.txt', text(10 * MB)], ['c.txt', 'x']]), { status: 413, ok: false, error: 'too_large' });
  assert.deepEqual(await send({}, [['a.txt', text(10 * MB)], ['b.txt', text(10 * MB)]]), { status: 200, ok: true }, 'maximum permis');
  assert.equal(mail().parts.reduce((sum, p) => sum + p.data.length, 0), 20 * MB);
});

test('5 envois par heure et par adresse IP', { skip }, async () => {
  for (let i = 0; i < 5; i++) assert.equal((await send()).ok, true);
  assert.deepEqual(await send(), { status: 429, ok: false, error: 'rate' });
});

test("une adresse IP bloquée n'use pas la limite du jour", { skip }, async () => {
  for (let i = 0; i < 12; i++) await send();
  const { createHash } = await import('node:crypto');
  const day = readFileSync(join(dir, 'verso-feedback', createHash('sha256').update('day').digest('hex')), 'utf8');
  assert.equal(day.split(',').length, 5);
});
