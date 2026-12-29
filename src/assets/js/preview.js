/**
 * preview.js - aperçu de la projection et marquage de ce qui est projeté.
 */

// ─── MASQUAGE DE LA PROJECTION ───────────────────────────────────────────────

function hideProjection() {
  project({ type: 'blank', ...(lastActiveProjection && { previous: lastActiveProjection }) });
}

// ─── PRÉVISUALISATION ────────────────────────────────────────────────────────

function updatePreview(s) {
  const el = document.getElementById('previewContent');
  el.classList.remove('preview-fullbleed');
  if (!s || s.type === 'blank') {
    el.innerHTML = '';
    scalePreview();
    return;
  }
  if (s.type === 'song' || s.type === 'bible') {
    renderProjectionContent(s, el);
    scalePreview();
    return;
  }
  if (s.type === 'pdf') {
    el.innerHTML = '';
    el.classList.add('preview-fullbleed');
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
    el.appendChild(canvas);
    renderPreviewPdf(canvas, s.filename, s.page);
    scalePreview();
    return;
  }
  if (s.type === 'image') {
    el.innerHTML = '';
    el.classList.add('preview-fullbleed');
    mediaUrl('images', s.filename).then(url => {
      el.innerHTML = `<img src="${esc(url)}" style="width:100%;height:100%;object-fit:contain;display:block;">`;
    });
    scalePreview();
    return;
  }
  el.innerHTML = '';
  scalePreview();
}

// Taille de référence du slide, comme --ref-w et --ref-h dans projection.html.
const SLIDE_REF_W = 1600;
const SLIDE_REF_H = 900;

function scalePreview() {
  const mon = document.getElementById('previewMonitor');
  const stage = document.getElementById('previewStage');
  if (!mon || !stage) return;
  stage.style.width  = SLIDE_REF_W + 'px';
  stage.style.height = SLIDE_REF_H + 'px';
  const scale = Math.min(mon.clientWidth / SLIDE_REF_W, mon.clientHeight / SLIDE_REF_H);
  const offsetX = (mon.clientWidth - SLIDE_REF_W * scale) / 2;
  // Le contenu reste aligné en haut dans le retour projection. Le cadre 16/10
  // absorbe simplement l'espace restant sous le slide 16/9.
  stage.style.transform = `translate(${offsetX}px, 0) scale(${scale})`;
}

window.addEventListener('resize', scalePreview);

const _previewPdfCache = new Map();
let _previewPdfSeq = 0;
async function renderPreviewPdf(canvas, filename, pageNum) {
  const seq = ++_previewPdfSeq;
  if (!window.pdfjsLib) return;
  try {
    const doc = await _loadPdfDoc(filename, _previewPdfCache);
    if (seq !== _previewPdfSeq) return;
    const page = await doc.getPage(pageNum);
    if (seq !== _previewPdfSeq) return;
    await _renderPdfPageToCanvas(page, canvas, 1470);
  } catch (e) {
    console.error('Preview PDF render failed', e);
  }
}

// Met à jour les items d'une liste : marque comme live celui qui matche et
// démarque les autres, puis fait défiler la sélection à vue. Le scroll est
// effectué après la mise à jour complète de la sélection (et en douceur) pour
// éviter que l'ancien verset reste visible pendant le défilement.
function syncList(selector, matchFn) {
  let target = null;
  document.querySelectorAll(selector).forEach(el => {
    const live = matchFn(el);
    setLive(el, live);
    if (live) target = el;
  });
  if (target) target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// Une seule liste porte le repère : celle du contenu à l'écran. songVerse et
// bibleVerse valent -1 si le chant ou le chapitre ouvert n'est pas celui projeté.
function syncActiveItems(s) {
  if (!s) return;
  syncList('#verseList .strophe-item', el =>
    s.type === 'song' && s.verse === state.songVerse && parseInt(el.dataset.verse) === s.verse);
  syncList('#bibleVerseList .bible-verse-item', el =>
    s.type === 'bible' && s.verse === state.bibleVerse && parseInt(el.dataset.verse) === s.verse);
  syncList('#pdfPageList .pdf-page-item', el =>
    s.type === 'pdf' && s.filename === state.pdf?.filename && parseInt(el.dataset.page) === s.page);
  syncList('#imagePreview .strophe-item', el =>
    s.type === 'image' && el.dataset.imagePreview === s.filename);
}
