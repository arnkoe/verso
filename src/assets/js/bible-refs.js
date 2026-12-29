/**
 * bible-refs.js - noms de livres, références et rapprochement de versets.
 *
 * Fonctions pures, sans DOM ni appel Tauri : testées par tests/js/.
 * Chargé avant operator.js.
 */

// Retire les accents en conservant les espaces (pour la recherche multi-mots,
// titres de chants…). La variante `stripAccents` colle les espaces : adaptée aux
// références bibliques ("1 chr" → "1chr") mais pas aux titres.
function foldAccents(s) {
  return s.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    // Unifie les apostrophes typographiques (’ ‘ ʼ) avec l'apostrophe droite.
    .replace(/[’‘ʼ]/g, "'");
}

function stripAccents(s) {
  return foldAccents(s).replace(/\s+/g, '');
}

function findBooks(books, needle, requiresLeadingDigit = false) {
  const n = stripAccents(needle);
  const exact = [], prefix = [], contains = [];
  for (const book of books) {
    const b = stripAccents(book);
    if (requiresLeadingDigit && !/^\d/.test(b)) continue;
    if (b === n) exact.push(book);
    else if (b.startsWith(n)) prefix.push(book);
    else if (b.includes(n)) contains.push(book);
  }
  if (exact.length)  return exact;
  if (prefix.length) return prefix;
  return contains;
}

// Nom, dans une autre traduction, du livre `name` qui occupe le rang `rank` parmi
// `total` livres dans la sienne. Il peut changer (« Psaume », « Psaumes ») : le
// retrouve par son nom, sinon par son rang quand les deux Bibles ont autant de
// livres. À défaut, null.
function bookIn(books, { name, rank, total }) {
  if (books.includes(name)) return name;
  return findBooks(books, name)[0] ?? (books.length === total ? books[rank] : null) ?? null;
}

// Résout une saisie « livre chapitre » (l'opérateur cible toujours un chapitre,
// jamais un verset précis ; un éventuel « :verset » est toléré mais ignoré).
function resolveRef(q, books) {
  const m = q.match(/^(\d?\s*[A-Za-zÀ-ÿ]+\.?)\s*(\d+)(?::\d+(?:-\d+)?)?$/u);
  if (!m) return null;
  const bookRaw = m[1].trim();
  const chapter = parseInt(m[2], 10);

  const dm = bookRaw.match(/^(\d)\s*(.+)$/u);
  let candidates;
  if (dm) {
    candidates = findBooks(books, dm[1] + dm[2], true);
    if (!candidates.length) candidates = findBooks(books, dm[2], true);
  } else {
    candidates = findBooks(books, bookRaw, false);
  }
  if (!candidates.length) return null;
  if (candidates.length > 1) return { ambiguous: true, candidates, chapter };
  return { book: candidates[0], chapter };
}

// Ensemble de mots-outils français trop fréquents pour discriminer un verset.
const VERSE_STOPWORDS = new Set(
  'le la les un une des de du et a au aux en que qui ne se sa son ses ce cette ces il elle ils elles je tu nous vous on y pour par sur dans avec sans est sont fut'
    .split(' '));

// Tokens significatifs d'un verset (sans accents, sans ponctuation, sans
// mots-outils, sans mots d'une seule lettre).
function verseTokens(text) {
  return foldAccents(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1 && !VERSE_STOPWORDS.has(w));
}

// Similarité de Jaccard entre deux ensembles de tokens (0 à 1).
function tokenSimilarity(aTokens, bSet) {
  if (!aTokens.length || !bSet.size) return 0;
  let inter = 0;
  const seen = new Set();
  for (const w of aTokens) {
    if (seen.has(w)) continue;
    seen.add(w);
    if (bSet.has(w)) inter++;
  }
  const union = seen.size + bSet.size - inter;
  return union ? inter / union : 0;
}

// Cherche dans `verses` l'index du verset le plus proche de `srcText`, en se
// limitant à une fenêtre autour de `num` (±SEARCH). Renvoie -1 si aucun verset
// ne dépasse le seuil de similarité. Sert à rattraper les décalages de
// versification entre traductions.
function bestVerseMatch(verses, num, srcText) {
  const WINDOW = 2;       // versets de part et d'autre du numéro d'origine
  const THRESHOLD = 0.1;  // similarité minimale pour accepter une correspondance
  const src = verseTokens(srcText);
  if (!src.length) return -1;
  let bestIdx = -1, bestScore = THRESHOLD;
  for (let i = 0; i < verses.length; i++) {
    if (Math.abs(verses[i].verse - num) > WINDOW) continue;
    const score = tokenSimilarity(src, new Set(verseTokens(verses[i].text)));
    if (score > bestScore) { bestScore = score; bestIdx = i; }
  }
  return bestIdx;
}
