<?php $lang = 'en'; $page = 'guide'; ?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Verso user guide</title>
  <meta name="description" content="Verso user guide: install, update and use the software that projects songs, Bible passages and PDFs.">
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="apple-touch-icon.png">
  <link rel="canonical" href="https://versoprojection.app/guide.html">
  <link rel="alternate" hreflang="en" href="https://versoprojection.app/guide.html">
  <link rel="alternate" hreflang="fr" href="https://versoprojection.app/fr/guide.html">
  <link rel="alternate" hreflang="x-default" href="https://versoprojection.app/guide.html">
  <link rel="preload" href="fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <?php include __DIR__ . '/_partials/header.php'; ?>

  <main class="guide-layout">
    <h1 class="guide-title">User guide</h1>
    <nav class="toc" aria-labelledby="toc-title" hidden>
      <p id="toc-title" class="toc-title">Contents</p>
      <ol id="toc"></ol>
    </nav>

    <article class="guide">
      <div id="guide-body" aria-live="polite">
        <p class="guide-status">Loading the user guide…</p>
      </div>
      <p class="guide-more" id="guide-more" hidden>
        <span>File formats in detail, contributing to the code:</span>
        <a id="guide-tech" href="https://github.com/arnkoe/verso/blob/master/README.md">technical section on GitHub</a>
      </p>
    </article>
  </main>

  <?php include __DIR__ . '/_partials/footer.php'; ?>

  <script src="https://cdnjs.cloudflare.com/ajax/libs/marked/15.0.12/marked.min.js" integrity="sha384-948ahk4ZmxYVYOc+rxN1H2gM1EJ2Duhp7uHtZ4WSLkV4Vtx5MUqnV+l7u9B+jFv+" crossorigin="anonymous"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.2.6/purify.min.js" integrity="sha384-JEyTNhjM6R1ElGoJns4U2Ln4ofPcqzSsynQkmEc/KGy6336qAZl70tDLufbkla+3" crossorigin="anonymous"></script>
  <script src="guide.js"></script>
</body>
</html>
