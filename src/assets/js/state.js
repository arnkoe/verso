/**
 * state.js - état partagé de la fenêtre opérateur, onglets, et marquage
 * de l'élément projeté dans les listes.
 *
 * Chargé avant les scripts des onglets.
 */

// État global
const state = {
  activeTab: 'cantiques',
  song: null,
  songId: null,   // id de session du chant chargé (non sérialisé dans song)
  songVerse: -1,
  bible: null,
  bibleVerse: -1,
  pdf: null,
  pdfPage: -1,
  image: null,
  projection: null,
  bibleCode: null,
  searchCursor: 0,
  openSongbook: null,   // code du recueil ouvert dans l'onglet Chants
  openBibleBook: null,  // livre ouvert dans l'onglet Bible : { name, rank, total }
};
let lastActiveProjection = null;

// Onglets, dans l'ordre visuel. `section` : colonne de recherche ; `input` et
// `list` : son champ et sa liste ; `panel` : zone centrale ; `content` : contenu
// ouvert dans l'onglet, null à défaut.
const TABS = {
  cantiques: { section: 'searchCantiques', input: 'songSearchInput', list: 'songList', panel: 'panelCantique', content: () => state.song },
  bible: { section: 'searchBible', input: 'bibleSearchInput', list: 'bibleList', panel: 'panelBible', content: () => state.bible },
  pdf: { section: 'listPdf', input: 'pdfSearchInput', list: 'pdfList', panel: 'panelPdf', content: () => state.pdf },
  images: { section: 'listImages', input: 'imageSearchInput', list: 'imageList', panel: 'panelImages', content: () => state.image },
};
const TAB_ORDER = Object.keys(TABS);

// Indicateur « en projection » affiché sur l'item live d'une liste.
// Le libellé (aria-label) dépend de la langue active, d'où la construction
// à la volée.
function livePill() {
  return `<span class="live-pill" role="img" aria-label="${esc(t('list.live'))}"></span>`;
}

// Marque/démarque un item de liste comme étant en projection (classe + pastille).
function setLive(el, isLive) {
  el.classList.toggle('active', isLive);
  const action = el.querySelector('.strophe-action');
  if (action) action.innerHTML = isLive ? livePill() : '';
  syncLiveList(el.parentElement);
}

// Indique sur la liste si l'un de ses items est en projection : la feuille de
// style atténue alors les autres. À rappeler après chaque rendu d'une liste,
// son conteneur gardant sinon la classe du contenu précédent.
function syncLiveList(list) {
  list.classList.toggle('has-live', !!list.querySelector('.list-item.active'));
}

// ─── PROJECTION API ──────────────────────────────────────────────────────────

function applyProjectionState(payload) {
  if (payload?.type && payload.type !== 'blank') {
    lastActiveProjection = payload;
  } else if (payload?.previous?.type && payload.previous.type !== 'blank') {
    lastActiveProjection = payload.previous;
  }
  state.projection = payload;
  updatePreview(payload);
  syncActiveItems(payload);
  updateNavButtons();
}

// Rang de la strophe ou du verset projeté, ou masqué par l'opérateur, dans le
// contenu qu'on ouvre : `isSame(projeté)` dit s'il s'agit bien de lui. -1 sinon.
function projectedVerse(type, isSame) {
  const shown = state.projection?.type === 'blank' ? state.projection.previous : state.projection;
  return shown?.type === type && isSame(shown) ? shown.verse : -1;
}

async function project(payload) {
  applyProjectionState(payload);
  await sendProjectionState(payload);
}

// Comparaison de deux états : le Rust renvoie les clés dans un autre ordre.
function projectionKey(value) {
  return JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
    : v));
}

// États envoyés et pas encore revenus par `projection-update`, du plus ancien au
// plus récent.
const _sentStates = [];

// Enregistre l'état et l'émet vers toutes les fenêtres, celle-ci comprise.
async function sendProjectionState(payload) {
  const key = projectionKey(payload);
  _sentStates.push(key);
  try { await apiSetProjectionState(payload); }
  catch (err) {
    const i = _sentStates.indexOf(key);
    if (i >= 0) _sentStates.splice(i, 1);
    throw err;
  }
}

// État émis par le Rust. Ignoré s'il est déjà affiché, ou si un état plus récent de
// cette fenêtre doit encore revenir : le rejouer ramènerait un instant l'ancien.
function receiveProjectionState(payload) {
  const key = projectionKey(payload);
  _sentStates.splice(0, _sentStates.indexOf(key) + 1);
  if (_sentStates.length || key === projectionKey(state.projection)) return;
  applyProjectionState(payload);
}

// ─── TABS ───────────────────────────────────────────────────────────────────

function switchSideTab(tab) {
  state.activeTab = tab;
  for (const btn of document.querySelectorAll('.tabs .tab')) btn.classList.toggle('active', btn.dataset.arg === tab);
  // Déplace la pastille du contrôle segmenté sur l'onglet actif.
  document.querySelector('.tabs').style.setProperty('--seg-index', TAB_ORDER.indexOf(tab));
  for (const [name, { section }] of Object.entries(TABS)) {
    document.getElementById(section).style.display = name === tab ? '' : 'none';
  }
  showPanel(TABS[tab].panel);

  // Relit le dossier à l'ouverture de l'onglet : l'utilisateur dépose ses
  // fichiers directement dans pdf/ ou images/, sans import via l'interface.
  const reload = MEDIA[tab] ? loadMediaList(tab) : null;

  // Aligne le curseur clavier sur l'élément déjà chargé (classe .active) plutôt
  // que de le remettre en tête : sans ça, le curseur surlignerait le 1er résultat
  // en plus de l'élément actif au retour sur l'onglet.
  state.searchCursor = activeSearchIndex();
  updateSearchCursor();
  return reload;
}

function showPanel(id) {
  for (const { panel } of Object.values(TABS)) document.getElementById(panel).classList.toggle('active', panel === id);
  updateEmptyState();
}

// L'empty state apparaît pour tout onglet sans contenu sélectionné, y compris
// après qu'un contenu a été chargé dans un autre onglet.
function updateEmptyState() {
  document.querySelector('.main').dataset.loaded = String(!!TABS[state.activeTab].content());
  updateNavButtons();
}
