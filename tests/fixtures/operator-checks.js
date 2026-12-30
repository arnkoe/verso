// Contrôles automatiques de la fenêtre opérateur : chaque cas charge la vraie fenêtre
// (fixture Parcours) dans un cadre neuf, la pilote au clavier et à la souris, puis
// vérifie le résultat. `?only=texte` : seulement les cas dont le nom le contient.
// Résultats dans la page et dans window.__checks ({ done, failed, results }).
const CASES = [];
const check = (name, options, run) => CASES.push(run ? { name, options, run } : { name, options: {}, run: options });

const sleep = ms => new Promise(done => setTimeout(done, ms));

function same(actual, expected, what = '') {
  const [a, b] = [actual, expected].map(v => JSON.stringify(v));
  if (a !== b) throw new Error(`${what ? what + ' : ' : ''}obtenu ${a}, attendu ${b}`);
}

function ok(value, what) {
  if (!value) throw new Error(what);
}

async function openOperator({ lang = 'fr', size = [1280, 820], projection, slowState, page = 'operator-browse.html' } = {}) {
  localStorage.clear();
  const frame = document.createElement('iframe');
  [frame.width, frame.height] = size;
  const query = new URLSearchParams({ lang, ...(projection && { projection: JSON.stringify(projection) }), ...(slowState && { slowState }) });
  frame.src = `${page}?${query}`;
  document.body.append(frame);
  const w = frame.contentWindow;
  const get = code => w.eval(code);
  const $ = selector => w.document.querySelector(selector);
  const $$ = selector => [...w.document.querySelectorAll(selector)];
  for (let i = 0; ; i++) {
    try { if (w.document.readyState === 'complete' && get('!!songCache && !!state.bibleCode')) break; } catch (_) { /* pas encore chargée */ }
    if (i > 300) throw new Error('fenêtre non chargée');
    await sleep(10);
  }
  await sleep(20);

  const o = {
    w, get, $, $$, frame, sleep,
    errors: w.__fixtureErrors,
    data: w.__fixtureData,
    delay: w.__fixtureDelay,
    fail: w.__fixtureThrow,
    handlers: w.__fixtureHandlers,
    // Laisse passer les réponses simulées et les observateurs du DOM.
    settle: (ms = 25) => sleep(ms),
    calls: cmd => w.__fixtureCalls.filter(c => c.cmd === cmd).map(c => c.args),
    projected: () => o.calls('set_projection_state').at(-1)?.payload,
    text: selector => $(selector)?.textContent.trim().replace(/\s+/g, ' '),
    texts: selector => $$(selector).map(el => el.textContent.trim().replace(/\s+/g, ' ')),
    visible: selector => !!$(selector)?.getClientRects().length,
    async type(selector, text) {
      const el = $(selector);
      el.focus();
      el.value = text;
      el.dispatchEvent(new w.Event('input', { bubbles: true }));
      await o.settle();
    },
    async click(target, ms) {
      const el = typeof target === 'string' ? $(target) : target;
      if (!el) throw new Error(`élément absent : ${target}`);
      el.click();
      await o.settle(ms);
    },
    // Renvoie vrai si la page a pris la touche en charge (preventDefault).
    async key(key, options = {}) {
      const target = w.document.activeElement || w.document.body;
      const taken = !target.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }));
      await o.settle();
      return taken;
    },
    async tab(name) { get(`switchSideTab('${name}')`); await o.settle(); },
    // Chants ajoutés à « Mon recueil » (MR), puis relus comme après un import.
    async addSongs(...songs) {
      songs.forEach((song, i) => o.data.songs.push({
        id: 500 + i, songbook_code: 'MR', source_number: 10 + i, file: 'songbook-mr.json', read_only: false,
        verses: [{ type: 'verse', number: 1, text: 'Texte' }], ...song,
      }));
      get("applyContentChange('songbooks')");
      await o.settle();
    },
    async openSong(id) { get(`loadSong(${id})`); await o.settle(); },
    live: list => $$(`${list} .list-item.active`).map(el => Number(el.dataset.verse ?? el.dataset.page)),
  };
  return o;
}

// Le serveur de fixtures n'interdit pas le cache : relit les fichiers de la page, pour
// ne jamais contrôler une version précédente.
async function refreshCache() {
  const url = new URL('../../src/operator.html', location.href);
  const html = await (await fetch(url, { cache: 'reload' })).text();
  const files = [...html.matchAll(/(?:src|href)="(assets\/(?:js|css)\/[^"]+)"/g)].map(m => new URL(m[1], url));
  files.push(new URL('operator-song-stub.js', location.href), new URL('operator-browse.html', location.href));
  await Promise.all(files.map(file => fetch(file, { cache: 'reload' })));
}

async function runChecks() {
  await refreshCache();
  const only = new URLSearchParams(location.search).get('only');
  const cases = CASES.filter(c => !only || c.name.includes(only));
  const results = [];
  window.__checks = { done: false, failed: 0, results };
  for (const { name, options, run } of cases) {
    let o, error = null;
    try {
      o = await openOperator(options);
      await run(o);
      if (o.errors.length) throw new Error(`erreurs JavaScript : ${o.errors.join(' | ')}`);
    } catch (e) { error = e.message; }
    o?.frame.remove();
    document.querySelectorAll('iframe').forEach(f => f.remove());
    results.push({ name, error });
    if (error) window.__checks.failed++;
    const li = document.createElement('li');
    li.className = error ? 'ko' : 'ok';
    li.textContent = name;
    if (error) li.append(Object.assign(document.createElement('pre'), { textContent: error }));
    document.getElementById('results').append(li);
  }
  window.__checks.done = true;
  document.getElementById('summary').textContent =
    `${results.length - window.__checks.failed} réussis, ${window.__checks.failed} en échec, sur ${results.length}`;
}

// ─── RECHERCHE DE CHANTS ─────────────────────────────────────────────────────

const SONG_TITLES = '#songList .item-title';

