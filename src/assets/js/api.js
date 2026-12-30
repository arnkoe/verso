/**
 * api.js - couche d'accès aux données.
 *
 * Une fonction par commande Tauri (`invoke`), pour toutes les fenêtres.
 *
 * Chargé avant utils.js / operator.js / projection-render.js.
 * `withGlobalTauri: true` expose l'API sur `window.__TAURI__`.
 */

const { invoke, convertFileSrc } = window.__TAURI__.core;
const tauriEvent = window.__TAURI__.event;

// ─── CHANTS ──────────────────────────────────────────────────────────────────

async function apiListSongs() {
  // Retourne [{id,title,songbook_code,source_number,incipits}]
  return await invoke('list_songs');
}

async function apiGetSong(id) {
  return await invoke('get_song', { id });
}

async function apiUpdateSong(id, verses) {
  return await invoke('update_song', { id, verses });
}

async function apiListSongbooks() {
  // Recueils présents : [{code, name}] (name = nom lisible, sinon code).
  return await invoke('list_songbooks');
}

// ─── BIBLE ───────────────────────────────────────────────────────────────────

async function apiListBibles() {
  // Traductions présentes : [{code, name}] (name = nom lisible, sinon code).
  return await invoke('list_bibles');
}

async function apiBibleBooks(bibleCode) {
  // Retourne {bible_code, books: [nom], chapter_counts: [nombre]}, dans l'ordre des données.
  return await invoke('bible_books', { bibleCode });
}

async function apiBibleChapter(bibleCode, book, chapter) {
  // `book` : nom exact du livre dans cette Bible. Retourne {verses: [texte], copyright}.
  return await invoke('bible_chapter', { bibleCode, book, chapter });
}

// ─── GESTION DES CONTENUS (Réglages) ─────────────────────────────────────────

/** Liste les contenus d'un type : [{filename, label}]. */
async function apiListContent(kind) {
  return await invoke('list_content', { kind });
}

/** Affiche ou masque un contenu fourni avec Verso (jamais supprimé). */
async function apiSetContentVisible(filename, visible) {
  return await invoke('set_content_visible', { filename, visible });
}

/** Télécharge les corrections des contenus fournis avec Verso.
 *  Renvoie les types de contenu modifiés, ex. ['songbooks']. */
async function apiUpdateLibrary() {
  return await invoke('update_library');
}

/** Importe un fichier dans le dossier du type. Si un recueil ou une Bible de
 *  même code existe, renvoie { code, name } de l'existant sans rien écrire, sauf
 *  avec `replace`. */
async function apiImportContent(kind, source, replace = false) {
  return await invoke('import_content', { kind, source, replace });
}

/** Supprime un contenu (par nom de fichier) du dossier du type. */
async function apiDeleteContent(kind, filename) {
  return await invoke('delete_content', { kind, filename });
}

/** Change le nom et le code d'un recueil ou d'une Bible de l'utilisateur.
 *  Renvoie le nom du fichier, qui suit le code. */
async function apiRenameContent(kind, filename, name, code) {
  return await invoke('rename_content', { kind, filename, name, code });
}

/**
 * Importe des fichiers OpenLyrics (.xml, ou .zip qui les réunit) dans un
 * nouveau recueil : { imported, ignored }. Rien n'est écrit si imported = 0.
 */
async function apiImportOpenLyrics(sources, name, code) {
  return await invoke('import_openlyrics', { sources, name, code });
}

/**
 * Bible Zefania d'un fichier `.xml` :
 * { name, code } (nom et code proposés, vides à défaut).
 */
async function apiZefaniaCandidate(source) {
  return await invoke('zefania_candidate', { source });
}

/** Importe la Bible Zefania de `source` sous le nom et le code choisis. */
async function apiImportZefania(source, name, code) {
  return await invoke('import_zefania', { source, name, code });
}

/** Exporte un recueil ou une Bible (nom de fichier) au format Verso. */
async function apiExportContent(kind, filename, dest) {
  return await invoke('export_content', { kind, filename, dest });
}

/** Exporte un recueil (nom de fichier) en .zip OpenLyrics : nombre de chants. */
async function apiExportOpenLyrics(filename, dest) {
  return await invoke('export_openlyrics', { filename, dest });
}

/** Exporte une Bible (nom de fichier) en un fichier Zefania XML. */
async function apiExportZefania(filename, dest) {
  return await invoke('export_zefania', { filename, dest });
}


/**
 * URL `asset://` utilisable dans <img src> ou pdf.js, pour un média stocké.
 * Met en cache pour éviter un aller-retour IPC à chaque rendu.
 */
const _mediaUrlCache = new Map();
async function mediaUrl(kind, filename) {
  const key = kind + '/' + filename;
  if (_mediaUrlCache.has(key)) return _mediaUrlCache.get(key);
  const path = await invoke('media_path', { kind, filename });
  const url = convertFileSrc(path);
  _mediaUrlCache.set(key, url);
  return url;
}

// ─── RÉGLAGES ────────────────────────────────────────────────────────────────
// `settings.json` fait foi. localStorage n'en garde qu'une copie, lisible
// immédiatement au chargement des fenêtres et remise en état au lancement par
// _restoreSettings() (operator.js).

async function apiGetSettings() {
  return await invoke('get_settings');
}

/** Enregistre un ou plusieurs réglages : projection_screen, default_bible, language,
 *  projection_align, projection_valign, projection_font, operator_theme, projection_theme. */
