/**
 * operator.js - assemblage de la fenêtre opérateur : réglages enregistrés, contenus
 * modifiés dans les Réglages, changement de langue, clics et lancement.
 *
 * Chargé en dernier : c'est ici que démarre tout ce qui lit des données.
 */

// Aligne la copie locale (localStorage) sur settings.json, qui fait foi. Un
// réglage absent du fichier (première version à l'utiliser, fichier effacé ou
// abîmé) y est recopié depuis la copie locale.
async function _restoreSettings() {
  let stored;
  try { stored = await apiGetSettings() || {}; }
  catch (e) { console.error('settings.json:', e); return; }

  const missing = {};
  const sync = (name, key, encode, decode) => {
    try {
      if (stored[name] != null) localStorage.setItem(key, encode(stored[name]));
      else {
        const local = localStorage.getItem(key);
        if (local) missing[name] = decode(local);
      }
    } catch (_) { /* copie locale indisponible ou illisible */ }
  };
  const same = v => v;
  sync('projection_screen', PROJ_SCREEN_KEY, JSON.stringify, JSON.parse);
  sync('default_bible', DEFAULT_BIBLE_KEY, same, same);
  for (const [name, { key }] of Object.entries(PROJECTION_LAYOUT)) sync(name, key, same, same);
  applyProjectionLayout();
  for (const [name, { key }] of Object.entries(THEME_SETTINGS)) sync(name, key, same, same);
  applySavedThemes();
  // setLang met lui-même à jour la copie locale de la langue.
  if (SUPPORTED_LANGS.includes(stored.language)) {
    if (stored.language !== currentLang()) {
      setLang(stored.language, _retranslateDynamic);
      apiSetMenuLanguage(stored.language).catch(() => {});
    }
  } else if (localStorage.getItem(LANG_KEY)) {
    missing.language = currentLang();
  }
  if (Object.keys(missing).length) await apiSaveSettings(missing);
}

// Contenus modifiés dans les Réglages. `renamed` : { from, to }, codes d'un recueil
// ou d'une Bible renommés.
function applyContentChange(kind, renamed = null) {
  if (renamed) _applyRenamedCode(kind, renamed);
  _reloadMainAfterContent(kind);
}

// Seul le cache concerné est invalidé ou relu.
function _reloadMainAfterContent(kind) {
  if (kind === 'songbooks') {
    _reloadSongs().catch(() => {});
  } else if (kind === 'bibles') {
    initBibleTranslations();
  } else if (MEDIA[kind]) {
    loadMediaList(kind);
  }
}

// Un recueil ou une Bible a changé de code dans les Réglages : ce qui est ouvert
// ou mémorisé sous l'ancien code le suit, avant la relecture des contenus. La
// projection en cours n'est pas touchée.
function _applyRenamedCode(kind, { from, to }) {
  if (kind === 'songbooks') {
    if (state.openSongbook === from) state.openSongbook = to;
    if (state.song && (state.song.songbook_code || '') === from) state.song.songbook_code = to;
    // Publiée comme une modification de chant (sans effet sur un poste non
    // synchronisé) : sinon la récupération suivante l'annulerait.
    _scheduleSyncPush();
  } else if (kind === 'bibles') {
    if (state.bible?.bibleCode === from) state.bible.bibleCode = to;
    if (state.bibleCode === from) state.bibleCode = to;
    if (from !== to && _savedDefaultBible() === from) _saveDefaultBible(to);
  }
}

function _retranslateDynamic() {
  // Pendant l'édition, l'éditeur remplace la liste : exitEditMode() la réaffichera.
  if (state.song && !document.getElementById('songEditArea')) renderVerseList();
  if (state.bible) renderBibleSubtitle();
  if (state.bible) renderBibleTranslations();
  _retranslateProjection();
}

// Retraduit le plan du chant ou la mention de traduction du verset projeté, à
// partir du contenu projeté lui-même : l'opérateur peut en avoir ouvert un autre.
// Masqué, il le reste, et revient dans la nouvelle langue. Sans passer par
// project(), qui déplacerait les repères des listes.
function _retranslateProjection() {
  const current = state.projection;
  const content = current?.type === 'blank' ? current.previous : current;
  let labels;
  if (content?.type === 'song' && content.verses) {
    labels = { verseLabels: content.verses.map(v => verseShortLabel(v.type, v.number)) };
  } else if (content?.type === 'bible') {
    labels = { translationLabel: t('projection.translation', { name: content.bibleName || content.bibleCode }) };
  } else return;
  lastActiveProjection = { ...content, ...labels };
  state.projection = content === current
    ? lastActiveProjection
    : { ...current, previous: lastActiveProjection };
  updatePreview(state.projection);
  sendProjectionState(state.projection);
}

// ─── CONTENUS FOURNIS AVEC VERSO ──────────────────────────────────────────────
// Corrections des recueils et Bibles officiels, téléchargées au lancement sans
// interface. Un échec (hors ligne le plus souvent) est silencieux : les
// contenus installés restent utilisables. Le chant ou le chapitre affiché n'est
// pas remplacé sous les yeux de l'opérateur : il l'est à sa prochaine ouverture.
async function _updateLibraryOnLaunch() {
  try {
    for (const kind of await apiUpdateLibrary()) _reloadMainAfterContent(kind);
  } catch (err) {
    console.warn('Library update failed:', err);
  }
}