check('chants : recherche tolérante', async o => {
  await o.addSongs(
    { title: 'Ô cœur sacré', verses: [{ type: 'verse', number: 1, text: "J'ai trouvé l'ami fidèle,\nsuite" }] },
    { title: 'Saint, saint, saint !' },
    { title: 'Ægypte <b>gras</b> & "cité"' },
    { title: 'L’Agneau de Dieu' },
  );
  const found = async q => { await o.type('#songSearchInput', q); return o.texts(SONG_TITLES); };
  same(await found('coeur'), ['Ô cœur sacré'], 'oe pour œ');
  same(await found('cœur SACRE'), ['Ô cœur sacré'], 'œ, casse et accents');
  same(await found('aegypte'), ['Ægypte <b>gras</b> & "cité"'], 'ae pour æ');
  same(await found("l'agneau"), ['L’Agneau de Dieu'], 'apostrophe droite');
  same(await found('l’agneau'), ['L’Agneau de Dieu'], 'apostrophe courbe');
  same(await found('lagneau'), ['L’Agneau de Dieu'], 'sans apostrophe');
  same(await found('l agneau'), ['L’Agneau de Dieu'], 'espace pour apostrophe');
  same(await found('  agneau   de  '), ['L’Agneau de Dieu'], 'espaces');
  same(await found('saint saint saint'), ['Saint, saint, saint !'], 'sans ponctuation');
  same(await found('jai trouve l’ami'), ['Ô cœur sacré'], 'incipit');
  same(await found('suite'), [], 'hors première ligne');
  same(await found('<b>gras'), ['Ægypte <b>gras</b> & "cité"'], 'HTML échappé');
  ok(!o.$('#songList b'), 'le titre est interprété comme du HTML');
  same(await found('zzz'), []);
  same(o.text('#songList'), 'Aucun résultat');
  same(await found('!!!'), [], 'ponctuation seule');
});

check('chants : numéro, recueil ouvert et croix', async o => {
  await o.type('#songSearchInput', '1');
  same(o.texts('#songList .content-item'), ['HEC 1 Chant officiel', 'MR 1 Chant personnel']);
  await o.click('.field-clear');
  same(o.get('document.activeElement.id'), 'songSearchInput');
  same(o.texts('#songList .item-source'), ['HEC', 'MR']);
  await o.click('#songList [data-arg="MR"]');
  same([o.visible('#songBrowseHead'), o.text('#songBrowseTitle')], [true, 'Mon recueil']);
  await o.type('#songSearchInput', '12');
  same(o.text('#songList'), 'Aucun résultat');
  await o.click('#songBrowseHead .browse-back');
  same([o.$('#songSearchInput').value, o.visible('#songBrowseHead')], ['', false]);
  ok(o.$('#songList [data-arg="MR"]').classList.contains('cursor'), 'le curseur ne revient pas sur le recueil quitté');
  await o.click('#songList [data-arg="HEC"]');
  same(o.texts('#songList .item-number').slice(0, 3), ['1', '2', '3']);
});

check('chants : saisie pendant le chargement', async o => {
  o.delay.list_songs = 60;
  o.get('invalidateSongCache()');
  await o.type('#songSearchInput', 'pers');
  same(o.text('#songList'), 'Chargement…');
  o.type('#songSearchInput', 'personnel');
  await o.settle(100);
  same(o.texts(SONG_TITLES), ['Chant personnel']);
  o.fail.list_songs = 'Recueil <b>x</b> invalide';
  o.get('invalidateSongCache()');
  await o.type('#songSearchInput', 'a');
  await o.settle(80);
  ok(o.text('#songList').endsWith('Recueil <b>x</b> invalide'), 'erreur non affichée');
  delete o.fail.list_songs;
  await o.type('#songSearchInput', 'personnel');
  await o.settle(80);
  same(o.texts(SONG_TITLES), ['Chant personnel'], 'nouvel essai');
});

check('chants : aucun recueil, puis un seul', async o => {
  const all = o.data.songs.splice(0);
  o.get("applyContentChange('songbooks')");
  await o.settle();
  same(o.text('#songList'), 'Aucun recueil disponible.');
  o.data.songs.push(all.find(s => s.songbook_code === 'MR'));
  o.get("applyContentChange('songbooks')");
  await o.settle();
  same(o.texts(SONG_TITLES), ['Chant personnel']);
  same(o.visible('#songBrowseHead'), false);
});

// ─── CHANT AFFICHÉ ───────────────────────────────────────────────────────────

check('chants : deux clics, réponses dans le désordre', async o => {
  o.delay.get_song = ({ id }) => (id === 0 ? 60 : 5);
  o.get('loadSong(0)');
  o.get('loadSong(1)');
  await o.settle(100);
  same([o.text('#songTitle'), o.get('state.songId')], ['MR 1 - Chant personnel', 1]);
});

check('chants : onglet changé avant la réponse', async o => {
  o.delay.get_song = 40;
  o.get('loadSong(1)');
  await o.tab('bible');
  await o.settle(60);
  same([o.$('#panelBible').classList.contains('active'), o.visible('#panelCantique')], [true, false]);
  await o.tab('cantiques');
  same(o.text('#songTitle'), 'MR 1 - Chant personnel');
});

check('chants : chant introuvable', async o => {
  await o.openSong(1);
  const alerts = [];
  o.w.alert = m => alerts.push(m);
  await o.openSong(9999);
  same(alerts, ['Erreur : Chant introuvable']);
  same([o.text('#songTitle'), o.get('state.songId')], ['MR 1 - Chant personnel', 1]);
});

check('chants : le chant projeté rouvert garde son repère', async o => {
  await o.openSong(1);
  await o.click('#verseList [data-verse="1"]');
  same(o.live('#verseList'), [1]);
  await o.openSong(0);
  same(o.live('#verseList'), [], 'autre chant');
  await o.openSong(1);
  same([o.live('#verseList'), o.get('state.songVerse')], [[1], 1], 'rouvert');
  await o.click('#btnHideProjection');
  await o.openSong(1);
  same([o.live('#verseList'), o.get('state.songVerse')], [[], 1], 'masqué');
  await o.get('restoreAndOpenProjection()');
  await o.settle();
  same(o.live('#verseList'), [1], 'réaffiché');
});

