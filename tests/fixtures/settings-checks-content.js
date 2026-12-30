// Contrôles des rubriques de contenus : boîte d'ajout, Modifier, Supprimer,
// Exporter, Afficher. Chargé par settings-checks.html.

const openAdd = async (p, kind) => { await p.section(kind); p.click(p.$('contentAddBtn')); ok(!p.$('importModal').hidden, 'boîte ouverte'); };
const status = p => p.text('contentStatus');

// ─── BOÎTE D'AJOUT ──────────────────────────────────────────────────────────

check('ajout recueil : OpenLyrics', async p => {
  await openAdd(p, 'songbooks');
  equal([p.text('importTitle'), p.text('importPicked'), p.$('importBtn').disabled, p.$('importFields').hidden],
    ['Ajouter un recueil', 'Aucun fichier choisi', true, true]);
  equal(p.focused(), 'importPickBtn');
  await p.pick('/Users/demo/Cantiques-ALF.zip');
  equal([p.$('importName').value, p.$('importCode').value, p.$('importBtn').disabled], ['Cantiques-ALF', '', true]);
  equal(p.focused(), 'importName');
  p.type('importCode', '  ALF ');
  equal(p.$('importBtn').disabled, false);
  p.click(p.$('importBtn'));
  await until(() => p.$('importModal').hidden);
  await until(() => status(p));
  equal(status(p), '128 chants ajoutés. 3 fichiers ignorés.');
  equal(p.calls('import_openlyrics').map(c => c.args), [{ sources: ['/Users/demo/Cantiques-ALF.zip'], name: 'Cantiques-ALF', code: 'ALF' }]);
  equal(p.focused(), 'contentAddBtn');
  ok(p.row('Cantiques-ALF'), 'ligne ajoutée');
});

for (const [imported, ignored, expected] of [[1, 0, '1 chant ajouté.'], [1, 1, '1 chant ajouté. 1 fichier ignoré.'], [2, 0, '2 chants ajoutés.']]) {
  check(`ajout recueil : bilan ${imported}/${ignored}`, { setup: (w, h) => { h.import_openlyrics = () => ({ imported, ignored }); } }, async p => {
    await openAdd(p, 'songbooks');
    await p.pick('/a/x.xml');
    p.type('importCode', 'X');
    p.click(p.$('importBtn'));
    await until(() => status(p));
    equal(status(p), expected);
  });
}

check('ajout recueil : aucun chant', { setup: (w, h) => { h.import_openlyrics = () => ({ imported: 0, ignored: 4 }); } }, async p => {
  await openAdd(p, 'songbooks');
  await p.pick('/a/x.xml');
  p.type('importCode', 'X');
  p.click(p.$('importBtn'));
  await until(() => p.text('importStatus'));
  equal([p.text('importStatus'), p.$('importModal').hidden, p.$('importBtn').disabled], ['Aucun chant OpenLyrics dans les fichiers choisis.', false, false]);
});

for (const [kind, file, label] of [['songbooks', '/a/abc.vsongs', '1 recueil ajouté.'], ['songbooks', '/a/ABC.JSON', '1 recueil ajouté.'],
  ['bibles', 'C:\\b\\abc.VBIBLE', '1 Bible ajoutée.'], ['bibles', '/a/abc.json', '1 Bible ajoutée.']]) {
  check(`ajout : fichier Verso ${file}`, async p => {
    await openAdd(p, kind);
    await p.pick(file);
    equal([p.$('importFields').hidden, p.$('importFromFile').hidden, p.$('importBtn').disabled], [true, false, false]);
    equal(p.text('importPicked'), file.split(/[\\/]/).pop());
    p.click(p.$('importBtn'));
    await until(() => status(p));
    equal(status(p), label);
    equal(p.calls('import_content')[0].args, { kind, source: file, replace: false });
    ok(p.row('ABC'), 'ligne');
  });
}

