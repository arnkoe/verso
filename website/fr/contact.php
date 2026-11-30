<?php $lang = 'fr'; $page = 'contact'; ?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Contacter l'auteur de Verso</title>
  <meta name="description" content="Posez une question sur Verso, signalez un problème ou suggérez une idée. Votre message arrive directement chez l'auteur.">
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="../favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="../apple-touch-icon.png">
  <link rel="canonical" href="https://verso.akurba.com/fr/contact.html">
  <link rel="alternate" hreflang="en" href="https://verso.akurba.com/contact.html">
  <link rel="alternate" hreflang="fr" href="https://verso.akurba.com/fr/contact.html">
  <link rel="alternate" hreflang="x-default" href="https://verso.akurba.com/contact.html">
  <link rel="preload" href="../fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="../style.css">
</head>
<body>
  <?php include __DIR__ . '/../_partials/header.php'; ?>

  <main class="contact">
    <h1 class="guide-title">Contact</h1>
    <p class="contact-lead">Une question, un problème, une idée&nbsp;? Écrivez à l'auteur.</p>

    <form class="contact-form" id="contact-form" action="../feedback.php" method="post" enctype="multipart/form-data" novalidate>
      <fieldset class="kinds">
        <legend>Objet</legend>
        <div class="kind-options">
          <label><input type="radio" name="kind" value="question" checked> <span>Question</span></label>
          <label><input type="radio" name="kind" value="bug"> <span>Problème</span></label>
          <label><input type="radio" name="kind" value="idea"> <span>Idée</span></label>
        </div>
      </fieldset>

      <div class="field">
        <label for="cf-email">Email</label>
        <input id="cf-email" name="email" type="email" autocomplete="email" maxlength="254" required>
        <small>Uniquement pour vous répondre.</small>
      </div>

      <div class="field">
        <label for="cf-message">Message</label>
        <textarea id="cf-message" name="message" rows="8" maxlength="5000" required></textarea>
      </div>

      <div class="field">
        <label for="cf-files">Pièces jointes <span class="optional">(facultatif)</span></label>
        <input id="cf-files" name="attachments[]" type="file" multiple
               accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.log,.xml,.json,.vsongs,.vbible,.zip">
      </div>

      <div class="hp" aria-hidden="true">
        <label for="cf-website">Site web</label>
        <input id="cf-website" name="website" type="text" tabindex="-1" autocomplete="off">
      </div>

      <div class="contact-actions">
        <button class="button" type="submit">Envoyer</button>
        <p class="contact-status" id="contact-status" role="status" aria-live="polite"></p>
      </div>
    </form>
  </main>

  <?php include __DIR__ . '/../_partials/footer.php'; ?>

  <script src="../contact.js"></script>
</body>
</html>
