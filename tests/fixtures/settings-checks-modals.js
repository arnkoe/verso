// Contrôles des modales, des menus déroulants, du signalement et des mises à jour.
// Chargé par settings-checks.html.

const openModals = p => [...p.d.querySelectorAll('.content-modal')].filter(m => !m.hidden).map(m => m.id);
const CLOSED = 'lang=fr&closed';

// ─── PILE DES MODALES ───────────────────────────────────────────────────────

// Chaque modale : comment l'ouvrir depuis les Réglages, ou depuis la fenêtre.
const MODALS = {
  settingsModal: async p => { await p.emit('open-settings'); },
  aboutModal: async p => { await p.emit('open-about'); },
  shortcutsModal: async p => { await p.emit('open-shortcuts'); },
  feedbackModal: async p => { await p.emit('open-feedback-bug'); },
  importModal: async p => { await p.emit('open-settings'); await openAdd(p, 'songbooks'); },
  editModal: async p => { await p.emit('open-settings'); await p.section('songbooks'); openEdit(p, 'Mon recueil'); },
  replaceModal: async p => {
    await MODALS.importModal(p);
    await p.pick('/a/mr.vsongs');
    p.click(p.$('importBtn'));
    await until(() => !p.$('replaceModal').hidden);
  },
};
for (const [id, show] of Object.entries(MODALS)) {
  check(`modale ${id} : focus piégé, aria-modal, Échap, focus rendu`, { query: CLOSED }, async p => {
    p.$('songSearchInput').focus();
    await show(p);
    equal(openModals(p).at(-1), id);
    equal(openModals(p).filter(m => p.$(m).getAttribute('aria-modal') === 'true'), [id]);
    ok(p.$(id).contains(p.d.activeElement), 'focus dans la modale');
    for (const shiftKey of [false, true]) {
      const seen = new Set();
      for (let i = 0; i < 40; i++) {
        const e = p.key('Tab', { shiftKey });
        ok(e.defaultPrevented && p.$(id).contains(p.d.activeElement), 'focus sorti : ' + p.focused());
        seen.add(p.d.activeElement);
      }
      const expected = [...p.$(id).querySelectorAll('button, input, select, textarea, a[href]')]
        .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
      equal(seen.size, expected.length, 'tous les éléments parcourus');
    }
    for (let depth = openModals(p).length; depth > 0; depth--) {
      p.key('Escape');
      equal(openModals(p).length, depth - 1, 'une modale par Échap');
    }
    equal(p.focused(), 'songSearchInput', 'focus rendu');
    equal(p.ev('modalOpen()'), false);
  });

  check(`modale ${id} : clic en dehors, glisser, Cmd+W`, { query: CLOSED }, async p => {
    await show(p);
    const n = openModals(p).length;
    const inside = p.$(id).querySelector('.content-modal-dialog');
    p.click(p.$(id), inside);
    equal(openModals(p).length, n, 'glisser commencé dans la boîte');
    p.click(inside);
    equal(openModals(p).length, n, 'clic dans la boîte');
    p.click(p.$(id));
    equal(openModals(p).length, n - 1, 'clic sur le voile');
    await sleep(10);
    while (openModals(p).length) {
      const before = openModals(p).length;
      ok(p.key('w', { metaKey: true }).defaultPrevented, 'Cmd+W retenu');
      equal(openModals(p).length, before - 1);
    }
  });

  check(`modale ${id} : raccourcis de l'opérateur inactifs`, { query: CLOSED }, async p => {
    await show(p);
    for (const key of ['p', 'm', 'f']) ok(p.key(key, { ctrlKey: true }).defaultPrevented, 'Ctrl+' + key);
    p.d.activeElement.blur();
    for (const key of ['ArrowDown', 'Enter', '/', 'ArrowUp']) p.key(key);
    equal([p.calls('open_projection').length, p.calls('set_projection_state').length], [0, 0]);
    equal(p.$('songSearchInput') === p.d.activeElement, false);
  });

  check(`modale ${id} : ouverture par les menus natifs`, { query: CLOSED }, async p => {
    for (const [event, target] of [['open-settings', 'settingsModal'], ['open-about', 'aboutModal'], ['open-shortcuts', 'shortcutsModal'], ['open-feedback-bug', 'feedbackModal'], ['open-feedback-idea', 'feedbackModal']]) {
      await show(p);
      const before = openModals(p);
      await p.emit(event);
      const after = openModals(p);
      if (before.length > 1) equal(after, before, event + ' refusé sur une boîte');
      else equal(after, [target], event);
      while (openModals(p).length) p.key('Escape');
    }
  });
}

check('modale : clic du bouton, focus rendu au bouton', { query: 'lang=fr&closed&update=1.2.3' }, async p => {
  await until(() => !p.$('emptyStateUpdate').hidden);
  p.click(p.$('emptyStateUpdate'));
  equal(openModals(p), ['settingsModal']);
  p.click(p.action('closeSettings'));
  equal(p.focused(), 'emptyStateUpdate');
});

// ─── MENUS DÉROULANTS ───────────────────────────────────────────────────────

