/**
 * utility.js — logique légère des fenêtres Réglages, Raccourcis et À propos.
 *
 * Ces fenêtres ne chargent volontairement ni PDF.js ni operator.js : leur
 * ouverture ne doit déclencher aucun chargement de contenu de projection.
 */

const UTILITY_MODE = document.documentElement.dataset.windowMode;
const UTILITY_MODES = ['settings', 'shortcuts', 'about'];

if (!UTILITY_MODES.includes(UTILITY_MODE)) {
  throw new Error(`Mode de fenêtre utilitaire invalide : ${UTILITY_MODE || 'absent'}`);
}

const MODE_PANEL = {
  settings: 'panelSettings',
  shortcuts: 'panelHelp',
  about: 'panelAbout',
};
document.querySelectorAll('.main > .panel').forEach(panel => {
  if (panel.id !== MODE_PANEL[UTILITY_MODE]) panel.remove();
});
if (UTILITY_MODE !== 'settings') document.getElementById('contentModal')?.remove();

applyI18n();

function localizeOpenVersoButton() {
  const isMac = /Mac/i.test(navigator.platform || navigator.userAgent || '');
  const isWin = /Win/i.test(navigator.platform || navigator.userAgent || '');
  if (!isMac && !isWin) return;
  const label = document.getElementById('btnOpenVersoDirLabel');
  const btn = document.getElementById('btnOpenVersoDir');
  if (label) label.dataset.i18n = isMac ? 'settings.openInFinder' : 'settings.openInExplorer';
  if (btn) {
    btn.dataset.i18nTitle = isMac
      ? 'settings.openVersoFinderTitle'
      : 'settings.openVersoExplorerTitle';
  }
}

localizeOpenVersoButton();
applyI18n();

// ─── ÉCRAN DE PROJECTION ────────────────────────────────────────────────────

const PROJ_SCREEN_KEY = 'verso.projectionMonitor';
let _screenSelectMonitors = [];

function _savedScreen() {
  try { return JSON.parse(localStorage.getItem(PROJ_SCREEN_KEY) || 'null'); }
  catch (_) { return null; }
}

function _screenLabel(m, index) {
  if (m.name) return m.name;
  if (m.is_internal) return t('screen.builtin');
  if (index != null) return t('screen.numbered', { n: index + 1 });
  return (!m.x && !m.y)
    ? t('screen.main')
    : t('screen.numbered', { n: `${m.width}×${m.height}` });
}

function _renderSavedScreen(m) {
  const select = document.getElementById('screenSelect');
  if (!select) return;
  const option = document.createElement('option');
  option.value = '';
  option.textContent = m ? (m.label || _screenLabel(m)) : t('screen.none');
  select.replaceChildren(option);
}

function _renderScreenSelect(monitors) {
  const select = document.getElementById('screenSelect');
  if (!select) return;
  const saved = _savedScreen();
  _screenSelectMonitors = monitors;
  select.replaceChildren();
  let selectedIndex = -1;

  monitors.forEach((m, i) => {
    const label = _screenLabel(m, i);
    const primary = m.is_primary ? t('screen.primary') : '';
    const selected = saved && m.x === saved.x && m.y === saved.y
      && m.width === saved.width && m.height === saved.height;
    const option = document.createElement('option');
    option.value = String(i);
    option.textContent = `${label}${primary}`;
    option.title = `${m.width}×${m.height} — ${t('screen.position')} ${m.x},${m.y}`;
    select.appendChild(option);
    if (selected) selectedIndex = i;
  });

  if (selectedIndex >= 0) {
    select.value = String(selectedIndex);
  } else {
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = t('screen.none');
    placeholder.disabled = true;
    select.prepend(placeholder);
    select.value = '';
  }
}

async function refreshScreenSelect() {
  if (UTILITY_MODE !== 'settings') return;
  try {
    _renderScreenSelect(await apiListMonitors());
  } catch (_) {
    _screenSelectMonitors = [];
    _renderSavedScreen(_savedScreen());
  }
}

async function selectProjectionScreen(index) {
  const i = Number(index);
  const monitor = _screenSelectMonitors[i];
  if (!monitor) return;
  const saved = { ...monitor, label: _screenLabel(monitor, i) };
  localStorage.setItem(PROJ_SCREEN_KEY, JSON.stringify(saved));
  await tauriEvent.emit('projection-screen-changed', saved);
}

document.getElementById('screenSelect')?.addEventListener('change', e => {
  selectProjectionScreen(e.currentTarget.value);
});

// ─── LANGUE ─────────────────────────────────────────────────────────────────

function _syncLanguageSelect() {
  const select = document.getElementById('langSelect');
  if (select) select.value = currentLang();
}

function _retranslateDynamic() {
  _syncLanguageSelect();
  if (_screenSelectMonitors.length) _renderScreenSelect(_screenSelectMonitors);
  else _renderSavedScreen(_savedScreen());
  if (_contentKind) {
    document.getElementById('contentModalTitle').textContent = t(CONTENT_TITLE_KEY[_contentKind]);
    refreshContentList();
  }
  _renderOpenLyricsImport();
  _renderBibleImport();
  _renderAvailableUpdate();
}