check('chants : reprise au lancement', {
  projection: { type: 'song', id: 40, verse: 1, title: 'Chant personnel', songbook_code: 'MR', source_number: 1, verseText: 'x', verseLabels: ['S1', 'R'] },
}, async o => {
  ok(o.text('#previewContent').includes('Chant personnel'), 'aperçu vide');
  await o.openSong(0);
  same(o.live('#verseList'), [], 'autre chant');
  await o.openSong(1);
  same(o.live('#verseList'), [1]);
});

check('chants : recueil renommé, masqué, supprimé pendant la projection', async o => {
  await o.openSong(1);
  await o.click('#verseList [data-verse="0"]');
  o.w.__fixtureRename('songbooks', 'MR', 'Nos chants', 'NC');
  await o.settle();
  same([o.text('#songSubtitle'), o.text('#songTitle'), o.get('state.songId')], ['Nos chants', 'NC 1 - Chant personnel', 1001]);
  same(o.live('#verseList'), [0]);
  o.w.__fixtureHide('songbook-mr.json', false);
  await o.settle();
  same([o.live('#verseList'), o.text('#songTitle')], [[0], 'NC 1 - Chant personnel'], 'masqué');
  await o.key('ArrowDown');
  o.get('document.activeElement.blur()');
  await o.key('ArrowDown');
  same(o.projected().verse, 1);
  o.data.songs.splice(1, 1);
  o.get("applyContentChange('songbooks')");
  await o.settle();
  same(o.get('state.songId'), null, 'supprimé');
});

check('chants : deux chants de même numéro après une relecture', async o => {
  await o.addSongs({ title: 'Premier', source_number: 7 }, { title: 'Second', source_number: 7 });
  await o.openSong(501);
  o.w.__fixtureRename('songbooks', 'HEC', 'Hymnes', 'HEC');
  await o.settle();
  same(o.get('state.songId'), 1501);
});

check('chants : deux chants identiques, identifiants inchangés après une relecture', async o => {
  await o.addSongs({ title: 'Double', source_number: 7 }, { title: 'Double', source_number: 7 });
  await o.openSong(501);
  o.get("applyContentChange('songbooks')");
  await o.settle();
  same(o.get('state.songId'), 501);
});

// ─── ÉDITEUR ─────────────────────────────────────────────────────────────────

const EDITOR = '#songEditTextarea';
const edit = async (o, text) => {
  await o.click('#btnEditSong');
  if (text !== undefined) o.$(EDITOR).value = text;
};

check('éditeur : enregistrer', async o => {
  await o.openSong(1);
  same([o.visible('#btnEditSong'), o.visible('#btnSaveSong'), o.visible('#btnReportSong')], [true, false, false]);
  await edit(o);
  same(o.$(EDITOR).value, 'S1\nPremière ligne de la strophe\nDeuxième ligne\n\nR\nPremière ligne du refrain\nDeuxième ligne');
  same([o.visible('#btnEditSong'), o.visible('#btnSaveSong'), o.visible('#btnCancelSong')], [false, true, true]);
  o.$(EDITOR).value = 'S1\n<i>Neuf</i>\n\nR2\nRefrain neuf';
  await o.click('#btnSaveSong');
  same(o.calls('update_song'), [{ id: 1, verses: [
    { type: 'verse', number: 1, text: '<i>Neuf</i>' }, { type: 'chorus', number: 2, text: 'Refrain neuf' }] }]);
  same(o.texts('#verseList .strophe-text'), ['<i>Neuf</i>', 'Refrain neuf']);
  same([o.visible('#btnEditSong'), o.visible('#btnSaveSong'), !!o.$(EDITOR)], [true, false, false]);
  await o.type('#songSearchInput', 'neuf');
  same(o.texts(SONG_TITLES), ['Chant personnel'], 'incipit relu');
});

check('éditeur : double clic sur Sauvegarder', async o => {
  await o.openSong(1);
  await edit(o, 'Neuf');
  o.delay.update_song = 30;
  o.$('#btnSaveSong').click();
  o.$('#btnSaveSong').click();
  await o.settle(80);
  same(o.calls('update_song').length, 1);
});

check('éditeur : échec, texte vide et annulation', async o => {
  const alerts = [];
  o.w.alert = m => alerts.push(m);
  await o.openSong(1);
  await edit(o, 'Neuf');
  o.fail.update_song = 'Écriture : disque plein';
  await o.click('#btnSaveSong');
  same(alerts, ['Erreur : Écriture : disque plein']);
  same([o.$(EDITOR).value, o.$('#btnSaveSong').disabled], ['Neuf', false], 'saisie gardée');
  o.$(EDITOR).value = ' \n\n ';
  await o.click('#btnSaveSong');
  same(alerts[1], 'Le chant doit avoir au moins une strophe.');
  await o.click('#btnCancelSong');
  same(o.texts('#verseList .strophe-number'), ['S1', 'R']);
  await edit(o);
  ok(o.$(EDITOR).value.startsWith('S1\nPremière'), 'le texte annulé revient');
});

// Recueil corrigé à la main pendant que Verso est ouvert : les rangs, donc les
// identifiants, ont glissé, et celui du chant ouvert désigne maintenant un homonyme.
check('éditeur : recueil modifié dans le dossier depuis l’ouverture', async o => {
  const alerts = [];
  o.w.alert = m => alerts.push(m);
  await o.openSong(1);
  await edit(o, 'Neuf');
  const song = o.data.songs.find(s => s.id === 1);
  o.data.songs.push({ ...song, id: 1, verses: [{ type: 'verse', number: 1, text: 'Homonyme' }] });
  song.id = 901;
  o.fail.update_song = 'Ce chant a changé';
  await o.click('#btnSaveSong');
  delete o.fail.update_song;
  await o.click('#btnSaveSong');
  same(o.data.songs.find(s => s.id === 1).verses[0].text, 'Homonyme', 'homonyme écrasé');
  same(alerts.length, 2);
  ok(alerts[1].includes('Copiez votre texte'), alerts[1]);
  same([o.$(EDITOR).value, o.$('#btnSaveSong').disabled], ['Neuf', false], 'saisie gardée');
  // Le chant se rouvre depuis la liste, relue.
  await o.type('#songSearchInput', 'personnel');
  await o.click('#songList [data-song-id="901"]');
  same([alerts.length, o.get('state.songId'), !!o.$(EDITOR)], [2, 901, false]);
});

