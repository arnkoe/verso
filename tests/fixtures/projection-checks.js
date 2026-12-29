// Contrôles automatiques de la projection : la fenêtre opérateur (fixture Parcours) et la
// page de projection sont ouvertes ensemble et reliées comme par le Rust. Outils communs
// dans operator-checks.js ; `?only=texte` filtre les cas. PDF et images : media/.

// Les cas de la fenêtre opérateur ont leur propre page.
CASES.length = 0;

const MEDIA_URL = new URL('media/', location.href).href;

// Fichiers présents dans les dossiers pdf/ et images/, modifiables ensuite.
function setMedia(o, { pdf = [], images = [] }) {
  const folder = { pdf: [...pdf], images: [...images] };
  const byName = (a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1);
  o.handlers.list_content = ({ kind }) => [...(folder[kind] || [])].sort(byName).map(filename => ({ filename, label: filename }));
  o.handlers.media_path = ({ kind, filename }) => {
    if (!folder[kind].includes(filename)) throw 'Fichier introuvable';
    return (o.mediaBase || MEDIA_URL) + encodeURIComponent(filename);
  };
  return folder;
}

// Ouvre la page de projection à la taille d'un écran, reliée à l'opérateur `o` : états,
// thème et disposition passent de l'une à l'autre.
async function openScreen(o, size = [1920, 1080]) {
  const frame = document.createElement('iframe');
  [frame.width, frame.height] = size;
  window.__screenHandlers = Object.fromEntries(['get_projection_state', 'set_projection_state', 'media_path']
    .map(cmd => [cmd, args => (o.handlers[cmd] ? o.handlers[cmd](args) : null)]));
  frame.src = 'projection.html';
  document.body.append(frame);
  const w = frame.contentWindow;
  for (let i = 0; ; i++) {
    try { if (w.document.readyState === 'complete' && w.eval('typeof applyState') === 'function') break; } catch (_) { /* pas encore chargée */ }
    if (i > 300) throw new Error('projection non chargée');
    await sleep(10);
  }
  for (const name of ['projection-update', 'projection-layout-changed', 'theme-changed']) {
    o.w.__TAURI__.event.listen(name, e => { if (frame.isConnected) w.__TAURI__.event.emit(name, structuredClone(e.payload)); });
  }
  let closed = 0;
  w.__TAURI__.window.getCurrentWindow = () => ({ close: () => { closed++; } });
  await sleep(30);
  const $ = selector => w.document.querySelector(selector);
  const s = {
    w, frame, $, errors: w.__fixtureErrors, delay: w.__fixtureDelay, fail: w.__fixtureThrow,
    get: code => w.eval(code),
    el: $('#screen'),
    closed: () => closed,
    key: (key, options = {}) => w.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })),
    close: () => frame.remove(),
  };
  (o.screens ||= []).push(s);
  return s;
}

// Couleur [r, v, b, a] d'un canvas ou d'une image, à une position donnée de 0 à 1.
function pixel(el, x = 0.5, y = 0.5) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
  const [w, h] = [el.naturalWidth ?? el.width, el.naturalHeight ?? el.height];
  if (!w || !h) return null;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(el, Math.floor(x * (w - 1)), Math.floor(y * (h - 1)), 1, 1, 0, 0, 1, 1);
  return [...ctx.getImageData(0, 0, 1, 1).data];
}

const isColor = (p, [r, g, b]) => !!p && Math.abs(p[0] - r) < 40 && Math.abs(p[1] - g) < 40 && Math.abs(p[2] - b) < 40;
const RED = [255, 0, 0], BLUE = [0, 0, 255];

// Ce qu'on voit dans `el` (#screen ou #previewContent) : 'vide', 'pdf', 'image', ou le texte.
function shown(el) {
  const canvas = el.querySelector('canvas');
  if (canvas) return pixel(canvas, 0.02, 0.98)?.[3] ? 'pdf' : 'vide';
  const img = el.querySelector('img');
  if (img) return img.complete && img.naturalWidth ? 'image' : 'vide';
  return el.textContent.trim().replace(/\s+/g, ' ') || 'vide';
}

