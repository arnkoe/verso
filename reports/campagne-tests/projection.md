# Projection, aperçu, PDF et images

**Résultat.** 55 contrôles automatiques de la projection, les 57 de la fenêtre opérateur et 21 tests Node, tous réussis. 3 941 chants et versets réels projetés sans débordement, avec un aperçu identique.
15 anomalies corrigées, dont une grave : un PDF ou une image remplacé sous le même nom restait projeté dans son ancienne version.
2 points à transmettre, 4 à décider. Tout a tourné dans Chromium : rien n'a été vérifié dans l'app réelle (WebKit, WebView2).

Contrôles : `http://127.0.0.1:4173/tests/fixtures/projection-checks.html` (`?only=texte` pour filtrer). La page ouvre ensemble la vraie fenêtre opérateur et la vraie page de projection, reliées comme par le Rust.

## Matrice

« Navigateur » : cas de `projection-checks.js`. « Ponctuel » : exécuté à la main dans la même page. « Lu » : lu dans le code, pas exécuté.

| Cas | Méthode | Résultat |
|---|---|---|
| Textes : 1 à 20 lignes, 60 lignes, ligne de 300 caractères, mots de 300 et 400 lettres, HTML, symboles, grec, hébreu, arabe, chinois, emoji, retours Windows, strophe vide | Navigateur | Conforme |
| Les mêmes en 1024 × 768, 720p, 1920 × 1200, 1080p, 2560 × 1080 et 4K, à gauche ou centré, en haut ou au milieu, Sans serif et Serif (8 combinaisons) | Navigateur | Conforme |
| Crédit et référence absents, courts ou très longs, titre de 200 caractères, plan de 10 parties | Navigateur | Conforme |
| Plan de plus de 20 parties | Ponctuel | Déborde, à décider |
| Aperçu comparé à la projection : position de chaque ligne, référence, crédit, taille | Navigateur | Corrigé |
| Tous les chants de HEC et REF, les 400 versets les plus longs et un sur 50 dans LSG et DRR (3 941 slides en 1080p) | Ponctuel | Aucun débordement, aperçu identique ; plus petite taille : 36 px sur un slide de 900 |
| Bas des lettres (g, p, q) et accents quand le texte remplit l'écran | Ponctuel, une capture | Conforme, sauf l'anneau de `Å` en première ligne avec Figtree, calculé rogné de 5 % (non corrigé) |
| Thèmes clair et sombre, changés pendant la projection d'un chant, d'un PDF et d'une image | Navigateur | Conforme |
| Disposition et police changées pendant la projection ; langue changée | Navigateur | Conforme |
| Passage de chaque type à chaque autre, sans écran vide | Navigateur | Projection conforme, aperçu corrigé |
| Média lent, puis autre contenu ou masquage | Navigateur | Projection conforme, aperçu corrigé |
| Strophes (33 touches) et pages (40 touches) défilées très vite | Navigateur | Projection conforme, aperçu corrigé |
| Masquer et réafficher depuis chaque fenêtre, Cmd et Ctrl, autres touches, Échap | Navigateur | Conforme |
| Fermer et rouvrir, contenu changé ou masqué entre-temps | Navigateur | Conforme |
| Nouvelle projection pendant l'ouverture de la fenêtre | Navigateur | Corrigé |
| Reprise au lancement : chaque type, masqué, jamais projeté, état abîmé, fichier absent | Navigateur | Conforme |
| PDF : une page, 120 pages, portrait, paysage, très haut, très plat, tourné, droits restreints | Navigateur | Corrigé (taille du rendu) |
| PDF : mot de passe, vide, faux, absent, tronqué ; page inexistante | Navigateur, ponctuel (tronqué, page inexistante) | Corrigé (message) |
| PDF : Helvetica non incluse | Navigateur | Conforme |
| PDF : police chinoise non incluse | Navigateur | Texte absent, à décider |
| PDF : page en cours gardée à la réouverture, masqué, PDF devenu plus court, page 100 visible | Navigateur | Corrigé |
| Images : JPG, JPEG en majuscules, PNG, WebP, WebP animé, CMJN, transparente, orientation EXIF, 9000 × 7000, 6000 × 40, 40 × 6000, 2 × 1 | Navigateur | Conforme. L'animation elle-même n'a pas été observée |
| GIF | Navigateur | Ignoré : le format n'est pas annoncé |
| Images : vide, fausse, absente, tronquée | Navigateur, ponctuel (tronquée : la partie lisible s'affiche) | Corrigé (message) |
| Fichier remplacé par Verso ou dans le dossier, pendant sa projection | Navigateur | Corrigé |
| Fichier supprimé ou renommé pendant sa projection | Navigateur | Conforme : l'écran ne change pas |
| Glisser-déposer : types mélangés, doublons, casse, accents décomposés, tout refusé, chemin Windows, sous une modale | Navigateur | Corrigé (nom écrit autrement) |
| Bouton + : annulé, en erreur, un ou plusieurs fichiers | Navigateur | Conforme |
| Recherche de PDF et d'images | Navigateur | Corrigé |
| Écran : aucun, un, plusieurs, débranché, rebranché ailleurs, choisi dans les Réglages, double clic, liste impossible | Navigateur, FR et EN | Conforme |
| Écran mémorisé illisible, ouverture refusée | Navigateur | Corrigé |
| Clavier seul, du lancement à la projection d'un PDF puis d'une image | Navigateur, FR et EN | Conforme |
| Mémoire : 300 contenus à la suite | Navigateur | 324 canvas et images créés, 5 encore en mémoire à la fin ; 3 PDF ouverts au plus |
| Erreurs JavaScript | Navigateur, à chaque cas, fenêtre opérateur | Aucune, hors messages voulus pour un fichier illisible |

## Anomalies corrigées

Les six lignes marquées « transmise » viennent de la vague 1. Chaque anomalie a été vue en échec avant sa correction.

| Gravité | Reproduction | Cause | Commit |
|---|---|---|---|
| Haute | Projeter `culte.pdf`, le remplacer par une version corrigée, cliquer sur une page : l'ancienne version s'affichait, jusqu'au lancement suivant. De même pour une image | Documents et adresses gardés par nom de fichier. Chaque ouverture porte maintenant un numéro (`rev`) transmis avec l'état projeté | `c98b720` |
| Haute (transmise) | Rouvrir le PDF projeté : repère perdu, ↓ repartait à la page 1 | Page projetée oubliée | `028ac74` |
| Moyenne (transmise) | Deux clics rapides : une image sous le titre de l'autre | Réponses non ordonnées | `64148ff` |
| Moyenne (transmise) | Image, puis aussitôt un chant : l'aperçu gardait l'image | Même cause | `188660e` |
| Moyenne | Aperçu vide un instant à chaque page de PDF, et image cassée quand l'écran était vide | Aperçu rendu par un autre code que la projection. Il utilise maintenant le même | `188660e` |
| Moyenne | Projeter pendant l'ouverture de la fenêtre : l'ancien contenu pouvait revenir | État initial appliqué même en retard | `3f7ab28` |
| Moyenne | Fenêtre de projection impossible à créer : aucun message | Erreur non traitée | `ccd2a06` |
| Moyenne (transmise) | `ete` ne trouvait pas « été.pdf » ; « Aucun PDF dans le dossier » pour une recherche sans résultat | Comparaison stricte | `00bfdca` |
| Moyenne (transmise) | PDF illisible ou protégé : « Chargement… » sans fin ; « 1 pages » | Erreur non traitée | `e61d058` |
| Moyenne | Image illisible : aucun message, et Entrée vidait l'écran | Même cause | `64148ff` |
| Basse | Déposer `PLAN.pdf` sur `plan.pdf` : le fichier remplacé ne s'ouvrait pas | Le disque garde l'ancien nom | `847a63a` |
| Basse | Rouvrir un long PDF à la page 100 : la page sortait de vue | Vignettes sans hauteur réservée | `6b47063` |
| Basse | Un mot de certains versets passait à la ligne dans l'aperçu et pas à l'écran | Bordure d'un pixel, qui rétrécissait le slide | `579849d` |
| Basse | Page en portrait dessinée 2,5 fois trop grande ; page très haute dans un canvas de 118 mégapixels ; PDF lu deux fois et jamais libéré | Rendu calé sur la seule largeur ; cache rempli après la lecture | `c83ac2a`, `9b8a687` |
| Basse (transmise) | Réglage d'écran abîmé affiché « Écran principal (non connecté) » | Valeur non vérifiée | `6740d5b` |

L'API simulée émettait deux fois le dernier état lors de deux projections rapprochées. Elle émet maintenant chacun, comme le Rust (`ac97b54`). Deux attentes de `operator-checks.js` ont changé, l'état projeté portant désormais `rev`, et son PDF de test est devenu un vrai fichier.

## À transmettre

1. `operator.js`, `_restoreProjection` : même défaut que `3f7ab28` côté opérateur. Projeter avant la réponse de `get_projection_state` ramènerait l'ancien état dans l'aperçu (lu, pas reproduit). Correction : ne rien appliquer si `state.projection` est déjà renseigné.
2. `operator.css:763` : la règle `.preview-content.preview-fullbleed` ne sert plus.

## À décider

1. **PDF avec police chinoise, japonaise ou coréenne non incluse** : le texte n'apparaît pas. Il faudrait livrer les tables de caractères de pdf.js (1,6 Mo). Rare, je propose d'attendre une demande.
2. **Plan d'un chant de plus de 20 parties** : le titre disparaît, puis la partie en cours sort de l'écran. Le maximum de HEC et REF est de 10. Proposition : réduire le plan au-delà.
3. **Ajout impossible ou format refusé** (GIF, HEIC d'un iPhone, disque plein) : rien ne l'indique, par choix actuel. Proposition : un court message quand aucun fichier n'a été ajouté.
4. **PDF protégé** : Verso l'indique mais ne demande pas le mot de passe.

## Non testé

- WebKit et WebView2, et plusieurs écrans réels : à reprendre avec l'app réelle. En priorité : `rev` avec le protocole `asset` (le code de Tauri ignore bien les paramètres de l'adresse, lu), fichier remplacé, orientation EXIF, bas des lettres d'un texte qui remplit l'écran.
- Écran physiquement débranché pendant la projection : seules les listes d'écrans ont été simulées.
- Fenêtre de projection recouverte par une autre : pdf.js dessine au rythme de l'affichage, qui peut alors ralentir.
- `cargo test` : aucun fichier Rust modifié.