// La liste affichée est relue quand un de ses chants n'existe plus sous cet identifiant.
check('chants : liste périmée relue', async o => {
  o.w.alert = () => {};
  await o.type('#songSearchInput', 'personnel');
  o.data.songs.find(s => s.id === 1).id = 901;
  await o.click('#songList [data-song-id="1"]');
  await o.click('#songList [data-song-id="901"]');
  same(o.get('state.songId'), 901);
});

check('éditeur : enregistré mais relecture impossible', async o => {
  const alerts = [];
  o.w.alert = m => alerts.push(m);
  await o.openSong(1);
  await edit(o, 'Neuf');
  o.fail.list_songs = 'Lecture impossible';
  await o.click('#btnSaveSong');
  same([alerts, o.texts('#verseList .strophe-text'), !!o.$(EDITOR)], [[], ['Neuf'], false], 'le chant est enregistré');
  await o.type('#songSearchInput', 'neuf');
  ok(o.text('#songList').endsWith('Lecture impossible'), 'erreur non affichée');
});

check('éditeur : autre chant ouvert pendant l’enregistrement', async o => {
  await o.openSong(1);
  await edit(o, 'Neuf');
  o.delay.update_song = 40;
  o.$('#btnSaveSong').click();
  await o.openSong(0);
  await o.settle(80);
  same([o.text('#songTitle'), o.get('state.songId')], ['HEC 1 - Chant officiel', 0]);
  same(o.data.songs.find(s => s.id === 1).verses[0].text, 'Neuf');
});

check('éditeur : strophe corrigée pendant sa projection', async o => {
  await o.openSong(1);
  await o.click('#verseList [data-verse="0"]');
  await edit(o, 'S1\nNeuf\n\nR\nRefrain');
  await o.click('#btnSaveSong');
  same([o.live('#verseList'), o.get('state.songVerse')], [[0], 0]);
  o.get('document.activeElement.blur()');
  await o.key('ArrowDown');
  same(o.projected().verse, 1, 'la flèche passe à la strophe suivante');
});

check('éditeur : onglet et langue changés pendant la saisie', async o => {
  await o.openSong(1);
  await edit(o, 'S1\nEn cours');
  await o.tab('bible');
  await o.tab('cantiques');
  o.get("setLang('en', _retranslateDynamic)");
  await o.settle();
  same([o.$(EDITOR)?.value, o.$$('#verseList .strophe-item').length], ['S1\nEn cours', 0]);
  await o.click('#btnCancelSong');
  same(o.texts('#verseList .strophe-number'), ['V1', 'C']);
});

check('éditeur : touches de la zone de texte', async o => {
  await o.openSong(1);
  await edit(o);
  for (const key of ['ArrowDown', 'Enter', '/', 'Escape']) same(await o.key(key), false, key);
  same(o.calls('set_projection_state').length, 0);
  ok(o.$(EDITOR), 'éditeur fermé');
});

check('éditeur : chant fourni avec Verso', async o => {
  await o.openSong(0);
  same([o.visible('#btnEditSong'), o.visible('#btnReportSong')], [false, true]);
  o.get('enterEditMode()');
  same(!!o.$(EDITOR), false);
});

// ─── BIBLE ───────────────────────────────────────────────────────────────────

const BIBLE_ROWS = '#bibleList .content-item';
const openBible = async (o, q) => { await o.tab('bible'); if (q) await o.type('#bibleSearchInput', q); };

check('Bible : références', async o => {
  await openBible(o);
  const opens = async (q, title) => { await o.type('#bibleSearchInput', q); same(o.text('#bibleTitle'), title, q); };
  await opens('genese 3', 'Genèse 3:1-2');
  await opens('ps. 23', 'Psaume 23:1-2');
  await opens('1jean3', '1 Jean 3:1-2');
  await opens('cantique des cantiques 2', 'Cantique des Cantiques 2:1-2');
  await opens('jean 3 : 16–18', 'Jean 3:1-2');
  await o.type('#bibleSearchInput', 'ju 1');
  same(o.texts(BIBLE_ROWS), ['Jude 1']);
  await o.type('#bibleSearchInput', '<zz>');
  same(o.text('#bibleList'), 'Aucun livre trouvé');
  await o.type('#bibleSearchInput', 'jean 99');
  same([o.text('#bibleList'), o.text('#bibleTitle')], ['Référence introuvable', 'Jude 1:1-2']);
  await o.type('#bibleSearchInput', 'jean 0');
  same(o.text('#bibleList'), 'Référence introuvable');
});

check('Bible : livre ouvert et numéro seul', async o => {
  await openBible(o);
  await o.click('#bibleList [data-arg="Jean"]');
  same(o.$$('#bibleList .chapter-cell').length, 21);
  await o.type('#bibleSearchInput', '4');
  same(o.text('#bibleTitle'), 'Jean 4:1-2');
  await o.type('#bibleSearchInput', '4:12');
  same(o.text('#bibleList .chapter-cell.active'), '4');
  await o.type('#bibleSearchInput', '22');
  same(o.text('#bibleList'), 'Aucun résultat');
  await o.type('#bibleSearchInput', 'ruth 2');
  same([o.text('#bibleTitle'), o.visible('#bibleBrowseHead')], ['Ruth 2:1-2', false]);
  await o.key('Escape');
  same([o.$('#bibleSearchInput').value, o.text('#bibleBrowseTitle')], ['', 'Jean']);
  await o.key('Escape');
  ok(o.$('#bibleList .cursor').textContent.startsWith('Jean'), 'curseur sur le livre quitté');
  await o.click('#bibleList .browse-row:nth-child(6)');
  same(o.text('#bibleTitle'), 'Abdias 1:1-2', 'livre à un chapitre');
});