for (const [kind, file, code, done] of [['songbooks', '/a/mr.vsongs', 'MR', '1 recueil remplacé.'], ['bibles', '/a/mar.vbible', 'MAR', '1 Bible remplacée.']]) {
  check(`ajout : remplacer ${code}`, async p => {
    await openAdd(p, kind);
    await p.pick(file);
    p.click(p.$('importBtn'));
    await until(() => !p.$('replaceModal').hidden);
    ok(p.text('replaceText').includes(`(code ${code})`), p.text('replaceText'));
    equal(p.focused(), 'replaceCancelBtn');
    p.key('Escape');
    equal([p.$('replaceModal').hidden, p.$('importModal').hidden, p.focused()], [true, false, 'importBtn']);
    equal(p.calls('import_content').length, 1, 'rien remplacé');
    p.click(p.$('importBtn'));
    await until(() => !p.$('replaceModal').hidden);
    const confirm = p.action('confirmReplace');
    p.click(confirm);
    if (confirm.getClientRects().length) p.click(confirm);
    await until(() => status(p));
    equal(status(p), done);
    equal(p.calls('import_content').map(c => c.args.replace), [false, false, true]);
    equal([p.$('importModal').hidden, p.focused()], [true, 'contentAddBtn']);
  });
}

for (const [kind, file] of [['songbooks', '/a/hec.vsongs'], ['bibles', '/a/lsg.vbible']]) {
  check(`ajout : contenu fourni refusé ${file}`, async p => {
    await openAdd(p, kind);
    await p.pick(file);
    p.click(p.$('importBtn'));
    await until(() => p.text('importStatus'));
    equal(p.text('importStatus'), "Échec de l'ajout : Ce contenu est fourni avec Verso.");
    equal([p.$('replaceModal').hidden, p.$('importModal').hidden], [true, false]);
    ok(p.$('importModal').contains(p.d.activeElement), 'focus');
  });
}

check('ajout : mélange de formats', async p => {
  await openAdd(p, 'songbooks');
  for (const files of [['/a/a.vsongs', '/a/b.xml'], ['/a/a.vsongs', '/a/b.vsongs']]) {
    await p.pick(...files);
    equal([p.text('importError'), p.$('importError').hidden, p.$('importBtn').disabled, p.text('importPicked')],
      ['Choisissez un seul fichier Verso, ou des fichiers OpenLyrics.', false, true, '2 fichiers choisis']);
    equal(p.focused(), 'importPickBtn');
  }
  await p.pick('/a/abc.vsongs');
  equal([p.$('importError').hidden, p.$('importBtn').disabled], [true, false]);
});

check('ajout : sélecteur annulé, choix précédent gardé', async p => {
  await openAdd(p, 'songbooks');
  await p.pick('/a/abc.vsongs');
  p.w.__TAURI__.dialog.open = async () => null;
  p.click(p.$('importPickBtn'));
  await sleep(30);
  equal([p.text('importPicked'), p.$('importBtn').disabled], ['abc.vsongs', false]);
  p.w.__TAURI__.dialog.open = async () => { throw 'non'; };
  p.click(p.$('importPickBtn'));
  await sleep(30);
  equal(p.text('importPicked'), 'abc.vsongs');
});

check('ajout : nom tapé gardé d’un choix à l’autre', async p => {
  await openAdd(p, 'songbooks');
  await p.pick('/a/Un.xml');
  equal(p.$('importName').value, 'Un');
  await p.pick('/a/Deux.xml');
  equal(p.$('importName').value, 'Deux', 'nom proposé remplacé');
  await p.pick('/a/Deux.xml', '/a/Trois.xml');
  equal(p.$('importName').value, '', 'plusieurs fichiers : aucun nom proposé');
  p.type('importName', 'Mes chants');
  p.type('importCode', 'MC');
  await p.pick('/a/Quatre.xml');
  equal([p.$('importName').value, p.$('importCode').value], ['Mes chants', 'MC']);
  await p.pick('/a/abc.vsongs');
  await p.pick('/a/Cinq.xml');
  equal(p.$('importName').value, 'Mes chants', 'après un fichier Verso');
});

check('ajout : nom et code déjà pris ou invalides', async p => {
  await openAdd(p, 'songbooks');
  await p.pick('/a/x.xml');
  const say = (name, code) => { p.type('importName', name); p.type('importCode', code); return [p.text('importError'), p.$('importBtn').disabled]; };
  equal(say('mon RECUEIL', 'ZZ'), ['Un recueil porte déjà le nom « mon RECUEIL ».', true]);
  equal(say('Autre', 'mr'), ['Un recueil porte déjà le code MR.', true]);
  equal(say('Mon recueil', 'HEC'), ['Un recueil porte déjà ce nom et ce code.', true]);
  equal(say('Autre', 'éè-'), ['Le code doit contenir au moins une lettre ou un chiffre sans accent.', true]);
  equal(say('   ', 'AB'), ['', true]);
  equal(say('Autre', '  '), ['', true]);
  equal(say('Autre', 'AB'), ['', false]);
  equal(p.d.querySelectorAll('.ol-input.error').length, 0);
});

