// API Tauri simulée pour operator-song.html, operator-browse.html (qui pose
// window.__fixtureBrowse), operator-settings.html (complétée par
// settings-stub.js) et utility.html : données déterministes, aucun accès fichier.
// Appels notés dans window.__fixtureCalls. `?update=1.2.3` simule une mise à jour
// disponible, `?update=fail` une vérification impossible.
//
// Les réponses suivent celles de src-tauri/src/lib.rs, erreurs comprises. Réglables
// depuis la page : window.__fixtureDelay (commande → attente en ms, ou fonction
// des arguments), window.__fixtureThrow (commande → message d'échec) et
// window.__fixtureData (chants, recueils, Bibles). Les erreurs JavaScript de la page
// sont notées dans window.__fixtureErrors.
(() => {
  const lang = new URLSearchParams(location.search).get('lang');
  if (lang) try { localStorage.setItem('verso.lang', lang); } catch (_) {}

  const errors = window.__fixtureErrors = [];
  window.addEventListener('error', e => errors.push(e.message));
  window.addEventListener('unhandledrejection', e => errors.push(`Promesse rejetée : ${e.reason}`));

  const verses = [
    { type: 'verse', number: 1, text: 'Première ligne de la strophe\nDeuxième ligne' },
    { type: 'chorus', text: 'Première ligne du refrain\nDeuxième ligne' },
  ];
  const songs = [
    { id: 0, title: 'Chant officiel', songbook_code: 'HEC', source_number: 1, file: 'songbook-hec.json', read_only: true, verses },
    { id: 1, title: 'Chant personnel', songbook_code: 'MR', source_number: 1, file: 'songbook-mr.json', read_only: false, verses },
  ];
  const songbooks = [
    { code: 'HEC', name: 'Hymnes et Cantiques (révisés)' },
    { code: 'MR', name: 'Mon recueil' },
  ];
  const bibles = [
    { file: 'bible-drb.json', code: 'DRB', name: 'Darby' },
    { file: 'bible-lsg.json', code: 'LSG', name: 'Louis Segond 1910' },
  ];
  // operator-browse.html : recueil et livres assez longs pour défiler, avec un
  // livre à un chapitre, un nom à plusieurs mots et un nom propre à chaque Bible.
  const browse = window.__fixtureBrowse;
  if (browse) for (let n = 60; n >= 2; n--) {
    songs.push({ id: n, title: `Chant officiel ${n}`, songbook_code: 'HEC', source_number: n, file: 'songbook-hec.json', read_only: true, verses });
  }
  window.__fixtureData = { songs, songbooks, bibles };
  const byName = (a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
  const findSong = id => {
    const song = songs.find(s => s.id === id);
    if (!song) throw 'Chant introuvable';
    return song;
  };
  // Dernier état projeté, relu au lancement. serde_json trie les clés des objets :
  // l'état émis n'a pas l'ordre de celui qui a été envoyé.
  // `?projection=<JSON>` : état laissé par la session précédente.
  let projection = JSON.parse(new URLSearchParams(location.search).get('projection'));
  const sortKeys = v => Array.isArray(v) ? v.map(sortKeys)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])]))
    : v;
  const settings = {};
  const books = code => !browse ? { Genèse: 1 } : {
    Genèse: 50, Exode: 40, Ruth: 4, [code === 'DRB' ? 'Psaume' : 'Psaumes']: 150,
    'Cantique des Cantiques': 8, Abdias: 1, Jean: 21, '1 Jean': 5, Jude: 1, Apocalypse: 22,
  };
  let projectionOpen = false;
  const setProjection = open => { projectionOpen = open; return emit('projection-window', open); };
  const hidden = new Set();
  const listeners = {};
  const emit = async (name, payload) => (listeners[name] || []).forEach(fn => fn({ payload }));
  const calls = [];
  window.__fixtureCalls = calls;
  window.__fixtureHide = (file, visible) => {
    if (visible) hidden.delete(file); else hidden.add(file);
    applyContentChange(file.startsWith('bible-') ? 'bibles' : 'songbooks');
  };
  // Simule « Modifier » des Réglages (sans prévenir la page : __fixtureRenameCode). Les identifiants de session des chants
  // changent aussi, comme après une relecture des recueils.
  window.__fixtureRenameCode = (kind, from, name, to) => {
    const item = (kind === 'bibles' ? bibles : songbooks).find(c => c.code === from);
    if (item) Object.assign(item, { code: to, name });
    if (kind === 'songbooks') {
      for (const s of songs) { s.id += 1000; if (s.songbook_code === from) s.songbook_code = to; }
    }
  };
  window.__fixtureRename = (kind, from, name, to) => {
    window.__fixtureRenameCode(kind, from, name, to);
    applyContentChange(kind, { from, to });
  };
  // Fichiers glissés sur la fenêtre : __fixtureDrag('enter' | 'leave' | 'drop', chemins).
  const dragListeners = [];
  window.__fixtureDrag = (type, paths = []) => dragListeners.forEach(fn => fn({ payload: { type, paths } }));

  const handlers = {
    list_songs: () => songs.filter(s => !hidden.has(s.file)).map(s => ({
      id: s.id, title: s.title, songbook_code: s.songbook_code, source_number: s.source_number,
      incipits: s.verses.map(v => v.text.split('\n')[0]),
    })),
    get_song({ id }) {
      const { id: _, file, ...song } = findSong(id);
      return song;
    },
    update_song({ id, verses: v }) {
      if (!v.length) throw 'Le chant doit avoir au moins une strophe.';
      const song = findSong(id);
      if (song.read_only) throw 'Ce recueil est fourni avec Verso : il ne peut pas être modifié.';
      song.verses = v.map(({ type, number, text }) => ({ type, ...(number != null && { number }), text }));
      return null;
    },
    // Un recueil masqué garde son nom ; une Bible masquée n'est plus proposée.
    list_songbooks: () => [...songbooks].sort(byName),
    list_bibles: () => bibles.filter(b => !hidden.has(b.file)).map(({ code, name }) => ({ code, name })).sort(byName),
    bible_books: ({ bibleCode }) => ({
      bible_code: bibleCode, books: Object.keys(books(bibleCode)), chapter_counts: Object.values(books(bibleCode)),
    }),
    bible_chapter({ bibleCode, book, chapter }) {
      if (!(chapter >= 1 && chapter <= books(bibleCode)[book])) throw 'Référence introuvable';
      return {
        verses: [1, 2].map(verse => `Verset ${verse} (${bibleCode})`),
        copyright: bibleCode === 'FAC' ? 'Texte factice - © Éditeur fictif, utilisé avec autorisation' : null,
      };
    },
    list_content: () => [],
    list_monitors: () => [{ name: 'Écran', x: 0, y: 0, width: 1920, height: 1080, is_primary: true }],
    // `?slowState=300` : l'état lu au lancement n'arrive qu'après ce délai.
    async get_projection_state() {
      const read = structuredClone(projection);
      const wait = Number(new URLSearchParams(location.search).get('slowState'));
      if (wait) await new Promise(done => setTimeout(done, wait));
      return read;
    },
    // Émis vers toutes les fenêtres, y compris celle qui l'a envoyé.
    set_projection_state({ payload }) {
      const sent = projection = sortKeys(payload);
      setTimeout(() => emit('projection-update', structuredClone(sent)));
      return null;
    },
    get_settings: () => settings,
    save_settings: ({ changes }) => { Object.assign(settings, changes); return null; },
    open_projection: () => setProjection(true),
    close_projection: () => setProjection(false),
    is_projection_open: () => projectionOpen,
    sync_status: () => false,
    update_library: () => [],
    app_version: () => '0.7.0',
    // Une image d'un pixel, ou un texte.
    async read_dropped_file({ path }) {
      if (path.includes('lourd')) throw 'too_large';
      if (!/\.(png|jpe?g|webp)$/i.test(path)) return new TextEncoder().encode('texte').buffer;
      const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
      return (await new Promise(resolve => canvas.toBlob(resolve))).arrayBuffer();
    },
  };
  window.__fixtureHandlers = handlers;
  window.__fixtureDelay = {};
  window.__fixtureThrow = {};
  window.__fixtureUpdate = new URLSearchParams(location.search).get('update');

  window.__TAURI__ = {
    core: {
      async invoke(cmd, args) {
        // Arguments et réponses traversent l'IPC : la page n'en partage aucun objet.
        const sent = JSON.parse(JSON.stringify(args ?? {}));
        calls.push({ cmd, args: sent });
        const wait = window.__fixtureDelay[cmd];
        if (wait) await new Promise(done => setTimeout(done, typeof wait === 'function' ? wait(sent) : wait));
        if (window.__fixtureThrow[cmd]) throw window.__fixtureThrow[cmd];
        return handlers[cmd] ? structuredClone(await handlers[cmd](sent)) : null;
      },
      convertFileSrc: p => p,
    },
    event: {
      listen: async (name, fn) => { (listeners[name] ||= []).push(fn); return () => {}; },
      emit,
    },
    dialog: { open: async () => null },
    window: { getCurrentWindow: () => ({ close: async () => { calls.push({ cmd: 'close_window' }); }, isVisible: async () => true, onDragDropEvent: async () => () => {} }) },
    webview: { getCurrentWebview: () => ({ onDragDropEvent: async fn => { dragListeners.push(fn); return () => {}; } }) },
    updater: {
      async check() {
        const version = window.__fixtureUpdate;
        if (version === 'fail') throw 'Hors ligne';
        return version ? { available: true, version, downloadAndInstall: async () => { throw 'Simulée'; } } : null;
      },
    },
    process: { relaunch: async () => {} },
  };
})();
