/**
 * utils.js - helpers partagés (tous les rôles).
 * Chargé avant projection-render.js, operator.js.
 */

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Disposition et police du texte projeté, communes à la fenêtre de projection et à l'aperçu.
// Chaque réglage pose un attribut sur <html>, lu par projection-content.css. La
// première valeur est celle par défaut.
const PROJECTION_LAYOUT = {
  projection_align:  { key: 'verso.projectionAlign',  attr: 'data-slide-align',  values: ['left', 'center'] },
  projection_valign: { key: 'verso.projectionValign', attr: 'data-slide-valign', values: ['top', 'center'] },
  projection_font:   { key: 'verso.projectionFont',   attr: 'data-slide-font',   values: ['sans', 'serif'] },
};

/** Valeur enregistrée dans la copie locale, ou celle par défaut. */
function savedProjectionLayout(name) {
  const { key, values } = PROJECTION_LAYOUT[name];
  let value = null;
  try { value = localStorage.getItem(key); } catch (_) {}
  return values.includes(value) ? value : values[0];
}

/** Applique à cette fenêtre la disposition et la police enregistrées dans la
 *  copie locale, puis réajuste le texte affiché (projection-render.js). */
function applyProjectionLayout() {
  for (const [name, { attr }] of Object.entries(PROJECTION_LAYOUT)) {
    document.documentElement.setAttribute(attr, savedProjectionLayout(name));
  }
  refitSlideFont();
}

// Ancien nom brut de tao, enregistré par les premières versions de Verso.
function isRawMonitorName(name) {
  return /^Monitor #\d+$/.test(name || '');
}

/**
 * Retrouve l'écran de projection mémorisé parmi les écrans connectés, ou null.
 * Le nom prime sur la géométrie : la position et la résolution d'un même
 * projecteur changent selon la disposition des écrans et le branchement.
 */
function findSavedMonitor(monitors, saved) {
  if (!saved) return null;
  const sameGeometry = m => m.x === saved.x && m.y === saved.y
    && m.width === saved.width && m.height === saved.height;
  const named = saved.name && !isRawMonitorName(saved.name);
  const sameScreen = monitors.filter(m => named
    ? m.name === saved.name
    : !m.name && m.is_internal && saved.is_internal);
  if (sameScreen.length) {
    // Plusieurs écrans du même modèle : même géométrie, sinon le plus proche.
    const distance = m => Math.hypot(m.x - saved.x, m.y - saved.y);
    return sameScreen.find(sameGeometry)
      || sameScreen.reduce((a, b) => (distance(b) < distance(a) ? b : a));
  }
  return monitors.find(sameGeometry) || null;
}

/** Nom de fichier d'un chemin macOS ou Windows. */
function fileName(path) {
  return path.split(/[\\/]/).pop();
}
