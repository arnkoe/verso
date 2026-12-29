/**
 * navigation.js - parcours des listes au clavier et raccourcis de la fenêtre
 * opérateur (flèches, Entrée, Tab, Échap).
 */

// ─── PARCOURS SANS RECHERCHE ─────────────────────────────────────────────────
// Champ vide, les onglets Chants et Bible listent leurs recueils ou leurs livres,
// puis le contenu de celui qu'on ouvre. Une ligne de retour, au-dessus de la
// liste, porte alors son nom ; Échap a le même effet.

const BROWSE_CHEVRON = '<svg class="browse-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

// Affiche la ligne de retour (`kind` : song | bible), ou la masque sans titre.
function setBrowseHead(kind, title) {
  document.getElementById(kind + 'BrowseHead').hidden = title == null;
  document.getElementById(kind + 'BrowseTitle').textContent = title ?? '';
}

// Ligne à placer sous le curseur au prochain rendu de la liste : en revenant aux
// recueils ou aux livres, celle d'où l'on vient.
let browseReturnTo = null;

function clearSearch() {
  const input = activeSearchInput();
  input.value = '';
  input.dispatchEvent(new Event('input'));
  input.focus();
}

// Échap : efface d'abord la saisie, puis referme le recueil ou le livre. Renvoie
// false si rien n'est ouvert dans l'onglet courant.
function browseBack() {
  const close = state.activeTab === 'cantiques' && state.openSongbook !== null ? closeSongbook
              : state.activeTab === 'bible' && state.openBibleBook !== null ? closeBibleBook
              : null;
  if (!close) return false;
  const input = activeSearchInput();
  if (input.value) {
    input.value = '';
    input.dispatchEvent(new Event('input'));
  } else close();
  return true;
}

// ─── NAVIGATION CLAVIER DANS LES LISTES ──────────────────────────────────────

// Lignes de résultat ou de parcours, et cases de la grille des chapitres.
const SEARCH_ITEM = '.content-item[data-action], [data-bible-ref]';

function searchItems() {
  return Array.from(document.getElementById(TABS[state.activeTab].list).querySelectorAll(SEARCH_ITEM));
}

// Position de l'élément déjà chargé dans la liste, 0 à défaut.
function activeSearchIndex() {
  return Math.max(0, searchItems().findIndex(el => el.classList.contains('active')));
}

function updateSearchCursor() {
  const items = searchItems();
  items.forEach((el, i) => el.classList.toggle('cursor', i === state.searchCursor));
  const el = items[state.searchCursor];
  if (el) el.scrollIntoView({ block: 'nearest' });
}

function moveSearchCursor(delta) {
  const items = searchItems();
  if (!items.length) return;
  state.searchCursor = Math.max(0, Math.min(items.length - 1, state.searchCursor + delta));
  updateSearchCursor();
}

// Dans la grille des chapitres, les flèches suivent les deux dimensions : haut et
// bas changent de rangée (en restant sur place au bord), gauche et droite de case.
// Renvoie false hors de la grille, où l'appelant garde son comportement.
function moveChapterCursor(key) {
  const grid = document.querySelector(`#${TABS[state.activeTab].list} .chapter-grid`);
  if (!grid) return false;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const last = grid.children.length - 1;
  const cur = state.searchCursor;
  if (key === 'ArrowLeft') moveSearchCursor(-1);
  else if (key === 'ArrowRight') moveSearchCursor(1);
  else if (key === 'ArrowUp' && cur >= cols) moveSearchCursor(-cols);
  // La dernière rangée peut être incomplète : s'arrête alors sur sa fin.
  else if (key === 'ArrowDown' && Math.floor(cur / cols) < Math.floor(last / cols)) moveSearchCursor(cols);
  return true;
}

function activateSearchCursor() {
  const items = searchItems();
  const el = items[state.searchCursor];
  if (!el) return;
  el.click();
}

for (const tab of Object.values(TABS)) {
  const target = document.getElementById(tab.list);
  const input = document.getElementById(tab.input);

  new MutationObserver(() => {
    const back = browseReturnTo;
    browseReturnTo = null;
    // Un parcours s'ouvre sur l'élément chargé, ou sur celui dont on revient ;
    // des résultats de recherche, toujours sur le premier.
    const returned = back === null ? -1 : searchItems().findIndex(el => el.dataset.arg === back);
    const browsing = target.querySelector('.chapter-grid')
      || !input.value.trim();
    state.searchCursor = returned >= 0 ? returned : browsing ? activeSearchIndex() : 0;
    updateSearchCursor();
  }).observe(target, { childList: true });
  target.addEventListener('click', e => {
    const el = e.target.closest(SEARCH_ITEM);
    if (!el) return;
    const idx = searchItems().indexOf(el);
    if (idx >= 0) { state.searchCursor = idx; updateSearchCursor(); }
  });

  input.addEventListener('keydown', e => {
    const sideways = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    if (e.key === 'ArrowDown') { e.preventDefault(); moveChapterCursor(e.key) || moveSearchCursor(1); }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); moveChapterCursor(e.key) || moveSearchCursor(-1); }
    // Champ vide : gauche et droite n'ont pas de texte à parcourir.
    else if (sideways && !input.value && moveChapterCursor(e.key)) e.preventDefault();
    else if (e.key === 'Enter') {
      e.preventDefault();
      // Ouvrir un recueil ou un livre garde la main dans le champ, pour choisir
      // la suite ; charger un contenu la rend aux flèches de projection.
      const opens = searchItems()[state.searchCursor]?.matches('.browse-row[data-action]');
      activateSearchCursor();
      if (!opens) input.blur();
    }
  });
}