// Deux codes qui donnent le même nom de fichier sont le même code (`slug`, storage.rs).
for (const [kind, label, file, taken] of [['songbooks', 'Mon recueil', '/a/x.xml', 'Un recueil porte déjà le code A B.'],
  ['bibles', 'Martin', '/a/martin.xml', 'Une Bible porte déjà le code A B.']]) {
  check(`codes de même nom de fichier : ${kind}`, { setup: (w, h) => {
    const list = h.list_content;
    h.list_content = a => {
      const items = list(a);
      if (!items.some(it => it.label === label)) return items;
      return [...items.map(it => (it.label === label ? { ...it, code: 'A B' } : it)), { filename: 'autre.json', label: 'Autre', code: 'ZZ' }];
    };
  } }, async p => {
    const same = ['A-B', 'a_b', ' A B ', 'AÉ-B', 'A.-B'];
    const free = ['AB', 'A--B', 'A-B2', 'A', 'À-A-B'];
    const say = (id, code) => { p.type(id + 'Code', code); return [p.text(id + 'Error'), p.$(id === 'edit' ? 'editSaveBtn' : 'importBtn').disabled]; };
    await openAdd(p, kind);
    await p.pick(file);
    p.type('importName', 'Nouveau');
    for (const code of same) equal(say('import', code), [taken, true], code);
    for (const code of free) equal(say('import', code), ['', false], code);
    p.key('Escape');
    openEdit(p, 'Autre');
    equal(say('edit', 'a-b'), [taken, true], 'Modifier');
    p.key('Escape');
    openEdit(p, label);
    equal(say('edit', 'A-B'), ['', false], 'son propre code');
  });
}

check('ajout : vérifié contre la bonne rubrique', { setup: (w, h) => {
  const list = h.list_content;
  h.list_content = async args => { if (args.kind === 'bibles') await w.__late.promise; return list(args); };
  w.__late = deferred();
} }, async p => {
  await p.section('songbooks');
  p.click(p.action('showSettingsSection', 'bibles'));
  p.click(p.$('contentAddBtn'));
  await p.pick('/a/ostervald.xml');
  p.type('importCode', 'HEC');
  equal(p.text('importError'), '', 'HEC est un recueil, pas une Bible');
  p.w.__late.resolve();
  await until(() => p.row('Martin'));
  p.type('importCode', 'LSG');
  equal(p.text('importError'), 'Une Bible porte déjà le code LSG.');
});

check('ajout : double clic sur Ajouter, fermeture pendant l’ajout', async p => {
  await openAdd(p, 'songbooks');
  await p.pick('/a/x.xml');
  p.type('importCode', 'X');
  p.click(p.$('importBtn'));
  p.click(p.$('importBtn'));
  p.w.runContentImport();
  equal(p.text('importBtn'), 'Ajout en cours…');
  ok([...p.d.querySelectorAll('[data-action="closeContentImport"]')].every(b => b.disabled), 'Annuler et croix inactifs');
  p.key('Escape');
  p.key('w', { metaKey: true });
  p.click(p.$('importModal'));
  await p.emit('open-about');
  await p.emit('open-settings');
  equal([p.$('importModal').hidden, p.$('settingsModal').hidden, p.$('aboutModal').hidden], [false, false, true], 'rien ne se ferme');
  await until(() => p.$('importModal').hidden);
  equal(p.calls('import_openlyrics').length, 1);
});

check('ajout : double clic sur Choisir, un seul sélecteur', async p => {
  await openAdd(p, 'songbooks');
  const answer = deferred();
  let opened = 0;
  p.w.__TAURI__.dialog.open = () => { opened++; return answer.promise; };
  p.click(p.$('importPickBtn'));
  p.click(p.$('importPickBtn'));
  answer.resolve(['/a/abc.vsongs']);
  await sleep(40);
  equal(opened, 1);
  equal(p.text('importPicked'), 'abc.vsongs');
});

