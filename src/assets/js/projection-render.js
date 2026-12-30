/**
 * projection-render.js - rendu du contenu projeté, commun à la fenêtre de
 * projection et à l'aperçu de l'opérateur.
 *
 * Dépendances globales : esc (utils.js), mediaUrl (api.js), pdfjsLib (vendor).
 */

// Numéro du dernier contenu demandé : un média prêt trop tard est abandonné.
let _contentSeq = 0;

// `pdfBox` : place maximale d'une page PDF en pixels, l'écran entier par défaut.
function renderProjectionContent(state, container, pdfBox) {
  const seq = ++_contentSeq;
  const isActive = state && state.type && state.type !== 'blank';

  if (!isActive) {
    container.classList.remove('active', 'media-mode');
    container.innerHTML = '';
    return;
  }

  if (state.type === 'pdf') {
    showMedia(container, seq, isCurrent => renderPdfPage(state, isCurrent, pdfBox));
    return;
  }
  if (state.type === 'image') {
    showMedia(container, seq, () => loadImage(state));
    return;
  }

  container.classList.add('active');
  container.classList.remove('media-mode');
  container.innerHTML = '';

  // Pied de page de crédit : auteur pour les chants, mention bible_copyright
  // pour les versets. Rendu seulement quand la donnée est présente.
  const footer = state.copyright
    ? `<div class="copyright">${esc(state.copyright)}</div>`
    : '';

  if (state.type === 'song') {
    const div = document.createElement('div');
    div.className = 'content-text';
    const bookPart = [state.songbook_code, state.source_number ?? ''].filter(Boolean).join(' ');
    const labels = state.verseLabels && state.verseLabels.length
      ? state.verseLabels
      : [String(state.verse + 1)];
    // Sans libellés, le repli n'a qu'une entrée : la strophe en cours.
    const current = labels.length > 1 ? state.verse : 0;
    const planHtml = labels.map((l, i) =>
      `<span class="plan-part${i === current ? ' is-current' : ''}">${esc(l)}</span>`
    ).join(' ');
    const headerBase = [bookPart, state.title].filter(Boolean).map(esc).join(' - ');
    const titleHtml = headerBase ? `<span class="reference-title">${headerBase}</span>` : '';
    div.innerHTML = `
      <div class="verse-text"><div class="verse-inner">${esc(state.verseText || '')}</div></div>
      <div class="reference song-reference">${titleHtml}<span class="reference-plan">${planHtml}</span></div>
      ${footer}`;
    container.appendChild(div);
    scheduleFit(div.querySelector('.verse-text'), div.querySelector('.verse-inner'), '--song-font-size');
    return;
  }

  if (state.type === 'bible') {
    const div = document.createElement('div');
    div.className = 'content-text';
    div.innerHTML = `
      <div class="bible-text"><div class="bible-inner">${esc(state.text || '')}</div></div>
      <div class="reference">${esc(state.reference || '')} (${esc(state.translationLabel || state.bibleName || state.bibleCode || '')})</div>
      ${footer}`;
    container.appendChild(div);
    scheduleFit(div.querySelector('.bible-text'), div.querySelector('.bible-inner'), '--bible-font-size');
    return;
  }
}

/**
 * Affiche un média une fois prêt : le contenu précédent reste à l'écran pendant
 * le chargement, pour ne pas projeter d'écran vide entre deux pages ou images.
 * Un média illisible vide l'écran : l'ancien contenu passerait pour le nouveau.
 */
async function showMedia(container, seq, load) {
  const isCurrent = () => seq === _contentSeq;
  let media = null;
  try {
    media = await load(isCurrent);
  } catch (e) {
    console.error('Media render failed', e);
  }
  if (!isCurrent()) return;
  container.classList.add('active', 'media-mode');
  container.replaceChildren(...(media ? [media] : []));
}

// Adresse d'un PDF ou d'une image. `rev` (voir openMedia, media.js) la rend différente à
// chaque ouverture : sans lui, la WebView ressortirait l'ancien contenu d'un fichier
// remplacé. Le protocole asset l'ignore.
async function mediaSource(kind, { filename, rev }) {
  const url = await mediaUrl(kind, filename);
  return rev ? `${url}?rev=${rev}` : url;
}

async function loadImage(file) {
  const img = document.createElement('img');
  img.className = 'proj-image';
  img.src = await mediaSource('images', file);
  await img.decode();
  return img;
}

// Ajustement du texte affiché, à rejouer quand la police change.
let _currentFit = null;

/**
 * Ajuste la taille de police du corps pour qu'il tienne dans le slide. Réduit la
 * police par dichotomie tant que le contenu déborde de la zone disponible.
 */
/**
 * Lance fitBodyText immédiatement puis le rejoue sur la frame suivante.
 *
 * Le rejeu couvre le cas (observé dans la WebView Tauri) où la requête de
 * conteneur (`container-type: size` sur #screen) n'est pas encore résolue au
 * moment du rendu : `getComputedStyle().fontSize` renverrait alors une base cqh
 * fausse (résolue contre le viewport), ce qui empêcherait toute réduction. Une
 * fois la mise en page établie, le second passage corrige la taille.
 */
function scheduleFit(box, inner, varName) {
  _currentFit = () => {
    if (!box.isConnected) return;
    fitBodyText(box, inner, varName);
    balanceSlideCenter(box);
  };
  _currentFit();
  requestAnimationFrame(_currentFit);
}

