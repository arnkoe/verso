# Fiche Microsoft Store : Verso Projection

Contenu à saisir dans Partner Center (produit « Application MSIX ou PWA », ID Store
9NWQB0RHD7SQ, éditeur AKurba). Le paquet déclare `fr-FR` et `en-US` : la fiche
doit être remplie dans les deux langues (Store listings → ajouter les deux
langues, puis remplir chacune).

Sources : `README.md`, `README.fr.md`, `website/index.php`,
`website/fr/index.php`, et le code (`src-tauri/`, `src/`). Aucune fonctionnalité
n'est inventée. Les limites indiquées entre parenthèses sont celles de Partner
Center ; les longueurs ont été vérifiées par script.

Points à garder en tête :

- Les recueils et les Bibles fournis sont **en français** (Reflets 4, Hymnes et
  Cantiques (révisés) ; Darby, Darby révisée, Louis Segond 1910). La fiche
  anglaise le dit clairement, pour qu'un utilisateur anglophone sache qu'il doit
  ajouter ses propres contenus.
- La version Store n'a pas de mise à jour intégrée (feature Cargo `store`) : les
  textes ne parlent donc pas du bouton de mise à jour ni de l'avertissement
  SmartScreen.
- La version Store télécharge en revanche au lancement, comme les autres, les
  corrections des recueils et Bibles fournis avec Verso (`src-tauri/src/library.rs`).
