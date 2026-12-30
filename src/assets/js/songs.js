/**
 * songs.js - onglet Chants : recueils, recherche, chant affiché et correction de
 * son texte.
 */

// ─── CANTIQUES ───────────────────────────────────────────────────────────────

let songCache = null;

let songCachePromise = null;

// Map code de recueil → nom lisible (issu des données via `list_songbooks`).
// Sert à afficher les noms lisibles tout en filtrant/groupant par code.
const songbookNames = new Map();

function songbookName(code) {
  return (code && songbookNames.get(code)) || code || '';
}

async function loadSongbookNames() {
  try {
    const list = await apiListSongbooks();
    songbookNames.clear();
    for (const { code, name } of list) songbookNames.set(code, name);
  } catch (_) { /* liste indisponible : on retombe sur les codes */ }
}

async function loadSongCache() {
  if (songCache) return songCache;
  // Réutilise la promesse en cours et la réinitialise en cas d'échec
  // pour permettre une nouvelle tentative au prochain appel.
  if (!songCachePromise) {
    // Une lecture lancée avant une invalidation ne remplit plus le cache : ses
    // identifiants de session sont périmés.
    const reading = Promise.all([apiListSongs(), loadSongbookNames()])
      .then(([s]) => { if (songCachePromise === reading) songCache = s; return s; })
      .catch(err => { if (songCachePromise === reading) songCachePromise = null; throw err; });
    songCachePromise = reading;
  }
  return songCachePromise;
}

// Le cache et sa promesse vont ensemble : une promesse déjà résolue, laissée en
// place, serait réutilisée par `loadSongCache` sans jamais remplir le cache.
function invalidateSongCache() {
  songCache = null;
  songCachePromise = null;
}

function searchPrompt(key) {
  return `<div class="search-empty search-prompt" data-i18n="${key}">${esc(t(key))}</div>`;
}

document.getElementById('songSearchInput').addEventListener('input', async e => {
  const q = e.target.value.trim();
  if (!songCache) {
    const list = document.getElementById('songList');
    list.innerHTML = searchPrompt('list.loading');
    try {
      await loadSongCache();
    } catch (err) {
      showSongsError(err);
      return;
    }
    // L'utilisateur a pu continuer à taper pendant le chargement.
    if (e.target.value.trim() !== q) return;
  }
  refreshSongList();
});

function songQuery() {
  return document.getElementById('songSearchInput').value.trim();
}

function showSongsError(err) {
  document.getElementById('songList').innerHTML =
    `<div class="search-empty search-prompt">${esc(t('list.songsError', { err: String(err) }))}</div>`;
}

// Recueils présents dans le cache, `{ code, name }` : ceux que `list_songbooks`
// nomme, dans son ordre, puis les chants dont le recueil n'a pas de nom.
function browsableSongbooks() {
  const used = new Set(songCache.map(s => s.songbook_code || ''));
  const codes = [...songbookNames.keys()].filter(code => used.delete(code));
  return [...codes, ...used].map(code => ({ code, name: songbookName(code) || t('browse.otherSongs') }));
}

// Réaffiche la liste des chants d'après le champ de recherche et le recueil
// ouvert : résultats, chants du recueil, ou liste des recueils.
function refreshSongList() {
  if (!songCache) return;
  const books = browsableSongbooks();
  const open = books.find(b => b.code === state.openSongbook);
  // Le recueil ouvert a pu être supprimé ou masqué entre-temps.
  if (!open) state.openSongbook = null;
  setBrowseHead('song', open?.name);

  const q = songQuery();
  if (q) searchSongs(q);
  else if (open) renderSongbook(open.code);
  // Un seul recueil : rien à choisir, ses chants s'affichent directement.
  else if (books.length === 1) renderSongbook(books[0].code);
  else if (!books.length) document.getElementById('songList').innerHTML = searchPrompt('list.noSongbookAvailable');
  else {
    document.getElementById('songList').innerHTML = books.map(({ code, name }) => `
      <div class="content-item browse-row" data-action="openSongbook" data-arg="${esc(code)}">
        <span class="item-source">${esc(code)}</span>
        <span class="item-title">${esc(name)}</span>
        ${BROWSE_CHEVRON}
      </div>
    `).join('');
  }
}

function bySourceNumber(a, b) {
  return (a.source_number ?? Infinity) - (b.source_number ?? Infinity) || 0;
}

function renderSongbook(code) {
  const songs = songCache.filter(s => (s.songbook_code || '') === code).sort(bySourceNumber);
  renderSongList({ [code]: songs });
}

function openSongbook(code) {
  state.openSongbook = code;
  refreshSongList();
}

function closeSongbook() {
  browseReturnTo = state.openSongbook;
  state.openSongbook = null;
  document.getElementById('songSearchInput').value = '';
  refreshSongList();
}

