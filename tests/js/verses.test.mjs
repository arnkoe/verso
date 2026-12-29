import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

for (const lang of ['fr', 'en']) {
  const run = load(['i18n.js', 'verses.js'], { lang });
  const roundTrip = verses => run('textToVerses(versesToText(verses))', { verses });

  test(`${lang} : chaque type de section survit à l’éditeur`, () => {
    const types = run('VERSE_TYPES');
    const plain = types.map(type => ({ type, number: type === 'verse' ? 2 : null, text: `${type}\nligne 2` }));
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