// Attend que `test` soit vrai (rendus de PDF et décodages d'images), 6 s au plus.
async function until(test, what) {
  for (let i = 0; i < 600; i++) {
    if (test()) return;
    await sleep(10);
  }
  throw new Error(`jamais arrivé : ${what}`);
}

const preview = o => o.$('#previewContent');

// Note, à chaque changement du contenu, s'il est vide. Renvoie la liste des états vus.
function watch(el) {
  const seen = [];
  new (el.ownerDocument.defaultView.MutationObserver)(() => seen.push(shown(el))).observe(el, { childList: true });
  return seen;
}

async function openPdf(o, name, pages) {
  await o.click(o.$$('#pdfList .content-item').find(el => el.dataset.arg === name));
  if (pages) await until(() => o.$$('#pdfPageList .pdf-page-item').length === pages, `${pages} pages de ${name}`);
}
async function openImage(o, name) {
  await o.click(o.$$('#imageList .content-item').find(el => el.dataset.arg === name));
}

// ─── ANOMALIES TRANSMISES PAR LA CAMPAGNE « OPÉRATEUR » ──────────────────────

check('PDF : le PDF projeté rouvert garde son repère', async o => {
  setMedia(o, { pdf: ['melange.pdf', 'nombreuses.pdf'] });
  await o.tab('pdf');
  await openPdf(o, 'melange.pdf', 5);
  o.get('projectPdfPage(2)');
  await openPdf(o, 'nombreuses.pdf', 120);
  await openPdf(o, 'melange.pdf', 5);
  same(o.live('#pdfPageList'), [2]);
  await o.key('ArrowDown');
  same([o.projected().page, o.live('#pdfPageList')], [3, [3]]);
  await o.click('#btnHideProjection');
  await openPdf(o, 'nombreuses.pdf', 120);
  await openPdf(o, 'melange.pdf', 5);
  await o.key('ArrowDown');
  same(o.projected().page, 4, 'masqué puis rouvert');
});

check('images : deux clics, réponses dans le désordre', async o => {
  setMedia(o, { images: ['paysage.jpg', 'geante.png'] });
  await o.tab('images');
  o.delay.media_path = ({ filename }) => (filename === 'paysage.jpg' ? 80 : 5);
  openImage(o, 'paysage.jpg');
  openImage(o, 'geante.png');
  await o.settle(150);
  same([o.text('#imageTitle'), o.$('#imagePreview .list-item')?.dataset.imagePreview], ['geante.png', 'geante.png']);
  // Image refermée avant la réponse.
  delete o.delay.media_path;
  o.delay.media_path = () => 60;
  setMedia(o, { images: ['a.png'] });
  await o.tab('images');
  openImage(o, 'a.png');
  o.get("closeMedia('images')");
  await o.settle(100);
  same(o.$('#imagePreview').children.length, 0, 'image refermée');
});

check('PDF et images : recherche tolérante et message sans résultat', async o => {
  const names = ['été.pdf', 'Noe\u0308l 2024.pdf', 'plan_du-culte.pdf'];
  setMedia(o, { pdf: names, images: ['Cœur.png'] });
  await o.tab('pdf');
  const found = async q => { await o.type('#pdfSearchInput', q); return o.texts('#pdfList .item-title').map(s => s.normalize('NFC')); };
  same(await found('ete'), ['été.pdf']);
  same(await found('\u00e9te\u0301'), ['été.pdf']);
  same(await found('no\u00ebl'), ['No\u00ebl 2024.pdf']);
  same(await found('plan du culte'), ['plan_du-culte.pdf']);
  same(await found('.pdf').then(l => l.length), 3);
  same(await found('zzz'), []);
  same(o.text('#pdfList'), 'Aucun résultat');
  same(await found('?!'), [], 'ponctuation seule');
  same(await found('').then(l => l.length), 3);
  await o.tab('images');
  await o.type('#imageSearchInput', 'coeur');
  same(o.texts('#imageList .item-title'), ['Cœur.png']);
  setMedia(o, {});
  await o.type('#imageSearchInput', '');
  await o.tab('images');
  same(o.text('#imageList'), 'Aucune image dans le dossier');
});

