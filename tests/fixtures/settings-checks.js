// Contrôles automatiques des Réglages, des modales, du signalement et des mises à
// jour : settings-checks.html. Résultats dans window.__results.

const cases = [];
const check = (name, options, run) => cases.push({ name, ...(run ? { ...options, run } : { run: options }) });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(test, what = String(test)) {
  for (let i = 0; i < 600; i++) {
    const value = await test();
    if (value) return value;
    await sleep(20);
  }
  throw new Error('attendu : ' + what);
}
function equal(actual, expected, what = '') {
  const [a, b] = [actual, expected].map(v => JSON.stringify(v));
  if (a !== b) throw new Error(`${what} : ${a} au lieu de ${b}`);
}
const ok = (value, what) => { if (!value) throw new Error(what); };
/** Promesse résolue de l'extérieur, pour faire attendre un appel simulé. */
function deferred() {
  const d = {};
  d.promise = new Promise((resolve, reject) => Object.assign(d, { resolve, reject }));
  return d;
}

// Page chargée dans le cadre, avec de quoi y agir.
async function open({ query = 'lang=fr', setup, storage = {}, width = 1280, height = 820, page = 'operator-settings.html' } = {}) {
  const frame = document.getElementById('frame');
  frame.style.width = width + 'px';
  frame.style.height = height + 'px';
  frame.src = 'about:blank';
  await new Promise(resolve => { frame.onload = resolve; });
  localStorage.clear();
  for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
  const errors = [];
  let win;
  window.__fixtureSetup = w => {
    win = w;
    w.addEventListener('error', e => errors.push(e.message));
    w.addEventListener('unhandledrejection', e => errors.push('rejet : ' + (e.reason?.message || e.reason)));
    w.alert = message => errors.push('alert : ' + message);
    setup?.(w, w.__fixtureHandlers);
  };
  frame.src = `${page}?${query}`;
  await until(() => win && win.document.readyState === 'complete'
    && (page !== 'operator-settings.html' || (typeof win.checkUpdate === 'function' && win.eval('typeof _settingsReady') === 'object')), 'page prête');
  await sleep(30);
  const d = win.document;
  const $ = id => d.getElementById(id);
  const p = {
    w: win, d, $, errors, handlers: win.__fixtureHandlers,
    ev: code => win.eval(code),
    text: id => $(id).textContent.trim(),
    // Réglages enregistrés, sans la langue recopiée au lancement (settings.json vide).
    saved: () => p.calls('save_settings').map(c => c.args.changes).slice(1),
    calls: cmd => win.__fixtureCalls.filter(c => c.cmd === cmd),
    emit: (name, payload) => win.__TAURI__.event.emit(name, payload),
    action: (name, arg) => [...d.querySelectorAll(`[data-action="${name}"]`)]
      .find(el => (arg === undefined || el.dataset.arg === arg) && el.getClientRects().length),
    // Clic de souris. Comme WebKit sur macOS, il ne donne pas le focus au bouton.
    click(el, press = el) {
      ok(el, 'élément à cliquer introuvable');
      press.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new win.MouseEvent('mouseup', { bubbles: true }));
      if (!el.disabled) el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    },
    key(key, options = {}) {
      const target = d.activeElement || d.body;
      const event = new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
      target.dispatchEvent(event);
      return event;
    },
    type(id, value) {
      const el = typeof id === 'string' ? $(id) : id;
      el.value = value;
      el.dispatchEvent(new win.Event('input', { bubbles: true }));
    },
    choose(id, value) {
      $(id).value = value;
      $(id).dispatchEvent(new win.Event('change', { bubbles: true }));
    },
    focused: () => d.activeElement?.id || d.activeElement?.className || d.activeElement?.tagName,
    // Rubrique affichée, liste chargée.
    async section(name) {
      p.click(p.action('showSettingsSection', name));
      if (['songbooks', 'bibles', 'pdf', 'images'].includes(name)) {
        await until(() => d.querySelector('.content-mgr-item, .content-mgr-empty') && !p.text('settingsContentList').includes('Chargement'));
      }
      await sleep(10);
    },
    row: label => [...d.querySelectorAll('.content-mgr-item')].find(r => r.textContent.includes(label)),
    rows: () => [...d.querySelectorAll('.content-mgr-name')].map(e => e.textContent),
    // Boîte d'ajout avec ces fichiers choisis.
    async pick(...paths) {
      win.__fixturePick = paths;
      win.__fixtureBiblePick = paths[0];
      p.click($('importPickBtn'));
      await sleep(10);
      await until(() => !$('importPickBtn').disabled);
      await sleep(40);
    },
    file: (name, size = 10, type = '') => new win.File([new Uint8Array(size)], name, { type }),
  };
  return p;
}

