// Contrôles automatiques de la projection : la fenêtre opérateur (fixture Parcours) et la
// page de projection sont ouvertes ensemble et reliées comme par le Rust. Outils communs
// dans operator-checks.js ; `?only=texte` filtre les cas. PDF et images : media/.

// Les cas de la fenêtre opérateur ont leur propre page.
CASES.length = 0;

const MEDIA_URL = new URL('media/', location.href).href;

// pdf.js dessine au rythme de l'affichage, qui tombe à une image par seconde quand la page
// est masquée : les cas qui portent sur des fichiers n'en dépendent pas.
function freeFrames(w) {
  w.requestAnimationFrame = fn => w.setTimeout(() => fn(w.performance.now()), 4);
}

// Fichiers présents dans les dossiers pdf/ et images/, modifiables ensuite.
function setMedia(o, { pdf = [], images = [] }) {
  const folder = { pdf: [...pdf], images: [...images] };
  freeFrames(o.w);
  o.freeFrames = true;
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
  if (o.freeFrames) freeFrames(w);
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

// Attend que `test` soit vrai (rendus de PDF et décodages d'images), 15 s au plus.
async function until(test, what) {
  for (const start = performance.now(); performance.now() - start < 15000;) {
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
  // Page 2, en chinois : texte absent, faute des tables de caractères de pdf.js, qui ne
  // sont pas livrées avec Verso. Le reste du document s'affiche.
  await showPage(o, s, 'police-absente.pdf', 2);
  same(shown(s.el), 'pdf');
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
  const reference = await s.get(`renderPdfPage({ filename: 'nombreuses.pdf', page: 41 }, () => true).then(c => c.toDataURL())`);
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
  const answer = o.handlers.media_path;
  for (const media of [PDF2, IMAGE]) {
    for (const [next, expected] of [[TEXT, 'song'], [VERSE, 'bible'], [{ type: 'blank' }, 'vide'], [media === IMAGE ? PDF1 : IMAGE, media === IMAGE ? 'pdf' : 'image']]) {
      const what = `${media.type} lent, puis ${next.type}`;
      for (const w of [o, s]) w.get('_mediaUrlCache.clear(); _pdfDocCache.clear()');
      let release;
      const gate = new Promise(done => { release = done; });
      o.handlers.media_path = async args => { if (args.filename === media.filename) await gate; return answer(args); };
      o.get(`project(${JSON.stringify({ ...TEXT, verseText: `Une strophe avant ${what}` })}); project(${JSON.stringify(media)})`);
      await until(() => shown(s.el).includes(what), 'strophe');
      await sleep(30);
      same([kindShown(s.el), kindShown(preview(o))], ['song', 'song'], `${media.type} en cours : ancien contenu gardé`);
      o.get(`project(${JSON.stringify(next)})`);
      await until(() => kindShown(s.el) === expected && kindShown(preview(o)) === expected && !shown(s.el).includes(what), what);
      release();
      await sleep(200);
      same([kindShown(s.el), kindShown(preview(o))], [expected, expected], what);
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

// ─── FICHIERS MODIFIÉS, REMPLACÉS, AJOUTÉS ───────────────────────────────────

// Dossiers simulés dont le contenu peut changer sous la même adresse (media-sw.js).
// `put(nom, modèle)` y écrit une copie du fichier `modèle` de media/.
async function openDisk(o) {
  await caches.delete('verso-disk');
  const disk = await caches.open('verso-disk');
  const base = new URL('disk/', location.href).href;
  const folder = setMedia(o, {});
  o.mediaBase = base;
  const kindOf = name => (/pdf$/i.test(name) ? 'pdf' : 'images');
  const put = async (name, model) => {
    const res = await fetch(MEDIA_URL + model, { cache: 'reload' });
    await disk.put(base + encodeURIComponent(name), new Response(await res.blob()));
    if (!folder[kindOf(name)].includes(name)) folder[kindOf(name)].push(name);
  };
  const remove = async name => {
    await disk.delete(base + encodeURIComponent(name));
    folder[kindOf(name)] = folder[kindOf(name)].filter(n => n !== name);
  };
  // Ajout par Verso : le fichier `/<modèle>/<nom>` est copié sous son nom. Comme sur un
  // disque de Mac, un nom qui ne diffère que par la casse ou la forme des accents
  // désigne le fichier déjà présent.
  o.handlers.import_content = async ({ kind, source }) => {
    const [, model, name] = source.split('/');
    if (model === 'refus') throw 'Copie : disque plein';
    const key = n => n.normalize('NFC').toLowerCase();
    await put(folder[kind].find(n => key(n) === key(name)) || name, model);
    return null;
  };
  const drop = async (...paths) => { o.w.__fixtureDrag('drop', paths); await sleep(150); };
  return { put, remove, drop, folder };
}

check('fichiers : PDF remplacé pendant sa projection', async o => {
  const { put, drop } = await openDisk(o);
  await put('culte.pdf', 'melange.pdf');
  const s = await openScreen(o);
  await o.tab('pdf');
  await openPdf(o, 'culte.pdf', 5);
  await o.key('Enter');
  await until(() => shown(s.el) === 'pdf' && shown(preview(o)) === 'pdf', 'page 1');
  ok(s.el.querySelector('canvas').width < s.el.querySelector('canvas').height, 'portrait attendu');
  await drop('/une-page.pdf/culte.pdf');
  await until(() => o.$$('.pdf-page-item').length === 1, 'nouvelle liste de pages');
  ok(s.el.querySelector('canvas').width < s.el.querySelector('canvas').height, 'la projection ne doit pas changer toute seule');
  await o.click('.pdf-page-item');
  for (const el of [s.el, preview(o)]) {
    await until(() => el.querySelector('canvas')?.width > el.querySelector('canvas')?.height, 'nouvelle page 1, en paysage');
  }
});

check('fichiers : image remplacée pendant sa projection', async o => {
  const { put, drop } = await openDisk(o);
  await put('fond.png', 'allongee.png');
  const s = await openScreen(o);
  await o.tab('images');
  await openImage(o, 'fond.png');
  await o.key('Enter');
  await until(() => shown(s.el) === 'image' && shown(preview(o)) === 'image', 'image');
  await drop('/haute.png/fond.png');
  await until(() => o.text('#imageSubtitle') === '40 × 6000 px', 'nouvelle image ouverte');
  same(s.el.querySelector('img').naturalWidth, 6000, 'la projection ne doit pas changer toute seule');
  await o.click('#imagePreview .list-item');
  for (const el of [s.el, preview(o)]) await until(() => el.querySelector('img')?.naturalWidth === 40, 'nouvelle image');
});

check('fichiers : remplacé dans le dossier, sans passer par Verso', async o => {
  const { put } = await openDisk(o);
  await put('fond.png', 'allongee.png');
  await put('culte.pdf', 'melange.pdf');
  const s = await openScreen(o);
  await o.tab('images');
  await openImage(o, 'fond.png');
  await o.key('Enter');
  await until(() => shown(s.el) === 'image', 'image');
  await o.tab('pdf');
  await openPdf(o, 'culte.pdf', 5);
  await o.key('Enter');
  await until(() => shown(s.el) === 'pdf', 'PDF');
  await put('fond.png', 'haute.png');
  await put('culte.pdf', 'une-page.pdf');
  o.w.dispatchEvent(new o.w.Event('focus'));
  await openPdf(o, 'culte.pdf', 1);
  await o.click('.pdf-page-item');
  await until(() => s.el.querySelector('canvas')?.width > s.el.querySelector('canvas')?.height, 'nouveau PDF');
  await o.tab('images');
  await openImage(o, 'fond.png');
  await until(() => o.text('#imageSubtitle') === '40 × 6000 px', 'nouvelle image ouverte');
  await o.click('#imagePreview .list-item');
  await until(() => s.el.querySelector('img')?.naturalWidth === 40, 'nouvelle image projetée');
});

check('fichiers : supprimé ou renommé pendant sa projection', async o => {
  const { put, remove } = await openDisk(o);
  for (const name of ['a.png', 'b.png']) await put(name, 'paysage.jpg');
  for (const name of ['a.pdf', 'b.pdf']) await put(name, 'melange.pdf');
  const s = await openScreen(o);
  await o.tab('pdf');
  await openPdf(o, 'a.pdf', 5);
  await o.key('Enter');
  await until(() => shown(s.el) === 'pdf', 'PDF');
  await remove('a.pdf');
  o.w.dispatchEvent(new o.w.Event('focus'));
  await o.settle();
  same([o.texts('#pdfList .item-title'), shown(s.el), shown(preview(o))], [['b.pdf'], 'pdf', 'pdf'], 'liste à jour, projection gardée');
  // Le document est déjà lu : ses pages restent projetables.
  await o.key('ArrowDown');
  await until(() => s.el.querySelector('canvas')?.width > s.el.querySelector('canvas')?.height, 'page 2 d’un PDF supprimé');
  await o.tab('images');
  await openImage(o, 'a.png');
  await o.key('Enter');
  await until(() => shown(s.el) === 'image', 'image');
  await remove('a.png');
  await put('c.png', 'paysage.jpg');
  o.w.dispatchEvent(new o.w.Event('focus'));
  await o.settle();
  same([o.texts('#imageList .item-title'), shown(s.el)], [['b.png', 'c.png'], 'image']);
  await openImage(o, 'c.png');
  await o.key('Enter');
  same(o.projected().filename, 'c.png');
});

check('fichiers : supprimé avant la reprise au lancement', { projection: { type: 'image', filename: 'absente.png' } }, async o => {
  setMedia(o, { images: ['paysage.jpg'] });
  const s = await openScreen(o);
  await o.settle(100);
  same([shown(s.el), shown(preview(o)), o.get('state.projection.type')], ['vide', 'vide', 'image']);
  await showImage(o, s, 'paysage.jpg');
});

check('fichiers : glisser-déposer', async o => {
  const { put, drop, folder } = await openDisk(o);
  await put('été.pdf', 'une-page.pdf');
  await o.openSong(1);
  await o.click('#verseList .strophe-item');
  const projected = JSON.stringify(o.projected());
  // Types mélangés : l'onglet du premier fichier accepté s'affiche, le reste est ignoré.
  await drop('/faux.pdf/notes.txt', '/paysage.jpg/Photo.JPG', '/melange.pdf/plan.PDF', '/simple.webp/fond.webp', '/anime.webp/film.gif', '/faux.pdf/sans-extension');
  same([o.get('state.activeTab'), o.text('#imageTitle'), folder.images.length, folder.pdf.length], ['images', 'Photo.JPG', 2, 2]);
  same(o.calls('import_content').map(c => c.kind), ['images', 'pdf', 'images']);
  same(o.$('#imageList .cursor')?.dataset.arg, 'Photo.JPG', 'curseur');
  same(JSON.stringify(o.projected()), projected, 'projection intacte');
  // Une recherche en cours qui masquerait le fichier est effacée, sinon gardée.
  await o.tab('pdf');
  await o.type('#pdfSearchInput', 'plan');
  await drop('/une-page.pdf/Plan 2.pdf');
  same([o.$('#pdfSearchInput').value, o.text('#pdfTitle')], ['plan', 'Plan 2.pdf']);
  await drop('/une-page.pdf/annonces.pdf');
  same([o.$('#pdfSearchInput').value, o.text('#pdfTitle')], ['', 'annonces.pdf']);
  // Même fichier, écrit autrement : casse, puis accent décomposé.
  await drop('/melange.pdf/PLAN.pdf');
  same(o.text('#pdfTitle'), 'plan.PDF', 'casse différente');
  await drop('/melange.pdf/e\u0301te\u0301.pdf');
  same(o.text('#pdfTitle'), 'été.pdf', 'accents décomposés');
  await until(() => o.$$('.pdf-page-item').length === 5, 'nouveau contenu');
  same(folder.pdf.length, 4, 'doublons');
  // Tout est refusé : rien ne change.
  await drop('/refus/x.pdf', '/faux.pdf/y.txt');
  same(o.text('#pdfTitle'), 'été.pdf');
  await drop();
  // Chemin Windows.
  o.handlers.import_content = async ({ kind, source }) => { await put(source.split('\\').pop(), 'une-page.pdf'); return null; };
  await drop('C:\\Users\\demo\\Rapport.pdf');
  same(o.text('#pdfTitle'), 'Rapport.pdf');
  // Sous une modale, un dépôt n'importe rien.
  const before = o.calls('import_content').length;
  o.get('openSettings()');
  await drop('/une-page.pdf/z.pdf');
  same(o.calls('import_content').length, before);
});

check('fichiers : bouton +', async o => {
  const { drop, folder } = await openDisk(o);
  let options = null, answer = null;
  o.w.__TAURI__.dialog.open = async opts => { options = opts; if (answer === 'erreur') throw 'refusé'; return answer; };
  await o.tab('pdf');
  const add = o.$('#listPdf .add-media');
  add.focus();
  await o.click(add);
  same([options.multiple, options.filters[0].extensions], [true, ['pdf']]);
  answer = 'erreur';
  await o.click(add);
  same(folder.pdf, [], 'annulé, puis refusé');
  answer = '/une-page.pdf/seul.pdf';
  await o.click(add, 150);
  same(o.text('#pdfTitle'), 'seul.pdf');
  answer = ['/melange.pdf/b.pdf', '/melange.pdf/a.pdf'];
  await o.click(add, 150);
  same([o.text('#pdfTitle'), folder.pdf.length], ['b.pdf', 3], 'premier fichier choisi');
  await until(() => o.$$('.pdf-page-item').length === 5, 'pages');
  // Le clavier reprend la main sur les pages.
  await o.key('ArrowDown');
  same(o.projected().page, 1);
  await o.tab('images');
  answer = null;
  await o.click('#listImages .add-media');
  same(options.filters[0].extensions, ['jpg', 'jpeg', 'png', 'webp']);
});


check('fichiers : PDF remplacé par un plus court', async o => {
  const { put, drop } = await openDisk(o);
  await put('culte.pdf', 'melange.pdf');
  await o.tab('pdf');
  await openPdf(o, 'culte.pdf', 5);
  o.get('projectPdfPage(4)');
  await drop('/une-page.pdf/culte.pdf');
  await until(() => o.$$('.pdf-page-item').length === 1, 'nouvelle liste');
  same([o.live('#pdfPageList'), o.$('#btnNext').disabled], [[], false]);
  await o.key('ArrowDown');
  same([o.projected().page, o.live('#pdfPageList')], [1, [1]]);
});

// ─── TEXTES ──────────────────────────────────────────────────────────────────

const lines = (n, text = 'Que ton amour, Seigneur, soit sur nous') => Array.from({ length: n }, (_, i) => `${text} ${i + 1}`).join('\n');
const song = (verseText, extra = {}) => ({ type: 'song', songbook_code: 'HEC', source_number: 12, title: 'Grand Dieu, nous te bénissons', verse: 1, verseLabels: ['S1', 'R', 'S2', 'S3'], verseText, copyright: 'Paroles : Auteur Fictif', ...extra });
const bible = (text, extra = {}) => ({ type: 'bible', bibleCode: 'LSG', bibleName: 'Louis Segond 1910', translationLabel: 'Traduction : Louis Segond 1910', book: 'Cantique des Cantiques', chapter: 2, verse: 0, reference: 'Cantique des Cantiques 2:1', text, copyright: null, ...extra });
const VERSE_TEXT = 'Je suis un narcisse de Saron, un lis des vallées. Comme un lis au milieu des épines, telle est mon amie parmi les jeunes filles. ';

const TEXTS = {
  '1 mot': song('Amen'),
  '1 lettre': song('Ô'),
  ...Object.fromEntries([1, 2, 4, 6, 8, 10, 11, 12, 13, 16, 20].map(n => [`${n} lignes`, song(lines(n))])),
  '60 lignes': song(lines(60)),
  'ligne de 300 caractères': song('Seigneur, '.repeat(30)),
  'mot de 300 lettres': song('Alléluia'.repeat(38)),
  'HTML et caractères spéciaux': song('<b>Gras</b> & <script>alert(1)</script> "cité" \'x\' &amp; &lt;\n<img src=x onerror=alert(1)>\n✝ ♪ « Œuvre » - ’ … € ½ ² Ñ ß ł\nΑγάπη Любовь שלום محبة 愛 😀'),
  'accents et jambages': song('ÂÊÎÔÛ ÉÈË Ç\ngjpqy ÇŞ Ąę'),
  'espaces, tabulation et retours Windows': song('  Retrait\tet tabulation\r\n\r\nDeux blocs'),
  'sans titre, plan ni crédit': song(lines(4), { title: '', songbook_code: null, source_number: null, verseLabels: [], copyright: '' }),
  'titre de 200 caractères': song(lines(4), { title: 'Très long titre '.repeat(13) }),
  'plan de 10 parties': song(lines(6), { verse: 9, verseLabels: ['S1', 'R', 'S2', 'R', 'S3', 'R', 'S4', 'R', 'S5', 'R'] }),
  'crédit de 500 caractères': song(lines(8), { copyright: 'Texte : Auteur ; musique : Compositeur ; © Éditeur. '.repeat(10) }),
  'strophe vide': song(''),
  'verset court': bible('Jésus pleura.'),
  'verset moyen': bible(VERSE_TEXT),
  ...Object.fromEntries([3, 5, 8, 20].map(n => [`verset × ${n}`, bible(VERSE_TEXT.repeat(n))])),
  'verset avec crédit': bible(VERSE_TEXT.repeat(4), { copyright: 'Texte factice - © Éditeur fictif, utilisé avec autorisation. '.repeat(6) }),
  'verset d’un mot de 400 lettres': bible('Maherschalal'.repeat(34)),
  'verset HTML': bible('<i>x</i> & "y" <br> ✝ ‘z’', { reference: '<b>Jean</b> 3:16' }),
  'verset, référence très longue': bible(VERSE_TEXT, { reference: 'Cantique des Cantiques 12:123', translationLabel: 'Traduction : ' + 'Nom de traduction très long '.repeat(6) }),
};

// Rectangles des lignes de texte, en fraction du slide.
function textLines(win, slide, node) {
  const range = win.document.createRange();
  range.selectNodeContents(node);
  const s = slide.getBoundingClientRect();
  const rows = new Map();
  for (const r of range.getClientRects()) {
    if (r.width === 0) continue;
    const key = Math.round((r.top - s.top) / s.height * 1000);
    const near = [...rows.keys()].find(k => Math.abs(k - key) < 8) ?? key;
    const row = rows.get(near) || { left: Infinity, right: -Infinity };
    rows.set(near, { left: Math.min(row.left, (r.left - s.left) / s.width), right: Math.max(row.right, (r.right - s.left) / s.width) });
  }
  return [...rows].sort(([a], [b]) => a - b).map(([top, { left, right }]) => ({ top: top / 1000, left, right }));
}

// Contrôle un slide de texte : rien ne déborde. Renvoie ses mesures.
function inspectText(win, slide, state, what) {
  const q = selector => slide.querySelector(selector);
  const s = slide.getBoundingClientRect();
  const tolerance = 1.6 * s.height / 900;
  const inside = (el, parent, name) => {
    const [a, b] = [el.getBoundingClientRect(), parent];
    ok(a.left >= b.left - tolerance && a.right <= b.right + tolerance && a.top >= b.top - tolerance && a.bottom <= b.bottom + tolerance,
      `${what} : ${name} déborde (${[a.left - b.left, a.top - b.top, b.right - a.right, b.bottom - a.bottom].map(v => v.toFixed(1))})`);
  };
  const [box, inner] = [q('.verse-text, .bible-text'), q('.verse-inner, .bible-inner')];
  inside(box, s, 'zone de texte');
  inside(inner, box.getBoundingClientRect(), 'texte');
  same(inner.textContent, (state.verseText ?? state.text).replace(/\r\n/g, '\n'), `${what} : texte modifié`);
  same(inner.children.length, 0, `${what} : HTML interprété`);
  const rows = textLines(win, slide, inner);
  // L'espace en fin de ligne dépasse un peu dans la marge, sans se voir.
  for (const row of rows) ok(row.left >= 0.015 && row.right <= 0.993, `${what} : ligne hors du slide ${JSON.stringify(row)}`);
  if (state.type === 'song' && state.verseText) {
    same(rows.length, state.verseText.split('\n').filter(l => l.trim()).length, `${what} : nombre de lignes`);
  }
  const ref = q('.reference');
  inside(ref, s, 'référence');
  ok(ref.getBoundingClientRect().bottom <= box.getBoundingClientRect().top + tolerance, `${what} : référence sur le texte`);
  if (q('.reference-plan')) for (const part of slide.querySelectorAll('.plan-part')) inside(part, s, 'plan');
  const credit = q('.copyright');
  same(!!credit, !!state.copyright, `${what} : crédit`);
  if (credit) {
    inside(credit, s, 'crédit');
    ok(box.getBoundingClientRect().bottom <= credit.getBoundingClientRect().top + tolerance, `${what} : texte sur le crédit`);
  }
  const font = parseFloat(win.getComputedStyle(inner).fontSize);
  return { font, rows, ref: textLines(win, slide, ref), credit: credit ? textLines(win, slide, credit) : [] };
}

const near = (a, b, gap) => a.length === b.length && a.every((row, i) => ['top', 'left', 'right'].every(k => Math.abs(row[k] - b[i][k]) < gap));

const SIZES = { '4:3': [1024, 768], '720p': [1280, 720], '16:10': [1920, 1200], '1080p': [1920, 1080], '21:9': [2560, 1080], '4K': [3840, 2160] };

for (const align of ['left', 'center']) for (const valign of ['top', 'center']) for (const font of ['sans', 'serif']) {
  check(`textes : ${align}, ${valign}, ${font}`, async o => {
    const s = await openScreen(o);
    o.get(`for (const [name, value] of Object.entries({ align: '${align}', valign: '${valign}', font: '${font}' }))
      localStorage.setItem(PROJECTION_LAYOUT['projection_' + name].key, value);
      applyProjectionLayout()`);
    o.w.__TAURI__.event.emit('projection-layout-changed');
    await Promise.all([o, s].map(w => w.w.document.fonts.load(`700 1em ${font === 'serif' ? '"Source Serif 4"' : 'Figtree'}`)));
    for (const [name, state] of Object.entries(TEXTS)) {
      o.get(`project(${JSON.stringify(state)})`);
      await sleep(40);
      let first = null;
      for (const [size, [width, height]] of Object.entries(SIZES)) {
        [s.frame.width, s.frame.height] = [width, height];
        await until(() => s.w.innerWidth === width && s.w.innerHeight === height, size);
        s.w.dispatchEvent(new s.w.Event('resize'));
        const what = `${name}, ${size}`;
        const slide = s.el.getBoundingClientRect();
        ok(slide.left >= -1 && slide.top >= -1 && slide.right <= width + 1 && slide.bottom <= height + 1, `${what} : slide hors de l’écran`);
        ok(Math.abs(slide.width / slide.height - 16 / 9) < 0.01, `${what} : slide déformé`);
        const seen = inspectText(s.w, s.el, state, what);
        first ||= seen;
        ok(near(first.rows, seen.rows, 0.004), `${what} : disposition différente du premier écran`);
      }
      const inPreview = inspectText(o.w, preview(o), state, `${name}, aperçu`);
      for (const part of ['rows', 'ref', 'credit']) ok(near(first[part], inPreview[part], 0.006), `${name} : aperçu infidèle (${part}) ${JSON.stringify([first[part], inPreview[part]]).slice(0, 400)}`);
      ok(Math.abs(first.font / inPreview.font - 1) < 0.01, `${name} : taille ${first.font} et ${inPreview.font}`);
      if (valign === 'center' && first.rows.length && first.rows.length < 6 && !/sans titre/.test(name)) {
        const rect = s.$('.verse-inner, .bible-inner').getBoundingClientRect(), slide = s.el.getBoundingClientRect();
        const middle = ((rect.top + rect.bottom) / 2 - slide.top) / slide.height;
        ok(Math.abs(middle - 0.5) < 0.01, `${name} : centré à ${middle.toFixed(3)}`);
      }
    }
  });
}

// ─── MASQUER, FERMER, ROUVRIR, REPRENDRE ─────────────────────────────────────

// Bas de la dernière ligne et haut de la première, dessinés hors de leur boîte de
// ligne (interligne de 1,1), quand le texte remplit toute la hauteur.
check('textes : lettres entières quand le texte remplit l’écran', async o => {
  const s = await openScreen(o);
  const texts = { chant: song(lines(10, 'ÅÉ gjpqyç')), verset: bible('ÅÉ gjpqyç Seigneur '.repeat(30)) };
  for (const font of ['sans', 'serif']) for (const [name, state] of Object.entries(texts)) {
    o.w.localStorage.setItem('verso.projectionFont', font);
    o.get("tauriEvent.emit('projection-layout-changed')");
    s.get('applyState')(null);
    s.get('applyState')(state);
    await o.settle(80);
    const box = s.$('.verse-text, .bible-text');
    const inner = box.firstElementChild;
    ok(box.clientHeight - inner.scrollHeight < 40, `${font}, ${name} : le texte ne remplit pas l’écran`);
    const { fontFamily, fontSize, fontWeight } = s.w.getComputedStyle(inner);
    const pen = s.w.document.createElement('canvas').getContext('2d');
    pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    const { actualBoundingBoxDescent: down, actualBoundingBoxAscent: up } = pen.measureText('ÅÉgjpqyç');
    // Repère vide posé sur la ligne de base.
    const baseline = where => {
      const mark = s.w.document.createElement('span');
      mark.style.display = 'inline-block';
      inner[where](mark);
      const y = mark.getBoundingClientRect().bottom;
      mark.remove();
      return y;
    };
    const scale = s.$('#screen').getBoundingClientRect().height / 900;
    const [top, bottom] = [baseline('prepend') - up * scale, baseline('append') + down * scale];
    for (let el = inner; el.id !== 'root'; el = el.parentElement) {
      if (s.w.getComputedStyle(el).overflowY === 'visible') continue;
      const clip = el.getBoundingClientRect();
      ok(top >= clip.top && bottom <= clip.bottom, `${font}, ${name} : lettres rognées par ${el.className || el.id} (${(top - clip.top).toFixed(1)}, ${(clip.bottom - bottom).toFixed(1)})`);
    }
  }
});

check('fenêtre : masquer et réafficher, des deux côtés', async o => {
  setMedia(o, { pdf: PDFS, images: IMAGES });
  const s = await openScreen(o);
  // Rien n'a encore été projeté : les raccourcis ne font rien de visible.
  s.key('p', { ctrlKey: true });
  s.key('m', { ctrlKey: true });
  await o.settle();
  same([shown(s.el), o.get('state.projection')], ['vide', { type: 'blank' }]);
  for (const state of [TEXT, VERSE, PDF2, IMAGE]) {
    const both = async (expected, what) => until(() => kindShown(s.el) === expected && kindShown(preview(o)) === expected, `${state.type}, ${what} : ${expected}`);
    o.get(`project(${JSON.stringify(state)})`);
    await both(state.type, 'projeté');
    s.key('m', { metaKey: true });
    await both('vide', 'masqué depuis la projection');
    same([o.get('state.projection.type'), o.get('state.projection.previous.type'), s.el.classList.contains('active')], ['blank', state.type, false]);
    s.key('m', { ctrlKey: true });
    s.key('P', { ctrlKey: true });
    await both(state.type, 'réaffiché depuis la projection');
    await o.click('#btnHideProjection');
    await both('vide', 'masqué depuis l’opérateur');
    s.key('p', { metaKey: true });
    await both(state.type, 'réaffiché depuis la projection');
    await o.click('#btnHideProjection');
    await o.key('p', { ctrlKey: true });
    await both(state.type, 'réaffiché depuis l’opérateur');
  }
  // Autres touches et combinaisons : sans effet.
  const before = o.get('projectionKey(state.projection)');
  for (const [key, options] of [['m', {}], ['p', {}], ['m', { ctrlKey: true, shiftKey: true }], ['p', { metaKey: true, altKey: true }], ['Enter', {}], ['ArrowDown', {}]]) s.key(key, options);
  await o.settle();
  same([o.get('projectionKey(state.projection)'), s.closed()], [before, 0]);
  s.key('Escape');
  same(s.closed(), 1, 'Échap');
});

check('fenêtre : fermée puis rouverte', async o => {
  setMedia(o, { pdf: PDFS, images: IMAGES });
  for (const state of [TEXT, VERSE, PDF2, IMAGE]) {
    let s = await openScreen(o);
    o.get(`project(${JSON.stringify(state)})`);
    await until(() => kindShown(s.el) === state.type, state.type);
    s.close();
    s = await openScreen(o);
    await until(() => kindShown(s.el) === state.type, `${state.type} après réouverture`);
    // Changée pendant la fermeture.
    s.close();
    o.get(`project(${JSON.stringify({ ...TEXT, verseText: 'Autre strophe' })})`);
    await o.settle();
    s = await openScreen(o);
    await until(() => shown(s.el).includes('Autre strophe'), 'contenu projeté fenêtre fermée');
    // Masquée : elle rouvre vide, et le dernier contenu revient.
    await o.click('#btnHideProjection');
    s.close();
    s = await openScreen(o);
    await o.settle();
    same(shown(s.el), 'vide');
    s.key('p', { ctrlKey: true });
    await until(() => shown(s.el).includes('Autre strophe'), 'réaffiché');
    s.close();
  }
});

check('fenêtre : réponse initiale plus lente qu’une nouvelle projection', async o => {
  o.get(`project(${JSON.stringify({ ...TEXT, verseText: 'Ancienne strophe' })})`);
  await o.settle();
  const real = o.handlers.get_projection_state;
  let release;
  const gate = new Promise(done => { release = done; });
  o.handlers.get_projection_state = async () => { const old = structuredClone(real()); await gate; return old; };
  const s = await openScreen(o);
  o.get(`project(${JSON.stringify({ ...TEXT, verseText: 'Nouvelle strophe' })})`);
  await until(() => shown(s.el).includes('Nouvelle strophe'), 'nouvelle strophe');
  release();
  await sleep(60);
  ok(shown(s.el).includes('Nouvelle strophe'), `la réponse en retard ramène : ${shown(s.el)}`);
});

for (const [name, state, expected] of [
  ['chant', TEXT, 'song'], ['verset', VERSE, 'bible'], ['PDF', PDF2, 'pdf'], ['image', IMAGE, 'image'],
  ['masqué', { type: 'blank', previous: TEXT }, 'vide'], ['jamais projeté', null, 'vide'],
  ['objet vide', {}, 'vide'], ['type inconnu', { type: 'video', filename: 'x' }, 'vide'],
]) {
  check(`fenêtre : reprise au lancement, ${name}`, { projection: state }, async o => {
    setMedia(o, { pdf: PDFS, images: IMAGES });
    // La page a démarré avant setMedia : ce qui dépend d'un fichier est relu.
    o.get('_mediaUrlCache.clear(); updatePreview(state.projection)');
    const s = await openScreen(o);
    await until(() => kindShown(s.el) === expected && kindShown(preview(o)) === expected, expected);
    await sleep(60);
    same([kindShown(s.el), kindShown(preview(o))], [expected, expected]);
    if (name === 'masqué') {
      await o.key('p', { ctrlKey: true });
      await until(() => kindShown(s.el) === 'song', 'réaffiché');
    }
  });
}

check('réglages changés pendant une projection', async o => {
  setMedia(o, { pdf: PDFS, images: IMAGES });
  const s = await openScreen(o);
  const change = async (id, value) => {
    const select = o.$(id);
    select.value = value;
    select.dispatchEvent(new o.w.Event('change', { bubbles: true }));
    await o.settle(60);
  };
  o.get("openSettings('projection')");
  const css = (w, selector, prop) => w.w.getComputedStyle(w.$(selector))[prop];
  o.get(`project(${JSON.stringify(song(lines(12)))})`);
  await until(() => kindShown(s.el) !== 'vide', 'chant');
  for (const [id, value, prop, expected] of [
    ['#projectionAlignSelect', 'center', 'textAlign', 'center'], ['#projectionAlignSelect', 'left', 'textAlign', 'left'],
    ['#projectionValignSelect', 'center', 'justifyContent', 'center'], ['#projectionValignSelect', 'top', 'justifyContent', 'flex-start'],
  ]) {
    await change(id, value);
    for (const w of [s, o]) same(css(w, '.verse-text', prop), expected, `${id} ${value}`);
  }
  for (const font of ['serif', 'sans']) {
    await change('#projectionFontSelect', font);
    await sleep(150);
    for (const w of [s, o]) ok(css(w, '.verse-text', 'fontFamily').startsWith(font === 'serif' ? '"Source Serif 4"' : 'Figtree'), font);
    inspectText(s.w, s.el, song(lines(12)), `police ${font}`);
    inspectText(o.w, preview(o), song(lines(12)), `police ${font}, aperçu`);
  }
  const seen = watch(s.el);
  for (const state of [TEXT, PDF1, IMAGE]) {
    o.get(`project(${JSON.stringify(state)})`);
    await until(() => kindShown(s.el) === state.type, state.type);
    for (const theme of ['dark', 'light']) {
      o.get("openSettings('general')");
      await change('#projectionThemeSelect', theme);
      const color = theme === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)';
      same([css(s, '#screen', 'backgroundColor'), css(o, '#previewStage', 'backgroundColor')], [color, color], theme);
      same(kindShown(s.el), state.type);
    }
  }
  ok(!seen.includes('vide'), 'écran vide');
  // Langue changée : le plan du chant et la mention du verset suivent, l'image reste.
  o.get("setLang('en', _retranslateDynamic)");
  await o.settle();
  same(kindShown(s.el), 'image');
  same(o.projected().type, 'image');
});

// ─── CHOIX DE L'ÉCRAN ────────────────────────────────────────────────────────

const BUILTIN = { name: null, is_internal: true, is_primary: true, x: 0, y: 0, width: 1470, height: 956 };
const EPSON = { name: 'Epson', is_primary: false, x: 1470, y: 0, width: 1920, height: 1080 };
const SONY = { name: 'Sony', is_primary: false, x: -1280, y: 0, width: 1280, height: 720 };

for (const lang of ['fr', 'en']) {
  check(`écran : bouton Projeter dans chaque état (${lang})`, { lang }, async o => {
    const alerts = [];
    o.w.alert = text => alerts.push(text);
    let screens = [];
    o.handlers.list_monitors = () => screens;
    const target = () => o.calls('open_projection').at(-1)?.x;
    const opened = () => o.calls('open_projection').length;
    await o.click('#btnProject');
    same([alerts.pop(), opened()], [lang === 'fr' ? 'Aucun écran détecté.' : 'No screen detected.', 0]);
    o.fail.list_monitors = 'refusé';
    await o.click('#btnProject');
    same([alerts.pop(), opened()], [lang === 'fr' ? 'Impossible de lister les écrans : refusé' : 'Cannot list screens: refusé', 0]);
    delete o.fail.list_monitors;
    const saved = () => JSON.parse(o.w.localStorage.getItem('verso.projectionMonitor'))?.name ?? null;
    // Un seul écran : le principal sert, sans être mémorisé.
    screens = [BUILTIN];
    await o.click('#btnProject');
    same([target(), saved()], [0, null], 'écran unique');
    // Un projecteur branché : choisi et mémorisé.
    screens = [BUILTIN, EPSON, SONY];
    await o.click('#btnProject');
    same([target(), saved()], [1470, 'Epson'], 'projecteur branché');
    // Débranché : un autre écran sert en attendant, le choix est gardé.
    screens = [BUILTIN];
    await o.click('#btnProject');
    same([target(), saved()], [0, 'Epson'], 'débranché');
    screens = [BUILTIN, SONY];
    await o.click('#btnProject');
    same([target(), saved()], [-1280, 'Epson'], 'remplacé en attendant');
    o.get("openSettings('projection')");
    await o.settle();
    same(o.$('#screenSelect').selectedOptions[0].textContent, lang === 'fr' ? 'Epson (non connecté)' : 'Epson (not connected)');
    o.get('closeSettings()');
    // Rebranché ailleurs, avec une autre résolution.
    screens = [BUILTIN, SONY, { ...EPSON, x: 0, y: -1080, width: 1280 }];
    await o.click('#btnProject');
    same([o.calls('open_projection').at(-1), saved()], [{ x: 0, y: -1080, width: 1280, height: 1080 }, 'Epson'], 'rebranché');
    // Choisi dans les Réglages.
    o.get("openSettings('projection')");
    await o.settle();
    o.$('#screenSelect').value = '1';
    o.$('#screenSelect').dispatchEvent(new o.w.Event('change', { bubbles: true }));
    o.get('closeSettings()');
    await o.click('#btnProject');
    same([target(), saved()], [-1280, 'Sony']);
    same(alerts, []);
    // Double clic pendant l'ouverture : une seule fenêtre.
    const before = opened();
    o.delay.open_projection = 50;
    o.click('#btnProject');
    o.click('#btnProject');
    await o.settle(120);
    same(opened(), before + 1, 'double clic');
  });
}

check('écran : ouverture refusée', async o => {
  const alerts = [];
  o.w.alert = text => alerts.push(text);
  o.fail.open_projection = 'Création fenêtre projection : refusée';
  await o.click('#btnProject');
  same([alerts.length, /refusée/.test(alerts[0])], [1, true], 'message');
  same(o.$('#btnCloseProjection').hidden, true);
  delete o.fail.open_projection;
  await o.click('#btnProject');
  same(o.$('#btnCloseProjection').hidden, false, 'nouvel essai');
  await o.click('#btnCloseProjection');
  same(o.$('#btnCloseProjection').hidden, true);
});

// ─── MÉMOIRE ─────────────────────────────────────────────────────────────────

check('mémoire : 300 contenus à la suite', async o => {
  setMedia(o, { pdf: PDFS, images: IMAGES });
  const s = await openScreen(o);
  for (const w of [o, s]) w.get(`{ window.__made = []; const make = document.createElement;
    document.createElement = function (tag) { const el = make.apply(document, arguments); if (/^(canvas|img)$/.test(tag)) __made.push(new WeakRef(el)); return el; }; }`);
  const queue = Array.from({ length: 300 }, (_, i) => [
    { type: 'pdf', filename: 'nombreuses.pdf', page: i % 120 + 1 }, { type: 'pdf', filename: ['melange.pdf', 'restreint.pdf', 'rotation.pdf', 'une-page.pdf'][i % 4], page: 1 }, IMAGE, { ...TEXT, verse: i }][i % 4]);
  for (const [i, state] of queue.entries()) {
    o.get(`project(${JSON.stringify(state)})`);
    if (i % 3 === 0) await sleep(15);
  }
  await until(() => kindShown(s.el) === 'song' && kindShown(preview(o)) === 'song', 'dernier contenu');
  for (const w of [o, s]) {
    ok(w.get('_pdfDocCache.size') <= 3, 'documents');
    same(w.get('document.querySelectorAll("body > canvas, #screen canvas, #previewContent canvas").length'), 0, 'canvas restés dans la page');
    ok(w.get('_mediaUrlCache.size') <= 6, 'adresses');
  }
  // Relevé à lire dans la console : canvas et images créés, puis encore en mémoire.
  window.__liveMedia = [o, s].map(w => w.get('[__made.length, __made.filter(r => r.deref()).length]'));
});

// ─── CLAVIER ─────────────────────────────────────────────────────────────────

for (const lang of ['fr', 'en']) {
  check(`clavier seul : PDF et images (${lang})`, { lang }, async o => {
    setMedia(o, { pdf: ['a.pdf', 'melange.pdf', 'nombreuses.pdf'], images: ['geante.png', 'paysage.jpg'] });
    const s = await openScreen(o);
    await o.key('Tab');
    await o.key('Tab');
    same([o.get('state.activeTab'), o.get('document.activeElement.id')], ['pdf', 'pdfSearchInput']);
    await o.settle();
    await o.key('ArrowDown');
    await o.key('Enter');
    await until(() => o.$$('.pdf-page-item').length === 5, 'pages');
    same(o.text('#pdfTitle'), 'melange.pdf');
    await o.key('Enter');
    await o.key('ArrowDown');
    await o.key('ArrowRight');
    await o.key('ArrowUp');
    same([o.projected().page, o.live('#pdfPageList')], [2, [2]]);
    for (let i = 0; i < 8; i++) await o.key('ArrowDown');
    same([o.projected().page, o.$('#btnNext').disabled, o.$('#btnPrev').disabled], [5, true, false], 'dernière page');
    await until(() => shown(s.el) === 'pdf', 'PDF projeté');
    // Rappeler l'onglet affiché referme le PDF ; ↓ parcourt alors la liste.
    o.get("activateTab('pdf')");
    same([o.visible('#pdfHeader'), o.text('#pdfPageList')], [false, '']);
    await o.key('Tab');
    await o.settle();
    same(o.get('state.activeTab'), 'images');
    await o.key('ArrowDown');
    await o.key('Enter');
    await until(() => o.$('#imagePreview img'), 'image ouverte');
    await o.key('Enter');
    await until(() => shown(s.el) === 'image', 'image projetée');
    same([o.projected().filename, !!o.$('#imagePreview .active')], ['paysage.jpg', true]);
    // Revenue au PDF, la suite reprend où l'on était.
    await o.key('Tab', { shiftKey: true });
    await o.settle();
    same(o.live('#pdfPageList'), []);
    const texts = o.$$('.app [data-i18n]').filter(el => /^[a-z]+\.[a-zA-Z.]+$/.test(el.textContent.trim()));
    ok(!texts.length, 'clé non traduite');
  });
}

check('PDF : la page projetée est visible à la réouverture', async o => {
  setMedia(o, { pdf: ['nombreuses.pdf', 'melange.pdf'] });
  await o.tab('pdf');
  await openPdf(o, 'nombreuses.pdf', 120);
  o.get('projectPdfPage(100)');
  await openPdf(o, 'melange.pdf', 5);
  await openPdf(o, 'nombreuses.pdf', 120);
  await until(() => o.$$('.pdf-page-thumb canvas').length === 120, 'vignettes');
  // Le défilement est animé : il finit après les vignettes.
  const list = o.$('#pdfPageList').getBoundingClientRect();
  const visible = () => {
    const item = o.$('.pdf-page-item.active').getBoundingClientRect();
    return item.bottom > list.top + 20 && item.top < list.bottom - 20;
  };
  await until(visible, 'page 100 dans la liste');
  await sleep(300);
  ok(visible(), 'page 100 sortie de la liste');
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
