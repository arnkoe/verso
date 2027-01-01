# Verso

*[English](README.md)*

Verso est un logiciel gratuit pour projeter des chants, des textes de la Bible, des PDF et des images pendant le culte, sur un grand écran ou un vidéoprojecteur. Pour Windows et Mac, en français et en anglais.

![La fenêtre opérateur de Verso, avec un chant projeté](website/img/songs-fr.webp)

- **Mode d'emploi** (aussi sur [versoprojection.app](https://versoprojection.app/fr/guide.html)) : [installer](#installer-verso), [mettre à jour](#mettre-à-jour-verso), [se servir de Verso](#se-servir-de-verso), [vos contenus](#vos-chants-vos-bibles-vos-documents), [réglages](#réglages), [aide et contact](#aide-et-contact)
- **Formats de fichiers**, pour préparer ou convertir des recueils et des Bibles : [Verso](#format-verso), [OpenLyrics](#openlyrics), [Zefania XML](#zefania-xml)
- **Développement** : [commandes](#développement), [structure du code](#structure-du-code), [build Microsoft Store](#build-microsoft-store-msix)

<!-- website:start -->

## Installer Verso

Allez sur **[versoprojection.app](https://versoprojection.app/fr/)** et cliquez sur le bouton de téléchargement : il choisit la bonne option pour votre ordinateur.

### Sur Windows

Le bouton ouvre le **[Microsoft Store](https://apps.microsoft.com/detail/9NWQB0RHD7SQ)**, où Verso s'appelle **Verso Projection**. Il n'y a aucun avertissement à l'installation, et le Store s'occupe des mises à jour.

### Sur Mac

Le bouton télécharge le fichier `.dmg` qui convient à votre Mac.

1. Ouvrez le fichier `.dmg` téléchargé.
2. Dans la fenêtre qui s'ouvre, **glissez l'icône de Verso sur le dossier Applications**.
3. Ouvrez Verso depuis le dossier Applications. Si macOS demande une confirmation parce que l'app a été téléchargée sur Internet, cliquez sur **Ouvrir**.

Verso est signé et vérifié par Apple. Les mises à jour s'installent ensuite depuis Verso.

### Depuis GitHub

Les fichiers d'installation se trouvent aussi sur la [page des **versions** (« Releases »)](https://github.com/arnkoe/verso/releases/latest), dans la section **Assets**, en bas de la dernière version.

| Votre ordinateur | Fichier à télécharger |
| --- | --- |
| Windows | celui dont le nom finit par `setup.exe` |
| Mac récent (puce Apple, depuis 2020) | le `.dmg` dont le nom contient `aarch64` |
| Mac plus ancien (puce Intel) | le `.dmg` dont le nom contient `x64` |

Pour savoir quel Mac vous avez : menu Pomme (en haut à gauche) → **À propos de ce Mac**. La ligne « Puce » ou « Processeur » l'indique. L'installation se fait ensuite comme [ci-dessus](#sur-mac).

Sur Windows, quand vous lancez le fichier `setup.exe`, une **fenêtre bleue** peut s'afficher : « Windows a protégé votre ordinateur ». **C'est normal : ce n'est pas un virus.** Verso est un petit logiciel gratuit, qui n'a pas acheté le coûteux certificat de Microsoft. Pour continuer :

1. Cliquez sur **« Informations complémentaires »**.
2. Cliquez sur le bouton **« Exécuter quand même »** qui apparaît.

L'installation se poursuit alors normalement. Cette manipulation n'est à faire qu'une fois : les mises à jour s'installent ensuite depuis Verso.

## Mettre à jour Verso

Installé depuis le Microsoft Store, Verso est mis à jour par le Store. Dans les autres cas, il vérifie discrètement au démarrage s'il existe une version plus récente :

1. Un lien **Mise à jour disponible** apparaît dans la fenêtre principale, sous le message de la page vide. Il ouvre les **Réglages**.
2. Sur la ligne **Mises à jour**, le bouton **Installer et redémarrer** installe la nouvelle version et redémarre Verso. L'état de la mise à jour s'affiche sur cette ligne, à côté du numéro de version.

Vous pouvez aussi lancer la vérification vous-même, dans la rubrique **Général** des Réglages.

## Se servir de Verso

Vous travaillez dans la fenêtre **opérateur**, sur votre ordinateur ; ce que vous y choisissez s'affiche en plein écran sur le vidéoprojecteur, dans une seconde fenêtre.

La fenêtre opérateur a quatre onglets : **Chants**, **Bible**, **PDF** et **Images**. Le principe est le même partout : cherchez un contenu ou choisissez-le dans la liste, sélectionnez-le, et il s'affiche sur le vidéoprojecteur. Tout peut se faire à la souris comme au clavier.

L'interface existe en **anglais** (par défaut) et en **français** ; vous pouvez changer de langue à tout moment dans les [Réglages](#réglages).

### Parcourir les listes

Tant que le champ de recherche est vide :

- l'onglet **Chants** liste vos recueils. Cliquez sur un recueil pour voir tous ses chants ; s'il n'y a qu'un recueil, ses chants s'affichent directement ;
- l'onglet **Bible** liste les livres de la traduction choisie. Cliquez sur un livre pour voir la grille de ses chapitres.

Au-dessus de la liste, la ligne qui porte le nom du recueil ou du livre ramène à la liste précédente (**Échap** au clavier).

### Chercher

- **Chants** : la recherche porte sur le recueil ouvert, ou sur tous si aucun ne l'est. Elle est tolérante : elle ignore les accents, les apostrophes et la ponctuation, accepte plusieurs mots, et trouve un chant par son numéro comme par ses premiers mots (incipit).
- **Bible** : dans un livre ouvert, un numéro seul désigne un de ses chapitres ; une saisie qui contient un nom de livre (`jean 3`) cherche dans toute la Bible.
- **PDF** et **Images** : la recherche porte sur le nom des fichiers, avec la même tolérance.

La croix du champ efface la saisie.

### Projeter

Les boutons se trouvent sous l'aperçu de la projection :

| Bouton | Clavier | Effet |
| --- | --- | --- |
| **Précédent** et **Suivant** | `↑` et `↓` | projettent la strophe, le verset ou la page d'avant et d'après |
| **Projeter** | `Cmd/Ctrl P` | ouvre la fenêtre de projection sur l'écran choisi dans les [Réglages](#projection) |
| **Masquer** | `Cmd/Ctrl M` | remplace temporairement le contenu projeté par un écran blanc |

Les raccourcis de **Projeter** et de **Masquer** sont rappelés sur les boutons. Ils fonctionnent aussi quand la fenêtre de projection est active : `Cmd/Ctrl M` vide l'écran sans fermer ni réduire la fenêtre, `Cmd/Ctrl P` réaffiche le dernier contenu projeté.

Pour fermer la fenêtre de projection, passez la souris sur l'aperçu et cliquez sur la croix, ou appuyez sur **Échap** dans cette fenêtre.

Quand vous rouvrez Verso, il reprend ce qui était projeté la dernière fois.

### Raccourcis clavier

Des raccourcis clavier permettent de changer d'onglet, de chercher et de projeter sans la souris. La liste complète, toujours à jour, s'ouvre par **Aide → Raccourcis clavier**, ou avec le bouton **Raccourcis clavier** affiché dans la fenêtre principale tant qu'aucun contenu n'est sélectionné. Elle se ferme avec sa croix, avec **Échap**, avec `Cmd/Ctrl W` ou d'un clic en dehors.

## Vos chants, vos Bibles, vos documents

### Les contenus fournis avec Verso

Verso est livré avec des contenus gratuits, prêts à l'emploi :

- les recueils **Reflets 4** et **Hymnes et Cantiques (révisés)** ;
- les Bibles **Darby**, **Darby révisée** (Bibles et Publications Chrétiennes, CC BY-NC-ND 4.0) et **Louis Segond 1910**.

Ces recueils et ces Bibles sont les mêmes pour tous et ne peuvent être ni modifiés ni supprimés.

- **Mises à jour** : Verso les tient à jour lui-même. Au lancement, il télécharge depuis GitHub les corrections publiées, sans rien vous demander et sans envoyer d'information sur vous ou vos contenus. Sans connexion Internet, il garde la version déjà installée. Vos propres recueils et Bibles ne sont jamais modifiés par ces mises à jour.
- **Une faute dans un chant ?** Ouvrez-le et cliquez sur **Signaler une erreur** : le formulaire de signalement s'ouvre avec la référence du chant déjà remplie. Décrivez l'erreur, puis cliquez sur **Envoyer** : la correction profitera à tout le monde.
- **Un contenu ne vous sert pas ?** Décochez **Afficher** dans **Réglages → Recueils** (ou **Bibles**) : il disparaît de la recherche et du choix des traductions. Recochez la case pour le retrouver.

Si vous aviez modifié l'un de ces recueils avec une version précédente de Verso, la version fournie avec Verso remplace la vôtre. Les Bibles déjà présentes sont reconnues à leur code interne, même si le fichier ne s'appelle pas `bible-<code>.json`. À la première installation, Verso ajoute aussi deux images de projection, s'il n'y a encore aucune image compatible ; vous pouvez les supprimer.

### Ajouter des PDF et des images

Faites-les glisser sur la fenêtre opérateur, quel que soit l'onglet affiché, ou cliquez sur le bouton **+** à droite du champ de recherche des onglets **PDF** et **Images**.

- Verso les copie dans son dossier `pdf` ou `images`, affiche l'onglet du premier fichier ajouté et le sélectionne, sans changer ce qui est projeté.
- Les fichiers d'un autre type sont ignorés.
- Un fichier qui porte le même nom qu'un fichier déjà présent le remplace ; s'il est à l'écran, sa nouvelle version s'affiche dès que vous le projetez à nouveau.

Vous pouvez aussi les ajouter et les supprimer dans les [Réglages](#recueils-bibles-pdf-et-images), ou les déposer directement dans le dossier `pdf` ou `images` du [dossier Verso](#le-dossier-verso).

### Ajouter un recueil ou une Bible

Dans **Réglages → Recueils** (ou **Bibles**), sous la liste, cliquez sur **Ajouter un recueil…** (ou **Ajouter une Bible…**), puis sur **Choisir les fichiers…** (**Choisir un fichier…** pour une Bible). La fenêtre ajoute un seul recueil ou une seule Bible à la fois ; les formats acceptés sont rappelés sous le bouton.

| Format | Fichiers à choisir | Nom et code |
| --- | --- | --- |
| **Verso** (`.vsongs` pour un recueil, `.vbible` pour une Bible) | un fichier | ceux du fichier : les champs **Nom** et **Code** sont masqués |
| **OpenLyrics** (recueil) | les fichiers `.xml` du recueil, plusieurs à la fois, ou une archive `.zip` qui les contient | à saisir une fois les fichiers choisis ; avec un seul fichier, son nom est proposé comme **Nom** |
| **Zefania XML** (Bible) | un seul fichier `.xml` (les archives `.zip` ne sont pas acceptées) | préremplis à partir du fichier quand il les indique : vérifiez-les ou complétez-les |

Le code s'affiche devant le numéro des chants (`ALF 12`), ou sert à choisir la traduction dans l'onglet Bible.

- Un **fichier Verso** peut remplacer un recueil ou une Bible qui porte le même code : Verso demande avant de le faire. S'il s'agit d'un contenu fourni avec Verso, l'ajout est refusé.
- Un import **OpenLyrics** ou **Zefania** ne remplace jamais un contenu existant : **Ajouter** reste désactivé tant que les deux champs ne sont pas remplis, et tant qu'un recueil ou une Bible utilise déjà ce nom ou ce code. Le résultat s'affiche en bas de la fenêtre (« 128 chants ajoutés. », « 1 Bible ajoutée. »).

> N'importez que des Bibles du domaine public ou dont la licence permet la projection en assemblée : de nombreux fichiers Zefania circulent sans que leur diffusion soit autorisée.

### Renommer, exporter ou supprimer

Dans **Réglages → Recueils** (ou **Bibles**), la ligne de chacun de vos recueils et de vos Bibles propose :

- **Modifier** : ouvre une fenêtre avec son **Nom** et son **Code**. Changez l'un, l'autre ou les deux, puis cliquez sur **Enregistrer**. Un nom ou un code déjà utilisé par un autre recueil ou une autre Bible est refusé. Les chants et les versets ne changent pas, et la projection en cours n'est pas interrompue.
- **Exporter** : ouvre un menu de deux formats. **Verso** (`.vsongs` ou `.vbible`) permet de transmettre le recueil ou la Bible à un autre utilisateur de Verso ; **OpenLyrics (.zip)** pour un recueil, ou **Zefania XML (.xml)** pour une Bible, permet de l'ouvrir dans d'autres logiciels de projection. **Échap** ou un clic ailleurs ferme le menu sans exporter.
- **Supprimer**.

Les contenus fournis avec Verso ne peuvent être ni modifiés ni supprimés : vous pouvez seulement choisir de les afficher ou non.

### Modifier un chant

Quand un chant de l'un de vos recueils est ouvert, le bouton **Modifier** (au-dessus de la liste des strophes) ouvre une zone de texte pour corriger les paroles sans toucher au fichier du recueil. **Sauvegarder** enregistre les changements dans le recueil ; **Annuler** referme la zone sans rien modifier.

Pour un chant fourni avec Verso, le bouton **Signaler une erreur** le remplace (voir [Les contenus fournis avec Verso](#les-contenus-fournis-avec-verso)).

Le texte suit une mise en forme simple :

- Les strophes, refrains et autres sections sont séparés par une **ligne vide**.
- La **première ligne** d'un bloc indique son type, en une ou deux lettres : `S` pour strophe, `R` pour refrain, `P` pour pont, `I` pour introduction, `O` pour final, `PC` pour pré-refrain. Ajoutez un numéro si besoin (`S2`). `Transition`, `Solo` et `Autre` s'écrivent en entier.
- Sans type reconnu, le bloc est traité comme une strophe, numérotée à la suite de la précédente : vous pouvez donc saisir les paroles sans aucune étiquette.
- Les lignes suivantes forment le texte projeté ; chaque retour à la ligne commence un nouveau vers.

Exemple :

```
S1
Première ligne de la strophe.
Deuxième ligne.

R
Texte du refrain.
```

Les noms complets (`Strophe 1`, `Refrain`, `Pont`…) fonctionnent aussi.

### Le dossier Verso

Verso range tout dans un dossier nommé **`Verso`**, parmi les données d'application de votre compte. Inutile d'en connaître l'emplacement : dans **Réglages → Général**, cliquez sur **Ouvrir dans le Finder** (ou **Ouvrir dans l'explorateur** sous Windows) à côté de « Dossier Verso ».

| Élément | Contenu |
| --- | --- |
| `songbooks` | vos recueils de chants (un fichier par recueil) |
| `bibles` | vos traductions de la Bible (un fichier par traduction) |
| `pdf` | les documents PDF à projeter |
| `images` | les images à projeter |
| `settings.json` | vos réglages : l'écran de projection, la Bible par défaut (la dernière choisie), la langue, la disposition et la police du texte projeté, les thèmes clair ou sombre. Ils sont conservés lors des mises à jour. |

## Réglages

Ouvrez les Réglages par **Verso → Réglages…** (`⌘,`) sur macOS, **Fichier → Réglages…** (`Ctrl+,`) sous Windows, ou le menu **Aide** sous Linux. Ils s'ouvrent par-dessus la fenêtre principale, avec leurs rubriques à gauche, et se ferment avec leur croix, avec **Échap** ou d'un clic en dehors.

Tant qu'ils sont ouverts, la projection reste affichée telle quelle : les raccourcis de la fenêtre principale, y compris `Cmd/Ctrl P` et `Cmd/Ctrl M`, sont sans effet.

### Général

- La langue de l'interface, que suivent aussi les menus.
- Le thème, clair ou sombre, de l'opérateur (fenêtre principale).
- L'accès au [dossier Verso](#le-dossier-verso).
- Les mises à jour : la version installée, la vérification manuelle et l'installation d'une nouvelle version.

### Projection

- **Écran de projection** : à choisir dans la liste déroulante. Ce choix est mémorisé, même quand l'écran est débranché : Verso utilise alors un autre écran en attendant, puis revient à l'écran choisi dès qu'il est rebranché et que vous cliquez sur **Projeter**.
- **Alignement du texte** : à gauche ou centré. Il s'applique à la référence, au texte et au crédit des chants et des versets.
- **Position verticale du texte** : en haut, sous la référence, ou au centre de l'écran.
- **Thème de la projection** : clair ou sombre, choisi séparément de celui de l'opérateur. Le thème sombre affiche les chants et les versets en blanc sur fond noir ; les PDF et les images gardent leurs couleurs, sur fond noir.
- **Police du texte** : **Sans serif** (Figtree, par défaut) ou **Serif** (Source Serif 4). Les deux sont livrées avec Verso, donc le texte a le même aspect sous macOS et Windows.

Ces changements sont visibles aussitôt sur le vidéoprojecteur et dans l'aperçu, même pendant une projection.

### Recueils, Bibles, PDF et Images

Chaque rubrique affiche la liste de vos éléments : vous pouvez les **Supprimer**, et en ajouter avec le bouton placé sous la liste (**Ajouter un recueil…**, **Ajouter une Bible…**, **Ajouter des PDF…** ou **Ajouter des images…**).

Pour vos recueils et vos Bibles, voir [Ajouter un recueil ou une Bible](#ajouter-un-recueil-ou-une-bible) et [Renommer, exporter ou supprimer](#renommer-exporter-ou-supprimer). Chacun de vos recueils indique sa date d'ajout. Les recueils et les Bibles [fournis avec Verso](#les-contenus-fournis-avec-verso) ont leur propre section, avec la date de leur dernière mise à jour sur votre ordinateur ; vous pouvez seulement choisir de les **Afficher** ou non.

## Aide et contact

### Signaler un problème ou suggérer une idée

Dans le menu **Aide**, choisissez **Signaler un problème…** ou **Suggérer une idée…**. Un court formulaire s'ouvre :

1. Décrivez le problème ou l'idée.
2. Ajoutez si vous le souhaitez votre adresse e-mail, pour recevoir une réponse.
3. Joignez jusqu'à 5 fichiers : avec **Joindre des fichiers…**, en les déposant sur le formulaire, ou en collant une capture d'écran copiée (`Cmd Ctrl Maj 4` sur Mac, `Win Maj S` sur Windows). La croix d'un fichier le retire.
4. Cliquez sur **Envoyer** (ou `Cmd/Ctrl Entrée`).

À savoir :

- **Fichiers acceptés** : captures d'écran (PNG, JPEG, WebP), PDF, texte, XML, JSON, fichiers Verso (`.vsongs`, `.vbible`) et ZIP, 10 Mo par fichier et 20 Mo au total. Les grandes captures sont réduites avant l'envoi.
- **Ce qui est transmis** : le message parvient à l'auteur par e-mail avec les fichiers joints, la version de Verso et le nom du système ; rien d'autre n'est transmis. Une connexion Internet est nécessaire.
- **Fermeture** : une fois un message commencé, un clic en dehors ne ferme plus le formulaire. Utilisez sa croix, **Annuler** ou **Échap**.

### À propos de Verso

**À propos de Verso** (menu **Aide**, et menu **Verso** sur macOS) s'ouvre par-dessus la fenêtre principale et se ferme comme les Réglages. Vous y trouvez la version et l'adresse de contact. Lorsqu'une mise à jour est disponible, un bouton permet de l'installer ; la vérification manuelle se fait dans **Réglages → Général**.

<!-- website:end -->

## Formats de fichiers

Cette partie et la suivante s'adressent aux personnes à l'aise avec les fichiers JSON ou le code. Vous n'en avez **pas besoin** pour utiliser Verso au quotidien.

L'ajout et l'export se font dans les Réglages : voir [Ajouter un recueil ou une Bible](#ajouter-un-recueil-ou-une-bible) et [Renommer, exporter ou supprimer](#renommer-exporter-ou-supprimer). Cette partie décrit ce que les fichiers contiennent.

| Format | Pour | Fichiers | Exemple |
| --- | --- | --- | --- |
| [Verso](#format-verso) | recueils et Bibles | un `.vsongs` par recueil, un `.vbible` par Bible (JSON) | [`songbook-abc.vsongs`](examples/songbook-abc.vsongs), [`bible-abc.vbible`](examples/bible-abc.vbible) |
| [OpenLyrics](#openlyrics) | recueils | un `.xml` par chant, ou une archive `.zip` | [`openlyrics-abc.xml`](examples/openlyrics-abc.xml) |
| [Zefania XML](#zefania-xml) | Bibles | un `.xml` par Bible | [`zefania-abc.xml`](examples/zefania-abc.xml) |

### Format Verso

Les recueils et les Bibles s'échangent au format Verso : un fichier `.vsongs` par recueil, un fichier `.vbible` par traduction. Le fichier contient le JSON décrit dans les deux sections suivantes, précédé de deux champs :

- `format` : `verso-songbook` pour un recueil, `verso-bible` pour une Bible. Verso refuse un recueil ajouté comme Bible, et inversement.
- `format_version` : version du format, `1` pour l'instant. Verso refuse un fichier d'une version plus récente que la sienne.

Ces deux champs sont facultatifs : les anciens fichiers `.json`, sans en-tête, sont aussi acceptés.

À l'ajout :

- Le recueil ou la Bible garde le nom et le code de son fichier, et remplace, après confirmation, celui qui est installé avec le même code. Un contenu fourni avec Verso ne peut pas être remplacé : les codes `HEC`, `REF`, `DRB`, `DRR` et `LSG` sont réservés.
- Le contenu est rangé dans le dossier `songbooks` ou `bibles` du dossier Verso, dans un fichier `songbook-<code>.json` ou `bible-<code>.json`, sans les deux champs. `<code>` est le code en minuscules, sans accents ni ponctuation, les espaces remplacés par des tirets : `songbook-abc.json` pour le code `ABC`, `bible-s21.json` pour le code `S21`. Verso donne lui-même ce nom au fichier, à l'ajout et quand vous changez le code dans les Réglages.
- Les champs que Verso ne connaît pas sont conservés.

L'export n'écrit pas `songbook_added_at`, que Verso remplit à l'ajout.

### Structure d'un recueil

Le fichier contient le code et le nom du recueil, puis la liste des chants :

```json
{
  "songbook_code": "ABC",
  "songbook_name": "Mon recueil",
  "songbook_added_at": "2026-03-03T17:47:00Z",
  "songs": [
    {
      "title": "Titre du chant",
      "author": "Auteur ou null",
      "copyright": "© 2001 Éditeur",
      "ccli": 1234567,
      "source_number": 1,
      "verses": [
        { "type": "verse", "number": 1, "text": "Strophe 1, ligne 1.\nLigne 2." },
        { "type": "chorus", "text": "Texte du refrain." },
        { "type": "verse", "number": 2, "text": "Strophe 2." }
      ]
    }
  ]
}
```

- `songbook_code` : code du recueil, avec au moins une lettre ou un chiffre sans accent ; le nom du fichier en est dérivé.
- `songbook_name` : nom du recueil.
- `songbook_added_at` : date et heure d'ajout du recueil à Verso (RFC 3339, UTC), affichées sous son nom dans **Réglages → Recueils**. Verso la remplit lui-même quand un recueil est ajouté ou importé, et la première fois qu'un recueil plus ancien qui n'en a pas est listé (il prend alors la date actuelle du fichier).
- `songs` : liste des chants. Chaque chant a :
  - `title` : titre, affiché et utilisé pour la recherche.
  - `author` : auteur, ou `null` s'il est inconnu. Affiché au bas de la projection tant qu'une strophe du chant est à l'écran, suivi de `copyright` s'il existe.
  - `copyright` (facultatif) : mention de copyright.
  - `ccli` (facultatif) : numéro CCLI du chant, un nombre entier. Conservé et exporté, jamais affiché.
  - `source_number` : numéro du chant dans le recueil (ou `null`).
  - `verses` : liste **ordonnée** des sections du chant. Chaque section a :
    - `type` : type de section. Valeurs : `"verse"`, `"chorus"`, `"bridge"`, `"intro"`, `"outro"`, `"prechorus"`, `"middle"`, `"solo"`, `"other"` ; strophe par défaut et pour toute valeur inconnue. Chaque type a sa propre étiquette dans la liste des strophes et sur la projection.
    - `number` : numéro de strophe (facultatif).
    - `text` : les paroles. JSON n'acceptant pas de vrai retour à la ligne dans un texte, chaque saut de ligne s'écrit `\n`.

[`examples/songbook-abc.vsongs`](examples/songbook-abc.vsongs) est un fichier complet au format Verso, à copier, à remplir avec vos chants, puis à ajouter avec **Ajouter un recueil…**.

### Structure d'une Bible

```json
{
  "bible_code": "S21",
  "bible_name": "Segond 21",
  "bible_copyright": "Éditeur - Traduction, licence CC BY-NC-ND 4.0",
  "books": [
    {
      "name": "Genèse",
      "chapters": [
        [
          "Au commencement, Dieu créa le ciel et la terre.",
          "La terre était informe et vide ; les ténèbres couvraient l'abîme.",
          "Dieu dit : « Que la lumière soit ! » et la lumière fut."
        ],
        [
          "Premier verset du chapitre 2.",
          "Deuxième verset du chapitre 2."
        ]
      ]
    },
    {
      "name": "Jean",
      "chapters": [
        ["Au commencement était la Parole, et la Parole était avec Dieu, et la Parole était Dieu."]
      ]
    }
  ]
}
```

- `bible_code` : code de la traduction, avec au moins une lettre ou un chiffre sans accent ; le nom du fichier en est dérivé.
- `bible_name` (facultatif) : nom de la traduction (par exemple `Segond 21`), affiché dans la fenêtre opérateur et dans la gestion des contenus. S'il est absent, le code est affiché à la place.
- `bible_copyright` (facultatif) : crédit de la traduction (éditeur, licence), pour les licences qui exigent l'attribution (par exemple `CC BY-NC-ND`). Affiché dans la fenêtre opérateur quand la traduction est sélectionnée, et au bas de la projection tant qu'un verset est à l'écran.
- `books` : liste **ordonnée** des livres.
  - `name` : nom du livre, utilisé pour la recherche par référence.
  - `chapters` : tableau des chapitres, chacun étant un tableau de versets.
  - La numérotation suit l'ordre : `chapters[0]` est le chapitre 1, et `chapters[0][0]` le verset 1.

[`examples/bible-abc.vbible`](examples/bible-abc.vbible) est un fichier complet au format Verso, à copier, à remplir avec votre traduction, puis à ajouter avec **Ajouter une Bible…**.

### OpenLyrics

[OpenLyrics](https://docs.openlyrics.org) est un format XML ouvert pour les chants (un fichier `.xml` par chant), utilisé notamment par OpenLP. Verso garde son propre format et ne se sert d'OpenLyrics que pour échanger des chants.

**Import**

- Verso lit les fichiers `.xml` choisis, ou ceux d'une archive `.zip`, sous-dossiers compris.
- L'import crée toujours un nouveau recueil ; il n'ajoute jamais de chants à un recueil existant.
- Avec un seul fichier, son nom sans l'extension est proposé comme **Nom** (« Cantiques-ALF.zip » donne « Cantiques-ALF ») ; un nom que vous avez tapé est gardé si vous choisissez d'autres fichiers.
- Le résultat indique aussi le nombre de fichiers ignorés (XML illisible, ou qui n'est pas un chant OpenLyrics).
- Avec plusieurs langues, seule la première est importée. Avec plusieurs `<songbook>`, Verso prend celui qui porte le nom du nouveau recueil, sinon le premier.
- Non repris : les accords (les paroles sont gardées), les commentaires, les thèmes, la tonalité, le tempo et les autres propriétés.
- Les chants sans numéro se trouvent par leur titre ou leur première ligne.
- Encodages lus : UTF-8, UTF-16 avec BOM, sinon Latin-1 (Windows-1252).

**Export** : Verso écrit une archive `.zip` contenant un fichier OpenLyrics par chant, quel que soit le nombre de chants.

**Correspondance des champs**

| OpenLyrics | Verso |
| --- | --- |
| premier `<title>` | `title` |
| tous les `<author>` | `author`, séparés par des virgules (un seul `<author>` à l'export) |
| `<copyright>` | `copyright` |
| `<ccliNo>` | `ccli` |
| `<songbook name entry>` | `source_number`, seulement si `entry` est un nombre entier sans autre caractère et qu'aucun autre chant du même import ne l'a déjà ; sinon le chant n'a pas de numéro |
| `<lines>` et `<br/>` | `text`, une ligne par `<br/>` |
| `<verseOrder>` | suivi : une section répétée (un refrain, par exemple) est recopiée à chaque fois, comme dans les recueils de Verso. Sans `<verseOrder>`, l'ordre du fichier est gardé. À l'export, `<verseOrder>` est écrit et une section répétée n'est écrite qu'une fois. |
| `v1`, `c`, `p`, `b`, `i`, `e`, `o` | `verse` (avec son numéro), `chorus`, `prechorus`, `bridge`, `intro`, `outro`, `other` |
| `m`, `s` | `middle`, `solo` ; exportés en `o`, car OpenLyrics 0.9 réserve `m` et `s` aux parties instrumentales |

[`examples/openlyrics-abc.xml`](examples/openlyrics-abc.xml) est le premier chant du recueil d'exemple au format OpenLyrics.

### Zefania XML

Zefania XML est le format d'échange de Bibles le plus courant dans les logiciels de projection libres (OpenLP, FreeShow, Quelea). Verso l'accepte à l'ajout et le convertit en `bible-<code>.json`.

**Import**

- Une Bible par import, dans un seul fichier `.xml` ; les archives `.zip` ne sont pas acceptées.
- Le format est reconnu au contenu du fichier et non à son nom : certains fichiers présentés comme « OpenSong » sont en fait du Zefania.
- Le **Nom** est prérempli avec `<title>` (sinon l'attribut `biblename`), et le **Code** avec `<identifier>` s'il contient au moins une lettre ou un chiffre sans accent ; sinon le champ reste vide. Le code peut être un trigramme comme `OST`.
- **Ajouter** reste inactif tant qu'un champ est vide, que le code n'a ni lettre ni chiffre sans accent, ou qu'une Bible porte déjà ce nom ou ce code : l'import ne remplace jamais une traduction existante.
- Une fois la Bible ajoutée, la fenêtre se ferme et « 1 Bible ajoutée. » s'affiche au bas de la fenêtre « Bibles ».

| Zefania | Verso |
| --- | --- |
| code saisi à l'import (proposé d'après `<identifier>`) | `bible_code` |
| nom saisi à l'import (proposé d'après `<title>`, sinon `biblename`) | `bible_name` |
| `<rights>`, sauf s'il indique le domaine public | `bible_copyright` |
| `BIBLEBOOK` / `b`, dans l'ordre du fichier | `books` |
| `CHAPTER cnumber` / `c`, `VERS vnumber` / `v` | `chapters`, à la position donnée par le numéro |

- **Numérotation** : le chapitre `cnumber="3"` va à `chapters[2]`, le verset `vnumber="5"` à la cinquième case. Verso ne renumérote jamais (la versification française, qui compte par exemple les titres des Psaumes comme verset 1, est conservée) : un numéro absent laisse un chapitre ou un verset vide. Une plage (`vnumber="5" e="7"`) place le texte au verset 5 et laisse 6 et 7 vides ; deux versets portant le même numéro sont mis bout à bout.
- **Texte** : les annotations (`GRAM`, numéros Strong), la mise en forme (`STYLE`) et les exposants (`SUP`) sont traversés pour garder le texte ; `BR` devient une espace ; les notes (`NOTE`), les renvois (`XREF`), les titres de section (`CAPTION`) et les introductions (`PROLOG`) sont retirés.
- **Noms des livres** : la recherche par référence s'appuie sur eux, alors que beaucoup de fichiers Zefania donnent des noms anglais. Pour les livres numérotés de 1 à 66 (`bnumber`), Verso prend les noms français de la Louis Segond (« Genèse » … « Apocalypse »), sauf si `<language>` commence par `en` (noms anglais : « Genesis » … « Revelation »). Pour une autre langue, c'est le `bname` du fichier qui est gardé. Au-delà de 66 (livres deutérocanoniques), le `bname` est gardé, sinon le livre s'appelle « Livre N » (« Book N » pour l'anglais). Si deux livres portent le même `bnumber`, leur `bname` les distingue, à défaut un rang (« Jean (2) »).
- **Encodage** : UTF-8 (avec ou sans BOM), UTF-16 avec BOM, sinon Latin-1 (Windows-1252).

[`examples/zefania-abc.xml`](examples/zefania-abc.xml) donne, une fois importé avec le nom et le code proposés, exactement [`examples/bible-abc.vbible`](examples/bible-abc.vbible).

**Export** : Verso écrit un seul fichier `.xml` (zef2005) pour toute la Bible, lisible par les autres logiciels de projection.

- `<title>` reprend le nom, `<identifier>` le code et `<rights>` la mention `bible_copyright` si elle existe.
- Chaque livre reçoit le `bnumber` de son nom dans la liste française ou anglaise des 66 livres ; un autre nom reçoit sa position dans une Bible de 66 livres, sinon un numéro après 66.
- `<language>` vaut `FRE` ou `ENG` si tous les livres portent les noms de l'une de ces deux listes, sinon `UND` (langue indéterminée).
- Les versets vides sont omis, sauf le dernier d'un chapitre.
- La Bible se réimporte dans Verso à l'identique, sauf une mention de domaine public, que l'import retire.

**Droits** : de nombreuses Bibles circulent en Zefania sans que leur diffusion soit autorisée. N'importez que des traductions du domaine public ou dont la licence vous permet l'usage (projection en assemblée comprise), et vérifiez la mention reprise dans `bible_copyright`.

## Développement

```bash
npm install
npm run dev      # lance l'app en mode dev
npm run build    # build de production + installeurs
npm test         # tests JavaScript
cargo test --manifest-path src-tauri/Cargo.toml   # tests Rust
```

Le mode d'emploi du site (https://versoprojection.app/fr/guide.html) reprend le texte de ce README situé entre les marqueurs `<!-- website:start -->` et `<!-- website:end -->`. Le site le relit depuis GitHub à chaque visite : il suffit de modifier ce passage et de le pousser sur `master`. Voir `website/README.md`.

### Structure du code

```
src/                       frontend (HTML/JS, pas d'étape de build)
  operator.html            fenêtre opérateur
  projection.html          fenêtre de projection
  assets/js/api.js         tous les appels au backend Rust
  assets/js/operator.js    lancement de la fenêtre opérateur, chargé en dernier
  assets/js/state.js       état partagé, onglets
  assets/js/songs.js, bible.js, media.js   contenu des onglets
  assets/js/navigation.js  parcours au clavier et raccourcis
  assets/js/preview.js, projection-window.js   aperçu, fenêtre de projection
  assets/js/projection-render.js   rendu des slides (aperçu et projection)
  assets/js/theme.js       thèmes clair et sombre (opérateur, projection)
  assets/js/settings.js    Réglages (modale de la fenêtre opérateur)
  assets/js/content-manager.js, content-import.js   contenus dans les Réglages
  assets/js/about.js       À propos, raccourcis clavier et formulaire de signalement (modales)
  assets/js/modals.js      pile des modales : focus, Échap, clic en dehors
  assets/js/updates.js     recherche et installation des mises à jour
  assets/js/i18n.js        traductions de l'interface (anglais/français)
  assets/fonts/            polices de la projection et leurs licences (SIL OFL)
  vendor/pdfjs/            pdf.js embarqué localement

src-tauri/                 backend Rust
  src/lib.rs               commandes Tauri, fenêtre de projection
  src/menu.rs              menu natif
  src/monitors.rs          écrans branchés et leurs noms
  src/storage.rs           stockage fichiers, un module par type de contenu dans src/storage/
  src/library.rs           contenus fournis avec Verso (lecture seule, masquage, mise à jour en ligne)
  src/openlyrics.rs        import/export OpenLyrics (XML, .zip)
  src/zefania.rs           import/export de Bibles Zefania XML
  resources/               recueils et Bibles fournis avec Verso + images empaquetées
  tauri.conf.json          config (fenêtres, CSP, bundle)

website/                   site https://versoprojection.app (sans étape de build)
  feedback.php             relaie « Signaler un problème » / « Suggérer une idée » par e-mail
```

### Build Microsoft Store (MSIX)

Installé depuis le Microsoft Store, Verso n'affiche aucun avertissement SmartScreen : le Store signe lui-même le paquet, gratuitement. Ce build est compilé avec la feature Cargo `store`, qui désactive l'updater intégré (c'est le Store qui installe les mises à jour).

- `src-tauri/msix/AppxManifest.xml` : manifeste du paquet ; les valeurs `{{...}}` sont remplies par le script.
- `scripts/build-msix.ps1` : rassemble `verso.exe`, les ressources et les logos, puis fabrique un `.msix` non signé avec `makeappx.exe` (Windows SDK) dans `src-tauri/target/msix/`.
- `.github/workflows/msix.yml` enchaîne les deux et dépose le `.msix` en artefact du workflow `verso-msix` (pas dans la release). `release.yml` l'appelle à chaque version ; il se lance aussi seul depuis l'onglet Actions (**Run workflow**), sans créer de release GitHub.

**Mise en place, une seule fois**

1. Créer un compte individuel gratuit sur [Partner Center](https://storedeveloper.microsoft.com), puis **Nouveau produit → Application MSIX ou PWA** et réserver le nom. « Verso » étant pris, le nom Store est **Verso Projection**, que le `DisplayName` du manifeste doit reprendre.
2. Sur la page **Identité du produit**, recopier `Package/Identity/Name`, `Package/Identity/Publisher` et `Package/Properties/PublisherDisplayName` dans les **variables** du dépôt (Settings → Secrets and variables → Actions → Variables) `MSSTORE_IDENTITY_NAME`, `MSSTORE_PUBLISHER` et `MSSTORE_PUBLISHER_DISPLAY_NAME`. Le job est ignoré tant qu'elles manquent.

**À chaque version**

- Télécharger l'artefact `verso-msix` du workflow et envoyer le `.msix` dans une nouvelle soumission Partner Center.
- Le paquet déclare le français et l'anglais : la fiche Store doit exister dans les deux langues.
- La version du paquet est celle de l'app suivie de `.0` (`0.8.0` → `0.8.0.0`).
- WebView2 n'est pas embarqué : il est fourni avec Windows 11 et Windows 10 à jour.

Le contenu de la fiche (descriptions, fonctionnalités, mots-clés, réponses au questionnaire d'âge, justification de `runFullTrust`) est dans `store/listing.md` et `store/age-rating.md`, les captures dans `store/screenshots/` (régénérées par `node store/shoot-store.mjs`). L'URL de politique de confidentialité à indiquer est https://versoprojection.app/fr/privacy.html (https://versoprojection.app/privacy.html en anglais).

**Build local sous Windows**

```powershell
npm run build -- --no-bundle --features store
./scripts/build-msix.ps1 -IdentityName "<Name>" -Publisher "CN=<...>" -PublisherDisplayName "<nom>"
```
