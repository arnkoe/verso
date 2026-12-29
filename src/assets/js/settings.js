/**
 * settings.js - Réglages : modale à rubriques de la fenêtre opérateur (langue,
 * thèmes, dossier Verso, mises à jour, projection et contenus).
 *
 * Chargé avant operator.js, dont il n'utilise les fonctions qu'une fois la page
 * prête. openSettings() est le seul point d'entrée.
 */

// Rubriques et clé de leur titre, dans l'ordre de la sidebar.
const SETTINGS_SECTIONS = {
  general:    'settings.general',
  projection: 'settings.projectionTitle',
  songbooks:  'settings.songbooks',
  bibles:     'settings.bibles',
  pdf:        'settings.pdfs',
  images:     'settings.images',
};

/** Ouvre les Réglages sur une rubrique (Général par défaut). Déjà ouverts, ils
 *  ne changent de rubrique que si elle est demandée et qu'aucune boîte ne les
 *  recouvre. */
function openSettings(section) {
  const modal = document.getElementById('settingsModal');
  if (!modal.hidden) {
    if (section && _topModal().modal === modal) showSettingsSection(section);
    return;
  }
  if (!_makeRoomForModal()) return;
  _syncLanguageSelect();
  _syncThemeSelects();
  _syncLayoutSelects();
  showSettingsSection(section);
  _openModal(modal, document.getElementById('settingsDialog'), closeSettings);
  // Aucun résultat encore : la vérification du lancement a échoué (hors ligne).
  if (!document.getElementById('settingsUpdateStatus').dataset.i18n) checkUpdate(true);
}

function closeSettings() {
  _closePopMenu(false);
  _contentKind = null;
  _closeModal(document.getElementById('settingsModal'));
}

function showSettingsSection(name) {
  const section = Object.hasOwn(SETTINGS_SECTIONS, name) ? name : 'general';
  const content = Object.hasOwn(CONTENT_ADD_KEY, section);
  _closePopMenu(false);
  document.querySelectorAll('.settings-nav-item').forEach(item => {
    const active = item.dataset.arg === section;
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  _setI18n('settingsPaneTitle', SETTINGS_SECTIONS[section]);
  document.getElementById('settingsGeneral').hidden = section !== 'general';
  document.getElementById('settingsProjection').hidden = section !== 'projection';
  document.getElementById('settingsContent').hidden = !content;
  document.getElementById('settingsBody').scrollTop = 0;
  _contentKind = content ? section : null;
  _setContentStatus('', '');
  if (section === 'projection') {
    _renderSavedScreen(_savedScreen());
    refreshScreenSelect();
  } else if (content) {
    _setI18n('contentAddLabel', CONTENT_ADD_KEY[section]);
    _fillContentList(_contentRows('', 'list.loading'));
    refreshContentList();
  }
}

// La clé reste sur l'élément : applyI18n le retraduit quand la langue change.
function _setI18n(id, key) {
  const el = document.getElementById(id);
  el.dataset.i18n = key;
  el.textContent = t(key);
}

// Menu « Réglages… » (voir lib.rs).
tauriEvent.listen('open-settings', () => openSettings());

// Un écran a pu être branché entre-temps.
window.addEventListener('focus', () => {
  if (modalOpen() && !document.getElementById('settingsProjection').hidden) refreshScreenSelect();
});

apiAppVersion()
  .then(version => { document.getElementById('settingsVersion').textContent = version; })
  .catch(() => {});

// « Finder » sur macOS, « explorateur » sur Windows : les clés sont remplacées
// avant le premier applyI18n() (operator.js).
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
  // Ce clic ferme le menu, pas en plus la modale s'il tombe sur le voile.
  _backdropPressTarget = null;
}, true);
// Échap ferme le menu avant la modale qui le porte.
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !_popMenu) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  _closePopMenu(true);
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

// _savedScreen, _screenLabel et _saveScreen : voir operator.js.
let _screenSelectMonitors = [];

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
  try {
    _renderScreenSelect(await apiListMonitors());
  } catch (_) {
    _screenSelectMonitors = [];
    _renderSavedScreen(_savedScreen());
  }
}

function selectProjectionScreen(index) {
  const i = Number(index);
  const monitor = _screenSelectMonitors[i];
  if (!monitor) return;
  _saveScreen({ ...monitor, label: _screenLabel(monitor, i) });
}

document.getElementById('screenSelect')?.addEventListener('change', e => {
  selectProjectionScreen(e.currentTarget.value);
});

// ─── DISPOSITION ET POLICE DU TEXTE PROJETÉ ─────────────────────────────────

