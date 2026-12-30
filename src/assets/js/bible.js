/**
 * bible.js - onglet Bible : traductions, livres, recherche d'une référence et
 * chapitre affiché.
 */

// ─── BIBLE ───────────────────────────────────────────────────────────────────

const bibleBooksCache = {};
// Par traduction : nom du livre → nombre de chapitres.
const bibleChapterCounts = {};

// Bible par défaut : mémorise la dernière traduction sélectionnée.
const DEFAULT_BIBLE_KEY = 'verso.defaultBible';

function _savedDefaultBible() {
  try { return localStorage.getItem(DEFAULT_BIBLE_KEY); }
  catch (_) { return null; }
}

function _saveDefaultBible(t) {
  try { localStorage.setItem(DEFAULT_BIBLE_KEY, t); }
  catch (_) { /* stockage indisponible */ }
  apiSaveSettings({ default_bible: t });
}

async function loadBibleBooks(bibleCode) {
  if (bibleBooksCache[bibleCode]) return bibleBooksCache[bibleCode];
  const data = await apiBibleBooks(bibleCode);
  bibleBooksCache[bibleCode] = data.books || [];
  bibleChapterCounts[bibleCode] = new Map(
    bibleBooksCache[bibleCode].map((name, i) => [name, data.chapter_counts[i]]));
  return bibleBooksCache[bibleCode];
}

// Map code de bible → nom lisible (issu des données via `list_bibles`).
const bibleNames = new Map();

function bibleName(code) {
  return (code && bibleNames.get(code)) || code || '';
}

// Traductions disponibles (bibles du dossier utilisateur), résolues au démarrage.
let bibleTranslationsList = [];

// Charge la liste des Bibles à proposer (sans celles masquées dans les Réglages)
// et fixe la traduction par défaut. Les boutons de sélection ne sont rendus qu'à
// l'affichage d'un chapitre (voir renderBibleTranslations).
async function initBibleTranslations() {
  let translations = [];
  try {
    translations = await apiListBibles();
  } catch (_) { /* dossier indisponible : liste vide */ }

  bibleTranslationsList = translations;
  // Le contenu d'une traduction a pu changer (ajout, mise à jour en ligne).
  for (const code of Object.keys(bibleBooksCache)) delete bibleBooksCache[code];
  bibleNames.clear();
  for (const { code, name } of translations) bibleNames.set(code, name);

  if (!translations.length) {
    state.bibleCode = null;
    refreshBibleList();
    if (state.bible) renderBibleTranslations();
    return;
  }

  const codes = translations.map(x => x.code);
  const saved = _savedDefaultBible();
  // Sans choix enregistré, la traduction en cours reste la même.
  state.bibleCode = [saved, state.bibleCode].find(code => codes.includes(code)) ?? codes[0];
  refreshBibleList();

  // Un chapitre est déjà affiché (rechargement après ajout/suppression de
  // bibles) : rafraîchit les boutons de traduction dans son en-tête. Si sa
  // traduction n'est plus proposée, le relit dans la nouvelle, sans changer de
  // panneau ni toucher à la projection.
  if (!state.bible) return;
  renderBibleTranslations();
  if (state.bible.bibleCode !== state.bibleCode) {
    fetchBibleChapter(state.bible.ref, { show: false });
  } else renderBibleSubtitle();
}

// Rend les boutons de traduction dans l'en-tête du chapitre affiché, à côté du
// titre, et marque la traduction courante comme active.
function renderBibleTranslations() {
  const wrap = document.getElementById('bibleTranslations');
  wrap.style.display = bibleTranslationsList.length ? '' : 'none';
  wrap.innerHTML = bibleTranslationsList
    .map(({ code, name }) =>
      `<button class="filter-btn${code === state.bibleCode ? ' active' : ''}" data-action="selectBibleCode" data-arg="${esc(code)}" title="${esc(name)}">${esc(code)}</button>`)
    .join('');
  // Nombre de segments de la piste ; la pastille en fait un et se déplace par
  // multiples de sa largeur (voir le contrôle segmenté dans operator.css).
  wrap.style.setProperty('--seg-count', bibleTranslationsList.length || 1);
  setBibleSegIndex(bibleTranslationsList.findIndex(x => x.code === state.bibleCode));
}

