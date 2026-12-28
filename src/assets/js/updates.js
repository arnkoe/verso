/**
 * updates.js - recherche et installation d'une mise à jour. L'état s'affiche
 * dans les Réglages et dans « À propos », selon les éléments présents.
 */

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
