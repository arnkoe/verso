/**
 * updates.js - recherche et installation d'une mise à jour. L'état s'affiche
 * dans la fenêtre opérateur (lien de la page vide, Réglages) ; « À propos » ne
 * montre un bouton que pour installer une mise à jour trouvée.
 */

let _pendingUpdate = null;
let _updateCheck = null;  // vérification en cours, partagée par ceux qui l'attendent
let _installing = false;  // l'état affiché est alors celui de l'installation

// La clé reste sur l'élément : applyI18n retraduit le statut quand la langue change.
function _setSettingsUpdateStatus(key, kind) {
  const el = document.getElementById('settingsUpdateStatus');
  if (!el) return;
  el.dataset.i18n = key;
  el.textContent = t(key);
  el.className = 'settings-update-status' + (kind ? ' ' + kind : '');
}

function _setAboutButtonLabel(key) {
  const btn = document.getElementById('aboutUpdateBtn');
  if (!btn) return;
  btn.dataset.i18n = key;
  btn.textContent = t(key);
}

function _setCheckButtonLabel(key) {
  const label = document.querySelector('#btnCheckUpdate .settings-btn-label');
  label.dataset.i18n = key;
  label.textContent = t(key);
}

function _setUpdateControlsDisabled(disabled) {
  const settingsBtn = document.getElementById('btnCheckUpdate');
  const aboutBtn = document.getElementById('aboutUpdateBtn');
  if (settingsBtn) settingsBtn.disabled = disabled;
  if (aboutBtn) aboutBtn.disabled = disabled;
}

function _renderAvailableUpdate() {
  const settingsBtn = document.getElementById('btnCheckUpdate');
  const aboutBtn = document.getElementById('aboutUpdateBtn');
  const emptyLink = document.getElementById('emptyStateUpdate');
  if (emptyLink) emptyLink.hidden = !_pendingUpdate;
  if (aboutBtn) aboutBtn.hidden = !_pendingUpdate;
  if (!_pendingUpdate) {
    if (aboutBtn) aboutBtn.disabled = false;
    if (settingsBtn) {
      settingsBtn.dataset.action = 'checkUpdate';
      settingsBtn.disabled = false;
      _setCheckButtonLabel('settings.checkNow');
    }
    return;
  }
  const label = _pendingUpdate.version
    ? t('update.updateTo', { version: _pendingUpdate.version })
    : t('update.update');
  if (aboutBtn) {
    // Contient la version : réécrit à chaque ouverture d'À propos.
    delete aboutBtn.dataset.i18n;
    aboutBtn.textContent = label;
    aboutBtn.disabled = false;
  }
  if (settingsBtn) {
    settingsBtn.dataset.action = 'installUpdate';
    settingsBtn.disabled = false;
    _setCheckButtonLabel('settings.installRestart');
  }
  _setSettingsUpdateStatus('update.available', 'available');
}

async function checkUpdate(silent = false) {
  if (_installing) return;
  if (!silent) {
    _setUpdateControlsDisabled(true);
    _setSettingsUpdateStatus('update.checking');
  }
  let update;
  try {
    _updateCheck ||= apiCheckUpdate().finally(() => { _updateCheck = null; });
    update = await _updateCheck;
  } catch (err) {
    console.warn('Update check failed:', err);
    if (!silent) {
      _setSettingsUpdateStatus('update.checkFailed', 'error');
      _setUpdateControlsDisabled(false);
    }
    return;
  }
  if (_installing) return;
  if (!update) {
    _pendingUpdate = null;
    _renderAvailableUpdate();
    _setSettingsUpdateStatus('update.upToDate', 'ok');
    return;
  }
  _pendingUpdate = update;
  _renderAvailableUpdate();
}

async function installUpdate() {
  if (!_pendingUpdate || _installing) return;
  _installing = true;
  const btn = document.getElementById('btnCheckUpdate');
  const aboutBtn = document.getElementById('aboutUpdateBtn');
  _setUpdateControlsDisabled(true);
  _setAboutButtonLabel('update.installing');
  _setSettingsUpdateStatus('update.installing');
  try {
    await apiInstallUpdate(_pendingUpdate);
  } catch (_) {
    _installing = false;
    if (btn) btn.disabled = false;
    _setAboutButtonLabel('update.installRetry');
    if (aboutBtn) aboutBtn.disabled = false;
    _setSettingsUpdateStatus('update.installFailed', 'error');
  }
}
