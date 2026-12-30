// Complète operator-song-stub.js pour la fixture operator-settings.html : contenus
// des Réglages, boîtes de fichiers et second écran. Données déterministes, aucun
// accès fichier.
(() => {
  const books = [
    { filename: 'songbook-hec.json', label: 'Hymnes et Cantiques (révisés)', code: 'HEC', official: true, visible: true, installed_at: '2026-12-14T08:12:00Z' },
    { filename: 'songbook-ref.json', label: 'Reflets 4', code: 'REF', official: true, visible: false, installed_at: '2026-07-02T18:31:00Z' },
    { filename: 'songbook-mr.json', label: 'Mon recueil', code: 'MR', added_at: '2026-03-03T17:47:00Z' },
  ];
  const bibles = [
    { filename: 'bible-lsg.json', label: 'Louis Segond 1910', code: 'LSG', official: true, visible: true, installed_at: '2026-12-14T08:12:00Z' },
    { filename: 'bible-fac.vblic', label: 'Bible factice', code: 'FAC', official: true, visible: true, installed_at: '2026-12-14T08:12:00Z' },
    { filename: 'bible-mar.json', label: 'Martin', code: 'MAR' },
  ];
  // PDF et images de l'utilisateur, assez nombreux pour défiler avec `?many`.
  const many = new URLSearchParams(location.search).has('many');
  const media = {
    pdf: many ? Array.from({ length: 30 }, (_, i) => `Annonces ${i + 1}.pdf`) : ['Annonces.pdf'],
    images: [],
  };
  // `&empty` : poste sans recueil ni Bible ajoutés par l'utilisateur.
  if (new URLSearchParams(location.search).has('empty')) {
    for (const list of [books, bibles]) list.splice(0, list.length, ...list.filter(c => c.official));
  }
  // Fichiers Zefania simulés (un par Bible) : segond.xml reprend le code LSG,
  // martin.xml n'a pas d'<identifier> utilisable (code vide).
  const zefania = [
    { label: 'ostervald.xml', name: 'Ostervald 1996', code: 'OST' },
    { label: 'segond.xml', name: 'Louis Segond 1910', code: 'LSG' },
    { label: 'martin.xml', name: 'Martin 1744', code: '' },
  ];
  const calls = window.__fixtureCalls;
  window.__fixtureFail = { rename: false, import: false, export: false, zefania: false, visible: false };
  // Chemins rendus par la boîte de choix des recueils (null : archive OpenLyrics).
  window.__fixturePick = null;
  // Idem pour la boîte des Bibles (null : ostervald.xml, Zefania).
  window.__fixtureBiblePick = null;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  Object.assign(window.__fixtureHandlers, {
    list_content: ({ kind }) => structuredClone(kind === 'songbooks' ? books : kind === 'bibles' ? bibles
      : media[kind].map(filename => ({ filename, label: filename }))),
    async delete_content({ kind, filename }) {
      const list = kind === 'bibles' ? bibles : kind === 'songbooks' ? books : media[kind];
      list.splice(list.findIndex(c => (c.filename || c) === filename), 1);
      return null;
    },
    set_content_visible({ filename, visible }) {
      if (window.__fixtureFail.visible) throw 'Écriture : permission refusée';
      [...books, ...bibles].find(c => c.filename === filename).visible = visible;
      return null;
    },
    list_bibles: () => bibles.filter(b => b.visible !== false).map(b => ({ code: b.code, name: b.label })),
    async zefania_candidate({ source }) {
      await wait(200);
      if (window.__fixtureFail.zefania) throw "Ce fichier n'est pas une Bible au format Zefania XML (élément racine <song>).";
      const base = source.split(/[\\/]/).pop();
      const c = zefania.find(z => z.label === base) || zefania[0];
      return { ...c };
    },
    async import_zefania({ name, code }) {
      await wait(300);
      if (window.__fixtureFail.import) throw 'Écriture : permission refusée';
      bibles.push({ filename: `bible-${code.toLowerCase()}.json`, label: name, code });
      return null;
    },
    // Le code simulé est le nom du fichier : mr.vsongs et mar.vbible existent déjà.
    async import_content({ kind, source, replace }) {
      await wait(200);
      // Une chaîne ne refuse que les chemins qui la contiennent.
      const fail = window.__fixtureFail.import;
      if (typeof fail === 'string' ? source.includes(fail) : fail) throw 'Écriture : permission refusée';
      if (media[kind]) { media[kind].push(source.split(/[\\/]/).pop()); return null; }
      const code = source.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').toUpperCase();
      const list = kind === 'bibles' ? bibles : books;
      const existing = list.find(c => c.code === code);
      if (existing?.official) throw 'Ce contenu est fourni avec Verso.';
      if (existing && !replace) return { code, name: existing.label };
      if (existing) list.splice(list.indexOf(existing), 1);
      if (kind === 'bibles') bibles.push({ filename: `bible-${code.toLowerCase()}.json`, label: code, code });
      if (kind === 'songbooks') books.push({ filename: `songbook-${code.toLowerCase()}.json`, label: code, code, added_at: '2026-11-29T10:00:00Z' });
      return null;
    },
    list_songbooks: () => books.map(b => ({ code: b.code, name: b.label })),
    async import_openlyrics({ name, code }) {
      await wait(300);
      if (window.__fixtureFail.import) throw 'Écriture : permission refusée';
      books.push({ filename: `songbook-${code.toLowerCase()}.json`, label: name, code, added_at: '2026-11-26T14:20:00Z' });
      return { imported: 128, ignored: 3 };
    },
    async rename_content({ kind, filename, name, code }) {
      await wait(200);
      if (window.__fixtureFail.rename) throw 'Écriture : permission refusée';
      const item = (kind === 'bibles' ? bibles : books).find(c => c.filename === filename);
      const type = kind === 'bibles' ? 'bible' : 'songbook';
      if (kind === 'songbooks') window.__fixtureRenameCode(kind, item.code, name, code);
      Object.assign(item, { label: name, code, filename: `${type}-${code.toLowerCase()}.json` });
      return item.filename;
    },
    async export_openlyrics() {
      await wait(300);
      if (window.__fixtureFail.export) throw 'Écriture : impossible d\'écrire dans ce dossier';
      return 412;
    },
    async export_content() {
      await wait(300);
      if (window.__fixtureFail.export) throw 'Écriture : impossible d\'écrire dans ce dossier';
      return null;
    },
    async export_zefania() {
      await wait(300);
      if (window.__fixtureFail.export) throw 'Écriture : impossible d\'écrire dans ce dossier';
      return null;
    },
    list_monitors: () => [
      { name: 'Écran', x: 0, y: 0, width: 1920, height: 1080, is_primary: true },
      { name: 'Projecteur', x: 1920, y: 0, width: 1280, height: 720 },
    ],
  });

  window.__TAURI__.dialog = {
    async open(opts) {
      calls.push({ cmd: 'dialog.open', args: opts });
      const zef = !!opts?.filters?.[0]?.extensions?.includes('vbible');
      if (zef) return window.__fixtureBiblePick || '/Users/demo/ostervald.xml';
      if (!zef && window.__fixturePick) return window.__fixturePick.slice();
      return [zef ? '/Users/demo/Bibles-FR.zip' : '/Users/demo/Cantiques-ALF.zip'];
    },
    async save(opts) { calls.push({ cmd: 'dialog.save', args: opts }); return '/Users/demo/export.zip'; },
  };

  // Signalement : jamais d'envoi réel. Les formulaires envoyés sont gardés dans
  // window.__fixtureFeedback ; `reply` (fonction) remplace la réponse « ok ».
  const realFetch = window.fetch.bind(window);
  window.__fixtureFeedback = { sent: [], reply: null };
  window.fetch = async (url, options) => {
    if (!String(url).includes('feedback.php')) return realFetch(url, options);
    window.__fixtureFeedback.sent.push(options.body);
    return window.__fixtureFeedback.reply?.() ?? new Response('{"ok":true}');
  };

  // Page de contrôles (settings-checks.html) : adapte l'API simulée avant le lancement.
  if (window.parent !== window) window.parent.__fixtureSetup?.(window);

  // Comme le menu « Réglages… », une fois la page prête.
  if (!new URLSearchParams(location.search).has('closed')) {
    window.addEventListener('load', () => window.__TAURI__.event.emit('open-settings'));
  }
})();
