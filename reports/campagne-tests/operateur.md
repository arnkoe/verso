# Fenêtre opérateur : chants, Bible, recherche, clavier

**Résultat.** 57 contrôles automatiques dans le navigateur et 21 tests Node, tous réussis. Sur l'ancien code, avec les mêmes contrôles, 30 et 7 échouent.
17 commits de correction, dont deux graves : un verset jamais demandé pouvait partir à l'écran, et le mauvais chant pouvait s'ouvrir ou être réécrit.
5 anomalies à transmettre, 6 points à décider. Rien n'a été vérifié dans l'app réelle (WebKit, WebView2).

Contrôles navigateur : `http://127.0.0.1:4173/tests/fixtures/operator-checks.html` (`?only=texte` pour filtrer).

## Matrice

« Navigateur » : cas de `operator-checks.js`. « Node » : `tests/js/`. « Ponctuel » : exécuté à la main dans la fixture. « Lu » : lu dans le code, pas exécuté.

| Cas | Méthode | Résultat |
|---|---|---|
| Recherche : accents, casse, apostrophes droites, courbes ou absentes, œ, æ, ponctuation, plusieurs mots, espaces | Navigateur, Node, comparaison sur HEC et REF | Corrigé |
| Recherche : numéro, incipit, texte hors première ligne, aucun résultat, HTML échappé, ponctuation seule | Navigateur | Conforme |
| Recherche : code et numéro (`HEC 12`) | Ponctuel | Non pris en charge, à décider |
| Limite au recueil ouvert, croix, ligne de retour, curseur au retour, ordre des numéros | Navigateur | Conforme |
| Saisie pendant le chargement, erreur de lecture, nouvel essai | Navigateur | Conforme |
| Aucun recueil, un seul recueil, chant sans strophe | Navigateur | Conforme |
| Références : abréviations par début de nom, livres numérotés, plusieurs mots, un chapitre, plages, ponctuation, espaces | Node, navigateur | Corrigé |
| Références : chapitre 0 ou inexistant, livre inconnu, saisie ambiguë, épître absente | Node, navigateur | Conforme |
| Numéro seul dans un livre ouvert, avec ou sans verset, hors limites ; nom propre à une traduction (Psaume, Psaumes) | Navigateur | Conforme |
| Traduction changée pendant la projection, clics rapides, réponses dans le désordre, autre chapitre ou verset entre-temps, masquage entre-temps | Navigateur | Corrigé |
| Chapitre absent de l'autre traduction, traduction illisible, erreur tardive | Navigateur | Corrigé |
| Éditeur : étiquettes du README, numéros, texte sans étiquette, blocs vides, lignes d'espaces | Node | Corrigé |
| Éditeur : aller-retour texte et strophes sur les 624 chants de HEC et REF | Node, ponctuel | Aucune différence |
| Éditeur : annulation, échec, texte vide, double clic, changement d'onglet ou de langue, touches dans la zone, chant fourni | Navigateur | Conforme |
| Éditeur : relecture impossible après l'enregistrement, autre chant ouvert pendant l'enregistrement, strophe projetée corrigée | Navigateur | Corrigé |
| Clavier : flèches, Entrée, Échap, Tab, Maj Tab, `/`, Cmd/Ctrl F, P, M, W, grille, début et fin de liste, focus dans un champ, modale | Navigateur | Conforme |
| AZERTY et QWERTY : `/` avec Maj, code physique différent, verrouillage majuscule | Navigateur (touches simulées) | Conforme |
| Liste de la fenêtre Raccourcis comparée au comportement | Lu, chaque touche exécutée ci-dessus | Conforme (une réserve, à décider) |
| Sélectionné et projeté : chants, Bible, images ; contenu rouvert ; reprise au lancement ; masquer et réafficher | Navigateur | Corrigé |
| Sélectionné et projeté : PDF | Navigateur, ponctuel | À transmettre |
| Retour de focus de la fenêtre | Navigateur | Conforme |
| Recueil ou Bible renommé, masqué, supprimé pendant l'ouverture ou la projection ; aucune Bible | Navigateur | Corrigé |
| Synchro : récupération, échec, publications regroupées (réponses simulées) | Navigateur | Corrigé (identifiants) |
| Relecture des recueils : identifiants recalculés, ou stables (branche `tests-formats`), chants de même numéro ou identiques | Navigateur | Corrigé |
| Signalement : serveur muet, réponse jamais terminée, délai selon la taille des fichiers | Navigateur (attente accélérée), ponctuel avec un serveur local muet et l'attente réelle de 60 s | Corrigé |
| Langue changée pendant la projection ou le masquage | Navigateur | Conforme |
| 1280 × 820, 901 et 899 × 700, 500 × 600, FR et EN, mots de 300 lettres | Navigateur, une capture | Corrigé |
| Thèmes clair et sombre : contraste d'au moins 4,5 sur les textes principaux | Navigateur | Conforme, sauf le numéro vert (à décider) |
| Erreurs JavaScript et ordre de chargement des scripts découpés | Navigateur, à chaque cas | Aucune |

## Anomalies corrigées

