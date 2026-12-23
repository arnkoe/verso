/**
 * i18n.js — internationalisation des interfaces Verso (FR / EN).
 *
 * La langue est stockée dans localStorage (clé LANG_KEY) et appliquée au DOM
 * via les attributs data-i18n (texte), data-i18n-title (attribut title),
 * data-i18n-placeholder (attribut placeholder) et data-i18n-aria-label.
 * Les chaînes générées dynamiquement passent par t(key, vars).
 *
 * Chargé avant operator.js ou utility.js : t() et applyI18n() sont disponibles
 * globalement.
 */

const LANG_KEY = 'verso.lang';
const SUPPORTED_LANGS = ['fr', 'en'];
const DEFAULT_LANG = 'en';

const I18N = {
  fr: {
    // Onglets de recherche
    'tab.songs': 'Chants',
    'tab.bible': 'Bible',
    'tab.pdf': 'PDF',
    'tab.images': 'Images',
    'search.songsPlaceholder': 'Ex : 240',
    'search.biblePlaceholder': 'Ex : col3',
    'search.songsEmpty': 'Recherchez un chant',
    'search.bibleEmpty': 'Recherchez un chapitre',
    'search.pdfPlaceholder': 'Rechercher un PDF',
    'search.imagePlaceholder': 'Rechercher une image',
    'pdf.empty': 'Aucun PDF dans le dossier',
    'images.empty': 'Aucune image dans le dossier',
    'media.addPdf': 'Ajouter un PDF',
    'media.addImage': 'Ajouter une image',
    // Retour projection + contrôles
    'monitor.controls': 'Contrôles de projection',
    'monitor.screen': 'Écran',
    'monitor.screenTitle': "Choisir l'écran de projection",
    'monitor.project': 'Projeter',
    'monitor.projectTitle': "Ouvrir la projection sur l'écran sélectionné",
    'monitor.hide': 'Masquer',
    'monitor.hideTitle': 'Vider la projection et afficher un écran blanc',
    // État vide / panneaux
    'empty.title': 'Aucun contenu sélectionné',
    'empty.text': 'Faites une recherche dans la barre latérale',
    'song.edit': 'Modifier',
    'song.report': 'Signaler une erreur',
    'song.cancel': 'Annuler',
    'song.save': 'Sauvegarder',
    // Aide (raccourcis)
    'help.title': 'Raccourcis clavier',
    'help.or': 'ou',
    // Libellés de touches (utilisés hors macOS ; sur macOS on affiche les glyphes natifs).
    'key.shift': 'Maj',
    'key.enter': 'Entrée',
    'key.esc': 'Échap',
    'key.tab': 'Tab',
    'key.ctrl': 'Ctrl',
    'help.tabs': "Changer d'onglet",
    'help.tabNext': 'Onglet suivant',
    'help.tabPrev': 'Onglet précédent',
    'help.search': 'Rechercher',
    'help.goToSearch': 'Aller au champ de recherche',
    'help.nextResult': 'Résultat suivant',
    'help.prevResult': 'Résultat précédent',
    'help.validate': 'Valider la sélection',
    'help.project': 'Projeter',
    'help.itemNext': "Projeter l'élément suivant",
    'help.itemPrev': "Projeter l'élément précédent",
    'help.openProjection': 'Ouvrir la projection ou réafficher le dernier contenu',
    'help.clear': 'Vider la projection',
    'help.closeProjection': 'Fermer la fenêtre de projection (depuis cette fenêtre)',
    // À propos
    'about.desc': 'Projection de contenus pour les églises',
    'about.version': 'Version',
    'about.author': 'Auteur : AKurba',
    'about.contact': 'Contact :',
    'about.reportBug': 'Signaler un problème',
    'about.suggest': 'Suggérer une idée',
    'feedback.titleBug': 'Signaler un problème',
    'feedback.titleIdea': 'Suggérer une idée',
    'feedback.placeholderBug': "Décrivez ce que vous faisiez, ce qui s'est passé et ce que vous attendiez.",
    'feedback.placeholderIdea': "Décrivez votre idée et ce qu'elle vous permettrait de faire.",
    'feedback.email': 'Votre e-mail (facultatif, pour recevoir une réponse)',
    'feedback.attach': 'Joindre des fichiers…',
    'feedback.attachTitle': "Captures d'écran, PDF, texte, XML, JSON, fichiers Verso ou ZIP : 5 fichiers de 10 Mo au maximum",
    'feedback.dropHint': 'ou déposez-les ici',
    'feedback.addMore': 'Ajouter un fichier',
    'feedback.remove': 'Retirer {name}',
    'feedback.send': 'Envoyer',
    'feedback.sending': 'Envoi…',
    'feedback.sent': 'Merci, votre message a bien été envoyé.',
    'feedback.errorNetwork': 'Envoi impossible. Vérifiez la connexion Internet puis réessayez.',
    'feedback.errorRate': "Trop d'envois en peu de temps. Réessayez dans une heure.",
    'feedback.errorEmail': "Cette adresse e-mail n'est pas valide.",
    'feedback.errorType': '« {name} » : ce type de fichier ne peut pas être joint.',
    'feedback.errorSize': '« {name} » dépasse 10 Mo.',
    'feedback.errorTotal': 'Les pièces jointes dépassent 20 Mo au total.',
    'feedback.errorCount': '{max} fichiers au maximum.',
    'feedback.errorAttach': 'Une pièce jointe a été refusée. Retirez-la puis réessayez.',
    'feedback.errorServer': "Le message n'a pas pu être envoyé. Réessayez plus tard.",
    // Modale Paramètres
    'settings.title': 'Réglages',
    'settings.sections': 'Rubriques',
    'settings.close': 'Fermer',
    'settings.navContent': 'Contenus',
    'settings.navLang': 'Langue',
    'settings.navUpdates': 'Mises à jour',
    'settings.projectionTitle': 'Projection',
    'settings.projectionScreen': 'Écran de projection',
    'settings.projectionScreenDesc': "Choisissez l'écran utilisé pour la projection.",
    'settings.contentTitle': 'Contenus',
    'settings.versoFolder': 'Dossier Verso',
    'settings.versoFolderDesc': 'Recueils, Bibles et médias.',
    'settings.open': 'Ouvrir',
    'settings.openInFinder': 'Ouvrir dans le Finder',
    'settings.openInExplorer': "Ouvrir dans l'explorateur",
    'settings.openVersoTitle': 'Ouvrir le dossier Verso',
    'settings.openVersoFinderTitle': 'Ouvrir le dossier Verso dans le Finder',
    'settings.openVersoExplorerTitle': "Ouvrir le dossier Verso dans l'explorateur",
    'settings.langTitle': 'Langue',
    'settings.langLabel': "Langue de l'interface",
    'settings.langDesc': "Choisissez la langue d'affichage de Verso.",
    'settings.updatesTitle': 'Mises à jour',
    'settings.checkUpdates': 'Vérifier les mises à jour',
    'settings.checkUpdatesDesc': 'Recherche une nouvelle version de Verso.',
    'settings.checkNow': 'Vérifier maintenant',
    'settings.installRestart': 'Installer et redémarrer',
    // Gestion des contenus
    'settings.songbooks': 'Recueils',
    'settings.bibles': 'Bibles',
    'settings.pdfs': 'PDF',
    'settings.images': 'Images',
    'settings.songbooksDesc': 'Recueils de chants (format Verso ou OpenLyrics).',
    'settings.biblesDesc': 'Traductions de la Bible (format Verso ou Zefania XML).',
    'settings.pdfsDesc': 'Documents PDF à projeter.',
    'settings.imagesDesc': 'Images à projeter.',
    'settings.manage': 'Gérer',
    'settings.add': 'Ajouter',
    'settings.delete': 'Supprimer',
    'settings.contentEmpty': 'Aucun élément.',
    'settings.contentError': 'Erreur de chargement.',
    'settings.imported': '{count} fichier(s) ajouté(s).',
    'settings.importedBiblesOne': '1 Bible ajoutée.',
    'settings.importError': "Échec de l'ajout : {err}",
    'settings.deleteError': 'Échec de la suppression : {err}',
    'settings.deleteConfirmWord': 'SUPPRIMER',
    'settings.deleteConfirmPrompt': 'Tapez {word} pour confirmer',
    'settings.addedOn': 'Ajouté le {date}',
    'settings.library': 'Bibliothèque Verso',
    'settings.show': 'Afficher',
    'settings.export': 'Exporter',
    'settings.exportVersoSongs': 'Verso (.vsongs)',
    'settings.exportVersoBible': 'Verso (.vbible)',
    'settings.exportOpenLyrics': 'OpenLyrics (.zip)',
    'settings.exportZefania': 'Zefania XML (.xml)',
    'settings.exportForVerso': 'Pour Verso',
    'settings.exportForOther': 'Pour un autre logiciel',
    'settings.exportedVerso': 'Fichier exporté au format Verso.',
    'settings.exportedZefania': 'Fichier exporté au format Zefania XML.',
    'settings.exporting': 'Export en cours…',
    'settings.exported': '{count} chants exportés.',
    'settings.exportedOne': '1 chant exporté.',
    'settings.exportError': "Échec de l'export : {err}",
    'openlyrics.formats': 'Formats acceptés : Verso (.vsongs), OpenLyrics (.xml, ou .zip)',
    'openlyrics.fromFile': 'Le nom et le code du recueil viennent du fichier.',
    'openlyrics.mixed': 'Choisissez un seul fichier Verso, ou des fichiers OpenLyrics.',
    'openlyrics.addedOne': '1 recueil ajouté.',
    'openlyrics.title': 'Importer un recueil',
    'openlyrics.pick': 'Choisir les fichiers…',
    'openlyrics.nothingPicked': 'Aucun fichier choisi',
    'openlyrics.pickedMany': '{count} fichiers choisis',
    'openlyrics.name': 'Nom',
    'openlyrics.code': 'Code',
    'openlyrics.import': 'Importer',
    'openlyrics.importing': 'Import en cours…',
    'openlyrics.nameTaken': 'Un recueil porte déjà le nom « {name} ».',
    'openlyrics.codeTaken': 'Un recueil porte déjà le code {code}.',
    'openlyrics.bothTaken': 'Un recueil porte déjà ce nom et ce code.',
    'openlyrics.imported': '{count} chants importés.',
    'openlyrics.importedOne': '1 chant importé.',
    'openlyrics.ignored': '{count} fichiers ignorés.',
    'openlyrics.ignoredOne': '1 fichier ignoré.',
    'openlyrics.noSongs': 'Aucun chant OpenLyrics dans les fichiers choisis.',
    'openlyrics.importError': "Échec de l'import : {err}",
    'zefania.title': 'Importer une Bible',
    'zefania.pick': 'Choisir un fichier…',
    'zefania.formats': 'Formats acceptés : Verso (.vbible), Zefania XML (.xml)',
    'zefania.fromFile': 'Le nom et le code de la Bible viennent du fichier.',
    'zefania.nameTaken': 'Une Bible porte déjà le nom « {name} ».',
    'zefania.codeTaken': 'Une Bible porte déjà le code {code}.',
    'zefania.bothTaken': 'Une Bible porte déjà ce nom et ce code.',
    'zefania.codeInvalid': 'Le code doit contenir au moins une lettre ou un chiffre sans accent.',
    'zefania.readError': 'Lecture impossible : {err}',
    // Statuts de mise à jour
    'update.check': 'Vérifier les mises à jour',
    'update.checking': 'Recherche…',
    'update.upToDate': 'Verso est à jour',
    'update.available': 'Mise à jour disponible',
    'update.checkFailed': 'Échec de la vérification',
    'update.installing': 'Installation…',
    'update.installFailed': "Échec de l'installation",
    'update.installRetry': "Réessayer l'installation",
    'update.updateTo': 'Mettre à jour vers la version {version}',
    'update.update': 'Mettre à jour Verso',
    // Synchronisation des recueils (superutilisateurs) : indicateur discret.
    'sync.ok': 'Recueils synchronisés',
    'sync.error': 'Échec de la synchronisation des recueils',
    // Libellés divers
    'verse.verse': 'Strophe',
    'verse.chorus': 'Refrain',
    'verse.bridge': 'Pont',
    'verse.intro': 'Introduction',
    'verse.outro': 'Final',
    'verse.prechorus': 'Pré-refrain',
    'verse.short.verse': 'S',
    'verse.short.chorus': 'R',
    'verse.short.bridge': 'Pont',
    'verse.short.intro': 'Intro',
    'verse.short.outro': 'Final',
    'verse.short.prechorus': 'Pré-R',
    'verse.middle': 'Transition',
    'verse.solo': 'Solo',
    'verse.other': 'Autre',
    'verse.short.middle': 'Transition',
    'verse.short.solo': 'Solo',
    'verse.short.other': 'Autre',
    'list.live': 'En projection',
    'list.loading': 'Chargement…',
    'list.songsError': 'Erreur de chargement des chants : {err}',
    'list.noResult': 'Aucun résultat',
    'list.noBible': 'Aucune Bible. Ajoutez-en une dans Réglages → Contenus.',
    'list.noBibleAvailable': 'Aucune Bible disponible.',
    'list.noBook': 'Aucun livre trouvé',
    'song.minOneVerse': 'Le chant doit avoir au moins une strophe.',
    'common.error': 'Erreur : {err}',
    'screen.main': 'Écran principal',
    'screen.numbered': 'Écran {n}',
    'screen.builtin': 'Écran intégré',
    'screen.none': 'Aucun écran choisi',
    'screen.listFailed': 'Impossible de lister les écrans : {err}',
    'screen.noneDetected': 'Aucun écran détecté.',
    'screen.pickTitle': "Choisir l'écran de projection",
    'screen.primary': ' (principal)',
    'screen.position': 'position',
    'common.cancel': 'Annuler',
    'book.other': 'Autre',
  },
  en: {
    'tab.songs': 'Songs',
    'tab.bible': 'Bible',
    'tab.pdf': 'PDF',
    'tab.images': 'Images',
    'search.songsPlaceholder': 'e.g. 240',
    'search.biblePlaceholder': 'e.g. col3',
    'search.songsEmpty': 'Search for a song',
    'search.bibleEmpty': 'Search for a chapter',
    'search.pdfPlaceholder': 'Search a PDF',
    'search.imagePlaceholder': 'Search an image',
    'pdf.empty': 'No PDF in the folder',
    'images.empty': 'No image in the folder',
    'media.addPdf': 'Add a PDF',
    'media.addImage': 'Add an image',
    'monitor.controls': 'Projection controls',
    'monitor.screen': 'Screen',
    'monitor.screenTitle': 'Choose the projection screen',
    'monitor.project': 'Project',
    'monitor.projectTitle': 'Open projection on the selected screen',
    'monitor.hide': 'Hide',
    'monitor.hideTitle': 'Clear the projection and display a white screen',
    'empty.title': 'No content selected',
    'empty.text': 'Search in the sidebar',
    'song.edit': 'Edit',
    'song.report': 'Report an error',
    'song.cancel': 'Cancel',
    'song.save': 'Save',
    'help.title': 'Keyboard shortcuts',
    'help.or': 'or',
    // Key labels (used outside macOS; on macOS the native glyphs are shown).
    'key.shift': 'Shift',
    'key.enter': 'Enter',
    'key.esc': 'Esc',
    'key.tab': 'Tab',
    'key.ctrl': 'Ctrl',
    'help.tabs': 'Switch tab',
    'help.tabNext': 'Next tab',
    'help.tabPrev': 'Previous tab',
    'help.search': 'Search',
    'help.goToSearch': 'Go to the search field',
    'help.nextResult': 'Next result',
    'help.prevResult': 'Previous result',
    'help.validate': 'Confirm selection',
    'help.project': 'Project',
    'help.itemNext': 'Project the next item',
    'help.itemPrev': 'Project the previous item',
    'help.openProjection': 'Open projection or restore the last content',
    'help.clear': 'Clear projection',
    'help.closeProjection': 'Close the projection window (from this window)',
    'about.desc': 'Content projection for churches',
    'about.version': 'Version',
    'about.author': 'Author: AKurba',
    'about.contact': 'Contact:',
    'about.reportBug': 'Report a problem',
    'about.suggest': 'Suggest an idea',
    'feedback.titleBug': 'Report a problem',
    'feedback.titleIdea': 'Suggest an idea',
    'feedback.placeholderBug': 'Describe what you were doing, what happened and what you expected.',
    'feedback.placeholderIdea': 'Describe your idea and what it would let you do.',
    'feedback.email': 'Your e-mail (optional, to get a reply)',
    'feedback.attach': 'Attach files…',
    'feedback.attachTitle': 'Screenshots, PDF, text, XML, JSON, Verso files or ZIP: up to 5 files of 10 MB',
    'feedback.dropHint': 'or drop them here',
    'feedback.addMore': 'Add a file',
    'feedback.remove': 'Remove {name}',
    'feedback.send': 'Send',
    'feedback.sending': 'Sending…',
    'feedback.sent': 'Thank you, your message has been sent.',
    'feedback.errorNetwork': 'Could not send. Check the Internet connection and try again.',
    'feedback.errorRate': 'Too many messages in a short time. Try again in an hour.',
    'feedback.errorEmail': 'This e-mail address is not valid.',
    'feedback.errorType': '"{name}": this type of file cannot be attached.',
    'feedback.errorSize': '"{name}" is larger than 10 MB.',
    'feedback.errorTotal': 'The attachments exceed 20 MB in total.',
    'feedback.errorCount': '{max} files at most.',
    'feedback.errorAttach': 'An attachment was refused. Remove it and try again.',
    'feedback.errorServer': 'The message could not be sent. Try again later.',
    'settings.title': 'Settings',
    'settings.sections': 'Sections',
    'settings.close': 'Close',
    'settings.navContent': 'Content',
    'settings.navLang': 'Language',
    'settings.navUpdates': 'Updates',
    'settings.projectionTitle': 'Projection',
    'settings.projectionScreen': 'Projection screen',
    'settings.projectionScreenDesc': 'Choose the screen used for projection.',
    'settings.contentTitle': 'Content',
    'settings.versoFolder': 'Verso folder',
    'settings.versoFolderDesc': 'Songbooks, Bibles and media.',
    'settings.open': 'Open',
    'settings.openInFinder': 'Open in Finder',
    'settings.openInExplorer': 'Open in Explorer',
    'settings.openVersoTitle': 'Open the Verso folder',
    'settings.openVersoFinderTitle': 'Open the Verso folder in Finder',
    'settings.openVersoExplorerTitle': 'Open the Verso folder in Explorer',
    'settings.langTitle': 'Language',
    'settings.langLabel': 'Interface language',
    'settings.langDesc': "Choose Verso's display language.",
    'settings.updatesTitle': 'Updates',
    'settings.checkUpdates': 'Check for updates',
    'settings.checkUpdatesDesc': 'Look for a new version of Verso.',
    'settings.checkNow': 'Check now',
    'settings.installRestart': 'Install and restart',
    // Content management
    'settings.songbooks': 'Songbooks',
    'settings.bibles': 'Bibles',
    'settings.pdfs': 'PDF',
    'settings.images': 'Images',
    'settings.songbooksDesc': 'Song collections (Verso or OpenLyrics format).',
    'settings.biblesDesc': 'Bible translations (Verso or Zefania XML format).',
    'settings.pdfsDesc': 'PDF documents to project.',
    'settings.imagesDesc': 'Images to project.',
    'settings.manage': 'Manage',
    'settings.add': 'Add',
    'settings.delete': 'Delete',
    'settings.contentEmpty': 'No items.',
    'settings.contentError': 'Failed to load.',
    'settings.imported': '{count} file(s) added.',
    'settings.importedBiblesOne': '1 Bible added.',
    'settings.importError': 'Add failed: {err}',
    'settings.deleteError': 'Delete failed: {err}',
    'settings.deleteConfirmWord': 'DELETE',
    'settings.deleteConfirmPrompt': 'Type {word} to confirm',
    'settings.addedOn': 'Added {date}',
    'settings.library': 'Verso library',
    'settings.show': 'Show',
    'settings.export': 'Export',
    'settings.exportVersoSongs': 'Verso (.vsongs)',
    'settings.exportVersoBible': 'Verso (.vbible)',
    'settings.exportOpenLyrics': 'OpenLyrics (.zip)',
    'settings.exportZefania': 'Zefania XML (.xml)',
    'settings.exportForVerso': 'For Verso',
    'settings.exportForOther': 'For other software',
    'settings.exportedVerso': 'File exported in Verso format.',
    'settings.exportedZefania': 'File exported in Zefania XML format.',
    'settings.exporting': 'Exporting…',
    'settings.exported': '{count} songs exported.',
    'settings.exportedOne': '1 song exported.',
    'settings.exportError': 'Export failed: {err}',
    'openlyrics.formats': 'Accepted formats: Verso (.vsongs), OpenLyrics (.xml, or .zip)',
    'openlyrics.fromFile': 'The songbook keeps the name and code from its file.',
    'openlyrics.mixed': 'Choose a single Verso file, or OpenLyrics files.',
    'openlyrics.addedOne': '1 songbook added.',
    'openlyrics.title': 'Import a songbook',
    'openlyrics.pick': 'Choose files…',
    'openlyrics.nothingPicked': 'No file chosen',
    'openlyrics.pickedMany': '{count} files chosen',
    'openlyrics.name': 'Name',
    'openlyrics.code': 'Code',
    'openlyrics.import': 'Import',
    'openlyrics.importing': 'Importing…',
    'openlyrics.nameTaken': 'A songbook is already named “{name}”.',
    'openlyrics.codeTaken': 'A songbook already uses the code {code}.',
    'openlyrics.bothTaken': 'A songbook already uses this name and this code.',
    'openlyrics.imported': '{count} songs imported.',
    'openlyrics.importedOne': '1 song imported.',
    'openlyrics.ignored': '{count} files ignored.',
    'openlyrics.ignoredOne': '1 file ignored.',
    'openlyrics.noSongs': 'No OpenLyrics song in the chosen files.',
    'openlyrics.importError': 'Import failed: {err}',
    'zefania.title': 'Import a Bible',
    'zefania.pick': 'Choose a file…',
    'zefania.formats': 'Accepted formats: Verso (.vbible), Zefania XML (.xml)',
    'zefania.fromFile': 'The Bible keeps the name and code from its file.',
    'zefania.nameTaken': 'A Bible is already named “{name}”.',
    'zefania.codeTaken': 'A Bible already uses the code {code}.',
    'zefania.bothTaken': 'A Bible already uses this name and this code.',
    'zefania.codeInvalid': 'The code must contain at least one unaccented letter or digit.',
    'zefania.readError': 'Could not read the file: {err}',
    'update.check': 'Check for updates',
    'update.checking': 'Checking…',
    'update.upToDate': 'Verso is up to date',
    'update.available': 'Update available',
    'update.checkFailed': 'Check failed',
    'update.installing': 'Installing…',
    'update.installFailed': 'Installation failed',
    'update.installRetry': 'Retry installation',
    'update.updateTo': 'Update to version {version}',
    'update.update': 'Update Verso',
    // Songbook synchronization (super users): discreet status indicator.
    'sync.ok': 'Songbooks synchronized',
    'sync.error': 'Songbook synchronization failed',
    'verse.verse': 'Verse',
    'verse.chorus': 'Chorus',
    'verse.bridge': 'Bridge',
    'verse.intro': 'Intro',
    'verse.outro': 'Outro',
    'verse.prechorus': 'Pre-chorus',
    'verse.short.verse': 'V',
    'verse.short.chorus': 'C',
    'verse.short.bridge': 'B',
    'verse.short.intro': 'Intro',
    'verse.short.outro': 'Outro',
    'verse.short.prechorus': 'PC',
    'verse.middle': 'Middle',
    'verse.solo': 'Solo',
    'verse.other': 'Other',
    'verse.short.middle': 'Middle',
    'verse.short.solo': 'Solo',
    'verse.short.other': 'Other',
    'list.live': 'On screen',
    'list.loading': 'Loading…',
    'list.songsError': 'Failed to load songs: {err}',
    'list.noResult': 'No result',
    'list.noBible': 'No Bible. Add one in Settings → Content.',
    'list.noBibleAvailable': 'No Bible available.',
    'list.noBook': 'No book found',
    'song.minOneVerse': 'The song must have at least one verse.',
    'common.error': 'Error: {err}',
    'screen.main': 'Main screen',
    'screen.numbered': 'Screen {n}',
    'screen.builtin': 'Built-in display',
    'screen.none': 'No screen chosen',
    'screen.listFailed': 'Cannot list screens: {err}',
    'screen.noneDetected': 'No screen detected.',
    'screen.pickTitle': 'Choose the projection screen',
    'screen.primary': ' (primary)',
    'screen.position': 'position',
    'common.cancel': 'Cancel',
    'book.other': 'Other',
  },
};