// ─── DELEGATION DES CLICS (remplace les onclick inline bloqués par la CSP) ─────
// En build de production, Tauri injecte un nonce dans la CSP script-src, ce qui
// fait ignorer 'unsafe-inline' et désactive les gestionnaires inline (onclick).
// On relie donc les boutons via data-action / data-arg.
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = window[el.dataset.action];
  if (typeof fn === 'function') runAction(el, () => _dispatchAction(el, fn));
});

function _dispatchAction(el, fn) {
  const d = el.dataset;

  switch (d.action) {
    // Cette fonction attend l'élément cliqué en premier argument.
    case 'selectBibleCode':
      fn(el, d.arg);
      return;
    case 'projectVerse':
    case 'projectBibleVerse':
      fn(Number(d.verse));
      return;
    case 'projectPdfPage':
      fn(Number(d.page));
      return;
    default:
      // loadSong (data-song-id), boutons d'en-tête (data-arg) ou sans argument.
      if (d.songId !== undefined) fn(Number(d.songId));
      else if (d.arg !== undefined) fn(d.arg);
      else fn();
  }
}

// Prépare la fenêtre Raccourcis lorsque le navigateur est au repos : le lancement
// de l'opérateur reste prioritaire, et l'ouverture du menu devient ensuite un simple
// affichage de fenêtre déjà chargée.
function _scheduleShortcutsWarmup() {
  const warm = () => apiWarmShortcutsWindow().catch(() => {});
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 2000 });
  else setTimeout(warm, 250);
}

// ─── LANCEMENT ───────────────────────────────────────────────────────────────
// Tout ce qui lit des données au démarrage est lancé ici, une fois tous les scripts
// chargés : une réponse peut arriver entre deux balises <script>.

// Traduit l'interface statique selon la langue stockée (anglais par défaut),
// avant que le reste du script ne peuple les listes dynamiques.
applyI18n();
apiSetMenuLanguage(currentLang()).catch(() => {});

applyProjectionLayout();
const _settingsReady = _restoreSettings();

// Une mise à jour peut aussi provenir des raccourcis de la fenêtre de projection.
// Dans ce cas, garde l'aperçu et les indicateurs « en projection » synchronisés.
tauriEvent.listen('projection-update', e => receiveProjectionState(e.payload));

// Une saisie faite pendant ce chargement affiche elle-même son résultat.
loadSongCache()
  .then(() => { if (!songQuery()) refreshSongList(); })
  .catch(err => { if (!songQuery()) showSongsError(err); });

_settingsReady.then(initBibleTranslations);

scalePreview();

tauriEvent.listen('projection-window', e => setProjectionOpen(e.payload));
apiIsProjectionOpen().then(setProjectionOpen).catch(() => {});

Object.keys(MEDIA).forEach(loadMediaList);

// Relit le dossier de l'onglet actif au retour sur la fenêtre (l'utilisateur
// a pu y déposer un fichier depuis le Finder).
window.addEventListener('focus', () => {
  if (MEDIA[state.activeTab]) loadMediaList(state.activeTab);
});

(async function _initProjectionUI() {
  await _settingsReady;
  const saved = _savedScreen();
  // Réconcilie la valeur stockée avec les écrans branchés : un écran sauvegardé
  // par une ancienne version peut contenir un nom obsolète ("Monitor #<N>") que
  // le back-end sait désormais résoudre en nom lisible. Un vrai nom n'est jamais
  // remplacé : un autre écran peut occuper la même position que le projecteur
  // mémorisé.
  if (!saved || (saved.name && !isRawMonitorName(saved.name))) return;
  try {
    const live = findSavedMonitor(await apiListMonitors(), saved);
    if (live && live.name && live.name !== saved.name) {
      const refreshed = { ...saved, name: live.name, label: live.name };
      _saveScreen(refreshed);
    }
  } catch (_) {}
})();

// Place le curseur dans le champ de recherche des chants au lancement.
(function _focusSongSearch() {
  document.getElementById('songSearchInput').focus();
})();

// Reprend le dernier état projeté pour refléter l'UI au lancement.
(async function _restoreProjection() {
  try {
    const s = await apiGetProjectionState();
    // Réponse en retard : ce qui a été projeté entre-temps l'emporte.
    if (s && s.type && !state.projection) {
      applyProjectionState(s);
    }
  } catch (_) {}
})();

(async function _initSync() {
  try {
    _syncEnabled = await apiSyncStatus();
  } catch (_) {
    _syncEnabled = false;
  }
  if (!_syncEnabled) return;
  _scheduleOnLaunch(_runSyncPullOnLaunch);
})();

_scheduleOnLaunch(_updateLibraryOnLaunch);

// La vérification ne dépend pas de l'événement `load` : celui-ci attend toutes
// les ressources de la page et peut retarder indéfiniment l'indicateur. Le DOM
// utile est déjà prêt puisque ce script est chargé à la fin de <body>.
checkUpdate(true);

window.addEventListener('load', () => {
  setTimeout(_scheduleShortcutsWarmup, 500);
}, { once: true });