check('menu : Échap, Tab, clic ailleurs, défilement, bascule', async p => {
  const select = p.$('langSelect');
  const isOpen = () => !!p.d.querySelector('.pop-menu');
  p.click(select);
  equal([isOpen(), select.getAttribute('aria-expanded')], [true, 'true']);
  p.key('Escape');
  equal([isOpen(), p.$('settingsModal').hidden, p.focused(), select.getAttribute('aria-expanded')], [false, false, 'langSelect', 'false']);
  p.click(select); p.key('Tab');
  equal([isOpen(), p.focused()], [false, 'langSelect']);
  p.click(select); p.click(select);
  equal(isOpen(), false, 'bascule');
  p.click(select); p.click(p.$('settingsModal'));
  equal([isOpen(), p.$('settingsModal').hidden], [false, false], 'le clic ferme le menu seul');
  p.click(p.$('settingsModal'));
  equal(p.$('settingsModal').hidden, true);
  await p.emit('open-settings');
  p.click(p.$('langSelect'));
  p.$('settingsBody').dispatchEvent(new p.w.Event('scroll'));
  equal(isOpen(), false, 'défilement');
  p.click(p.$('langSelect'));
  p.w.dispatchEvent(new p.w.Event('resize'));
  equal(isOpen(), false, 'redimensionnement');
});

check('menu : clavier', async p => {
  p.$('operatorThemeSelect').focus();
  for (const key of ['Enter', ' ', 'ArrowDown', 'ArrowUp', 'F4']) {
    ok(p.key(key).defaultPrevented, key);
    equal([...p.d.querySelectorAll('[aria-checked="true"]')].map(e => e.textContent.trim()), ['Clair']);
    p.key('Escape');
  }
  p.key('Enter');
  equal(p.d.activeElement.textContent.trim(), 'Clair');
  p.key('ArrowDown');
  equal(p.d.activeElement.textContent.trim(), 'Sombre');
  p.key('ArrowDown');
  equal(p.d.activeElement.textContent.trim(), 'Clair', 'boucle');
  p.key('ArrowUp');
  p.d.activeElement.click();
  equal([p.$('operatorThemeSelect').value, p.d.documentElement.dataset.theme, p.focused()], ['dark', 'dark', 'operatorThemeSelect']);
  p.click(p.$('operatorThemeSelect'));
  const calls = p.calls('save_settings').length;
  p.d.activeElement.click();
  await sleep(10);
  equal(p.calls('save_settings').length, calls, 'même valeur : rien à enregistrer');
});

check('menu : ouvert pendant une modale demandée par le menu natif', async p => {
  p.click(p.$('langSelect'));
  await p.emit('open-about');
  equal([!!p.d.querySelector('.pop-menu'), openModals(p)], [false, ['aboutModal']]);
  p.key('Escape');
  await p.emit('open-settings');
  await p.section('songbooks');
  p.click(exportBtn(p, 'Mon recueil'));
  p.key('w', { metaKey: true });
  equal([!!p.d.querySelector('.pop-menu'), openModals(p)], [false, []]);
});

for (const [width, height] of [[1280, 820], [500, 600]]) {
  check(`menu : dans la fenêtre à ${width} x ${height}`, { width, height }, async p => {
    for (const id of ['langSelect', 'operatorThemeSelect', 'projectionFontSelect', 'projectionValignSelect', 'screenSelect']) {
      await p.section(p.$('settingsGeneral').contains(p.$(id)) ? 'general' : 'projection');
      p.$(id).scrollIntoView();
      await sleep(30);
      p.click(p.$(id));
      const r = p.d.querySelector('.pop-menu').getBoundingClientRect();
      ok(r.left >= 0 && r.top >= 0 && r.right <= width && r.bottom <= height, `${id} : ${JSON.stringify(r)}`);
      p.key('Escape');
    }
  });
}

// ─── SIGNALEMENT ────────────────────────────────────────────────────────────