// Déplace la pastille sur la traduction active. Un index hors liste (aucune
// traduction courante) la laisse au premier segment.
function setBibleSegIndex(i) {
  document.getElementById('bibleTranslations')
    .style.setProperty('--seg-index', Math.max(0, i));
}

let bibleReqSeq = 0;

function bibleRefAttr(book, chapter) {
  return esc(JSON.stringify({ book, chapter }));
}

// Construit la liste HTML des livres. `entry(book)` retourne
// l'objet { ref, title } d'un item (référence pour data-bible-ref + libellé affiché).
function renderBibleBookList(candidates, entry) {
  let html = '';
  for (const b of candidates.slice(0, 20)) {
    const { ref, title } = entry(b);
    html += `<div class="content-item" data-bible-ref='${ref}'><span class="item-title">${esc(title)}</span></div>`;
  }
  return html;
}

function bibleQuery() {
  return document.getElementById('bibleSearchInput').value.trim();
}

// Réaffiche la liste de la Bible hors saisie : au lancement, après un changement
// de traduction ou de contenus. Des résultats de recherche affichés restent en
// place, sauf ceux du livre ouvert, dont le nom a pu changer.
function refreshBibleList() {
  if (!bibleQuery() || state.openBibleBook !== null || !state.bibleCode) return updateBibleList(false);
}

document.getElementById('bibleSearchInput').addEventListener('input', () => updateBibleList(true));

// Affiche la liste d'après le champ de recherche et le livre ouvert. `load` :
// charge aussi le chapitre que la saisie désigne sans ambiguïté.
async function updateBibleList(load) {
  const q = bibleQuery();
  const list = document.getElementById('bibleList');
  if (!state.bibleCode) {
    setBrowseHead('bible');
    list.innerHTML = searchPrompt('list.noBibleAvailable');
    return;
  }

  const code = state.bibleCode;
  let books;
  try {
    books = await loadBibleBooks(code);
  } catch (err) {
    list.innerHTML = `<div class="search-empty search-prompt">${esc(String(err))}</div>`;
    return;
  }
  // La saisie ou la traduction a pu changer pendant le chargement.
  if (q !== bibleQuery() || code !== state.bibleCode) return;

  const open = openBookName(books);
  // Livre ouvert : un numéro seul désigne un de ses chapitres.
  const chapter = open === null ? null : chapterOnly(q);
  const inBook = chapter !== null;
  // Une saisie qui nomme un livre cherche dans toute la Bible : le nom du livre
  // ouvert ne doit pas coiffer les résultats d'un autre.
  setBrowseHead('bible', !q || inBook ? open : null);
  if (!q) {
    if (open !== null) renderChapterGrid(open);
    else renderBibleBooks(books);
    return;
  }
  if (inBook) {
    if (chapter < 1 || chapter > bibleChapterCounts[code].get(open)) {
      list.innerHTML = searchPrompt('list.noResult');
      return;
    }
    renderChapterGrid(open, chapter);
    if (load) fetchBibleChapter({ book: open, chapter });
    return;
  }

  const ref = resolveRef(q, books);

  if (ref) {
    const candidates = ref.ambiguous ? ref.candidates : [ref.book];
    list.innerHTML = renderBibleBookList(candidates, b => ({
      ref: bibleRefAttr(b, ref.chapter),
      title: `${b} ${ref.chapter}`,
    }));
    if (candidates.length === 1) {
      list.querySelector('.content-item').classList.add('active');
      if (load) fetchBibleChapter({ book: candidates[0], chapter: ref.chapter });
    }
    return;
  }

  const matches = findBooks(books, q, false).slice(0, 20);
  if (!matches.length) { list.innerHTML = searchPrompt('list.noBook'); return; }
  list.innerHTML = renderBibleBookList(matches, b => ({
    ref: bibleRefAttr(b, 1),
    title: b,
  }));
}

// Tous les livres de la traduction. Celui qui n'a qu'un chapitre l'ouvre
// directement : sa ligne n'a donc pas de chevron.
function renderBibleBooks(books) {
  const counts = bibleChapterCounts[state.bibleCode];
  document.getElementById('bibleList').innerHTML = books.map(b => counts.get(b) > 1
    ? `<div class="content-item browse-row" data-action="openBibleBook" data-bible-book="${esc(b)}" data-arg="${esc(b)}"><span class="item-title">${esc(b)}</span>${BROWSE_CHEVRON}</div>`
    : `<div class="content-item browse-row" data-bible-ref='${bibleRefAttr(b, 1)}'><span class="item-title">${esc(b)}</span></div>`
  ).join('');
  markActiveChapter();
}

