/**
 * projection-window.js - ouverture et fermeture de la fenêtre de projection, choix de
 * l'écran.
 */

// ─── PROJECTION : MULTI-ÉCRAN (Tauri) ────────────────────────────────────────

const PROJ_SCREEN_KEY = 'verso.projectionMonitor'; // {x,y,width,height,name}

// Verrou anti-réentrance : empêche les ouvertures concurrentes (double-clic,
// clic pendant la création de la fenêtre) qui pourraient empiler des fenêtres.
let _openingProjection = false;

// Écran mémorisé, ou null s'il n'y en a pas ou si la valeur est abîmée.
function _savedScreen() {
  try {
    const screen = JSON.parse(localStorage.getItem(PROJ_SCREEN_KEY));
    return ['x', 'y', 'width', 'height'].every(key => Number.isFinite(screen?.[key])) ? screen : null;
  } catch (_) { return null; }
}

function _saveScreen(m) {
  localStorage.setItem(PROJ_SCREEN_KEY, JSON.stringify(m));
  apiSaveSettings({ projection_screen: m });
}

// Libellé d'un écran, affiché dans les Réglages.
// `index` (optionnel) sert au fallback « Écran N » quand l'OS ne fournit pas de nom.
function _screenLabel(m, index) {
  if (m.name) return m.name;
  // Dalle intégrée (laptop) : l'OS ne fournit pas de nom de modèle.
  if (m.is_internal) return t('screen.builtin');
  if (index != null) return t('screen.numbered', { n: index + 1 });
  return (!m.x && !m.y) ? t('screen.main') : t('screen.numbered', { n: `${m.width}×${m.height}` });
}

async function openProjection() {
  if (_openingProjection) return;
  _openingProjection = true;
  try {
    await _settingsReady;
    let monitors;
    try { monitors = await apiListMonitors(); }
    catch (e) { alert(t('screen.listFailed', { err: String(e) })); return; }

    if (!monitors.length) { alert(t('screen.noneDetected')); return; }

    const saved = _savedScreen();
    let target = findSavedMonitor(monitors, saved);
    if (!target) {
      target = monitors.find(m => !m.is_primary) || monitors[0];
      target = { ...target, label: _screenLabel(target, monitors.indexOf(target)) };
      // Le repli ne vaut que pour cette fois : ne pas écraser le choix d'un
      // projecteur débranché, ni mémoriser l'écran principal faute de mieux.
      if (!saved && !target.is_primary) _saveScreen(target);
    }

    // Toujours en plein écran sur l'écran cible (s'adapte à sa résolution).
    try { await apiOpenProjection(target.x, target.y, target.width, target.height); }
    catch (e) { alert(t('screen.openFailed', { err: String(e) })); }
  } finally {
    _openingProjection = false;
  }
}

// Bouton de fermeture sur l'aperçu, proposé tant que la fenêtre est ouverte.
function setProjectionOpen(open) {
  document.getElementById('btnCloseProjection').hidden = !open;
}

function closeProjection() {
  apiCloseProjection().catch(err => console.warn('Failed to close projection:', err));
}

async function restoreAndOpenProjection() {
  if (state.projection?.type === 'blank' && lastActiveProjection) {
    await project(lastActiveProjection);
  }
  await openProjection();
}