let _lang = (function () {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored && SUPPORTED_LANGS.includes(stored)) return stored;
  } catch (_) {}
  return DEFAULT_LANG;
})();

/** Langue active ('fr' | 'en'). */
function currentLang() {
  return _lang;
}

/** Traduit une clé, avec interpolation de {vars}. Repli sur FR puis la clé. */
function t(key, vars) {
  const table = I18N[_lang] || I18N[DEFAULT_LANG];
  let s = table[key];
  if (s === undefined) s = I18N[DEFAULT_LANG][key];
  if (s === undefined) return key;
  if (vars) {
    s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  }
  return s;
}

/** Applique les traductions à tout le DOM marqué (texte, title, placeholder, aria-label). */
// Détection plateforme pour les libellés de touches.
const _isMac = /Mac/i.test(navigator.platform || navigator.userAgent || '');

// Glyphes natifs macOS des touches modificatrices/spéciales.
const _MAC_KEY_GLYPHS = {
  shift: '⇧',
  enter: '⏎',
  esc:   'esc', // la touche Mac porte le texte « esc », pas le glyphe ⎋
  tab:   '⇥',
  mod:   '⌘',
};

// Libellé d'une touche selon la plateforme et la langue.
// macOS : glyphe natif. Ailleurs : texte traduit ('mod' devient Ctrl).
function _keyLabel(key) {
  if (_isMac && _MAC_KEY_GLYPHS[key]) return _MAC_KEY_GLYPHS[key];
  return t('key.' + (key === 'mod' ? 'ctrl' : key));
}

function applyI18n(root) {
  const scope = root || document;
  scope.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  scope.querySelectorAll('[data-key]').forEach(el => {
    el.textContent = _keyLabel(el.dataset.key);
  });
  scope.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.setAttribute('title', t(el.dataset.i18nTitle));
  });
  scope.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
  });
  scope.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
    el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  });
  // Forme courte responsive (CSS lit data-short via ::after).
  scope.querySelectorAll('[data-i18n-short]').forEach(el => {
    el.setAttribute('data-short', t(el.dataset.i18nShort));
  });
  document.documentElement.lang = _lang;
}

/**
 * Change la langue, persiste le choix et réapplique le DOM. Les listes
 * dynamiques (onglet courant) sont reconstruites par le callback onChange.
 */
function setLang(lang, onChange) {
  if (!SUPPORTED_LANGS.includes(lang) || lang === _lang) return;
  _lang = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
  applyI18n();
  if (typeof onChange === 'function') onChange(lang);
}