async function runAll() {
  // Le navigateur ne doit pas resservir d'anciens scripts.
  const html = await (await fetch('../../src/operator.html', { cache: 'reload' })).text();
  const files = [...html.matchAll(/(?:src|href)="(assets\/(?:js|css)\/[^"]+)"/g)].map(m => '../../src/' + m[1]);
  await Promise.all([...files, 'operator-song-stub.js', 'settings-stub.js', 'operator-settings.html', 'utility.html', '../../src/utility.html', '../../src/assets/js/utility.js']
    .map(f => fetch(f, { cache: 'reload' })));

  const only = new URLSearchParams(location.search).get('only');
  const list = cases.filter(c => !only || c.name.toLowerCase().includes(only.toLowerCase()));
  const results = [];
  for (const c of list) {
    let error = '';
    let page;
    try {
      page = await open(c);
      await c.run(page);
      if (page.errors.length && !c.errors) error = 'erreurs de page : ' + page.errors.join(' | ');
    } catch (e) {
      error = e.message + (page?.errors.length ? ' [page : ' + page.errors.join(' | ') + ']' : '');
    }
    results.push({ name: c.name, error });
    if (error) {
      const li = document.createElement('li');
      li.className = 'ko';
      li.textContent = `${c.name} - ${error}`;
      document.getElementById('failures').append(li);
    }
    document.getElementById('summary').textContent = `${results.length}/${list.length}`;
  }
  const failed = results.filter(r => r.error);
  document.getElementById('summary').textContent = `${results.length} cas, ${failed.length} échec(s)`;
  document.getElementById('frame').src = 'about:blank';
  window.__results = { total: results.length, failed, names: results.map(r => r.name) };
}

// ─── RÉGLAGES ───────────────────────────────────────────────────────────────

check('réglages : les six rubriques', async p => {
  equal(p.$('settingsModal').hidden, false, 'ouverts');
  for (const [name, title] of [['general', 'Général'], ['projection', 'Projection'], ['songbooks', 'Recueils'],
    ['bibles', 'Bibles'], ['pdf', 'PDF'], ['images', 'Images']]) {
    await p.section(name);
    equal(p.text('settingsPaneTitle'), title, 'titre');
    equal(['settingsGeneral', 'settingsProjection', 'settingsContent'].filter(id => !p.$(id).hidden).length, 1, 'volets');
    equal([...p.d.querySelectorAll('.settings-nav-item[aria-current]')].map(e => e.dataset.arg), [name], 'aria-current');
  }
});

check('réglages : ouverture sur une rubrique, valeurs inconnues', { query: 'lang=fr&closed' }, async p => {
  p.w.openSettings('bibles');
  equal(p.text('settingsPaneTitle'), 'Bibles');
  p.w.openSettings();
  equal(p.text('settingsPaneTitle'), 'Bibles', 'déjà ouverts : rubrique gardée');
  p.w.openSettings('pdf');
  equal(p.text('settingsPaneTitle'), 'PDF');
  p.w.closeSettings();
  p.w.openSettings('toString');
  equal(p.text('settingsPaneTitle'), 'Général');
});

check('réglages : langue', async p => {
  p.choose('langSelect', 'en');
  equal(p.text('settingsPaneTitle'), 'General');
  equal(p.d.documentElement.lang, 'en');
  equal(localStorage.getItem('verso.lang'), 'en');
  equal(p.saved(), [{ language: 'en' }]);
  equal(p.calls('set_menu_language').at(-1).args, { lang: 'en' });
  p.choose('langSelect', 'fr');
  equal(p.text('settingsPaneTitle'), 'Général');
});

