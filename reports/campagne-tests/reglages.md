# Campagne de tests - Réglages, modales, signalement, mises à jour, traductions

Branche `claude/tests-reglages-9bf8da`, base `57ab080`.

**Résultat.** 202 contrôles automatiques écrits et exécutés : 158 dans la vraie page opérateur (API simulée), 35 sur `feedback.php` servi en local, 9 sur les traductions. 19 anomalies corrigées, un commit chacune.
Aucune perte de données trouvée ; les plus gênantes : journaux texte refusés par le serveur de signalement, installation d'une mise à jour qui pouvait être relancée pendant qu'elle tournait, suppression annoncée en échec alors qu'elle avait réussi.
Transmis : 2, repris par d'autres conversations. À décider : 8. Aucun envoi réel, aucun fichier Rust ni `operator.css` modifié.

## Méthode

- **Page** : `tests/fixtures/settings-checks.html` recharge la vraie fenêtre opérateur dans un cadre pour chaque cas et y agit comme l'utilisateur (`?only=texte` pour filtrer). Toute erreur de page ou promesse rejetée fait échouer le cas. Navigateur intégré (Chromium), pas WebKit ni WebView2.
- **Node** : `npm test` lance `tests/js/reglages-i18n.test.mjs` et `tests/js/reglages-feedback.test.mjs` (PHP local, faux `sendmail`, dossier temporaire).
- **Lu** : lu dans le code, pas exécuté.

## Matrice

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Six rubriques, ouverture directe, rubrique inconnue | Page | OK |
| Langue, deux thèmes, alignement, position, police : effet immédiat, valeur enregistrée, événement émis | Page | OK |
| Valeurs relues de `settings.json` ; valeurs invalides ou absentes ; lecture impossible | Page | OK, sauf écran illisible (transmis, T1) |
| Enregistrement impossible | Page | Pas d'erreur, mais rien n'est dit (D1) |
| Écran : choix, débranché, rebranché, aucun écran, liste impossible, menu ouvert pendant la relecture | Page | 2 corrigées (9, 10) |
| Dossier Verso, menu natif, version : refus | Page | Pas d'erreur, rien n'est dit (D1) |
| Ajout : OpenLyrics, Verso (`.vsongs`, `.vbible`, `.json`, majuscules, chemin Windows), Zefania | Page | OK |
| Ajout : bilans au singulier et au pluriel, aucun chant, mélange, contenu fourni refusé, Remplacer (annulé, confirmé) | Page | OK |
| Ajout : sélecteur annulé ou en erreur, choix successifs, nom tapé gardé | Page | OK |
| Ajout et Modifier : nom ou code pris, invalides, espaces, casse, codes de même nom de fichier | Page | 2 corrigées (6, 19) |
| Ajout : double clic sur Choisir ou Ajouter, fermeture pendant l'ajout ou la lecture, réouverture | Page | 2 corrigées (4, 5) |
| PDF et images : un, plusieurs, échecs partiels ou complets, rubrique changée en cours de route | Page | 1 corrigée (5) |
| Listes vides, longues, illisibles, réponse en retard, noms contenant du HTML | Page | OK |
| Afficher : succès, échec, clics rapides | Page | 1 corrigée (7) |
| Supprimer : mot FR et EN, annulation, Échap, double clic, Entrée répétée, échec puis nouvel essai | Page | 2 corrigées (8, 11) |
| Modifier : succès, conflits, casse seule, échec, double validation, fermeture pendant l'enregistrement | Page | OK |
| Exporter : quatre formats, annulation, échec, nom interdit, rubrique changée | Page | 1 corrigée (4) |
| Chacune des 6 modales : Tab et Maj+Tab piégés, un seul `aria-modal`, Échap, focus rendu | Page | OK |
| Chacune des 6 modales : voile, glisser vers l'extérieur, Cmd+W, raccourcis de l'opérateur inactifs | Page | OK |
| Chacune des 6 modales, puis chaque commande du menu natif | Page | OK |
| Menu déroulant : clavier, Échap, Tab, bascule, défilement, redimensionnement, reste dans la fenêtre | Page | OK |
| Signalement : champs et fichiers transmis, double envoi, référence du chant | Page | 1 corrigée (12) |
| Signalement : 5 fichiers, 10 Mo, 20 Mo, types, image réduite, collage, dépôt | Page | OK |
| Signalement : brouillon protégé, fermeture pendant la lecture d'un fichier, réouverture après envoi | Page | 1 corrigée (13) |
| Signalement : hors ligne, 429, 413, 415, 500, réponse sans JSON, envoi lent | Page | 2 corrigées (14, 17) |
| Serveur : champs, valeurs en tableau, piège à robots, longueur, UTF-8 abîmé | Node | 1 corrigée (1) |
| Serveur : injection d'en-têtes (adresse, sujet, version, nom de fichier) | Node | OK |
| Serveur : 24 contenus acceptés, 9 refusés, tailles maximales avec 128 Mo de mémoire | Node | 1 corrigée (2) |
| Serveur : 5 envois par heure ; une adresse bloquée ne compte plus dans la limite du jour ; origines (100 par jour : seuil lu, pas atteint en test) | Node | 1 corrigée (3) ; origines : D4 |
| Mises à jour : à jour, disponible, impossible, hors ligne au lancement, installation interrompue puis relancée, version Store | Page | OK |
| Mises à jour : vérifications simultanées, réponse en retard pendant l'installation | Page | 1 corrigée (15) |
| Traductions : clés, variables, clés manquantes, inutilisées ou en double, textes de repli, textes en dur, conventions | Node | 1 corrigée (18) |
| Langue changée avec Réglages, À propos, signalement ; pendant une installation | Page | 1 corrigée (16) |
| Langue changée avec Ajouter, Modifier ou Remplacer ouverte | Lu | Impossible : la langue se change dans Général, que ces boîtes recouvrent |
| Fenêtre Raccourcis : FR et EN, macOS et Windows, langue et thème suivis ; chaque raccourci essayé avec Cmd et Ctrl | Page | OK |
| Affichage à 1280 x 820, 901, 899 et 500 x 600, FR et EN, noms de 170 caractères : aucun débordement mesuré | Page, thème clair | OK |
| Thème sombre à 500 x 600 : suppression, signalement, menu des écrans | 3 captures | OK |

