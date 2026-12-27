/**
 * utils.js — helpers partagés (tous les rôles).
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