| Gravité | Reproduction | Cause | Commit |
|---|---|---|---|
| Haute | Changer de traduction, puis ouvrir un autre chapitre avant la réponse : un verset de ce chapitre était projeté. De même, un verset choisi ou un masquage fait entre-temps était annulé | Verset à reprojeter gardé dans une variable globale | `f811b8e` |
| Haute | Deux chants de même numéro dans un recueil : après une synchro ou un renommage, le chant ouvert prenait l'identifiant de l'autre, et l'enregistrement réécrivait le mauvais | Chant retrouvé par son seul numéro | `9ee4456` |
| Haute | Deux clics rapides : le premier chant, arrivé en dernier, remplaçait le second. Onglet changé avant la réponse : zone centrale vide. Chant introuvable : aucun message | Réponses non ordonnées | `297b7d9`, `a82e76b` |
| Haute | Corriger ou rouvrir le chant projeté : repère perdu, et ↓ repartait à la première strophe. Même chose pour un chapitre et au lancement | Rang projeté remis à zéro | `50a0e37` |
| Moyenne | `coeur` ne trouvait aucun « cœur » (104 lignes de HEC et REF) ; `lamour`, `l amour` et `saint saint saint` ne trouvaient rien | Ligatures et ponctuation comparées telles quelles | `914b09f` |
| Moyenne | `cantique des cantiques 2`, `ps. 23`, `jean 3.16`, `jean 3 : 16` : « Aucun livre trouvé » | Expression limitée à un mot et à `:` | `649d00f` |
| Moyenne | Éditeur : une strophe ajoutée après S1 et S2 devenait S1 ; une ligne d'espaces ne séparait pas les blocs ; une section contenant une ligne vide était coupée en deux | Numérotation et découpage | `b15d8aa` |
| Moyenne | Enregistrement réussi mais relecture en échec : message d'erreur, chant fermé, publication oubliée. Autre chant ouvert pendant l'enregistrement : remplacé | Un seul traitement d'erreur pour deux étapes | `3b6755d` |
| Moyenne | Renommer la Bible en cours, sans choix enregistré : la traduction changeait | Retour à la première de la liste | `c59b668` |
| Moyenne | Fenêtre de 500 px : « Sauvegarder » hors de l'écran | Boutons sans retour à la ligne | `98a9d6e` |
| Moyenne | Signalement envoyé à un serveur qui ne répond pas : « Envoi… » sans fin, formulaire impossible à fermer (trouvé par « réglages ») | `fetch` sans délai maximal. Désormais 60 s, plus 10 s par Mo joint, puis le message « Envoi impossible » ; le texte saisi est gardé | `1b62413` |
| Basse | Deux chants identiques, même numéro et même titre : après une relecture, l'identifiant encore valable du second était remplacé par celui du premier | Identifiant recherché sans vérifier l'actuel. Les commentaires de `sync.js` décrivent aussi les identifiants de la branche `tests-formats` | `4fa104d` |
| Basse | Traduction illisible : aucun message. Erreur tardive : elle effaçait les résultats d'une autre saisie | Erreur non traitée | `7c59ff2` |
| Basse | Chaque projection était rendue deux fois ; deux projections rapprochées ramenaient un instant l'ancienne | `serde_json` trie les clés, la comparaison échouait toujours | `994bba7` |
| Basse | Deux relectures croisées : la plus ancienne pouvait l'emporter | Cache rempli par une lecture périmée | `4ee5b28` |
| Basse | Mot très long : texte hors de l'écran | Pas de césure | `9133250` |

L'API simulée masquait plusieurs de ces défauts. Elle suit maintenant le Rust (`ac00f3b`) : état projeté renvoyé avec les clés triées, erreurs de `get_song` et `update_song`, refus d'un recueil fourni, chapitre 0 refusé, listes triées par nom, réglages gardés, copie des arguments et des réponses, délais et échecs réglables.

## À transmettre

Tous reproduits dans la fixture. Repris par la conversation « projection », partie de cette branche.

1. `media.js`, `selectPdf` : rouvrir le PDF projeté perd le repère, et ↓ repart à la page 1 (page 2 projetée, puis page 1). Reprendre la page de `state.projection`, comme `projectedVerse` dans `state.js`.
2. `media.js`, `selectImage` : deux clics rapides, réponses inversées : le titre est « b.png », l'aperçu montre « a.png ». Vérifier `state.image?.filename === filename` après `await mediaUrl`.
3. `media.js`, `renderMediaList` : `ete` ne trouve pas « été.pdf », et `été` non plus si le nom vient de macOS en forme décomposée. Utiliser `searchKey`. Sans résultat, le message « Aucun PDF dans le dossier » est faux.
4. `media.js`, `renderPdfThumbnails` : un PDF illisible reste sur « Chargement… ». Afficher une erreur. Le sous-titre « 1 pages » n'est ni accordé ni traduit.
5. `preview.js`, `updatePreview` : projeter une image puis aussitôt un chant laisse l'image dans l'aperçu. Vérifier que l'état est encore le même après `mediaUrl`.

## À décider

1. **Saisie perdue dans l'éditeur** : ouvrir un autre chant pendant une correction abandonne le texte sans prévenir. Proposition : demander confirmation si le texte a changé (nouveau texte dans `i18n.js`).
2. `HEC 12` ne trouve rien, alors que c'est la référence affichée. Proposition : accepter code et numéro.
3. Abréviations usuelles sans le début du nom : `mt`, `mc`, `lc`, `jn`, `gn` ne trouvent rien, et `ct 2` ouvre Actes. Proposition : une petite table d'abréviations.
4. Échap, hors d'un recueil ou d'un livre ouvert, n'efface pas la saisie, alors que la fenêtre Raccourcis annonce « Revenir aux recueils ou aux livres ».
5. `Refrain :` (avec deux-points) est pris pour une parole, et une étiquette sans texte est supprimée à l'enregistrement.
6. Numéro vert de la ligne projetée en thème clair : contraste de 2,14.

## Non testé

- WebKit et WebView2 : les contrôles tournent dans le navigateur intégré (Chromium). À reprendre avec l'app réelle.
- Clavier physique et touches mortes : touches simulées seulement.
- Synchro contre un vrai dépôt, et délais réels du Rust : autre conversation, ici réponses simulées.
- `cargo test` : aucun fichier Rust modifié.
