<?php
// Site header, shared by every page. The page sets $lang ('en' or 'fr') and
// $page ('index', 'guide', 'contact' or 'privacy') before including it.
$fr = $lang === 'fr';
$root = $fr ? '../' : '';
$file = $page === 'index' ? '' : "$page.html";
$download = ($page === 'index' ? '' : './') . ($fr ? '#telecharger' : '#download');
$self = "./$file";
$other = ($fr ? '../' : 'fr/') . $file;
$current = fn($p) => $page === $p ? ' aria-current="page"' : '';
?>
<header class="top">
    <a class="brand" href="./">
      <img src="<?= $root ?>icon.svg" alt="" width="34" height="34">
      <span>Verso</span>
    </a>
    <nav class="nav">
      <a href="<?= $download ?>"><?= $fr ? 'Télécharger' : 'Download' ?></a>
      <a href="guide.html"<?= $current('guide') ?>><?= $fr ? "Mode d'emploi" : 'User guide' ?></a>
      <span class="lang" role="group" aria-label="Langue / Language">
        <a href="<?= $fr ? $self : $other ?>" hreflang="fr" lang="fr"<?= $fr ? ' aria-current="true"' : '' ?>>FR</a>
        <a href="<?= $fr ? $other : $self ?>" hreflang="en" lang="en"<?= $fr ? '' : ' aria-current="true"' ?>>EN</a>
      </span>
    </nav>
  </header>
