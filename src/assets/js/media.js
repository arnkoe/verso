/**
 * media.js - onglets PDF et Images : listes, affichage et ajout de fichiers.
 */

// ─── LISTES DE PDF ET D'IMAGES ───────────────────────────────────────────────

// `key` : préfixe des éléments de la page et propriété de `state` ; `body` : zone
// centrale remplie par `select`.
const MEDIA = {
  pdf: { key: 'pdf', body: 'pdfPageList', empty: 'pdf.empty', action: 'selectPdf', files: [] },
  images: { key: 'image', body: 'imagePreview', empty: 'images.empty', action: 'selectImage', files: [] },
};

async function loadMediaList(kind) {
  MEDIA[kind].files = (await apiListContent(kind)) || [];
  renderMediaList(kind);
}

// Même recherche tolérante que pour les chants. macOS donne aussi des noms dont les
// accents sont séparés des lettres.
function mediaMatches(filename, query) {
  const needle = searchKey(query);
  return !query || (needle !== '' && searchKey(filename).includes(needle));
}

// Affiche les fichiers dont le nom contient la saisie, et marque celui qui est ouvert.
function renderMediaList(kind) {
  const { files, empty, action } = MEDIA[kind];
  const query = document.getElementById(TABS[kind].input).value.trim();
  const open = TABS[kind].content()?.filename;
  document.getElementById(TABS[kind].list).innerHTML = files
    .filter(f => mediaMatches(f.filename, query))
    .map(f => `
    <div class="content-item${f.filename === open ? ' active' : ''}" data-action="${action}" data-arg="${esc(f.filename)}">
      <span class="item-title">${esc(f.filename)}</span>
    </div>
  `).join('') || searchPrompt(files.length ? 'list.noResult' : empty);
}

for (const kind of Object.keys(MEDIA)) {
  document.getElementById(TABS[kind].input).addEventListener('input', () => renderMediaList(kind));
}

// Marque le fichier ouvert dans la liste et prépare son en-tête. `content` : ce que
// l'onglet garde en état. `rev` change à chaque ouverture et accompagne le fichier
// jusqu'à la projection : remplacé sous le même nom, il est relu.
function openMedia(kind, content) {
  const { key } = MEDIA[kind];
  state[key] = content;
  content.rev = Date.now();
  document.querySelectorAll(`#${TABS[kind].list} .content-item`).forEach(el => {
    el.classList.toggle('active', el.dataset.arg === content.filename);
  });
  document.getElementById(key + 'Header').style.display = '';
  document.getElementById(key + 'Title').textContent = content.filename;
  document.getElementById(key + 'Subtitle').textContent = '…';
  showPanel(TABS[kind].panel);
}

// Le fichier ouvert n'a rien à montrer : message à la place de son contenu.
function showMediaError(kind, key = 'media.unreadable') {
  document.getElementById(MEDIA[kind].key + 'Subtitle').textContent = '';
  document.getElementById(MEDIA[kind].body).innerHTML =
    `<div class="search-empty" data-i18n="${key}">${esc(t(key))}</div>`;
}

// Referme le fichier ouvert : l'onglet revient à son état vide.
function closeMedia(kind) {
  const { key, body } = MEDIA[kind];
  state[key] = null;
  _pdfThumbToken++;
  document.getElementById(key + 'Header').style.display = 'none';
  document.getElementById(body).innerHTML = '';
  document.querySelector(`#${TABS[kind].list} .content-item.active`)?.classList.remove('active');
}

const THUMB_WIDTH = 240;

// Numéro du dernier PDF ouvert ou refermé : les vignettes des autres sont abandonnées.
let _pdfThumbToken = 0;

// ─── PDF ─────────────────────────────────────────────────────────────────────

function selectPdf(filename) {
  // Page projetée, ou masquée par l'opérateur, si c'est ce PDF : les flèches repartent
  // d'elle.
  const shown = state.projection?.type === 'blank' ? state.projection.previous : state.projection;
  state.pdfPage = shown?.type === 'pdf' && shown.filename === filename ? shown.page : -1;
  openMedia('pdf', { filename, page_count: 0 });
  document.getElementById('pdfPageList').innerHTML = `<div class="search-empty">${esc(t('list.loading'))}</div>`;
  renderPdfThumbnails(state.pdf);
}

