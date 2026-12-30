/**
 * utility.js - fenêtre Raccourcis.
 *
 * Elle ne charge volontairement ni PDF.js ni operator.js : son ouverture ne
 * doit déclencher aucun chargement de contenu de projection.
 */

applyI18n();

tauriEvent.listen('theme-changed', e => setTheme(e.payload.name, e.payload.theme));

tauriEvent.listen('language-changed', e => {
  const lang = e.payload;
  if (lang !== currentLang()) setLang(lang);
  else applyI18n();
});

// La fenêtre reste chargée une fois fermée : langue et thème sont relus à chaque
// ouverture.
function prepareForOpen() {
  applyI18n();
  applySavedThemes();
}

// Cmd+W vient du menu natif sur macOS ; ailleurs, il y porte Alt+F4.
document.addEventListener('keydown', e => {
  if (_isMac || !e.ctrlKey || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'w') return;
  e.preventDefault();
  window.__TAURI__.window.getCurrentWindow().close();
});

tauriEvent.listen('utility-opened', prepareForOpen);
window.addEventListener('focus', prepareForOpen);
