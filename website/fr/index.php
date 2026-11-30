<?php $lang = 'fr'; $page = 'index'; ?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Verso&nbsp;: projeter chants, Bible et PDF pendant le culte</title>
  <meta name="description" content="Verso est un logiciel gratuit pour projeter des chants, des textes de la Bible, des PDF et des images pendant le culte. Tout se fait au clavier. Pour Windows et Mac.">
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="../favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="../apple-touch-icon.png">
  <link rel="canonical" href="https://verso.akurba.com/fr/">
  <link rel="alternate" hreflang="en" href="https://verso.akurba.com/">
  <link rel="alternate" hreflang="fr" href="https://verso.akurba.com/fr/">
  <link rel="alternate" hreflang="x-default" href="https://verso.akurba.com/">
  <meta property="og:title" content="Verso">
  <meta property="og:description" content="Projeter chants, Bible et PDF pendant le culte. Gratuit, pour Windows et Mac.">
  <meta property="og:image" content="https://verso.akurba.com/img/songs-fr.webp">
  <meta property="og:url" content="https://verso.akurba.com/fr/">
  <meta property="og:locale" content="fr_FR">
  <meta property="og:locale:alternate" content="en_US">
  <link rel="preload" href="../fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="../style.css">
</head>
<body>
  <?php include __DIR__ . '/../_partials/header.php'; ?>

  <main>
    <section class="hero">
      <h1>Projetez chants et versets sans perdre le fil du culte.</h1>
      <p class="lead">Verso est pensé pour les cultes qui ne sont pas préparés à l'avance&nbsp;: vous projetez chants, versets, PDF et images au moment où vous en avez besoin, et tout se pilote au clavier. Gratuit, sur Windows comme sur Mac, sans compte ni connexion Internet.</p>
      <div class="cta">
        <a class="button" id="primary-download" href="https://github.com/arnkoe/verso/releases/latest">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span id="primary-label">Télécharger Verso</span>
        </a>
        <p class="cta-meta"><span id="version-line"></span><a href="#telecharger">Autres systèmes</a></p>
      </div>

      <div class="stage">
        <figure class="stage-operator">
          <img class="shot" src="../img/songs-fr.webp" width="2560" height="1640" alt="La fenêtre de Verso&nbsp;: recherche «&nbsp;toi la gloire&nbsp;», le chant 240 des Hymnes et Cantiques ouvert, première strophe en projection.">
          <figcaption>Ce que vous voyez</figcaption>
        </figure>
        <figure class="stage-screen">
          <img class="slide" src="../img/slide-song.webp" width="1600" height="900" alt="La même strophe affichée en grand sur l'écran de projection.">
          <figcaption>Ce que voit l'assemblée</figcaption>
        </figure>
      </div>
    </section>

    <section class="feature" aria-labelledby="f-prep">
      <div class="feature-text">
        <h2 id="f-prep">Quand rien n'est prévu à l'avance</h2>
        <p>Dans un culte qui n'est pas préparé à l'avance, personne ne sait quels chants seront proposés ni quels versets seront cités. Avec Verso, dès qu'un chant est proposé ou qu'un verset est cité, vous tapez son numéro ou sa référence&nbsp;: il s'affiche aussitôt.</p>
        <p>Pour retrouver un chant, tapez son numéro ou quelques mots du titre ou du début d'une strophe&nbsp;; les accents sont facultatifs. Une première pression sur Entrée sélectionne un résultat dans la recherche, une seconde affiche le verset ou la strophe à l'écran.</p>
      </div>
      <ol class="timeline">
        <li><span class="moment">Un premier chant est proposé</span><span class="typed"><kbd>/</kbd><kbd class="query">240</kbd><span class="pair"><kbd>Entrée</kbd><kbd>Entrée</kbd></span></span></li>
        <li><span class="moment">Un intervenant cite Romains&nbsp;8</span><span class="typed"><kbd>Tab</kbd><kbd class="query">rom8</kbd><span class="pair"><kbd>Entrée</kbd><kbd>Entrée</kbd></span></span></li>
        <li><span class="moment">Un deuxième chant est proposé</span><span class="typed"><kbd>Maj</kbd><kbd>Tab</kbd><kbd class="query">dieu seul</kbd><span class="pair"><kbd>Entrée</kbd><kbd>Entrée</kbd></span></span></li>
        <li><span class="moment">C'est le moment de la cène</span><span class="typed"><kbd>Maj</kbd><kbd>Tab</kbd><kbd class="query">cene</kbd><span class="pair"><kbd>Entrée</kbd><kbd>Entrée</kbd></span></span></li>
      </ol>
    </section>

    <section class="feature feature-flip" aria-labelledby="f-keys">
      <div class="feature-text">
        <h2 id="f-keys">Tout se fait au clavier</h2>
        <p>Une fois le chant ou le passage ouvert, les flèches font défiler les strophes et les versets. Pour plus de réactivité pendant un culte, vos mains peuvent rester sur le clavier&nbsp;: l'utilisation de la souris est possible, mais pas nécessaire.</p>
      </div>
      <table class="keys">
        <caption class="visually-hidden">Principaux raccourcis clavier</caption>
        <tr><th scope="row">Chercher</th><td><kbd>/</kbd> <span class="or">ou</span> <kbd data-mod>Ctrl</kbd><kbd>F</kbd></td></tr>
        <tr><th scope="row">Choisir un résultat</th><td><kbd>↑</kbd><kbd>↓</kbd> <span class="or">puis</span> <kbd>Entrée</kbd></td></tr>
        <tr><th scope="row">Strophe ou verset suivant</th><td><kbd>↓</kbd> <span class="or">ou</span> <kbd>Entrée</kbd></td></tr>
        <tr><th scope="row">Strophe ou verset précédent</th><td><kbd>↑</kbd></td></tr>
        <tr><th scope="row">Changer d'onglet</th><td><kbd>Tab</kbd></td></tr>
        <tr><th scope="row">Ouvrir la projection</th><td><kbd data-mod>Ctrl</kbd><kbd>P</kbd></td></tr>
        <tr><th scope="row">Vider l'écran</th><td><kbd data-mod>Ctrl</kbd><kbd>M</kbd></td></tr>
      </table>
    </section>

    <section class="feature feature-wide" aria-labelledby="f-bible">
      <div class="feature-text">
        <h2 id="f-bible">Une autre traduction, en un clic</h2>
        <p>Le verset est projeté en Louis Segond, mais l'intervenant lit la Darby&nbsp;? Cliquez sur Darby&nbsp;: le même verset s'affiche dans cette traduction, sans avoir à le rechercher.</p>
        <p>Trois traductions sont fournies&nbsp;: Darby, Darby révisée et Louis Segond 1910. Vous pouvez en ajouter d'autres, par exemple à partir d'un fichier Zefania XML.</p>
      </div>
      <div class="feature-visual">
        <img class="shot" src="../img/bible-fr.webp" width="2560" height="1640" loading="lazy" alt="Jean 3 ouvert dans Verso, le verset 16 en projection, avec les boutons DRB, DRR et LSG pour changer de traduction.">
        <div class="compare">
          <figure>
            <img class="slide" src="../img/slide-bible-lsg.webp" width="1600" height="900" loading="lazy" alt="Jean 3.16 projeté en Louis Segond 1910.">
            <figcaption>Louis Segond 1910</figcaption>
          </figure>
          <figure>
            <img class="slide" src="../img/slide-bible-drb.webp" width="1600" height="900" loading="lazy" alt="Le même verset projeté en Darby.">
            <figcaption>Une autre traduction, accessible en un clic</figcaption>
          </figure>
        </div>
      </div>
    </section>

    <section class="feature feature-flip" aria-labelledby="f-pdf">
      <div class="feature-text">
        <h2 id="f-pdf">Vos PDF et vos images, adaptés à la taille de l'écran</h2>
        <p>Annonces, affiches, partitions&nbsp;: ajoutez le fichier dans Verso et toutes ses pages apparaissent en vignettes. Cliquez sur une vignette, ou utilisez les flèches du clavier, pour afficher la page sur l'écran de projection. Les images fonctionnent de la même façon.</p>
      </div>
      <div class="feature-visual">
        <img class="shot" src="../img/pdf-fr.webp" width="2560" height="1640" loading="lazy" alt="Un PDF d'annonces de trois pages ouvert dans Verso, la première page en projection.">
      </div>
    </section>

    <section class="feature feature-wide" aria-labelledby="f-edit">
      <div class="feature-text">
        <h2 id="f-edit">Corrigez vos chants</h2>
        <p>Une faute dans les paroles d'un chant&nbsp;? Le bouton Modifier ouvre son texte&nbsp;: corrigez une strophe, ajoutez un refrain ou changez l'ordre des sections, puis enregistrez.</p>
      </div>
      <div class="feature-visual">
        <img class="shot" src="../img/edit-fr.webp" width="2560" height="1640" loading="lazy" alt="Le chant 240 des Hymnes et Cantiques ouvert en mode édition dans Verso&nbsp;: ses paroles dans une zone de texte, avec les boutons Annuler et Sauvegarder.">
      </div>
    </section>

    <section class="feature feature-flip" aria-labelledby="f-content">
      <div class="feature-text">
        <h2 id="f-content">Ajoutez vos contenus</h2>
        <p>Verso est fourni avec deux recueils de chants, trois traductions de la Bible et quelques images. Vous pouvez y ajouter vos propres recueils, Bibles, PDF et images, et retirer ceux dont vous ne vous servez pas&nbsp;: tout se gère depuis les Réglages, rubrique Contenus.</p>
        <p>Les recueils s'importent et s'exportent au format <a href="https://docs.openlyrics.org">OpenLyrics</a>, et les Bibles au format Zefania XML&nbsp;: deux formats ouverts répandus parmi les logiciels de projection. Pour transmettre un recueil ou une Bible à une autre église qui utilise Verso, il suffit de l'exporter au format Verso (un fichier <code>.vsongs</code> ou <code>.vbible</code>).</p>
      </div>
      <div class="feature-visual">
        <img class="shot" src="../img/content-fr.webp" width="1360" height="1496" loading="lazy" alt="La fenêtre Réglages de Verso, la liste des recueils ouverte&nbsp;: Hymnes et Cantiques (révisés) et Reflets 4, chacun avec les boutons Exporter et Supprimer, le menu d'export proposant les formats Verso et OpenLyrics.">
      </div>
    </section>

    <section class="download" id="telecharger" aria-labelledby="dl-title">
      <div class="download-head">
        <h2 id="dl-title">Télécharger Verso</h2>
        <p id="dl-meta">Gratuit, sur Windows (10 et 11) et sur Mac.</p>
      </div>
      <ul class="platforms">
        <li><a data-platform="win" href="https://apps.microsoft.com/detail/9NWQB0RHD7SQ"><strong>Windows</strong><span>10 et 11</span><small>Microsoft Store</small></a></li>
        <li><a data-platform="macArm" data-asset="macArm" href="https://github.com/arnkoe/verso/releases/latest"><strong>Mac</strong><span>puce Apple (M1 et suivantes)</span><small data-size="macArm"></small></a></li>
        <li><a data-platform="macIntel" data-asset="macIntel" href="https://github.com/arnkoe/verso/releases/latest"><strong>Mac</strong><span>processeur Intel</span><small data-size="macIntel"></small></a></li>
      </ul>
      <p class="platforms-alt">Vous préférez vous passer du Store&nbsp;? <a data-asset="win" href="https://github.com/arnkoe/verso/releases/latest">Téléchargez l'installateur Windows</a>.</p>

      <h3 class="install-title">Première installation</h3>
      <p class="install-lead">Depuis le Microsoft Store, Verso s'installe sans avertissement et le Store le tient à jour. Sinon, les mises à jour s'installent directement depuis Verso.</p>
      <div class="install-grid">
        <div>
          <h4>Windows</h4>
          <p>Sur la page du Microsoft Store, installez Verso Projection&nbsp;: il apparaît ensuite dans le menu Démarrer.</p>
          <p>Avec l'installateur, Windows affiche un avertissement la première fois, car Verso ne possède pas le certificat payant de Microsoft&nbsp;:</p>
          <ol>
            <li>Ouvrez le fichier téléchargé (son nom se termine par <code>setup.exe</code>).</li>
            <li>Si une fenêtre bleue affiche «&nbsp;Windows a protégé votre ordinateur&nbsp;», cliquez sur <strong>Informations complémentaires</strong>.</li>
            <li>Cliquez sur <strong>Exécuter quand même</strong>. L'installation se poursuit normalement.</li>
          </ol>
        </div>
        <div>
          <h4>Mac</h4>
          <ol>
            <li>Ouvrez le fichier <code>.dmg</code>, puis glissez Verso dans le dossier <strong>Applications</strong>.</li>
            <li>Lancez Verso depuis le dossier Applications. Si macOS vous demande de confirmer l'ouverture d'une app téléchargée sur Internet, cliquez sur <strong>Ouvrir</strong>.</li>
          </ol>
        </div>
      </div>
    </section>

    <section class="feedback" aria-labelledby="fb-title">
      <h2 id="fb-title">Une question, un problème, une idée&nbsp;?</h2>
      <p>Écrivez à l'auteur depuis la page de contact. Si Verso est installé, vous pouvez aussi ouvrir <strong>À propos de Verso</strong> depuis le menu <strong>Aide</strong>, puis cliquer sur <strong>Signaler un problème</strong> ou <strong>Suggérer une idée</strong>.</p>
      <a class="button button-secondary" href="contact.html">Contacter l'auteur</a>
    </section>
  </main>

  <?php include __DIR__ . '/../_partials/footer.php'; ?>

  <script src="../app.js"></script>
</body>
</html>
