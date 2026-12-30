/**
 * content-manager.js - rubriques de contenus des Réglages : liste, ajout, masquage,
 * nom et code, export et suppression.
 *
 * Chargé après settings.js.
 */

// ─── GESTION DES CONTENUS ───────────────────────────────────────────────────

// Mêmes extensions que storage::content_exts côté Rust. Recueils et Bibles : voir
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

// Boîte de fichiers du système (`null` si elle est annulée, ou si une autre est déjà
// ouverte : double clic). Sur macOS, sa fermeture ne rend pas le focus au bouton
// `btn` qui l'a ouverte.
let _systemDialogOpen = false;
async function _systemDialog(open, btn) {
  if (_systemDialogOpen) return null;
  _systemDialogOpen = true;
  // Retenue avant l'attente : le bouton peut avoir quitté la page entre-temps.
  const modal = btn.closest('.content-modal');
  try { return await open(); }
  catch (_) { return null; }
  finally {
    _systemDialogOpen = false;
    _restoreModalFocus(modal, btn);
  }
}

// « Annuler » et la croix d'une boîte, inactifs pendant un enregistrement.
function _setCloseDisabled(action, disabled) {
  document.querySelectorAll(`[data-action="${action}"]`).forEach(b => { b.disabled = disabled; });
}

let _contentKind = null; // rubrique de contenus affichée, ou null
let _contentItems = []; // contenus de cette rubrique (voir `list_content`), vide avant leur lecture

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

async function _importPaths(kind, paths) {
  if (!paths.length) return;
  let ok = 0;
  let lastErr = '';
  for (const path of paths) {
    try { await apiImportContent(kind, path); ok++; }
    catch (err) { lastErr = String(err); }
  }
  if (ok) {
    if (kind === _contentKind) await refreshContentList();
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
  const kind = _contentKind;
  if (!kind) return;
  // Recueils et Bibles : le bouton ouvre directement la boîte d'import, qui
  // porte le choix des fichiers.
  if (CONTENT_IMPORTS[kind]) { openContentImport(kind); return; }
  const selected = await _systemDialog(() => window.__TAURI__.dialog.open({
    multiple: true,
    filters: [MEDIA_FILTERS[kind]],
  }), document.getElementById('contentAddBtn'));
  if (!selected) return;
  await _importPaths(kind, Array.isArray(selected) ? selected : [selected]);
}

// Case « Afficher » : enregistrée aussitôt ; si l'enregistrement échoue, elle reprend
// la dernière valeur enregistrée, même après plusieurs clics rapides.
async function _setContentVisible(box) {
  const kind = _contentKind;
  if (!kind) return;
  const visible = box.checked;
  const item = _contentItems.find(it => it.filename === box.dataset.showFile);
  try {
    await apiSetContentVisible(box.dataset.showFile, visible);
  } catch (err) {
    box.checked = item.visible;
    _setContentStatus(t('common.error', { err: String(err) }), 'error', kind);
    return;
  }
  box.checked = item.visible = visible;
  _setContentStatus('', '', kind);
  applyContentChange(kind);
}

// `_deleting` : jusqu'à la relecture de la liste, un second clic ou un Entrée répété
// demanderait de supprimer à nouveau la même ligne.
let _deleting = false;
async function _deleteContent(filename) {
  const kind = _contentKind;
  if (!kind || _deleting) return;
  _deleting = true;
  try {
    await apiDeleteContent(kind, filename);
    await refreshContentList();
    applyContentChange(kind);
    // Publiée sur un poste synchronisé : sinon la récupération suivante ramènerait le recueil.
    if (kind === 'songbooks') _scheduleSyncPush();
    _setContentStatus('', '', kind);
    _restoreModalFocus(document.getElementById('settingsModal'), document.getElementById('contentAddBtn'));
  } catch (err) {
    _setContentStatus(t('settings.deleteError', { err: String(err) }), 'error', kind);
  } finally {
    _deleting = false;
  }
}

// La liste est réécrite : le focus revient au bouton « Supprimer » de la ligne.
async function _cancelDelete(el) {
  const { file } = el.closest('.content-mgr-item').dataset;
  await refreshContentList();
  _contentList.querySelector(`[data-del-file="${CSS.escape(file)}"]`)?.focus();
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
  if (cancel) { _cancelDelete(cancel); return; }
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

// Partie du nom de fichier tirée d'un code, comme `slug` (storage.rs) : deux codes qui
// donnent le même fichier (« A B » et « a-b ») sont le même code.
function _codeSlug(code) {
  return (code || '').trim().toLowerCase().replace(/[ _]/g, '-').replace(/[^a-z0-9-]/g, '');
}

// Vérifie le nom et le code saisis, avec les mêmes règles que côté Rust : ni l'un
// ni l'autre déjà pris parmi `others` (nom sans casse, code par son fichier), et un
// code qui contient une lettre ou un chiffre ASCII. Marque les champs fautifs,
// remplit la ligne d'erreur et renvoie son texte. Ce qui est resté comme dans
// `current` est accepté.
function _checkNameAndCode(kind, others, nameInput, codeInput, errorLine, current = {}) {
  const name = nameInput.value.trim();
  const code = codeInput.value.trim();
  const nameTaken = !!name && name !== current.label && others.some(it => (it.label || '').toLowerCase() === name.toLowerCase());
  const invalid = !!code && !/[A-Za-z0-9]/.test(code);
  const codeTaken = code && !invalid && code !== current.code
    ? others.find(it => _codeSlug(it.code) === _codeSlug(code))?.code : '';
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
    _cancelDelete(input);
  }
});