// `size` : taille d'une vignette. Sa place est réservée d'avance : sans cela, les
// vignettes qui arrivent repousseraient la page projetée hors de vue.
function renderPdfPageList(pageCount, size) {
  state.pdf.page_count = pageCount;
  // PDF remplacé par un plus court : la page projetée n'y est plus.
  if (state.pdfPage > pageCount) state.pdfPage = -1;
  updateNavButtons();
  document.getElementById('pdfSubtitle').textContent = _countMsg('pdf.pages', pageCount);
  const list = document.getElementById('pdfPageList');
  list.innerHTML = Array.from({ length: pageCount }, (_, i) => `
    <div class="list-item pdf-page-item" data-page="${i+1}" data-action="projectPdfPage">
      <div class="strophe-index">
        <div class="strophe-action"></div>
        <div class="strophe-number">${i + 1}</div>
      </div>
      <div class="pdf-page-thumb" data-thumb-page="${i+1}">
        <div class="thumb-loading" style="display:grid;place-items:center;width:100%;padding:0;aspect-ratio:${size.width}/${size.height};">…</div>
      </div>
    </div>
  `).join('');
  syncLiveList(list);
  syncActiveItems(state.projection);
}

async function renderPdfThumbnails(pdf) {
  const token = ++_pdfThumbToken;
  if (!window.pdfjsLib) return;
  try {
    const url = await mediaSource('pdf', pdf);
    const doc = await pdfjsLib.getDocument({ url }).promise;
    if (token !== _pdfThumbToken) { doc.destroy(); return; }
    const pageCount = doc.numPages;
    const size = document.createElement('canvas');
    try { _sizePdfCanvas(await doc.getPage(1), size, THUMB_WIDTH); } catch (_) { /* première page abîmée */ }
    if (token !== _pdfThumbToken) { doc.destroy(); return; }
    renderPdfPageList(pageCount, size);
    for (let p = 1; p <= pageCount; p++) {
      if (token !== _pdfThumbToken) { doc.destroy(); return; }
      const thumb = document.querySelector(`#pdfPageList .pdf-page-thumb[data-thumb-page="${p}"]`);
      if (!thumb) continue;
      try {
        const page = await doc.getPage(p);
        const canvas = document.createElement('canvas');
        await _renderPdfPageToCanvas(page, canvas, THUMB_WIDTH);
        if (token !== _pdfThumbToken) { doc.destroy(); return; }
        thumb.innerHTML = '';
        thumb.appendChild(canvas);
      } catch (e) {
        thumb.innerHTML = '<div class="thumb-loading">-</div>';
      }
    }
    doc.destroy();
  } catch (e) {
    console.warn('PDF thumbnails failed:', e);
    if (token === _pdfThumbToken) showMediaError('pdf', e?.name === 'PasswordException' ? 'pdf.password' : undefined);
  }
}

function projectPdfPage(page) {
  if (!state.pdf) return;
  state.pdfPage = page;

  document.querySelectorAll('#pdfPageList .pdf-page-item').forEach(el => {
    setLive(el, parseInt(el.dataset.page) === page);
  });

  project({ type: 'pdf', filename: state.pdf.filename, page, rev: state.pdf.rev });
}

// ─── IMAGES ──────────────────────────────────────────────────────────────────