const LAYOUT_SELECTS = {
  projection_align: 'projectionAlignSelect',
  projection_valign: 'projectionValignSelect',
  projection_font: 'projectionFontSelect',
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
    applyProjectionLayout();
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

// ─── LANGUE ─────────────────────────────────────────────────────────────────

function _syncLanguageSelect() {
  const select = document.getElementById('langSelect');
  if (select) select.value = currentLang();
}

document.getElementById('langSelect')?.addEventListener('change', e => {
  const lang = e.currentTarget.value;
  setLang(lang, _retranslateDynamic);
  apiSaveSettings({ language: lang });
  apiSetMenuLanguage(lang).catch(() => {});
});

// Boîte de fichiers du système (`null` si elle est annulée). Sur macOS, sa
// fermeture ne rend pas le focus au bouton `btn` qui l'a ouverte.
async function _systemDialog(open, btn) {
  try { return await open(); }
  catch (_) { return null; }
  finally { _restoreModalFocus(btn.closest('.content-modal'), btn); }
}

// « Annuler » et la croix d'une boîte, inactifs pendant un enregistrement.
function _setCloseDisabled(action, disabled) {
  document.querySelectorAll(`[data-action="${action}"]`).forEach(b => { b.disabled = disabled; });
}

// ─── GESTION DES CONTENUS ───────────────────────────────────────────────────

// Mêmes extensions que storage::content_kind côté Rust. Recueils et Bibles : voir
// CONTENT_IMPORTS (content-import.js).
const MEDIA_FILTERS = {
  pdf:       { name: 'PDF', extensions: ['pdf'] },
  images:    { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] },
};
const CONTENT_ADD_KEY = {
  songbooks: 'settings.addSongbook',
  bibles:    'settings.addBible',
  pdf:       'settings.addPdfs',
  images:    'settings.addImages',
};

let _contentKind = null; // rubrique de contenus affichée, ou null
let _contentItems = []; // derniers contenus listés (voir `list_content`)

// Message au pied du volet. `contentKind` : type concerné par une opération qui a
// pu durer ; le message est abandonné si une autre rubrique est affichée.
function _setContentStatus(text, kind, contentKind = _contentKind) {
  if (contentKind !== _contentKind) return;
  const el = document.getElementById('contentStatus');
  el.textContent = text || '';
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

// Liste du volet, ou message centré (clé i18n) si elle n'a aucune ligne.
function _contentRows(rows, emptyKey) {
  return `<ul class="content-mgr-list">${rows || `<li class="content-mgr-empty">${esc(t(emptyKey))}</li>`}</ul>`;
}

// Remplit le volet. `empty` : l'utilisateur n'a encore rien ajouté, le bouton
// d'ajout se centre alors sous le message.
function _fillContentList(html, empty = false) {
  const list = document.getElementById('settingsContentList');
  list.toggleAttribute('data-empty', empty);
  list.innerHTML = html;
}

async function refreshContentList() {
  _closePopMenu(false);
  const kind = _contentKind;
  if (!kind) return;
  let items;
  try { items = await apiListContent(kind); }
  catch (_) { items = null; }
  if (kind !== _contentKind) return; // rubrique quittée entre-temps
  if (!items) {
    _fillContentList(_contentRows('', 'settings.contentError'));
    return;
  }
  _contentItems = items;
  const songbooks = kind === 'songbooks';
  const exportable = songbooks || kind === 'bibles';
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
    applyContentChange(kind);
  }
  const refused = paths.length - ok;
  if (refused && ok) {
    _setContentStatus(t('settings.partial', {
      added: _countMsg('settings.partialAdded', ok),
      refused: _countMsg('settings.partialRefused', refused),
      err: lastErr,
    }), 'error', kind);
  } else if (refused) {
    _setContentStatus(t('settings.importError', { err: lastErr }), 'error', kind);
  } else {
    _setContentStatus(_countMsg('settings.imported', ok), 'ok', kind);
  }
}

