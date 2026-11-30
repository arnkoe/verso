<?php
// Site footer, shared by every page. Uses $lang and $page like header.php.
$fr = $lang === 'fr';
$root = $fr ? '../' : '';
$current = fn($p) => $page === $p ? ' aria-current="page"' : '';
$contact = ($page === 'index' ? '' : './') . '#contact';
?>
<footer class="bottom">
    <div class="foot-main">
      <div class="foot-brand">
        <a class="brand" href="./">
          <img src="<?= $root ?>icon.svg" alt="" width="28" height="28">
          <span>Verso</span>
        </a>
        <p><?= $fr
          ? 'Logiciel gratuit pour projeter chants, textes de la Bible, PDF et images pendant le culte. Pour Windows et Mac.'
          : 'Free software to project songs, Bible passages, PDFs and images during worship. For Windows and Mac.' ?></p>
      </div>
      <nav class="foot-links" aria-label="<?= $fr ? 'Pied de page' : 'Footer' ?>">
        <ul>
          <li><a href="https://github.com/arnkoe/verso/releases"><?= $fr ? 'Notes de version' : 'Release notes' ?></a></li>
          <li><a href="https://github.com/arnkoe/verso">GitHub</a></li>
          <li><a href="<?= $contact ?>">Contact</a></li>
          <li><a href="privacy.html"<?= $current('privacy') ?>><?= $fr ? 'Confidentialité' : 'Privacy' ?></a></li>
        </ul>
      </nav>
    </div>
    <div class="foot-legal">
      <span class="copyright">© <span id="year">2026</span> AKurba</span>
    </div>
  </footer>
