// API Tauri simulée pour operator-song.html, operator-browse.html (qui pose
// window.__fixtureBrowse), operator-settings.html (complétée par
// settings-stub.js) et utility.html : données déterministes, aucun accès fichier.
// Appels notés dans window.__fixtureCalls. `?update=1.2.3` simule une mise à jour
// disponible, `?update=fail` une vérification impossible.
(() => {
  const lang = new URLSearchParams(location.search).get('lang');
  if (lang) try { localStorage.setItem('verso.lang', lang); } catch (_) {}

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
      verse_count: s.verses.length, incipits: s.verses.map(v => v.text.split('\n')[0]),
    })),
    get_song({ id }) {
      const { id: _, file, ...song } = songs.find(s => s.id === id);
      return structuredClone(song);
    },
    update_song: ({ id, verses: v }) => { songs.find(s => s.id === id).verses = v; return null; },
    list_songbooks: () => structuredClone(songbooks),
    list_bibles: () => bibles.filter(b => !hidden.has(b.file)).map(({ code, name }) => ({ code, name })),
    bible_books: ({ bibleCode }) => ({
      bible_code: bibleCode, books: Object.keys(books(bibleCode)), chapter_counts: Object.values(books(bibleCode)),
    }),
    // Comme search() côté Rust, réduit à « nom chapitre » : nom exact, sinon début.
    bible_search({ q, bibleCode }) {
      const [, name, chapter] = q.match(/^(.+) (\d+)$/);
      const names = Object.keys(books(bibleCode));
      const book = names.find(b => b === name) || names.find(b => b.startsWith(name) || name.startsWith(b));
      if (!book) throw 'Référence introuvable';
      return {
        bible_code: bibleCode,
        ...(bibleCode === 'FAC' && { bible_copyright: 'Texte factice - © Éditeur fictif, utilisé avec autorisation' }),
        verses: [1, 2].map(verse => ({ book, chapter: +chapter, verse, text: `Verset ${verse} (${bibleCode})` })),
      };
    },
    list_pdfs: () => [],
    list_images: () => [],
    list_monitors: () => [{ name: 'Écran', x: 0, y: 0, width: 1920, height: 1080, is_primary: true }],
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
  window.__fixtureUpdate = new URLSearchParams(location.search).get('update');

  window.__TAURI__ = {
    core: {
      async invoke(cmd, args) {
        calls.push({ cmd, args });
        return handlers[cmd] ? handlers[cmd](args || {}) : null;
      },
      convertFileSrc: p => p,
    },
    event: {
      listen: async (name, fn) => { (listeners[name] ||= []).push(fn); return () => {}; },
      emit,
    },
    dialog: { open: async () => null },
    window: { getCurrentWindow: () => ({ isVisible: async () => true, onDragDropEvent: async () => () => {} }) },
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