// Grille des chapitres d'un livre. `chapter` : chapitre désigné par la saisie, à
// marquer sans attendre son chargement ; à défaut, celui qui est affiché.
function renderChapterGrid(book, chapter) {
  const cells = Array.from({ length: bibleChapterCounts[state.bibleCode].get(book) }, (_, i) =>
    `<div class="chapter-cell${i + 1 === chapter ? ' active' : ''}" data-bible-ref='${bibleRefAttr(book, i + 1)}'>${i + 1}</div>`);
  document.getElementById('bibleList').innerHTML = `<div class="chapter-grid">${cells.join('')}</div>`;
  if (!chapter) markActiveChapter();
}

// Marque, dans le parcours, le chapitre affiché dans la zone centrale.
function markActiveChapter() {
  const cur = state.bible?.ref;
  document.querySelectorAll('#bibleList :is(.chapter-cell, .browse-row)[data-bible-ref]').forEach(el => {
    const ref = JSON.parse(el.dataset.bibleRef);
    el.classList.toggle('active', !!cur && ref.book === cur.book && ref.chapter === cur.chapter);
  });
}

function openBibleBook(name) {
  const books = bibleBooksCache[state.bibleCode];
  state.openBibleBook = { name, rank: books.indexOf(name), total: books.length };
  return updateBibleList(false);
}

// Nom du livre ouvert dans la traduction courante, null si aucun. S'il n'y existe
// pas (voir bookIn), le livre se referme.
function openBookName(books) {
  const open = state.openBibleBook;
  if (!open) return null;
  const name = bookIn(books, open);
  state.openBibleBook = name && { name, rank: books.indexOf(name), total: books.length };
  return name;
}

function closeBibleBook() {
  browseReturnTo = state.openBibleBook.name;
  state.openBibleBook = null;
  document.getElementById('bibleSearchInput').value = '';
  return updateBibleList(false);
}

document.getElementById('bibleList').addEventListener('click', e => {
  const refItem = e.target.closest('[data-bible-ref]');
  if (!refItem) return;
  const ref = JSON.parse(refItem.getAttribute('data-bible-ref'));
  document.querySelectorAll('#bibleList .active').forEach(el => el.classList.remove('active'));
  refItem.classList.add('active');
  fetchBibleChapter(ref);
});