function searchSongs(q) {
  if (!songCache) return;
  const isNumeric = /^\d+$/.test(q.trim());
  const num       = isNumeric ? parseInt(q, 10) : NaN;
  // Recherche par phrase (voir searchKey) : la requête doit apparaître dans le
  // titre OU dans la 1re ligne d'une strophe. Chaque candidat est testé séparément
  // pour éviter un match à cheval.
  const needle = searchKey(q);
  let hits = isNumeric
    ? songCache.filter(s => s.source_number === num)
    : songCache.filter(s => needle && (
        searchKey(s.title).includes(needle) ||
        (s.incipits || []).some(line => searchKey(line).includes(needle))
      ));
  // Recueil ouvert : la recherche s'y limite, dans l'ordre de sa liste.
  if (state.openSongbook !== null) {
    hits = hits.filter(s => (s.songbook_code || '') === state.openSongbook).sort(bySourceNumber);
  }
  // Groupé par code de recueil ; le nom lisible est résolu au rendu.
  const grouped = {};
  for (const s of hits) {
    const book = s.songbook_code || '';
    (grouped[book] = grouped[book] || []).push(s);
  }
  renderSongList(grouped);
}

function renderSongList(grouped) {
  const list = document.getElementById('songList');
  if (!Object.keys(grouped).length) {
    list.innerHTML = searchPrompt('list.noResult');
    return;
  }
  list.innerHTML = Object.entries(grouped).map(([book, items]) =>
    items.map(s => `
      <div class="content-item" data-song-id="${s.id}" data-action="loadSong">
        <span class="item-source">${esc(book)}</span>
        <span class="item-number">${s.source_number ?? ''}</span>
        <span class="item-title">${esc(s.title)}</span>
      </div>
    `).join('')
  ).join('');
  markActiveSong();
}

// La liste des résultats est réécrite entièrement à chaque rendu : sans ce
// rappel, le chant chargé perdrait sa marque de sélection (le point vert) dès
// qu'un re-rendu survient hors clic, par exemple après une synchronisation des
// recueils. Seule source de vérité pour la classe `active`.
function markActiveSong() {
  document.querySelectorAll('#songList .content-item').forEach(el => {
    el.classList.toggle('active', parseInt(el.dataset.songId) === state.songId);
  });
}

// Un recueil a été modifié dans le dossier Verso : les identifiants de la liste sont
// périmés, et plus aucun de ses chants ne s'ouvrirait.
function _rereadSongList() {
  invalidateSongCache();
  return loadSongCache().then(refreshSongList).catch(showSongsError);
}

let songReqSeq = 0;
async function loadSong(id) {
  const seq = ++songReqSeq;
  let song;
  try { song = await apiGetSong(id); }
  catch (err) {
    if (seq !== songReqSeq) return;
    alert(t('common.error', { err: String(err) }));
    _rereadSongList();
    return;
  }
  // Un autre chant a été demandé entre-temps.
  if (seq !== songReqSeq) return;
  state.song      = song;
  // L'id n'est pas sérialisé dans l'objet Song (skip_serializing côté Rust) :
  // on conserve donc l'id de session passé ici pour les opérations ultérieures
  // (sauvegarde). Sans ça, state.song.id serait undefined.
  state.songId    = id;
  // Rouvert ou corrigé pendant sa projection : la suite reprend à la strophe projetée.
  // Comparé par sa référence, l'id de session pouvant changer.
  state.songVerse = projectedVerse('song', shown => shown.title === song.title
    && (shown.songbook_code || '') === (song.songbook_code || '')
    && (shown.source_number ?? null) === (song.source_number ?? null)
    && shown.verse < song.verses.length);

  markActiveSong();

  document.getElementById('songHeader').style.display = '';
  updateEmptyState();
  renderSongHeader();

  // L'onglet a pu changer pendant le chargement.
  if (state.activeTab === 'cantiques') showPanel('panelCantique');
  renderVerseList();
  exitEditMode();
}

function renderSongHeader() {
  if (!state.song) return;
  // Kicker = nom lisible du recueil (résolu via songbookNames).
  document.getElementById('songSubtitle').textContent = songbookName(state.song.songbook_code);
  document.getElementById('songTitle').textContent = songReference(state.song);
}