document.getElementById('langSelect')?.addEventListener('change', e => {
  const lang = e.currentTarget.value;
  setLang(lang, _retranslateDynamic);
  apiSetMenuLanguage(lang).catch(() => {});
});

tauriEvent.listen('language-changed', e => {
  const lang = e.payload;
  if (lang !== currentLang()) setLang(lang, _retranslateDynamic);
  else {
    applyI18n();
    _retranslateDynamic();
  }
});

// ─── GESTION DES CONTENUS ───────────────────────────────────────────────────

const CONTENT_KINDS = ['songbooks', 'bibles', 'pdf', 'images'];
const CONTENT_FILTERS = {
  // Recueils : la boîte d'import a son propre filtre (Verso et OpenLyrics).
  // Bibles : format Verso (.vbible, ou .json d'avant ce format) ou Zefania XML.
  bibles:    { name: 'Verso, Zefania XML', extensions: ['vbible', 'json', 'xml', 'zip'] },
  pdf:       { name: 'PDF', extensions: ['pdf'] },
  images:    { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] },
};
const CONTENT_TITLE_KEY = {
  songbooks: 'settings.songbooks',
  bibles:    'settings.bibles',
  pdf:       'settings.pdfs',
  images:    'settings.images',
};

let _contentKind = null;

function _setContentStatus(text, kind) {
  const el = document.getElementById('contentStatus');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

async function manageContent(kind) {
  if (!CONTENT_KINDS.includes(kind)) return;
  _contentKind = kind;
  document.getElementById('contentModalTitle').textContent = t(CONTENT_TITLE_KEY[kind]);
  _setContentStatus('', '');
  const list = document.getElementById('contentModalList');
  list.innerHTML = `<li class="content-mgr-empty">${esc(t('list.loading'))}</li>`;
  document.getElementById('contentModal').hidden = false;
  await refreshContentList();
}

function closeContentManager() {
  closeOpenLyricsImport();
  closeBibleImport();
  const modal = document.getElementById('contentModal');
  if (modal) modal.hidden = true;
  _contentKind = null;
}

async function refreshContentList() {
  const ul = document.getElementById('contentModalList');
  if (!ul || !_contentKind) return;
  let items;
  try {
    items = await apiListContent(_contentKind);
  } catch (_) {
    ul.innerHTML = `<li class="content-mgr-empty">${esc(t('settings.contentError'))}</li>`;
    return;
  }
  if (!items.length) {
    ul.innerHTML = `<li class="content-mgr-empty">${esc(t('settings.contentEmpty'))}</li>`;
    return;
  }
  const songbooks = _contentKind === 'songbooks';
  const exportable = songbooks || _contentKind === 'bibles';
  const exportBtn = (it, format, labelKey) => `<button class="hdr-btn content-mgr-export"
          data-export-format="${format}" data-export-file="${esc(it.filename)}"
          data-export-code="${esc(it.code || '')}" data-export-label="${esc(it.label)}"
          data-label-key="${labelKey}">
          <span>${esc(t(labelKey))}</span>
        </button>`;
  ul.innerHTML = items.map(it => `
    <li class="content-mgr-item" data-file="${esc(it.filename)}">
      ${songbooks ? `<span class="content-mgr-book">
        <span class="content-mgr-name">${esc(it.label)}</span>
        ${it.added_at ? `<span class="content-mgr-date">${esc(_formatAddedAt(it.added_at))}</span>` : ''}
      </span>` : `<span class="content-mgr-name">${esc(it.label)}</span>`}
      <span class="content-mgr-actions">
        ${exportable ? exportBtn(it, songbooks ? 'choose' : 'verso', 'settings.export') : ''}
        <button class="hdr-btn content-mgr-del" data-del-file="${esc(it.filename)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          <span>${esc(t('settings.delete'))}</span>
        </button>
      </span>
    </li>`).join('');
}

// Date d'ajout d'un recueil, dans la langue de l'interface :
// « Ajouté le 3 mars 2026 à 18:47 » / « Added March 3, 2026 at 6:47 PM ».
function _formatAddedAt(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const text = new Intl.DateTimeFormat(currentLang(), { dateStyle: 'long', timeStyle: 'short' }).format(date);
  return t('settings.addedOn', { date: text });
}

// Message au singulier ou au pluriel (clé `<key>One` pour 1).
function _countMsg(key, count) {
  return count === 1 ? t(key + 'One') : t(key, { count: String(count) });
}

async function _notifyContentChanged(kind) {
  await tauriEvent.emit('content-changed', kind);
}

async function _importPaths(paths) {
  const kind = _contentKind;
  if (!kind || !paths?.length) return;
  let ok = 0;
  let lastErr = '';
  for (const path of paths) {
    try { await apiImportContent(kind, path); ok++; }
    catch (err) { lastErr = String(err); }
  }
  if (ok) {
    await refreshContentList();
    await _notifyContentChanged(kind);
  }
  if (lastErr && ok < paths.length) {
    _setContentStatus(t('settings.importError', { err: lastErr }), 'error');
  } else if (ok) {
    _setContentStatus(t('settings.imported', { count: String(ok) }), 'ok');
  }
}

async function addCurrentContent() {
  if (!_contentKind) return;
  // Recueils et Bibles : « Ajouter » ouvre directement la boîte d'import, qui
  // porte le choix des fichiers.
  if (_contentKind === 'songbooks') { await openOpenLyricsImport(); return; }
  if (_contentKind === 'bibles') { await openBibleImport(); return; }
  let selected;
  try {
    selected = await window.__TAURI__.dialog.open({
      multiple: true,
      filters: [CONTENT_FILTERS[_contentKind]],
    });
  } catch (_) { return; }
  if (!selected) return;
  await _importPaths(Array.isArray(selected) ? selected : [selected]);
}

async function _deleteContent(filename) {
  const kind = _contentKind;
  if (!kind) return;
  try {
    await apiDeleteContent(kind, filename);
  } catch (err) {
    _setContentStatus(t('settings.deleteError', { err: String(err) }), 'error');
    return;
  }
  await refreshContentList();
  await _notifyContentChanged(kind);
  _setContentStatus('', '');
}

function _askDeleteConfirm(item, filename) {
  if (!item || item.querySelector('.content-mgr-confirm')) return;
  const actions = item.querySelector('.content-mgr-actions');
  const word = t('settings.deleteConfirmWord');
  actions.innerHTML = `
    <span class="content-mgr-confirm">
      <span class="content-mgr-confirm-btns">
        <button class="hdr-btn content-mgr-cancel" data-confirm="cancel">
          <span>${esc(t('common.cancel'))}</span>
        </button>
        <button class="hdr-btn content-mgr-confirm-del" data-confirm="delete" data-del-file="${esc(filename)}" disabled>
          <span>${esc(t('settings.delete'))}</span>
        </button>
      </span>
      <span class="content-mgr-confirm-hint">${esc(t('settings.deleteConfirmPrompt', { word }))}</span>
      <input type="text" class="content-mgr-confirm-input" data-confirm-word="${esc(word)}"
        placeholder="${esc(word)}" autocomplete="off" autocapitalize="characters" spellcheck="false" />
    </span>`;
  actions.querySelector('.content-mgr-confirm-input')?.focus();
}

// Export d'un recueil : la ligne propose le format (Verso ou OpenLyrics) à la
// place de ses actions, comme la confirmation de suppression.
function _askExportFormat(item, btn) {
  if (!item) return;
  const it = { filename: btn.dataset.exportFile, code: btn.dataset.exportCode, label: btn.dataset.exportLabel };
  const choice = (format, labelKey) => `<button class="hdr-btn content-mgr-export"
          data-export-format="${format}" data-export-file="${esc(it.filename)}"
          data-export-code="${esc(it.code)}" data-export-label="${esc(it.label)}"
          data-label-key="${labelKey}">
          <span>${esc(t(labelKey))}</span>
        </button>`;
  item.querySelector('.content-mgr-actions').innerHTML = `
    <button class="hdr-btn content-mgr-cancel" data-confirm="cancel">
      <span>${esc(t('common.cancel'))}</span>
    </button>
    ${choice('verso', 'settings.exportVerso')}
    ${choice('openlyrics', 'settings.exportOpenLyrics')}`;
}

function _confirmMatches(input) {
  const expected = (input?.dataset.confirmWord || '').trim().toLowerCase();
  return expected !== '' && input.value.trim().toLowerCase() === expected;
}

const _contentModalList = document.getElementById('contentModalList');

_contentModalList?.addEventListener('click', e => {
  const cancel = e.target.closest('[data-confirm="cancel"]');
  if (cancel) { refreshContentList(); return; }
  const confirm = e.target.closest('[data-confirm="delete"]');
  if (confirm) {
    if (!confirm.disabled) _deleteContent(confirm.dataset.delFile);
    return;
  }
  const del = e.target.closest('.content-mgr-del');
  if (del) { _askDeleteConfirm(del.closest('.content-mgr-item'), del.dataset.delFile); return; }
  const exp = e.target.closest('.content-mgr-export');
  if (exp && !exp.disabled) {
    if (exp.dataset.exportFormat === 'choose') _askExportFormat(exp.closest('.content-mgr-item'), exp);
    else _exportContent(exp);
  }
});

// ─── EXPORT (FORMAT VERSO, OPENLYRICS) ──────────────────────────────────────

// Export : boîte d'enregistrement du système, puis une ligne dans le pied de
// la modale. Format Verso : un fichier .vsongs (recueil) ou .vbible (Bible).
// OpenLyrics : une archive .zip d'un fichier OpenLyrics par chant.
async function _exportContent(btn) {
  const { exportFormat: format, exportFile: file, exportCode: code, exportLabel: label } = btn.dataset;
  const kind = _contentKind;
  const openlyrics = format === 'openlyrics';
  const ext = openlyrics ? 'zip' : kind === 'bibles' ? 'vbible' : 'vsongs';
  const base = code && code !== label ? `${code} - ${label}` : label;
  const defaultPath = `${base}${openlyrics ? ' (OpenLyrics)' : ''}.${ext}`.replace(/[\\/:*?"<>|]/g, ' ');
  let dest;
  try {
    dest = await window.__TAURI__.dialog.save({
      defaultPath,
      filters: [{ name: openlyrics ? 'OpenLyrics' : 'Verso', extensions: [ext] }],
    });
  } catch (_) { return; }
  if (!dest) return;
  const span = btn.querySelector('span');
  btn.disabled = true;
  if (span) span.textContent = t('settings.exporting');
  _setContentStatus('', '');
  try {
    if (openlyrics) {
      const count = await apiExportOpenLyrics(file, dest);
      _setContentStatus(_countMsg('settings.exported', count), 'ok');
    } else {
      await apiExportContent(kind, file, dest);
      _setContentStatus(t('settings.exportedVerso'), 'ok');
    }
  } catch (err) {
    _setContentStatus(t('settings.exportError', { err: String(err) }), 'error');
  } finally {
    btn.disabled = false;
    if (span) span.textContent = t(btn.dataset.labelKey);
  }
  // Fin du choix de format (recueil) : la ligne retrouve ses actions.
  if (kind === 'songbooks') refreshContentList();
}

// ─── OPENLYRICS ─────────────────────────────────────────────────────────────

// Import : une seule boîte, vide à l'ouverture, ouverte par « Ajouter ». Elle
// accepte le format Verso (.vsongs, ou .json d'avant ce format) ou
// OpenLyrics (.xml, .zip), pas les deux à la fois.
// - Verso : chaque fichier est un recueil, qui garde son nom et son code ;
//   les champs Nom et Code sont masqués (même règle que l'ancien « Ajouter »).
// - OpenLyrics : « Importer » reste inactif tant que le nom ou le code manque,
//   ou qu'un recueil porte déjà ce nom ou ce code. L'import crée toujours un
//   recueil.
const _olImport = { open: false, paths: [], books: [], busy: false };
const _VERSO_SONGBOOK_EXTS = ['vsongs', 'json'];

// Format des fichiers choisis : 'verso', 'openlyrics', 'mixed' ou '' (aucun).
function _olFormat() {
  const paths = _olImport.paths;
  if (!paths.length) return '';
  const verso = paths.filter(p => _VERSO_SONGBOOK_EXTS.includes(p.split('.').pop().toLowerCase())).length;
  return verso === paths.length ? 'verso' : verso ? 'mixed' : 'openlyrics';
}

async function openOpenLyricsImport() {
  const modal = document.getElementById('olImportModal');
  if (!modal) return;
  Object.assign(_olImport, { open: true, paths: [], books: [], busy: false });
  document.getElementById('olName').value = '';
  document.getElementById('olCode').value = '';
  _setOlStatus('', '');
  modal.hidden = false;
  _renderOpenLyricsImport();
  try { _olImport.books = await apiListSongbooks(); } catch (_) { _olImport.books = []; }
  _renderOpenLyricsImport();
}

function closeOpenLyricsImport() {
  const modal = document.getElementById('olImportModal');
  if (!modal || _olImport.busy) return;
  modal.hidden = true;
  _olImport.open = false;
  _olImport.paths = [];
}

function _setOlStatus(text, kind) {
  const el = document.getElementById('olStatus');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

// Nom ou code déjà pris (comparaison sans casse, comme côté Rust).
function _olConflicts() {
  const name = document.getElementById('olName').value.trim().toLowerCase();
  const code = document.getElementById('olCode').value.trim().toLowerCase();
  const byCode = code && _olImport.books.find(b => (b.code || '').toLowerCase() === code);
  return {
    name: !!name && _olImport.books.some(b => (b.name || '').toLowerCase() === name),
    // Code existant tel qu'il est écrit dans son recueil, pour le message.
    code: byCode ? byCode.code : '',
  };
}

function _renderOpenLyricsImport() {
  if (!_olImport.open) return;
  const nameInput = document.getElementById('olName');
  const codeInput = document.getElementById('olCode');
  const picked = document.getElementById('olPicked');
  const errorLine = document.getElementById('olError');
  const importBtn = document.getElementById('olImportBtn');
  const paths = _olImport.paths;
  const format = _olFormat();
  const verso = format === 'verso';
  document.getElementById('olFields').hidden = verso;
  document.getElementById('olFromFile').hidden = !verso;
  picked.textContent = !paths.length ? t('openlyrics.nothingPicked')
    : paths.length === 1 ? paths[0].split(/[\\/]/).pop()
    : t('openlyrics.pickedMany', { count: String(paths.length) });
  picked.title = paths.length === 1 ? paths[0] : '';
  const taken = verso ? { name: false, code: '' } : _olConflicts();
  nameInput.classList.toggle('error', taken.name);
  codeInput.classList.toggle('error', !!taken.code);
  const msg = format === 'mixed' ? t('openlyrics.mixed')
    : taken.name && taken.code ? t('openlyrics.bothTaken')
    : taken.code ? t('openlyrics.codeTaken', { code: taken.code })
    : taken.name ? t('openlyrics.nameTaken', { name: nameInput.value.trim() })
    : '';
  errorLine.textContent = msg;
  errorLine.hidden = !msg;
  const span = importBtn.querySelector('span');
  if (span) span.textContent = t(_olImport.busy ? 'openlyrics.importing' : 'openlyrics.import');
  importBtn.disabled = _olImport.busy || !paths.length || format === 'mixed'
    || (!verso && (!nameInput.value.trim() || !codeInput.value.trim() || taken.name || !!taken.code));
  document.getElementById('olPickBtn').disabled = _olImport.busy;
}

async function pickOpenLyricsFiles() {
  let selected;
  try {
    selected = await window.__TAURI__.dialog.open({
      multiple: true,
      filters: [{ name: 'Verso, OpenLyrics', extensions: ['vsongs', 'json', 'xml', 'zip'] }],
    });
  } catch (_) { return; }
  if (!selected) return;
  _olImport.paths = Array.isArray(selected) ? selected : [selected];
  _setOlStatus('', '');
  _renderOpenLyricsImport();
}

async function runOpenLyricsImport() {
  const btn = document.getElementById('olImportBtn');
  if (!btn || btn.disabled) return;
  if (_olFormat() === 'verso') { await _runVersoSongbookImport(); return; }
  const name = document.getElementById('olName').value.trim();
  const code = document.getElementById('olCode').value.trim();
  _olImport.busy = true;
  _setOlStatus('', '');
  _renderOpenLyricsImport();
  let result;
  try {
    result = await apiImportOpenLyrics(_olImport.paths, name, code);
  } catch (err) {
    _setOlStatus(t('openlyrics.importError', { err: String(err) }), 'error');
    return;
  } finally {
    _olImport.busy = false;
    _renderOpenLyricsImport();
  }
  if (!result.imported) {
    _setOlStatus(t('openlyrics.noSongs'), 'error');
    return;
  }
  closeOpenLyricsImport();
  let msg = _countMsg('openlyrics.imported', result.imported);
  if (result.ignored) msg += ' ' + _countMsg('openlyrics.ignored', result.ignored);
  await refreshContentList();
  await _notifyContentChanged('songbooks');
  _setContentStatus(msg, 'ok');
}

// Recueils au format Verso : un recueil par fichier, ajouté comme par l'ancien
// « Ajouter » (un recueil de même code est remplacé). Si rien n'a pu être
// ajouté, l'erreur reste dans la boîte ; sinon le bilan passe dans la modale
// « Recueils ».
async function _runVersoSongbookImport() {
  const paths = _olImport.paths.slice();
  _olImport.busy = true;
  _setOlStatus('', '');
  _renderOpenLyricsImport();
  let ok = 0;
  let lastErr = '';
  for (const path of paths) {
    try { await apiImportContent('songbooks', path); ok++; }
    catch (err) { lastErr = String(err); }
  }
  _olImport.busy = false;
  _renderOpenLyricsImport();
  if (!ok) {
    _setOlStatus(t('settings.importError', { err: lastErr }), 'error');
    return;
  }
  closeOpenLyricsImport();
  await refreshContentList();
  await _notifyContentChanged('songbooks');
  if (lastErr) _setContentStatus(t('settings.importError', { err: lastErr }), 'error');
  else _setContentStatus(t('settings.imported', { count: String(ok) }), 'ok');
}

document.getElementById('olImportModal')?.addEventListener('input', e => {
  if (e.target.closest('.ol-input')) _renderOpenLyricsImport();
});

document.getElementById('olImportModal')?.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.closest('.ol-input')) {
    e.preventDefault();
    runOpenLyricsImport();
  }
});

// Import Zefania : « Ajouter » ouvre la boîte, vide. « Choisir un fichier… »
// lit les fichiers choisis (une archive peut réunir plusieurs Bibles), puis la
// boîte présente chaque Bible, l'une après l'autre, préremplie avec le nom et
// le code proposés par le fichier. Mêmes règles que l'import OpenLyrics : nom
// et code requis, ni l'un ni l'autre déjà pris. « Passer » saute une Bible,
// « Annuler » arrête l'import des suivantes.
// Fichiers au format Verso (.vbible, ou .json d'avant ce format) : pas de
// file d'attente, les champs Nom et Code sont masqués, chaque Bible garde le
// nom et le code de son fichier (un fichier de même code est remplacé, comme
// pour les recueils). Verso et Zefania ne se mélangent pas.
const _bibleImport = { open: false, queue: [], index: 0, bibles: [], imported: 0, busy: false, verso: [], mixed: false };
const _VERSO_BIBLE_EXTS = ['vbible', 'json'];

async function openBibleImport() {
  const modal = document.getElementById('zefImportModal');
  if (!modal) return;
  _setContentStatus('', '');
  Object.assign(_bibleImport, { open: true, queue: [], index: 0, bibles: [], imported: 0, busy: false, verso: [], mixed: false });
  document.getElementById('zefName').value = '';
  document.getElementById('zefCode').value = '';
  _setZefStatus('', '');
  modal.hidden = false;
  _renderBibleImport();
  try { _bibleImport.bibles = await apiListBibles(); } catch (_) { _bibleImport.bibles = []; }
  _renderBibleImport();
}

async function pickBibleFiles() {
  if (!_bibleImport.open || _bibleImport.busy) return;
  let selected;
  try {
    selected = await window.__TAURI__.dialog.open({
      multiple: true,
      filters: [CONTENT_FILTERS.bibles],
    });
  } catch (_) { return; }
  if (!selected) return;
  const paths = Array.isArray(selected) ? selected : [selected];
  const verso = paths.filter(p => _VERSO_BIBLE_EXTS.includes(p.split('.').pop().toLowerCase()));
  Object.assign(_bibleImport, { queue: [], index: 0, verso: [], mixed: false });
  _setZefStatus('', '');
  if (verso.length) {
    if (verso.length === paths.length) _bibleImport.verso = paths;
    else _bibleImport.mixed = true;
    _renderBibleImport();
    return;
  }
  _bibleImport.busy = true;
  _setZefStatus('', '');
  _renderBibleImport();
  const queue = [];
  let readErr = '';
  for (const source of paths) {
    try {
      for (const c of await apiZefaniaCandidates(source)) queue.push({ source, ...c });
    } catch (err) { readErr = String(err); }
  }
  _bibleImport.busy = false;
  if (!_bibleImport.open) return;
  if (queue.length) {
    Object.assign(_bibleImport, { queue, index: 0 });
    _showBibleCandidate();
  } else {
    _renderBibleImport();
  }
  if (readErr) _setZefStatus(t('zefania.readError', { err: readErr }), 'error');
}

function _showBibleCandidate() {
  const c = _bibleImport.queue[_bibleImport.index];
  document.getElementById('zefName').value = c.name || '';
  document.getElementById('zefCode').value = c.code || '';
  _setZefStatus('', '');
  _renderBibleImport();
  document.getElementById(c.name ? 'zefCode' : 'zefName')?.focus();
}

// Bible suivante, ou fin de l'import (bilan dans la modale « Bibles »).
async function _nextBibleCandidate() {
  _bibleImport.index++;
  if (_bibleImport.index < _bibleImport.queue.length) {
    _showBibleCandidate();
    return;
  }
  await _finishBibleImport();
}

async function _finishBibleImport() {
  const modal = document.getElementById('zefImportModal');
  if (modal) modal.hidden = true;
  const imported = _bibleImport.imported;
  Object.assign(_bibleImport, { open: false, queue: [], index: 0, imported: 0, verso: [], mixed: false });
  if (!imported) return;
  await refreshContentList();
  await _notifyContentChanged('bibles');
  _setContentStatus(_countMsg('settings.importedBibles', imported), 'ok');
}

function closeBibleImport() {
  if (!_bibleImport.open || _bibleImport.busy) return;
  _finishBibleImport();
}

function skipBibleImport() {
  if (!_bibleImport.open || _bibleImport.busy) return;
  _nextBibleCandidate();
}

function _setZefStatus(text, kind) {
  const el = document.getElementById('zefStatus');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

// Nom ou code déjà pris (sans casse, comme côté Rust), code sans lettre ni
// chiffre ASCII.
function _bibleConflicts() {
  const name = document.getElementById('zefName').value.trim().toLowerCase();
  const rawCode = document.getElementById('zefCode').value.trim();
  const code = rawCode.toLowerCase();
  const byCode = code && _bibleImport.bibles.find(b => (b.code || '').toLowerCase() === code);
  return {
    name: !!name && _bibleImport.bibles.some(b => (b.name || '').toLowerCase() === name),
    code: byCode ? byCode.code : '',
    invalid: !!rawCode && !/[A-Za-z0-9]/.test(rawCode),
  };
}

function _renderBibleImport() {
  if (!_bibleImport.open) return;
  const c = _bibleImport.queue[_bibleImport.index];
  const count = _bibleImport.queue.length;
  const verso = _bibleImport.verso;
  document.getElementById('zefFields').hidden = verso.length > 0;
  document.getElementById('zefFromFile').hidden = !verso.length;
  const picked = document.getElementById('zefPicked');
  picked.textContent = c ? c.label
    : verso.length === 1 ? verso[0].split(/[\\/]/).pop()
    : verso.length ? t('openlyrics.pickedMany', { count: String(verso.length) })
    : t('openlyrics.nothingPicked');
  picked.title = c ? c.entry : verso.length === 1 ? verso[0] : '';
  document.getElementById('zefProgress').textContent = count > 1
    ? t('zefania.progress', { index: String(_bibleImport.index + 1), count: String(count) }) : '';
  const nameInput = document.getElementById('zefName');
  const codeInput = document.getElementById('zefCode');
  const taken = verso.length ? { name: false, code: '', invalid: false } : _bibleConflicts();
  nameInput.classList.toggle('error', taken.name);
  codeInput.classList.toggle('error', !!taken.code || taken.invalid);
  const msg = _bibleImport.mixed ? t('zefania.mixed')
    : taken.name && taken.code ? t('zefania.bothTaken')
    : taken.code ? t('zefania.codeTaken', { code: taken.code })
    : taken.name ? t('zefania.nameTaken', { name: nameInput.value.trim() })
    : taken.invalid ? t('zefania.codeInvalid')
    : '';
  const errorLine = document.getElementById('zefError');
  errorLine.textContent = msg;
  errorLine.hidden = !msg;
  const busy = _bibleImport.busy;
  const importBtn = document.getElementById('zefImportBtn');
  const span = importBtn.querySelector('span');
  if (span) span.textContent = t(busy ? 'openlyrics.importing' : 'openlyrics.import');
  importBtn.disabled = busy || (verso.length ? false : (!c || !nameInput.value.trim()
    || !codeInput.value.trim() || taken.name || !!taken.code || taken.invalid));
  document.getElementById('zefPickBtn').disabled = busy;
  const skipBtn = document.getElementById('zefSkipBtn');
  skipBtn.hidden = count < 2;
  skipBtn.disabled = busy;
}

async function runBibleImport() {
  const btn = document.getElementById('zefImportBtn');
  if (!btn || btn.disabled || !_bibleImport.open) return;
  if (_bibleImport.verso.length) { await _runVersoBibleImport(); return; }
  const c = _bibleImport.queue[_bibleImport.index];
  if (!c) return;
  const name = document.getElementById('zefName').value.trim();
  const code = document.getElementById('zefCode').value.trim();
  _bibleImport.busy = true;
  _setZefStatus('', '');
  _renderBibleImport();
  try {
    await apiImportZefania(c.source, c.entry, name, code);
  } catch (err) {
    _setZefStatus(t('openlyrics.importError', { err: String(err) }), 'error');
    return;
  } finally {
    _bibleImport.busy = false;
    _renderBibleImport();
  }
  _bibleImport.imported++;
  _bibleImport.bibles.push({ code, name });
  await _nextBibleCandidate();
}

// Bibles au format Verso : une Bible par fichier, ajoutée sous le nom et le
// code de son fichier. Si rien n'a pu être ajouté, l'erreur reste dans la
// boîte ; sinon le bilan passe dans la modale « Bibles ».
async function _runVersoBibleImport() {
  const paths = _bibleImport.verso.slice();
  _bibleImport.busy = true;
  _setZefStatus('', '');
  _renderBibleImport();
  let lastErr = '';
  for (const path of paths) {
    try { await apiImportContent('bibles', path); _bibleImport.imported++; }
    catch (err) { lastErr = String(err); }
  }
  _bibleImport.busy = false;
  _renderBibleImport();
  if (!_bibleImport.imported) {
    _setZefStatus(t('settings.importError', { err: lastErr }), 'error');
    return;
  }
  await _finishBibleImport();
  if (lastErr) _setContentStatus(t('settings.importError', { err: lastErr }), 'error');
}

document.getElementById('zefImportModal')?.addEventListener('input', e => {
  if (e.target.closest('.zef-input')) _renderBibleImport();
});

document.getElementById('zefImportModal')?.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.closest('.zef-input')) {
    e.preventDefault();
    runBibleImport();
  }
});