async function selectBibleCode(btn, code) {
  document.querySelectorAll('#bibleTranslations .filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  setBibleSegIndex(bibleTranslationsList.findIndex(x => x.code === code));
  state.bibleCode = code;
  _saveDefaultBible(code);
  // Une traduction illisible est signalée dans la liste par la lecture du chapitre.
  await loadBibleBooks(code).catch(() => {});
  if (code !== state.bibleCode) return;
  refreshBibleList();

  // Aucun chapitre affiché : rien à recharger.
  if (!state.bible) return;

  // On recharge le chapitre courant dans la nouvelle traduction depuis l'état
  // (state.bible), pas depuis le champ de recherche qui ne contient souvent
  // qu'un nom de livre. Le verset en projection y est reprojeté.
  fetchBibleChapter(state.bible.ref, { reproject: true });
}

// Affiche un chapitre dans la traduction courante. `rank` et `total` situent le
// livre dans la traduction d'où vient la référence, quand ce n'est plus celle-ci.
// `reproject` : le verset en projection passe dans cette traduction.
async function fetchBibleChapter({ book, chapter, rank, total }, { show = true, reproject = false } = {}) {
  const seq = ++bibleReqSeq;
  const code = state.bibleCode;
  const q = bibleQuery();
  let ref, data;
  try {
    const books = await loadBibleBooks(code);
    const name = bookIn(books, { name: book, rank, total }) ?? book;
    ref = { book: name, chapter, rank: books.indexOf(name), total: books.length };
    data = await apiBibleChapter(code, name, chapter);
  } catch (err) {
    // La liste répond déjà à une autre saisie.
    if (seq !== bibleReqSeq || q !== bibleQuery()) return;
    document.getElementById('bibleList').innerHTML = `<div class="search-empty search-prompt">${esc(String(err))}</div>`;
    return;
  }
  if (seq !== bibleReqSeq) return;

  // Verset à reprojeter, lu maintenant : l'opérateur a pu en projeter un autre ou
  // masquer la projection pendant le chargement.
  const live = reproject && state.projection?.type === 'bible' ? state.bible.verses[state.bibleVerse] : null;

  const verses = data.verses.map((text, i) => ({ verse: i + 1, text }));
  state.bible = { ref, verses, bibleCode: code, copyright: data.copyright || '' };
  state.bibleVerse = projectedVerse('bible', shown => shown.bibleCode === code
    && shown.reference === bibleReference(shown.verse));

  const title = `${ref.book} ${chapter}:1` + (verses.length > 1 ? `-${verses.length}` : '');
  document.getElementById('bibleHeader').style.display = '';
  updateEmptyState();
  document.getElementById('bibleTitle').textContent = title;
  renderBibleSubtitle();
  renderBibleTranslations();
  // L'onglet a pu changer pendant le chargement.
  if (show && state.activeTab === 'bible') showPanel('panelBible');
  renderBibleVerses(verses);
  markActiveChapter();

  // Reprojection après changement de traduction. On vise le même numéro de
  // verset ; si la versification diffère (numéro absent, ou texte trop éloigné),
  // on cherche le verset le plus proche par similarité de texte. À défaut on
  // laisse l'ancien verset projeté.
  if (live) {
    const { verse: num, text } = live;
    const sameNumIdx = verses.findIndex(v => v.verse === num);
    // Si le verset au même numéro ressemble fortement à la source, on le garde
    // directement (cas aligné, fréquent) ; sinon on élargit la recherche.
    let idx = sameNumIdx;
    if (sameNumIdx >= 0) {
      const sim = tokenSimilarity(verseTokens(text), new Set(verseTokens(verses[sameNumIdx].text)));
      if (sim < 0.2) idx = bestVerseMatch(verses, num, text);
    } else {
      idx = bestVerseMatch(verses, num, text);
    }
    if (idx >= 0) projectBibleVerse(idx);
  }
}

// Sous-titre = nom lisible de la traduction (résolu via bibleNames), sinon le
// code, suivi de son crédit ou de sa licence (champ bible_copyright du JSON, ex.
// CC BY-NC-ND), dans le même style que le reste du kicker.
function renderBibleSubtitle() {
  const { bibleCode, copyright } = state.bible;
  document.getElementById('bibleSubtitle').textContent =
    t('bible.subtitle', { name: bibleName(bibleCode) }) + (copyright ? ' - ' + copyright : '');
}

// Référence projetée du verset de rang `i` du chapitre ouvert.
function bibleReference(i) {
  const { ref, verses } = state.bible;
  return `${ref.book} ${ref.chapter}:${verses[i]?.verse}`;
}

function renderBibleVerses(verses) {
  const list = document.getElementById('bibleVerseList');
  const bibleOnScreen = state.projection?.type === 'bible';
  list.innerHTML = verses.map((v, i) => {
    const isLive = bibleOnScreen && i === state.bibleVerse;
    return `<div class="list-item bible-verse-item${isLive ? ' active' : ''}" data-verse="${i}" data-action="projectBibleVerse">
      <div class="strophe-index">
        <div class="strophe-action">${isLive ? livePill() : ''}</div>
        <span class="bible-verse-number">${v.verse}</span>
      </div>
      <span class="bible-verse-text">${esc(v.text)}</span>
    </div>`;
  }).join('');
  syncLiveList(list);
}

function projectBibleVerse(i) {
  const v = state.bible?.verses[i];
  if (!v) return;
  state.bibleVerse = i;
  project({
    type: 'bible',
    verse: i,
    bibleCode: state.bible.bibleCode,
    // Nom lisible de la traduction pour l'en-tête de projection (le code sert
    // de repli si la bible n'expose pas de nom).
    bibleName: bibleName(state.bible.bibleCode),
    translationLabel: t('projection.translation', { name: bibleName(state.bible.bibleCode) }),
    reference: bibleReference(i),
    text: v.text,
    copyright: state.bible?.copyright || '',
  });
}
