# App réelle (macOS, WebKit)

**Résultat.** L'app construite sur cette branche a été pilotée sur ce Mac avec des données isolées : les dix points demandés sont exécutés, sauf le second écran, qui n'est pas branché.
3 anomalies corrigées, dont une grave : un chant pouvait en écraser un autre quand son recueil avait changé dans le dossier.
131 tests Rust et 70 tests Node réussis. 1 point à transmettre, 2 à décider. Aucun plantage, aucune erreur de console ou de permission.

## Méthode

- Identifiant `app.verso.campagne`, donc un dossier de données à part. Le dossier `app.verso.desktop` n'a été que lu, pour en comparer l'empreinte.
- « Pont » : l'app réelle, avec un module temporaire (jamais commité) qui exécute du JavaScript dans ses vraies fenêtres. Le Rust, les fichiers, les dialogues et WebKit sont les vrais.
- « Clavier et souris » : vraies touches, vrais menus, vrais sélecteurs de fichiers, vrai glisser-déposer, sur la même app.
- « Binaire réel » : l'app sans le pont, pilotée au clavier et par ses menus.
- « Page de contrôle » : les pages de `tests/fixtures`, dans Chromium.

## Matrice

### Lancement

| Cas | Méthode | Résultat |
|---|---|---|
| Premier lancement, dossier et stockage vides : 624 chants, 3 Bibles, 2 images | Pont | Conforme |
| Deuxième lancement | Pont | Conforme |
| Console, CSP et permissions, pendant tous les essais | Pont | Aucune erreur |
| Reprise d'un verset projeté | Pont | Conforme |
| Fichiers tronqués, vides ou du mauvais type ; dossiers d'images et de PDF absents | Pont | L'app démarre ; le recueil fourni est réparé, avec une copie `.bak` |
| Recueil ou Bible ajoutés illisibles | Pont | Listés sous leur nom de fichier, déjà dans « À décider » de `formats.md` (3) |
| Lancement, recherche, chant, projection, fenêtre Raccourcis, fermeture | Binaire réel | Conforme (8 contrôles) |

### PDF et images

| Cas | Méthode | Résultat |
|---|---|---|
| Tous les PDF et images d'essai, dans la liste, l'aperçu et la projection | Pont | Conforme |
| Nom avec accents, espaces, `%`, `#`, `?`, `&` | Pont | Conforme |
| Faux, tronqué, vide, protégé par mot de passe | Pont | Message adapté |
| Orientation EXIF | Pont | Conforme |
| PDF ou image remplacé, image supprimée, pendant la projection | Pont | Conforme (7 contrôles) |
| PDF à police chinoise non incluse | Pont | Texte absent, déjà dans « À décider » de `projection.md` |

### Chants et Bible

| Cas | Méthode | Résultat |
|---|---|---|
| Correction enregistrée dans le fichier ; types et numéros de strophes gardés | Pont | Conforme |
| Texte vide, recueil fourni en lecture seule (interface et Rust) | Pont | Refusés |
| Recueil modifié dans le dossier pendant qu'un chant est ouvert | Pont, page de contrôle | Corrigé (A) |
| Deux chants de même numéro et même titre, relus puis corrigés | Pont | Conforme : chacun garde son texte (4 contrôles) |
| Recherche, références bibliques, versets, onglets, flèches, `/`, Échap | Clavier et souris | Conforme (18 contrôles) |

### Réglages

| Cas | Méthode | Résultat |
|---|---|---|
| Langue, thèmes, police, alignements, écran, Bible par défaut, relus après redémarrage | Pont | Conforme (12 contrôles) |
| Recueils : ajout, remplacement, renommage, export, réimport, suppression | Vrais sélecteurs | Conforme |
| Recueil réimporté depuis OpenLyrics avec des numéros en double | Vrais sélecteurs | Un numéro déjà pris est retiré : règle documentée |
| Bibles : les mêmes opérations | Vrais sélecteurs | Conforme (11 contrôles) |
| PDF et images : ajout, suppression ; sélecteur annulé | Vrais sélecteurs | Conforme |
| Masquer un recueil et une Bible fournis, redémarrer, réafficher, redémarrer | Pont | Conforme |

### Projection

| Cas | Méthode | Résultat |
|---|---|---|
| Ouverture, plein écran (1470 × 956), Échap, croix de l'aperçu | Clavier et souris | Conforme |
| `Cmd+P`, `Cmd+M` depuis chaque fenêtre, sans réduire dans le Dock | Clavier et souris | Conforme |
| Clics et réouvertures en rafale | Pont | Une seule fenêtre |
| `Cmd+W` dans la projection | Clavier et souris | Sans effet : le README n'annonce qu'Échap et la croix |
| `Cmd+W` dans la fenêtre opérateur, projection ouverte | Clavier et souris | Conforme : l'app se ferme avec la projection |
| Coupures de ligne et tailles, aperçu comparé à la projection : 148 slides, deux polices | Pont | Identiques |
| Bas des lettres et accents quand le texte remplit l'écran, deux polices, haut et milieu | Pont (mesure) | Corrigé (B) |

### Menus et fenêtres

