// API Tauri simulée pour la fixture operator-song.html : données déterministes,
// aucun accès fichier. Appels notés dans window.__fixtureCalls.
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
  const hidden = new Set();
  const listeners = {};
  const emit = async (name, payload) => (listeners[name] || []).forEach(fn => fn({ payload }));
  const calls = [];
  window.__fixtureCalls = calls;
  window.__fixtureHide = (file, visible) => {
    if (visible) hidden.delete(file); else hidden.add(file);
    return emit('content-changed', { kind: file.startsWith('bible-') ? 'bibles' : 'songbooks', renamed: null });
  };
  // Simule « Modifier » des Réglages. Les identifiants de session des chants
  // changent aussi, comme après une relecture des recueils.
  window.__fixtureRename = (kind, from, name, to) => {
    Object.assign((kind === 'bibles' ? bibles : songbooks).find(c => c.code === from), { code: to, name });
    if (kind === 'songbooks') {
      for (const s of songs) { s.id += 1000; if (s.songbook_code === from) s.songbook_code = to; }
    }
    return emit('content-changed', { kind, renamed: { from, to } });
  };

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
    bible_books: ({ bibleCode }) => ({ bible_code: bibleCode, books: ['Genèse'] }),
    bible_search: ({ bibleCode }) => ({
      bible_code: bibleCode,
      verses: [1, 2].map(verse => ({ book: 'Genèse', chapter: 1, verse, text: `Verset ${verse} (${bibleCode})` })),
    }),
    list_pdfs: () => [],
    list_images: () => [],
    list_monitors: () => [],
    sync_status: () => false,
    update_library: () => [],
  };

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
    webview: { getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) },
    updater: { check: async () => null },
    process: { relaunch: async () => {} },
  };
})();