for (const [lang, one, many, broken] of [['fr', '1 page', '5 pages', 'Fichier illisible'], ['en', '1 page', '5 pages', 'Unreadable file']]) {
  check(`PDF : fichiers illisibles et nombre de pages (${lang})`, { lang }, async o => {
    const bad = ['vide.pdf', 'faux.pdf', 'mot-de-passe.pdf', 'absent.pdf'];
    setMedia(o, { pdf: ['une-page.pdf', 'melange.pdf', ...bad] });
    o.handlers.media_path = (real => args => { if (args.filename === 'absent.pdf') throw 'Fichier introuvable'; return real(args); })(o.handlers.media_path);
    await o.tab('pdf');
    await openPdf(o, 'une-page.pdf', 1);
    same(o.text('#pdfSubtitle'), one);
    await openPdf(o, 'melange.pdf', 5);
    same(o.text('#pdfSubtitle'), many);
    for (const name of bad) {
      await openPdf(o, name);
      await until(() => !o.text('#pdfPageList').startsWith('Chargement') && !o.text('#pdfPageList').startsWith('Loading') && !o.$('.pdf-page-item'), `message de ${name}`);
      ok(o.text('#pdfPageList').startsWith(broken) || name === 'mot-de-passe.pdf', `${name} : ${o.text('#pdfPageList')}`);
      same([o.text('#pdfTitle'), o.text('#pdfSubtitle')], [name, '']);
      await o.key('Enter');
      same(o.projected(), undefined, `${name} projeté`);
    }
  });
}

check('aperçu : image puis chant aussitôt', async o => {
  setMedia(o, { images: ['paysage.jpg'] });
  await o.tab('images');
  await openImage(o, 'paysage.jpg');
  await o.openSong(1);
  o.get('_mediaUrlCache.clear()');
  o.delay.media_path = 60;
  o.get('projectImage(); projectVerse(0)');
  await o.settle(150);
  ok(shown(preview(o)).includes('Première ligne'), `aperçu : ${shown(preview(o))}`);
});

check('écran : réglage mémorisé illisible', async o => {
  const screens = [{ name: 'Écran', x: 0, y: 0, width: 1920, height: 1080, is_primary: true }, { name: 'Epson', x: 1920, y: 0, width: 1280, height: 720 }];
  o.handlers.list_monitors = () => screens;
  for (const bad of ['"abc"', '{}', '[]', '3', 'true', '{"x":0,"y":0,"width":"1920","height":1080}', 'pas du JSON']) {
    o.w.localStorage.setItem('verso.projectionMonitor', bad);
    same(o.get('_savedScreen()'), null, bad);
    o.get("openSettings('projection')");
    await o.settle();
    same(o.$('#screenSelect').selectedOptions[0].textContent, 'Aucun écran choisi', bad);
    o.get('closeSettings()');
  }
  await o.click('#btnProject');
  same(o.calls('open_projection').at(-1), { x: 1920, y: 0, width: 1280, height: 720 });
  same(JSON.parse(o.w.localStorage.getItem('verso.projectionMonitor')).name, 'Epson', 'écran externe mémorisé');
});

// ─── PDF PROJETÉS ────────────────────────────────────────────────────────────

const PDFS = ['une-page.pdf', 'melange.pdf', 'nombreuses.pdf', 'restreint.pdf', 'police-absente.pdf', 'rotation.pdf',
  'mot-de-passe.pdf', 'vide.pdf', 'faux.pdf', 'tronque.pdf'];

// Projette une page et attend qu'elle remplace le contenu de la projection et de l'aperçu.
async function showPage(o, s, filename, page) {
  const before = [s.el.firstElementChild, preview(o).firstElementChild];
  o.get(`project({ type: 'pdf', filename: ${JSON.stringify(filename)}, page: ${page} })`);
  await until(() => s.el.firstElementChild !== before[0] && preview(o).firstElementChild !== before[1], `${filename} page ${page}`);
}

