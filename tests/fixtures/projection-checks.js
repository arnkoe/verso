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
  frame.src = `projection.html?${new URLSearchParams({ projection: JSON.stringify(o.handlers.get_projection_state()) })}`;
  document.body.append(frame);
  const w = frame.contentWindow;
  for (let i = 0; ; i++) {
    try { if (w.document.readyState === 'complete' && w.eval('typeof applyState') === 'function') break; } catch (_) { /* pas encore chargée */ }
    if (i > 300) throw new Error('projection non chargée');
    await sleep(10);
  }
  for (const cmd of ['get_projection_state', 'set_projection_state', 'media_path']) {
    w.__fixtureHandlers[cmd] = args => o.handlers[cmd](args);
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

// ─── LANCEMENT ───────────────────────────────────────────────────────────────

(async () => {
  const page = new URL('../../src/projection.html', location.href);
  await Promise.all([page, new URL('projection.html', location.href), new URL('../../src/assets/js/projection.js', location.href)]
    .map(url => fetch(url, { cache: 'reload' })));
  await navigator.serviceWorker.register('media-sw.js');
  await navigator.serviceWorker.ready;
  await runChecks();
})();
