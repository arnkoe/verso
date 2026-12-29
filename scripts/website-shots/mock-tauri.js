/*
 * Stand-in for window.__TAURI__ used only to take the website screenshots.
 * It answers the operator and projection pages with the real bundled
 * songbooks and Bibles (served over HTTP from the repository root), read-only
 * as in the app, plus one songbook of the user's own, so the captures show the
 * real interface with real content. Injected by shoot.mjs
 * before any page script runs; window.__SHOT__ carries per-shot settings.
 */
(() => {
  const RES = '/src-tauri/resources/';
  const SONGBOOKS = ['songbook-hec.json', 'songbook-ref.json'];
  const BIBLES = ['bible-drb.json', 'bible-drr.json', 'bible-lsg.json'];
  const cfg = window.__SHOT__ || {};
  // When the content included with Verso was last updated on this computer
  // (local time, so that the captures do not depend on the time zone).
  const INSTALLED_AT = {
    HEC: '2026-12-14T09:12:00', REF: '2026-11-22T10:05:00',
    DRB: '2026-11-08T14:10:00', DRR: '2026-11-08T14:10:00', LSG: '2026-11-08T14:10:00',
  };
  let lang = 'fr';
  try { lang = localStorage.getItem('verso.lang') || lang; } catch (_) {}

  // The user's own songbook: the only kind that can be edited, exported or
  // deleted. The songs are in the public domain.
  const OWN_BOOKS = {
    fr: {
      songbook_code: 'EDD', songbook_name: 'Chants pour l’école du dimanche', songbook_added_at: '2026-11-08T14:30:00',
      songs: [{
        title: 'Quel ami fidèle et tendre', source_number: 12,
        author: 'Paroles : Joseph Scriven ; adapt. fr. Émile Bonnard / Musique : Charles C. Converse',
        verses: [
          { type: 'verse', number: 1, text: 'Quel ami fidèle et tendre\nNous avons en Jésus-Christ !\nToujours prêt à nous entendre,\nÀ répondre à notre cri !\nIl connaît nos défaillances,\nNos chutes de chaque jour,\nSévère en ses exigences,\nIl est riche en son amour.' },
          { type: 'verse', number: 2, text: 'Quel ami fidèle et tendre\nNous avons en Jésus-Christ !\nToujours prêt à nous comprendre\nQuand nous sommes en souci !\nDisons-lui toutes nos craintes,\nOuvrons-lui tout notre cœur.\nBientôt ses paroles saintes\nNous rendront le vrai bonheur.' },
          { type: 'verse', number: 3, text: 'Quel ami fidèle et tendre\nNous avons en Jésus-Christ !\nToujours prêt à nous défendre\nQuand nous presse l’ennemi !\nIl nous suit dans la mêlée,\nNous entoure de ses bras,\nEt c’est lui qui tient l’épée,\nQui décide des combats.' },
          { type: 'verse', number: 4, text: 'Quel ami fidèle et tendre\nNous avons en Jésus-Christ !\nToujours prêt à nous apprendre\nÀ vaincre en comptant sur lui !\nS’il nous voit vrais et sincères\nÀ chercher la sainteté,\nIl écoute nos prières\nEt nous met en liberté.' },
          { type: 'verse', number: 5, text: 'Quel ami fidèle et tendre\nNous avons en Jésus-Christ !\nBientôt il viendra nous prendre\nPour être au ciel avec lui.\nSuivons donc l’étroite voie,\nEn comptant sur son secours.\nBientôt nous aurons la joie\nDe vivre avec lui toujours.' },
        ],
      }],
    },
    en: {
      songbook_code: 'SSS', songbook_name: 'Sunday school songs', songbook_added_at: '2026-11-08T14:30:00',
      songs: [{
        title: 'Jesus Loves Me', author: 'Anna B. Warner / William B. Bradbury', source_number: 12,
        verses: [
          { type: 'verse', number: 1, text: 'Jesus loves me, this I know,\nFor the Bible tells me so;\nLittle ones to Him belong,\nThey are weak, but He is strong.' },
          { type: 'chorus', text: 'Yes, Jesus loves me,\nYes, Jesus loves me,\nYes, Jesus loves me,\nThe Bible tells me so!' },
          { type: 'verse', number: 2, text: 'Jesus loves me, He who died\nHeaven’s gate to open wide;\nHe will wash away my sin,\nLet His little child come in.' },
        ],
      }],
    },
  };
  const ownBook = OWN_BOOKS[lang] || OWN_BOOKS.fr;

  const getJson = url => fetch(url).then(r => {
    if (!r.ok) throw new Error(url + ': ' + r.status);
    return r.json();
  });

  let songsPromise = null;
  function songs() {
    if (!songsPromise) {
      songsPromise = Promise.all(SONGBOOKS.map(f => getJson(RES + 'songbooks/' + f))).then(books => {
        const list = [];
        const names = [];
        let id = 1;
        for (const b of [...books, ownBook]) {
          const official = b !== ownBook;
          names.push({ code: b.songbook_code, name: b.songbook_name || b.songbook_code, official, added_at: b.songbook_added_at });
          for (const s of b.songs) list.push({ ...s, id: id++, songbook_code: b.songbook_code, read_only: official });
        }
        names.sort((a, b) => a.name.localeCompare(b.name));
        return { list, names };
      });
    }
    return songsPromise;
  }

  let biblesPromise = null;
  function bibles() {
    if (!biblesPromise) {
      biblesPromise = Promise.all(BIBLES.map(f => getJson(RES + 'bibles/' + f))).then(all => {
        const byCode = {};
        for (const b of all) byCode[b.bible_code] = b;
        return byCode;
      });
    }
    return biblesPromise;
  }

  let projection = cfg.projection || { type: 'blank' };
  const listeners = {};
  function emit(name, payload) {
    (listeners[name] || []).forEach(fn => fn({ event: name, payload }));
  }

  const commands = {
    async list_songs() {
      const { list } = await songs();
      return list.map(s => ({
        id: s.id,
        title: s.title,
        author: s.author || null,
        songbook_code: s.songbook_code,
        source_number: s.source_number ?? null,
        verse_count: s.verses.length,
        incipits: s.verses.map(v => (v.text.split('\n')[0] || '').trim()).filter(Boolean),
      }));
    },
    async get_song({ id }) {
      const { list } = await songs();
      const s = list.find(x => x.id === id);
      if (!s) throw 'Cantique introuvable';
      const { id: _omit, ...rest } = s;
      return rest;
    },
    async list_songbooks() { return (await songs()).names; },
    async list_bibles() {
      const all = await bibles();
      return Object.values(all)
        .map(b => ({ code: b.bible_code, name: b.bible_name || b.bible_code }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async bible_books({ bibleCode }) {
      const b = (await bibles())[bibleCode];
      return {
        bible_code: bibleCode,
        books: b.books.map(x => x.name),
        chapter_counts: b.books.map(x => x.chapters.length),
      };
    },
    // The operator resolves references itself and asks for "<Book> <chapter>".
    async bible_search({ q, bibleCode }) {
      const b = (await bibles())[bibleCode];
      const m = /^(.*\S)\s+(\d+)$/.exec(q.trim());
      const book = m && b.books.find(x => x.name === m[1]);
      const chapter = book && book.chapters[Number(m[2]) - 1];
      if (!chapter) return { books: [], bible_code: bibleCode };
      return {
        verses: chapter.map((text, i) => ({ book: book.name, chapter: Number(m[2]), verse: i + 1, text })),
        bible_code: bibleCode,
        bible_copyright: b.bible_copyright || undefined,
      };
    },
    async list_pdfs() { return (cfg.pdfs || []).map(p => ({ filename: p.filename })); },
    async list_images() { return []; },
    // Settings: the songbooks and Bibles included with Verso and the user's songbook, as the manager lists them.
    async list_content({ kind }) {
      const byLabel = (a, b) => a.label.localeCompare(b.label);
      if (kind === 'songbooks') {
        const { names } = await songs();
        return names.map(n => ({
          filename: `songbook-${n.code.toLowerCase()}.json`, label: n.name, code: n.code,
          added_at: n.added_at, official: n.official, visible: true,
          installed_at: n.official ? INSTALLED_AT[n.code] : undefined,
        })).sort(byLabel);
      }
      if (kind === 'bibles') {
        return Object.values(await bibles())
          .map(b => ({ filename: `bible-${b.bible_code.toLowerCase()}.json`, label: b.bible_name || b.bible_code, official: true, visible: true, installed_at: INSTALLED_AT[b.bible_code] }))
          .sort(byLabel);
      }
      return [];
    },
    async media_path({ kind, filename }) {
      const pdf = (cfg.pdfs || []).find(p => p.filename === filename);
      return pdf ? pdf.url : RES + kind + '/' + filename;
    },
    async get_projection_state() { return projection; },
    async set_projection_state({ payload }) {
      projection = payload;
      emit('projection-update', payload);
    },
    async list_monitors() { return []; },
    async app_version() { return cfg.version || '0.0.0'; },
    async simulated_update_version() { return null; },
    async sync_status() { return false; },
    async update_library() { return []; },
  };

  async function invoke(cmd, args) {
    const fn = commands[cmd];
    return fn ? fn(args || {}) : null;
  }

  const win = {
    close() {}, hide: async () => {}, show: async () => {}, setFocus: async () => {},
    isVisible: async () => true, onCloseRequested: async () => () => {},
  };

  window.__TAURI__ = {
    core: { invoke, convertFileSrc: path => path },
    event: {
      listen: async (name, fn) => {
        (listeners[name] = listeners[name] || []).push(fn);
        return () => { listeners[name] = listeners[name].filter(f => f !== fn); };
      },
      emit: async (name, payload) => emit(name, payload),
    },
    updater: { check: async () => null },
    process: { relaunch: async () => {} },
    window: { getCurrentWindow: () => win },
    webviewWindow: { getCurrentWebviewWindow: () => win },
    dialog: { open: async () => null },
  };
})();
