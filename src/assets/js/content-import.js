/**
 * content-import.js - boîte « Ajouter un recueil » ou « Ajouter une Bible » des
 * Réglages, et confirmation avant de remplacer un contenu de même code.
 *
 * Chargé après content-manager.js, dont il reprend la liste des contenus et les
 * messages d'état.
 */

// Un ajout crée un seul recueil ou une seule Bible, depuis :
// - un fichier au format Verso (ou .json d'avant ce format), qui garde le nom et
//   le code écrits dedans ; un contenu de même code est remplacé après
//   confirmation ;
// - un autre format (OpenLyrics, Zefania XML) : les champs Nom et Code
//   apparaissent, et « Ajouter » reste inactif tant qu'il en manque un ou que
//   l'un des deux est déjà pris.
// `keys` : préfixe des textes propres au type.
const CONTENT_IMPORTS = {
  songbooks: {
    keys: 'openlyrics',
    verso: ['vsongs', 'json'],
    multiple: true,
    filter: { name: 'Verso, OpenLyrics', extensions: ['vsongs', 'json', 'xml', 'zip'] },
  },
  bibles: {
    keys: 'zefania',
    verso: ['vbible', 'json'],
    multiple: false,
    filter: { name: 'Verso, Zefania XML', extensions: ['vbible', 'json', 'xml'] },
  },
};

// `kind` : type ajouté, null si la boîte est fermée. `reading` : jeton de la
// lecture en cours d'un fichier Zefania ; fermer la boîte l'efface, et le résultat
// est alors ignoré. `autoName` : dernier nom proposé d'après le nom du fichier.
const _import = { kind: null, paths: [], busy: false, reading: null, autoName: '' };

// Format des fichiers choisis : 'verso' (un seul fichier), 'other', 'mixed'
// (plusieurs fichiers dont au moins un Verso) ou '' (aucun).
function _importFormat(paths) {
  if (!paths.length) return '';
  const { verso } = CONTENT_IMPORTS[_import.kind];
  if (!paths.some(p => verso.includes(p.split('.').pop().toLowerCase()))) return 'other';
  return paths.length === 1 ? 'verso' : 'mixed';
}

function openContentImport(kind) {
  Object.assign(_import, { kind, paths: [], busy: false, reading: null, autoName: '' });
  const { keys } = CONTENT_IMPORTS[kind];
  for (const [id, key] of [['importTitle', 'title'], ['importPickLabel', 'pick'], ['importFormats', 'formats'],
    ['importFromFile', 'fromFile'], ['importCodeHelp', 'codeHelp']]) {
    document.getElementById(id).textContent = t(`${keys}.${key}`);
  }
  document.getElementById('importName').value = '';
  const code = document.getElementById('importCode');
  code.value = '';
  code.placeholder = t(keys + '.codeExample');
  _setContentStatus('', '');
  _setImportStatus('', '');
  _renderContentImport();
  _openModal(document.getElementById('importModal'), document.getElementById('importPickBtn'), closeContentImport);
}

function closeContentImport() {
  if (!_import.kind || _import.busy) return;
  Object.assign(_import, { kind: null, paths: [], reading: null });
  _closeModal(document.getElementById('importModal'));
}

