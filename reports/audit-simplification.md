# Audit de simplification - Verso 0.11.0

Audit du 29 décembre 2026, sur `master` à `425edd7`. Aucun code de l'application n'a été modifié.

**Suite donnée** : les douze étapes du plan et les six défauts ont ensuite été traités sur la branche `claude/audit-simplification-179b35`, un commit par sujet. Les fichiers et numéros de ligne cités plus bas décrivent l'état d'avant. Deux écarts avec le plan :

- Étape 8 : le menu n'est pas remplacé au changement de langue. `set_menu` le retirerait un instant de toutes les fenêtres sous Windows, projection comprise. Chaque élément garde donc ses deux libellés et est renommé sur place (`rs/menu.rs`).
- Étape 10 : `storage.rs` garde l'état partagé et les chemins ; les échanges de fichiers (format Verso, OpenLyrics, Zefania) ont leur module `exchange.rs`, et l'édition d'un chant reste avec les chants (`js/songs.js`).

Restent à essayer sur de vrais postes : le menu et la projection sous Windows, et le choix d'écran avec un vrai projecteur.

Références sous la forme `fichier:ligne`. `js/` désigne `src/assets/js/`, `css/` désigne `src/assets/css/`, `rs/` désigne `src-tauri/src/`. Les lignes supprimées sont des estimations.

## 1. Synthèse

**Le code est sain, bien commenté, et contient très peu de code mort.** Les 40 commandes Tauri sont toutes appelées, les traductions FR et EN ont exactement les mêmes clés, et clippy ne signale aucun élément Rust inutilisé (dix avertissements de style).

Ce qui le rend plus difficile à modifier qu'il ne devrait :

1. **Des règles tenues en double**, qui divergent déjà. La résolution d'une référence biblique existe en JS et en Rust, l'ajout d'un recueil et celui d'une Bible sont deux copies du même code, et chaque libellé du menu natif est écrit à deux ou trois endroits. C'est la cause principale : trois des six défauts de la section 3 en viennent (2, 3 et 5).
2. **Quatre fichiers qui mélangent les sujets** : `operator.js` (9 sujets), `storage.rs` (7), `settings.js` (4), `lib.rs` (4). Tous les scripts partagent une portée globale, et leur ordre de chargement compte.
3. **Aucun filet côté front.** Les 72 tests Rust (71 réussis, 1 ignoré) ne tournent dans aucun workflow, et les 5 400 lignes de JS n'ont aucun test automatique, seulement des fixtures à contrôler à l'œil.

**Par quoi commencer :** le filet de sécurité (étape 1), puis les doublons (étapes 2 à 7). Les découpages de fichiers viennent ensuite : ils déplacent du code sans en supprimer, et sont plus simples une fois les doublons partis.

Gain total estimé : environ 1 150 lignes en moins, dont 170 de fixtures.

## 2. Constats par priorité

| # | Constat | Gain | Effort | Risque | Lignes |
|---|---|---|---|---|---|
| A | Tests jamais lancés en CI, aucun test JS | Fort | Faible | Nul | + 150 |
| B | Référence biblique résolue en JS et en Rust | Fort | Moyen | Moyen | - 300 |
| C | Ajout d'un recueil et ajout d'une Bible dupliqués | Fort | Moyen | Moyen | - 185 |
| D | Menu natif : libellés répétés, éléments désignés par position | Moyen | Moyen | Moyen | - 180 |
| E | Boîte de choix d'écran presque inatteignable et hors pile des modales | Moyen | Faible | Faible | - 115 |
| F | Onglets décrits par six tables, PDF et images dupliqués | Moyen | Faible | Faible | - 75 |
| G | `storage.rs` : petites fonctions en double, listes d'extensions répétées | Moyen | Faible | Faible | - 90 |
| H | `operator.js` : neuf sujets dans un fichier | Fort | Moyen | Moyen | 0 |
| I | `storage.rs` : sept sujets dans un fichier | Moyen | Moyen | Faible | 0 |
| J | `settings.js` et `lib.rs` à découper | Moyen | Faible | Faible | 0 |
| K | Code mort et commentaires périmés | Faible | Faible | Nul | - 40 |
| L | Deux fixtures recopient le HTML à la main | Faible | Faible | Nul | - 170 |

### A. Le filet de sécurité ne se déclenche pas

