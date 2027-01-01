<?php $lang = 'fr'; $page = 'privacy'; ?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Politique de confidentialité de Verso</title>
  <meta name="description" content="Politique de confidentialité de Verso&nbsp;: pas de compte, pas de pistage, pas de publicité. Ce que l'application envoie sur le réseau, quand, et ce qui reste sur l'ordinateur.">
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="../favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="../apple-touch-icon.png">
  <link rel="canonical" href="https://versoprojection.app/fr/privacy.html">
  <link rel="alternate" hreflang="en" href="https://versoprojection.app/privacy.html">
  <link rel="alternate" hreflang="fr" href="https://versoprojection.app/fr/privacy.html">
  <link rel="alternate" hreflang="x-default" href="https://versoprojection.app/privacy.html">
  <link rel="preload" href="../fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="../style.css">
</head>
<body>
  <?php include __DIR__ . '/../_partials/header.php'; ?>

  <main class="guide-layout">
    <h1 class="guide-title">Politique de confidentialité</h1>
    <nav class="toc" aria-labelledby="toc-title">
      <p id="toc-title" class="toc-title">Sommaire</p>
      <ol>
        <li><a href="#en-bref">En bref</a></li>
        <li><a href="#donnees-locales">Données sur l'ordinateur</a></li>
        <li><a href="#mises-a-jour">Recherche de mises à jour</a></li>
        <li><a href="#corrections">Corrections des recueils et Bibles</a></li>
        <li><a href="#signalements">Signalements et suggestions</a></li>
        <li><a href="#synchronisation">Synchronisation des recueils</a></li>
        <li><a href="#site">Ce site</a></li>
        <li><a href="#contact">Contact et modifications</a></li>
      </ol>
    </nav>

    <article class="guide">
      <p>Dernière mise à jour&nbsp;: 29 décembre 2026.</p>
      <p>Cette politique concerne Verso, le logiciel gratuit de projection de chants et de textes de la Bible pour macOS et Windows (publié sur le Microsoft Store sous le nom «&nbsp;Verso Projection&nbsp;»), ainsi que le site versoprojection.app. Verso est édité par AKurba.</p>

      <h2 id="en-bref">En bref</h2>
      <ul>
        <li>Verso n'a pas de compte ni de connexion.</li>
        <li>Il ne contient ni mesure d'audience, ni pistage, ni publicité, ni envoi automatique de rapports de plantage.</li>
        <li>Les recueils, Bibles, images, PDF et réglages restent sur l'ordinateur.</li>
        <li>L'application ne se connecte que pour rechercher ses mises à jour, télécharger les corrections des recueils et Bibles fournis avec Verso et, sur demande explicite, envoyer un signalement ou une suggestion.</li>
        <li>Le formulaire de contact du site n'envoie le message qu'après un clic sur Envoyer.</li>
        <li>Rien n'est vendu ni partagé à des fins commerciales.</li>
      </ul>

      <h2 id="donnees-locales">Données sur l'ordinateur</h2>
      <p>Verso range ses données dans son propre dossier, parmi les données d'application du compte utilisateur (sous macOS dans <code>~/Library/Application Support/app.verso.desktop/Verso</code>, sous Windows dans le dossier AppData de l'application). On y trouve les recueils, Bibles, images, PDF et la dernière diapositive projetée. Quelques préférences d'affichage (langue, Bible par défaut, écran de projection) sont conservées dans le stockage local de l'application. Verso n'envoie rien de tout cela. Ce dossier peut être ouvert, sauvegardé ou supprimé à tout moment&nbsp;; Verso permet de l'ouvrir depuis ses réglages.</p>

      <h2 id="mises-a-jour">Recherche de mises à jour</h2>
      <p>Les versions téléchargées sur ce site recherchent une nouvelle version au démarrage et à la demande, depuis les Réglages. L'application télécharge un petit fichier, <code>latest.json</code>, depuis les versions publiées du projet sur GitHub (github.com, qui redirige vers objects.githubusercontent.com). La requête ne contient ni identifiant, ni compte, ni donnée d'utilisation&nbsp;; comme pour toute requête web, GitHub reçoit l'adresse IP et les informations de connexion habituelles, selon la <a href="https://docs.github.com/fr/site-policy/privacy-policies/github-general-privacy-statement">déclaration de confidentialité de GitHub</a>. Une mise à jour n'est téléchargée qu'après accord explicite.</p>
      <p>La version du Microsoft Store ne fait pas cette recherche&nbsp;: c'est le Store qui installe ses mises à jour.</p>

      <h2 id="corrections">Corrections des recueils et Bibles</h2>
      <p>À chaque lancement, Verso, y compris dans sa version Microsoft Store, demande à GitHub (<code>api.github.com</code>) si les recueils et Bibles fournis avec Verso ont été corrigés, et télécharge automatiquement les fichiers qui ont changé. La requête indique seulement le numéro de version de Verso&nbsp;: elle ne contient aucune information sur l'utilisateur ni sur ses contenus. Comme pour la recherche de mises à jour, GitHub reçoit l'adresse IP et les informations de connexion habituelles. Sans connexion Internet, Verso garde les fichiers déjà installés.</p>

      <h2 id="signalements">Signalements et suggestions</h2>
      <p>Les entrées <strong>Signaler un problème…</strong> et <strong>Suggérer une idée…</strong> du menu Aide ouvrent un formulaire, de même que le bouton <strong>Signaler une erreur</strong> d'un chant fourni avec Verso, qui y inscrit la référence du chant. Rien n'est envoyé avant un clic sur Envoyer. Le formulaire est alors transmis en HTTPS à <code>versoprojection.app</code>, qui le fait suivre par e-mail au développeur de Verso. Il contient&nbsp;:</p>
      <ul>
        <li>le type (problème ou idée) et le message&nbsp;;</li>
        <li>l'adresse e-mail, seulement si elle est saisie (facultative, elle ne sert qu'à permettre une réponse)&nbsp;;</li>
        <li>les fichiers joints, le cas échéant (5 au plus, par exemple des captures d'écran ou un recueil)&nbsp;;</li>
        <li>la version de Verso, le nom du système (macOS ou Windows) et la langue de l'interface.</li>
      </ul>
      <p>Rien d'autre de l'ordinateur n'est inclus. Le <a href="./#contact">formulaire de contact</a> du site passe par le même serveur&nbsp;: il envoie l'objet choisi, le message, l'adresse e-mail (obligatoire dans ce formulaire), les pièces jointes et la langue de la page.</p>
      <p>Pour limiter les abus, le serveur compte les envois par adresse IP sur la dernière heure, à partir d'une empreinte irréversible de l'adresse et non de l'adresse elle-même.</p>
      <p>Les messages ne sont conservés dans la boîte de réception du développeur que le temps utile au suivi d'une question, d'un problème ou d'une idée, et ne sont transmis à personne. La suppression d'un message envoyé peut être demandée à tout moment (voir <a href="#contact">Contact</a>).</p>

      <h2 id="synchronisation">Synchronisation des recueils</h2>
      <p>Verso peut partager des recueils par un dépôt Git, mais uniquement sur les ordinateurs où cela a été configuré à la main avec un fichier <code>sync.json</code>. Sinon, cette fonction est inactive. Une fois configurée, Verso utilise le programme Git installé sur l'ordinateur pour télécharger et publier les recueils vers le dépôt indiqué dans ce fichier, avec les identifiants enregistrés par le système&nbsp;; les modifications publiées portent le nom de l'ordinateur. Verso n'enregistre jamais lui-même ces identifiants.</p>

      <h2 id="site">Ce site</h2>
      <p>versoprojection.app ne dépose aucun cookie et n'utilise aucune mesure d'audience. Sa police est servie par le site lui-même. Pour fonctionner, ses pages font aussi ces requêtes&nbsp;:</p>
      <ul>
        <li>la page d'accueil interroge l'API de GitHub pour connaître la dernière version et relier les boutons de téléchargement&nbsp;;</li>
        <li>le mode d'emploi charge deux bibliothèques depuis cdnjs (Cloudflare) et son texte depuis GitHub&nbsp;;</li>
        <li>le formulaire de contact de l'accueil n'envoie le message qu'au serveur de ce site, et seulement après un clic sur Envoyer (voir <a href="#signalements">Signalements et suggestions</a>).</li>
      </ul>
      <p>Ces services reçoivent l'adresse IP et les informations habituelles du navigateur quand celui-ci les contacte. Comme pour tout site, l'hébergeur peut conserver des journaux de serveur standard (adresse IP, date, page demandée) pour la sécurité et la maintenance.</p>

      <h2 id="contact">Contact et modifications</h2>
      <p>Pour toute question sur cette politique, ou pour demander la suppression d'un message, trois voies sont possibles&nbsp;: le <a href="./#contact">formulaire de contact</a>, l'entrée <strong>Signaler un problème…</strong> du menu Aide de Verso, ou l'adresse <a href="mailto:verso@akurba.com">verso@akurba.com</a> indiquée dans la fenêtre À propos de Verso.</p>
      <p>Si Verso venait à envoyer d'autres données, cette page serait mise à jour avant la publication de la version concernée, et la date ci-dessus changerait.</p>
    </article>
  </main>

  <?php include __DIR__ . '/../_partials/footer.php'; ?>
  <script>document.getElementById("year").textContent = new Date().getFullYear();</script>
</body>
</html>
