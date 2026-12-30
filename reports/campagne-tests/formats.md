# Campagne de tests - stockage et échanges de fichiers

**Résultat** : 75 cas, dont 68 exécutés et 7 seulement lus dans le code (signalés « Lu »).
23 anomalies trouvées et corrigées en 10 commits, dont 5 graves (perte de données ou arrêt de l'app).
`cargo test` : 98 réussis (66 au départ), 1 ignoré (il l'était déjà) ; `npm test` : 14 réussis ; script OSIS : 6 réussis.

Les tests cités sont dans le fichier Rust du même nom que la zone (`mod tests`). « Sonde » : essai ponctuel, non committé.
Tous les tests tournent sur des dossiers temporaires, sans l'app ni les vraies données.

## Matrice

### OpenLyrics

| Cas | Méthode | Résultat |
| --- | --- | --- |
| `title`, `author`, `copyright`, `ccliNo` (premier titre, auteurs réunis) | Test `parses_fields_and_follows_verse_order` | OK |
| `songbook` : nom du recueil, sinon le premier ; entier libre seulement | Test `numbers_only_free_integers` | OK |
| `lines`, `br`, texte sans `br` | Tests `parses_fields…`, `lines_without_br…` | OK |
| `verseOrder` : répétitions, casse, parties `v1a` / `v1b`, noms inconnus | Tests `verse_order_parts…`, `odd_orders_and_names` | OK |
| `verseOrder` absent, vide, ou sans section connue | Test `odd_orders_and_names` | OK, ordre du fichier |
| Section présente mais absente de `verseOrder` | Sonde | Retirée : voir « À décider » |
| Types `v c p b i e o m s` | Tests `without_verse_order…`, `export_writes_repeated…` | OK |
| Plusieurs langues, `translit` | Tests `keeps_first_language_only`, `odd_orders_and_names` | OK |
| Accords 0.8 et 0.9, `tag`, `comment`, `instrument` | Test `odd_orders_and_names` | OK |
| Entités, CDATA, DOCTYPE | Test `latin1_utf16_and_doctype…` | Corrigé (3) |
| Espaces de noms : absent, préfixé, étranger | Test `namespaces` | OK |
| UTF-8, UTF-16, Latin-1 | Test `latin1_utf16_and_doctype…` | Corrigé (3) |
| Espaces insécables | Tests `latin1_utf16…`, `non_breaking_spaces_are_kept` | Corrigé (4) |
| XML tronqué, autre racine, sans titre, sans paroles | Test `rejects_non_songs` | OK, compté comme ignoré |
| Balises imbriquées 200 000 fois | Test `deeply_nested_tags…` | Corrigé (1), grave |
| Entités en cascade | Test `oversized_archives_are_refused` | OK, refusé |
| Zip : sous-dossiers, `./`, `..`, `__MACOSX`, fichiers cachés, autres types | Test `zip_reads_every_xml…` | Corrigé (6) |
| Zip vide, corrompu, tronqué, de zéro octet | Test `zip_reads_every_xml…` | OK |
| Zip : entrée chiffrée ou compression inconnue | Test `unreadable_zip_entries…` | Corrigé (5) |
| Zip énorme une fois décompressé | Test `oversized_archives_are_refused` | Corrigé (7) |
| Export : noms en double, interdits ou réservés sous Windows, longs | Test `archive_names_are_valid_on_windows` | Corrigé (9) |
| Export : strophes de même numéro, sans numéro, numéro nul | Test `export_keeps_verse_numbers` | Corrigé (8) |
| Export : caractères interdits en XML | Test `export_keeps_verse_numbers` | Corrigé (10) |
| Import : nom ou code vide, invalide, pris ou réservé ; fichier absent ; aucun chant | Test `openlyrics_import_creates…` | OK, rien n'est écrit |

### Zefania et script OSIS

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Livres par numéro, par nom, hors des 66, par langue | Test `book_names_follow_language` | OK |
| Livres de même numéro (Bible de 66 livres, ou non) | Tests `duplicate_bnumbers…`, `duplicate_books…` | Corrigé (12) |
| Chapitres et versets manquants, en double, plages | Test `range_gaps_and_duplicates…` | OK |
| Numéros absents, nuls, non numériques, démesurés | Test `odd_numbers_and_inner_titles` | OK |
| `GRAM`, `STYLE`, `SUP`, `BR`, `NOTE`, `XREF`, `CAPTION`, `PROLOG` | Tests `notes_and_xrefs…`, `odd_numbers…` | Corrigé (14) |
| Encodages, DTD, forme courte, casse | Tests `latin1_and_dtd…`, `utf16…`, `short_form…` | OK |
| Fichier vide, tronqué, autre racine, sans verset | Test `rejects_other_roots…`, sonde | OK |
| Fichier de 70 Mo | Sonde | OK, refusé |
| Entités en cascade, balises très imbriquées | Sonde, test `deeply_nested_tags…` | Corrigé (1) |
| Nom et code proposés, vides, pris, invalides ; `.zip` refusé | Test `zefania_xml_import…` | OK |
| OSIS : versets et chapitres manquants, jalons, conteneurs, listes, plages, morceaux | Tests `tests/scripts` | Corrigé (22) |
| OSIS : fichier vide, tronqué, non XML, référence illisible | Tests `tests/scripts` | Corrigé (23) |

### Aller-retour

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Format Verso : exemples, HEC, REF, DRB, DRR, LSG (copies) | Test `verso_files_round_trip` | OK, seule la date d'ajout change |
| OpenLyrics : exemple, HEC, REF, numéros de strophes compris | Test `songbooks_round_trip…` | OK, sauf numéro des refrains : « À décider » |
| Zefania : exemple, DRB, DRR, LSG | Tests `export_round_trips_example`, `provided_bibles_round_trip` | OK |
| Zefania : autre langue, Bible incomplète, livres deutérocanoniques, versets vides en fin de chapitre | Test `export_round_trips_other_book_names` | Corrigé (11, 13) |
| `examples/` lisibles et conformes | Tests `examples_carry…`, `example_file…` | OK |

### `.vsongs`, `.vbible`, noms et codes

| Cas | Méthode | Résultat |
| --- | --- | --- |
| JSON vide, mal formé, champ absent, mauvais type de valeur | Test `hand_written_files…` | Corrigé (15) : champ et ligne indiqués |
| BOM, UTF-16 | Test `hand_written_files…` | Corrigé (15) |
| Champs inconnus à l'ajout, au renommage, à l'export | Tests `hand_written_files…`, `renaming_keeps_unknown_fields`, `verso_files_round_trip` | Corrigé (18) |
| Bible ajoutée comme recueil et inversement, format inconnu, version plus récente | Test `header_is_optional…` | OK |
| Ancien tableau de chants | Tests `hand_written_files…`, `export_of_a_bare_song_array…` | Corrigé (15) |
| Code absent ou sans lettre ni chiffre | Test `hand_written_files…` | Corrigé (16) |
| Code déjà pris, remplacement confirmé ou non | Tests `import_never_replaces…`, `a_songbook_code_is_taken…` | Corrigé (17) |
| Code d'un contenu fourni, sous plusieurs écritures | Tests `provided_code_cannot_be_taken`, `hand_written_files…` | OK, refusé |
| Casse, accents, espaces, caractères interdits, `CON`, `../` | Test `file_names_cannot_leave_their_folder` | OK |
| Code de 300 lettres | Test `file_errors_are_explained` | OK, refusé avec une erreur claire |
| Renommage : code ou nom pris, casse seule, fichier existant | Tests `renaming_a_songbook…`, `renaming_a_bible…` | OK |

### Écriture, édition, accès simultanés

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Échec d'écriture : dossier absent, cible impossible, accès refusé | Tests `failed_writes…`, `file_errors…` | Corrigé (21) |
| Disque plein, volume en lecture seule | Sonde sur une image disque de 2 Mo | OK, fichier d'origine intact, aucun reste |
| Écritures simultanées du même fichier | Test `simultaneous_writes_never_mix` | Corrigé (21) |
| Édition : aucun champ perdu, code du recueil conservé | Test `saving_a_song_loses_no_field` | Corrigé (18), grave |
| Édition : seul le recueil du chant est réécrit | Test `saving_a_song_rewrites_only…` | OK |
| Fichier modifié, remplacé ou supprimé pendant que le chant est ouvert | Test `saving_a_song_changed_on_disk…` | Corrigé (19), grave |
| Ajout ou renommage d'un recueil pendant qu'un chant est ouvert | Test `song_ids_survive_other_songbooks` | Corrigé (19), grave |
| Un recueil illisible parmi d'autres | Test `one_broken_songbook…` | Corrigé (20) |
| Contenu fourni : modification, renommage, export d'une Bible | Tests `provided_…`, `renaming_a_songbook…` | OK, refusé |
| Contenu fourni : `update_song` et `delete_content` appelées directement | Lu | Contrôle fait avant toute écriture |
| Suppression, puis nouvelle suppression | Test `deleted_content_is_kept_aside` | OK |
| Enregistrement pendant un renommage ou un import | Lu | Corrigé (19) : un seul verrou pour ces modifications |
| Cache des chants et des Bibles rempli pendant un ajout | Lu | Corrigé (19) : verrou gardé pendant la lecture |
| Verrous empoisonnés | Lu | Sans objet en production (`panic = "abort"`) |

### PDF et images

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Extensions, casse, fichiers cachés, `._*`, `.bak` | Test `listing_keeps_visible_files…` | OK |
| Dossier nommé `x.png`, lien symbolique, lien cassé | Test `listing_keeps_visible_files…` | Corrigé (2) |
| Fichier ajouté sur lui-même, directement ou par un lien | Test `copying_a_file_onto_itself…` | Corrigé (2), grave |
| Même nom qu'un fichier présent | Test `copying_a_file…`, README | OK, remplacé comme documenté |
| Tri par nom sans tenir compte de la casse | Test `deleted_content_is_kept_aside` | OK, voir « À décider » |

### Messages

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Chaque `msg!` a ses deux langues et les mêmes variables | Script sur les 9 fichiers | OK |
| Erreurs du système, d'archive, de JSON et de XML | Tests `file_errors…`, `hand_written_files…` | Corrigé (21) |
| Messages en français | Lu | Les tests Rust tournent en anglais |
| Noms de fichiers et chemins sous Windows | Lu | `file_name` gère `\` et les lecteurs ; un test propre à Windows est ajouté |
| Remplacement d'un fichier en lecture seule sous Windows | Lu | Non vérifié : voir « Non testé » |

## Anomalies corrigées

| N° | Gravité | Anomalie et cause | Commit |
| --- | --- | --- | --- |
| 1 | Grave | Un XML aux balises très imbriquées arrêtait l'app (récursion). | `9428e5d` |
| 2 | Grave | Une image ou un PDF du dossier Verso, glissé sur la fenêtre, était vidé (copie sur lui-même). Un dossier `x.pdf` était listé comme un fichier. | `bed499e` |
| 3 | Moyenne | Chants OpenLyrics en Latin-1 ou avec DOCTYPE ignorés. | `9f39a51` |
| 4 | Moyenne | Espaces insécables perdues dans les titres et les versets. | `9f39a51` |
| 5 | Moyenne | Une entrée chiffrée ou non prise en charge faisait refuser toute l'archive. | `5c351d8` |
| 6 | Moyenne | Chants rangés sous `./` pris pour des fichiers cachés. | `5c351d8` |
| 7 | Moyenne | Petite archive pouvant remplir la mémoire : limite de 256 Mo décompressés. | `5c351d8` |
| 8 | Moyenne | Deux textes sous un même numéro décalaient les strophes suivantes. | `c937906` |
| 9 | Faible | Chant titré « Con » ou « Aux » : fichier impossible à extraire sous Windows. | `c937906` |
| 10 | Faible | U+FFFE et U+FFFF rendaient le chant exporté illisible. | `c937906` |
| 11 | Grave | Bible étrangère, incomplète ou deutérocanonique : livres renommés au réimport (« Matthäus » devenait « Genèse »). | `4206dbf` |
| 12 | Moyenne | Deux livres de même numéro : le second était inaccessible. | `4206dbf` |
| 13 | Faible | Versets vides en fin de chapitre perdus. | `4206dbf` |
| 14 | Faible | `CAPTION` dans un verset gardé, contrairement au README. | `4206dbf` |
| 15 | Moyenne | Fichiers du Bloc-notes et anciens tableaux de chants refusés ; erreurs incompréhensibles. | `6072692` |
| 16 | Moyenne | Fichiers sans code valable acceptés sous un même nom de fichier : le second proposait d'écraser le premier. | `6072692` |
| 17 | Moyenne | Recueil de même code sous un autre nom de fichier : doublon au lieu d'un remplacement. | `6072692` |
| 18 | Grave | Enregistrer un chant effaçait les champs inconnus et pouvait changer le code du recueil. Même perte au renommage et à l'export. | `c530595` |
| 19 | Grave | Identifiants des chants décalés par un ajout ou un renommage : l'enregistrement pouvait viser un autre chant. Une modification extérieure était écrasée. | `c530595` |
| 20 | Moyenne | Un seul recueil illisible faisait disparaître tous les chants. | `c530595` |
| 21 | Faible | Fichiers `.tmp` laissés après un échec et partagés entre écritures ; erreurs système en anglais seulement. | `bed499e`, `05fd88c` |
| 22 | Moyenne | `osis_to_verso.py` : versets décalés après un manque, conteneurs lus comme une Bible vide, plantage sur les plages, morceaux perdus. | `77f24da` |
| 23 | Faible | `osis_to_verso.py` : « OK » pour une Bible vide, erreurs brutes de Python. | `77f24da` |

`5b27184` ajoute des tests et `reports/` ce rapport. Certains commits réunissent des anomalies voisines, au lieu d'un commit chacune.

## À transmettre

- **Synchro** - `src-tauri/src/sync.rs:174` : `copy_songbooks` copie avec `fs::copy`, sans écriture atomique ni le verrou des contenus. Un chant enregistré pendant la récupération peut être écrasé, et un recueil lu à cet instant peut être tronqué. Proposition : rendre `lock_content` visible (`pub(crate)`), le prendre pendant la copie, et copier avec `write_atomic`.
- **Réglages** - `src/assets/js/content-manager.js:300` : la vérification du code ignore seulement la casse. `A-B` face à `A B` laisse « Ajouter » actif ; le refus vient ensuite de Rust, avec un message clair. Proposition : comparer les lettres et chiffres comme `slug` dans `storage.rs`.
- **Opérateur, synchro** - `src/assets/js/sync.js:56` et `:73` : les commentaires disent les identifiants recalculés à chaque changement. Ils ne changent plus que si le fichier, le rang ou le titre du chant change. Le code reste correct.

## À décider

1. Une section absente de `verseOrder` est retirée à l'import, sans avertissement. La garder à la fin éviterait de perdre des paroles, mais certains fichiers les écartent exprès.
2. Le numéro d'un refrain (`R1`, `R2`, 18 sections dans Reflets 4) est perdu par OpenLyrics, comme le README le laisse entendre. Il n'est pas projeté, mais il apparaît dans la zone de modification.
3. Un recueil illisible est maintenant laissé de côté sans message : il apparaît dans les Réglages sous son nom de fichier. Faut-il l'y signaler ?
4. Un fichier `.json` déposé dans `songbooks` sans le préfixe `songbook-` est listé dans les Réglages, mais ses chants n'apparaissent pas.
5. Les listes de PDF et d'images trient « 10 » avant « 2 » et « É » après « Z ».
6. L'écriture atomique ne force pas l'écriture sur le disque (`sync_all`) : une coupure de courant juste après un enregistrement peut le perdre. Le forcer ralentirait aussi l'état de projection.
7. Les copies `.bak` des contenus supprimés ne sont jamais effacées, et supprimer deux fois le même nom ne garde que la dernière.

## Non testé

- Commandes Tauri de bout en bout (sélecteur de fichiers, messages à l'écran) : elles demandent l'app réelle, réservée à une autre conversation.
- Windows : aucun poste disponible. Reste à vérifier là-bas le remplacement d'une image en lecture seule, et d'un fichier ouvert par un autre programme.
- Import dans un autre logiciel (OpenLP) des fichiers exportés, dont `v1a` / `v1b`, `UND` et les numéros de livres après 66.
- `osis_to_verso.py` sur une vraie Bible OSIS complète : aucune source dans le dépôt.
