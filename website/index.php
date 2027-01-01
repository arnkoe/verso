<?php $lang = 'en'; $page = 'index'; ?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Verso: project songs, Bible verses and PDFs during worship</title>
  <meta name="description" content="Verso is free software to project songs, Bible passages, PDFs and images during worship. Everything is done from the keyboard. For Windows and Mac.">
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="apple-touch-icon.png">
  <link rel="canonical" href="https://versoprojection.app/">
  <link rel="alternate" hreflang="en" href="https://versoprojection.app/">
  <link rel="alternate" hreflang="fr" href="https://versoprojection.app/fr/">
  <link rel="alternate" hreflang="x-default" href="https://versoprojection.app/">
  <meta property="og:title" content="Verso">
  <meta property="og:description" content="Project songs, Bible verses and PDFs during worship. Free, for Windows and Mac.">
  <meta property="og:image" content="https://versoprojection.app/img/songs-en.webp">
  <meta property="og:url" content="https://versoprojection.app/">
  <meta property="og:locale" content="en_US">
  <meta property="og:locale:alternate" content="fr_FR">
  <link rel="preload" href="fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <?php include __DIR__ . '/_partials/header.php'; ?>

  <main>
    <section class="hero">
      <h1>Project songs and verses without missing a beat.</h1>
      <p class="lead">Verso is designed for services that are not planned in advance: you put songs, Bible verses, PDFs and images on screen the moment you need them, and everything is driven from the keyboard. Free on Windows and Mac, with no account and no Internet connection needed.</p>
      <div class="cta">
        <a class="button" id="primary-download" href="https://github.com/arnkoe/verso/releases/latest">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span id="primary-label">Download Verso</span>
        </a>
        <p class="cta-meta"><span id="version-line"></span><a href="#download">Other systems</a></p>
      </div>

      <div class="stage">
        <figure class="stage-operator">
          <img class="shot" src="img/songs-en.webp" width="2560" height="1640" alt="The Verso window: a search for “toi la gloire”, hymn 240 of Hymnes et Cantiques open, its first verse on screen.">
          <figcaption>What you see</figcaption>
        </figure>
        <figure class="stage-screen">
          <img class="slide" src="img/slide-song-en.webp" width="1600" height="900" alt="The same verse shown in large type on the projection screen.">
          <figcaption>What the congregation sees</figcaption>
        </figure>
      </div>
    </section>

    <section class="feature" aria-labelledby="f-prep">
      <div class="feature-text">
        <h2 id="f-prep">When nothing is planned in advance</h2>
        <p>In a service that is not planned in advance, nobody knows which songs will be suggested or which verses will be quoted. With Verso, as soon as a song is suggested or a verse is quoted, you type its number or reference: it is on screen at once.</p>
        <p>To find a song, type its number or a few words from its title or the start of a verse; accents and punctuation are optional. Press Return once to select a result in the search, and again to put the verse on screen.</p>
      </div>
      <ol class="timeline">
        <li><span class="moment">A first hymn is suggested</span><span class="typed"><kbd>/</kbd><kbd class="query">240</kbd><span class="pair"><kbd>Return</kbd><kbd>Return</kbd></span></span></li>
        <li><span class="moment">A speaker quotes Romans&nbsp;8</span><span class="typed"><kbd>Tab</kbd><kbd class="query">rom8</kbd><span class="pair"><kbd>Return</kbd><kbd>Return</kbd></span></span></li>
        <li><span class="moment">A second hymn is suggested</span><span class="typed"><kbd>Shift</kbd><kbd>Tab</kbd><kbd class="query">dieu seul</kbd><span class="pair"><kbd>Return</kbd><kbd>Return</kbd></span></span></li>
        <li><span class="moment">Time for communion</span><span class="typed"><kbd>Shift</kbd><kbd>Tab</kbd><kbd class="query">cene</kbd><span class="pair"><kbd>Return</kbd><kbd>Return</kbd></span></span></li>
      </ol>
    </section>

    <section class="feature feature-flip" aria-labelledby="f-keys">
      <div class="feature-text">
        <h2 id="f-keys">Everything from the keyboard</h2>
        <p>Once a song or passage is open, the arrow keys step through the verses. To react faster during a service, your hands can stay on the keyboard: you can use the mouse, but you don't need to.</p>
        <p>The full list is in Verso's Help menu.</p>
      </div>
      <table class="keys">
        <caption class="visually-hidden">Main keyboard shortcuts</caption>
        <tr><th scope="row">Search</th><td><kbd>/</kbd> <span class="or">or</span> <kbd data-mod>Ctrl</kbd><kbd>F</kbd></td></tr>
        <tr><th scope="row">Pick a result</th><td><kbd>↑</kbd><kbd>↓</kbd> <span class="or">then</span> <kbd>Return</kbd></td></tr>
        <tr><th scope="row">Next verse</th><td><kbd>↓</kbd> <span class="or">or</span> <kbd>Return</kbd></td></tr>
        <tr><th scope="row">Previous verse</th><td><kbd>↑</kbd></td></tr>
        <tr><th scope="row">Switch tab</th><td><kbd>Tab</kbd></td></tr>
        <tr><th scope="row">Open the projection</th><td><kbd data-mod>Ctrl</kbd><kbd>P</kbd></td></tr>
        <tr><th scope="row">Clear the screen</th><td><kbd data-mod>Ctrl</kbd><kbd>M</kbd></td></tr>
      </table>
    </section>

    <section class="feature feature-wide" aria-labelledby="f-bible">
      <div class="feature-text">
        <h2 id="f-bible">Another translation, in one click</h2>
        <p>The verse is up in Louis Segond, but the speaker is reading from Darby? Click Darby and the same verse appears in that translation. Nothing to look up again.</p>
        <p>Included: Darby, revised Darby and Louis Segond 1910. You can add your own, for instance from a Zefania XML file.</p>
      </div>
      <div class="feature-visual">
        <img class="shot" src="img/bible-en.webp" width="2560" height="1640" loading="lazy" alt="John 3 open in Verso, verse 16 on screen, with the DRB, DRR and LSG buttons to switch translation.">
        <div class="compare">
          <figure>
            <img class="slide" src="img/slide-bible-lsg-en.webp" width="1600" height="900" loading="lazy" alt="John 3:16 projected in Louis Segond 1910.">
            <figcaption>Louis Segond 1910</figcaption>
          </figure>
          <figure>
            <img class="slide" src="img/slide-bible-drb-en.webp" width="1600" height="900" loading="lazy" alt="The same verse projected in Darby.">
            <figcaption>Another translation, one click away</figcaption>
          </figure>
        </div>
      </div>
    </section>

    <section class="feature feature-flip" aria-labelledby="f-pdf">
      <div class="feature-text">
        <h2 id="f-pdf">Your PDFs and images, fitted to the screen</h2>
        <p>Announcements, posters, sheet music: add the file to Verso and all its pages show up as thumbnails. Click a thumbnail, or use the arrow keys, to show that page on the projection screen. Same for images.</p>
      </div>
      <div class="feature-visual">
        <img class="shot" src="img/pdf-en.webp" width="2560" height="1640" loading="lazy" alt="A three-page announcements PDF open in Verso, its first page on screen.">
      </div>
    </section>

    <section class="feature feature-wide" aria-labelledby="f-edit">
      <div class="feature-text">
        <h2 id="f-edit">Fix your songs</h2>
        <p>A typo in a song from one of your own songbooks? The Edit button opens its text: fix a verse, add a chorus or reorder the sections, then save.</p>
        <p>For a song included with Verso, Report an error replaces Edit: once published, the correction reaches every user when Verso starts.</p>
      </div>
      <div class="feature-visual">
        <img class="shot" src="img/edit-en.webp" width="2560" height="1640" loading="lazy" alt="A song from the “Sunday school songs” songbook open in edit mode in Verso: its lyrics in a text area, with the Cancel and Save buttons.">
      </div>
    </section>

    <section class="feature feature-flip" aria-labelledby="f-content">
      <div class="feature-text">
        <h2 id="f-content">Add your own content</h2>
        <p>Verso comes with two songbooks, three Bible translations and a few images. You can add your own songbooks, Bibles, PDFs and images, and hide the songbooks and Bibles included with Verso that you don't use: it is all managed from Settings.</p>
        <p>Songbooks are imported and exported in <a href="https://docs.openlyrics.org">OpenLyrics</a> format and Bibles in Zefania XML, two open formats widely used by presentation software. To pass a songbook or a Bible on to another church that uses Verso, just export it in Verso format (a <code>.vsongs</code> or <code>.vbible</code> file).</p>
      </div>
      <div class="feature-visual">
        <img class="shot" src="img/content-en.webp" width="2560" height="1640" loading="lazy" alt="Verso's Settings, open on top of the main window, showing the list of songbooks: the two songbooks included with Verso, each with its update date and a Show checkbox, then “Sunday school songs” under “Your songbooks”, with Export and Delete buttons and the export menu offering the Verso and OpenLyrics formats.">
      </div>
    </section>

    <section class="download" id="download" aria-labelledby="dl-title">
      <div class="download-head">
        <h2 id="dl-title">Download Verso</h2>
        <p id="dl-meta">Free, for Windows (10 and 11) and Mac.</p>
      </div>
      <ul class="platforms">
        <li><a data-platform="win" href="https://apps.microsoft.com/detail/9NWQB0RHD7SQ"><strong>Windows</strong><span>10 and 11</span><small>Microsoft Store</small></a></li>
        <li><a data-platform="macArm" data-asset="macArm" href="https://github.com/arnkoe/verso/releases/latest"><strong>Mac</strong><span>Apple chip (M1 and later)</span><small data-size="macArm"></small></a></li>
        <li><a data-platform="macIntel" data-asset="macIntel" href="https://github.com/arnkoe/verso/releases/latest"><strong>Mac</strong><span>Intel processor</span><small data-size="macIntel"></small></a></li>
      </ul>

      <div class="install-steps">
        <div>
          <h3>Installing on Windows</h3>
          <p>The Windows card above opens the Microsoft Store, where Verso is called “Verso Projection”. Install it like any other app, then open it from the Start menu. The Store will then install new versions.</p>
          <p>You can also <a data-asset="win" href="https://github.com/arnkoe/verso/releases/latest">download the installation file</a> without going through the Store. The first time, Windows shows a warning: this is expected, Verso does not have the paid Microsoft certificate.</p>
          <ol>
            <li>Open the downloaded file (it ends with <code>setup.exe</code>).</li>
            <li>If a blue window says “Windows protected your PC”, click <strong>More info</strong>.</li>
            <li>Click <strong>Run anyway</strong>. Installation continues normally.</li>
          </ol>
        </div>
        <div>
          <h3>Installing on Mac</h3>
          <ol>
            <li>Open the <code>.dmg</code> file, then drag Verso into the <strong>Applications</strong> folder.</li>
            <li>Open Verso from the Applications folder. If macOS asks you to confirm opening an app downloaded from the Internet, click <strong>Open</strong>.</li>
          </ol>
          <p>Afterwards, Verso tells you when a new version is available.</p>
        </div>
      </div>
    </section>

    <section class="feedback" id="contact" aria-labelledby="fb-title">
      <h2 id="fb-title">A question, a problem, an idea?</h2>
      <p>Write to the author with the form below. If Verso is installed, you can also choose <strong>Report a Problem…</strong> or <strong>Suggest an Idea…</strong> in the <strong>Help</strong> menu.</p>

      <form class="contact-form" id="contact-form" action="feedback.php" method="post" enctype="multipart/form-data" novalidate>
        <fieldset class="kinds">
          <legend>Subject</legend>
          <div class="kind-options">
            <label><input type="radio" name="kind" value="question" checked> <span>Question</span></label>
            <label><input type="radio" name="kind" value="bug"> <span>Problem</span></label>
            <label><input type="radio" name="kind" value="idea"> <span>Idea</span></label>
          </div>
        </fieldset>

        <div class="field">
          <label for="cf-email">Email</label>
          <input id="cf-email" name="email" type="email" autocomplete="email" maxlength="254" required>
          <small>Only used to reply.</small>
        </div>

        <div class="field">
          <label for="cf-message">Message</label>
          <textarea id="cf-message" name="message" rows="8" maxlength="5000" required></textarea>
        </div>

        <div class="field">
          <label for="cf-files">Attachments <span class="optional">(optional)</span></label>
          <div class="file-picker">
            <span class="file-button">
              <input id="cf-files" name="attachments[]" type="file" multiple aria-describedby="cf-files-names"
                     accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.log,.xml,.json,.vsongs,.vbible,.zip">
              <span aria-hidden="true">Choose files</span>
            </span>
            <span class="file-names" id="cf-files-names">No file selected</span>
          </div>
        </div>

        <div class="hp" aria-hidden="true">
          <label for="cf-website">Website</label>
          <input id="cf-website" name="website" type="text" tabindex="-1" autocomplete="off">
        </div>

        <div class="contact-actions">
          <button class="button" type="submit">Send</button>
          <p class="contact-status" id="contact-status" role="status" aria-live="polite"></p>
        </div>
      </form>
    </section>
  </main>

  <?php include __DIR__ . '/_partials/footer.php'; ?>

  <script src="app.js"></script>
  <script src="contact.js"></script>
</body>
</html>