// ─── RACCOURCIS CLAVIER ───────────────────────────────────────────────────────

// Élément navigable de l'onglet actif, ou null si rien n'est sélectionné.
// Indices normalisés en base 0 ; current vaut -1 quand rien n'est projeté.
function navTarget() {
  if (state.activeTab === 'cantiques' && state.song) {
    return { current: state.songVerse, count: state.song.verses.length, project: projectVerse };
  }
  if (state.activeTab === 'bible' && state.bible) {
    return { current: state.bibleVerse, count: state.bible.verses.length, project: projectBibleVerse };
  }
  if (state.activeTab === 'pdf' && state.pdf) {
    // pdfPage est 1-indexé (−1 quand rien n'est projeté) ; on normalise en base 0.
    return { current: state.pdfPage < 1 ? -1 : state.pdfPage - 1, count: state.pdf.page_count, project: i => projectPdfPage(i + 1) };
  }
  if (state.activeTab === 'images' && state.image) {
    const projected = state.projection && state.projection.type === 'image'
      && state.projection.filename === state.image.filename;
    return { current: projected ? 0 : -1, count: 1, project: projectImage };
  }
  return null;
}

// Avance (step +1) ou recule (step -1) dans l'élément de l'onglet actif.
// Si rien n'est sélectionné, navigue dans la liste de résultats à la place.
// fromStart : si rien n'est encore projeté (current === -1), viser le premier
// élément au lieu de current + step (utilisé par Entrée).
function navMove(step, fromStart) {
  const t = navTarget();
  if (!t) {
    if (step > 0 && fromStart) activateSearchCursor();
    else moveSearchCursor(step);
    return;
  }
  const target = (fromStart && t.current === -1) ? 0 : t.current + step;
  if (target >= 0 && target < t.count) t.project(target);
}

// Boutons « Précédent » et « Suivant » : actifs seulement s'il y a où aller.
function updateNavButtons() {
  const t = navTarget();
  document.getElementById('btnPrev').disabled = !t || t.current <= 0;
  document.getElementById('btnNext').disabled = !t || t.current + 1 >= t.count;
}

// Le focus quitte le champ de recherche ou le bouton : les flèches rappelées sur
// les boutons prennent ensuite le relais, même si le bouton vient de se griser.
function projectPrevious() {
  document.activeElement?.blur();
  navMove(-1, false);
}

function projectNext() {
  document.activeElement?.blur();
  navMove(1, false);
}

function activateTab(tab) {
  // Rappeler l'onglet déjà affiché referme son PDF ou son image.
  if (MEDIA[tab] && state.activeTab === tab && TABS[tab].content()) closeMedia(tab);
  switchSideTab(tab);
  const input = activeSearchInput();
  input.focus();
  input.select();
}

function activeSearchInput() {
  return document.getElementById(TABS[state.activeTab].input);
}

// Tab / Maj+Tab fait défiler les onglets dans l'ordre visuel, y compris depuis un
// champ de saisie. C'est intercepté globalement (la navigation Tab entre champs
// est donc neutralisée dans la fenêtre opérateur, qui se pilote au clavier via
// les champs de recherche et les flèches). Tant qu'une modale est ouverte, aucun de
// ces raccourcis n'agit : Tab circule alors dans la modale (voir modals.js).

document.addEventListener('keydown', e => {
  if (modalOpen() || e.key !== 'Tab' || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  const i = TAB_ORDER.indexOf(state.activeTab);
  const next = (i + (e.shiftKey ? -1 : 1) + TAB_ORDER.length) % TAB_ORDER.length;
  activateTab(TAB_ORDER[next]);
}, true);

// Cmd/Ctrl+P ouvre la fenêtre de projection et réaffiche le dernier contenu si
// elle était masquée. Cmd/Ctrl+M la masque. Cmd/Ctrl+F place le focus dans le
// champ de recherche de l'onglet courant (équivalent de « / »). Ces raccourcis
// fonctionnent aussi depuis un champ de recherche (capture).
document.addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
  const key = e.key.toLowerCase();
  // Sous une modale, ces touches ne changent pas la projection ; elles ne doivent
  // pas non plus ouvrir l'impression ou la recherche de la WebView. Cmd/Ctrl+W
  // ferme la modale, et non la fenêtre, qui emporterait la projection.
  if (modalOpen()) {
    if (['p', 'm', 'f', 'w'].includes(key)) e.preventDefault();
    if (key === 'w') _topModal().close();
    return;
  }
  if (key !== 'p' && key !== 'm' && key !== 'f') return;
  if (key === 'f') {
    const input = activeSearchInput();
    e.preventDefault();
    input.focus();
    input.select();
    return;
  }
  e.preventDefault();
  if (key === 'p') restoreAndOpenProjection();
  else hideProjection();
}, true);

document.addEventListener('keydown', e => {
  if (modalOpen()) return;

  if (e.key === 'Escape' && e.target.tagName !== 'TEXTAREA' && !e.isComposing) {
    if (browseBack()) e.preventDefault();
    return;
  }

  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  // Rien de chargé : les flèches parcourent la liste, donc aussi la grille.
  if (e.key.startsWith('Arrow') && !navTarget() && moveChapterCursor(e.key)) {
    e.preventDefault();
    return;
  }

  if (e.key === '/') {
    const input = activeSearchInput();
    e.preventDefault();
    input.focus();
    input.select();
    return;
  }

  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
    e.preventDefault();
    navMove(1, false);
    return;
  }

  if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
    e.preventDefault();
    navMove(-1, false);
    return;
  }

  if (e.key === 'Enter') {
    e.preventDefault();
    navMove(1, true);
    return;
  }

});