const MB = 1024 * 1024;
const report = { query: CLOSED };
const feedback = async (p, kind = 'bug') => { await p.emit('open-feedback-' + kind); };
const tiles = p => p.d.querySelectorAll('#fbTiles .fb-tile-remove').length;
const attach = async (p, ...files) => {
  p.w.__files = files;
  p.ev('_addFeedbackFiles(window.__files)');
  await until(() => p.ev('_feedback.pending') === 0);
};
const sent = p => p.w.__fixtureFeedback.sent;
// Image de bruit, qui se compresse mal.
async function picture(p, width, height, type = 'image/png', name = 'capture.png') {
  const canvas = Object.assign(p.d.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d');
  const data = ctx.createImageData(width, height);
  for (let i = 0; i < data.data.length; i += 65536) p.w.crypto.getRandomValues(new p.w.Uint8Array(data.data.buffer, i, Math.min(65536, data.data.length - i)));
  ctx.putImageData(data, 0, 0);
  return new p.w.File([await new Promise(r => canvas.toBlob(r, type))], name, { type });
}

check('signalement : contenu exact transmis', { query: CLOSED }, async p => {
  await feedback(p, 'idea');
  equal([p.text('feedbackTitle'), p.$('fbSendBtn').disabled, p.focused()], ['Suggérer une idée', true, 'fbMessage']);
  p.type('fbMessage', 'Une idée\nsur deux lignes <b>');
  p.type('fbEmail', ' moi@exemple.fr ');
  await attach(p, p.file('notes é.txt', 12, 'text/plain'), p.file('a.vsongs', 3));
  p.click(p.$('fbSendBtn'));
  p.click(p.$('fbSendBtn'));
  p.w.sendFeedback();
  p.key('Enter', { metaKey: true });
  equal(p.text('fbStatus'), 'Envoi…');
  await until(() => p.text('fbStatus').startsWith('Merci'));
  equal(sent(p).length, 1, 'un seul envoi');
  const form = sent(p)[0];
  equal([...form.keys()], ['kind', 'message', 'email', 'version', 'platform', 'lang', 'website', 'attachments[]', 'attachments[]']);
  equal(['kind', 'message', 'email', 'version', 'lang', 'website'].map(k => form.get(k)), ['idea', 'Une idée\nsur deux lignes <b>', 'moi@exemple.fr', '0.7.0', 'fr', '']);
  equal(form.getAll('attachments[]').map(f => [f.name, f.size]), [['notes é.txt', 12], ['a.vsongs', 3]]);
  await sleep(2600);
  equal(openModals(p), [], 'fermé après l’envoi');
});

check('signalement : envoyé, rouvert avant la fermeture automatique', report, async p => {
  await feedback(p);
  p.type('fbMessage', 'Un');
  p.click(p.$('fbSendBtn'));
  await until(() => p.text('fbStatus').startsWith('Merci'));
  p.key('Escape');
  await feedback(p);
  p.type('fbMessage', 'Deux');
  await sleep(2700);
  equal([openModals(p), p.$('fbMessage').value, p.text('fbStatus')], [['feedbackModal'], 'Deux', '']);
});

check('signalement : types refusés', report, async p => {
  await feedback(p);
  for (const name of ['a.exe', 'sans-extension', 'photo.heic', 'archive.tar.gz', '.png.exe']) {
    await attach(p, p.file(name));
    equal([tiles(p), p.text('fbAttachError')], [0, `« ${name} » : ce type de fichier ne peut pas être joint.`]);
  }
  await attach(p, p.file('faux.png', 50, 'image/png'));
  equal([tiles(p), p.text('fbAttachError')], [0, '« faux.png » : ce type de fichier ne peut pas être joint.'], 'image illisible');
  await attach(p, p.file('A.PDF'), p.file('non.exe'), p.file('b.Zip'));
  equal([tiles(p), p.text('fbAttachError')], [2, '« non.exe » : ce type de fichier ne peut pas être joint.'], 'les autres sont gardés');
});

check('signalement : 5 fichiers', report, async p => {
  await feedback(p);
  await attach(p, ...[1, 2, 3, 4, 5, 6].map(n => p.file(n + '.txt')));
  equal([tiles(p), p.text('fbAttachError'), p.$('fbAddTile')], [5, '5 fichiers au maximum.', null]);
  p.click(p.d.querySelector('.fb-tile-remove'));
  equal([tiles(p), p.text('fbAttachError'), !!p.$('fbAddTile')], [4, '', true]);
  ok(p.d.activeElement.matches('.fb-tile-remove'), 'focus dans la rangée');
  while (tiles(p)) p.click(p.d.querySelector('.fb-tile-remove'));
  equal(p.focused(), 'fbAttachBtn');
});

check('signalement : ajouts simultanés, 5 fichiers', report, async p => {
  await feedback(p);
  const image = await picture(p, 60, 60);
  p.w.__files = [image, image, image];
  p.ev('_addFeedbackFiles(window.__files)'); p.ev('_addFeedbackFiles(window.__files)');
  await sleep(300);
  equal([tiles(p), p.ev('_feedback.pending')], [5, 0]);
});

check('signalement : 10 Mo par fichier, 20 Mo au total', report, async p => {
  await feedback(p);
  await attach(p, p.file('gros.pdf', 10 * MB + 1));
  equal([tiles(p), p.text('fbAttachError')], [0, '« gros.pdf » dépasse 10 Mo.']);
  await attach(p, p.file('a.pdf', 10 * MB), p.file('b.pdf', 10 * MB), p.file('c.pdf', 1));
  equal([tiles(p), p.text('fbAttachError')], [2, 'Les pièces jointes dépassent 20 Mo au total.']);
});

check('signalement : grande image réduite, petite gardée', report, async p => {
  await feedback(p);
  const small = await picture(p, 100, 80);
  const large = await picture(p, 2600, 1300);
  ok(large.size > 9 * MB, 'image de test assez lourde');
  await attach(p, small, large);
  const files = p.ev('_feedback.files').map(f => f.file);
  equal([files[0].name, files[0].size], ['capture.png', small.size]);
  equal([files[1].name, files[1].type], ['capture.jpg', 'image/jpeg']);
  const bitmap = await createImageBitmap(files[1]);
  equal([bitmap.width, bitmap.height], [1920, 960]);
});

check('signalement : dépôt', report, async p => {
  p.w.__fixtureDrag('enter', ['/a/b.png']);
  equal(p.d.querySelector('.fb-drop'), null, 'formulaire fermé');
  await feedback(p);
  p.w.__fixtureDrag('enter', ['/a/b.png']);
  ok(p.d.querySelector('.fb-drop'), 'survol');
  p.w.__fixtureDrag('leave');
  equal(p.d.querySelector('.fb-drop'), null);
  p.w.__fixtureDrag('drop', ['C:\\x\\b.png', '/a/lourd.zip', '/a/n.txt']);
  await until(() => p.ev('_feedback.pending') === 0 && tiles(p) === 2);
  equal(p.text('fbAttachError'), '« lourd.zip » dépasse 10 Mo.');
  equal([...p.d.querySelectorAll('.fb-tile[title]')].map(t => t.title).slice(0, 2), ['b.png', 'n.txt']);
  equal(p.calls('import_content').length, 0, 'pas ajouté à la bibliothèque');
});

check('signalement : collage', report, async p => {
  await feedback(p);
  const paste = files => {
    const e = new p.w.Event('paste', { bubbles: true, cancelable: true });
    e.clipboardData = { files };
    p.$('fbMessage').dispatchEvent(e);
    return e.defaultPrevented;
  };
  equal(paste([]), false, 'texte : collage normal');
  equal(paste([p.file('', 0)]), true);
  equal(paste([new p.w.File([await picture(p, 20, 20)], 'image.png', { type: 'image/png' })]), true);
  await until(() => tiles(p) === 1);
});

check('signalement : brouillon protégé', report, async p => {
  await feedback(p);
  p.type('fbMessage', 'Début');
  p.click(p.$('feedbackModal'));
  await p.emit('open-settings'); await p.emit('open-about'); await p.emit('open-feedback-idea');
  equal([openModals(p), p.$('fbMessage').value, p.text('feedbackTitle')], [['feedbackModal'], 'Début', 'Signaler un problème']);
  p.type('fbMessage', '');
  await attach(p, p.file('a.txt'));
  p.click(p.$('feedbackModal'));
  equal(openModals(p), ['feedbackModal'], 'fichier joint');
  p.click(p.d.querySelector('.fb-tile-remove'));
  p.click(p.$('feedbackModal'));
  equal(openModals(p), [], 'vide : fermé');
});

check('signalement : référence du chant', report, async p => {
  p.w.openSongFeedback('HEC 1 - Chant');
  equal([p.$('fbMessage').value, p.$('fbSendBtn').disabled], ['HEC 1 - Chant\n', true]);
  p.key('Enter', { metaKey: true });
  await sleep(30);
  equal(sent(p).length, 0, 'Cmd+Entrée sans description');
  p.click(p.$('feedbackModal'));
  equal(openModals(p), [], 'référence seule : pas un brouillon');
  p.w.openSongFeedback('HEC 1 - Chant');
  p.type('fbMessage', 'HEC 1 - Chant\nFaute');
  p.key('Enter', { ctrlKey: true });
  await until(() => sent(p).length === 1);
});

check('signalement : fermé pendant la lecture d’un fichier, puis rouvert', report, async p => {
  await feedback(p);
  const late = deferred();
  p.handlers.read_dropped_file = () => late.promise;
  p.w.__fixtureDrag('drop', ['/a/vieux.txt']);
  await sleep(10);
  p.key('Escape');
  await feedback(p, 'idea');
  p.type('fbMessage', 'Nouveau message');
  late.resolve(new ArrayBuffer(4));
  await sleep(40);
  equal([tiles(p), p.ev('_feedback.pending')], [0, 0], 'fichier de l’ancien message');
  p.click(p.$('fbSendBtn'));
  await until(() => sent(p).length === 1);
});

check('signalement : adresse', report, async p => {
  await feedback(p);
  p.type('fbMessage', 'x');
  p.type('fbEmail', 'pas une adresse');
  p.click(p.$('fbSendBtn'));
  equal([p.text('fbStatus'), p.focused(), sent(p).length], ["Cette adresse e-mail n'est pas valide.", 'fbEmail', 0]);
  p.type('fbEmail', 'a@b.fr');
  equal(p.$('fbEmail').classList.contains('error'), false);
  equal(p.text('fbStatus'), '', 'message d’erreur effacé');
  p.key('Escape');
  await feedback(p);
  equal(p.$('fbEmail').value, 'a@b.fr', 'gardée d’une ouverture à l’autre');
});

const json = (status, body) => new Response(body, { status });
for (const [what, reply, message] of [
  ['hors ligne', () => { throw new TypeError('Failed to fetch'); }, 'Envoi impossible. Vérifiez la connexion Internet puis réessayez.'],
  ['429', () => json(429, '{"ok":false,"error":"rate"}'), "Trop d'envois en peu de temps. Réessayez dans une heure."],
  ['adresse', () => json(400, '{"ok":false,"error":"email"}'), "Cette adresse e-mail n'est pas valide."],
  ['pièce', () => json(415, '{"ok":false,"error":"type"}'), 'Une pièce jointe a été refusée. Retirez-la puis réessayez.'],
  ['trop lourd', () => json(413, '{"ok":false,"error":"too_large"}'), 'Une pièce jointe a été refusée. Retirez-la puis réessayez.'],
  ['413 du serveur web', () => json(413, '<html>'), "Le message n'a pas pu être envoyé. Réessayez plus tard."],
  ['500', () => json(500, 'erreur'), "Le message n'a pas pu être envoyé. Réessayez plus tard."],
  ['200 sans JSON', () => json(200, '<html>portail</html>'), "Le message n'a pas pu être envoyé. Réessayez plus tard."],
]) {
  check('signalement : échec ' + what, report, async p => {
    await feedback(p);
    p.type('fbMessage', 'x');
    await attach(p, p.file('a.txt'));
    p.w.__fixtureFeedback.reply = async () => { await sleep(60); return reply(); };
    p.$('fbSendBtn').focus();
    p.click(p.$('fbSendBtn'));
    p.d.activeElement.blur(); // un bouton désactivé perd le focus au rendu suivant
    await until(() => p.text('fbStatus') !== 'Envoi…' && p.text('fbStatus'));
    equal([p.text('fbStatus'), p.$('fbMessage').value, tiles(p), p.$('fbSendBtn').disabled], [message, 'x', 1, false]);
    ok(p.$('feedbackModal').contains(p.d.activeElement), 'focus dans la boîte, pas ' + p.focused());
    p.w.__fixtureFeedback.reply = null;
    p.click(p.$('fbSendBtn'));
    await until(() => p.text('fbStatus').startsWith('Merci'));
    equal(sent(p).length, 2);
  });
}

check('signalement : envoi lent, fermeture refusée', report, async p => {
  await feedback(p);
  p.type('fbMessage', 'x');
  const late = deferred();
  p.w.__fixtureFeedback.reply = () => late.promise;
  p.click(p.$('fbSendBtn'));
  p.key('Escape'); p.click(p.$('feedbackModal')); p.click(p.action('closeFeedback'));
  p.w.__fixtureDrag('drop', ['/a/b.txt']);
  await p.emit('open-settings');
  equal([openModals(p), p.$('fbMessage').disabled, p.$('fbAttachBtn').disabled, tiles(p)], [['feedbackModal'], true, true, 0]);
  late.resolve(json(200, '{"ok":true}'));
  await until(() => p.text('fbStatus').startsWith('Merci'));
});

// ─── MISES À JOUR ───────────────────────────────────────────────────────────

const update = p => ({ status: p.text('settingsUpdateStatus'), btn: p.text('btnCheckUpdate'), off: p.$('btnCheckUpdate').disabled });
const fakeUpdate = (install = async () => {}) => ({ available: true, version: '1.2.3', downloadAndInstall: install });

check('mise à jour : à jour, version affichée', async p => {
  await until(() => update(p).status);
  equal(update(p), { status: 'Verso est à jour', btn: 'Vérifier maintenant', off: false });
  equal([p.text('settingsVersion'), p.$('emptyStateUpdate').hidden, p.$('aboutUpdateBtn').hidden], ['0.7.0', true, true]);
});

check('mise à jour : disponible, installation interrompue, nouvel essai', { query: 'lang=fr&update=1.2.3' }, async p => {
  await until(() => update(p).status);
  equal(update(p), { status: 'Mise à jour disponible', btn: 'Installer et redémarrer', off: false });
  equal(p.$('emptyStateUpdate').hidden, false);
  p.click(p.$('btnCheckUpdate'));
  await until(() => update(p).status === "Échec de l'installation");
  equal(update(p), { status: "Échec de l'installation", btn: 'Installer et redémarrer', off: false });
  await p.emit('open-about');
  ok(!p.$('aboutUpdateBtn').hidden, 'bouton dans À propos');
  equal(p.text('aboutUpdateBtn'), 'Mettre à jour vers la version 1.2.3');
  p.click(p.$('aboutUpdateBtn'));
  await until(() => p.text('aboutUpdateBtn') === "Réessayer l'installation");
});

check('mise à jour : impossible', { query: 'lang=fr&update=fail' }, async p => {
  await sleep(30);
  equal(update(p), { status: '', btn: 'Vérifier maintenant', off: false }, 'silencieuse au lancement');
  p.click(p.$('btnCheckUpdate'));
  await until(() => update(p).status === 'Échec de la vérification');
  equal(update(p).off, false);
  p.w.__fixtureUpdate = '2.0.0';
  p.click(p.$('btnCheckUpdate'));
  await until(() => update(p).status === 'Mise à jour disponible');
});

check('mise à jour : hors ligne au lancement, relancée à l’ouverture', { query: 'lang=fr&closed&update=fail' }, async p => {
  await sleep(30);
  p.w.__fixtureUpdate = '2.0.0';
  await p.emit('open-settings');
  await until(() => update(p).status === 'Mise à jour disponible');
});

check('mise à jour : version Microsoft Store', { query: 'lang=fr&update=1.2.3', setup: (w, h) => { h.store_managed_updates = () => true; } }, async p => {
  await until(() => update(p).status);
  equal([update(p).status, p.$('emptyStateUpdate').hidden, p.$('aboutUpdateBtn').hidden], ['Verso est à jour', true, true]);
});

check('mise à jour : vérifications simultanées réunies', { query: CLOSED, setup: w => {
  w.__checks = [];
  w.__TAURI__.updater.check = () => { const d = deferred(); w.__checks.push(d); return d.promise; };
} }, async p => {
  await p.emit('open-settings');
  p.click(p.$('btnCheckUpdate'));
  await sleep(20);
  equal(update(p).status, 'Recherche…');
  equal(p.w.__checks.length, 1, 'une seule requête');
  p.w.__checks[0].resolve(null);
  await until(() => update(p).status === 'Verso est à jour');
  equal(update(p).off, false);
});

check('mise à jour : vérification en retard pendant l’installation', { query: CLOSED, setup: w => {
  w.__checks = [];
  w.__TAURI__.updater.check = () => { const d = deferred(); w.__checks.push(d); return d.promise; };
} }, async p => {
  let installs = 0;
  const running = deferred();
  await p.emit('open-settings');
  await sleep(20);
  p.w.__checks[0].resolve(fakeUpdate(() => { installs++; return running.promise; }));
  await until(() => update(p).btn === 'Installer et redémarrer');
  p.click(p.$('btnCheckUpdate'));
  equal(update(p), { status: 'Installation…', btn: 'Installer et redémarrer', off: true });
  for (const c of p.w.__checks.slice(1)) c.resolve(fakeUpdate(() => { installs++; return running.promise; }));
  p.w.checkUpdate(true);
  await sleep(30);
  for (const c of p.w.__checks.slice(1)) c.resolve(null);
  await sleep(30);
  equal(update(p), { status: 'Installation…', btn: 'Installer et redémarrer', off: true }, 'l’installation garde la main');
  p.w.installUpdate();
  equal(installs, 1);
  await p.emit('open-about');
  equal([p.text('aboutUpdateBtn'), p.$('aboutUpdateBtn').disabled], ['Installation…', true]);
  running.reject('coupure');
  await until(() => p.text('aboutUpdateBtn') === "Réessayer l'installation");
});

const order = [];
check('mise à jour : installée puis relancée', { query: 'lang=fr&update=1', setup: (w, h) => {
  order.length = 0;
  h.relaunch_app = () => { order.push('relaunch'); };
} }, async p => {
  p.w.__TAURI__.updater.check = async () => fakeUpdate(async () => { order.push('install'); });
  await until(() => update(p).btn === 'Installer et redémarrer');
  await p.w.checkUpdate(true);
  p.click(p.$('btnCheckUpdate'));
  await sleep(30);
  equal(order, ['install', 'relaunch']);
});

// ─── LANGUE ─────────────────────────────────────────────────────────────────

// Mots français reconnaissables, cherchés dans l'interface passée en anglais.
const FRENCH = /Réglages|Ajouter|Fermer|Annuler|Choisir|Recueil|fichier|Envoyer|Mise à jour|Installer|Vérifier|Écran|Police|Enregistrer|Modifier|Supprimer|Exporter|Afficher|Nom\b|Joindre|Décrivez|Remplacer|Aucun|Thème|version la/;
// Seules modales possibles pendant un changement de langue : il se fait dans la
// rubrique Général, sans boîte par-dessus, ou au lancement.
for (const id of ['settingsModal', 'aboutModal', 'shortcutsModal', 'feedbackModal']) {
  check(`langue changée avec ${id} ouverte`, { query: 'lang=fr&closed&update=1.2.3' }, async p => {
    await MODALS[id](p);
    p.ev("setLang('en', _retranslateDynamic)");
    const el = p.$(id);
    const seen = [el.innerText, ...[...el.querySelectorAll('[title],[placeholder],[aria-label]')].flatMap(e => [e.title, e.placeholder, e.getAttribute('aria-label')])]
      .filter(Boolean).filter(s => FRENCH.test(s));
    equal(seen, []);
  });
}

check('langue changée pendant une installation', { query: 'lang=fr&update=1.2.3' }, async p => {
  p.w.__TAURI__.updater.check = async () => fakeUpdate(() => new Promise(() => {}));
  await until(() => update(p).btn === 'Installer et redémarrer');
  await p.w.checkUpdate(true);
  p.click(p.$('btnCheckUpdate'));
  p.choose('langSelect', 'en');
  equal(update(p), { status: 'Installing…', btn: 'Install and restart', off: true });
  await p.emit('open-about');
  equal(p.text('aboutUpdateBtn'), 'Installing…');
});

// ─── RACCOURCIS ─────────────────────────────────────────────────────────────

const SHORTCUTS = {
  fr: ["Changer d'onglet", 'Aller à la recherche', 'Parcourir les résultats', 'Valider la sélection', 'Revenir aux recueils ou aux livres',
    'Élément suivant', 'Élément précédent', 'Ouvrir ou réafficher la projection', 'Vider la projection', 'Fermer la projection (depuis sa fenêtre)'],
  en: ['Switch tab', 'Go to search', 'Browse results', 'Confirm selection', 'Back to the songbooks or books',
    'Next item', 'Previous item', 'Open or restore the projection', 'Clear the projection', 'Close the projection (from its window)'],
};
const KEYS = {
  'fr MacIntel': ['⇥ ou ⇧+⇥', '/ ou ⌘+F', '↑ ou ↓', '⏎', 'esc', '↓ ou → ou ⏎', '↑ ou ←', '⌘+P', '⌘+M', 'esc'],
  'fr Win32': ['Tab ou Maj+Tab', '/ ou Ctrl+F', '↑ ou ↓', 'Entrée', 'Échap', '↓ ou → ou Entrée', '↑ ou ←', 'Ctrl+P', 'Ctrl+M', 'Échap'],
  'en MacIntel': ['⇥ or ⇧+⇥', '/ or ⌘+F', '↑ or ↓', '⏎', 'esc', '↓ or → or ⏎', '↑ or ←', '⌘+P', '⌘+M', 'esc'],
  'en Win32': ['Tab or Shift+Tab', '/ or Ctrl+F', '↑ or ↓', 'Enter', 'Esc', '↓ or → or Enter', '↑ or ←', 'Ctrl+P', 'Ctrl+M', 'Esc'],
};
// « + » entre les touches d'une même combinaison, pour les distinguer du « ou ».
const keysOf = li => [...li.querySelector('.keys').children]
  .map(el => (el.matches('.combo') ? [...el.children].map(k => k.textContent).join('+') : el.textContent)).join(' ');
const textRect = (p, el) => { const range = p.d.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect(); };
for (const [name, keys] of Object.entries(KEYS)) for (const [width, height] of [[1280, 820], [901, 700], [899, 700], [500, 600]]) {
  const [lang, platform] = name.split(' ');
  check(`raccourcis : ${name}, ${width} x ${height}`, { query: `lang=${lang}&platform=${platform}&closed`, width, height }, async p => {
    p.click(p.action('openShortcuts'));
    const modal = p.$('shortcutsModal');
    await Promise.all(p.d.getAnimations().map(a => a.finished));
    const rows = [...modal.querySelectorAll('li')];
    equal([p.text('shortcutsTitle'), ...[...modal.querySelectorAll('h3')].map(h => h.textContent)],
      lang === 'fr' ? ['Raccourcis clavier', 'Naviguer', 'Projeter'] : ['Keyboard shortcuts', 'Navigate', 'Project']);
    equal(rows.map(li => li.firstElementChild.textContent), SHORTCUTS[lang]);
    equal(rows.map(keysOf), keys);
    for (const li of rows) {
      const label = li.firstElementChild;
      const what = label.textContent;
      ok(label.getClientRects().length === 1, what + ' : une seule ligne');
      equal(li.getBoundingClientRect().height, li.previousElementSibling ? 37 : 36, what + ' : hauteur');
      ok(li.scrollWidth <= li.clientWidth, what + ' : déborde');
    }
    for (const kbd of modal.querySelectorAll('kbd')) {
      const [box, text] = [kbd.getBoundingClientRect(), textRect(p, kbd)];
      equal(box.width, platform === 'Win32' ? 48 : 28, 'largeur de ' + kbd.textContent);
      ok(Math.min(text.left - box.left, box.right - text.right) >= 4, `${kbd.textContent} : moins de 4 px de marge`);
    }
    const [left, right] = [...modal.querySelectorAll('.shortcuts-group')].map(g => g.getBoundingClientRect());
    equal([right.top === left.top, right.left === left.left], width > 900 ? [true, false] : [false, true], 'colonnes');
    noOverflow(p, 'shortcutsModal', 'raccourcis');
  });
}

check("raccourcis : bouton de l'état vide, fermetures, focus rendu", { query: CLOSED }, async p => {
  const btn = p.action('openShortcuts');
  equal([btn.previousElementSibling.className, btn.textContent], ['empty-state-text', 'Raccourcis clavier']);
  const modal = p.$('shortcutsModal');
  for (const [name, close] of Object.entries({
    croix: () => p.click(p.action('closeShortcuts')),
    'Échap': () => p.key('Escape'),
    voile: () => p.click(modal),
    'Ctrl+W': () => p.key('w', { ctrlKey: true }),
  })) {
    p.click(btn);
    equal([openModals(p), p.focused()], [['shortcutsModal'], 'shortcutsDialog'], name);
    p.click(modal.querySelector('li'));
    equal(modal.hidden, false, 'clic à l\'intérieur');
    close();
    equal([openModals(p), p.d.activeElement === btn], [[], true], name);
  }
});

check("raccourcis : bouton masqué dès qu'un contenu est ouvert", { query: CLOSED }, async p => {
  p.type('songSearchInput', 'chant');
  await until(() => p.d.querySelector('#songList [data-song-id]'));
  p.click(p.d.querySelector('#songList [data-song-id]'));
  await until(() => p.ev('state.song'));
  equal(p.action('openShortcuts'), undefined);
});

// Relief des touches : face plus claire que la modale, tranche plus foncée que la face.
for (const theme of ['light', 'dark']) {
  check('raccourcis : touches en relief, thème ' + theme, { query: CLOSED, storage: { 'verso.operatorTheme': theme } }, async p => {
    await p.emit('open-shortcuts');
    equal(p.d.documentElement.dataset.theme, theme === 'dark' ? 'dark' : undefined);
    const light = (el, prop) => {
      const [r, g, b] = p.w.getComputedStyle(el)[prop].match(/[\d.]+/g).map(Number)
        .map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const kbd = p.$('shortcutsModal').querySelector('kbd');
    const [face, edge, box, ink] = [light(kbd, 'backgroundColor'), light(kbd, 'borderBottomColor'), light(p.$('shortcutsDialog'), 'backgroundColor'), light(kbd, 'color')];
    ok(face > box && face > edge, `face ${face}, tranche ${edge}, modale ${box}`);
    ok((Math.max(ink, face) + 0.05) / (Math.min(ink, face) + 0.05) >= 4.5, 'contraste du libellé');
  });
}

for (const mod of ['metaKey', 'ctrlKey']) {
  check('raccourcis : chacun fait ce qui est annoncé, ' + mod, { query: CLOSED }, async p => {
    const tab = () => p.ev('state.activeTab');
    await until(() => p.d.querySelector('#songList .content-item'));
    p.key('Tab'); equal(tab(), 'bible');
    p.key('Tab', { shiftKey: true }); equal(tab(), 'cantiques');
    p.d.activeElement.blur();
    p.key('/'); equal(p.focused(), 'songSearchInput');
    p.d.activeElement.blur();
    p.key('f', { [mod]: true }); equal(p.focused(), 'songSearchInput');
    const cursor = () => p.ev('state.searchCursor');
    p.key('ArrowDown'); equal(cursor(), 1);
    p.key('ArrowUp'); equal(cursor(), 0);
    p.key('Enter');
    await until(() => p.ev('state.openSongbook') !== null);
    p.key('Escape');
    equal(p.ev('state.openSongbook'), null, 'retour aux recueils');
    p.type('songSearchInput', 'chant');
    await until(() => p.d.querySelector('#songList [data-song-id]'));
    p.key('Enter');
    await until(() => p.ev('state.song'));
    const verse = () => p.ev('state.songVerse');
    for (const [key, expected] of [['Enter', 0], ['ArrowDown', 1], ['ArrowUp', 0], ['ArrowRight', 1], ['ArrowLeft', 0], ['Enter', 1]]) {
      p.key(key); await sleep(10); equal(verse(), expected, key);
    }
    p.key('m', { [mod]: true }); await sleep(10);
    equal(p.ev('state.projection.type'), 'blank');
    p.key('p', { [mod]: true });
    await until(() => p.calls('open_projection').length === 1);
    equal(p.ev('state.projection.type'), 'song');
  });
}

check('réglages : libellé du dossier sous Windows', { query: 'lang=fr&platform=Win32' }, async p => {
  equal([p.text('btnOpenVersoDir'), p.$('btnOpenVersoDir').title], ["Ouvrir dans l'explorateur", "Ouvrir le dossier Verso dans l'explorateur"]);
});

// ─── AFFICHAGE ──────────────────────────────────────────────────────────────

const LONG = 'Recueil de cantiques et de psaumes à plusieurs voix pour toutes les assemblées réunies '.repeat(2).trim();
const longNames = (w, h) => {
  const list = h.list_content;
  h.list_content = a => list(a).map(it => ({ ...it, label: LONG }));
  h.list_monitors = () => [{ ...PROJECTOR, name: LONG }];
  h.get_settings = () => ({ language: 'fr', projection_screen: { ...PROJECTOR, name: LONG } });
};
// Rien ne déborde de la boîte ni de son contenu défilant.
function noOverflow(p, id, what) {
  const dialog = p.$(id).querySelector('.content-modal-dialog');
  const d = dialog.getBoundingClientRect();
  ok(d.left >= 0 && d.top >= 0 && d.right <= p.w.innerWidth && d.bottom <= p.w.innerHeight, `${what} : boîte hors de la fenêtre ${JSON.stringify(d)}`);
  for (const el of dialog.querySelectorAll('button, input, select, textarea, .content-mgr-item, .settings-row, p, h2')) {
    if (!el.getClientRects().length || el.closest('.fb-trap')) continue;
    const r = el.getBoundingClientRect();
    ok(r.left >= d.left - 1 && r.right <= d.right + 1, `${what} : ${el.id || el.className || el.tagName} déborde (${Math.round(r.left)}-${Math.round(r.right)} hors de ${Math.round(d.left)}-${Math.round(d.right)})`);
    if (el.matches('button') && el.scrollWidth > el.clientWidth + 1) throw new Error(`${what} : texte coupé dans ${el.textContent.trim()}`);
  }
}
for (const [width, height] of [[1280, 820], [901, 700], [899, 700], [500, 600]]) {
  for (const query of ['lang=fr&update=1.2.3', 'lang=en&update=1.2.3']) {
    for (const setup of [undefined, longNames]) {
      check(`affichage ${width} x ${height} ${query.slice(5, 7)}${setup ? ' noms longs' : ''}`, { width, height, query, setup }, async p => {
        for (const name of ['general', 'projection', 'songbooks', 'bibles', 'pdf']) {
          await p.section(name);
          noOverflow(p, 'settingsModal', name);
        }
        await p.section('songbooks');
        p.click(p.d.querySelector('.content-mgr-del'));
        noOverflow(p, 'settingsModal', 'confirmation');
        await p.section('songbooks');
        p.click(p.d.querySelector('.content-mgr-edit'));
        noOverflow(p, 'editModal', 'modifier');
        p.key('Escape');
        p.click(p.$('contentAddBtn'));
        await p.pick('/a/' + LONG + '.xml');
        p.type('importName', LONG);
        p.type('importCode', 'HEC');
        noOverflow(p, 'importModal', 'ajout');
        p.key('Escape'); p.key('Escape');
        await feedback(p);
        await attach(p, ...[1, 2, 3, 4].map(n => p.file(LONG + n + '.txt')), p.file(LONG + '.exe'));
        noOverflow(p, 'feedbackModal', 'signalement');
        for (const el of p.d.querySelectorAll('.fb-tile-remove')) el.click();
        p.key('Escape'); p.key('Escape');
        await p.emit('open-about');
        noOverflow(p, 'aboutModal', 'à propos');
        await p.emit('open-shortcuts');
        noOverflow(p, 'shortcutsModal', 'raccourcis');
      });
    }
  }
}