check('ajout : sélecteur rendu après la fermeture de la boîte', async p => {
  await openAdd(p, 'songbooks');
  const answer = deferred();
  p.w.__TAURI__.dialog.open = () => answer.promise;
  p.click(p.$('importPickBtn'));
  p.w.closeContentImport();
  answer.resolve(['/a/x.xml']);
  await sleep(40);
  await p.section('bibles');
  p.click(p.$('contentAddBtn'));
  equal([p.text('importPicked'), p.$('importName').value], ['Aucun fichier choisi', '']);
});

check('ajout : échec puis réouverture vierge', async p => {
  p.w.__fixtureFail.import = true;
  await openAdd(p, 'songbooks');
  await p.pick('/a/x.xml');
  p.type('importCode', 'X');
  p.$('importPickBtn').focus();
  p.key('Enter');
  equal(p.calls('import_openlyrics').length, 0, 'Entrée hors d’un champ : rien');
  p.$('importCode').focus();
  p.key('Enter');
  await until(() => p.text('importStatus'));
  equal([p.text('importStatus'), p.$('importName').value, p.$('importCode').disabled], ["Échec de l'ajout : Écriture : permission refusée", 'x', false]);
  p.click(p.action('closeContentImport'));
  equal(p.focused(), 'contentAddBtn');
  p.click(p.$('contentAddBtn'));
  equal([p.text('importStatus'), p.text('importPicked'), p.$('importFields').hidden, p.$('importName').value, p.$('importCode').value],
    ['', 'Aucun fichier choisi', true, '', '']);
});

check('ajout Bible : Zefania', async p => {
  await openAdd(p, 'bibles');
  equal([p.text('importTitle'), p.text('importPickLabel'), p.$('importCode').placeholder], ['Ajouter une Bible', 'Choisir un fichier…', 'Ex. : S21']);
  await p.pick('/a/ostervald.xml');
  equal([p.$('importName').value, p.$('importCode').value, p.$('importBtn').disabled, p.focused()], ['Ostervald 1996', 'OST', false, 'importCode']);
  await p.pick('/a/segond.xml');
  equal([p.text('importError'), p.$('importBtn').disabled], ['Une Bible porte déjà ce nom et ce code.', true]);
  await p.pick('/a/martin.xml');
  equal([p.$('importName').value, p.$('importCode').value, p.$('importBtn').disabled], ['Martin 1744', '', true]);
  p.type('importCode', 'M44');
  p.$('importCode').focus();
  p.key('Enter');
  await until(() => status(p));
  equal(status(p), '1 Bible ajoutée.');
  equal(p.calls('import_zefania').at(-1).args, { source: '/a/martin.xml', name: 'Martin 1744', code: 'M44' });
});

check('ajout Bible : lecture refusée, puis autre choix', async p => {
  await openAdd(p, 'bibles');
  p.w.__fixtureFail.zefania = true;
  await p.pick('/a/faux.xml');
  ok(p.text('importStatus').startsWith('Lecture impossible : '), p.text('importStatus'));
  equal([p.text('importPicked'), p.$('importFields').hidden, p.$('importBtn').disabled, p.focused()], ['Aucun fichier choisi', true, true, 'importPickBtn']);
  p.w.__fixtureFail.zefania = false;
  await p.pick('/a/ostervald.xml');
  equal([p.text('importStatus'), p.$('importName').value], ['', 'Ostervald 1996']);
});

check('ajout Bible : fermée pendant la lecture, puis rouverte', async p => {
  await openAdd(p, 'bibles');
  p.w.__fixtureBiblePick = '/a/ostervald.xml';
  p.click(p.$('importPickBtn'));
  await until(() => p.text('importStatus') === 'Lecture du fichier…');
  p.key('Escape');
  equal(p.$('importModal').hidden, true, 'fermeture permise');
  p.click(p.$('contentAddBtn'));
  await sleep(300);
  equal([p.text('importPicked'), p.$('importFields').hidden, p.$('importPickBtn').disabled], ['Aucun fichier choisi', true, false]);
});

// ─── PDF ET IMAGES ──────────────────────────────────────────────────────────

