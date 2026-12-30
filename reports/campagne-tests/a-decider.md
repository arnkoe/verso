# Points à décider après la campagne de tests

30 décembre 2026. Tous les points « À décider » des six rapports de ce dossier, regroupés et classés. Aucun n'a été tranché : l'app garde le comportement décrit. La colonne « Source » renvoie au rapport et au numéro du point. Cocher ou supprimer une ligne une fois traitée.

## Avant la prochaine version

| | Point | Aujourd'hui | Avis | Source |
|---|---|---|---|---|
| ☐ | **Recueils personnels d'un poste synchronisé** | Ils ne sont plus effacés au lancement, mais partent dans le dépôt public avec la publication suivante | Limiter la synchro à HEC et REF | socle 3, app-reelle 1 |
| ☐ | **Limites PHP du serveur en ligne** | Non vérifiées : les gros envois de signalement échouent si elles sont trop basses | Contrôler dans cPanel : `upload_max_filesize` ≥ 10 Mo, `post_max_size` ≥ 21 Mo | reglages D5 |

## Risque de perdre du travail

| | Point | Aujourd'hui | Avis | Source |
|---|---|---|---|---|
| ☐ | **Correction de chant non enregistrée** | Ouvrir un autre chant perd la saisie sans prévenir | Demander confirmation, seulement si le texte a changé | operateur 1 |
| ☐ | **Deux postes, deux chants du même recueil** | Le dernier qui publie efface la correction de l'autre | Fusionner chant par chant | socle 2 |
| ☐ | **Modification non publiée** (hors connexion, app fermée trop vite) | Remplacée par la version du dépôt au lancement suivant, avec une copie `.bak` | Garder la version locale et la publier si le dépôt n'a pas changé ce recueil | socle 1 |
| ☐ | **Import OpenLyrics** | Une section absente de `verseOrder` est retirée sans avertissement | La garder à la fin du chant | formats 1 |
| ☐ | **Étiquette sans texte** dans l'éditeur | Supprimée à l'enregistrement ; `Refrain :` est pris pour une parole | Accepter les deux-points | operateur 5 |
| ☐ | **Copies `.bak`** | Jamais effacées ; seule la dernière d'un même nom est gardée | À trancher | formats 7 |
| ☐ | **Coupure de courant** juste après un enregistrement | Le fichier peut être perdu (pas de `sync_all`) | À trancher : plus sûr, mais plus lent | formats 6 |

## Erreurs que l'app ne dit pas

| | Point | Aujourd'hui | Avis | Source |
|---|---|---|---|---|
| ☐ | **Réglage non enregistré**, dossier Verso impossible à ouvrir | Rien n'est affiché | Afficher une erreur | reglages D1 |
| ☐ | **Recueil illisible** | Listé sous son nom de fichier, sans explication | Le signaler dans les Réglages | formats 3 |
| ☐ | **Fichier déposé et refusé** (GIF, HEIC, disque plein) | Rien n'est affiché | Un court message quand aucun fichier n'est ajouté | projection 3 |
| ☐ | **Recueil sans le préfixe `songbook-`** | Listé dans les Réglages, mais ses chants manquent | À trancher | formats 4 |
| ☐ | **Version Microsoft Store** | « Vérifier maintenant » répond « Verso est à jour » sans rien vérifier | Masquer le bouton | reglages D3 |
| ☐ | **Fichier vide joint** à un signalement | Refusé par le serveur, sans dire lequel | Le refuser dans l'app | reglages D6 |

## Recherche et clavier

| | Point | Aujourd'hui | Avis | Source |
|---|---|---|---|---|
| ☐ | **Recherche `HEC 12`** | Aucun résultat, alors que c'est la référence affichée | L'accepter | operateur 2 |
| ☐ | **Abréviations bibliques** (`mt`, `mc`, `lc`, `jn`, `gn`) | Aucun résultat ; `ct 2` ouvre Actes | Ajouter une petite table | operateur 3 |
| ☐ | **Échap** hors d'un recueil ou d'un livre ouvert | N'efface pas la saisie | À trancher | operateur 4 |
| ☐ | **`Cmd+W` dans la projection** | Sans effet | À trancher : pourrait la fermer, comme Échap | app-reelle 2 |
| ☐ | **Fenêtre Raccourcis** | Ne cite ni `Cmd/Ctrl ,` ni `Cmd/Ctrl Entrée`, alors que le README parle de liste complète | Les ajouter | reglages D8 |

## Affichage

| | Point | Aujourd'hui | Avis | Source |
|---|---|---|---|---|
| ☐ | **Numéro vert** de la ligne projetée, thème clair | Contraste de 2,14 | L'assombrir | operateur 6 |
| ☐ | **Tri des PDF et des images** | « 10 » avant « 2 », « É » après « Z » | Trier comme le Finder | formats 5 |
| ☐ | **Plan d'un chant de plus de 20 parties** | Sort de l'écran (maximum de HEC et REF : 10) | Réduire le plan au-delà | projection 2 |
| ☐ | **PDF à police chinoise, japonaise ou coréenne** non incluse | Texte absent | Attendre une demande (1,6 Mo à livrer) | projection 1 |
| ☐ | **PDF protégé** | Signalé, sans demander le mot de passe | Attendre une demande | projection 4 |

## Signalement

| | Point | Aujourd'hui | Avis | Source |
|---|---|---|---|---|
| ☐ | **Fermer pendant un envoi lent** | Refusé ; l'envoi est abandonné après 60 s | Laisser ainsi | reglages D2 |
| ☐ | **Origines acceptées** par `feedback.php` | Toutes, dans la limite de 5 envois par heure et par adresse | À trancher : restreindre à l'app et au site | reglages D4 |
| ☐ | **Coller depuis Word ou Excel** | Pourrait joindre une image au lieu du texte (lu, non reproduit) | Reproduire d'abord | reglages D7 |

## Technique et publication

| | Point | Aujourd'hui | Avis | Source |
|---|---|---|---|---|
| ☐ | **Publication sans tests** | `release.yml` n'attend pas les tests | Les exiger | socle 5 |
| ☐ | **Tag de version** | Posé sur `master`, pas sur `release` ; sans effet si les deux sont identiques | Essayer `target_commitish` | socle 4 |
| ☐ | **Contenu fourni** | Une nouvelle version de l'app peut réinstaller un recueil plus ancien, jusqu'à la vérification suivante | À trancher | socle 6 |
| ☐ | **Fil principal** | `list_bibles`, `bible_books`, `list_content` et `update_song` s'y exécutent | Voir l'audit de performance, 2b | socle 7 |
| ☐ | **Numéro d'un refrain** (`R1`, `R2`) | Perdu par un export OpenLyrics | Laisser ainsi | formats 2 |

## Reste à essayer

- Windows, sur un vrai poste : fenêtres, menus, `Ctrl+W`, fichiers en lecture seule ou ouverts ailleurs.
- La projection avec un second écran, dont un écran d'échelle différente, débranché puis rebranché.
- L'installation réelle d'une mise à jour et l'envoi réel d'un signalement.
- L'ouverture des fichiers exportés dans un autre logiciel, comme OpenLP.