## Anomalies corrigées

Chaque cas a échoué avant la correction et passe après, sauf la 18 pour ses textes anglais (relecture).

| N° | Gravité | Reproduction | Cause | Commit |
| --- | --- | --- | --- | --- |
| 1 | Faible | Nom de fichier en UTF-8 abîmé : message envoyé, mais échec affiché si PHP affiche ses avertissements | Avertissement écrit avant le JSON | `8be87a7` |
| 2 | Moyenne | Joindre un journal avec des virgules, un script, un e-mail collé, du JSON par lignes : refusé | Type détecté comparé à une liste trop courte | `c5f6439` |
| 3 | Moyenne | Une seule adresse bloquée continue d'envoyer : plus personne ne peut signaler de la journée | Compteur du jour augmenté avant de vérifier l'adresse | `c0f08df` |
| 4 | Faible | Double clic sur Choisir, Ajouter des PDF ou Exporter : deux boîtes du système à la suite | Aucun verrou | `2deee8c` |
| 5 | Faible | Rubrique ou boîte quittée pendant le choix : PDF ajoutés aux images, ou erreur | Rubrique lue après l'attente | `50b758c` |
| 6 | Faible | Ajouter une Bible avant la fin du chargement : code d'un recueil annoncé comme pris | Liste de la rubrique précédente | `dfc79b8` |
| 7 | Faible | Deux clics rapides sur Afficher, tous deux en échec : case inversée | Retour à l'opposé du clic, pas à la valeur enregistrée | `c592b95` |
| 8 | Moyenne | Double clic ou Entrée répétée pour supprimer : plusieurs suppressions demandées, erreur affichée à tort | Aucun verrou | `d14dfc1` |
| 9 | Faible | Aucun écran détecté : menu vide | Menu ouvert sans élément | `e249eab` |
| 10 | Faible | Écran intégré choisi en français, débranché, interface en anglais : libellé français | Libellé enregistré | `547060b` |
| 11 | Faible | Supprimer ou annuler : focus perdu | Liste réécrite | `1a612b3` |
| 12 | Moyenne | Signaler une erreur, puis Cmd/Ctrl+Entrée : la référence part sans description | Règle du bouton non appliquée au clavier | `fddc756` |
| 13 | Moyenne | Fermer pendant la lecture d'un fichier, rouvrir : ancien fichier joint, Envoyer sans effet | Compteur négatif | `6fddae2` |
| 14 | Faible | Corriger l'adresse : le message d'erreur reste | Statut non effacé | `974c983` |
| 15 | Moyenne | Vérification en retard pendant l'installation : Installer redevient actif, ou la mise à jour est oubliée | Vérifications indépendantes | `c2082a8` |
| 16 | Faible | Langue changée pendant l'installation : bouton d'À propos non traduit | Texte posé sans sa clé | `af45eab` |
| 17 | Faible | Envoi en échec : focus perdu | Bouton désactivé pendant l'envoi | `3aa53f8` |
| 18 | Faible | « Search a PDF », « Search an image », guillemets droits, deux textes de repli périmés | Textes | `7c0a74b` |
| 19 | Faible | Recueil ou Bible de code `A B`, ajouter ou renommer en `A-B` : Ajouter ou Enregistrer reste actif, puis Rust refuse (trouvée par la conversation « formats ») | Code comparé sans la casse seulement, pas comme `slug` (`storage.rs`, branche `claude/tests-formats-d39b36`) | `0259947` |