_contentModalList?.addEventListener('input', e => {
  const input = e.target.closest('.content-mgr-confirm-input');
  if (!input) return;
  const btn = input.closest('.content-mgr-confirm')?.querySelector('[data-confirm="delete"]');
  if (btn) btn.disabled = !_confirmMatches(input);
});

_contentModalList?.addEventListener('keydown', e => {
  const input = e.target.closest('.content-mgr-confirm-input');
  if (!input) return;
  if (e.key === 'Enter' && _confirmMatches(input)) {
    e.preventDefault();
    const btn = input.closest('.content-mgr-confirm')?.querySelector('[data-confirm="delete"]');
    if (btn) _deleteContent(btn.dataset.delFile);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    refreshContentList();
  }
});

// Ne ferme une modale que si le clic a commencé ET fini sur le fond : un
// glisser depuis l'intérieur (sélection de texte…) relâché dehors ne compte pas.
let _backdropPressTarget = null;
document.addEventListener('mousedown', e => { _backdropPressTarget = e.target; }, true);

document.addEventListener('click', e => {
  if (e.target !== _backdropPressTarget) return;
  if (e.target.id === 'olImportModal') closeOpenLyricsImport();
  else if (e.target.id === 'zefImportModal') closeBibleImport();
  else if (e.target.id === 'contentModal') closeContentManager();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const importModal = document.getElementById('olImportModal');
  const bibleModal = document.getElementById('zefImportModal');
  const modal = document.getElementById('contentModal');
  if (importModal && !importModal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeOpenLyricsImport();
  } else if (bibleModal && !bibleModal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeBibleImport();
  } else if (modal && !modal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeContentManager();
  }
});