/**
 * Mesure l'écart entre la place prise au-dessus du bloc texte (référence) et
 * celle prise en dessous (crédit), en pixels de mise en page. La CSS s'en sert
 * pour centrer le texte sur le slide entier quand le centrage vertical est choisi.
 */
function balanceSlideCenter(box) {
  const slide = box.parentElement;
  const s = slide.getBoundingClientRect();
  if (s.height <= 0) return;
  const b = box.getBoundingClientRect();
  // Les rectangles subissent l'échelle (transform) du slide : on la retire.
  const unscale = slide.offsetHeight / s.height;
  const bias = ((b.top - s.top) - (s.bottom - b.bottom)) * unscale;
  box.style.setProperty('--slide-center-bias', bias + 'px');
}

/**
 * Charge la police choisie, puis réajuste le texte affiché : mesuré avant la fin
 * du chargement, il l'aurait été avec la police de repli. Charger la police sans
 * attendre qu'un texte l'utilise la rend prête dès la première diapositive.
 */
async function refitSlideFont() {
  const family = getComputedStyle(document.documentElement).getPropertyValue('--slide-font');
  try {
    await Promise.all([400, 700].map(weight => document.fonts.load(`${weight} 1em ${family}`)));
  } catch (e) { console.error('Projection font:', e); }
  _currentFit?.();
}

/** Hauteur du conteneur de requête (élément avec container-type) le plus proche. */
function queryContainerHeight(el) {
  for (let n = el; n; n = n.parentElement) {
    if (getComputedStyle(n).containerType === 'size') return n.clientHeight;
  }
  return 0;
}

function fitBodyText(box, inner, varName) {
  if (!box || !inner) return;
  box.style.removeProperty(varName);
  let base = parseFloat(getComputedStyle(box).fontSize);
  // Plafond calculé directement depuis le conteneur de requête (8cqh = 8 % de sa
  // hauteur). Garde-fou contre une résolution cqh fautive de la WebView : la base
  // ne peut jamais excéder la valeur attendue à l'échelle du slide.
  const qh = queryContainerHeight(box);
  if (qh > 0) base = Math.min(base || Infinity, qh * 0.08);
  if (!base || base <= 0 || !isFinite(base)) return;
  if (box.clientWidth <= 0 || box.clientHeight <= 0) return;
  box.style.setProperty(varName, base + 'px');

  const fits = () =>
    inner.scrollWidth <= box.clientWidth + 1 && inner.scrollHeight <= box.clientHeight + 1;

  if (fits()) return;

  let lo = 1, hi = base, best = 1;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    box.style.setProperty(varName, mid + 'px');
    if (fits()) { best = mid; lo = mid; } else { hi = mid; }
  }
  box.style.setProperty(varName, best + 'px');
}

// Derniers documents PDF ouverts, du moins au plus récemment utilisé. Chacun garde ses
// données en mémoire : au-delà de PDF_CACHE_MAX, le plus ancien est détruit. Le cache
// garde la promesse, pour qu'un document demandé deux fois de suite ne soit lu qu'une.
const PDF_CACHE_MAX = 3;
const _pdfDocCache = new Map();

function _loadPdfDoc(file) {
  const key = JSON.stringify([file.filename, file.rev]);
  const doc = _pdfDocCache.get(key) || _openPdfDoc(file);
  _pdfDocCache.delete(key);
  _pdfDocCache.set(key, doc);
  // Un échec n'est pas gardé : le fichier peut être réparé ou remis en place.
  doc.catch(() => { if (_pdfDocCache.get(key) === doc) _pdfDocCache.delete(key); });
  if (_pdfDocCache.size > PDF_CACHE_MAX) {
    const [oldest, old] = _pdfDocCache.entries().next().value;
    _pdfDocCache.delete(oldest);
    old.then(d => d.destroy()).catch(() => {});
  }
  return doc;
}

async function _openPdfDoc(file) {
  const url = await mediaSource('pdf', file);
  return pdfjsLib.getDocument({ url }).promise;
}

// Rend une page PDF dans un canvas, aussi grande que possible dans `width` × `height`
// pixels. Une page très haute n'est donc pas agrandie sur toute la largeur, dans un canvas
// de plus de cent mégapixels.
async function _renderPdfPageToCanvas(page, canvas, width, height) {
  const viewport = _sizePdfCanvas(page, canvas, width, height);
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
}

// Donne au canvas la taille de la page, sans la dessiner. Renvoie son viewport.
function _sizePdfCanvas(page, canvas, width, height = Infinity) {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(width / base.width, height / base.height) });
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  return viewport;
}

/** Rend la page `file.page` d'un PDF dans un nouveau canvas, ou null si `isCurrent` devient faux. */
async function renderPdfPage(file, isCurrent, box = _screenBox()) {
  let waited = 0;
  while (!window.pdfjsLib && waited < 5000) {
    await new Promise(r => setTimeout(r, 50));
    waited += 50;
    if (!isCurrent()) return null;
  }
  if (!window.pdfjsLib) throw new Error('pdf.js unavailable');
  const doc = await _loadPdfDoc(file);
  if (!isCurrent()) return null;
  const page = await doc.getPage(file.page);
  if (!isCurrent()) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'proj-pdf';
  await _renderPdfPageToCanvas(page, canvas, box.width, box.height);
  return canvas;
}

function _screenBox() {
  const ratio = window.devicePixelRatio || 1;
  return { width: Math.max(window.screen.width, 1920) * ratio, height: Math.max(window.screen.height, 1080) * ratio };
}
