<?php $lang = 'en'; $page = 'privacy'; ?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Verso privacy policy</title>
  <meta name="description" content="Verso privacy policy: no account, no tracking, no advertising. What the app sends over the network, when, and what stays on the computer.">
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="apple-touch-icon.png">
  <link rel="canonical" href="https://versoprojection.app/privacy.html">
  <link rel="alternate" hreflang="en" href="https://versoprojection.app/privacy.html">
  <link rel="alternate" hreflang="fr" href="https://versoprojection.app/fr/privacy.html">
  <link rel="alternate" hreflang="x-default" href="https://versoprojection.app/privacy.html">
  <link rel="preload" href="fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <?php include __DIR__ . '/_partials/header.php'; ?>

  <main class="guide-layout">
    <h1 class="guide-title">Privacy policy</h1>
    <nav class="toc" aria-labelledby="toc-title">
      <p id="toc-title" class="toc-title">Contents</p>
      <ol>
        <li><a href="#summary">In short</a></li>
        <li><a href="#local-data">Data on the computer</a></li>
        <li><a href="#updates">Update check</a></li>
        <li><a href="#corrections">Songbook and Bible corrections</a></li>
        <li><a href="#feedback">Reports and suggestions</a></li>
        <li><a href="#sync">Songbook sync</a></li>
        <li><a href="#website">This website</a></li>
        <li><a href="#contact">Contact and changes</a></li>
      </ol>
    </nav>

    <article class="guide">
      <p>Last updated: December 29, 2026.</p>
      <p>This policy covers Verso, the free song and Bible projection software for macOS and Windows (published on the Microsoft Store as “Verso Projection”), and the website versoprojection.app. Verso is published by AKurba.</p>

      <h2 id="summary">In short</h2>
      <ul>
        <li>Verso has no account and no sign-in.</li>
        <li>It contains no analytics, no tracking, no advertising and no crash reporting.</li>
        <li>Songbooks, Bibles, images, PDFs and settings stay on the computer.</li>
        <li>The app only goes online to check for updates, to download corrections to the songbooks and Bibles included with Verso and, when the user chooses to, to send a report or a suggestion.</li>
        <li>The website’s contact form sends a message only when Send is clicked.</li>
        <li>Nothing is sold or shared for marketing.</li>
      </ul>

      <h2 id="local-data">Data on the computer</h2>
      <p>Verso stores its data in its own folder inside the user account’s application data (on macOS under <code>~/Library/Application Support/app.verso.desktop/Verso</code>, on Windows under the app’s AppData folder). It holds the songbooks, Bibles, images, PDFs and the last projected slide. A few interface preferences (language, default Bible, projection screen) are kept in the app’s local storage. None of this is sent anywhere by Verso. This folder can be opened, backed up or deleted at any time; Verso can open it from its settings.</p>

      <h2 id="updates">Update check</h2>
      <p>Versions downloaded from this website check for a new release when they start and on request from Settings. The app downloads a small file, <code>latest.json</code>, from the project’s releases on GitHub (github.com, which redirects to objects.githubusercontent.com). The request carries no identifier, account or usage data; like any web request, GitHub receives the IP address and standard connection details, under <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub’s privacy statement</a>. An update is downloaded only after it is accepted.</p>
      <p>The Microsoft Store version does not perform this check: the Store installs its updates.</p>

      <h2 id="corrections">Songbook and Bible corrections</h2>
      <p>Each time it starts, Verso, including the Microsoft Store version, asks GitHub (<code>api.github.com</code>) whether the songbooks and Bibles included with Verso have been corrected, and automatically downloads the files that have changed. The request only states the Verso version number: it contains no information about the user or their content. As with the update check, GitHub receives the IP address and standard connection details. Without an Internet connection, Verso keeps the files already installed.</p>

      <h2 id="feedback">Reports and suggestions</h2>
      <p>The <strong>Report a Problem…</strong> and <strong>Suggest an Idea…</strong> entries of the Help menu open a form, as does the <strong>Report an error</strong> button of a song included with Verso, which fills in the song’s reference. Nothing is sent until Send is clicked. The form is then sent over HTTPS to <code>versoprojection.app</code>, which forwards it by e-mail to the Verso developer. It contains:</p>
      <ul>
        <li>whether it is a problem or an idea, and the message;</li>
        <li>the e-mail address, only if one is entered (it is optional and used only to send a reply);</li>
        <li>the attached files, if any (up to 5, for example screenshots or a songbook);</li>
        <li>the Verso version, the name of the system (macOS or Windows) and the interface language.</li>
      </ul>
      <p>Nothing else from the computer is included. The website’s <a href="./#contact">contact form</a> uses the same server: it sends the chosen subject, the message, the e-mail address (required there), the attachments and the page language.</p>
      <p>To limit abuse, the server counts submissions per IP address over the last hour, using a one-way hash of the address rather than the address itself.</p>
      <p>Messages are kept in the developer’s mailbox only as long as they are useful to follow up on a question, a problem or an idea, and are not shared with anyone. A message that has been sent can be deleted on request at any time (see <a href="#contact">Contact</a>).</p>

      <h2 id="sync">Songbook sync</h2>
      <p>Verso can share songbooks through a Git repository, but only on computers where this has been set up by hand with a <code>sync.json</code> file. It is off otherwise. When set up, Verso uses the Git program installed on the computer to download and publish songbooks to the repository named in that file, with the credentials stored by the system; published changes are labeled with the computer’s name. Verso itself never stores these credentials.</p>

      <h2 id="website">This website</h2>
      <p>versoprojection.app sets no cookies and uses no analytics. Its font is served by this website itself. To work, its pages also make these requests:</p>
      <ul>
        <li>the home page asks the GitHub API for the latest release, to link the download buttons;</li>
        <li>the user guide loads two libraries from cdnjs (Cloudflare) and the guide text from GitHub;</li>
        <li>the contact form on the home page sends the message to this website’s own server only when Send is clicked (see <a href="#feedback">Reports and suggestions</a>).</li>
      </ul>
      <p>These services receive the IP address and standard browser details when the browser contacts them. As on any website, the hosting provider may keep standard server logs (IP address, date, page requested) for security and maintenance.</p>

      <h2 id="contact">Contact and changes</h2>
      <p>For any question about this policy, or to ask for a message to be deleted, there are three routes: the <a href="./#contact">contact form</a>, the <strong>Report a Problem…</strong> entry of Verso’s Help menu, or <a href="mailto:verso@akurba.com">verso@akurba.com</a>, the address shown in the About Verso window.</p>
      <p>If Verso starts sending other data, this page will be updated before that version is released, and the date above will change.</p>
    </article>
  </main>

  <?php include __DIR__ . '/_partials/footer.php'; ?>
  <script>document.getElementById("year").textContent = new Date().getFullYear();</script>
</body>
</html>