// ─── MISES À JOUR ───────────────────────────────────────────────────────────

let _pendingUpdate = null;
let _updateChecked = false;

function _setSettingsUpdateStatus(text, kind) {
  const el = document.getElementById('settingsUpdateStatus');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

function _setUpdateControlsDisabled(disabled) {
  const settingsBtn = document.getElementById('btnCheckUpdate');
  const aboutLink = document.getElementById('aboutUpdateLink');
  if (settingsBtn) settingsBtn.disabled = disabled;
  if (aboutLink) aboutLink.disabled = disabled;
}

function _renderAvailableUpdate() {
  const settingsBtn = document.getElementById('btnCheckUpdate');
  const link = document.getElementById('aboutUpdateLink');
  if (!_pendingUpdate) {
    if (link) {
      link.dataset.action = 'checkUpdate';
      link.textContent = t('update.check');
      link.disabled = false;
    }
    if (settingsBtn) {
      settingsBtn.dataset.action = 'checkUpdate';
      settingsBtn.disabled = false;
      settingsBtn.querySelector('.settings-btn-label').textContent = t('settings.checkNow');
    }
    return;
  }
  const label = _pendingUpdate.version
    ? t('update.updateTo', { version: _pendingUpdate.version })
    : t('update.update');
  if (link) {
    link.dataset.action = 'installUpdate';
    link.textContent = label;
    link.disabled = false;
  }
  if (settingsBtn) {
    settingsBtn.dataset.action = 'installUpdate';
    settingsBtn.disabled = false;
    settingsBtn.querySelector('.settings-btn-label').textContent = t('settings.installRestart');
  }
  _setSettingsUpdateStatus(t('update.available'), 'available');
}

async function checkUpdate(silent = false) {
  _updateChecked = true;
  if (!silent) {
    _setUpdateControlsDisabled(true);
    _setSettingsUpdateStatus(t('update.checking'));
    const link = document.getElementById('aboutUpdateLink');
    if (link) link.textContent = t('update.checking');
  }
  let update;
  try {
    update = await apiCheckUpdate();
  } catch (err) {
    console.warn('Update check failed:', err);
    if (!silent) {
      _setSettingsUpdateStatus(t('update.checkFailed'), 'error');
      _setUpdateControlsDisabled(false);
      const link = document.getElementById('aboutUpdateLink');
      if (link) {
        link.dataset.action = 'checkUpdate';
        link.textContent = t('update.checkFailed');
      }
    }
    return;
  }
  if (!update) {
    _pendingUpdate = null;
    _renderAvailableUpdate();
    _setSettingsUpdateStatus(t('update.upToDate'), 'ok');
    if (!silent) {
      const link = document.getElementById('aboutUpdateLink');
      if (link) link.textContent = t('update.upToDate');
    }
    return;
  }
  _pendingUpdate = update;
  _renderAvailableUpdate();
}

async function installUpdate() {
  if (!_pendingUpdate) return;
  const btn = document.getElementById('btnCheckUpdate');
  const link = document.getElementById('aboutUpdateLink');
  _setUpdateControlsDisabled(true);
  if (link) {
    link.textContent = t('update.installing');
  }
  _setSettingsUpdateStatus(t('update.installing'));
  try {
    await apiInstallUpdate(_pendingUpdate);
  } catch (_) {
    if (btn) btn.disabled = false;
    if (link) {
      link.textContent = t('update.installRetry');
      link.disabled = false;
    }
    _setSettingsUpdateStatus(t('update.installFailed'), 'error');
  }
}

// ─── CYCLE D'OUVERTURE ──────────────────────────────────────────────────────

async function openVersoDir() {
  try { await apiRevealVersoDir(); } catch (_) {}
}

let _preparePromise = null;
function prepareForOpen() {
  if (_preparePromise) return _preparePromise;
  _preparePromise = (async () => {
    applyI18n();
    if (_pendingUpdate) _renderAvailableUpdate();
    _syncLanguageSelect();
    if (UTILITY_MODE === 'settings') await refreshScreenSelect();
    if ((UTILITY_MODE === 'settings' || UTILITY_MODE === 'about') && !_updateChecked) {
      checkUpdate(true);
    }
  })().finally(() => { _preparePromise = null; });
  return _preparePromise;
}

tauriEvent.listen('utility-opened', e => {
  if (e.payload === UTILITY_MODE) prepareForOpen();
});
window.addEventListener('focus', prepareForOpen);

tauriEvent.listen('utility-closing', e => {
  if (e.payload === UTILITY_MODE) closeContentManager();
});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = window[el.dataset.action];
  if (typeof fn !== 'function') return;
  if (el.dataset.arg !== undefined) fn(el.dataset.arg);
  else fn();
});

(async function initializeUtility() {
  _syncLanguageSelect();
  _renderSavedScreen(_savedScreen());
  const year = document.getElementById('aboutYear');
  if (year) year.textContent = new Date().getFullYear();
  const version = document.getElementById('aboutVersion');
  if (version) {
    try { version.textContent = await apiAppVersion(); } catch (_) {}
  }

  // Une fenêtre créée directement depuis le menu est visible avant que son
  // écouteur d'événement soit prêt. Une fenêtre préchauffée reste, elle, inactive.
  try {
    const visible = await window.__TAURI__.window.getCurrentWindow().isVisible();
    if (visible) prepareForOpen();
  } catch (_) {}
})();
