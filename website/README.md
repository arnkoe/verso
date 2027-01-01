# Verso website

Static download page for Verso, meant for https://versoprojection.app.

No build step: `style.css`, `app.js`, `guide.js`, `contact.js`, `sitemap.xml`,
`robots.txt`, the images and the icons are served as is. The user guide page
loads `marked` and `DOMPurify` from cdnjs (pinned versions with SRI hashes).
The pages are PHP files that only include the shared header and footer (see
[Pages, header and footer](#pages-header-and-footer)); `feedback.php` handles
the forms (see below).

## Pages, header and footer

Each page is a `.php` file served at its `.html` URL: `guide.html` runs
`guide.php`. The site header and footer are written once, in
`_partials/header.php` and `_partials/footer.php`, for both languages. A page
starts by naming its language and itself, then includes them:

```php
<?php $lang = 'fr'; $page = 'guide'; ?>
...
  <?php include __DIR__ . '/../_partials/header.php'; ?>
```

`$lang` is `en` or `fr`; `$page` is `index`, `guide` or `privacy`.
From these the partials build the relative paths, the link to the same page in
the other language and the `aria-current` marks. Change the header or the
footer only in `_partials/`.

`.htaccess` maps the `.html` URLs to the `.php` files, makes `index.php` the
directory index, refuses direct requests to `_partials/` and redirects the
former contact page (`/contact.html`, `/fr/contact.html`) to the home page's
`#contact` form.

## Test locally before deploying

Like the other local projects, the site has an Apache virtual host
(Homebrew `httpd`, `/opt/homebrew/etc/httpd/extra/httpd-vhosts.conf`) whose
document root is this `website/` folder, on http://verso.test and
https://verso.test (certificate in `/opt/homebrew/etc/httpd/certs/`,
`/etc/hosts` entry for `verso.test`). Edits are live: save, reload the page,
check, then deploy.

Without Apache, from the repository root, use PHP's built-in server with the
router that stands in for `.htaccess` (a plain static server such as
`python3 -m http.server` would send the PHP code instead of running it):

```bash
php -S 127.0.0.1:4180 -t website scripts/website-router.php
```

Then open http://127.0.0.1:4180.

## How downloads work

`app.js` asks the GitHub API for the latest release of `arnkoe/verso` and
links each button to the matching asset (`*_x64-setup.exe`, `*_aarch64.dmg`,
`*_x64.dmg`, as produced by `.github/workflows/release.yml`). A new release
therefore shows up on the site without redeploying it. If the API cannot be
reached, every button falls back to the GitHub "latest release" page.

The Windows card and, on Windows, the main button point to the Microsoft
Store listing (Verso Projection, ID `9NWQB0RHD7SQ`) instead; the
`setup.exe` stays available through a link in the Windows install steps.

The visitor's system is detected to highlight the right file. Browsers do not
expose a Mac's CPU type, so the page guesses from the GPU name and defaults to
Apple Silicon. Phones and tablets get no recommendation, iPads included (iPadOS
Safari reports itself as a Mac; its touch screen gives it away).

## Languages

Each language has its own URL, so search engines index both and links can
point to either one:

| Page | English | French |
| --- | --- | --- |
| Home | `/` (`index.php`) | `/fr/` (`fr/index.php`) |
| User guide | `/guide.html` (`guide.php`) | `/fr/guide.html` (`fr/guide.php`) |
| Privacy policy | `/privacy.html` (`privacy.php`) | `/fr/privacy.html` (`fr/privacy.php`) |

The two versions of a page have the same structure: edit both when changing
their text or layout (the header and footer are shared, see above). Pages
under `fr/` reach the shared
files with `../`. Each page declares its `canonical` URL and its
`hreflang` alternates (English is also `x-default`). Only the strings built by
JavaScript (download labels, file sizes, guide errors, contact form messages)
are in `app.js`, `guide.js` and `contact.js`, keyed by the page's `<html lang>`.

`sitemap.xml` lists the six pages with the same `hreflang` alternates, and
`robots.txt` points to it. Add any new page to both the pages' `<head>` and
the sitemap.

The FR / EN toggle is a pair of links. Visitors are never redirected by
language: search engines send each one to the right version through
`hreflang`. Anchors differ between versions (`#download` / `#telecharger`,
and the guide's sections follow each README's headings).

## How the user guide works

`guide.php` and `fr/guide.php` are the user guide. `guide.js` fetches
`README.md` or `README.fr.md` from the `master` branch on `raw.githubusercontent.com`, renders it
with `marked`, sanitizes it with `DOMPurify` and builds the table of contents
from its `##` and `###` headings. Every push to `master` that changes the README
therefore shows up on the site within about 5 minutes (GitHub's cache), without
redeploying it.

Only the text between `<!-- website:start -->` and `<!-- website:end -->` in
each README is shown; the technical part after the end marker is linked to on
GitHub instead. Keep both markers in both READMEs. Without them the page shows
the whole README. Section anchors match GitHub's, so
`fr/guide.html#installer-verso` works like `README.fr.md#installer-verso`. If
GitHub cannot be reached, the page links to the README on GitHub.

## Screenshots

The images in `img/` are captures of the real Verso interface (operator
window and projection slides, in French and English). Regenerate them after a
visible change to the app:

```bash
node scripts/website-shots/shoot.mjs
```

The script loads `src/operator.html` and `src/projection.html` in headless
Google Chrome, with `scripts/website-shots/mock-tauri.js` answering in place of
the Rust back end from the bundled songbooks and Bibles, plus one made-up user
songbook (the only kind that can be edited), then searches, selects and
projects like an operator. Songs and verses are projected in the serif font,
centered: these settings are in `LAYOUT`, in `shoot.mjs`. It needs Chrome and
`python3`, no npm dependency.

## Bug reports, suggestions and contact form

The **Report a Problem…** and **Suggest an Idea…** entries of the app's Help
menu post a form to `https://versoprojection.app/feedback.php`
(`apiSendFeedback` in `src/assets/js/api.js`; the URL is also allowed in the
CSP `connect-src` of `src-tauri/tauri.conf.json`). The script e-mails it to
`verso@akurba.com` with PHP `mail()`, sender `verso@akurba.com` (covered by the
domain's SPF and DKIM), `Reply-To` set to the user's address when given.

The contact form at the bottom of the home page (`#contact` in `index.php`
and `fr/index.php`) posts to the
same script from `contact.js`, with `kind` set to `question`, `bug` or `idea`
and `platform` set to `Website`. There the e-mail address is required, so
that every message can be answered. The script checks the same attachment
limits before sending and shows the result under the Send button.

Fields (multipart/form-data): `kind` (`bug`, `idea` or `question`), `message` (required,
5000 characters max), `email`, `version`, `platform`, `lang`,
`attachments[]` (up to 5 files, 10 MB each and 20 MB in all) and `website`, a
honeypot that must stay empty. Attachments must have one of the extensions
`png`, `jpg`, `jpeg`, `webp`, `pdf`, `zip`, `txt`, `log`, `xml`, `json`,
`vsongs`, `vbible`, and content that matches it (checked with `finfo` for images,
PDF and ZIP; the others only have to be text, not binary); the list
is `ATTACHMENT_TYPES` in `feedback.php` and `_FEEDBACK_EXTS` in
`src/assets/js/about.js`. The app shrinks large screenshots to a 1920 px
JPEG. The e-mail keeps each file's original name. The reply is
`{"ok": true}` or `{"ok": false, "error": "<code>"}` with `empty`, `email`,
`count`, `too_large`, `type`, `upload`, `rate` or `mail`.

Limits: 5 messages per IP and per hour, 100 per day in all, counted in
files under the PHP temp directory (`verso-feedback/`).

To try it locally without sending anything, run PHP's built-in server with a
`sendmail` stand-in that appends each message to a file:

```bash
php -d "sendmail_path=sh -c 'cat >> /tmp/verso-feedback.eml' sh" -S 127.0.0.1:4190 -t website
```

Then post to `http://127.0.0.1:4190/feedback.php`, for example
`curl -F kind=bug -F message=Test http://127.0.0.1:4190/feedback.php`, and read
`/tmp/verso-feedback.eml`.

## Deploy

`versoprojection.app` is a cPanel addon domain on the `akurba` host (SSH
alias), with its document root in `~/projects/verso`. The domain is registered
at Cloudflare, which also hosts its DNS: `versoprojection.app` and `www` are
`A` records to the server, "DNS only" (not proxied). HTTPS uses an AutoSSL
certificate: this host adds every new domain to the AutoSSL exclusion list,
so `versoprojection.app` and `www.versoprojection.app` were taken out of it
(cPanel, SSL/TLS Status).

The site used to live at `verso.akurba.com`, a cPanel subdomain that still
shares the same document root. `.htaccess` redirects it to
`versoprojection.app`, except `feedback.php`: Verso up to 0.12.1 posts its
bug reports to `https://verso.akurba.com/feedback.php` and its CSP allows no
other host, so that URL must keep answering without a redirect.

To publish a change to the site, from the repository root:

```bash
rsync -rtv --exclude README.md --exclude .htaccess website/ akurba:projects/verso/
```

`-rt` (not `-a`) leaves the folder's permissions alone: like the other
projects it is `750`, group `nobody`. Do not pass `--delete`: the folder also holds files generated by cPanel
(`.htaccess`, `.user.ini`, `php.ini`, `cgi-bin`). New Verso releases do not
need a redeploy.

The server's `.htaccess` belongs to cPanel, hence `--exclude .htaccess`: the
rules of `website/.htaccess` are copied into it by hand, once, and again only
if they change. Without them every `.html` URL returns 404.