check('Bible : traduction changée pendant la projection', async o => {
  await openBible(o, 'ps 23');
  await o.click('#bibleVerseList [data-verse="1"]');
  await o.click('#bibleTranslations [data-arg="LSG"]');
  same([o.text('#bibleTitle'), o.live('#bibleVerseList')], ['Psaumes 23:1-2', [1]]);
  same([o.projected().bibleCode, o.projected().reference], ['LSG', 'Psaumes 23:2']);
});

check('Bible : traductions cliquées vite, réponses dans le désordre', async o => {
  await openBible(o, 'jean 3');
  await o.click('#bibleVerseList [data-verse="1"]');
  o.delay.bible_chapter = ({ bibleCode }) => (bibleCode === 'LSG' ? 60 : 5);
  o.$('#bibleTranslations [data-arg="LSG"]').click();
  o.$('#bibleTranslations [data-arg="DRB"]').click();
  await o.settle(120);
  same([o.get('state.bible.bibleCode'), o.get('state.bibleCode'), o.text('#bibleTranslations .active')], ['DRB', 'DRB', 'DRB']);
  same([o.projected().bibleCode, o.live('#bibleVerseList')], ['DRB', [1]]);
});

check('Bible : autre chapitre demandé pendant un changement de traduction', async o => {
  await openBible(o, 'jean 3');
  await o.click('#bibleVerseList [data-verse="1"]');
  o.delay.bible_chapter = 40;
  await o.click('#bibleTranslations [data-arg="LSG"]', 5);
  await o.type('#bibleSearchInput', 'ruth 2');
  await o.settle(100);
  same(o.text('#bibleTitle'), 'Ruth 2:1-2');
  same(o.projected().reference, 'Jean 3:2', 'rien d’autre ne doit être projeté');
});

check('Bible : autre verset projeté, puis masqué, pendant un changement de traduction', async o => {
  await openBible(o, 'jean 3');
  await o.click('#bibleVerseList [data-verse="0"]');
  o.delay.bible_chapter = 40;
  await o.click('#bibleTranslations [data-arg="LSG"]', 5);
  await o.click('#bibleVerseList [data-verse="1"]', 80);
  same([o.projected().bibleCode, o.projected().reference], ['LSG', 'Jean 3:2']);
  await o.click('#bibleTranslations [data-arg="DRB"]', 5);
  await o.click('#btnHideProjection', 80);
  same([o.projected().type, o.get('state.bible.bibleCode')], ['blank', 'DRB']);
});

check('Bible : chapitre absent de l’autre traduction', async o => {
  await openBible(o, 'jean 3');
  await o.click('#bibleVerseList [data-verse="1"]');
  o.fail.bible_chapter = 'Référence introuvable';
  await o.click('#bibleTranslations [data-arg="LSG"]');
  same(o.text('#bibleList'), 'Référence introuvable');
  same([o.text('#bibleTitle'), o.get('state.bible.bibleCode')], ['Jean 3:1-2', 'DRB']);
  delete o.fail.bible_chapter;
  await o.click('#bibleTranslations [data-arg="DRB"]');
  same([o.get('state.bibleCode'), o.live('#bibleVerseList')], ['DRB', [1]]);
});

check('Bible : traduction illisible', async o => {
  await openBible(o, 'jean 3');
  o.fail.bible_books = 'LSG : Bible invalide';
  await o.click('#bibleTranslations [data-arg="LSG"]');
  same(o.text('#bibleList'), 'LSG : Bible invalide');
});

check('Bible : erreur arrivée après une autre saisie', async o => {
  await openBible(o);
  o.delay.bible_chapter = 40;
  await o.type('#bibleSearchInput', 'jean 99');
  await o.type('#bibleSearchInput', 'ruth');
  await o.settle(60);
  same(o.texts(BIBLE_ROWS), ['Ruth']);
});

check('Bible : onglet changé avant la réponse', async o => {
  await openBible(o);
  o.delay.bible_chapter = 40;
  await o.type('#bibleSearchInput', 'jean 3');
  await o.tab('cantiques');
  await o.settle(60);
  same([o.visible('#panelBible'), o.$('#panelCantique').classList.contains('active')], [false, true]);
});

check('Bible : le chapitre projeté rouvert garde son repère', async o => {
  await openBible(o, 'jean 3');
  await o.click('#bibleVerseList [data-verse="1"]');
  await o.type('#bibleSearchInput', 'ruth 2');
  same(o.live('#bibleVerseList'), []);
  await o.type('#bibleSearchInput', 'jean 3');
  same([o.live('#bibleVerseList'), o.get('state.bibleVerse')], [[1], 1]);
});

check('Bible : verset projeté, puis un chant', async o => {
  await openBible(o, 'jean 3');
  await o.click('#bibleVerseList [data-verse="1"]');
  await o.tab('cantiques');
  await o.openSong(1);
  await o.click('#verseList [data-verse="0"]');
  same([o.live('#verseList'), o.live('#bibleVerseList')], [[0], []]);
  o.w.__fixtureRename('bibles', 'LSG', 'Segond', 'SEG');
  await o.tab('bible');
  await o.settle();
  same(o.live('#bibleVerseList'), []);
});