const pickMedia = (p, paths) => { p.w.__fixturePick = paths; p.click(p.$('contentAddBtn')); };
check('PDF : ajouts, échecs partiels', async p => {
  await p.section('pdf');
  pickMedia(p, ['/a/un.pdf']);
  await until(() => status(p));
  equal(status(p), '1 fichier ajouté.');
  pickMedia(p, ['/a/b.pdf', '/a/c.pdf']);
  await until(() => status(p) === '2 fichiers ajoutés.');
  p.w.__fixtureFail.import = 'nom';
  pickMedia(p, ['/a/d.pdf', '/a/nom1.pdf', '/a/nom2.pdf']);
  await until(() => status(p).includes('refusés'));
  equal(status(p), '1 fichier ajouté, 2 refusés : Écriture : permission refusée');
  pickMedia(p, ['/a/e.pdf', '/a/f.pdf', '/a/nom1.pdf']);
  await until(() => status(p).includes('1 refusé '));
  equal(status(p), '2 fichiers ajoutés, 1 refusé : Écriture : permission refusée');
  pickMedia(p, ['/a/nom1.pdf']);
  await until(() => status(p).startsWith('Échec'));
  equal(status(p), "Échec de l'ajout : Écriture : permission refusée");
  equal(p.focused(), 'contentAddBtn');
});

check('PDF : double clic sur Ajouter, un seul sélecteur', async p => {
  await p.section('pdf');
  const answer = deferred();
  let opened = 0;
  p.w.__TAURI__.dialog.open = () => { opened++; return answer.promise; };
  p.click(p.$('contentAddBtn'));
  p.click(p.$('contentAddBtn'));
  answer.resolve(null);
  await sleep(20);
  equal(opened, 1);
  p.w.__TAURI__.dialog.open = () => { opened++; return null; };
  p.click(p.$('contentAddBtn'));
  equal(opened, 2, 'de nouveau possible');
});

check('PDF : rubrique changée pendant le choix et pendant l’ajout', async p => {
  await p.section('pdf');
  const answer = deferred();
  p.w.__TAURI__.dialog.open = () => answer.promise;
  p.click(p.$('contentAddBtn'));
  await p.section('images');
  answer.resolve(['/a/x.pdf']);
  await until(() => p.calls('import_content').length);
  equal(p.calls('import_content')[0].args.kind, 'pdf');
  await sleep(300);
  equal(status(p), '', 'pas de bilan sous une autre rubrique');
  await p.section('pdf');
  ok(p.row('x.pdf'), 'ajouté');
});

// ─── LISTES ─────────────────────────────────────────────────────────────────

check('listes : vides', { query: 'lang=fr&empty', setup: (w, h) => {
  const list = h.list_content; h.list_content = a => (a.kind === 'pdf' || a.kind === 'images' ? [] : list(a));
} }, async p => {
  await p.section('songbooks');
  ok(p.text('settingsContentList').includes('Aucun recueil ajouté.'), 'recueils');
  await p.section('bibles');
  ok(p.text('settingsContentList').includes('Aucune Bible ajoutée.'), 'Bibles');
  await p.section('pdf');
  equal([p.text('settingsContentList'), p.$('settingsContentList').hasAttribute('data-empty')], ['Aucun élément.', true]);
});

check('listes : illisible, puis relue', async p => {
  const list = p.handlers.list_content;
  p.handlers.list_content = () => { throw 'non'; };
  await p.section('songbooks');
  equal(p.text('settingsContentList'), 'Erreur de chargement.');
  p.handlers.list_content = list;
  await p.section('songbooks');
  ok(p.row('Mon recueil'), 'relue');
});

check('listes : réponse en retard d’une autre rubrique', { setup: (w, h) => {
  const list = h.list_content;
  w.__late = deferred();
  h.list_content = async a => { if (a.kind === 'songbooks') await w.__late.promise; return list(a); };
} }, async p => {
  p.click(p.action('showSettingsSection', 'songbooks'));
  await p.section('pdf');
  p.w.__late.resolve();
  await sleep(40);
  equal(p.rows(), ['Annonces.pdf']);
});

check('listes : noms échappés', { setup: (w, h) => { h.list_content = () => [{ filename: '"<b>.pdf', label: '<img src=x onerror=alert(1)>&"\'' }]; } }, async p => {
  await p.section('pdf');
  equal(p.rows(), ['<img src=x onerror=alert(1)>&"\'']);
  equal(p.d.querySelector('[data-del-file]').dataset.delFile, '"<b>.pdf');
});

// ─── AFFICHER ───────────────────────────────────────────────────────────────