| Cas | Méthode | Résultat |
|---|---|---|
| Menus en français et en anglais, changement de langue | Vrais menus | Conforme ; les entrées restées en anglais sont ajoutées par macOS |
| Réglages, À propos, Signaler un problème, Suggérer une idée | Vrais menus | Conforme |
| Fenêtre Raccourcis laissée ouverte : suit la langue et le thème | Vrais menus, pont | Conforme |
| `Cmd+W` sur une modale et sur la fenêtre Raccourcis ; copier, couper, coller, annuler | Clavier et souris | Conforme |

### Mises à jour, signalement, glisser-déposer

| Cas | Méthode | Résultat |
|---|---|---|
| Recherche de mise à jour | Pont, réseau réel | « Verso est à jour » |
| Signalement : ouvrir, remplir, joindre, retirer, annuler | Clavier et souris | Conforme (14 contrôles), rien n'a été envoyé |
| PDF et images déposés, fichier déjà dans le dossier de Verso, dépôt sur le signalement et sur les Réglages | Vrai glisser-déposer | Conforme (8 contrôles) |

### Usage prolongé

| Cas | Méthode | Résultat |
|---|---|---|
| 3 séries de 120 changements rapides (chants, versets, PDF, images) | Pont | Aucun plantage ; mémoire de la fenêtre opérateur stable vers 230 Mo ; celle de la projection rendue à la fermeture |
| Repos après les séries | Pont | 0,18 s de processeur sur 5 s |

### Synchro, sur un dépôt git local temporaire

| Cas | Méthode | Résultat |
|---|---|---|
| Premier clone, publication d'une correction, réception au lancement, chant retrouvé | Pont | Conforme |
| Recueil supprimé ou remplacé dans les Réglages, puis relance | Pont, page de contrôle | Corrigé (C) |

## Anomalies corrigées

**A. Grave : un chant en écrasait un autre.** Commit `b5e6bf1`.
- Reproduction : ouvrir un chant, modifier son recueil dans le dossier (par exemple y insérer un chant), enregistrer deux fois. Le premier essai était refusé, le second remplaçait un autre chant de même numéro et même titre. Plus aucun chant de ce recueil ne s'ouvrait avant un redémarrage.
- Cause : l'identifiant d'un chant dépend de son rang. Après l'échec, l'éditeur gardait l'ancien texte avec un identifiant relu.
- Correction : la liste est relue, et l'enregistrement est refusé avec un message si le chant n'est plus le même.
- Tests : « éditeur : recueil modifié dans le dossier depuis l'ouverture » et « chants : liste périmée relue », en échec sur l'ancien code.

**B. Légère : bas des lettres rogné.** Commit `500d022`.
- Reproduction : projeter un texte qui remplit l'écran. Le bas des `g`, `p`, `q` et l'anneau du `Å` perdaient jusqu'à 4 px en 1080p. C'est le défaut laissé ouvert dans `projection.md`.
- Cause : `overflow: hidden` sur le bloc de texte, plus serré que les lettres.
- Test : « textes : lettres entières quand le texte remplit l'écran », en échec sur l'ancien code.

**C. Moyenne : recueil supprimé ou remplacé qui revenait.** Commit `ffd7106`.
- Reproduction : sur un poste synchronisé, supprimer ou remplacer un recueil dans les Réglages, puis relancer Verso. L'ancienne version revenait du dépôt.
- Cause : seule la correction d'un chant déclenchait une publication.
- Test : « synchro : supprimer ou remplacer un recueil le publie, pas une Bible », en échec sur l'ancien code ; suppression et remplacement vérifiés aussi dans l'app.

## À transmettre

- `SYNC-SUPERUSERS.md` (dossier principal, hors git) : préciser qu'une suppression ou un remplacement dans les Réglages est publié après quelques secondes.

## À décider

1. **Ajout d'un recueil sur un poste synchronisé** : il n'est pas publié tout de suite, mais il part avec la publication suivante. C'est lié au point 3 de `socle.md` (recueils personnels dans le dépôt public).
2. **`Cmd+W` dans la projection** : sans effet aujourd'hui. Il pourrait la fermer, comme Échap.

## À savoir

- Avec un seul écran, la projection couvre la fenêtre opérateur et WebKit y suspend le dessin. L'aperçu d'un PDF se met à jour dès que la fenêtre redevient visible. Sans effet sur ce qui est projeté.
- Lancée hors d'un paquet `.app`, l'app range le stockage de WebKit sous le nom de l'exécutable. Un premier essai a donc utilisé `~/Library/WebKit/verso`, le stockage des versions de développement. Les essais suivants ont utilisé un nom à part. L'app installée n'est pas concernée.

## Non testé

- **Deux écrans** : un seul écran connecté. Restent à vérifier le choix de l'écran, son débranchement pendant la projection et son retour.
- **Windows** : aucun poste disponible.
- **Installation d'une mise à jour** : exclue de la demande, seule la recherche a été faite.
- **Envoi d'un signalement** : interdit, il part par e-mail.
- **Synchro avec le vrai dépôt** : interdite.
- **Paquet `.app` et DMG** : exclus, l'app a été lancée sans paquet.
- **Capture au pixel dans WebKit** : macOS a refusé la capture de la fenêtre ; le bas des lettres est vérifié par la mesure.