check('Bible : renommée, masquée, puis aucune', async o => {
  await openBible(o, 'jean 3');
  await o.click('#bibleVerseList [data-verse="1"]');
  o.w.__fixtureRename('bibles', 'DRB', 'Ma Darby', 'MD');
  await o.settle();
  same([o.text('#bibleSubtitle'), o.get('state.bibleCode'), o.live('#bibleVerseList')], ['Traduction Ma Darby', 'MD', [1]]);
  o.w.__fixtureHide('bible-drb.json', false);
  await o.settle();
  same([o.get('state.bible.bibleCode'), o.projected().bibleCode], ['LSG', 'DRB'], 'masquée');
  o.w.__fixtureHide('bible-lsg.json', false);
  await o.settle();
  same([o.text('#bibleTitle'), o.visible('#bibleTranslations')], ['Jean 3:1-2', false], 'chapitre gardé');
  await o.type('#bibleSearchInput', '');
  same(o.text('#bibleList'), 'Aucune Bible disponible.');
});

// ─── CLAVIER ─────────────────────────────────────────────────────────────────

check('clavier : parcours complet depuis le champ', async o => {
  same(o.get('document.activeElement.id'), 'songSearchInput');
  await o.key('ArrowDown');
  await o.key('ArrowDown');
  same(o.text('#songList .cursor .item-source'), 'MR', 'fin de liste');
  await o.key('Enter');
  same(o.get('document.activeElement.id'), 'songSearchInput', 'le champ garde la main');
  await o.key('Enter');
  same(o.text('#songTitle'), 'MR 1 - Chant personnel');
  await o.key('Enter');
  same(o.projected().verse, 0, 'Entrée projette la première strophe');
  await o.key('ArrowRight');
  same(o.projected().verse, 1);
  const n = o.calls('set_projection_state').length;
  await o.key('ArrowDown');
  await o.key('Enter');
  same(o.calls('set_projection_state').length, n, 'fin du chant');
  await o.key('ArrowLeft');
  await o.key('ArrowUp');
  same(o.projected().verse, 0, 'début du chant');
  same([o.$('#btnPrev').disabled, o.$('#btnNext').disabled], [true, false]);
});

check('clavier : onglets, champ de recherche et modale', async o => {
  const active = () => o.get('state.activeTab');
  for (const tab of ['bible', 'pdf', 'images', 'cantiques']) { await o.key('Tab'); same(active(), tab); }
  await o.key('Tab', { shiftKey: true });
  same(active(), 'images');
  same(await o.key('Tab', { ctrlKey: true }), false, 'Ctrl+Tab');
  o.get('document.activeElement.blur()');
  // AZERTY : « / » s'obtient avec Maj, le code physique diffère.
  await o.key('/', { shiftKey: true, code: 'Period' });
  same(o.get('document.activeElement.id'), 'imageSearchInput');
  same(await o.key('/'), false, '« / » se saisit dans le champ');
  o.get('document.activeElement.blur()');
  await o.key('F', { metaKey: true });
  same(o.get('document.activeElement.id'), 'imageSearchInput', 'Cmd F, verr. maj.');
  o.get('openSettings()');
  await o.settle();
  for (const key of ['p', 'm', 'f']) same(await o.key(key, { metaKey: true }), true, key);
  await o.key('Tab');
  same([active(), o.calls('set_projection_state').length, o.calls('open_projection').length], ['images', 0, 0]);
  await o.key('Escape');
  same(o.get('modalOpen()'), false);
});

check('clavier : projeter, masquer, réafficher', async o => {
  await o.openSong(1);
  await o.click('#verseList [data-verse="1"]');
  await o.key('m', { ctrlKey: true });
  same([o.projected().type, o.projected().previous.verse, o.text('#previewContent'), o.live('#verseList')], ['blank', 1, '', []]);
  await o.key('m', { ctrlKey: true });
  same(o.projected().previous.verse, 1, 'masquer deux fois');
  await o.key('p', { ctrlKey: true });
  same([o.projected().type, o.projected().verse, o.live('#verseList')], ['song', 1, [1]]);
  same([o.calls('open_projection').length, o.$('#btnCloseProjection').hidden], [1, false]);
});

check('clavier : grille des chapitres', async o => {
  await openBible(o);
  await o.click('#bibleList [data-arg="Jean"]');
  const cursor = () => o.text('#bibleList .cursor');
  const cols = o.get("getComputedStyle(document.querySelector('.chapter-grid')).gridTemplateColumns.split(' ').length");
  o.$('#bibleSearchInput').focus();
  await o.key('ArrowRight');
  same(cursor(), '2');
  await o.key('ArrowDown');
  same(cursor(), String(2 + cols));
  for (let i = 0; i < 30; i++) o.get("moveChapterCursor('ArrowDown')");
  await o.settle();
  ok(Number(cursor()) > 21 - cols, 'dernière rangée');
  await o.key('ArrowUp');
  await o.key('Enter');
  ok(/^Jean \d+:1-2$/.test(o.text('#bibleTitle')), 'chapitre non chargé');
});

check('projection : l’état renvoyé par le Rust n’est pas rejoué', async o => {
  await o.openSong(1);
  let renders = 0;
  const render = o.w.updatePreview;
  o.w.updatePreview = s => { renders++; render(s); };
  await o.click('#verseList [data-verse="0"]');
  same(renders, 1, 'rendus de l’aperçu');
  // Deux projections rapprochées : le premier renvoi ne ramène pas l'ancienne.
  const seen = [];
  o.w.updatePreview = s => { seen.push(s.verse); render(s); };
  o.get('projectVerse(1); projectVerse(0); projectVerse(1)');
  await o.settle();
  same(seen, [1, 0, 1]);
  // Une autre fenêtre masque la projection.
  o.w.__TAURI__.event.emit('projection-update', { type: 'blank' });
  await o.settle();
  same([o.get('state.projection.type'), o.live('#verseList')], ['blank', []]);
});

// ─── PDF ET IMAGES ───────────────────────────────────────────────────────────