- « Nouveautés de cette version » vaut pour la 0.12.1 (la 0.12.0 n'a pas été soumise),
  par rapport à la 0.11.0, présente sur le Store au 2026-12-31 ; à réécrire pour chaque
  nouvelle version soumise.

---

## Champs communs (Propriétés et Options de soumission)

| Champ | Valeur proposée |
| --- | --- |
| Catégorie | **Productivité** (pas de sous-catégorie) |
| Alternative | Style de vie → Centres d'intérêt particuliers (*Lifestyle → Special interest*), si l'on préfère mettre en avant l'usage en église. À choisir dans la liste réelle de Partner Center. |
| Site web | https://versoprojection.app |
| Coordonnées du support | https://versoprojection.app (et le formulaire **Signaler un problème…** du menu **Aide**) |
| Politique de confidentialité | https://versoprojection.app/privacy.html (version française : https://versoprojection.app/fr/privacy.html). Page rédigée par une autre session : vérifier qu'elle est en ligne avant de soumettre. Elle est nécessaire car le formulaire de retour peut transmettre une adresse e-mail. |
| Copyright (les deux langues) | `© 2026 AKurba` |
| Prix | Gratuit |
| Publicité | Aucune |

### Configuration requise

Matériel minimal : **ne rien cocher** (cocher un élément masque l'app sur les
appareils qui ne l'ont pas). Matériel recommandé : **Clavier**, **Souris**.

Champs mémoire, DirectX, processeur, carte graphique : laisser vides (aucune
exigence particulière mesurée).

Configuration supplémentaire (texte libre) :

- fr-FR : `Windows 10 version 1809 ou ultérieure, 64 bits (x64). Utilise Microsoft Edge WebView2, fourni avec Windows 11 et Windows 10 à jour. Un second écran ou un vidéoprojecteur est conseillé pour la projection.`
- en-US : `Windows 10 version 1809 or later, 64-bit (x64). Uses Microsoft Edge WebView2, included with Windows 11 and up-to-date Windows 10. A second screen or a video projector is recommended for projection.`

Source : `src-tauri/msix/AppxManifest.xml` (`MinVersion="10.0.17763.0"`,
`ProcessorArchitecture="x64"`) et la section MSIX du README (WebView2 non
embarqué).

### Justification de la capacité restreinte `runFullTrust`

À coller dans Options de soumission → Capacités restreintes (en anglais, langue
des testeurs de certification) :

> Verso Projection is a packaged Win32 desktop app (built with Tauri) that needs full trust to read and write the user's songbooks, Bibles, PDFs and images in its data folder and in files the user picks for import or export, and to open a full-screen projection window on the second display or video projector chosen by the user.

Version française, si besoin :

> Verso Projection est une application de bureau Win32 empaquetée (construite avec Tauri) qui doit s'exécuter en confiance totale pour lire et écrire les recueils, Bibles, PDF et images de l'utilisateur dans son dossier de données et dans les fichiers qu'il choisit d'importer ou d'exporter, et pour ouvrir une fenêtre de projection plein écran sur le second écran ou le vidéoprojecteur qu'il a choisi.

---

## fr-FR

### Description (10 000 caractères au plus)

```text
Verso Projection affiche chants, versets de la Bible, PDF et images sur un grand écran ou un vidéoprojecteur pendant le culte.

Vous travaillez dans la fenêtre opérateur, sur votre ordinateur ; ce que vous y choisissez s'affiche en plein écran sur le projecteur, dans une seconde fenêtre.

Verso est pensé pour les cultes qui ne sont pas préparés à l'avance : dès qu'un chant est proposé ou qu'un verset est cité, vous tapez son numéro ou sa référence et il s'affiche aussitôt. Tout se pilote au clavier ; la souris reste possible, mais elle n'est pas nécessaire.

CHANTS
Retrouvez un chant par son numéro, par quelques mots du titre ou par le début d'une strophe. La recherche ignore les accents et les apostrophes. Les flèches font défiler les strophes. Une faute dans un chant de l'un de vos recueils ? Le bouton Modifier ouvre son texte : corrigez une strophe, ajoutez un refrain ou changez l'ordre des sections, puis enregistrez. Pour un chant fourni avec Verso, Signaler une erreur remplace Modifier : une fois publiée, la correction arrive chez tous les utilisateurs au lancement de Verso.

BIBLE
Tapez une référence, par exemple « rom8 », puis Entrée. Le verset est projeté en Louis Segond, mais l'intervenant lit la Darby ? Cliquez sur Darby : le même verset s'affiche dans cette traduction, sans avoir à le rechercher.

PDF ET IMAGES
Annonces, affiches, partitions : glissez le fichier sur la fenêtre et toutes ses pages apparaissent en vignettes. Cliquez sur une vignette, ou utilisez les flèches, pour afficher la page sur l'écran de projection, adaptée à sa taille. Les images fonctionnent de la même façon.

PENDANT LE CULTE
Projeter (Ctrl+P) ouvre la fenêtre de projection sur l'écran choisi dans les Réglages. Masquer (Ctrl+M) remplace aussitôt la projection par un écran blanc ; Ctrl+P réaffiche le dernier contenu. Au prochain lancement, Verso reprend ce qui était projeté.

VOS CONTENUS
Verso est fourni avec deux recueils de chants (Reflets 4 et Hymnes et Cantiques (révisés)), trois traductions de la Bible (Darby, Darby révisée et Louis Segond 1910) et deux images de projection. Ajoutez vos propres recueils, Bibles, PDF et images, et masquez les recueils et Bibles fournis avec Verso dont vous ne vous servez pas : tout se gère depuis les Réglages.

Les recueils s'importent et s'exportent au format OpenLyrics, et les Bibles au format Zefania XML : deux formats ouverts répandus parmi les logiciels de projection. Pour transmettre un recueil ou une Bible à une autre église qui utilise Verso, exportez-le au format Verso (fichier .vsongs ou .vbible).

GRATUIT ET SANS COMPTE
Verso est gratuit, sans compte et sans publicité. Vos chants, Bibles et documents restent sur votre ordinateur, et la projection fonctionne sans connexion Internet. L'interface est disponible en français et en anglais.

Un problème, une idée ? Dans Verso, choisissez Signaler un problème… ou Suggérer une idée… dans le menu Aide. Un court formulaire envoie votre message à l'auteur, avec des captures d'écran si vous le souhaitez (connexion Internet nécessaire pour l'envoi).
```

### Nouveautés de cette version (1 500 caractères au plus)

```text
Cette version rend Verso plus fiable : environ 80 corrections à la suite d'une campagne de tests complète, et quelques améliorations.

- Raccourcis clavier : la liste s'ouvre dans la fenêtre principale, par le menu Aide ou par le bouton affiché tant qu'aucun contenu n'est sélectionné.
- Recherche plus tolérante : les ligatures et la ponctuation sont ignorées pour les chants, et les PDF et images se trouvent eux aussi sans se soucier des accents ni de la ponctuation.
- Références bibliques : les livres en plusieurs mots et les abréviations avec point sont reconnus.
- Projection : le bas des lettres n'est plus coupé quand le texte remplit l'écran, et les retours à la ligne sont les mêmes dans l'aperçu et à l'écran.
- PDF et images : la position est conservée quand le PDF projeté est rouvert, et un fichier remplacé sous le même nom affiche sa nouvelle version.
- Éditeur de chants : les numéros de strophe et les sections sont conservés.
- Import plus robuste des fichiers OpenLyrics, OSIS et Zefania.
- Ctrl+W ferme la fenêtre.
- Les erreurs de fichier sont expliquées plus clairement, en français comme en anglais.
```

### Fonctionnalités (20 au plus, 200 caractères chacune)

1. Projetez chants, versets, PDF et images en plein écran sur un second écran ou un vidéoprojecteur
2. Fenêtre opérateur avec un aperçu de ce que voit l'assemblée
3. Recherche de chants par numéro, titre ou début de strophe, sans se soucier des accents ni des apostrophes
4. Accès direct à un passage biblique en tapant sa référence, par exemple « rom8 »
5. Le même verset dans une autre traduction, en un clic
6. Tout au clavier : rechercher, choisir, strophe ou verset suivant et précédent, changer d'onglet
7. Écran blanc immédiat (Ctrl+M) et retour au dernier contenu projeté (Ctrl+P)
8. Pages des PDF en vignettes, projetées à la taille de l'écran
9. Ajout de PDF et d'images par simple glisser-déposer sur la fenêtre
10. Correction des chants de vos propres recueils dans un éditeur de texte simple
11. Fourni avec deux recueils de chants, trois traductions de la Bible et deux images de projection
12. Import et export des recueils au format OpenLyrics
13. Import et export des Bibles au format Zefania XML
14. Partage d'un recueil ou d'une Bible avec un autre utilisateur de Verso en un seul fichier .vsongs ou .vbible
15. Choix de l'écran de projection, mémorisé d'une séance à l'autre
16. Reprise du dernier contenu projeté à la réouverture
17. Interface en français et en anglais
18. Gratuit, sans compte et sans publicité ; la projection fonctionne sans Internet
19. Signalement d'un problème ou suggestion d'idée depuis l'app, captures d'écran jointes

### Description courte (1 000 caractères au plus)

```text
Projetez chants, versets de la Bible, PDF et images sur un écran ou un vidéoprojecteur pendant le culte, depuis une fenêtre opérateur pilotée au clavier. Gratuit, sans compte, sans connexion Internet.
```

### Mots-clés de recherche (7 au plus)

1. projection église
2. culte
3. chants
4. cantiques
5. Bible
6. paroles de chants
7. vidéoprojecteur

### Copyright

`© 2026 AKurba`

### Captures d'écran (`store/screenshots/fr/`)

Ordre d'affichage conseillé ; légende à saisir pour chaque capture (200 caractères au plus).

| Fichier | Légende |
| --- | --- |
| `01-songs.png` | Retrouvez un chant par son numéro ou ses premiers mots, puis projetez-le strophe par strophe. |
| `02-bible.png` | Tapez une référence comme « jean 3 » et projetez le verset voulu ; changez de traduction en un clic. |
| `03-projection-song.png` | Ce que voit l'assemblée : la strophe en grands caractères, avec les auteurs du chant. |
| `04-song-editor.png` | Une faute dans un chant de l'un de vos recueils ? Corrigez-la directement dans Verso. |
| `05-pdf.png` | Annonces, affiches, partitions : chaque page d'un PDF se projette d'un clic. |
| `06-projection-bible.png` | Le verset projeté, avec la référence et la traduction. |

---

## en-US

### Description (10,000 characters max)

```text
Verso Projection puts songs, Bible verses, PDFs and images on a large screen or a video projector during a church service.

You work in the operator window on your computer; whatever you choose there appears full screen on the projector, in a second window.

Verso is designed for services that are not planned in advance: as soon as a song is suggested or a verse is quoted, type its number or reference and it is on screen at once. Everything can be driven from the keyboard; you can use the mouse, but you don't need to.

SONGS
Find a song by its number, a few words from its title or the start of a verse. Search ignores accents and apostrophes. The arrow keys step through the verses. A typo in a song from one of your own songbooks? The Edit button opens its text: fix a verse, add a chorus or reorder the sections, then save. For a song included with Verso, Report an error replaces Edit: once published, the correction reaches every user when Verso starts.

BIBLE
Type a reference such as "rom8", then press Return. The verse is up in one translation but the speaker is reading from another? Click that translation and the same verse appears in it, with nothing to look up again.

PDFS AND IMAGES
Announcements, posters, sheet music: drop the file onto the window and all its pages show up as thumbnails. Click a thumbnail, or use the arrow keys, to show that page on the projection screen, fitted to its size. Images work the same way.

DURING THE SERVICE
Project (Ctrl+P) opens the projection window on the screen chosen in Settings. Hide (Ctrl+M) instantly replaces the projection with a white screen; Ctrl+P brings back the last content. Next time you open Verso, it brings back what was being projected.

YOUR CONTENT
Verso comes with two French songbooks (Reflets 4 and Hymnes et Cantiques (révisés)), three French Bible translations (Darby, Darby révisée and Louis Segond 1910) and two projection images. Add your own songbooks, Bibles, PDFs and images, in any language, and hide the songbooks and Bibles included with Verso that you don't use: it is all managed from Settings.

Songbooks are imported and exported in OpenLyrics format and Bibles in Zefania XML, two open formats widely used by presentation software. To pass a songbook or a Bible on to another church that uses Verso, export it as a Verso file (.vsongs or .vbible).

FREE, NO ACCOUNT
Verso is free, with no account and no advertising. Your songs, Bibles and documents stay on your computer, and projection works without an Internet connection. The interface is available in English and French.

A problem, an idea? In Verso, choose Report a Problem… or Suggest an Idea… in the Help menu. A short form sends your message to the author, with screenshots if you like (an Internet connection is needed to send it).
```

### What's new in this version (1,500 characters max)

```text
This version makes Verso more reliable: about 80 fixes following a full test campaign, plus a few improvements.

- Keyboard shortcuts: the list opens inside the main window, from the Help menu or from the button shown while no content is selected.
- More tolerant search: ligatures and punctuation are ignored for songs, and PDFs and images can now be found regardless of accents and punctuation too.
- Bible references: multi-word books and abbreviations with a dot are recognized.
- Projection: the bottom of letters is no longer cut off when the text fills the screen, and lines break at the same words in the preview and on screen.
- PDFs and images: the position is kept when the projected PDF is opened again, and a file replaced under the same name shows its new version.
- Song editor: verse numbers and sections are preserved.
- More robust import of OpenLyrics, OSIS and Zefania files.
- Ctrl+W closes the window.
- File errors are explained more clearly, in both English and French.
```

### Product features (20 max, 200 characters each)

1. Project songs, Bible verses, PDFs and images full screen on a second screen or a video projector
2. Operator window with a preview of what the congregation sees
3. Find a song by number, title or opening words; search ignores accents and apostrophes
4. Go straight to a Bible passage by typing its reference, such as "rom8"
5. Show the same verse in another translation in one click
6. Everything from the keyboard: search, pick, next or previous verse, switch tabs
7. Clear the screen instantly (Ctrl+M) and bring back the last projected content (Ctrl+P)
8. PDF pages shown as thumbnails and projected fitted to the screen
9. Add PDFs and images by dragging them onto the window
10. Fix the songs in your own songbooks in a simple text editor
11. Comes with two French songbooks, three French Bible translations and two projection images
12. Import and export songbooks in OpenLyrics format
13. Import and export Bibles in Zefania XML format
14. Share a songbook or a Bible with another Verso user as a single .vsongs or .vbible file
15. Choose the projection screen; the choice is remembered
16. Reopens with what was projected last time
17. Interface in English and French
18. Free, no account, no advertising; projection works without an Internet connection
19. Report a problem or suggest an idea from within the app, with screenshots attached

### Short description (1,000 characters max)

```text
Project songs, Bible verses, PDFs and images on a screen or a video projector during church services, from an operator window driven by the keyboard. Free, no account, works offline.
```

### Search terms (7 max)

1. church projection
2. worship
3. song lyrics
4. hymns
5. Bible
6. church presentation
7. projector

### Copyright

`© 2026 AKurba`

### Screenshots (`store/screenshots/en/`)

The interface is in English; the songs and the Bible text are the bundled French content.

| File | Caption |
| --- | --- |
| `01-songs.png` | Find a song by its number or opening words, then project it verse by verse. |
| `02-bible.png` | Type a reference such as "jean 3" and project the verse you need; switch translation in one click. |
| `03-projection-song.png` | What the congregation sees: the verse in large type, with the song's credits. |
| `04-song-editor.png` | A typo in a song from one of your songbooks? Fix it right inside Verso. |
| `05-pdf.png` | Announcements, posters, sheet music: project any page of a PDF in one click. |
| `06-projection-bible.png` | The projected verse, with its reference and translation. |

---

## Captures d'écran

12 PNG en **1920x1080** (6 par langue), dans `store/screenshots/fr/` et
`store/screenshots/en/`. L'interface diffère selon la langue (onglets, boutons,
étiquettes des strophes S1/R en français, V1/C en anglais) ; les diapositives de
projection 03 et 06 sont presque identiques d'une langue à l'autre.

Elles sont produites depuis la vraie interface (`src/operator.html`,
`src/projection.html`) dans Chrome headless, avec `scripts/website-shots/mock-tauri.js`
à la place du back-end Rust, les recueils et Bibles fournis et un recueil
personnel fictif pour la capture 04 : aucun build Tauri.
Rendu Windows : raccourcis `Ctrl`, pas de boutons de fenêtre macOS (contrairement
aux captures du site, en 2560x1640 avec les feux tricolores macOS, donc écartées).

Pour les régénérer (Google Chrome et python3 requis) :

```bash
node store/shoot-store.mjs
```

## Logos

Logos du paquet (déjà en place, copiés par `scripts/build-msix.ps1` depuis
`src-tauri/icons/`) : `StoreLogo.png` (50x50), `Square44x44Logo.png`,
`Square150x150Logo.png`. Les autres `Square*Logo.png` existent mais ne sont pas
référencés par le manifeste.

Logos de fiche (Partner Center → Fiche du Store → Logos du Store), facultatifs ;
sans eux, le Store utilise les logos du paquet. Générés depuis
`src-tauri/icons/icon-source.svg` dans `store/logos/` :

- `app-tile-icon-300x300.png` : icône de vignette 1:1 (300x300), conseillée pour
  un affichage net sur la fiche Windows.
- `box-art-1080x1080.png` : illustration carrée 1:1 (1080x1080), facultative.

Pas d'affiche 2:3 (720x1080) : elle demande une vraie composition graphique et ne
sert surtout que sur Xbox.
