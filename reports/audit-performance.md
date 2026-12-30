# Audit de performance de Verso 0.11.0

29 décembre 2026, commit `425edd7`. Aucun code de l'application n'a été modifié.

## Réponse courte

Sur la machine de test, presque toutes les actions tiennent sous 60 ms : chants, versets et recherche sont déjà rapides. Trois points méritent un travail, dans cet ordre :

1. **Projection d'un PDF ou d'une image** : l'écran est vidé avant que le nouveau contenu soit prêt, jusqu'à 215 ms. C'est la seule lenteur que l'assemblée peut voir.
2. **Liste des Bibles** (Réglages surtout) : chaque Bible est lue et analysée en entier pour en tirer son nom, par une commande synchrone. Au démarrage, le gain serait imperceptible sur cette machine.
3. **Recherche de chants** : fluide avec 624 chants, lente à partir de plusieurs milliers.

## Méthode

- **Machine** : Apple M2, macOS, autres programmes ouverts (charge de 3 à 11). Les pires cas en portent la trace.
- **Rust** : fonctions chronométrées dans un test temporaire en profil release, fichiers déjà dans le cache disque. Données : 7 Bibles (31 Mo, copie de celles du poste), recueils HEC et REF (624 chants).
- **Front** : vraies pages `operator.html` et `projection.html`, API Tauri simulée des fixtures alimentée par les vrais recueils et la Bible LSG, dans un WKWebView (moteur de l'app sur macOS). Vérification dans Chromium (famille de WebView2, Windows). Durées : JavaScript et mise en page, sans la peinture.
- **Gros volume** : les 624 chants dupliqués dix fois (6240).
- **Médias** : les 2 PDF (13 et 10 pages, 1,1 Mo et 170 Ko) et 2 images PNG (2752 x 1536, 7 Mo) du poste, plus une image fournie.
- `n` = nombre d'essais. « x3 » : chaque essai est la moyenne de 3 exécutions, ce qui lisse le pire cas.

## 1. Actions classées par durée ressentie

Mesuré, sauf mention contraire. Les lignes « Rust » et « front » ne comprennent pas l'échange entre les deux (IPC).

| Action | Médiane | Pire cas | n | Ressenti |
|---|---|---|---|---|
| Projeter la 1re page d'un PDF (ouverture + rendu, écran vide) | 108 à 215 ms (4 valeurs) | 215 ms | 2 par PDF | **Visible par l'assemblée** |
| Ouvrir un PDF dans l'opérateur : toutes les vignettes | 164 à 217 ms | 1033 ms | 3 | Visible, mais progressif |
| Importer une Bible Zefania de 5,3 Mo, 7 Bibles présentes (Rust) | 171 ms | 207 ms | 15 | Acceptable, action rare |
| Projeter une image de 7 Mo pour la 1re fois (écran vide) | 71 à 74 ms (4 valeurs) | 74 ms | 2 par image | **Visible**, puis 0 à 4 ms |
| Projeter une autre page du même PDF (écran vide) | 21 à 73 ms | 129 ms | 9 et 12, 2 séries | **Visible par l'assemblée** |
| Ouvrir Réglages > Bibles, 7 Bibles (Rust) | 57 ms | 98 ms | 20 | Léger à-coup |
| Lister les Bibles au démarrage : 7 Bibles / 3 Bibles (Rust) | 47 / 20 ms | 75 / 29 ms | 30 | Léger à-coup |
| Charger la page opérateur, données fictives | 44 ms | 190 ms | 6 | Bon |
| Importer un `.vbible` (Rust) | 29 ms | 77 ms | 15 | Bon |
| Importer 624 chants OpenLyrics en `.zip` (Rust) | 21 ms | 38 ms | 30 | Bon |
| Frappe la plus lourde : « s », 606 résultats (WebKit / Chromium) | 18 / 32 ms | 37 / 52 ms | 25 | Bon |
| Afficher le Psaume 119, 176 versets (front) | 15 ms | 16 ms | 20x3 | Bon |
| 1er accès à une Bible (Rust) | 14 ms | 17 ms | 30 | Bon |
| Ouvrir et refermer un recueil (front) | 10 ms | 22 ms | 15x2 | Bon |
| Charger la liste des chants + noms des recueils (Rust) | 2 + 3,5 ms | 2,4 + 4,8 ms | 50 | Imperceptible |
| Enregistrer un chant (Rust, hors rechargement de la liste) | 2,1 ms | 3,7 ms | 50 | Imperceptible |
| Projeter une strophe : opérateur / fenêtre projetée | 1,7 / 1,2 ms | 12 / 4,8 ms | 20x3 / 30x5 | Imperceptible |
| Chapitre suivant, Bible en mémoire (Rust) | 1,8 ms | 5,2 ms | 200 | Imperceptible |
| Ouvrir un chant (front) | 1 ms | 4 ms | 20x3 | Imperceptible |
| Frappe dans la recherche biblique (front) | 0,2 ms | 0,8 ms | 20x5 | Imperceptible |

Avec 6240 chants :

| Action | Médiane | Pire cas | n |
|---|---|---|---|
| Frappe « s », 6060 résultats (WebKit, deux séries) | 174 et 226 ms | 434 ms | 15x2 et 25 |
| Frappe « s » (Chromium) | 222 ms | 252 ms | 15x2 |
| Frappe « sei », 1430 résultats (WebKit) | 56 à 61 ms | 108 ms | 15x2 et 25 |
| Liste des chants + noms des recueils (Rust) | 25 + 32 ms | 29 + 36 ms | 20 |

En arrière-plan, sans bloquer l'interface : `git fetch` sans nouveauté 499 ms (pire 611, n=5), commandes git locales d'un pull 39 ms (pire 44, n=5), consultation des deux dépôts GitHub 510 ms (pire 1390, n=3). Mesuré sur le dépôt public des recueils, pas sur celui du poste synchronisé.

### Démarrage réel

Complément mesuré le 29 décembre dans l'app elle-même : version de test compilée en release, identifiant et données séparés (7 Bibles, 2 recueils, sans synchronisation), binaire non empaqueté. Temps écoulé depuis le lancement du processus, médiane et pire cas de 8 lancements, hors le tout premier.

| Étape | Médiane | Pire cas |
|---|---|---|
| Tauri, menus et fenêtre créés (début de `setup`) | 273 ms | 625 ms |
| Moteur web prêt, premier script exécuté | 653 ms | 1040 ms |
| Liste des chants construite | 718 ms | 1080 ms |
| Bibles prêtes | 775 ms | 1137 ms |
| **Liste des chants visible** | **809 ms** | **1161 ms** |

- Environ 650 ms sur 809 se passent avant le premier script de Verso : création de la fenêtre et du moteur web. Le reste, scripts et données de Verso compris, prend environ 150 ms.
- L'installation des contenus fournis (dans `setup`) prend 1 ms quand la version de l'app n'a pas changé.
- `list_bibles` prend 50 ms. Avec la lecture de l'en-tête seul, elle tombe à 12 ms, mais la liste des chants n'est visible que 13 ms plus tôt (796 ms, n=6), un écart de l'ordre du bruit.
- Le tout premier lancement du binaire a pris 2968 ms (n=1), dont 1917 avant `setup` : contrôles de macOS et caches froids probables, non vérifié.

**Conclusion : rien d'important à optimiser dans le code de Verso au démarrage sur cette machine.**

## 2. Causes des points lents

### Projection d'un PDF ou d'une image

- `src/assets/js/projection-render.js:21` vide l'écran, puis le canvas (`:65`) ou l'image (`:73`) est ajouté avant d'avoir son contenu. L'écran reste vide pendant l'ouverture et le rendu.
- Chaque page est redessinée à chaque affichage, à 3840 px de large sur la machine de test (`:226`). Seul le document est gardé en cache (`:188`), ni la page rendue ni la suivante.
- À l'ouverture, l'opérateur charge le document pour les vignettes puis le détruit (`operator.js:1029`) ; l'aperçu (`:1292`) et la fenêtre projetée l'ouvrent de nouveau.

La durée est mesurée ; que l'écran soit vide pendant ce temps est déduit du code, pas observé sur un projecteur.

### Liste des Bibles

- `storage.rs:949` (`bible_content_name`) désérialise tous les versets pour lire le code et le nom : environ 6 ms par Bible, 21 ms si elle est sous licence (déchiffrement compris, n=30).
- La même lecture sert au démarrage (`storage.rs:1008`), aux Réglages (`:778`), à chaque clic sur « Afficher » (`operator.js:516`) et, plusieurs fois, à l'import Zefania (`storage.rs:1197`).
- Au 1er accès, `find_bible_path` (`:913`) lit toute la Bible pour vérifier son code, puis `load_bible_in` (`:534`) la relit.
- `list_bibles` (`lib.rs:99`), `bible_books` (`:109`) et `list_content` (`:231`) sont synchrones. Tauri les exécute alors directement dans le gestionnaire IPC (vérifié dans `tauri-macros` 2.6.2), donc a priori sur le thread principal : l'interface ne répondrait pas pendant ce temps. Gel non observé dans l'app.

### Recherche de chants

- `operator.js:378` reconstruit toute la liste à chaque frappe, sans limite de lignes. C'est l'essentiel du coût : 174 ms pour 6060 résultats, contre 20 ms quand rien ne correspond.
- `operator.js:350` renormalise tous les titres et incipits à chaque frappe : 12,5 ms sur 6240 chants, 1,5 ms sur 624.

## 3. Optimisations proposées

| Priorité | Action | Gain attendu | Effort | Risque |
|---|---|---|---|---|
| 1a | Garder l'ancien contenu à l'écran jusqu'à ce que la page ou l'image soit prête, puis échanger d'un coup | Plus d'écran vide (21 à 215 ms). Le délai reste, mais ne se voit plus | Faible | Faible : « Masquer » doit rester immédiat, et un clic rapide doit annuler le rendu précédent |
| 1b | Préparer d'avance la page suivante du PDF | Page suivante quasi immédiate (déduit) | Moyen | Moyen : mémoire, environ 33 Mo par page 16:9 à 3840 px |
| 2a | Ne lire que le code et le nom des Bibles | 47 à 11 ms pour 7 Bibles (mesuré) | Faible | Faible : une Bible au JSON correct mais aux livres mal formés serait listée. Sans effet sur les Bibles sous licence, à déchiffrer quand même |
| 2b | Rendre asynchrones `list_bibles`, `bible_books` et `list_content` | Plus de gel pendant la lecture | Faible | Faible : vérifier l'ordre des réponses au démarrage |
| 3 | Limiter les résultats affichés à 100 et normaliser les textes une seule fois | 226 à 5 ms pour « s », 61 à 10 ms pour « sei » (6240 chants, mesuré, n=25) | Faible | Moyen : prévoir l'accès aux résultats suivants. Ne pas limiter la liste d'un recueil ouvert |
| 4 | Partager la Bible en mémoire (`Arc`) au lieu de la copier (`storage.rs:538`) | 1,8 à 0,04 ms par chapitre (mesuré), imperceptible | Faible | Faible : à faire en passant, pas pour elle-même |

La priorité 3 ne se justifie que pour des bibliothèques de plusieurs milliers de chants. Avec les recueils actuels, 18 ms deviennent 3 ms, sans différence sensible.

### À ne pas toucher

- **Projection des chants et versets**, ajustement de la taille du texte compris.
- **Affichage des chants, chapitres et livres**, Psaume 119 compris.
- **Recherche biblique** : la saisie se résout dans le front. Un debounce ajouterait un délai sans rien gagner.
- **Enregistrement d'un chant** : il réécrit tout le recueil, mais en 2 ms.
- **Imports et exports** : rares, déjà hors du thread principal. L'import Zefania profitera de 2a.
- **Synchronisation et mise à jour des contenus** : le temps est celui du réseau, en arrière-plan.
- **pdf.js au démarrage** : 9 à 16 ms, un chargement différé compliquerait le code pour peu.

## 4. Remarque hors performance

`set_projection_state` (`lib.rs:451`) écrit l'état sur le disque avant de prévenir la fenêtre projetée. Le délai est négligeable (0,16 ms, pire 3,7 ms, n=300), mais si l'écriture échoue (disque plein, fichier verrouillé), la commande s'arrête et **la projection ne change pas**. Émettre d'abord, écrire ensuite réglerait les deux points. Déduit du code.

## 5. Ce qui n'a pas été mesuré

- **Vraie app** : création de la fenêtre de projection et délai réel entre le clic et le projecteur. Le lancement est mesuré en section 1, avec un binaire non empaqueté : l'ouverture depuis le Finder peut différer.
- **Changement d'écran de projection** : `lib.rs:721` attend la fermeture de l'ancienne fenêtre, jusqu'à 500 ms. Lu dans le code.
- **Windows et machines modestes** : tous les chiffres viennent d'un M2. Un ancien PC sera plus lent, dans une proportion inconnue ; c'est là que les priorités 1 et 2 compteraient le plus.
- **PDF numérisés** : les 2 PDF testés sont légers. Un scan en haute résolution serait plus long.
- **Premier lancement après une mise à jour** : les Bibles fournies sont comparées, et réécrites si elles ont changé, avant l'interface. Seul le calcul d'empreinte est mesuré : 37 ms pour 3 Bibles (n=30).
- **Disque à froid** : relire les 7 Bibles sans cache ajoute environ 28 ms (n=5).
- **Publication de la synchronisation** : l'envoi réel n'a pas été testé, pour ne rien publier.