- `.github/workflows/release.yml` et `msix.yml` ne contiennent ni `cargo test` ni `cargo clippy`. Une version peut être publiée avec des tests en échec.
- `lib.rs` et `sync.rs` n'ont aucun test. Pour `sync.rs`, c'est notable : `copy_songbooks` (`rs/sync.rs:152`) supprime des fichiers.
- Aucun test JS, alors que plusieurs fonctions sont pures et délicates : `findBooks`, `resolveRef`, `bestVerseMatch`, `textToVerses`, `findSavedMonitor`.
- L'API simulée des fixtures est plus tolérante que le vrai code. Son `bible_search` (`tests/fixtures/operator-song-stub.js:80`) accepte un nom de livre plus long que celui de la Bible, ce que Rust refuse. Elle masque ainsi le défaut 2.

### B. La référence biblique est résolue deux fois

- Le front résout déjà la saisie : `foldAccents`, `findBooks` et `resolveRef` (`js/operator.js:580-625`). Il n'envoie ensuite que « nom exact chapitre » (`js/operator.js:867-870`), seul appel de `bible_search`.
- Rust refait le même travail : `strip_accents`, `find_books`, `parse_ref` et la recherche par nom de livre (`rs/bible_search.rs:33-174`, `225-287`). Les versets isolés, les plages et la réponse `Books` ne servent plus au front.
- Les deux versions diffèrent : apostrophes unifiées en JS seulement, noms de plusieurs mots refusés par `parse_ref`. Un cas particulier a dû être ajouté pour « Song of Solomon » (`rs/bible_search.rs:231-246`).

**Proposition :** une commande `bible_chapter(bible_code, book, chapter)` qui cherche par nom exact. Le changement de traduction doit d'abord convertir le nom du livre : `openBookName` (`js/operator.js:813`) sait déjà le faire, par nom puis par rang.

### C. Deux boîtes d'ajout presque identiques

- `js/settings.js:783-970` (recueils) et `1016-1191` (Bibles) : même état, mêmes contrôles, même gestion du focus, même enchaînement avec « Remplacer ». Le HTML est lui aussi en double (`zefImportModal` et `olImportModal` dans `src/operator.html`).
- La règle « nom ou code déjà pris » est écrite trois fois en JS : `_renderContentEdit`, `_olConflicts` et `_bibleConflicts` (`js/settings.js:638`, `836`, `1107`). Elles diffèrent : un code sans lettre ni chiffre est signalé pendant la saisie pour une Bible, mais pas à l'ajout d'un recueil.
- Côté Rust, les mêmes contrôles et messages sont répétés dans `import_zefania_into`, `import_openlyrics` et `rename_content_in` (`rs/storage.rs:1197`, `1238`, `1346`).
- Les noms trompent : les classes `zef-*` et les clés `openlyrics.*` servent aux deux boîtes.

**Proposition :** une seule boîte pilotée par une description du type (formats, textes, appels), et une fonction de contrôle par langage. Les contrôles Rust restent la référence, ceux du JS donnent le retour immédiat.

### D. Menu natif

- `build_app_menu` (`rs/lib.rs:834-1013`) écrit les libellés en français ou en anglais, puis `set_menu_language` (`rs/lib.rs:1141-1350`) les réécrit tous.
- Les éléments prédéfinis y sont désignés par leur position (`set_predefined_text(&app_menu, 7, …)`). Ajouter une ligne ou un séparateur décale les libellés sans erreur de compilation.
- Le menu Aide est écrit deux fois à l'identique, pour macOS et pour Windows (`rs/lib.rs:950-981`).

**Proposition :** construire le menu directement dans la langue voulue et le remplacer par `app.set_menu(...)` au changement de langue. Vérifié dans Tauri 2.11.2 : `set_menu` existe et les éléments prédéfinis acceptent un texte.

### E. Choix d'écran au lancement

- La boîte ne s'ouvre que s'il y a plusieurs écrans et qu'aucun n'est secondaire (`js/operator.js:1807-1808`). Or est « principal » tout écran placé à la position de l'écran principal (`rs/lib.rs:652`) : il faut donc que tous les écrans soient superposés. Avec trois écrans distincts, vérifié en fixture, le premier écran secondaire est pris sans demander.
- Elle a son propre code de modale (`js/operator.js:1843-1893`), ses styles (`css/operator.css:1195-1250`) et une exception dans `js/modals.js:66`.

