import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

for (const lang of ['fr', 'en']) {
  const run = load(['i18n.js', 'verses.js'], { lang });
  const roundTrip = verses => run('textToVerses(versesToText(verses))', { verses });

  test(`${lang} : chaque type de section survit à l’éditeur, avec et sans numéro`, () => {
    const types = run('VERSE_TYPES');
    const numbered = types.map(type => ({ type, number: 2, text: `Texte ${type}\nligne 2` }));
    assert.deepEqual(roundTrip(numbered), numbered);
    const plain = types.filter(type => type !== 'verse').map(type => ({ type, number: null, text: type }));
    assert.deepEqual(roundTrip(plain), plain);
  });
}

test('les strophes sans en-tête sont numérotées à la suite', () => {
  const run = load(['i18n.js', 'verses.js']);
  assert.deepEqual(run('textToVerses(text)', { text: 'Un\n\nRefrain\nDeux\n\nTrois' }), [
    { type: 'verse', number: 1, text: 'Un' },
    { type: 'chorus', number: null, text: 'Deux' },
    { type: 'verse', number: 2, text: 'Trois' },
  ]);
});

test('une strophe sans numéro suit la dernière strophe numérotée', () => {
  const run = load(['i18n.js', 'verses.js']);
  const numbers = text => run('textToVerses(text)', { text }).map(v => v.number);
  assert.deepEqual(numbers('S1\nUn\n\nS2\nDeux\n\nTrois'), [1, 2, 3]);
  assert.deepEqual(numbers('S4\nQuatre\n\nR\nRefrain\n\nStrophe\nCinq'), [4, null, 5]);
  // Un bloc vide ne consomme pas de numéro.
  assert.deepEqual(numbers('S\n\nUn seul'), [1]);
});

test('une ligne d’espaces sépare deux blocs, comme une ligne vide', () => {
  const run = load(['i18n.js', 'verses.js']);
  const texts = text => run('textToVerses(text)', { text }).map(v => v.text);
  assert.deepEqual(texts('Un\n \nDeux\n\t\u00a0\n\nTrois'), ['Un', 'Deux', 'Trois']);
  assert.deepEqual(texts(' \n\n '), []);
});

test('une ligne vide dans une section ne la coupe pas en deux', () => {
  const run = load(['i18n.js', 'verses.js']);
  const verses = [{ type: 'chorus', number: null, text: 'Un\n\nDeux\n \nTrois' }, { type: 'verse', number: 2, text: 'Fin' }];
  assert.deepEqual(run('textToVerses(versesToText(verses))', { verses }),
    [{ type: 'chorus', number: null, text: 'Un\nDeux\nTrois' }, { type: 'verse', number: 2, text: 'Fin' }]);
});

test('chaque étiquette du README est reconnue', () => {
  const run = load(['i18n.js', 'verses.js']);
  const labels = {
    verse: ['S', 's', 'V', 'Strophe', 'Couplet', 'Verse', 'S 2', 'Strophe 2'], chorus: ['R', 'C', 'Refrain', 'CHORUS', 'R2'],
    bridge: ['P', 'B', 'Pont', 'Bridge'], intro: ['I', 'Intro', 'Introduction'], outro: ['O', 'Final', 'Outro', 'Coda'],
    prechorus: ['PC', 'Pré-refrain', 'Pré-R', 'Pre-chorus', 'pre-refrain', 'Pre\u0301-refrain'],
    middle: ['Transition', 'Middle'], solo: ['Solo'], other: ['Autre', 'Other'],
  };
  for (const [type, names] of Object.entries(labels)) for (const name of names) {
    const [verse] = run('textToVerses(text)', { text: `${name}\nTexte` });
    assert.deepEqual([verse.type, verse.text], [type, 'Texte'], name);
    if (/\d$/.test(name)) assert.equal(verse.number, 2, name);
  }
  // Un mot qui n'est pas une étiquette reste du texte.
  assert.deepEqual(run('textToVerses(text)', { text: 'Alléluia\nAmen' }), [{ type: 'verse', number: 1, text: 'Alléluia\nAmen' }]);
});
