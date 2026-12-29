# Fixtures UI

Ces pages statiques réutilisent directement les feuilles de style de
l’application avec des données déterministes. Elles permettent de contrôler
les alignements sans dépendre des API Tauri ni des fichiers locaux de
l’opérateur.

Depuis la racine du dépôt :

```sh
python3 -m http.server 4173
```

Puis ouvrir :

- `http://127.0.0.1:4173/tests/fixtures/operator-bible.html`
- `http://127.0.0.1:4173/tests/fixtures/operator-pdf.html`

La fixture Bible expose des attributs `data-testid` sur les principaux axes à
comparer : onglet et ligne actifs de la sidebar, kicker, traduction active et
verset actif. Elle doit être vérifiée au-dessus et en dessous du breakpoint de
900 px.

La fixture PDF montre l’onglet PDF avec le bouton d’ajout (`data-testid="add-media"`)
à droite du champ de recherche : il doit être carré, de la hauteur du champ
(`--segmented-track-h`), et aligné sur lui. Le sélecteur de fichiers et le
glisser-déposer ne sont pas testables ici (API Tauri absentes).

La fixture Réglages charge la vraie fenêtre opérateur (`src/operator.html`) avec
une API Tauri simulée (`operator-song-stub.js`, complétée par `settings-stub.js` :
données fixes, aucun accès fichier) et y ouvre la modale des Réglages :

- `http://127.0.0.1:4173/tests/fixtures/operator-settings.html`
  (ajouter `?lang=en` pour l'anglais, `&empty` pour un poste sans recueil ni
  Bible personnels, `&many` pour trente PDF, `&closed` pour ne pas ouvrir la modale,
  `&update=1.2.3` pour une mise à jour disponible et `&update=fail` pour une
  vérification impossible)

Dans une fenêtre de 1280 × 820, la modale mesure 840 × 560 ; elle doit aussi être
vérifiée de part et d'autre de 900 px, et à 500 × 600, taille minimale de la
fenêtre. `__TAURI__.event.emit('open-settings')` simule le menu « Réglages… », et
`openSettings('songbooks')` ouvre une rubrique précise.

`__TAURI__.event.emit('open-about')` simule le menu « À propos de Verso », et ferme les
Réglages s'ils sont ouverts. `window.__fixtureDrag('drop', ['/Users/demo/capture.png'])`
simule des fichiers déposés sur la fenêtre (`enter` et `leave` pour le survol) ; un
chemin qui contient `lourd` est refusé comme trop volumineux.

Rubriques Recueils et Bibles : la section « Fournis avec Verso » montre la date de
mise à jour et la case « Afficher », sans Exporter ni Supprimer (« Bible factice »,
sous licence, s'y affiche comme les autres ; ses versets portent un crédit) ; sous un
filet qui traverse le volet, « Vos recueils » garde la date d'ajout et les boutons, ou
« Aucun recueil ajouté. ». « Ajouter un recueil… », sous la liste (centré sous le
message quand elle est vide), ouvre la boîte « Ajouter un recueil ». Le pied du
volet n'apparaît qu'avec un message d'état.
Par défaut, « Choisir les fichiers… » rend une archive OpenLyrics ;
`window.__fixturePick` (tableau de chemins, par exemple
`['/Users/demo/abc.vsongs']`) simule des fichiers Verso, ou un mélange ;
`window.__fixtureBiblePick` (un chemin) fait de même pour la boîte « Ajouter
une Bible » (par défaut `ostervald.xml` ; `segond.xml` reprend le code LSG).
Les champs Nom et Code n'apparaissent qu'après le choix de fichiers OpenLyrics ou la
lecture d'un fichier Zefania.
Le code d'un fichier Verso simulé est son nom : `mr.vsongs` et `mar.vbible`
existent déjà et ouvrent la confirmation « Remplacer ».
« Modifier », sur la ligne de « Mon recueil » (MR) ou de Martin (MAR), ouvre la
boîte du nom et du code ; saisir `HEC` ou `LSG` montre le message de code déjà
pris.
`window.__fixtureCalls` liste les appels simulés ; `window.__fixtureFail`
(`import`, `export`, `rename`, `visible`, `zefania`) force les messages d'échec ;
`__fixtureFail.import = 'nom'` ne refuse que les fichiers dont le chemin contient
`nom` (bilan partiel de plusieurs PDF ou images, choisis avec `__fixturePick`).

La fixture Utilitaire charge la page de la fenêtre Raccourcis
(`src/utility.html`) :

- `http://127.0.0.1:4173/tests/fixtures/utility.html`

La fixture Chant charge la vraie fenêtre opérateur (`src/operator.html`) avec une
API simulée (`operator-song-stub.js`) :

- `http://127.0.0.1:4173/tests/fixtures/operator-song.html`
  (ajouter `?lang=en` pour l'anglais)

Dans la liste des recueils, ou en cherchant `chant` : un chant de HEC affiche « Signaler une erreur », un chant de
« Mon recueil » affiche « Modifier ». `window.__fixtureHide(fichier, visible)`
simule la case « Afficher » des Réglages, et
`window.__fixtureRename('songbooks', 'MR', 'Nos chants', 'NC')` leur bouton « Modifier ».

La fixture Parcours charge la même fenêtre avec des listes plus longues (HEC : 60
chants, donnés dans le désordre ; dix livres, dont Psaumes, nommé « Psaume » dans
DRB, deux livres à un chapitre et « Cantique des Cantiques ») :

- `http://127.0.0.1:4173/tests/fixtures/operator-browse.html`

Elle sert à contrôler la liste des recueils et des livres, la ligne de retour,
l'alignement de cette ligne sur la grille des chapitres, la recherche limitée au
recueil ou au livre ouvert, la croix d'effacement et les boutons Précédent et
Suivant. « Projeter » y simule l'ouverture de la fenêtre de projection : la croix
apparaît alors au survol de l'aperçu.