const box = (p, file) => p.d.querySelector(`[data-show-file="${file}"]`);
check('afficher : succès, échec', async p => {
  await p.section('songbooks');
  equal([box(p, 'songbook-hec.json').checked, box(p, 'songbook-ref.json').checked], [true, false]);
  box(p, 'songbook-hec.json').click();
  await sleep(20);
  equal(p.calls('set_content_visible').at(-1).args, { filename: 'songbook-hec.json', visible: false });
  p.w.__fixtureFail.visible = true;
  box(p, 'songbook-ref.json').click();
  await sleep(20);
  equal([box(p, 'songbook-ref.json').checked, status(p)], [false, 'Erreur : Écriture : permission refusée']);
});

check('afficher : clics rapides, dernier choix enregistré ou case rétablie', async p => {
  await p.section('songbooks');
  let saved = true;
  let fail = false;
  const slow = [60, 10, 30];
  p.handlers.set_content_visible = async ({ visible }) => {
    await sleep(slow.shift() ?? 5);
    if (fail) throw 'refus';
    saved = visible;
    return null;
  };
  const b = box(p, 'songbook-hec.json');
  b.click(); b.click(); b.click();
  await sleep(200);
  equal(b.checked, saved, 'case conforme au fichier');
  fail = true;
  slow.push(10, 20);
  b.click(); b.click();
  await sleep(100);
  equal(b.checked, saved, 'case conforme après échecs');
});

// ─── SUPPRIMER ──────────────────────────────────────────────────────────────

const askDelete = (p, label) => {
  p.click(p.row(label).querySelector('.content-mgr-del'));
  return { row: p.row(label), input: p.row(label).querySelector('.content-mgr-confirm-input'), confirm: p.row(label).querySelector('.content-mgr-confirm-del') };
};
check('supprimer : mot à taper, annulation', async p => {
  await p.section('songbooks');
  let ask = askDelete(p, 'Mon recueil');
  equal([ask.confirm.disabled, p.d.activeElement === ask.input], [true, true]);
  for (const [word, enabled] of [['SUPPRIME', false], ['supprimer', true], [' SUPPRIMER ', true], ['DELETE', false], ['', false]]) {
    p.type(ask.input, word);
    equal(!ask.confirm.disabled, enabled, `« ${word} »`);
  }
  p.key('Enter');
  equal(p.calls('delete_content').length, 0);
  p.key('Escape');
  await until(() => !p.d.querySelector('.content-mgr-confirm'));
  equal(p.$('settingsModal').hidden, false, 'Échap annule seulement la suppression');
  await sleep(20);
  ok(p.d.activeElement.matches('[data-del-file="songbook-mr.json"]'), 'focus rendu à Supprimer, pas à ' + p.focused());
  ask = askDelete(p, 'Mon recueil');
  p.click(ask.row.querySelector('.content-mgr-cancel'));
  await until(() => !p.d.querySelector('.content-mgr-confirm'));
  await sleep(20);
  ok(p.d.activeElement.matches('[data-del-file="songbook-mr.json"]'), 'focus après Annuler, pas ' + p.focused());
});

check('supprimer : succès, focus dans la modale', async p => {
  await p.section('bibles');
  const ask = askDelete(p, 'Martin');
  p.type(ask.input, 'SUPPRIMER');
  p.click(ask.confirm);
  await until(() => !p.row('Martin'));
  await sleep(20);
  equal(status(p), '');
  ok(p.$('settingsModal').contains(p.d.activeElement), 'focus dans la modale, pas sur ' + p.focused());
});

// Renommer et supprimer ne concernent que les recueils personnels, jamais publiés.
check('synchro : remplacer un recueil le publie, pas le renommer ni le supprimer', async p => {
  p.ev('_syncEnabled = true');
  p.handlers.sync_push = () => ({ changed: true });
  const remove = async (kind, name) => {
    await p.section(kind);
    const ask = askDelete(p, name);
    p.type(ask.input, 'SUPPRIMER');
    p.click(ask.confirm);
    await until(() => !p.row(name));
  };
  await openAdd(p, 'songbooks');
  await p.pick('/a/mr.vsongs');
  p.click(p.$('importBtn'));
  await until(() => !p.$('replaceModal').hidden);
  p.click(p.action('confirmReplace'));
  await until(() => status(p));
  await sleep(3200);
  equal(p.calls('sync_push').length, 1, 'recueil remplacé');
  p.ev("applyContentChange('songbooks', { from: 'MR', to: 'NC' })");
  await remove('songbooks', 'MR');
  await sleep(3200);
  equal(p.calls('sync_push').length, 1, 'recueil renommé ou supprimé');
});