check('images : sélection, projection, reprise', async o => {
  o.handlers.list_content = ({ kind }) => (kind === 'images' ? [{ filename: 'a <b>.png' }, { filename: 'é.png' }] : []);
  o.handlers.media_path = () => new URL('../../src/assets/logo.png', location.href).href;
  await o.tab('images');
  await o.click('#imageList .content-item');
  same([o.text('#imageTitle'), !!o.$('#imagePreview .active')], ['a <b>.png', false]);
  await o.click('#imagePreview .list-item');
  same(o.projected(), { type: 'image', filename: 'a <b>.png', rev: o.get('state.image.rev') });
  await o.click('#imageList .content-item:nth-child(2)');
  same(!!o.$('#imagePreview .active'), false, 'sélectionné, pas projeté');
  await o.click('#imageList .content-item:nth-child(1)');
  same(!!o.$('#imagePreview .active'), true, 'reprise');
  o.w.dispatchEvent(new Event('focus'));
  await o.settle();
  same(o.text('#imageList .active'), 'a <b>.png', 'retour de focus');
  await o.key('Tab');
  await o.key('Tab', { shiftKey: true });
  same(o.text('#imageTitle'), 'a <b>.png');
});

check('signalement : serveur muet', async o => {
  // Attente accélérée mille fois ; `fetch` ne répond jamais mais suit le signal.
  const { setTimeout: later } = o.w;
  const waits = [];
  o.w.setTimeout = (fn, ms, ...rest) => {
    if (ms >= 60000) { waits.push(ms); ms /= 1000; }
    return later.call(o.w, fn, ms, ...rest);
  };
  const silent = signal => new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Error('abandon'))));
  o.w.fetch = (url, { signal }) => silent(signal);
  const send = async size => {
    const form = new o.w.FormData();
    if (size) form.append('attachments[]', new o.w.Blob([new Uint8Array(size)]), 'a.txt');
    return Promise.race([o.w.apiSendFeedback(form), sleep(400).then(() => 'toujours en attente')]);
  };
  same([await send(0), await send(2 * 1048576)], ['network', 'network']);
  same(waits, [60000, 80000]);
  // Réponse commencée, jamais terminée.
  o.w.fetch = async (url, { signal }) => ({ ok: true, json: () => silent(signal) });
  same(await send(0), 'network');
  o.w.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  same(await send(0), null, 'envoi réussi');
});

check('PDF : sélection, projection, page suivante', async o => {
  o.handlers.list_content = ({ kind }) => (kind === 'pdf' ? [{ filename: 'a.pdf' }, { filename: 'b.pdf' }] : []);
  o.handlers.media_path = () => new URL('media/trois-pages.pdf', location.href).href;
  await o.tab('pdf');
  await o.click('#pdfList .content-item', 600);
  same([o.text('#pdfTitle'), o.$$('#pdfPageList .pdf-page-item').length, o.live('#pdfPageList')], ['a.pdf', 3, []]);
  await o.key('Enter');
  same([o.projected(), o.live('#pdfPageList')], [{ type: 'pdf', filename: 'a.pdf', page: 1, rev: o.get('state.pdf.rev') }, [1]]);
  await o.click('#btnNext');
  await o.click('#btnNext');
  same([o.projected().page, o.$('#btnNext').disabled], [3, true]);
  await o.click('#pdfList .content-item:nth-child(2)', 600);
  same([o.text('#pdfTitle'), o.live('#pdfPageList'), o.projected().filename], ['b.pdf', [], 'a.pdf'], 'sélectionné, pas projeté');
});

// ─── LANGUE, SYNCHRONISATION, RELECTURES ─────────────────────────────────────

check('langue : contenu projeté et masqué retraduit', async o => {
  await o.openSong(1);
  await o.click('#verseList [data-verse="1"]');
  await openBible(o, 'jean 3');
  o.get("setLang('en', _retranslateDynamic)");
  await o.settle();
  same([o.projected().verseLabels, o.projected().verse], [['V1', 'C'], 1]);
  same([o.text('#bibleSubtitle'), o.live('#verseList')], ['Translation: Darby', [1]]);
  await o.click('#btnHideProjection');
  o.get("setLang('fr', _retranslateDynamic)");
  await o.settle();
  same([o.projected().type, o.projected().previous.verseLabels], ['blank', ['S1', 'R']]);
});

check('synchro : récupération, échec et publication', async o => {
  o.get('_syncEnabled = true');
  await o.openSong(1);
  o.handlers.sync_pull = () => { o.w.__fixtureRenameCode('songbooks', 'HEC', 'Hymnes corrigés', 'HEC'); return { changed: true }; };
  await o.get('_runSyncPullOnLaunch()');
  await o.settle();
  same([o.get('state.songId'), o.text('#songList .content-item .item-title'), o.text('#syncStatus')], [1001, 'Hymnes corrigés', o.get("t('sync.ok')")]);
  o.fail.sync_pull = 'réseau';
  await o.get('_runSyncPullOnLaunch()');
  same([o.text('#syncStatus'), o.visible('#syncStatus')], [o.get("t('sync.error')"), true]);
  o.handlers.sync_push = () => ({ changed: true });
  for (const text of ['Un', 'Deux']) { await edit(o, text); await o.click('#btnSaveSong'); }
  same(o.calls('sync_push').length, 0);
  await o.sleep(3100);
  same([o.calls('sync_push').length, o.text('#syncStatus')], [1, o.get("t('sync.ok')")], 'publications regroupées');
});

check('chants : relectures croisées, la plus récente gagne', async o => {
  let n = 0;
  o.delay.list_songs = () => (n++ ? 5 : 60);
  const list = o.handlers.list_songs;
  o.handlers.list_songs = () => list().filter(s => s.id !== 0 || n > 1);
  o.get("applyContentChange('songbooks')");
  o.get("applyContentChange('songbooks')");
  o.data.songs.find(s => s.id === 1).title = 'Titre récent';
  await o.settle(20);
  o.data.songs.find(s => s.id === 1).title = 'Titre ancien';
  await o.settle(80);
  same(o.get('songCache.find(s => s.id === 1).title'), 'Titre récent');
});

