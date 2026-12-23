# Classification par âge (questionnaire IARC) : Verso Projection

Réponses proposées pour le questionnaire IARC de Partner Center (Classifications
par âge). Les intitulés exacts peuvent varier ; chaque réponse est justifiée par
le comportement réel de l'app, vérifié dans le code. **À valider par
l'utilisateur avant envoi.**

Classification attendue avec ces réponses : la plus basse partout (PEGI 3,
ESRB Everyone, USK 0, etc.).

## Ce que fait l'app (base des réponses)

- **Fonction** : outil de projection en église. Une fenêtre opérateur sur
  l'ordinateur, une fenêtre plein écran sur un second écran ou un projecteur.
- **Contenu fourni** : deux recueils de chants chrétiens (Reflets 4, Hymnes et
  Cantiques (révisés)), trois traductions françaises de la Bible (Darby, Darby
  révisée, Louis Segond 1910) et deux images (`src-tauri/resources/images/` :
  `cene.png`, `ciel.png`). Texte uniquement, plus deux images sans violence.
- **Contenu de l'utilisateur** : chants, Bibles, PDF et images ajoutés par
  l'utilisateur, stockés et affichés **localement** sur son ordinateur. L'app ne
  les publie nulle part et ne les montre à aucun autre utilisateur de Verso.
- **Échange de fichiers** : l'export `.vsongs`, `.vbible`, OpenLyrics ou Zefania
  écrit un fichier sur le disque, via la boîte d'enregistrement du système.
  C'est à l'utilisateur de le transmettre par ses propres moyens : l'app
  n'envoie rien à personne.
- **Réseau** (build Store) :
  - Mise à jour intégrée désactivée par la feature Cargo `store`
    (`store_managed_updates()` dans `src-tauri/src/lib.rs`) : c'est le Store qui
    met à jour.
  - Corrections des recueils et Bibles fournis avec Verso (`src-tauri/src/library.rs`) :
    téléchargées au lancement depuis `api.github.com`, dans les dépôts publics
    de l'auteur. Aucune information sur l'utilisateur n'est envoyée.
  - Formulaire **Signaler un problème** / **Suggérer une idée** (fenêtre À
    propos) : envoi, à l'initiative de l'utilisateur, vers
    `https://verso.akurba.com/feedback.php` (`src/assets/js/api.js`), qui le
    transmet **à l'auteur seul** par e-mail. Contenu : message, adresse e-mail
    facultative (utilisée comme adresse de réponse), jusqu'à 5 fichiers joints,
    version de Verso et nom du système. Aucune réponse n'est affichée dans l'app ;
    ce n'est pas une messagerie entre utilisateurs.
  - Synchronisation Git des recueils (`src-tauri/src/sync.rs`) : inactive tant
    qu'aucun fichier `sync.json` n'existe dans le dossier de données. Aucun
    réglage de l'interface ne la crée : réservée aux postes de l'auteur, sans
    effet pour un utilisateur du Store.
- **Absent** : achats, publicité, compte, chat, localisation, navigateur web
  intégré, recherche sur le Web, jeu d'argent.

## Réponses proposées

### Catégorie

| Question | Réponse | Justification |
| --- | --- | --- |
| Type d'application | **Toutes les autres applications** (pas un jeu, pas un réseau social ni une messagerie, pas un navigateur) | Outil de projection ; aucune interaction entre utilisateurs. |

### Contenu

| Question | Réponse | Justification |
| --- | --- | --- |
| Violence, sang, gore | **Non** | Aucune image ni animation violente. Les textes bibliques sont des textes de référence choisis et affichés par l'opérateur, pas une représentation. |
| Peur, horreur | **Non** | Idem. |
| Contenu sexuel, nudité | **Non** | Aucun. Les deux images fournies montrent le pain et la coupe de la cène, et un sommet au-dessus des nuages. |
| Langage grossier | **Non** | Recueils de cantiques et textes bibliques. |
| Humour grossier | **Non** | |
| Drogues, alcool, tabac (référence, usage, incitation) | **Non** | Aucune mise en avant. Le vin de la cène peut apparaître dans des textes bibliques ou dans l'image `cene.png`, en contexte religieux, sans incitation. |
| Jeux d'argent (réels ou simulés) | **Non** | |
| Discrimination, propos haineux | **Non** | |
| Contenu religieux | Pas une question IARC en soi ; si un champ libre ou une question générale le permet, indiquer que l'app affiche des chants chrétiens et des textes bibliques. | |

### Fonctions interactives

| Question | Réponse | Justification |
| --- | --- | --- |
| Les utilisateurs peuvent-ils interagir ou échanger du contenu entre eux (texte, voix, images, audio) dans l'app ? | **Non** | Pas de chat, pas de partage intégré. Les exports sont des fichiers locaux transmis hors de l'app. Le formulaire de retour va à l'auteur seul, pas à d'autres utilisateurs. |
| Contenu généré par les utilisateurs visible par d'autres utilisateurs ? | **Non** | Le contenu ajouté reste sur l'ordinateur ; la projection est locale (écran ou projecteur branché sur l'ordinateur). |
| Partage de la position de l'utilisateur ? | **Non** | Aucun accès à la localisation. |
| Achats de biens numériques ? | **Non** | App gratuite, sans achat intégré. |
| Accès Internet non restreint (navigateur, moteur de recherche) ? | **Non** | Aucune navigation web dans l'app. Les seuls appels réseau sont le téléchargement des corrections des recueils et Bibles fournis avec Verso et l'envoi du formulaire de retour. |
| Partage d'informations personnelles avec des tiers ? | **Non** | Seul l'auteur reçoit les messages du formulaire, sur demande explicite de l'utilisateur ; l'adresse e-mail y est facultative. À décrire dans la politique de confidentialité. |
| Publicité ? | **Non** | |

## À décider par l'utilisateur

1. **Textes bibliques et violence** : la réponse « Non » s'appuie sur le fait
   qu'il s'agit d'un texte de référence affiché à la demande, comme pour les
   apps de lecture de la Bible. Si l'on préfère la prudence, répondre « Oui »
   à une question sur des références textuelles à la violence relèverait
   probablement la classification (PEGI 7 ou 12 selon les réponses suivantes).
2. **Formulaire de retour** : confirmer qu'il ne compte pas comme une
   « interaction entre utilisateurs » (il va uniquement à l'auteur). Si IARC
   pose une question précise sur la collecte de données personnelles, répondre
   en cohérence avec la politique de confidentialité en cours de rédaction.