**Décision à prendre :** la supprimer (recommandé, le choix existe dans les Réglages), ou la proposer vraiment à partir de deux écrans secondaires, avec `_openModal`.

### F. Onglets, PDF et images

- Un même onglet porte plusieurs noms selon l'endroit : `cantiques`, `song`, `songbooks`, `searchCantiques`, `panelCantique`, ou encore `images` et `image`.
- Ces correspondances sont réécrites dans `switchSideTab`, `showPanel`, `activeTabHasContent`, `browseBack`, `searchListEl` et `tabSearchInput` (`js/operator.js:123-215`, `1336`, `1519`).
- PDF et images ont chacun leur chargement, leur liste, leur filtre et leur remise à zéro, presque ligne pour ligne (`js/operator.js:962-989`, `1072-1091`, `1496-1511`).

**Proposition :** une table unique `TABS` (panneau, liste, champ, type) et une liste de médias commune. Garder les identifiants HTML actuels : les renommer toucherait CSS et fixtures sans gain réel.

### G. Petits doublons Rust

- `book_slug` et `bible_slug` sont identiques, sauf le nom de repli (`rs/storage.rs:205`, `224`).
- `media_dir` et `content_dir` sont identiques (`247`, `729`), et `songbooks_dir` et `bibles_dir` en sont des cas particuliers.
- Le code d'un recueil est calculé à quatre endroits : `book_code`, `songbook_label`, `songbook_code` et `import_content` (`838`, `873`, `930`, `1030`).
- `load_songs` et `with_songs` répètent la même lecture (`434`, `455`).
- Les extensions d'images sont listées quatre fois en Rust (`rs/lib.rs:166`, `213`, `rs/storage.rs:344`, `583`) et deux fois en JS (`js/operator.js:1147`, `js/settings.js:371`).
- `list_pdfs` et `list_images` peuvent devenir une commande `list_media(kind)`.

### H, I, J. Découpages proposés

Déplacements purs, sans changement de comportement. Les scripts restent des scripts classiques.

**`operator.js`**, à charger dans cet ordre, `operator.js` en dernier :

| Fichier | Contenu actuel | Lignes |
|---|---|---|
| `songs.js` | recueils, liste et chant affiché (218-470) | 250 |
| `song-editor.js` | types de sections, conversion texte, édition (1618-1763) | 150 |
| `bible.js` | livres, références, chapitres, versets (472-956) | 485 |
| `media.js` | PDF, images, ajout de fichiers (958-1220) | 260 |
| `preview.js` | aperçu et repères « en projection » (1228-1332) | 105 |
| `navigation.js` | curseur, flèches, raccourcis (1334-1615) | 280 |
| `projection-window.js` | choix d'écran, ouverture, fermeture (1765-1895) | 130 |
| `sync.js` | synchronisation et mise à jour des contenus (2004-2133) | 135 |
| `operator.js` | état, réglages, `project()`, onglets, démarrage, clics | 390 |

Point d'attention : du code s'exécute dès le chargement (`loadSongCache()` ligne 260, `_restoreSettings()` ligne 70). C'est déjà ce qui oblige à répéter en toutes lettres `'verso.projectionMonitor'` et `'verso.defaultBible'` (lignes 52-53), dont les constantes sont déclarées bien plus bas (481 et 1767). Il faut regrouper ces lancements à la fin de `operator.js`.

**`storage.rs`** (1 573 lignes hors tests) : `paths.rs`, `songs.rs`, `bibles.rs`, `content.rs` (liste, ajout, renommage, suppression, export), `settings.rs`, `projection_state.rs`. Chaque test suit son module.

