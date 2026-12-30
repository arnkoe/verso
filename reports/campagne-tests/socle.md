# Campagne de tests - socle (contenus fournis, synchro, réglages, écrans, configuration)

**Résultat** : 86 cas, dont 68 exécutés et 18 seulement lus dans le code ou non exécutables ici (signalés « Lu »).
22 anomalies trouvées et corrigées en 6 commits, dont 5 graves : perte de recueils par la synchro, projection ouverte hors de l'écran.
`cargo test` : 131 réussis (98 au départ), 1 ignoré (accès réseau, il l'était déjà) ; `npm test` : 19 réussis (14 au départ).

Les tests cités sont dans le fichier Rust de la zone (`mod tests`), sauf mention contraire. La synchro n'a tourné que sur des dépôts Git temporaires, sans la configuration Git du poste ; la mise à jour en ligne, sur un faux serveur local. L'app n'a pas été lancée. Les commits réunissent des anomalies voisines, au lieu d'un commit chacune.

## Matrice

### Synchro (`sync.rs`)

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Aller-retour entre deux postes, rien de neuf, rien à publier | Test `songbooks_travel_between_two_workstations` | OK |
| Même recueil modifié des deux côtés | Test `last_writer_wins` | Corrigé (5) : le texte remplacé est gardé en `.bak` |
| Recueil ajouté sur ce poste, jamais publié, puis récupération | Test `a_new_local_songbook_survives_a_pull` | Corrigé (1), grave |
| Poste en retard qui publie | Test `an_outdated_workstation_does_not_undo_the_others` | Corrigé (2), grave |
| Même cas, juste après la mise à jour de Verso | Test `the_first_push_after_an_update…` | Corrigé (2) |
| Dossier des recueils vidé, absent ou illisible | Test `a_missing_folder_is_not_published` | Corrigé (3), grave |
| Chant enregistré pendant une récupération | Test `a_song_saved_during_a_pull_is_kept_then_published` | Corrigé (4), grave |
| Recueil supprimé sur un poste | Test `a_removed_songbook_disappears_everywhere` | Corrigé (5) : copie `.bak` |
| Recueil supprimé ici et modifié ailleurs | Test `a_removed_songbook_disappears_everywhere` | OK, la modification l'emporte |
| Recueil abîmé, ici ou dans le dépôt | Test `a_damaged_songbook_does_not_spread` | Corrigé (6) |
| Clone verrouillé, abîmé, incomplet ou interrompu (5 cas) | Test `a_broken_clone_is_repaired` | Corrigé (7) |
| Restes d'une publication interrompue | Test `leftovers_in_the_clone_are_ignored` | Corrigé (7) |
| Clone abîmé dans un dossier lui-même versionné | Test `a_parent_repository_is_never_touched` | Corrigé (8) |
| Autre poste qui publie pendant l'envoi | Test `a_rejected_push_is_tried_again` | Corrigé (9) |
| Serveur muet | Test `a_silent_server_does_not_block` | Corrigé (10) |
| Dépôt injoignable, puis de nouveau joignable ; première récupération hors connexion | Test `unreachable_remote_changes_nothing` | OK |
| Git absent | Test `missing_git_is_explained` | OK |
| Git sans identité, ou qui demande une phrase de passe | Test `publishing_works_without_a_git_identity` | Corrigé (11) |
| `sync.json` absent, vide, invalide, incomplet | Test `configuration_is_checked` | OK, refusé |
| `sync.json` du Bloc-notes, espaces, branche vide ou absente | Test `configuration_is_checked` | Corrigé (12) |
| Autre dépôt ou autre branche | Test `another_repository_or_branch_can_be_chosen` | OK |
| Copie atomique, sous le verrou des contenus | Lu, tests ci-dessus | Corrigé (4) |
| Identifiants refusés, expirés | Lu | Échec signalé, aucune question posée |
| Messages d'erreur | Lu | En français seulement : l'interface affiche son propre texte |

### Contenus fournis (`library.rs`)

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Première installation, contenu modifié déjà présent | Test `first_install_replaces_existing_files` | OK |
| Fichier de l'utilisateur au nom d'un contenu désormais fourni | Test `personal_file_replaced…` | Corrigé (13) : copie `.bak` |
| Version plus récente ou identique | Test `app_update_only_replaces…` | OK |
| Version plus ancienne, fichier absent du paquet | Test `incomplete_package_and_older_version` | OK |
| `library.json` absent, vide, invalide, d'une autre version | Test `missing_or_damaged_state_is_rebuilt` | OK |
| Fichier effacé ou abîmé sur le poste | Test `online_update_replaces_only_what_differs` | OK, rétabli en ligne |
| Contenu masqué, puis mis à jour ; contenu supprimé autrefois | Tests `visibility_persists…`, `content_deleted_before…` | OK |
| Poste synchronisé | Test `synced_workstation_keeps_its_songbooks` | OK |
| Date d'installation | Test `install_date_follows…` | OK |
| En ligne : nouvelle version, rien de neuf, fichier retiré du dépôt | Tests `online_update_replaces…`, `online_update_fails_quietly…` | OK |
| En ligne : réponse tronquée, interrompue, d'un autre contenu, en erreur, trop grosse | Test `online_update_refuses_unexpected_answers` | OK, l'autre recueil est mis à jour |
| En ligne : réponse plus longue qu'annoncé | Test `online_update_refuses_unexpected_answers` | Corrigé (14) |
| En ligne : hors connexion, serveur muet, portail Wi-Fi, limite de GitHub | Test `online_update_fails_quietly…` | OK |
| Autre recueil que celui attendu, recueil vide | Test `download_is_checked…` | OK, refusé |
| Images de départ | Lu | Copiées au premier lancement si le dossier est vide |

### Bibles sous licence (`licensed.rs`)

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Build sans clé | Tests `licensed_bible_is_absent_without_its_key`, `listed_licensed_bible_is_skipped…` | OK |
| Mauvaise clé, chaque octet altéré, chaque longueur tronquée | Test `altered_file_or_wrong_key_is_refused` | OK |
| Fichier renommé, sans crédit | Tests `renamed_licensed_file_is_ignored`, `bible_without_credit…` | OK |
| Export refusé dans les deux formats | Test `provided_bibles_cannot_be_exported` | OK |
| Texte jamais écrit en clair | Tests `licensed_bible_is_listed_and_loaded_without_a_clear_copy`, `projected_licensed_text_is_not_saved` | OK |
| Aucune copie du texte dans le stockage de l'interface | Lu (`localStorage`) | OK |
| Installation, correction en ligne, clé inconnue | Tests `listed_licensed_bible_is_installed…`, `download_with_an_unknown_key…` | OK |
| Compilation avec une clé factice, vide, mal formée | Sonde | OK : tests réussis, sans Bible, compilation refusée |
| Outil `encode_bible` : nominal, sans clé, mauvaise clé, sans argument | Sonde | OK |

### Réglages et état de projection

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Fichier absent, abîmé, fusion des changements, réglage inconnu | Test `settings_are_merged…` | OK |
| JSON d'une autre forme, valeurs hors limites, ancienne version | Test `odd_files_never_block_the_settings` | OK, l'interface contrôle les valeurs |
| `settings.json` enregistré par le Bloc-notes | Test `odd_files_never_block_the_settings` | Corrigé (15) |
| Fichier présent mais illisible | Test `odd_files_never_block_the_settings` | OK, rien n'est remplacé |
| Écritures simultanées | Test `simultaneous_changes_are_all_kept` | OK |
| État de projection absent, abîmé, d'une autre version | Test `odd_files_give_no_state` | Corrigé (16) |
| 200 états rapprochés : le dernier envoyé est celui enregistré | Test `the_last_state_sent_is_the_one_saved` | OK |
| Enregistrement impossible | Test `the_last_state_sent_is_the_one_saved` | OK, l'état reste en mémoire |
| Ordre des commandes entre les deux fenêtres | Lu | Commande synchrone, exécutée sur le fil principal, une à la fois |

### Commandes (`lib.rs`)

| Cas | Méthode | Résultat |
| --- | --- | --- |
| `read_dropped_file` : type, casse, accents, vide, absent, dossier, trop gros | Test `dropped_files_are_checked_before_reading` | OK |
| `read_dropped_file` : lien vers un fichier d'un autre type | Test `dropped_files_are_checked_before_reading` | Corrigé (17) |
| Chapitre 0, trop grand, livre inconnu | Test `a_chapter_is_found_by_exact_book_name` (`bibles.rs`) | OK |
| Noms de fichiers hors du dossier Verso | Test `file_names_cannot_leave_their_folder` (`storage.rs`) | OK |
| Chant sans strophe, type de contenu inconnu, média absent ou d'un autre type | Lu | OK, refusé en FR et EN |
| Blocage du fil principal | Lu | Voir « À décider » (7) |
| Erreurs en FR et EN | Lu | Celles restées en français ne sont pas affichées |

### Écrans et projection

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Aucun écran, un seul, plusieurs | Tests `tests/js/socle-monitors.test.mjs` | OK |
| Écran débranché, déplacé, changé d'échelle | Tests `socle-monitors`, `monitors` | OK |
| Noms identiques, écran sans nom, dalle intégrée | Tests `socle-monitors` | OK |
| Position et taille selon l'échelle de l'écran cible | Test `projection_covers_the_target_screen_at_any_scale` | Corrigé (18), grave |
| Écran que le système ne nomme pas | Lu | Corrigé (19) |
| Noms lisibles sous macOS et Windows | Lu | OK |

### Menus

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Libellés FR et EN, changement de langue | Lu | OK, chaque élément garde ses deux libellés |
| Place des Réglages et de Quitter sur macOS, Windows, Linux | Lu | OK, conforme au README |
| Raccourcis du menu face à ceux de `navigation.js` | Lu | `Cmd/Ctrl+M` réduit aussi la fenêtre : la page passe d'abord, à confirmer dans l'app |
| `Ctrl+W` dans la fenêtre Raccourcis sous Windows | Lu | Sans effet, contrairement au README : « À transmettre » |

### Configuration

| Cas | Méthode | Résultat |
| --- | --- | --- |
| Droits de chaque fenêtre | Test `each_window_has_the_permissions_its_page_uses`, sur la table de droits de Tauri | Corrigé (20, 21) |
| CSP, portée du protocole `asset` | Lu | Corrigé (22) |
| Features `store`, `simulate-update`, les deux | `cargo check` | OK |
| Version identique dans les trois fichiers | Test `version_is_the_same_everywhere` | OK |
| Workflows : syntaxe | Analyse YAML | OK |
| Workflows : étapes, conditions, secrets | Lu | OK, voir « À décider » (4, 5) |
| Tests des scripts Python en CI | Lu, tests lancés ici | Ajoutés |
| Paquet MSIX : manifeste, logos | Analyse XML, fichiers présents | OK |
| `build-msix.ps1` | Lu | PowerShell absent de ce poste |
| `cargo clippy` | Lancé | 5 remarques de style, hors de cette zone |
| Contrôle des dépendances | Non exécuté | `cargo audit` et `cargo deny` ne sont pas installés |

### Recueils et Bibles fournis (signalés, non modifiés)

| Fichier | Méthode | Résultat |
| --- | --- | --- |
| HEC, 304 chants | Script | Numéros complets, aucun texte vide, aucun caractère anormal |
| REF, 320 chants | Script | Idem. Le chant 81 n'a qu'une strophe, numérotée 2 |
| Titres en double | Script | HEC 157 et 281, 184 et 276 ; REF 119 et 206 ; textes différents |
| Darby | Script | 31 102 versets, 3 vides : Matthieu 23.14, Actes 8.37 et 15.34 |
| Darby révisée | Script | 31 166 versets, aucun vide. Découpage de chapitres différent (Genèse 31 et 32, Joël, Malachie) |
| Louis Segond 1910 | Script | 31 102 versets, aucun vide |

## Anomalies corrigées

Synchro : `c7cf604` et `d263663`. Contenus fournis : `ab946cc`. Réglages et état : `9b1bbd9`. Commandes et écrans : `7c1efa1`. Configuration : `aa3ba52`.

| N° | Gravité | Anomalie et cause | Commit |
| --- | --- | --- | --- |
| 1 | Grave | Un recueil ajouté sur un poste synchronisé était effacé, sans copie, au lancement suivant. | `c7cf604` |
| 2 | Grave | Publier un chant envoyait tous les recueils du poste : un poste en retard annulait les corrections des autres et retirait leurs ajouts. | `c7cf604`, `d263663` |
| 3 | Grave | Un dossier de recueils vidé retirait HEC et REF du dépôt, pour tout le monde. | `c7cf604` |
| 4 | Grave | Un chant enregistré pendant une récupération était écrasé (copie sans verrou, ni écriture atomique). | `c7cf604` |
| 5 | Moyenne | Texte non publié remplacé ou recueil retiré, sans aucune copie. | `c7cf604` |
| 6 | Moyenne | Un recueil abîmé se transmettait aux autres postes. | `c7cf604` |
| 7 | Moyenne | Un verrou laissé par un arrêt brutal ou un clone abîmé bloquait la synchro pour toujours ; un reste de publication revenait. | `c7cf604` |
| 8 | Moyenne | Avec un clone abîmé, Git remontait à un dépôt parent et pouvait y agir. | `c7cf604` |
| 9 | Moyenne | Un envoi refusé n'était pas retenté : la modification se perdait à la récupération suivante. | `c7cf604` |
| 10 | Moyenne | Un serveur muet bloquait toutes les synchronisations suivantes. | `c7cf604` |
| 11 | Moyenne | Sans identité Git, ou avec des commits signés, rien n'était publié. | `c7cf604` |
| 12 | Faible | `sync.json` avec BOM refusé, espaces autour de l'adresse non ignorées. | `c7cf604` |
| 13 | Moyenne | Un recueil de l'utilisateur au nom d'un contenu nouvellement fourni était écrasé sans copie. | `ab946cc` |
| 14 | Faible | Une réponse sans fin pouvait remplir la mémoire. | `ab946cc` |
| 15 | Faible | `settings.json` avec BOM ou en UTF-16 lu comme vide, puis écrasé. | `9b1bbd9` |
| 16 | Faible | Un état de projection qui n'est pas un objet était transmis à l'interface. | `9b1bbd9` |
| 17 | Faible | Un lien `photo.png` pouvait joindre un fichier d'un autre type. | `7c1efa1` |
| 18 | Grave | macOS, écran principal standard et projection sur un écran Retina ou HiDPI : fenêtre placée hors de l'écran. Trouvé en lisant `tao`, vérifié par calcul, pas sur deux vrais écrans. | `7c1efa1` |
| 19 | Faible | Écran sans nom appelé « Écran » même en anglais. | `7c1efa1` |
| 20 | Moyenne | La fenêtre Raccourcis n'avait aucun droit : ouverte, elle ne suivait ni la langue ni le thème. | `aa3ba52` |
| 21 | Faible | Droits inutiles : créer et déplacer des fenêtres, installer une mise à jour depuis la projection. | `aa3ba52` |
| 22 | Faible | CSP et protocole `asset` trop larges (GitHub, dossier Documents, toutes les données). | `aa3ba52` |

## À transmettre

- **Réglages, opérateur** - `src/assets/js/operator.js:47` : ajouter ou supprimer un recueil ne lance pas de publication, au contraire de « Modifier ». Un recueil supprimé sur un poste synchronisé revient donc au lancement suivant. Proposition : appeler `_scheduleSyncPush()` dans `applyContentChange` quand `kind === 'songbooks'`.
- **Raccourcis** - `src/assets/js/utility.js`, `README.md` et `README.fr.md` (ligne 149) : `Ctrl+W` ne ferme pas cette fenêtre sous Windows, où le menu utilise `Alt+F4`. Corriger le README, ou gérer la touche et ajouter `core:window:allow-close` à `capabilities/shortcuts.json`.
- **App réelle** - à vérifier en priorité :
  1. les PDF et les images s'affichent toujours (portée `asset` réduite) ;
  2. la fenêtre Raccourcis, laissée ouverte, suit la langue et le thème ;
  3. l'envoi d'un signalement et la recherche de mise à jour fonctionnent ;
  4. `Cmd+M` masque la projection sans réduire la fenêtre ;
  5. la projection couvre l'écran, si possible avec deux écrans d'échelles différentes.

## À décider

1. **Modification non publiée** (hors connexion, ou app fermée dans les 3 secondes) : à la récupération suivante, le dépôt gagne toujours, même s'il n'a pas changé. Le texte est maintenant gardé en `.bak`, mais disparaît de l'app. Conseil : garder le recueil local et le publier quand le dépôt n'a pas changé ce recueil.
2. **Deux postes, deux chants du même recueil** : le dernier qui publie efface le chant de l'autre. Conseil : fusionner chant par chant.
3. **Recueils personnels d'un poste synchronisé** : ils sont publiés dans le dépôt public avec les autres. Ils étaient auparavant effacés au lancement ; ils restent désormais, et partent à la publication suivante. Faut-il limiter la synchro à HEC et REF ?
4. **Tag de version** : `release.yml` ne précise pas le commit, GitHub place donc le tag sur `master`, pas sur `release`. Sans effet si les deux sont identiques. `target_commitish` le corrigerait, à essayer car GitHub peut le refuser selon les droits du jeton.
5. **Publication sans tests** : `release.yml` n'attend pas les tests.
6. **Contenu fourni** : une nouvelle version de l'app peut réinstaller un recueil plus ancien que celui reçu en ligne, jusqu'à la vérification suivante.
7. **Fil principal** : `list_bibles`, `bible_books`, `list_content` et `update_song` s'y exécutent (proposition 2b de l'audit de performance).

## Non testé

- App réelle, deux écrans physiques, Windows et Linux : voir « À transmettre ».
- Authentification Git réelle (trousseau, Git Credential Manager).
- `online_sources_deliver_valid_files` : ignoré, car il interroge les vrais dépôts.
- Vulnérabilités des dépendances : outils absents, rien n'a été installé.