// Le canvas ou l'image tient entier dans le slide, sans être déformé.
function mediaFits(el, what) {
  const [w, h] = [el.naturalWidth ?? el.width, el.naturalHeight ?? el.height];
  const box = el.getBoundingClientRect(), parent = el.parentElement.getBoundingClientRect();
  ok(box.width <= parent.width + 1 && box.height <= parent.height + 1, `${what} : déborde`);
  same(el.ownerDocument.defaultView.getComputedStyle(el).objectFit, 'contain', what);
  ok(w > 0 && h > 0, `${what} : vide`);
}

check('PDF projeté : toutes les tailles de page, sur chaque écran', async o => {
  setMedia(o, { pdf: PDFS });
  const s = await openScreen(o);
  const ratios = { 1: 595 / 842, 2: 842 / 595, 3: 1280 / 720, 4: 200 / 1600, 5: 1600 / 100 };
  for (const [page, ratio] of Object.entries(ratios)) {
    await showPage(o, s, 'melange.pdf', page);
    for (const [where, el] of [['projection', s.el], ['aperçu', preview(o)]]) {
      const canvas = el.querySelector('canvas');
      mediaFits(canvas, `${where} page ${page}`);
      ok(Math.abs(canvas.width / canvas.height / ratio - 1) < 0.02, `${where} page ${page} : ${canvas.width} × ${canvas.height}`);
      ok(isColor(pixel(canvas, 0.02, 0.98), [217, 230, 255]), `${where} page ${page} : fond absent`);
      ok(canvas.width <= 8192 && canvas.height <= 8192, `${where} page ${page} : canvas de ${canvas.width} × ${canvas.height}`);
    }
    // Aussi nette que l'écran : au moins un pixel de canvas par pixel affiché.
    const canvas = s.el.querySelector('canvas'), box = canvas.getBoundingClientRect();
    ok(canvas.width >= Math.min(box.width, box.height * ratio) * 0.98, `page ${page} : floue (${canvas.width})`);
  }
  await showPage(o, s, 'rotation.pdf', 2);
  const turned = s.el.querySelector('canvas');
  ok(turned.width < turned.height, 'page tournée ignorée');
  await showPage(o, s, 'restreint.pdf', 1);
  same(shown(s.el), 'pdf');
  await showPage(o, s, 'nombreuses.pdf', 120);
  same(shown(s.el), 'pdf');
});

// Part de pixels foncés : le texte de la page.
function ink(canvas) {
  const small = Object.assign(document.createElement('canvas'), { width: 200, height: 140 });
  const ctx = small.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 200, 140);
  ctx.drawImage(canvas, 0, 0, 200, 140);
  const data = ctx.getImageData(0, 0, 200, 140).data;
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] < 120) dark++;
  return dark / (200 * 140);
}

check('PDF projeté : polices non incluses', async o => {
  setMedia(o, { pdf: PDFS });
  const s = await openScreen(o);
  await showPage(o, s, 'police-absente.pdf', 1);
  ok(ink(s.el.querySelector('canvas')) > 0.01, 'Helvetica : texte absent');
  await showPage(o, s, 'police-absente.pdf', 2);
  ok(ink(s.el.querySelector('canvas')) > 0.01, 'chinois : texte absent');
});

check('PDF projeté : fichier illisible, puis lisible', async o => {
  setMedia(o, { pdf: PDFS });
  const s = await openScreen(o);
  for (const name of ['mot-de-passe.pdf', 'vide.pdf', 'faux.pdf']) {
    await showPage(o, s, 'une-page.pdf', 1);
    o.get(`project({ type: 'pdf', filename: '${name}', page: 1 })`);
    await until(() => shown(s.el) === 'vide' && shown(preview(o)) === 'vide', `${name} : écran et aperçu vides`);
  }
  await showPage(o, s, 'une-page.pdf', 1);
  same([shown(s.el), shown(preview(o))], ['pdf', 'pdf']);
});