Les anomalies 4 à 6 demandent d'agir pendant une boîte du système ou un chargement : rares dans l'app réelle, où cette boîte bloque en principe la fenêtre.

## Transmis

- **T1 - `src/assets/js/projection-window.js:14`** (repris par la conversation « projection ») : `_savedScreen()` rend telle quelle une valeur illisible. Avec `"projection_screen": "abc"` (ou `{}`, `[]`, `3`) dans `settings.json`, les Réglages affichent « Écran principal (non connecté) ». Un nouveau choix répare. Proposition : renvoyer `null` sauf pour un objet dont `x`, `y`, `width` et `height` sont des nombres.
- **T2 - `src/assets/js/api.js:200`** (repris par la conversation « opérateur ») : `fetch` sans délai maximal. Si le serveur ne répond pas, le formulaire reste sur « Envoi… », ne peut pas être fermé, et les raccourcis de projection restent inactifs. Proposition : `signal: AbortSignal.timeout(60000)`, traité comme « hors ligne ». Lié à D2.

## À décider

- **D1** Réglage non enregistré (disque plein, droits) ou dossier Verso impossible à ouvrir : rien n'est affiché, et le réglage revient à l'ancien au prochain lancement. Afficher une erreur ?
- **D2** Permettre de fermer le formulaire pendant un envoi lent ? Aujourd'hui, c'est refusé volontairement.
- **D3** Version Microsoft Store : « Vérifier maintenant » répond toujours « Verso est à jour », sans avoir rien vérifié. Masquer le bouton, ou renvoyer vers le Store ?
- **D4** `feedback.php` accepte toutes les origines (`*`) : n'importe quel site peut y poster, dans la limite de 5 par heure et par adresse. Restreindre à l'app et au site ?
- **D5** Limites PHP du serveur en ligne non vérifiées : `upload_max_filesize` doit être d'au moins 10 Mo et `post_max_size` d'au moins 21 Mo, sinon les gros envois échouent. À contrôler dans cPanel.
- **D6** Fichier vide (0 octet) joint : accepté par l'app, refusé par le serveur avec un message qui ne le nomme pas.
- **D7** Coller depuis Word ou Excel peut fournir du texte et une image : l'app joint alors l'image et ne colle pas le texte (lu, non reproduit).
- **D8** La fenêtre Raccourcis ne cite ni `Cmd/Ctrl ,` (Réglages) ni `Cmd/Ctrl Entrée` (envoyer un signalement), alors que le README parle de liste complète.

## Non testé

- App réelle, WebKit et WebView2, boîtes de fichiers et menus natifs, vraie installation d'une mise à jour, branchement réel d'un écran : conversation « app réelle ».
- Windows : seuls les libellés et les chemins ont été simulés.
- `cargo test` non relancé : aucun fichier Rust modifié.
- Serveur de signalement en ligne : aucun envoi réel, volontairement. Les corrections 1 à 3 n'y seront actives qu'après déploiement du site.
