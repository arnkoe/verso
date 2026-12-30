// Traductions (i18n.js) : clés, variables, textes de repli du HTML et conventions.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { load } from './load.mjs';

const src = new URL('../../src/', import.meta.url);
const { fr, en } = load(['i18n.js'])('I18N');
const html = Object.fromEntries(['operator.html', 'utility.html', 'projection.html'].map(f => [f, readFileSync(new URL(f, src), 'utf8')]));
const scripts = readdirSync(new URL('assets/js/', src)).filter(f => f.endsWith('.js') && f !== 'i18n.js')
  .map(f => [f, readFileSync(new URL('assets/js/' + f, src), 'utf8')]);
const code = [...Object.values(html), ...scripts.map(([, text]) => text)].join('\n');
const vars = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

test('mêmes clés et mêmes variables en français et en anglais', () => {
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
  for (const key of Object.keys(fr)) {
    assert.ok(fr[key].trim() && en[key].trim(), key);
    assert.deepEqual(vars(fr[key]), vars(en[key]), key);
  }
});

test('aucune clé en double dans une langue', () => {
  const text = readFileSync(new URL('assets/js/i18n.js', src), 'utf8');
  for (const block of text.split(/^  en: \{/m)) {
    const keys = [...block.matchAll(/^    '([\w.]+)':/gm)].map(m => m[1]);
    assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
  }
});

// Clés formées à l'exécution : préfixe d'un type de contenu, suffixe du singulier…
const TYPE_KEYS = ['title', 'pick', 'formats', 'fromFile', 'codeHelp', 'codeExample', 'bothTaken', 'codeTaken', 'nameTaken', 'addedOne', 'replacedOne'];
const built = new Set([
  ...['openlyrics', 'zefania'].flatMap(p => TYPE_KEYS.map(k => `${p}.${k}`)),
  ...['settings.imported', 'settings.partialAdded', 'settings.partialRefused', 'settings.exported', 'openlyrics.imported', 'openlyrics.ignored', 'pdf.pages'].map(k => k + 'One'),
  ...['title', 'text'].flatMap(k => ['Songbook', 'Bible'].map(s => `replace.${k}${s}`)),
  'sync.ok', 'sync.error',
  ...['shift', 'enter', 'esc', 'tab', 'ctrl'].map(k => 'key.' + k),
  ...['verse', 'chorus', 'bridge', 'intro', 'outro', 'prechorus', 'middle', 'solo', 'other'].flatMap(k => ['verse.' + k, 'verse.short.' + k]),
]);

test('toutes les clés employées existent', () => {
  const used = [...code.matchAll(/\bt\(\s*'([^']+)'\s*[,)]/g), ...code.matchAll(/data-i18n(?:-[\w-]+)?="([^"]+)"/g),
    ...code.matchAll(/'((?:settings|feedback|update|import|edit|zefania|openlyrics|replace|screen|list|help)\.\w+)'/g)].map(m => m[1])
    .filter(k => !k.includes('$') && !['replace.title', 'replace.text'].includes(k)); // complétées à l'exécution
  assert.ok(used.length > 150);
  assert.deepEqual([...new Set([...used, ...built])].filter(k => !(k in fr)), []);
});

test('aucune clé inutilisée', () => {
  const literal = key => code.includes(`'${key}'`) || code.includes(`"${key}"`);
  assert.deepEqual(Object.keys(fr).filter(k => !built.has(k) && !literal(k)), []);
});

const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
test('le texte de repli du HTML est celui du français', () => {
  const wrong = [];
  for (const [file, text] of Object.entries(html)) {
    for (const [, attrs, content] of text.matchAll(/<[a-z][\w-]*((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>([^<]*)/g)) {
      const attr = name => new RegExp(`\\s${name}="([^"]*)"`).exec(attrs)?.[1];
      for (const [key, value] of [[attr('data-i18n'), content], [attr('data-i18n-title'), attr('title')],
        [attr('data-i18n-placeholder'), attr('placeholder')], [attr('data-i18n-aria-label'), attr('aria-label')]]) {
        if (key && value && decode(value) !== fr[key].trim()) wrong.push(`${file} ${key} : « ${decode(value)} » / « ${fr[key]} »`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('aucun texte du HTML sans traduction', () => {
  const ALLOWED = /^(Verso|English|Français|AKurba|©|-|\+|[A-Z]|[↑↓←→/]|.*verso@akurba\.com.*|© *)$/;
  const wrong = [];
  for (const [file, text] of Object.entries(html)) {
    const body = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|svg|title)\b[\s\S]*?<\/\1>/g, '');
    for (const [, tag, content] of body.matchAll(/<([^<>]*)>([^<]*)/g)) {
      const s = decode(content).replace(/\s+-$/, '');
      if (s && !/data-(i18n|key)/.test(tag) && !ALLOWED.test(s)) wrong.push(`${file} : ${s}`);
      for (const [, name, value] of tag.matchAll(/\s(title|placeholder|aria-label)="([^"]*)"/g)) {
        if (value && !tag.includes(`data-i18n-${name}=`)) wrong.push(`${file} ${name} : ${value}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('conventions', () => {
  for (const [lang, table] of Object.entries({ fr, en })) {
    for (const [key, text] of Object.entries(table)) {
      const where = `${lang} ${key} : ${text}`;
      assert.doesNotMatch(text, /[–—·]/, where);
      assert.doesNotMatch(text, /\bbibles?\b/, where);
      assert.doesNotMatch(text, /\.\.\.|\s{2}|\s$/, where);
      assert.doesNotMatch(text, /biblioth[eè]que Verso|Verso library|par Verso\b|by Verso\b/i, where);
      if (lang === 'fr') assert.doesNotMatch(text, /\S[:;?!»](\s|$)|«\S/, where);
      if (lang === 'en') assert.doesNotMatch(text, /[«»"]|\s[:;?!]/, where);
    }
  }
});

test('t : variables, valeur absente, clé inconnue', () => {
  const run = load(['i18n.js']);
  assert.equal(run("t('settings.importError', { err: 'a {word} $& $1' })"), "Échec de l'ajout : a {word} $& $1");
  assert.equal(run("t('settings.importError', {})"), "Échec de l'ajout : {err}");
  assert.equal(run("t('inconnue.cle')"), 'inconnue.cle');
});

test('langue enregistrée inconnue : anglais', () => {
  assert.equal(load(['i18n.js'], { lang: 'de' })('currentLang()'), 'en');
});