check('PDF projeté : pages défilées très vite', async o => {
  setMedia(o, { pdf: PDFS });
  await o.tab('pdf');
  await openPdf(o, 'nombreuses.pdf', 120);
  await o.key('Enter');
  const s = await openScreen(o);
  await until(() => shown(s.el) === 'pdf', 'première page');
  const [onScreen, onPreview] = [watch(s.el), watch(preview(o))];
  for (let i = 0; i < 40; i++) {
    o.w.document.body.dispatchEvent(new o.w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    if (i % 8 === 0) await sleep(30);
  }
  same([o.projected().page, o.live('#pdfPageList')], [41, [41]]);
  // La page 41 est celle qu'on voit, comparée à un rendu isolé.
  await sleep(600);
  const reference = await s.get(`renderPdfPage('nombreuses.pdf', 41, () => true).then(c => c.toDataURL())`);
  same(s.el.querySelector('canvas').toDataURL() === reference, true, 'page affichée');
  ok(onScreen.length && !onScreen.includes('vide'), `projection vide pendant le défilement : ${onScreen}`);
  ok(onPreview.length && !onPreview.includes('vide'), `aperçu vide pendant le défilement : ${onPreview}`);
  same(s.el.children.length, 1);
});

check('PDF projeté : documents gardés en mémoire', async o => {
  setMedia(o, { pdf: PDFS });
  for (const w of [o.w]) {
    w.__docs = [];
    w.eval(`{ const open = pdfjsLib.getDocument; Object.defineProperty(window, 'pdfjsLib', { value: { ...pdfjsLib, getDocument(p) {
      const task = open(p); task.promise.then(d => window.__docs.push(d), () => {}); return task; } } }); }`);
  }
  // Même document demandé deux fois de suite : lu une seule fois.
  o.get(`project({ type: 'pdf', filename: 'une-page.pdf', page: 1 }); project({ type: 'pdf', filename: 'une-page.pdf', page: 1 })`);
  await until(() => shown(preview(o)) === 'pdf', 'aperçu');
  await sleep(100);
  same(o.w.__docs.length, 1, 'lectures');
  for (const name of ['melange.pdf', 'restreint.pdf', 'une-page.pdf', 'rotation.pdf', 'police-absente.pdf', 'nombreuses.pdf']) {
    o.get(`project({ type: 'pdf', filename: '${name}', page: 1 })`);
    await sleep(120);
  }
  const alive = o.w.__docs.filter(d => !d.loadingTask.destroyed).length;
  same([alive <= 3, o.get('_pdfDocCache.size') <= 3], [true, true], `${alive} documents ouverts`);
});

check('PDF : vignettes abandonnées et libérées', async o => {
  setMedia(o, { pdf: PDFS });
  o.w.__docs = [];
  o.get(`{ const open = pdfjsLib.getDocument; Object.defineProperty(window, 'pdfjsLib', { value: { ...pdfjsLib, getDocument(p) {
    const task = open(p); task.promise.then(d => window.__docs.push(d), () => {}); return task; } } }); }`);
  await o.tab('pdf');
  // Refermé, puis un autre ouvert, pendant le rendu des vignettes.
  openPdf(o, 'nombreuses.pdf');
  o.get("closeMedia('pdf')");
  await sleep(300);
  same([o.text('#pdfPageList'), o.visible('#pdfHeader')], ['', false], 'refermé pendant la lecture');
  await openPdf(o, 'nombreuses.pdf', 120);
  await openPdf(o, 'melange.pdf', 5);
  await until(() => o.$$('.pdf-page-thumb canvas').length === 5, 'vignettes');
  await sleep(100);
  same(o.w.__docs.filter(d => !d.loadingTask.destroyed).length, 0, 'documents encore ouverts');
  // Vignette d'une page tournée ou très haute : dans son cadre.
  for (const thumb of o.$$('.pdf-page-thumb')) ok(thumb.scrollWidth <= thumb.clientWidth + 1, 'vignette trop large');
});

// ─── IMAGES PROJETÉES ────────────────────────────────────────────────────────

const IMAGES = ['paysage.jpg', 'exif-6.jpg', 'majuscules.JPEG', 'cmjn.jpg', 'transparent.png', 'simple.webp', 'anime.webp',
  'allongee.png', 'haute.png', 'geante.png', 'minuscule.png', 'tronquee.jpg', 'vide.png', 'fausse.png'];

async function showImage(o, s, filename) {
  const before = [s.el.firstElementChild, preview(o).firstElementChild];
  o.get(`project({ type: 'image', filename: ${JSON.stringify(filename)} })`);
  await until(() => s.el.firstElementChild !== before[0] && preview(o).firstElementChild !== before[1], filename);
}

for (const theme of ['light', 'dark']) {
  check(`images projetées : tous les formats, thème ${theme}`, async o => {
    setMedia(o, { images: IMAGES });
    o.get(`setTheme('projection_theme', '${theme}')`);
    const s = await openScreen(o);
    for (const name of IMAGES.slice(0, 11)) {
      await showImage(o, s, name);
      for (const [where, el] of [['projection', s.el], ['aperçu', preview(o)]]) {
        same(shown(el), 'image', `${where} ${name}`);
        mediaFits(el.querySelector('img'), `${where} ${name}`);
      }
    }
    // Un quart de tour : le rouge est en haut.
    await showImage(o, s, 'exif-6.jpg');
    const img = s.el.querySelector('img');
    ok(img.naturalWidth === 300 && isColor(pixel(img, 0.5, 0.1), RED) && isColor(pixel(img, 0.5, 0.9), BLUE), 'orientation EXIF ignorée');
    // Le fond du slide se voit à travers une image transparente.
    await showImage(o, s, 'transparent.png');
    for (const [win, el] of [[s.w, s.el], [o.w, o.$('#previewStage')]]) {
      same(win.getComputedStyle(el).backgroundColor, theme === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)', 'fond');
    }
    for (const name of ['vide.png', 'fausse.png']) {
      await showImage(o, s, 'paysage.jpg');
      o.get(`project({ type: 'image', filename: '${name}' })`);
      await until(() => shown(s.el) === 'vide' && shown(preview(o)) === 'vide' && !preview(o).children.length, `${name} : écran et aperçu vides`);
    }
  });
}

for (const [lang, broken] of [['fr', 'Fichier illisible'], ['en', 'Unreadable file']]) {
  check(`images : fichiers illisibles (${lang})`, { lang }, async o => {
    setMedia(o, { images: ['paysage.jpg', 'vide.png', 'fausse.png'] });
    o.handlers.list_content = ({ kind }) => (kind === 'images' ? ['absente.png', 'fausse.png', 'paysage.jpg', 'vide.png'].map(filename => ({ filename })) : []);
    await o.tab('images');
    await openImage(o, 'paysage.jpg');
    await until(() => o.text('#imageSubtitle') === '400 × 300 px', 'dimensions');
    for (const name of ['absente.png', 'fausse.png', 'vide.png']) {
      await openImage(o, name);
      await until(() => o.text('#imagePreview') === broken, `message de ${name}`);
      same([o.text('#imageTitle'), o.text('#imageSubtitle')], [name, '']);
      await o.key('Enter');
      same(o.projected(), undefined, `${name} projetée`);
    }
    o.get("setLang(currentLang() === 'fr' ? 'en' : 'fr', _retranslateDynamic)");
    same(o.text('#imagePreview'), lang === 'fr' ? 'Unreadable file' : 'Fichier illisible', 'langue changée');
  });
}

// ─── TRANSITIONS ─────────────────────────────────────────────────────────────

const VERSE = { type: 'bible', bibleCode: 'DRB', bibleName: 'Darby', translationLabel: 'Traduction : Darby', book: 'Jean', chapter: 3, verse: 0, reference: 'Jean 3:16', text: 'Car Dieu a tant aimé le monde' };
const PDF1 = { type: 'pdf', filename: 'une-page.pdf', page: 1 };
const PDF2 = { type: 'pdf', filename: 'melange.pdf', page: 2 };
const IMAGE = { type: 'image', filename: 'paysage.jpg' };
const TEXT = { type: 'song', title: 'Chant', songbook_code: 'HEC', source_number: 1, verse: 0, verseLabels: ['S1'], verseText: 'Une strophe' };

const kindShown = el => { const seen = shown(el); return ['vide', 'pdf', 'image'].includes(seen) ? seen : seen.includes('strophe') ? 'song' : 'bible'; };

check('transitions : entre tous les types, sans écran vide', async o => {
  setMedia(o, { pdf: PDFS, images: IMAGES });
  const s = await openScreen(o);
  const states = [TEXT, VERSE, PDF1, PDF2, IMAGE];
  const go = async state => {
    o.get(`project(${JSON.stringify(state)})`);
    await until(() => kindShown(s.el) === state.type && kindShown(preview(o)) === state.type, `${state.type} affiché`);
  };
  await go(TEXT);
  const [onScreen, onPreview] = [watch(s.el), watch(preview(o))];
  for (const from of states) for (const to of states) if (from !== to) {
    await go(from);
    await go(to);
    await sleep(20);
    same([s.el.children.length, preview(o).children.length], [1, 1], `${from.type} puis ${to.type}`);
    const media = ['pdf', 'image'].includes(to.type);
    same(s.el.classList.contains('media-mode'), media, `${from.type} puis ${to.type} : media-mode`);
  }
  ok(!onScreen.includes('vide'), `projection vide entre deux contenus`);
  ok(!onPreview.includes('vide'), `aperçu vide entre deux contenus`);
});

check('transitions : média lent, puis autre contenu ou masquage', async o => {
  setMedia(o, { pdf: PDFS, images: IMAGES });
  const s = await openScreen(o);
  const slow = { value: 0 };
  for (const w of [o, s]) w.delay.media_path = () => slow.value;
  const fresh = () => { for (const w of [o, s]) w.get('_mediaUrlCache.clear(); _pdfDocCache.clear()'); };
  for (const media of [PDF2, IMAGE]) {
    for (const [next, expected] of [[TEXT, 'song'], [VERSE, 'bible'], [{ type: 'blank' }, 'vide'], [media === IMAGE ? PDF1 : IMAGE, media === IMAGE ? 'pdf' : 'image']]) {
      fresh();
      slow.value = 80;
      o.get(`project(${JSON.stringify(TEXT)}); project(${JSON.stringify(media)})`);
      await until(() => kindShown(s.el) === 'song', 'strophe');
      await sleep(20);
      same([kindShown(s.el), kindShown(preview(o))], ['song', 'song'], `${media.type} en cours : ancien contenu gardé`);
      slow.value = 5;
      o.get(`project(${JSON.stringify(next)})`);
      await sleep(350);
      same([kindShown(s.el), kindShown(preview(o))], [expected, expected], `${media.type} lent, puis ${next.type}`);
      same(s.el.classList.contains('active'), expected !== 'vide');
    }
  }
});

check('transitions : strophes et versets défilés très vite', async o => {
  await o.addSongs({ title: 'Long', verses: Array.from({ length: 20 }, (_, i) => ({ type: 'verse', number: i + 1, text: `Strophe numéro ${i + 1}\n${'Texte assez long pour être réduit '.repeat(i % 4 + 1)}` })) });
  await o.openSong(500);
  await o.key('Enter');
  const s = await openScreen(o);
  const [onScreen, onPreview] = [watch(s.el), watch(preview(o))];
  for (const key of [...Array(25).fill('ArrowDown'), ...Array(7).fill('ArrowUp'), 'ArrowDown']) {
    o.w.document.body.dispatchEvent(new o.w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }
  await sleep(100);
  same([o.projected().verse, o.live('#verseList')], [13, [13]]);
  for (const el of [s.el, preview(o)]) ok(shown(el).startsWith('Strophe numéro 14 '), shown(el));
  ok(!onScreen.includes('vide') && !onPreview.includes('vide'), 'écran vide');
  same(o.calls('set_projection_state').length, 28);
});

// ─── LANCEMENT ───────────────────────────────────────────────────────────────

(async () => {
  const page = new URL('../../src/projection.html', location.href);
  await Promise.all([page, new URL('projection.html', location.href), new URL('../../src/assets/js/projection.js', location.href)]
    .map(url => fetch(url, { cache: 'reload' })));
  await navigator.serviceWorker.register('media-sw.js');
  await navigator.serviceWorker.ready;
  await runChecks();
})();
