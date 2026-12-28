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

localizeOpenVersoButton();
applyI18n();

tauriEvent.listen('theme-changed', e => {
  setTheme(e.payload.name, e.payload.theme);
  _syncThemeSelects();
});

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

tauriEvent.listen('language-changed', e => {
  const lang = e.payload;
  if (lang !== currentLang()) setLang(lang, _retranslateDynamic);
  else {
    applyI18n();
    _retranslateDynamic();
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

// ─── CYCLE D'OUVERTURE ──────────────────────────────────────────────────────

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