check('supprimer : double clic et Entrée répétée, un seul appel', { query: 'lang=fr&many' }, async p => {
  await p.section('pdf');
  const remove = p.handlers.delete_content;
  p.handlers.delete_content = async args => { await sleep(30); return remove(args); };
  const ask = askDelete(p, 'Annonces 3.pdf');
  p.type(ask.input, 'supprimer');
  p.key('Enter'); p.key('Enter');
  p.click(ask.confirm); p.click(ask.confirm);
  await sleep(150);
  equal(p.calls('delete_content').length, 1);
  equal([p.rows().length, status(p)], [29, '']);
});

check('supprimer : échec, nouvel essai possible', async p => {
  await p.section('pdf');
  const remove = p.handlers.delete_content;
  p.handlers.delete_content = () => { throw 'fichier verrouillé'; };
  const ask = askDelete(p, 'Annonces.pdf');
  p.type(ask.input, 'supprimer');
  p.click(ask.confirm);
  await until(() => status(p));
  equal(status(p), 'Échec de la suppression : fichier verrouillé');
  p.handlers.delete_content = remove;
  p.click(p.d.querySelector('.content-mgr-confirm-del'));
  await until(() => p.text('settingsContentList') === 'Aucun élément.');
  equal(status(p), '');
});

check('supprimer : mot en anglais', { query: 'lang=en' }, async p => {
  await p.section('pdf');
  const ask = askDelete(p, 'Annonces.pdf');
  p.type(ask.input, 'delete');
  equal(ask.confirm.disabled, false);
});

// ─── MODIFIER ───────────────────────────────────────────────────────────────

const openEdit = (p, label) => p.click(p.row(label).querySelector('.content-mgr-edit'));
check('modifier : succès et focus', async p => {
  await p.section('songbooks');
  openEdit(p, 'Mon recueil');
  equal([p.text('editTitle'), p.$('editName').value, p.$('editCode').value, p.$('editSaveBtn').disabled, p.focused()],
    ['Modifier le recueil', 'Mon recueil', 'MR', true, 'editName']);
  p.type('editName', ' Nos chants ');
  p.type('editCode', 'NC');
  p.key('Enter'); p.key('Enter');
  p.w.saveContentEdit();
  equal(p.text('editSaveBtn'), 'Enregistrement…');
  p.key('Escape');
  p.click(p.$('editModal'));
  equal(p.$('editModal').hidden, false, 'fermeture refusée pendant l’enregistrement');
  await until(() => status(p));
  equal(status(p), 'Recueil modifié.');
  equal(p.calls('rename_content').map(c => c.args), [{ kind: 'songbooks', filename: 'songbook-mr.json', name: 'Nos chants', code: 'NC' }]);
  ok(p.d.activeElement.matches('[data-edit-file="songbook-nc.json"]'), 'focus sur la ligne, pas ' + p.focused());
});

check('modifier : conflits, casse, invalides', async p => {
  await p.section('bibles');
  openEdit(p, 'Martin');
  equal(p.text('editTitle'), 'Modifier la Bible');
  const say = (name, code) => { p.type('editName', name); p.type('editCode', code); return [p.text('editError'), p.$('editSaveBtn').disabled]; };
  equal(say('Martin', 'lsg'), ['Une Bible porte déjà le code LSG.', true]);
  equal(say('LOUIS segond 1910', 'MAR'), ['Une Bible porte déjà le nom « LOUIS segond 1910 ».', true]);
  equal(say('Martin', '--'), ['Le code doit contenir au moins une lettre ou un chiffre sans accent.', true]);
  equal(say('', 'MAR'), ['', true]);
  equal(say(' Martin ', 'MAR'), ['', true], 'inchangé');
  equal(say('Martin', 'mar'), ['', false], 'casse seule');
});