check('réglages : thèmes', async p => {
  const seen = [];
  p.w.__TAURI__.event.listen('theme-changed', e => seen.push(e.payload));
  p.choose('operatorThemeSelect', 'dark');
  equal(p.d.documentElement.dataset.theme, 'dark');
  equal(p.d.documentElement.dataset.projectionTheme, undefined, 'indépendants');
  await sleep(10);
  await p.section('projection');
  p.choose('projectionThemeSelect', 'dark');
  equal(p.d.documentElement.dataset.projectionTheme, 'dark');
  await sleep(10);
  equal(seen, [{ name: 'operator_theme', theme: 'dark' }, { name: 'projection_theme', theme: 'dark' }]);
  equal(p.saved(), [{ operator_theme: 'dark' }, { projection_theme: 'dark' }]);
  p.choose('operatorThemeSelect', 'light');
  equal(p.d.documentElement.dataset.theme, undefined);
});

check('réglages : disposition et police', async p => {
  let changes = 0;
  p.w.__TAURI__.event.listen('projection-layout-changed', () => { changes++; });
  await p.section('projection');
  for (const [id, value, attr, name] of [['projectionAlignSelect', 'center', 'slideAlign', 'projection_align'],
    ['projectionValignSelect', 'center', 'slideValign', 'projection_valign'], ['projectionFontSelect', 'serif', 'slideFont', 'projection_font']]) {
    p.choose(id, value);
    equal(p.d.documentElement.dataset[attr], value);
    await sleep(10);
    equal(p.calls('save_settings').at(-1).args.changes, { [name]: value });
  }
  equal(changes, 3);
});

const STORED = { language: 'fr', operator_theme: 'dark', projection_theme: 'dark', projection_align: 'center',
  projection_valign: 'center', projection_font: 'serif' };
check('réglages : valeurs relues de settings.json', { query: 'x', setup: (w, h) => { h.get_settings = () => STORED; } }, async p => {
  equal(['langSelect', 'operatorThemeSelect', 'projectionThemeSelect', 'projectionAlignSelect', 'projectionValignSelect',
    'projectionFontSelect'].map(id => p.$(id).value), ['fr', 'dark', 'dark', 'center', 'center', 'serif']);
  equal(p.text('settingsPaneTitle'), 'Général');
  equal(p.d.documentElement.dataset.slideFont, 'serif');
  equal(p.calls('save_settings').length, 0, 'rien à compléter');
});

for (const [what, screen] of [['texte', 'abc'], ['objet vide', {}], ['tableau', []], ['nombre', 3]]) {
  check(`réglages : settings.json invalide (écran : ${what})`, {
    setup: (w, h) => { h.get_settings = () => ({ language: 'de', operator_theme: 'bleu', projection_theme: 5, projection_align: 12,
      projection_valign: ['top'], projection_font: '', projection_screen: screen, default_bible: 7 }); },
  }, async p => {
    equal(['langSelect', 'operatorThemeSelect', 'projectionThemeSelect', 'projectionAlignSelect', 'projectionValignSelect',
      'projectionFontSelect'].map(id => p.$(id).value), ['fr', 'light', 'light', 'left', 'top', 'sans']);
    await p.section('projection');
    await sleep(30);
    // Le libellé vient de _savedScreen() (projection-window.js), qui rend la valeur telle quelle.
    equal(p.$('screenSelect').value, '');
    p.choose('screenSelect', '1');
    equal(p.calls('save_settings').at(-1).args.changes.projection_screen.name, 'Projecteur', 'réparé par un nouveau choix');
  });
}

check('réglages : lecture impossible au lancement', { setup: (w, h) => { h.get_settings = () => { throw 'refus'; }; } }, async p => {
  equal(p.$('settingsModal').hidden, false);
  equal(p.$('operatorThemeSelect').value, 'light');
});