function _setImportStatus(text, kind) {
  const el = document.getElementById('importStatus');
  el.textContent = text;
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

function _renderContentImport() {
  const { kind, paths, busy, reading } = _import;
  if (!kind) return;
  const nameInput = document.getElementById('importName');
  const codeInput = document.getElementById('importCode');
  const errorLine = document.getElementById('importError');
  const format = _importFormat(paths);
  const fields = format === 'other';
  document.getElementById('importFields').hidden = !fields;
  document.getElementById('importCodeHelp').hidden = !fields;
  document.getElementById('importFromFile').hidden = format !== 'verso';
  const picked = document.getElementById('importPicked');
  picked.textContent = !paths.length ? t('import.nothingPicked')
    : paths.length === 1 ? fileName(paths[0])
    : t('import.pickedMany', { count: String(paths.length) });
  picked.title = paths.length === 1 ? paths[0] : '';
  let msg = '';
  if (fields) {
    msg = _checkNameAndCode(kind, _contentItems, nameInput, codeInput, errorLine);
  } else {
    if (format === 'mixed') msg = t('openlyrics.mixed');
    errorLine.textContent = msg;
    errorLine.hidden = !msg;
  }
  const importBtn = document.getElementById('importBtn');
  importBtn.querySelector('span').textContent = t(busy ? 'import.adding' : 'import.add');
  importBtn.disabled = busy || !paths.length || !!msg
    || (fields && (!nameInput.value.trim() || !codeInput.value.trim()));
  document.getElementById('importPickBtn').disabled = busy || !!reading;
  _setCloseDisabled('closeContentImport', busy);
}

async function pickImportFiles() {
  const { kind } = _import;
  if (!kind || _import.busy || _import.reading) return;
  const pickBtn = document.getElementById('importPickBtn');
  const { filter, multiple } = CONTENT_IMPORTS[kind];
  const selected = await _systemDialog(() => window.__TAURI__.dialog.open({ multiple, filters: [filter] }), pickBtn);
  if (!selected || _import.kind !== kind) return;
  const paths = [selected].flat();
  _setImportStatus('', '');
  let field = null;
  if (_importFormat(paths) === 'other') {
    field = kind === 'bibles' ? await _readZefania(paths[0]) : _suggestSongbookName(paths);
    if (field === undefined) return;
  }
  _import.paths = field || _importFormat(paths) !== 'other' ? paths : [];
  _renderContentImport();
  if (field) {
    field.focus();
    if (field.value === _import.autoName) field.select();
  }
  else _restoreModalFocus(document.getElementById('importModal'), pickBtn);
}

// Le nom d'un fichier OpenLyrics seul est proposé comme nom du recueil ; un nom
// tapé par l'utilisateur est gardé d'un choix de fichiers à l'autre. Renvoie le
// champ à remplir.
function _suggestSongbookName(paths) {
  const nameInput = document.getElementById('importName');
  if ([_import.autoName, ''].includes(nameInput.value.trim())) {
    _import.autoName = paths.length === 1 ? fileName(paths[0]).replace(/\.[^.]+$/, '').trim() : '';
    nameInput.value = _import.autoName;
  }
  return nameInput;
}

// Lit un fichier Zefania et propose le nom et le code qu'il contient. Renvoie le
// champ à remplir, null si la lecture échoue, ou undefined si la boîte a été fermée
// entre-temps (elle peut être déjà rouverte, avec un autre choix).
async function _readZefania(path) {
  const reading = _import.reading = {};
  _import.paths = [];
  _setImportStatus(t('zefania.reading'), '');
  _renderContentImport();
  let candidate, error = '';
  try { candidate = await apiZefaniaCandidate(path); }
  catch (err) { error = t('zefania.readError', { err: String(err) }); }
  if (_import.reading !== reading) return undefined;
  _import.reading = null;
  _setImportStatus(error, error && 'error');
  if (!candidate) return null;
  const nameInput = document.getElementById('importName');
  const codeInput = document.getElementById('importCode');
  nameInput.value = candidate.name || '';
  codeInput.value = candidate.code || '';
  return candidate.name ? codeInput : nameInput;
}

// En cas d'échec, l'erreur reste dans la boîte ; sinon le bilan passe au pied des
// Réglages. `replace` : l'utilisateur a confirmé le remplacement.
async function _runContentImport(replace) {
  const importBtn = document.getElementById('importBtn');
  if (!_import.kind || importBtn.disabled) return;
  const { kind, paths } = _import;
  const { keys } = CONTENT_IMPORTS[kind];
  const name = document.getElementById('importName').value.trim();
  const code = document.getElementById('importCode').value.trim();
  _import.busy = true;
  _setImportStatus('', '');
  _renderContentImport();
  let existing = null;
  let songs = null;
  try {
    if (_importFormat(paths) === 'verso') existing = await apiImportContent(kind, paths[0], replace);
    else if (kind === 'bibles') await apiImportZefania(paths[0], name, code);
    else songs = await apiImportOpenLyrics(paths, name, code);
  } catch (err) {
    _setImportStatus(t('settings.importError', { err: String(err) }), 'error');
    return;
  } finally {
    _import.busy = false;
    _renderContentImport();
    _restoreModalFocus(document.getElementById('importModal'), importBtn);
  }
  if (existing) { _openReplaceConfirm(existing); return; }
  if (songs && !songs.imported) {
    _setImportStatus(t('openlyrics.noSongs'), 'error');
    return;
  }
  let msg = t(keys + (replace ? '.replacedOne' : '.addedOne'));
  if (songs) {
    msg = _countMsg('openlyrics.imported', songs.imported);
    if (songs.ignored) msg += ' ' + _countMsg('openlyrics.ignored', songs.ignored);
  }
  closeContentImport();
  await refreshContentList();
  applyContentChange(kind);
  // Un poste synchronisé peut remplacer un recueil fourni avec Verso : sans
  // publication, la récupération suivante l'annulerait.
  if (replace && kind === 'songbooks') _scheduleSyncPush();
  _setContentStatus(msg, 'ok', kind);
}

function runContentImport() {
  return _runContentImport(false);
}

// Par-dessus la boîte d'ajout : fermée sans « Remplacer », la confirmation laisse
// celle-ci telle quelle et rend le focus à son bouton « Ajouter ».
function _openReplaceConfirm(existing) {
  const suffix = _import.kind === 'bibles' ? 'Bible' : 'Songbook';
  document.getElementById('replaceTitle').textContent = t('replace.title' + suffix);
  document.getElementById('replaceText').textContent = t('replace.text' + suffix, existing);
  _openModal(document.getElementById('replaceModal'), document.getElementById('replaceCancelBtn'),
    closeReplaceConfirm, document.getElementById('importBtn'));
}

function closeReplaceConfirm() {
  _closeModal(document.getElementById('replaceModal'));
}

function confirmReplace() {
  closeReplaceConfirm();
  return _runContentImport(true);
}

document.getElementById('importModal').addEventListener('input', _renderContentImport);

document.getElementById('importModal').addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.closest('.ol-input')) {
    e.preventDefault();
    runContentImport();
  }
});
