/**
 * utility.js - logique légère des fenêtres Réglages, Raccourcis et À propos.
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
if (UTILITY_MODE !== 'about') document.getElementById('feedbackModal')?.remove();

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

// ─── MENUS ──────────────────────────────────────────────────────────────────

// Menu ouvert sous un bouton (« Exporter ») ou une liste déroulante, en position
// fixe ; il s'ouvre au-dessus s'il manque de place en dessous. Fermeture : choix,
// Échap, Tab, clic ailleurs, défilement.
let _popMenu = null; // { el, trigger }

function _closePopMenu(focusTrigger) {
  if (!_popMenu) return;
  const { el, trigger } = _popMenu;
  _popMenu = null;
  el.remove();
  trigger.setAttribute('aria-expanded', 'false');
  if (focusTrigger) trigger.focus();
}

// `items` : { value, label, desc?, title?, selected? }. `choice` : une seule
// valeur est retenue, et cochée.
function _openPopMenu(trigger, { items, onPick, parent = document.body, choice = false }) {
  _closePopMenu(false);
  const el = document.createElement('div');
  el.className = 'pop-menu';
  el.setAttribute('role', 'menu');
  el.innerHTML = items.map(it => `
    <button type="button" class="pop-menu-item" title="${esc(it.title || '')}"
      ${choice ? `role="menuitemradio" aria-checked="${!!it.selected}"` : 'role="menuitem"'}>
      <span class="pop-menu-label">${esc(it.label)}</span>
      ${it.desc ? `<span class="pop-menu-desc">${esc(it.desc)}</span>` : ''}
    </button>`).join('');
  parent.appendChild(el);
  const r = trigger.getBoundingClientRect();
  if (choice) el.style.minWidth = `${r.width}px`;
  const m = el.getBoundingClientRect();
  const gap = 4, edge = 8;
  let top = r.bottom + gap;
  if (top + m.height > window.innerHeight - edge) top = Math.max(edge, r.top - gap - m.height);
  const left = Math.min(Math.max(edge, r.right - m.width), window.innerWidth - m.width - edge);
  el.style.top = `${top}px`;
  el.style.left = `${left}px`;
  trigger.setAttribute('aria-expanded', 'true');
  _popMenu = { el, trigger };
  const buttons = [...el.querySelectorAll('.pop-menu-item')];
  el.addEventListener('click', e => {
    const i = buttons.indexOf(e.target.closest('.pop-menu-item'));
    if (i < 0) return;
    _closePopMenu(true);
    onPick(items[i].value);
  });
  el.addEventListener('keydown', e => {
    const i = buttons.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      buttons[(i + step + buttons.length) % buttons.length].focus();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      _closePopMenu(true);
    }
  });
  buttons[Math.max(0, items.findIndex(it => it.selected))]?.focus();
}

document.addEventListener('mousedown', e => {
  if (!_popMenu) return;
  if (_popMenu.el.contains(e.target) || _popMenu.trigger.contains(e.target)) return;
  _closePopMenu(false);
}, true);
document.addEventListener('scroll', e => {
  if (_popMenu && !_popMenu.el.contains(e.target)) _closePopMenu(false);
}, true);
window.addEventListener('resize', () => _closePopMenu(false));

// Listes déroulantes : le <select> garde ses options, sa valeur et son événement
// `change` ; seul le menu du système est remplacé.
function _openSelectMenu(select) {
  _openPopMenu(select, {
    choice: true,
    items: [...select.options].filter(o => !o.disabled).map(o => ({
      value: o.value, label: o.textContent, title: o.title, selected: o.selected,
    })),
    onPick: value => {
      if (select.value === value) return;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    },
  });
}

// Les options ont changé pendant que le menu était ouvert (le retour du focus sur
// la fenêtre relit les écrans) : on le reconstruit.
function _refreshSelectMenu(select) {
  if (_popMenu?.trigger === select) _openSelectMenu(select);
}

document.querySelectorAll('.settings-select').forEach(select => {
  select.setAttribute('aria-haspopup', 'menu');
  select.setAttribute('aria-expanded', 'false');
  select.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (_popMenu?.trigger === select) _closePopMenu(true);
    else _openSelectMenu(select);
  });
  select.addEventListener('keydown', e => {
    if (![' ', 'Enter', 'ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) return;
    e.preventDefault();
    _openSelectMenu(select);
  });
});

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
  _refreshSelectMenu(select);
}

function _renderScreenSelect(monitors) {
  const select = document.getElementById('screenSelect');
  if (!select) return;
  const saved = _savedScreen();
  _screenSelectMonitors = monitors;
  select.replaceChildren();
  const selectedIndex = monitors.indexOf(findSavedMonitor(monitors, saved));

  monitors.forEach((m, i) => {
    const label = _screenLabel(m, i);
    const primary = m.is_primary ? t('screen.primary') : '';
    const option = document.createElement('option');
    option.value = String(i);
    option.textContent = `${label}${primary}`;
    option.title = `${m.width}×${m.height} - ${t('screen.position')} ${m.x},${m.y}`;
    select.appendChild(option);
  });

  if (selectedIndex >= 0) {
    select.value = String(selectedIndex);
  } else {
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = saved
      ? t('screen.disconnected', { name: saved.label || _screenLabel(saved) })
      : t('screen.none');
    placeholder.disabled = true;
    select.prepend(placeholder);
    select.value = '';
  }
  _refreshSelectMenu(select);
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
  await apiSaveSettings({ projection_screen: saved });
  await tauriEvent.emit('projection-screen-changed', saved);
}

document.getElementById('screenSelect')?.addEventListener('change', e => {
  selectProjectionScreen(e.currentTarget.value);
});

// ─── DISPOSITION DU TEXTE PROJETÉ ───────────────────────────────────────────

const LAYOUT_SELECTS = {
  projection_align: 'projectionAlignSelect',
  projection_valign: 'projectionValignSelect',
};

function _syncLayoutSelects() {
  for (const [name, id] of Object.entries(LAYOUT_SELECTS)) {
    const select = document.getElementById(id);
    if (select) select.value = savedProjectionLayout(name);
  }
}

for (const [name, id] of Object.entries(LAYOUT_SELECTS)) {
  document.getElementById(id)?.addEventListener('change', async e => {
    const value = e.currentTarget.value;
    try { localStorage.setItem(PROJECTION_LAYOUT[name].key, value); } catch (_) {}
    await apiSaveSettings({ [name]: value });
    await tauriEvent.emit('projection-layout-changed');
  });
}

// ─── THÈMES ─────────────────────────────────────────────────────────────────

const THEME_SELECTS = {
  operator_theme: 'operatorThemeSelect',
  projection_theme: 'projectionThemeSelect',
};

function _syncThemeSelects() {
  for (const [name, id] of Object.entries(THEME_SELECTS)) {
    const select = document.getElementById(id);
    if (select) select.value = savedTheme(name);
  }
}

for (const [name, id] of Object.entries(THEME_SELECTS)) {
  document.getElementById(id)?.addEventListener('change', async e => {
    const theme = e.currentTarget.value;
    setTheme(name, theme);
    await apiSaveSettings({ [name]: theme });
    await tauriEvent.emit('theme-changed', { name, theme });
  });
}

tauriEvent.listen('theme-changed', e => {
  setTheme(e.payload.name, e.payload.theme);
  _syncThemeSelects();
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
    _renderContentLabels();
    refreshContentList();
  }
  _renderOpenLyricsImport();
  _renderBibleImport();
  _renderContentEdit();
  _renderReplaceConfirm();
  _renderAvailableUpdate();
}

document.getElementById('langSelect')?.addEventListener('change', e => {
  const lang = e.currentTarget.value;
  setLang(lang, _retranslateDynamic);
  apiSaveSettings({ language: lang });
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

// ─── MODALES : FOCUS ────────────────────────────────────────────────────────

// Modales ouvertes, la plus haute en dernier : { modal, opener }. `opener` est le
// bouton qui l'a ouverte, à qui la fermeture rend le focus. On retient le bouton
// cliqué (_actionTrigger) : sur macOS, un clic ne donne pas le focus à un bouton.
const _modalStack = [];
let _actionTrigger = null;

function _openModal(modal, focusEl, opener = _actionTrigger || document.activeElement) {
  if (!_modalStack.some(m => m.modal === modal)) _modalStack.push({ modal, opener });
  modal.hidden = false;
  focusEl?.focus();
}

function _closeModal(modal) {
  const i = _modalStack.findIndex(m => m.modal === modal);
  if (i < 0) return;
  const top = i === _modalStack.length - 1;
  const [{ opener }] = _modalStack.splice(i, 1);
  modal.hidden = true;
  if (top) opener?.focus();
}

// Un bouton désactivé pendant l'attente, ou un champ qui vient d'être masqué,
// perd le focus : on le remet dans la modale.
function _restoreModalFocus(modal, el) {
  const active = document.activeElement;
  if (!modal.hidden && !(modal.contains(active) && active.getClientRects().length)) el.focus();
}

// Boîte de fichiers du système (`null` si elle est annulée). Sur macOS, sa
// fermeture ne rend pas le focus au bouton `btn` qui l'a ouverte.
async function _systemDialog(open, btn) {
  try { return await open(); }
  catch (_) { return null; }
  finally { _restoreModalFocus(btn.closest('.content-modal'), btn); }
}

// Tab et Maj+Tab bouclent dans la modale la plus haute. Tout le parcours est
// géré ici : sur macOS, Tab saute les boutons par défaut.
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  const modal = _modalStack[_modalStack.length - 1]?.modal;
  if (!modal) return;
  e.preventDefault();
  const items = [...modal.querySelectorAll('button, input, textarea, select, a[href]')]
    .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
  items[next].focus();
});

// ─── GESTION DES CONTENUS ───────────────────────────────────────────────────

const CONTENT_KINDS = ['songbooks', 'bibles', 'pdf', 'images'];
const CONTENT_FILTERS = {
  // Recueils : la boîte d'import a son propre filtre (Verso et OpenLyrics).
  // Bibles : format Verso (.vbible, ou .json d'avant ce format) ou Zefania XML.
  bibles:    { name: 'Verso, Zefania XML', extensions: ['vbible', 'json', 'xml'] },
  pdf:       { name: 'PDF', extensions: ['pdf'] },
  images:    { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] },
};
const CONTENT_TITLE_KEY = {
  songbooks: 'settings.songbooks',
  bibles:    'settings.bibles',
  pdf:       'settings.pdfs',
  images:    'settings.images',
};
const CONTENT_ADD_KEY = {
  songbooks: 'settings.addSongbook',
  bibles:    'settings.addBible',
  pdf:       'settings.addPdfs',
  images:    'settings.addImages',
};

let _contentKind = null;
let _contentItems = []; // derniers contenus listés (voir `list_content`)

// Titre de la modale et libellé du bouton d'ajout, selon le type de contenu.
function _renderContentLabels() {
  document.getElementById('contentModalTitle').textContent = t(CONTENT_TITLE_KEY[_contentKind]);
  document.getElementById('contentAddLabel').textContent = t(CONTENT_ADD_KEY[_contentKind]);
}

function _setContentStatus(text, kind) {
  const el = document.getElementById('contentStatus');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

async function manageContent(kind) {
  if (!CONTENT_KINDS.includes(kind)) return;
  _contentKind = kind;
  _renderContentLabels();
  _setContentStatus('', '');
  _fillContentList(_contentRows('', 'list.loading'));
  _openModal(document.getElementById('contentModal'), document.getElementById('contentAddBtn'));
  await refreshContentList();
}

function closeContentManager() {
  _closePopMenu(false);
  closeReplaceConfirm();
  closeOpenLyricsImport();
  closeBibleImport();
  closeContentEdit();
  const modal = document.getElementById('contentModal');
  if (modal) _closeModal(modal);
  _contentKind = null;
}

// Liste de la modale, ou message centré (clé i18n) si elle n'a aucune ligne.
function _contentRows(rows, emptyKey) {
  return `<ul class="content-mgr-list">${rows || `<li class="content-mgr-empty">${esc(t(emptyKey))}</li>`}</ul>`;
}

// Remplit la modale. `empty` : l'utilisateur n'a encore rien ajouté, le bouton
// d'ajout se centre alors sous le message.
function _fillContentList(html, empty = false) {
  const list = document.getElementById('contentModalList');
  list.toggleAttribute('data-empty', empty);
  list.innerHTML = html;
}

async function refreshContentList() {
  _closePopMenu(false);
  if (!_contentKind) return;
  let items;
  try {
    items = _contentItems = await apiListContent(_contentKind);
  } catch (_) {
    _fillContentList(_contentRows('', 'settings.contentError'));
    return;
  }
  const songbooks = _contentKind === 'songbooks';
  const exportable = songbooks || _contentKind === 'bibles';
  const exportBtn = it => `<button class="hdr-btn content-mgr-export"
          aria-haspopup="menu" aria-expanded="false" data-export-file="${esc(it.filename)}"
          data-export-code="${esc(songbooks && it.code || '')}" data-export-label="${esc(it.label)}"
          data-label-key="settings.export">
          <span>${esc(t('settings.export'))}</span>
        </button>`;
  const editBtn = it => `<button class="hdr-btn content-mgr-edit" data-edit-file="${esc(it.filename)}">
          <span>${esc(t('edit.edit'))}</span>
        </button>`;
  // Contenu fourni avec Verso : pour seule action, la case « Afficher ».
  const officialRow = it => `
    <li class="content-mgr-item" data-file="${esc(it.filename)}">
      <span class="content-mgr-book">
        <span class="content-mgr-name">${esc(it.label)}</span>
        ${it.installed_at ? `<span class="content-mgr-date">${esc(_formatDate(songbooks ? 'settings.updatedOn' : 'settings.updatedOnBible', it.installed_at))}</span>` : ''}
      </span>
      <span class="content-mgr-actions">
        <label class="content-mgr-show">
          <input type="checkbox" data-show-file="${esc(it.filename)}"${it.visible ? ' checked' : ''}>
          <span>${esc(t('settings.show'))}</span>
        </label>
      </span>
    </li>`;
  const userRow = it => `
    <li class="content-mgr-item" data-file="${esc(it.filename)}">
      ${songbooks ? `<span class="content-mgr-book">
        <span class="content-mgr-name">${esc(it.label)}</span>
        ${it.added_at ? `<span class="content-mgr-date">${esc(_formatDate('settings.addedOn', it.added_at))}</span>` : ''}
      </span>` : `<span class="content-mgr-name">${esc(it.label)}</span>`}
      <span class="content-mgr-actions">
        ${exportable ? editBtn(it) + exportBtn(it) : ''}
        <button class="hdr-btn content-mgr-del" data-del-file="${esc(it.filename)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          <span>${esc(t('settings.delete'))}</span>
        </button>
      </span>
    </li>`;
  // PDF et images : une seule liste, tout vient de l'utilisateur.
  if (!exportable) {
    _fillContentList(_contentRows(items.map(userRow).join(''), 'settings.contentEmpty'), !items.length);
    return;
  }
  const rows = (official, row) => items.filter(it => !!it.official === official).map(row).join('');
  const yours = rows(false, userRow);
  _fillContentList(`
    <h3 class="info-h">${esc(t(songbooks ? 'settings.provided' : 'settings.providedBibles'))}</h3>
    ${_contentRows(rows(true, officialRow), 'settings.contentEmpty')}
    <h3 class="info-h content-mgr-yours">${esc(t(songbooks ? 'settings.yourSongbooks' : 'settings.yourBibles'))}</h3>
    ${_contentRows(yours, songbooks ? 'settings.noSongbooks' : 'settings.noBibles')}`, !yours);
}

// Date d'ajout ou de mise à jour, dans la langue de l'interface :
// « Ajouté le 3 mars 2026 à 18:47 » / « Added March 3, 2026 at 6:47 PM ».
function _formatDate(key, iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const text = new Intl.DateTimeFormat(currentLang(), { dateStyle: 'long', timeStyle: 'short' }).format(date);
  return t(key, { date: text });
}

// Message au singulier ou au pluriel (clé `<key>One` pour 1).
function _countMsg(key, count) {
  return count === 1 ? t(key + 'One') : t(key, { count: String(count) });
}

// `renamed` : { from, to }, codes d'un recueil ou d'une Bible modifiés.
async function _notifyContentChanged(kind, renamed = null) {
  await tauriEvent.emit('content-changed', { kind, renamed });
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
  const refused = paths.length - ok;
  if (refused && ok) {
    _setContentStatus(t('settings.partial', {
      added: _countMsg('settings.partialAdded', ok),
      refused: _countMsg('settings.partialRefused', refused),
      err: lastErr,
    }), 'error');
  } else if (refused) {
    _setContentStatus(t('settings.importError', { err: lastErr }), 'error');
  } else {
    _setContentStatus(_countMsg('settings.imported', ok), 'ok');
  }
}

async function addCurrentContent() {
  if (!_contentKind) return;
  // Recueils et Bibles : le bouton ouvre directement la boîte d'import, qui
  // porte le choix des fichiers.
  if (_contentKind === 'songbooks') { await openOpenLyricsImport(); return; }
  if (_contentKind === 'bibles') { await openBibleImport(); return; }
  const selected = await _systemDialog(() => window.__TAURI__.dialog.open({
    multiple: true,
    filters: [CONTENT_FILTERS[_contentKind]],
  }), document.getElementById('contentAddBtn'));
  if (!selected) return;
  await _importPaths(Array.isArray(selected) ? selected : [selected]);
}

// Case « Afficher » : enregistrée aussitôt ; rétablie si l'enregistrement échoue.
async function _setContentVisible(box) {
  const kind = _contentKind;
  if (!kind) return;
  const visible = box.checked;
  try {
    await apiSetContentVisible(box.dataset.showFile, visible);
  } catch (err) {
    box.checked = !visible;
    _setContentStatus(t('common.error', { err: String(err) }), 'error');
    return;
  }
  _setContentStatus('', '');
  await _notifyContentChanged(kind);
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

function _confirmMatches(input) {
  const expected = (input?.dataset.confirmWord || '').trim().toLowerCase();
  return expected !== '' && input.value.trim().toLowerCase() === expected;
}

const _contentModalList = document.getElementById('contentModalList');

_contentModalList?.addEventListener('change', e => {
  if (e.target.matches('[data-show-file]')) _setContentVisible(e.target);
});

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
  const edit = e.target.closest('.content-mgr-edit');
  if (edit) { _openContentEdit(edit); return; }
  const exp = e.target.closest('.content-mgr-export');
  if (exp && !exp.disabled) {
    if (_popMenu?.trigger === exp) _closePopMenu(true);
    else _openExportMenu(exp);
  }
});

// ─── MODIFIER LE NOM ET LE CODE ─────────────────────────────────────────────

// Recueil ou Bible de l'utilisateur en cours de modification : { kind, item, busy }.
let _contentEdit = null;

function _openContentEdit(btn) {
  const item = _contentItems.find(it => it.filename === btn.dataset.editFile);
  if (!item || !_contentKind) return;
  _contentEdit = { kind: _contentKind, item, busy: false };
  const name = document.getElementById('editName');
  name.value = item.label;
  document.getElementById('editCode').value = item.code || '';
  _setContentStatus('', '');
  _setEditStatus('');
  _renderContentEdit();
  _openModal(document.getElementById('editModal'), name, btn);
  name.select();
}

function closeContentEdit() {
  if (!_contentEdit || _contentEdit.busy) return;
  _contentEdit = null;
  _closeModal(document.getElementById('editModal'));
}

function _setEditStatus(text) {
  const el = document.getElementById('editStatus');
  el.textContent = text;
  el.className = 'settings-update-status' + (text ? ' error' : '');
}

function _renderContentEdit() {
  if (!_contentEdit) return;
  const { kind, item, busy } = _contentEdit;
  const bible = kind === 'bibles';
  const nameInput = document.getElementById('editName');
  const codeInput = document.getElementById('editCode');
  const name = nameInput.value.trim();
  const code = codeInput.value.trim();
  document.getElementById('editTitle').textContent = t(bible ? 'edit.titleBible' : 'edit.titleSongbook');
  document.getElementById('editCodeHelp').textContent = t(bible ? 'zefania.codeHelp' : 'openlyrics.codeHelp');
  // Mêmes règles que côté Rust : seul ce qui change est comparé aux autres.
  const others = _contentItems.filter(it => it.filename !== item.filename);
  const same = (a, b) => (a || '').toLowerCase() === b.toLowerCase();
  const nameTaken = !!name && name !== item.label && others.some(it => same(it.label, name));
  const codeTaken = code && code !== item.code ? others.find(it => same(it.code, code))?.code : '';
  const invalid = !!code && !/[A-Za-z0-9]/.test(code);
  nameInput.classList.toggle('error', nameTaken);
  codeInput.classList.toggle('error', !!codeTaken || invalid);
  const keys = bible ? 'zefania' : 'openlyrics';
  const msg = nameTaken && codeTaken ? t(keys + '.bothTaken')
    : codeTaken ? t(keys + '.codeTaken', { code: codeTaken })
    : nameTaken ? t(keys + '.nameTaken', { name })
    : invalid ? t('zefania.codeInvalid')
    : '';
  const errorLine = document.getElementById('editError');
  errorLine.textContent = msg;
  errorLine.hidden = !msg;
  nameInput.disabled = codeInput.disabled = busy;
  const saveBtn = document.getElementById('editSaveBtn');
  saveBtn.querySelector('span').textContent = t(busy ? 'edit.saving' : 'edit.save');
  saveBtn.disabled = busy || !!msg || !name || !code || (name === item.label && code === item.code);
  _setCloseDisabled('closeContentEdit', busy);
}

async function saveContentEdit() {
  if (!_contentEdit || document.getElementById('editSaveBtn').disabled) return;
  const { kind, item } = _contentEdit;
  const name = document.getElementById('editName').value.trim();
  const code = document.getElementById('editCode').value.trim();
  _contentEdit.busy = true;
  _setEditStatus('');
  _renderContentEdit();
  let filename;
  try {
    filename = await apiRenameContent(kind, item.filename, name, code);
  } catch (err) {
    _setEditStatus(t('edit.error', { err: String(err) }));
    return;
  } finally {
    _contentEdit.busy = false;
    _renderContentEdit();
    _restoreModalFocus(document.getElementById('editModal'), document.getElementById('editName'));
  }
  closeContentEdit();
  await refreshContentList();
  // La liste a été réécrite : le focus revient au bouton de la même ligne.
  _contentModalList.querySelector(`[data-edit-file="${CSS.escape(filename)}"]`)?.focus();
  await _notifyContentChanged(kind, { from: item.code || '', to: code });
  _setContentStatus(t(kind === 'bibles' ? 'edit.savedBible' : 'edit.savedSongbook'), 'ok');
}

document.getElementById('editModal')?.addEventListener('input', () => {
  _setEditStatus('');
  _renderContentEdit();
});

document.getElementById('editModal')?.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.closest('.ol-input')) {
    e.preventDefault();
    saveContentEdit();
  }
});

// ─── EXPORT (FORMAT VERSO, OPENLYRICS, ZEFANIA) ─────────────────────────────

const _EXPORT_MENU = {
  songbooks: [
    ['verso', 'settings.exportVersoSongs', 'settings.exportForVerso'],
    ['openlyrics', 'settings.exportOpenLyrics', 'settings.exportForOther'],
  ],
  bibles: [
    ['verso', 'settings.exportVersoBible', 'settings.exportForVerso'],
    ['zefania', 'settings.exportZefania', 'settings.exportForOther'],
  ],
};

// Accroché à la modale, et non à la liste, qui défile et le couperait.
function _openExportMenu(trigger) {
  const formats = _EXPORT_MENU[_contentKind];
  const modal = document.getElementById('contentModal');
  if (!formats || !modal) return;
  _openPopMenu(trigger, {
    parent: modal,
    items: formats.map(([value, labelKey, descKey]) => ({
      value, label: t(labelKey), desc: t(descKey),
    })),
    onPick: format => _exportContent(trigger, format),
  });
}

// Export : boîte d'enregistrement du système, puis une ligne dans le pied de
// la modale. Format Verso : un fichier .vsongs (recueil) ou .vbible (Bible).
// OpenLyrics : une archive .zip d'un fichier OpenLyrics par chant.
// Zefania : un fichier .xml pour toute la Bible.
const _EXPORT_FORMATS = {
  openlyrics: { ext: 'zip', filter: 'OpenLyrics', suffix: ' (OpenLyrics)' },
  zefania: { ext: 'xml', filter: 'Zefania XML', suffix: ' (Zefania)' },
};

async function _exportContent(btn, format) {
  const { exportFile: file, exportCode: code, exportLabel: label } = btn.dataset;
  const kind = _contentKind;
  const fmt = _EXPORT_FORMATS[format]
    || { ext: kind === 'bibles' ? 'vbible' : 'vsongs', filter: 'Verso', suffix: '' };
  const base = code && code !== label ? `${code} - ${label}` : label;
  const defaultPath = `${base}${fmt.suffix}.${fmt.ext}`.replace(/[\\/:*?"<>|]/g, ' ');
  const dest = await _systemDialog(() => window.__TAURI__.dialog.save({
    defaultPath,
    filters: [{ name: fmt.filter, extensions: [fmt.ext] }],
  }), btn);
  if (!dest) return;
  const span = btn.querySelector('span');
  btn.disabled = true;
  if (span) span.textContent = t('settings.exporting');
  _setContentStatus('', '');
  try {
    if (format === 'openlyrics') {
      const count = await apiExportOpenLyrics(file, dest);
      _setContentStatus(_countMsg('settings.exported', count), 'ok');
    } else if (format === 'zefania') {
      await apiExportZefania(file, dest);
      _setContentStatus(t('settings.exportedZefania'), 'ok');
    } else {
      await apiExportContent(kind, file, dest);
      _setContentStatus(t('settings.exportedVerso'), 'ok');
    }
  } catch (err) {
    _setContentStatus(t('settings.exportError', { err: String(err) }), 'error');
  } finally {
    btn.disabled = false;
    if (span) span.textContent = t(btn.dataset.labelKey);
    _restoreModalFocus(document.getElementById('contentModal'), btn);
  }
}

// ─── OPENLYRICS ─────────────────────────────────────────────────────────────

// Import : une seule boîte, vide à l'ouverture, ouverte par « Ajouter ». Elle
// accepte le format Verso (.vsongs, ou .json d'avant ce format) ou
// OpenLyrics (.xml, .zip), pas les deux à la fois. Un import ajoute un seul
// recueil.
// - Verso : un seul fichier, qui garde son nom et son code ; les champs Nom
//   et Code sont masqués (même règle que l'ancien « Ajouter »).
// - OpenLyrics : les champs apparaissent après le choix ; le nom d'un fichier
//   seul est proposé comme nom (`autoName`). « Ajouter » reste inactif tant
//   que le nom ou le code manque, ou qu'un recueil porte déjà ce nom ou ce
//   code. L'import crée toujours un recueil.
const _olImport = { open: false, paths: [], books: [], busy: false, autoName: '' };
const _VERSO_SONGBOOK_EXTS = ['vsongs', 'json'];

// Format des fichiers choisis : 'verso' (un seul fichier), 'openlyrics',
// 'mixed' (plusieurs fichiers dont au moins un Verso) ou '' (aucun).
function _olFormat() {
  const paths = _olImport.paths;
  if (!paths.length) return '';
  const verso = paths.filter(p => _VERSO_SONGBOOK_EXTS.includes(p.split('.').pop().toLowerCase())).length;
  return !verso ? 'openlyrics' : paths.length === 1 ? 'verso' : 'mixed';
}

async function openOpenLyricsImport() {
  const modal = document.getElementById('olImportModal');
  if (!modal) return;
  Object.assign(_olImport, { open: true, paths: [], books: [], busy: false, autoName: '' });
  document.getElementById('olName').value = '';
  document.getElementById('olCode').value = '';
  _setOlStatus('', '');
  _renderOpenLyricsImport();
  _openModal(modal, document.getElementById('olPickBtn'));
  try { _olImport.books = await apiListSongbooks(); } catch (_) { _olImport.books = []; }
  _renderOpenLyricsImport();
}

function closeOpenLyricsImport() {
  const modal = document.getElementById('olImportModal');
  if (!modal || _olImport.busy) return;
  _closeModal(modal);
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

// « Annuler » et la croix d'une boîte d'import, inactifs pendant un ajout.
function _setCloseDisabled(action, disabled) {
  document.querySelectorAll(`[data-action="${action}"]`).forEach(b => { b.disabled = disabled; });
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
  const fields = format === 'openlyrics';
  document.getElementById('olFields').hidden = !fields;
  document.getElementById('olCodeHelp').hidden = !fields;
  document.getElementById('olFromFile').hidden = !verso;
  picked.textContent = !paths.length ? t('openlyrics.nothingPicked')
    : paths.length === 1 ? paths[0].split(/[\\/]/).pop()
    : t('openlyrics.pickedMany', { count: String(paths.length) });
  picked.title = paths.length === 1 ? paths[0] : '';
  const taken = fields ? _olConflicts() : { name: false, code: '' };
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
  _setCloseDisabled('closeOpenLyricsImport', _olImport.busy);
}

async function pickOpenLyricsFiles() {
  const selected = await _systemDialog(() => window.__TAURI__.dialog.open({
    multiple: true,
    filters: [{ name: 'Verso, OpenLyrics', extensions: ['vsongs', 'json', 'xml', 'zip'] }],
  }), document.getElementById('olPickBtn'));
  if (!selected) return;
  _olImport.paths = Array.isArray(selected) ? selected : [selected];
  _setOlStatus('', '');
  const nameInput = document.getElementById('olName');
  const openlyrics = _olFormat() === 'openlyrics';
  // Un nom tapé par l'utilisateur est gardé d'un choix de fichiers à l'autre.
  const suggest = openlyrics && [_olImport.autoName, ''].includes(nameInput.value.trim());
  if (suggest) {
    const paths = _olImport.paths;
    _olImport.autoName = paths.length === 1
      ? paths[0].split(/[\\/]/).pop().replace(/\.[^.]+$/, '').trim() : '';
    nameInput.value = _olImport.autoName;
  }
  _renderOpenLyricsImport();
  if (openlyrics) nameInput.focus();
  else _restoreModalFocus(document.getElementById('olImportModal'), document.getElementById('olPickBtn'));
  if (suggest) nameInput.select();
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
    _restoreModalFocus(document.getElementById('olImportModal'), document.getElementById('olImportBtn'));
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

// Recueil au format Verso, ajouté comme par l'ancien « Ajouter ». Si un recueil
// de même code existe, rien n'est importé avant confirmation. En cas d'échec,
// l'erreur reste dans la boîte ; sinon le bilan passe dans la modale « Recueils ».
async function _runVersoSongbookImport(replace = false) {
  _olImport.busy = true;
  _setOlStatus('', '');
  _renderOpenLyricsImport();
  let existing;
  try {
    existing = await apiImportContent('songbooks', _olImport.paths[0], replace);
  } catch (err) {
    _setOlStatus(t('settings.importError', { err: String(err) }), 'error');
    return;
  } finally {
    _olImport.busy = false;
    _renderOpenLyricsImport();
    _restoreModalFocus(document.getElementById('olImportModal'), document.getElementById('olImportBtn'));
  }
  if (existing) {
    _openReplaceConfirm('songbooks', existing, () => _runVersoSongbookImport(true));
    return;
  }
  closeOpenLyricsImport();
  await refreshContentList();
  await _notifyContentChanged('songbooks');
  _setContentStatus(t(replace ? 'openlyrics.replacedOne' : 'openlyrics.addedOne'), 'ok');
}

// Confirmation avant de remplacer un recueil ou une Bible de même code, par-
// dessus la boîte d'import. Fermée sans « Remplacer », elle laisse celle-ci
// telle quelle.
let _replaceConfirm = null;

function _openReplaceConfirm(kind, existing, onConfirm) {
  _replaceConfirm = { kind, existing, onConfirm };
  _renderReplaceConfirm();
  // La fermeture rend le focus au bouton « Ajouter » de la boîte d'import.
  const importBtn = document.getElementById(kind === 'bibles' ? 'zefImportBtn' : 'olImportBtn');
  _openModal(document.getElementById('replaceModal'), document.getElementById('replaceCancelBtn'), importBtn);
}

function _renderReplaceConfirm() {
  if (!_replaceConfirm) return;
  const { kind, existing } = _replaceConfirm;
  const suffix = kind === 'bibles' ? 'Bible' : 'Songbook';
  document.getElementById('replaceTitle').textContent = t('replace.title' + suffix);
  document.getElementById('replaceText').textContent = t('replace.text' + suffix, existing);
}

function closeReplaceConfirm() {
  if (!_replaceConfirm) return;
  _replaceConfirm = null;
  _closeModal(document.getElementById('replaceModal'));
}

function confirmReplace() {
  const onConfirm = _replaceConfirm?.onConfirm;
  closeReplaceConfirm();
  onConfirm?.();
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

// Import d'une Bible : « Ajouter » ouvre la boîte, vide. « Choisir un
// fichier… » prend un seul fichier, donc une seule Bible par import.
// - Zefania XML (.xml) : la boîte est préremplie avec le nom et le code
//   proposés par le fichier. Mêmes règles que l'import OpenLyrics : nom et
//   code requis, ni l'un ni l'autre déjà pris.
// - Format Verso (.vbible, ou .json d'avant ce format) : les champs Nom et
//   Code sont masqués, la Bible garde le nom et le code de son fichier (une
//   Bible de même code est remplacée après confirmation, comme un recueil).
// `reading` : jeton de la lecture en cours d'un fichier Zefania ; fermer la boîte
// l'efface, et le résultat est alors ignoré.
const _bibleImport = { open: false, candidate: null, verso: '', bibles: [], busy: false, reading: null };
const _VERSO_BIBLE_EXTS = ['vbible', 'json'];

async function openBibleImport() {
  const modal = document.getElementById('zefImportModal');
  if (!modal) return;
  _setContentStatus('', '');
  Object.assign(_bibleImport, { open: true, candidate: null, verso: '', bibles: [], busy: false, reading: null });
  document.getElementById('zefName').value = '';
  document.getElementById('zefCode').value = '';
  _setZefStatus('', '');
  _renderBibleImport();
  _openModal(modal, document.getElementById('zefPickBtn'));
  try { _bibleImport.bibles = await apiListBibles(); } catch (_) { _bibleImport.bibles = []; }
  _renderBibleImport();
}

async function pickBibleFiles() {
  if (!_bibleImport.open || _bibleImport.busy || _bibleImport.reading) return;
  const selected = await _systemDialog(() => window.__TAURI__.dialog.open({
    multiple: false,
    filters: [CONTENT_FILTERS.bibles],
  }), document.getElementById('zefPickBtn'));
  if (!selected) return;
  const source = Array.isArray(selected) ? selected[0] : selected;
  Object.assign(_bibleImport, { candidate: null, verso: '' });
  _setZefStatus('', '');
  if (_VERSO_BIBLE_EXTS.includes(source.split('.').pop().toLowerCase())) {
    _bibleImport.verso = source;
    _renderBibleImport();
    _restoreModalFocus(document.getElementById('zefImportModal'), document.getElementById('zefPickBtn'));
    return;
  }
  const reading = _bibleImport.reading = {};
  _setZefStatus(t('zefania.reading'), '');
  _renderBibleImport();
  let candidate = null;
  let readErr = '';
  try {
    candidate = { source, ...await apiZefaniaCandidate(source) };
  } catch (err) { readErr = String(err); }
  if (_bibleImport.reading !== reading) return;
  _bibleImport.reading = null;
  _setZefStatus('', '');
  _bibleImport.candidate = candidate;
  if (candidate) {
    document.getElementById('zefName').value = candidate.name || '';
    document.getElementById('zefCode').value = candidate.code || '';
  }
  _renderBibleImport();
  if (candidate) document.getElementById(candidate.name ? 'zefCode' : 'zefName')?.focus();
  else _restoreModalFocus(document.getElementById('zefImportModal'), document.getElementById('zefPickBtn'));
  if (readErr) _setZefStatus(t('zefania.readError', { err: readErr }), 'error');
}

// Ferme la boîte ; après un import réussi, bilan dans la modale « Bibles »
// (`replaced` : une Bible de même code vient d'être remplacée).
async function _finishBibleImport(imported, replaced = false) {
  const modal = document.getElementById('zefImportModal');
  if (modal) _closeModal(modal);
  Object.assign(_bibleImport, { open: false, candidate: null, verso: '', reading: null });
  if (!imported) return;
  await refreshContentList();
  await _notifyContentChanged('bibles');
  _setContentStatus(t(replaced ? 'settings.replacedBiblesOne' : 'settings.importedBiblesOne'), 'ok');
}

function closeBibleImport() {
  if (!_bibleImport.open || _bibleImport.busy) return;
  _finishBibleImport(false);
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
  const c = _bibleImport.candidate;
  const verso = _bibleImport.verso;
  document.getElementById('zefFields').hidden = !c;
  document.getElementById('zefCodeHelp').hidden = !c;
  document.getElementById('zefFromFile').hidden = !verso;
  const picked = document.getElementById('zefPicked');
  picked.textContent = c ? c.label : verso ? verso.split(/[\\/]/).pop() : t('openlyrics.nothingPicked');
  picked.title = c ? c.source : verso;
  const nameInput = document.getElementById('zefName');
  const codeInput = document.getElementById('zefCode');
  const taken = c ? _bibleConflicts() : { name: false, code: '', invalid: false };
  nameInput.classList.toggle('error', taken.name);
  codeInput.classList.toggle('error', !!taken.code || taken.invalid);
  const msg = taken.name && taken.code ? t('zefania.bothTaken')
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
  importBtn.disabled = busy || (verso ? false : (!c || !nameInput.value.trim()
    || !codeInput.value.trim() || taken.name || !!taken.code || taken.invalid));
  document.getElementById('zefPickBtn').disabled = busy || !!_bibleImport.reading;
  _setCloseDisabled('closeBibleImport', busy);
}

async function runBibleImport(replace = false) {
  const btn = document.getElementById('zefImportBtn');
  if (!btn || btn.disabled || !_bibleImport.open) return;
  const c = _bibleImport.candidate;
  const verso = _bibleImport.verso;
  if (!c && !verso) return;
  const name = document.getElementById('zefName').value.trim();
  const code = document.getElementById('zefCode').value.trim();
  _bibleImport.busy = true;
  _setZefStatus('', '');
  _renderBibleImport();
  let existing = null;
  try {
    if (verso) existing = await apiImportContent('bibles', verso, replace);
    else await apiImportZefania(c.source, name, code);
  } catch (err) {
    _setZefStatus(t('openlyrics.importError', { err: String(err) }), 'error');
    return;
  } finally {
    _bibleImport.busy = false;
    _renderBibleImport();
    _restoreModalFocus(document.getElementById('zefImportModal'), document.getElementById('zefImportBtn'));
  }
  if (existing) {
    _openReplaceConfirm('bibles', existing, () => runBibleImport(true));
    return;
  }
  await _finishBibleImport(true, replace);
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

// ─── Signaler un problème / Suggérer une idée ───────────────────────────────
// Boîte ouverte depuis « À propos ». Le message, la version, le système et les
// pièces jointes partent vers le script du site (apiSendFeedback), qui les
// transmet par e-mail. L'adresse saisie est gardée d'une ouverture à l'autre
// pour ne pas la retaper. Les fichiers se joignent par le bouton, en les
// déposant sur la boîte ou en collant une capture d'écran copiée.
const _feedback = { open: false, kind: 'bug', prefill: '', files: [], pending: 0, busy: false, sent: false, closeTimer: 0, nextId: 1, dragDepth: 0 };
const _FEEDBACK_MAX_FILES = 5;
const _FEEDBACK_MAX_FILE_BYTES = 10 * 1024 * 1024;
const _FEEDBACK_MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const _FEEDBACK_SHOT_MAX_SIDE = 1920;
const _FEEDBACK_SHOT_KEEP_BYTES = 1024 * 1024;
// Mêmes extensions que website/feedback.php.
const _FEEDBACK_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'pdf', 'txt', 'log', 'xml', 'json', 'vsongs', 'vbible', 'zip'];
const _FEEDBACK_IMAGE_TYPES = /^image\/(png|jpeg|webp)$/;
const _ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
const _ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';

function _feedbackPlatform() {
  const ua = navigator.platform || navigator.userAgent || '';
  if (/Mac/i.test(ua)) return 'macOS';
  if (/Win/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return '?';
}

function _feedbackVersion() {
  const text = document.getElementById('aboutVersion')?.textContent?.trim();
  return text && text !== '-' ? text : '?';
}

function _setFeedbackStatus(text, kind) {
  const el = document.getElementById('fbStatus');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

function _setFeedbackAttachError(text) {
  const el = document.getElementById('fbAttachError');
  if (!el) return;
  el.textContent = text || '';
  el.hidden = !text;
}

// Nom court pour les messages : le début et l'extension restent lisibles.
function _feedbackShortName(name) {
  if (name.length <= 24) return name;
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 && name.length - dot <= 8 ? name.slice(dot) : '';
  return name.slice(0, 23 - ext.length) + '…' + ext;
}

function _feedbackExt(file) {
  const m = /\.([a-z0-9]+)$/i.exec(file.name || '');
  if (m) return m[1].toLowerCase();
  // Capture collée sans nom de fichier : on se fie au type.
  return { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[file.type] || '';
}

function _renderFeedback() {
  const message = document.getElementById('fbMessage');
  const send = document.getElementById('fbSendBtn');
  if (!message || !send) return;
  const locked = _feedback.busy || _feedback.sent;
  // La référence préremplie ne suffit pas : il faut décrire l'erreur.
  const text = message.value.trim();
  send.disabled = locked || _feedback.pending > 0 || !text || text === _feedback.prefill.trim();
  message.disabled = locked;
  document.getElementById('fbEmail').disabled = locked;
  document.getElementById('fbAttachBtn').disabled = locked;

  const tiles = document.getElementById('fbTiles');
  const count = _feedback.files.length + _feedback.pending;
  document.getElementById('fbAttachEmpty').hidden = count > 0;
  tiles.hidden = count === 0;
  tiles.replaceChildren();
  for (const item of _feedback.files) {
    const li = document.createElement('li');
    li.className = 'fb-tile';
    li.title = item.file.name;
    if (item.url) {
      const img = document.createElement('img');
      img.src = item.url;
      img.alt = '';
      li.append(img);
    } else {
      const ext = document.createElement('span');
      ext.className = 'fb-tile-ext';
      ext.textContent = item.ext.toUpperCase();
      li.append(ext);
    }
    const remove = document.createElement('button');
    remove.className = 'fb-tile-remove';
    remove.dataset.action = 'removeFeedbackFile';
    remove.dataset.arg = String(item.id);
    remove.disabled = locked;
    const label = t('feedback.remove', { name: item.file.name });
    remove.title = label;
    remove.setAttribute('aria-label', label);
    remove.innerHTML = _ICON_X;
    li.append(remove);
    tiles.append(li);
  }
  for (let i = 0; i < _feedback.pending; i++) {
    const li = document.createElement('li');
    li.className = 'fb-tile fb-tile-pending';
    li.setAttribute('aria-hidden', 'true');
    tiles.append(li);
  }
  if (count > 0 && count < _FEEDBACK_MAX_FILES) {
    const li = document.createElement('li');
    const add = document.createElement('button');
    add.className = 'fb-tile fb-tile-add';
    add.id = 'fbAddTile';
    add.dataset.action = 'pickFeedbackFiles';
    add.disabled = locked;
    add.title = t('feedback.addMore');
    add.setAttribute('aria-label', t('feedback.addMore'));
    add.innerHTML = _ICON_PLUS;
    li.append(add);
    tiles.append(li);
  }
}

function openFeedback(kind) {
  const modal = document.getElementById('feedbackModal');
  if (!modal || _feedback.open) return;
  clearTimeout(_feedback.closeTimer);
  Object.assign(_feedback, { open: true, kind: kind === 'idea' ? 'idea' : 'bug', files: [], pending: 0, busy: false, sent: false, dragDepth: 0 });
  const idea = _feedback.kind === 'idea';
  const title = document.getElementById('feedbackTitle');
  title.dataset.i18n = idea ? 'feedback.titleIdea' : 'feedback.titleBug';
  title.textContent = t(title.dataset.i18n);
  const message = document.getElementById('fbMessage');
  message.dataset.i18nPlaceholder = idea ? 'feedback.placeholderIdea' : 'feedback.placeholderBug';
  message.placeholder = t(message.dataset.i18nPlaceholder);
  message.value = _feedback.prefill = '';
  document.getElementById('fbEmail').classList.remove('error');
  document.getElementById('fbWebsite').value = '';
  document.getElementById('fbFile').value = '';
  _setFeedbackStatus('', '');
  _setFeedbackAttachError('');
  _renderFeedback();
  _openModal(modal, message);
}

// « Signaler une erreur » sur un chant fourni avec Verso : la fenêtre
// opérateur a laissé sa référence côté Rust, on ouvre le formulaire avec elle.
// Un brouillon déjà commencé est gardé, et la référence s'y ajoute.
async function _openPendingSongFeedback() {
  if (UTILITY_MODE !== 'about') return;
  let reference = null;
  try { reference = await apiTakeSongFeedback(); } catch (_) {}
  if (!reference || _feedback.busy) return;
  if (_feedback.sent) _closeFeedbackNow();
  openFeedback('bug');
  const message = document.getElementById('fbMessage');
  const draft = message.value === _feedback.prefill ? '' : message.value.trimEnd() + '\n\n';
  const prefill = `${reference}\n`;
  message.value = draft + prefill;
  _feedback.prefill = draft ? '' : prefill;
  _renderFeedback();
  message.focus();
  message.setSelectionRange(message.value.length, message.value.length);
}

function _closeFeedbackNow() {
  const modal = document.getElementById('feedbackModal');
  clearTimeout(_feedback.closeTimer);
  if (modal) _closeModal(modal);
  for (const item of _feedback.files) if (item.url) URL.revokeObjectURL(item.url);
  modal?.querySelector('.content-modal-dialog')?.classList.remove('fb-drop');
  Object.assign(_feedback, { open: false, files: [], pending: 0, busy: false, sent: false, dragDepth: 0 });
}

function closeFeedback() {
  if (!_feedback.open || _feedback.busy) return;
  _closeFeedbackNow();
}

function pickFeedbackFiles() {
  if (!_feedback.open || _feedback.busy || _feedback.sent) return;
  document.getElementById('fbFile')?.click();
}

function removeFeedbackFile(id) {
  if (_feedback.busy || _feedback.sent) return;
  const index = _feedback.files.findIndex(item => String(item.id) === String(id));
  if (index < 0) return;
  const [item] = _feedback.files.splice(index, 1);
  if (item.url) URL.revokeObjectURL(item.url);
  _setFeedbackAttachError('');
  _renderFeedback();
  // Le focus reste dans la rangée : vignette suivante, sinon « + » ou bouton.
  const removes = document.querySelectorAll('#fbTiles .fb-tile-remove');
  (removes[Math.min(index, removes.length - 1)] || document.getElementById('fbAddTile')
    || document.getElementById('fbAttachBtn'))?.focus();
}

// Une capture Retina pèse vite plusieurs Mo : au-delà de 1 Mo ou de 1920 px
// de côté, on la réduit et on la réencode en JPEG avant l'envoi.
async function _shrinkFeedbackImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode'));
      el.src = url;
    });
    const scale = Math.min(1, _FEEDBACK_SHOT_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size <= _FEEDBACK_SHOT_KEEP_BYTES) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) throw new Error('encode');
    const base = (file.name || '').replace(/\.[^.]+$/, '') || 'capture';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Ajoute des fichiers venus du bouton, d'un dépôt ou d'un collage. Les
// fichiers refusés sont signalés sous la rangée ; les autres sont gardés.
async function _addFeedbackFiles(list) {
  if (!_feedback.open || _feedback.busy || _feedback.sent) return;
  const incoming = [...list];
  if (!incoming.length) return;
  _setFeedbackAttachError('');
  let error = '';
  for (const file of incoming) {
    if (_feedback.files.length + _feedback.pending >= _FEEDBACK_MAX_FILES) {
      error = t('feedback.errorCount', { max: _FEEDBACK_MAX_FILES });
      break;
    }
    const ext = _feedbackExt(file);
    const name = _feedbackShortName(file.name || ext);
    if (!_FEEDBACK_EXTS.includes(ext)) { error = t('feedback.errorType', { name }); continue; }
    const image = _FEEDBACK_IMAGE_TYPES.test(file.type);
    _feedback.pending++;
    _renderFeedback();
    let ready = file;
    try {
      if (image) ready = await _shrinkFeedbackImage(file);
    } catch (_) {
      ready = null;
    }
    _feedback.pending--;
    if (!_feedback.open) return;
    const total = _feedback.files.reduce((sum, item) => sum + item.file.size, 0);
    if (!ready) error = t('feedback.errorType', { name });
    else if (ready.size > _FEEDBACK_MAX_FILE_BYTES) error = t('feedback.errorSize', { name });
    else if (total + ready.size > _FEEDBACK_MAX_TOTAL_BYTES) error = t('feedback.errorTotal');
    else {
      _feedback.files.push({
        id: _feedback.nextId++,
        file: ready,
        ext: _feedbackExt(ready),
        url: image ? URL.createObjectURL(ready) : '',
      });
    }
    _renderFeedback();
  }
  _setFeedbackAttachError(error);
  _renderFeedback();
}

document.getElementById('fbFile')?.addEventListener('change', e => {
  const files = [...(e.target.files || [])];
  e.target.value = '';
  _addFeedbackFiles(files);
});

// Glisser-déposer : la fenêtre « À propos » laisse les dépôts à la page (voir
// lib.rs). Hors de la boîte, un dépôt ne doit pas ouvrir le fichier à la
// place de l'interface.
const _hasDraggedFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
if (UTILITY_MODE === 'about') {
  document.addEventListener('dragover', e => { if (_hasDraggedFiles(e)) e.preventDefault(); });
  document.addEventListener('drop', e => { if (_hasDraggedFiles(e)) e.preventDefault(); });
}
const _feedbackDialog = document.querySelector('#feedbackModal .content-modal-dialog');
_feedbackDialog?.addEventListener('dragenter', e => {
  if (!_hasDraggedFiles(e) || !_feedback.open || _feedback.busy || _feedback.sent) return;
  e.preventDefault();
  _feedback.dragDepth++;
  _feedbackDialog.classList.add('fb-drop');
});
_feedbackDialog?.addEventListener('dragover', e => {
  if (!_hasDraggedFiles(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = _feedback.open && !_feedback.busy && !_feedback.sent ? 'copy' : 'none';
});
_feedbackDialog?.addEventListener('dragleave', e => {
  if (!_hasDraggedFiles(e)) return;
  _feedback.dragDepth = Math.max(0, _feedback.dragDepth - 1);
  if (!_feedback.dragDepth) _feedbackDialog.classList.remove('fb-drop');
});
_feedbackDialog?.addEventListener('drop', e => {
  if (!_hasDraggedFiles(e)) return;
  e.preventDefault();
  _feedback.dragDepth = 0;
  _feedbackDialog.classList.remove('fb-drop');
  _addFeedbackFiles(e.dataTransfer.files);
});
// Capture copiée (Cmd Ctrl Maj 4 sur Mac, Win Maj S sur Windows) puis collée.
_feedbackDialog?.addEventListener('paste', e => {
  const files = e.clipboardData?.files;
  if (!files?.length) return;
  e.preventDefault();
  _addFeedbackFiles(files);
});

document.getElementById('fbMessage')?.addEventListener('input', _renderFeedback);
document.getElementById('fbEmail')?.addEventListener('input', e => e.target.classList.remove('error'));

async function sendFeedback() {
  const message = document.getElementById('fbMessage');
  if (!_feedback.open || _feedback.busy || _feedback.pending || _feedback.sent || !message?.value.trim()) return;
  const email = document.getElementById('fbEmail');
  if (email.value.trim() && !email.checkValidity()) {
    email.classList.add('error');
    _setFeedbackStatus(t('feedback.errorEmail'), 'error');
    email.focus();
    return;
  }
  const form = new FormData();
  form.append('kind', _feedback.kind);
  form.append('message', message.value);
  form.append('email', email.value.trim());
  form.append('version', _feedbackVersion());
  form.append('platform', _feedbackPlatform());
  form.append('lang', currentLang());
  form.append('website', document.getElementById('fbWebsite').value);
  for (const item of _feedback.files) form.append('attachments[]', item.file, item.file.name);

  _feedback.busy = true;
  _setFeedbackStatus(t('feedback.sending'), '');
  _renderFeedback();
  const error = await apiSendFeedback(form);
  _feedback.busy = false;
  if (!_feedback.open) return;
  if (error) {
    const key = { network: 'feedback.errorNetwork', rate: 'feedback.errorRate', email: 'feedback.errorEmail',
      attach: 'feedback.errorAttach' }[error] || 'feedback.errorServer';
    if (error === 'email') email.classList.add('error');
    _setFeedbackStatus(t(key), 'error');
    _renderFeedback();
    return;
  }
  _feedback.sent = true;
  _setFeedbackStatus(t('feedback.sent'), 'ok');
  _renderFeedback();
  _feedback.closeTimer = setTimeout(_closeFeedbackNow, 2500);
}

document.getElementById('fbMessage')?.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    sendFeedback();
  }
});

// Ne ferme une modale que si le clic a commencé ET fini sur le fond : un
// glisser depuis l'intérieur (sélection de texte…) relâché dehors ne compte pas.
let _backdropPressTarget = null;
document.addEventListener('mousedown', e => { _backdropPressTarget = e.target; }, true);

document.addEventListener('click', e => {
  if (e.target !== _backdropPressTarget) return;
  if (e.target.id === 'replaceModal') closeReplaceConfirm();
  else if (e.target.id === 'olImportModal') closeOpenLyricsImport();
  else if (e.target.id === 'zefImportModal') closeBibleImport();
  else if (e.target.id === 'editModal') closeContentEdit();
  else if (e.target.id === 'feedbackModal') closeFeedback();
  else if (e.target.id === 'contentModal') closeContentManager();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (_popMenu) {
    e.preventDefault();
    e.stopImmediatePropagation();
    _closePopMenu(true);
    return;
  }
  const importModal = document.getElementById('olImportModal');
  const bibleModal = document.getElementById('zefImportModal');
  const modal = document.getElementById('contentModal');
  const feedbackModal = document.getElementById('feedbackModal');
  if (feedbackModal && !feedbackModal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeFeedback();
  } else if (_replaceConfirm) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeReplaceConfirm();
  } else if (importModal && !importModal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeOpenLyricsImport();
  } else if (bibleModal && !bibleModal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeBibleImport();
  } else if (_contentEdit) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeContentEdit();
  } else if (modal && !modal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeContentManager();
  }
});

// ─── MISES À JOUR ───────────────────────────────────────────────────────────

let _pendingUpdate = null;
let _updateChecked = false;

// La clé reste sur l'élément : applyI18n retraduit le statut quand la langue change.
function _setSettingsUpdateStatus(key, kind) {
  const el = document.getElementById('settingsUpdateStatus');
  if (!el) return;
  el.dataset.i18n = key;
  el.textContent = t(key);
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
  _setSettingsUpdateStatus('update.available', 'available');
}

async function checkUpdate(silent = false) {
  _updateChecked = true;
  if (!silent) {
    _setUpdateControlsDisabled(true);
    _setSettingsUpdateStatus('update.checking');
    const link = document.getElementById('aboutUpdateLink');
    if (link) link.textContent = t('update.checking');
  }
  let update;
  try {
    update = await apiCheckUpdate();
  } catch (err) {
    console.warn('Update check failed:', err);
    if (!silent) {
      _setSettingsUpdateStatus('update.checkFailed', 'error');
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
    _setSettingsUpdateStatus('update.upToDate', 'ok');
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
  _setSettingsUpdateStatus('update.installing');
  try {
    await apiInstallUpdate(_pendingUpdate);
  } catch (_) {
    if (btn) btn.disabled = false;
    if (link) {
      link.textContent = t('update.installRetry');
      link.disabled = false;
    }
    _setSettingsUpdateStatus('update.installFailed', 'error');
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
    _syncLayoutSelects();
    applySavedThemes();
    _syncThemeSelects();
    if (UTILITY_MODE === 'settings') await refreshScreenSelect();
    if ((UTILITY_MODE === 'settings' || UTILITY_MODE === 'about') && !_updateChecked) {
      checkUpdate(true);
    }
  })().finally(() => { _preparePromise = null; });
  return _preparePromise;
}

tauriEvent.listen('utility-opened', e => {
  if (e.payload !== UTILITY_MODE) return;
  prepareForOpen();
  _openPendingSongFeedback();
});
window.addEventListener('focus', () => {
  prepareForOpen();
  _openPendingSongFeedback();
});

tauriEvent.listen('utility-closing', e => {
  if (e.payload !== UTILITY_MODE) return;
  _closePopMenu(false);
  closeContentManager();
  closeFeedback();
});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = window[el.dataset.action];
  if (typeof fn !== 'function') return;
  _actionTrigger = el;
  try {
    if (el.dataset.arg !== undefined) fn(el.dataset.arg);
    else fn();
  } finally { _actionTrigger = null; }
});

(async function initializeUtility() {
  _syncLanguageSelect();
  _syncLayoutSelects();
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
    if (visible) {
      prepareForOpen();
      _openPendingSongFeedback();
    }
  } catch (_) {}
})();
