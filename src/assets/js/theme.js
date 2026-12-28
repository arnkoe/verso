// Thèmes clair et sombre. Deux réglages indépendants : `operator_theme` (fenêtre
// principale et fenêtres utilitaires) et `projection_theme` (slide projeté et son
// aperçu). Chargé dans le <head> de chaque fenêtre pour poser les attributs avant
// le premier rendu, depuis la copie locale de settings.json (voir api.js). Le
// clair est le thème par défaut : il ne pose aucun attribut.
const THEME_SETTINGS = {
  operator_theme:   { key: 'verso.operatorTheme',   attr: 'data-theme' },
  projection_theme: { key: 'verso.projectionTheme', attr: 'data-projection-theme' },
};

function savedTheme(name) {
  try { return localStorage.getItem(THEME_SETTINGS[name].key) === 'dark' ? 'dark' : 'light'; }
  catch (_) { return 'light'; }
}

function _applyTheme(name, theme) {
  const root = document.documentElement;
  if (theme === 'dark') root.setAttribute(THEME_SETTINGS[name].attr, 'dark');
  else root.removeAttribute(THEME_SETTINGS[name].attr);
}

/** Applique les deux thèmes enregistrés dans la copie locale. */
function applySavedThemes() {
  for (const name of Object.keys(THEME_SETTINGS)) _applyTheme(name, savedTheme(name));
}

/** Applique un thème dans cette fenêtre et met à jour la copie locale. */
function setTheme(name, theme) {
  if (!THEME_SETTINGS[name]) return;
  try { localStorage.setItem(THEME_SETTINGS[name].key, theme); } catch (_) {}
  _applyTheme(name, theme);
}

applySavedThemes();
