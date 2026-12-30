# Fixtures UI

Ces pages chargent les vraies fenêtres de l'application avec une API Tauri
simulée et des données fixes. Elles permettent de contrôler l'affichage et les
interactions sans lancer Tauri ni toucher aux fichiers de l'opérateur.

Depuis la racine du dépôt :

```sh
python3 -m http.server 4173
```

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

Le formulaire de signalement n'envoie rien : `window.__fixtureFeedback.sent` garde les
envois (`FormData`), et `window.__fixtureFeedback.reply` (une fonction qui renvoie une
`Response`, ou lève une erreur) remplace la réponse « ok ». `&platform=Win32` affiche
les libellés de Windows, ici comme dans la fixture Utilitaire.

Contrôles automatiques des Réglages, des modales, du signalement, des mises à jour, des
raccourcis et de l'affichage (environ une minute et demie) :

- `http://127.0.0.1:4173/tests/fixtures/settings-checks.html`
  (`?only=supprimer` ne garde que les cas dont le nom contient ce texte)

Chaque cas recharge la fixture dans un cadre ; les échecs sont listés en haut de la
page. Les cas sont dans `settings-checks.js` (Réglages), `settings-checks-content.js`
(contenus) et `settings-checks-modals.js` (le reste). `npm test` contrôle à part les
traductions et `website/feedback.php` (si PHP est installé).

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

La page de contrôles automatiques charge la fixture Parcours une fois par cas, la
pilote au clavier et à la souris (recherche, références, éditeur, projection, réponses
en retard, tailles de fenêtre), puis liste les réussites et les échecs :

- `http://127.0.0.1:4173/tests/fixtures/operator-checks.html`
  (ajouter `?only=éditeur` pour n'exécuter que les cas dont le nom contient ce texte)

L'API simulée répond comme le Rust, erreurs comprises. `window.__fixtureDelay`
(commande → millisecondes, ou fonction des arguments) retarde une réponse,
`window.__fixtureThrow` (commande → message) la fait échouer, `window.__fixtureErrors`
liste les erreurs JavaScript, et `?projection=<JSON>` simule l'état projeté laissé par
la session précédente.

La fixture Projection charge la vraie page de projection (`src/projection.html`) ;
`?projection=<JSON>` donne l'état projeté :

- `http://127.0.0.1:4173/tests/fixtures/projection.html`

Une seconde page de contrôles ouvre ensemble la fenêtre opérateur et la page de
projection, reliées comme par le Rust (textes sur six tailles d'écran, aperçu, PDF,
images, transitions, fichiers remplacés, choix de l'écran, mémoire) :

- `http://127.0.0.1:4173/tests/fixtures/projection-checks.html` (même `?only=`)

Les PDF et images de
`media/` sont recréés par `media/generer.sh` (Ghostscript et ImageMagick 7) ;
`media-sw.js` simule un fichier remplacé sur le disque sans changer d'adresse.