**`settings.js`** : `pop-menu.js` (menus et listes déroulantes), `content-manager.js` (liste, suppression, modification, export), `content-import.js` (boîte d'ajout). La fenêtre et les réglages simples restent.

**`lib.rs`** : `menu.rs` et `monitors.rs`. Il ne reste que les commandes et le démarrage.

### K. Code mort et commentaires périmés

Usages cherchés dans tout le dépôt, noms construits dynamiquement compris :

- Clés i18n `monitor.screen`, `list.noBible` et `book.other` (`js/i18n.js:43`, `279`, `297` et équivalents anglais).
- CSS : `--live-hover` (`css/operator.css:43`), `.monitor-foot` (`779`), `#text-content` (`css/projection-content.css:226`).
- `.action-bar` : bloc toujours masqué, « conservé pour le JS » qui ne s'en sert pas (`css/operator.css:1192`, `src/operator.html:121`, `tests/fixtures/operator-pdf.html:43`).
- Règle « compat » `.search-box input[type=text]` (`css/operator.css:472-482`) : copie de `.search-input`, que portent les quatre champs.
- Champs envoyés et jamais lus par le front : `verse_count` et `author` de `SongSummary`, `scale` de `MonitorInfo`, `message` de `SyncOutcome`, le chant renvoyé par `update_song`.
- `_targetSlideSize()` (`js/operator.js:1269`) : une fonction pour deux constantes.
- Commentaires sur l'ancienne version PHP, sur `save_songs` (disparue), sur la « modale Paramètres » ; documentation d'`applyI18n` séparée de sa fonction (`js/i18n.js:598`) ; fonds natifs annoncés comme ceux de `--bg` alors que le clair vaut `#f8f9fb` et `--bg` `#fff` (`rs/lib.rs:392`).

### L. Fixtures statiques

`operator-bible.html` et `operator-pdf.html` recopient le HTML de l'opérateur, qui a changé depuis (`.action-bar`, ligne de retour absente). `operator-browse.html` charge la vraie page : la compléter avec des PDF simulés permet de supprimer les deux autres.

## 3. Défauts rencontrés

Hors du périmètre de la simplification, non corrigés. Chacun mérite un commit `fix` séparé.

1. **Perte de données à l'édition d'un chant.** Le texte de l'éditeur n'écrit le numéro que pour les strophes (`js/operator.js:1653-1663`). Enregistrer un chant qui a un « refrain 2 » efface donc ce numéro. Vérifié en fixture ; le recueil REF contient 18 refrains numérotés. Seuls les recueils modifiables sont touchés, donc aussi les recueils officiels sur un poste synchronisé, qui publie ensuite la perte.
2. **Changement de traduction sans effet** quand le livre ne porte pas le même nom, par exemple vers une Bible anglaise importée. « Actes des Apôtres 2 » ne donne ni chapitre ni message, « Genèse 2 » donne « Référence introuvable ». Vérifié en exécutant le code Rust. Les trois Bibles fournies ont les mêmes noms et ne sont pas concernées. Corrigé par l'étape 3.
3. **La marque du PDF ou de l'image ouverts disparaît** de la liste dès que la fenêtre reprend le focus : `renderPdfList` et `renderImageList` ne la reposent pas, contrairement aux chants. Vérifié en fixture. Corrigé par l'étape 6.
4. **Changer de langue pendant l'édition d'un chant** réaffiche les strophes sous l'éditeur (`js/operator.js:1976`). Vérifié en fixture.
5. **Les raccourcis restent actifs sous la boîte de choix d'écran** : une flèche projette une strophe. Vérifié en fixture. Corrigé par l'étape 5.
6. **Des erreurs restent en français dans l'interface anglaise**, faute de passer par `msg!` : `rs/bible_search.rs:265`, `rs/lib.rs:70`, `83`, `rs/storage.rs:409-411`, `496`, `545-546`.

Pour l'audit de performance : `load_bible` copie la Bible entière à chaque chapitre demandé (`rs/storage.rs:534`).

## 4. Plan

Chaque étape se fusionne seule. « Fixtures » renvoie à `tests/fixtures/README.md`.

| Étape | Contenu | Constat | Vérification |
|---|---|---|---|
| 1 | Workflow `cargo test` + `node --test` à chaque push ; premiers tests JS (section 5) | A | Le workflow passe, puis échoue sur un test cassé exprès |
| 2 | Retirer le code mort et les commentaires périmés | K | `cargo test`, `git grep` de chaque nom, fixtures Chant, Parcours et Réglages |
| 3 | Convertir le nom du livre au changement de traduction, puis `bible_chapter` ; aligner les deux API simulées | B | Tests de la section 5, fixture Parcours : Psaume/Psaumes, livre à un chapitre, verset projeté conservé |
| 4 | Boîte d'ajout commune, contrôle du nom et du code unifié | C | Fixture Réglages : tous les cas du README, focus et Échap compris |
| 5 | Choix d'écran : supprimer la boîte ou la rebrancher | E | Fixture Chant avec 1, 2 et 3 écrans, puis essai avec un vrai projecteur |
| 6 | Table `TABS`, liste commune PDF et images | F | Fixture Parcours avec PDF et images simulés, retour de focus, Tab, Échap |
| 7 | Petits doublons Rust, `list_media` | G | `cargo test`, clippy |
| 8 | Menu natif construit dans la langue | D | App lancée sur macOS **et** Windows : langue changée deux fois, raccourcis, copier-coller |
| 9 | Découper `lib.rs` (`menu.rs`, `monitors.rs`) | J | `cargo test`, compilation macOS et Windows |
| 10 | Découper `storage.rs` | I | `cargo test`, `git diff --color-moved` |
| 11 | Découper `settings.js`, puis `operator.js`, un fichier par commit | H, J | Toutes les fixtures sans erreur console, puis l'app réelle |
| 12 | Supprimer les deux fixtures statiques, mettre à jour leur README | L | Fixture Parcours complétée |

Dépendances : 1 avant 3, 4 et 11 ; 4 avant le découpage de `settings.js` ; 6 avant celui d'`operator.js` ; 7 avant 10 ; 8 avant 9.

**Conflits possibles avec les Bibles sous licence** (`licensed-bibles-credit-819a6d`). Au moment de l'audit, cette branche est déjà contenue dans `master` et son worktree est propre, mais la session peut reprendre :

- risque élevé : étape 10, qui déplace tout `storage.rs` ;
- risque moyen : étapes 3 et 7 (`load_bible`, crédit `bible_copyright`, fonctions de code), étape 4 (messages et contrôles des Bibles) ;
- risque faible : étape 11 (sous-titre de la Bible dans `operator.js`).

Faire l'étape 10 quand aucune autre branche ne touche à `storage.rs`.

## 5. Tests à ajouter avant les étapes risquées

`node --test` suffit, sans dépendance : les fichiers étant des scripts classiques, les tests les chargent avec `node:vm`. Isoler d'abord les fonctions pures dans un petit fichier évite de simuler le DOM.

| Avant | Tests |
|---|---|
| Étape 3 | `findBooks` et `resolveRef` : « 1jean3 », « 1 Jean 3:16 », accents, apostrophes, saisie ambiguë. Conversion d'un nom : Psaume/Psaumes, français/anglais par rang, Bible de taille différente. `bestVerseMatch` avec versification décalée. Rust : nom exact, chapitre absent, crédit renvoyé |
| Étape 4 | Nom pris, code pris, les deux, casse, code sans lettre ni chiffre, contenu en cours de modification exclu. Rust : `import_openlyrics` refuse un code déjà pris |
| Étape 5 | `findSavedMonitor` : même nom à une autre position, deux écrans du même modèle, ancien nom « Monitor #N » |
| Étape 11 | Aller-retour `versesToText` puis `textToVerses` pour les neuf types dans les deux langues (échoue aujourd'hui sur les numéros, défaut 1) |
| À part | `sync.rs` : `copy_songbooks` et `songbooks_match` sur des dossiers temporaires |

## 6. Complexe pour de bonnes raisons : ne pas toucher

- **Ajustement du texte projeté** (`js/projection-render.js`) : le calcul rejoué et le plafond `cqh` contournent un défaut réel de la WebView.
- **Pile des modales** (`js/modals.js`) : elle porte les particularités de WebKit et du focus sur macOS.
- **Clics par `data-action`** : imposés par la CSP du build. C'est aussi pourquoi passer aux modules ES n'est pas conseillé, les actions étant cherchées sur `window`.
- **`settings.json` et sa copie `localStorage`** : la copie évite un flash de thème ou de langue au démarrage.
- **Noms d'écrans macOS et Windows**, et fenêtre Raccourcis différente sous Windows : contournements documentés.
- **`check_writable` et `check_personal`** (`rs/library.rs:127`, `139`) : proches, mais les droits diffèrent sur un poste synchronisé.
- **Lecteurs OpenLyrics et Zefania séparés** : les règles XML diffèrent, seules deux petites fonctions sont communes.
- **Formats anciens** (recueils en tableau nu, codes français, `.json`, noms « Monitor #N ») : peu de lignes, et des fichiers d'utilisateurs en dépendent.
- **`operator.css` en un seul fichier** : bien rangé, un seul `!important`, un seul bloc réellement copié (constat K). Le découper n'apporterait rien.
- **Ajouter un bundler ou un framework** : rien dans ces constats ne le justifie.