check('chants : chant sans strophe', async o => {
  await o.addSongs({ title: 'Vide', verses: [], source_number: null });
  await o.openSong(500);
  same([o.text('#songTitle'), o.$('#btnNext').disabled], ['Vide', true]);
  o.get('document.activeElement.blur()');
  await o.key('ArrowDown');
  await o.key('Enter');
  same(o.calls('set_projection_state').length, 0);
  await edit(o, 'Première');
  await o.click('#btnSaveSong');
  same(o.texts('#verseList .strophe-number'), ['S1']);
});

check('clavier : Cmd W sous une modale, touches dans une liste', async o => {
  await o.openSong(1);
  o.get('openSettings()');
  await o.settle();
  o.get('document.activeElement.blur()');
  await o.key('ArrowDown');
  await o.key('Enter');
  same(o.calls('set_projection_state').length, 0, 'flèches sous une modale');
  same([await o.key('w', { metaKey: true }), o.get('modalOpen()')], [true, false]);
  same(await o.key('w', { metaKey: true }), false, 'Cmd W sans modale');
  same(await o.key('p', { ctrlKey: true, altKey: true }), false, 'Ctrl Alt P');
  o.get('document.activeElement.blur()');
  await o.key('ArrowUp');
  same(o.calls('set_projection_state').length, 0, 'rien avant la première strophe');
  await o.key('ArrowDown');
  same(o.projected().verse, 0);
});

// ─── AFFICHAGE ───────────────────────────────────────────────────────────────

// Contraste WCAG entre la couleur d'un texte et le premier fond opaque derrière lui.
function contrast(o, el) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgba = color => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); return canvas.getImageData(0, 0, 1, 1).data; };
  const luminance = c => [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
    const v = c[i] / 255;
    return sum + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
  let back = el;
  while (back.parentElement && rgba(o.w.getComputedStyle(back).backgroundColor)[3] < 255) back = back.parentElement;
  const [a, b] = [rgba(o.w.getComputedStyle(el).color), rgba(o.w.getComputedStyle(back).backgroundColor)].map(luminance);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

for (const theme of ['light', 'dark']) {
  check(`affichage : thème ${theme}, textes lisibles`, async o => {
    o.get(`setTheme('operator_theme', '${theme}')`);
    await o.openSong(1);
    await o.click('#verseList [data-verse="0"]');
    await o.type('#songSearchInput', 'chant');
    await o.sleep(250);
    const test = selectors => {
      for (const selector of selectors) {
        const ratio = contrast(o, o.$(selector));
        ok(ratio >= 4.5, `${selector} : contraste ${ratio.toFixed(2)}`);
      }
    };
    test(['#songTitle', '#songSubtitle', '#songList .item-title', '#songList .item-source', '#songSearchInput',
      '#verseList .active .strophe-text', '#verseList [data-verse="1"] .strophe-text', '#btnProject']);
    await edit(o);
    test([EDITOR, '#btnSaveSong', '#btnCancelSong']);
  });
}

const shownText = verseText => ({ type: 'song', songId: 1, songTitle: 'Chant personnel', verse: 0, verseText });
check('lancement : ancien état reçu après une nouvelle projection', { projection: shownText('Ancienne'), slowState: 600 }, async o => {
  same(o.get('state.projection'), null, 'état déjà reçu');
  o.get(`project(${JSON.stringify(shownText('Nouvelle'))})`);
  await sleep(700);
  same(o.get('state.projection.verseText'), 'Nouvelle');
});

// ─── TAILLES ───────────────────────────────────────────────────────────────

const LONG = 'Anticonstitutionnellement'.repeat(12);
for (const lang of ['fr', 'en']) for (const size of [[1280, 820], [901, 700], [899, 700], [500, 600]]) {
  check(`affichage : ${lang}, ${size.join(' × ')}`, { lang, size }, async o => {
    await o.addSongs({ title: LONG, verses: [{ type: 'prechorus', text: `${LONG}\n${'mot '.repeat(200)}` }, { type: 'middle', text: 'x' }] });
    const fits = what => {
      const root = o.w.document.documentElement;
      ok(root.scrollWidth <= size[0], `${what} : page large de ${root.scrollWidth} px`);
      const wide = o.$$('.app *').filter(el => {
        if (!el.getClientRects().length || el.closest('.preview-stage')) return false;
        const r = el.getBoundingClientRect();
        return r.right > size[0] + 1 || r.left < -1;
      });
      ok(!wide.length, `${what} : hors écran ${wide.slice(0, 3).map(el => el.id || el.className).join(', ')}`);
      const spill = o.$$('.strophe-text, .bible-verse-text, .content-title, .content-kicker, .item-title')
        .filter(el => el.scrollWidth > el.clientWidth + 1 && o.w.getComputedStyle(el).overflowX === 'visible' && o.w.getComputedStyle(el).display !== 'inline');
      ok(!spill.length, `${what} : texte débordant ${spill.map(el => el.id || el.className).join(', ')}`);
      const cut = o.$$('.hdr-btn, .filter-btn, .tab').filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1);
      ok(!cut.length, `${what} : libellé coupé ${cut.map(el => el.id || el.textContent.trim()).join(', ')}`);
    };
    fits('recueils');
    await o.type('#songSearchInput', 'anticonst');
    fits('résultats');
    await o.openSong(500);
    fits('chant');
    await o.click('#btnEditSong');
    fits('éditeur');
    ok(o.$(EDITOR).getBoundingClientRect().height > 100, 'éditeur trop bas');
    await o.click('#btnCancelSong');
    await o.click('#verseList .strophe-item');
    await openBible(o, 'cantique 2');
    fits('Bible');
    await o.type('#bibleSearchInput', '');
    await o.click('#bibleList [data-arg="Genèse"]');
    fits('chapitres');
    await o.tab('images');
    fits('images');
    const untranslated = o.$$('.app [data-i18n]').filter(el => /^[a-z]+\.[a-zA-Z.]+$/.test(el.textContent.trim()));
    ok(!untranslated.length, 'clé non traduite');
  });
}

// projection-checks.html reprend les outils de ce fichier, avec ses propres cas.
if (!window.__checksOnly) runChecks();