async function selectImage(filename) {
  const image = { filename };
  openMedia('images', image);
  document.getElementById('imagePreview').innerHTML = '';
  // Une autre image, ou la même à nouveau, a pu être ouverte entre-temps.
  const isCurrent = () => state.image === image;
  const failed = () => {
    if (!isCurrent()) return;
    image.unreadable = true;
    showMediaError('images');
  };

  let url;
  try { url = await mediaSource('images', image); }
  catch (_) { failed(); return; }
  if (!isCurrent()) return;

  const preview = document.getElementById('imagePreview');
  preview.innerHTML = `
    <div class="list-item strophe-item image-page-item" data-image-preview="${esc(filename)}" data-action="projectImage">
      <div class="strophe-index">
        <div class="strophe-action"></div>
      </div>
      <img src="${esc(url)}" style="max-width:100%;max-height:400px;object-fit:contain;display:block;">
    </div>
  `;
  syncLiveList(preview);
  syncActiveItems(state.projection);

  const img = preview.querySelector('img');
  img.addEventListener('error', failed, { once: true });
  img.addEventListener('load', () => {
    if (isCurrent()) document.getElementById('imageSubtitle').textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
  }, { once: true });
}

function projectImage() {
  if (!state.image || state.image.unreadable) return;

  document.querySelectorAll('#imagePreview .strophe-item').forEach(el => {
    setLive(el, el.dataset.imagePreview === state.image.filename);
  });

  project({ type: 'image', filename: state.image.filename, rev: state.image.rev });
}

// ─── AJOUT DE PDF ET D'IMAGES ────────────────────────────────────────────────
// Bouton + des onglets PDF et Images, et fichiers déposés n'importe où sur la
// fenêtre. Aucun retour visuel : l'onglet du premier fichier ajouté s'affiche avec ce fichier sélectionné,
// sans toucher à la projection en cours.

function mediaKindOf(path) {
  const ext = (fileName(path).match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
  return Object.keys(MEDIA_FILTERS).find(k => MEDIA_FILTERS[k].extensions.includes(ext)) || null;
}

async function addMedia(kind) {
  if (!MEDIA_FILTERS[kind]) return;
  // Rend la main à la navigation clavier (flèches, Entrée, Espace) après le clic.
  document.activeElement?.closest?.('.add-media')?.blur();
  let selected;
  try {
    selected = await window.__TAURI__.dialog.open({
      multiple: true,
      filters: [MEDIA_FILTERS[kind]],
    });
  } catch (_) { return; }
  if (!selected) return;
  await importMedia(Array.isArray(selected) ? selected : [selected]);
}

// Importe les PDF et images parmi `paths` (le reste est ignoré), puis affiche
// l'onglet du premier fichier importé avec ce fichier sélectionné.
async function importMedia(paths) {
  let first = null;
  const kinds = new Set();
  for (const path of paths || []) {
    const kind = mediaKindOf(path);
    if (!kind) continue;
    try {
      await apiImportContent(kind, path);
      kinds.add(kind);
      if (!first) first = { kind, filename: fileName(path) };
    } catch (err) {
      console.warn('Import failed:', path, err);
    }
  }
  if (!first) return;

  // La liste de l'autre type éventuellement importé est rechargée ici, celle du
  // premier fichier l'est par switchSideTab.
  for (const kind of kinds) if (kind !== first.kind) loadMediaList(kind);

  // Un filtre de recherche qui masquerait le fichier ajouté est effacé.
  const input = document.getElementById(TABS[first.kind].input);
  if (!mediaMatches(first.filename, input.value.trim())) input.value = '';
  await switchSideTab(first.kind);
  // Le disque a pu garder le nom d'un fichier déjà présent, qui ne diffère que par la
  // casse ou par la forme des accents.
  const key = name => name.normalize('NFC').toLowerCase();
  const { files } = MEDIA[first.kind];
  const added = files.find(f => f.filename === first.filename) || files.find(f => key(f.filename) === key(first.filename));
  if (!added) return;
  if (first.kind === 'pdf') selectPdf(added.filename);
  else selectImage(added.filename);

  const idx = searchItems().findIndex(el => el.classList.contains('active'));
  if (idx >= 0) { state.searchCursor = idx; updateSearchCursor(); }
}

try {
  window.__TAURI__.webview.getCurrentWebview().onDragDropEvent(e => {
    handleFeedbackDrag(e.payload);
    if (e.payload.type === 'drop' && !modalOpen()) importMedia(e.payload.paths);
  }).catch(err => console.warn('Drag and drop unavailable:', err));
} catch (err) {
  console.warn('Drag and drop unavailable:', err);
}