async function addCurrentContent() {
  if (!_contentKind) return;
  // Recueils et Bibles : le bouton ouvre directement la boîte d'import, qui
  // porte le choix des fichiers.
  if (CONTENT_IMPORTS[_contentKind]) { openContentImport(_contentKind); return; }
  const selected = await _systemDialog(() => window.__TAURI__.dialog.open({
    multiple: true,
    filters: [MEDIA_FILTERS[_contentKind]],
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
    _setContentStatus(t('common.error', { err: String(err) }), 'error', kind);
    return;
  }
  _setContentStatus('', '', kind);
  applyContentChange(kind);
}

async function _deleteContent(filename) {
  const kind = _contentKind;
  if (!kind) return;
  try {
    await apiDeleteContent(kind, filename);
  } catch (err) {
    _setContentStatus(t('settings.deleteError', { err: String(err) }), 'error', kind);
    return;
  }
  await refreshContentList();
  applyContentChange(kind);
  _setContentStatus('', '', kind);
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

const _contentList = document.getElementById('settingsContentList');

_contentList.addEventListener('change', e => {
  if (e.target.matches('[data-show-file]')) _setContentVisible(e.target);
});

_contentList.addEventListener('click', e => {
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
  _openModal(document.getElementById('editModal'), name, closeContentEdit, btn);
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

// Vérifie le nom et le code saisis, avec les mêmes règles que côté Rust : ni l'un
// ni l'autre déjà pris parmi `others` (sans casse), et un code qui contient une
// lettre ou un chiffre ASCII. Marque les champs fautifs, remplit la ligne d'erreur
// et renvoie son texte. Ce qui est resté comme dans `current` est accepté.
function _checkNameAndCode(kind, others, nameInput, codeInput, errorLine, current = {}) {
  const name = nameInput.value.trim();
  const code = codeInput.value.trim();
  const same = (a, b) => (a || '').toLowerCase() === b.toLowerCase();
  const nameTaken = !!name && name !== current.label && others.some(it => same(it.label, name));
  const codeTaken = code && code !== current.code ? others.find(it => same(it.code, code))?.code : '';
  const invalid = !!code && !/[A-Za-z0-9]/.test(code);
  nameInput.classList.toggle('error', nameTaken);
  codeInput.classList.toggle('error', !!codeTaken || invalid);
  const keys = CONTENT_IMPORTS[kind].keys;
  const msg = nameTaken && codeTaken ? t(keys + '.bothTaken')
    : codeTaken ? t(keys + '.codeTaken', { code: codeTaken })
    : nameTaken ? t(keys + '.nameTaken', { name })
    : invalid ? t('import.codeInvalid')
    : '';
  errorLine.textContent = msg;
  errorLine.hidden = !msg;
  return msg;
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
  document.getElementById('editCodeHelp').textContent = t(CONTENT_IMPORTS[kind].keys + '.codeHelp');
  // Seul ce qui change est comparé aux autres.
  const others = _contentItems.filter(it => it.filename !== item.filename);
  const msg = _checkNameAndCode(kind, others, nameInput, codeInput, document.getElementById('editError'), item);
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
  _contentList.querySelector(`[data-edit-file="${CSS.escape(filename)}"]`)?.focus();
  applyContentChange(kind, { from: item.code || '', to: code });
  _setContentStatus(t(kind === 'bibles' ? 'edit.savedBible' : 'edit.savedSongbook'), 'ok', kind);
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
  const modal = document.getElementById('settingsModal');
  if (!formats) return;
  _openPopMenu(trigger, {
    parent: modal,
    items: formats.map(([value, labelKey, descKey]) => ({
      value, label: t(labelKey), desc: t(descKey),
    })),
    onPick: format => _exportContent(trigger, format),
  });
}

// Export : boîte d'enregistrement du système, puis une ligne dans le pied du
// volet. Format Verso : un fichier .vsongs (recueil) ou .vbible (Bible).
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
      _setContentStatus(_countMsg('settings.exported', count), 'ok', kind);
    } else if (format === 'zefania') {
      await apiExportZefania(file, dest);
      _setContentStatus(t('settings.exportedZefania'), 'ok', kind);
    } else {
      await apiExportContent(kind, file, dest);
      _setContentStatus(t('settings.exportedVerso'), 'ok', kind);
    }
  } catch (err) {
    _setContentStatus(t('settings.exportError', { err: String(err) }), 'error', kind);
  } finally {
    btn.disabled = false;
    if (span) span.textContent = t(btn.dataset.labelKey);
    _restoreModalFocus(document.getElementById('settingsModal'), btn);
  }
}

// ─── CONFIRMATION DE SUPPRESSION ────────────────────────────────────────────

_contentList.addEventListener('input', e => {
  const input = e.target.closest('.content-mgr-confirm-input');
  if (!input) return;
  const btn = input.closest('.content-mgr-confirm')?.querySelector('[data-confirm="delete"]');
  if (btn) btn.disabled = !_confirmMatches(input);
});

_contentList.addEventListener('keydown', e => {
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

async function openVersoDir() {
  try { await apiRevealVersoDir(); } catch (_) {}
}