function renderVerseList() {
  const song = state.song;
  if (!song) return;
  const verseList = document.getElementById('verseList');
  // songVerse garde la dernière strophe projetée, même masquée ou remplacée à
  // l'écran par un autre contenu.
  const songOnScreen = state.projection?.type === 'song';
  verseList.innerHTML = song.verses.map((verse, i) => {
    const shortLabel = verseShortLabel(verse.type, verse.number);
    const isLive = songOnScreen && i === state.songVerse;
    return `<div class="list-item strophe-item${isLive ? ' active' : ''}" data-verse="${i}" data-action="projectVerse">
      <div class="strophe-index">
        <div class="strophe-action">${isLive ? livePill() : ''}</div>
        <div class="strophe-number">${esc(shortLabel)}</div>
      </div>
      <div class="strophe-text">${esc(verse.text)}</div>
    </div>`;
  }).join('');
  syncLiveList(verseList);
}

function projectVerse(i) {
  if (!state.song) return;
  state.songVerse = i;
  project({
    type: 'song',
    id: state.songId,
    verse: i,
    title: state.song.title,
    songbook_code: state.song.songbook_code,
    source_number: state.song.source_number,
    verseText: state.song.verses[i].text,
    // Types et numéros : de quoi retraduire les libellés d'un chant déjà projeté.
    verses: state.song.verses.map(({ type, number }) => ({ type, number })),
    verseLabels: state.song.verses.map(v => verseShortLabel(v.type, v.number)),
    // Ligne de crédit : l'auteur, suivi du copyright quand il existe.
    copyright: [state.song.author, state.song.copyright]
      .map(s => (s || '').trim()).filter(Boolean).join(' - '),
  });
}

// ─── ÉDITION DE STROPHES ─────────────────────────────────────────────────────

// Référence affichée dans l'en-tête, ex. « HEC 12 - Titre ».
function songReference(song) {
  const prefix = song.songbook_code && song.source_number ? `${song.songbook_code} ${song.source_number} - ` : '';
  return prefix + song.title;
}

// Recueil fourni avec Verso : l'erreur est signalée à l'éditeur, qui la
// corrige pour tout le monde.
function reportSong() {
  if (state.song) openSongFeedback(songReference(state.song));
}

function enterEditMode() {
  if (!state.song || state.song.read_only) return;
  if (document.getElementById('songEditArea')) return;

  const verseList = document.getElementById('verseList');
  verseList.innerHTML = '';

  const wrap = document.createElement('div');
  wrap.id = 'songEditArea';
  wrap.innerHTML = `<textarea id="songEditTextarea" spellcheck="true">${esc(versesToText(state.song.verses))}</textarea>`;
  verseList.parentNode.insertBefore(wrap, verseList);
  document.getElementById('songEditTextarea').focus();

  document.getElementById('btnEditSong').style.display   = 'none';
  document.getElementById('btnCancelSong').style.display = '';
  document.getElementById('btnSaveSong').style.display   = '';
}

function exitEditMode() {
  const editArea = document.getElementById('songEditArea');
  if (editArea) editArea.remove();
  const btnEdit   = document.getElementById('btnEditSong');
  const btnReport = document.getElementById('btnReportSong');
  const readOnly  = !!state.song?.read_only;
  const btnCancel = document.getElementById('btnCancelSong');
  const btnSave   = document.getElementById('btnSaveSong');
  if (btnEdit)   btnEdit.style.display   = readOnly ? 'none' : '';
  if (btnReport) btnReport.style.display = readOnly ? '' : 'none';
  if (btnCancel) btnCancel.style.display = 'none';
  if (btnSave)   { btnSave.style.display = 'none'; btnSave.disabled = false; }
  if (state.song) renderVerseList();
}

async function saveSong() {
  const textarea = document.getElementById('songEditTextarea');
  if (!textarea) return;
  const verses = textToVerses(textarea.value);
  if (!verses.length) { alert(t('song.minOneVerse')); return; }

  const btn = document.getElementById('btnSaveSong');
  btn.disabled = true;

  const id = state.songId;
  const seq = songReqSeq;
  try {
    if (id == null) throw t('song.changed');
    await apiUpdateSong(id, verses);
  } catch (e) {
    alert(t('common.error', { err: String(e) }));
    // Le recueil a pu changer sur le disque : cet identifiant désigne alors un autre
    // chant, qu'un second essai écraserait.
    const now = id == null ? null : await apiGetSong(id).catch(() => null);
    if (seq === songReqSeq && JSON.stringify(now) !== JSON.stringify(state.song)) {
      state.songId = null;
      await _rereadSongList();
    }
    btn.disabled = false;
    return;
  }
  // Publication automatique différée vers le dépôt partagé (no-op si le poste
  // n'est pas configuré pour la synchronisation). Non bloquant pour l'UI.
  _scheduleSyncPush();
  // Les premières lignes, où porte la recherche, ont pu changer. Un échec s'affiche
  // dans la liste à la recherche suivante.
  invalidateSongCache();
  loadSongCache().catch(() => {});
  // Un autre chant a pu être ouvert pendant l'enregistrement : il reste affiché.
  if (seq === songReqSeq) await loadSong(id);
}
