/**
 * settings.js - Réglages : modale à rubriques de la fenêtre opérateur (langue,
 * thèmes, dossier Verso, mises à jour, projection). Rubriques de contenus :
 * content-manager.js.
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
  _contentItems = [];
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

async function openVersoDir() {
  try { await apiRevealVersoDir(); } catch (_) {}
}

// ─── ÉCRAN DE PROJECTION ────────────────────────────────────────────────────

// _savedScreen, _screenLabel et _saveScreen : voir projection-window.js.
let _screenSelectMonitors = [];

// La dalle intégrée n'a pas de nom : son libellé a été enregistré dans la langue du
// moment.
function _savedScreenLabel(m) {
  return (!m.name && m.is_internal) ? _screenLabel(m) : m.label || _screenLabel(m);
}

function _renderSavedScreen(m) {
  const select = document.getElementById('screenSelect');
  if (!select) return;
  const option = document.createElement('option');
  option.value = '';
  option.textContent = m ? _savedScreenLabel(m) : t('screen.none');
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
      ? t('screen.disconnected', { name: _savedScreenLabel(saved) })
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