check('réglages : enregistrement impossible, sans erreur non gérée', { setup: (w, h) => { h.save_settings = () => { throw 'disque plein'; }; } }, async p => {
  p.choose('operatorThemeSelect', 'dark');
  p.choose('langSelect', 'en');
  await p.section('projection');
  p.choose('projectionFontSelect', 'serif');
  await until(() => p.$('screenSelect').options.length > 1);
  p.choose('screenSelect', '1');
  await sleep(30);
  equal(p.d.documentElement.dataset.theme, 'dark', 'appliqué pour la session');
});

check('réglages : menu natif et dossier refusés', { setup: (w, h) => {
  h.set_menu_language = () => { throw 'non'; }; h.reveal_verso_dir = () => { throw 'non'; }; h.app_version = () => { throw 'non'; };
} }, async p => {
  p.choose('langSelect', 'en');
  p.click(p.$('btnOpenVersoDir'));
  await sleep(20);
  equal(p.calls('reveal_verso_dir').length, 1);
});

const PROJECTOR = { name: 'Projecteur', x: 1920, y: 0, width: 1280, height: 720 };
const LAPTOP = { name: null, is_internal: true, is_primary: true, x: 0, y: 0, width: 1440, height: 900 };
check('écran : choix, mémorisation', async p => {
  await p.section('projection');
  await until(() => p.$('screenSelect').options.length === 3);
  equal([...p.$('screenSelect').options].map(o => o.textContent), ['Aucun écran choisi', 'Écran (principal)', 'Projecteur']);
  p.choose('screenSelect', '1');
  equal(JSON.parse(localStorage.getItem('verso.projectionMonitor')).name, 'Projecteur');
  equal(p.calls('save_settings').at(-1).args.changes.projection_screen, { ...PROJECTOR, label: 'Projecteur' });
});

check('écran : débranché puis rebranché', { setup: (w, h) => {
  h.get_settings = () => ({ language: 'fr', projection_screen: { ...PROJECTOR, label: 'Projecteur' } });
  w.__monitors = [{ name: 'Écran', x: 0, y: 0, width: 1920, height: 1080, is_primary: true }];
  h.list_monitors = () => w.__monitors;
} }, async p => {
  await p.section('projection');
  await until(() => p.$('screenSelect').options.length === 2);
  equal(p.$('screenSelect').selectedOptions[0].textContent, 'Projecteur (non connecté)');
  p.w.__monitors = [...p.w.__monitors, PROJECTOR];
  p.w.dispatchEvent(new p.w.Event('focus'));
  await until(() => p.$('screenSelect').selectedOptions[0].textContent === 'Projecteur');
  equal(p.calls('save_settings').length, 0, 'choix intact');
});

check('écran : aucun écran, menu vide', { setup: (w, h) => { h.list_monitors = () => []; } }, async p => {
  await p.section('projection');
  await until(() => p.$('screenSelect').options[0].disabled);
  p.click(p.$('screenSelect'));
  equal(p.d.querySelector('.pop-menu'), null, 'pas de menu vide');
});

check('écran : liste impossible', { setup: (w, h) => { h.list_monitors = () => { throw 'non'; }; } }, async p => {
  await p.section('projection');
  await sleep(30);
  equal(p.$('screenSelect').selectedOptions[0].textContent, 'Aucun écran choisi');
});

check('écran : libellé enregistré dans une autre langue', { query: 'lang=en', setup: (w, h) => {
  h.get_settings = () => ({ language: 'en', projection_screen: { ...LAPTOP, label: 'Écran intégré' } });
} }, async p => {
  await p.section('projection');
  await until(() => p.$('screenSelect').options.length === 3);
  equal(p.$('screenSelect').selectedOptions[0].textContent, 'Built-in display (not connected)');
});

check('écran : menu ouvert pendant la relecture', async p => {
  await p.section('projection');
  await until(() => p.$('screenSelect').options.length === 3);
  p.click(p.$('screenSelect'));
  p.w.dispatchEvent(new p.w.Event('focus'));
  await sleep(40);
  const items = [...p.d.querySelectorAll('.pop-menu-item')];
  equal(items.length, 2);
  p.click(items[1]);
  equal(p.$('screenSelect').value, '1');
  equal(p.focused(), 'screenSelect');
});