check('modifier : échec, annulation', async p => {
  p.w.__fixtureFail.rename = true;
  await p.section('songbooks');
  openEdit(p, 'Mon recueil');
  p.type('editName', 'Autre');
  p.click(p.$('editSaveBtn'));
  await until(() => p.text('editStatus'));
  equal([p.text('editStatus'), p.$('editName').value, p.$('editSaveBtn').disabled], ['Échec de la modification : Écriture : permission refusée', 'Autre', false]);
  ok(p.$('editModal').contains(p.d.activeElement), 'focus dans la boîte');
  p.type('editName', 'Autre 2');
  equal(p.text('editStatus'), '');
  p.key('Escape');
  ok(p.d.activeElement.matches('[data-edit-file="songbook-mr.json"]'), 'focus rendu');
  ok(p.row('Mon recueil'), 'inchangé');
  openEdit(p, 'Mon recueil');
  equal([p.$('editName').value, p.text('editStatus')], ['Mon recueil', '']);
});

// ─── EXPORTER ───────────────────────────────────────────────────────────────

const exportBtn = (p, label) => p.row(label).querySelector('.content-mgr-export');
const menuItems = p => [...p.d.querySelectorAll('.pop-menu-item')];
for (const [kind, label, index, cmd, path, done] of [
  ['songbooks', 'Mon recueil', 0, 'export_content', 'MR - Mon recueil.vsongs', 'Fichier exporté au format Verso.'],
  ['songbooks', 'Mon recueil', 1, 'export_openlyrics', 'MR - Mon recueil (OpenLyrics).zip', '412 chants exportés.'],
  ['bibles', 'Martin', 0, 'export_content', 'Martin.vbible', 'Fichier exporté au format Verso.'],
  ['bibles', 'Martin', 1, 'export_zefania', 'Martin (Zefania).xml', 'Fichier exporté au format Zefania XML.'],
]) {
  check(`exporter : ${path}`, async p => {
    await p.section(kind);
    const btn = exportBtn(p, label);
    p.click(btn);
    equal(btn.getAttribute('aria-expanded'), 'true');
    p.click(menuItems(p)[index]);
    await until(() => btn.disabled);
    equal(btn.textContent.trim(), 'Export en cours…');
    p.click(btn);
    equal(menuItems(p).length, 0, 'inactif pendant l’export');
    await until(() => status(p));
    equal([status(p), btn.disabled, btn.textContent.trim(), btn === p.d.activeElement], [done, false, 'Exporter', true]);
    equal(p.calls('dialog.save')[0].args.defaultPath, path);
    equal(p.calls(cmd).length, 1);
  });
}

check('exporter : annulation, échec, un chant, nom interdit', { setup: (w, h) => {
  const list = h.list_content;
  h.list_content = a => list(a).map(it => (it.code === 'MR' ? { ...it, label: 'A/B: "C"?' } : it));
} }, async p => {
  await p.section('songbooks');
  const btn = exportBtn(p, 'A/B');
  const save = p.w.__TAURI__.dialog.save;
  p.w.__TAURI__.dialog.save = async () => null;
  p.click(btn); p.click(menuItems(p)[0]);
  await sleep(20);
  equal([p.calls('export_content').length, btn.disabled, status(p)], [0, false, '']);
  p.w.__TAURI__.dialog.save = save;
  p.w.__fixtureFail.export = true;
  p.click(btn); p.click(menuItems(p)[0]);
  await until(() => status(p));
  equal(status(p), "Échec de l'export : Écriture : impossible d'écrire dans ce dossier");
  ok(!/[\\/:*?"<>|]/.test(p.calls('dialog.save').at(-1).args.defaultPath), 'nom de fichier : ' + p.calls('dialog.save').at(-1).args.defaultPath);
  p.handlers.export_openlyrics = () => 1;
  p.click(btn); p.click(menuItems(p)[1]);
  await until(() => status(p) === '1 chant exporté.');
});

check('exporter : rubrique changée pendant l’export', async p => {
  await p.section('songbooks');
  p.click(exportBtn(p, 'Mon recueil')); p.click(menuItems(p)[0]);
  await until(() => p.calls('export_content').length);
  await p.section('bibles');
  await sleep(350);
  equal(status(p), '');
});

check('exporter : rubrique changée pendant le choix du fichier', async p => {
  await p.section('songbooks');
  const answer = deferred();
  p.w.__TAURI__.dialog.save = () => answer.promise;
  p.click(exportBtn(p, 'Mon recueil')); p.click(menuItems(p)[0]);
  await p.section('bibles');
  answer.resolve('/a/x.vsongs');
  await until(() => p.calls('export_content').length);
  equal(p.calls('export_content')[0].args.kind, 'songbooks');
});
