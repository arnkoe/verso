/**
 * preview.js - aperçu de la projection et marquage de ce qui est projeté.
 */

// ─── MASQUAGE DE LA PROJECTION ───────────────────────────────────────────────

function hideProjection() {
  project({ type: 'blank', ...(lastActiveProjection && { previous: lastActiveProjection }) });
}

// ─── PRÉVISUALISATION ────────────────────────────────────────────────────────

// L'aperçu passe par le rendu de la projection : même contenu, mêmes règles quand un
// média tarde ou se révèle illisible.
function updatePreview(s) {
  renderProjectionContent(s, document.getElementById('previewContent'), PREVIEW_PDF_BOX);
  scalePreview();
}

// Taille de référence du slide, comme --ref-w et --ref-h dans projection.html.
const SLIDE_REF_W = 1600;
const SLIDE_REF_H = 900;

// Place donnée à une page PDF, en pixels : bien assez pour le cadre de l'aperçu.
const PREVIEW_PDF_BOX = { width: SLIDE_REF_W, height: SLIDE_REF_H };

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