async function apiSaveSettings(changes) {
  try { await invoke('save_settings', { changes }); }
  catch (e) { console.error('settings.json:', e); }
}

// ─── PROJECTION ──────────────────────────────────────────────────────────────

async function apiGetProjectionState() {
  return await invoke('get_projection_state');
}

async function apiSetProjectionState(payload) {
  return await invoke('set_projection_state', { payload });
}

async function apiListMonitors() {
  return await invoke('list_monitors');
}

async function apiOpenProjection(x, y, width, height) {
  return await invoke('open_projection', { x, y, width, height });
}

/** Vrai si la fenêtre de projection est ouverte. L'événement
 *  `projection-window` (true | false) signale ensuite chaque changement. */
async function apiIsProjectionOpen() {
  return await invoke('is_projection_open');
}

async function apiCloseProjection() {
  return await invoke('close_projection');
}

// ─── VERSION & MISE À JOUR ────────────────────────────────────────────────────
// Plugins exposés sur window.__TAURI__ grâce à `withGlobalTauri: true`.

/** Retourne la version de l'application compilée. */
async function apiAppVersion() {
  return await invoke('app_version');
}

// ─── SIGNALEMENTS ET SUGGESTIONS ──────────────────────────────────────────────
// Script du site (website/feedback.php) qui relaie le message par e-mail.
const FEEDBACK_URL = 'https://verso.akurba.com/feedback.php';
// Attente maximale : une minute, plus dix secondes par Mo joint (connexion lente).
const FEEDBACK_TIMEOUT_MS = 60000;
const FEEDBACK_TIMEOUT_MS_PER_MB = 10000;

/** Envoie un signalement. `form` est un FormData (kind, message, email,
 *  version, platform, lang, attachments[], website). Renvoie null si l'envoi
 *  a réussi, sinon un code d'erreur : 'network' (aussi quand le serveur ne répond
 *  pas à temps), 'rate', 'email', 'attach' ou 'server'. */
async function apiSendFeedback(form) {
  const bytes = [...form.values()].reduce((sum, value) => sum + (value.size || 0), 0);
  // AbortSignal.timeout() manque aux WebView des anciens macOS.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), FEEDBACK_TIMEOUT_MS + bytes / 1048576 * FEEDBACK_TIMEOUT_MS_PER_MB);
  let res, data = null;
  try {
    res = await fetch(FEEDBACK_URL, { method: 'POST', body: form, signal: abort.signal });
    try { data = await res.json(); } catch (_) {}
  } catch (_) {
    return 'network';
  } finally {
    clearTimeout(timer);
  }
  if (abort.signal.aborted) return 'network';
  if (res.ok && data?.ok) return null;
  const code = data?.error;
  if (code === 'rate') return 'rate';
  if (code === 'email') return 'email';
  if (['too_large', 'type', 'upload', 'count'].includes(code)) return 'attach';
  return 'server';
}

/** Traduit les commandes ajoutées au menu natif et les titres secondaires. */
async function apiSetMenuLanguage(lang) {
  return await invoke('set_menu_language', { lang });
}

/** Prépare la fenêtre Raccourcis, masquée, sans charger l'interface opérateur. */
async function apiWarmShortcutsWindow() {
  return await invoke('warm_shortcuts_window');
}

/** Contenu (ArrayBuffer) d'un fichier déposé sur le formulaire de signalement.
 *  Rejette 'too_large' ou 'unreadable'. */
async function apiReadDroppedFile(path) {
  return await invoke('read_dropped_file', { path });
}

/** Ouvre le dossier Verso (racine des données) dans le gestionnaire de fichiers. */
async function apiRevealVersoDir() {
  return await invoke('reveal_verso_dir');
}

/** Vrai si ce poste est configuré pour la synchronisation des recueils (sync.json présent). */
async function apiSyncStatus() {
  return await invoke('sync_status');
}

/** Récupère la dernière version distante des recueils.
 *  Renvoie `{ changed }` : `changed` est faux quand le distant n'apporte
 *  rien (cas courant), ce qui dispense l'interface de recharger ses listes. */
async function apiSyncPull() {
  return await invoke('sync_pull');
}

/** Publie l'état local des recueils vers le dépôt de données.
 *  Renvoie `{ changed }` : `changed` est faux quand il n'y avait rien
 *  à publier. */
async function apiSyncPush() {
  return await invoke('sync_push');
}

/**
 * Vérifie en silence si une mise à jour est disponible.
 * Renvoie l'objet `update` (avec .version) si oui, sinon null. Les erreurs sont
 * propagées afin que l'interface ne les confonde pas avec une version à jour.
 */
async function apiCheckUpdate() {
  // Version Microsoft Store : le Store gère les mises à jour.
  if (await invoke('store_managed_updates')) return null;

  const simulatedVersion = await invoke('simulated_update_version');
  if (simulatedVersion) {
    return {
      available: true,
      version: simulatedVersion,
      simulated: true,
      async downloadAndInstall() {
        throw new Error('A simulated update cannot be installed');
      },
    };
  }

  const update = await window.__TAURI__.updater.check();
  return update && update.available ? update : null;
}

/** Télécharge, installe la mise à jour fournie, puis relance l'application. */
async function apiInstallUpdate(update) {
  await update.downloadAndInstall();
  await window.__TAURI__.process.relaunch();
}
