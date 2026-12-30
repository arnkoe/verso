import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const run = load(['utils.js']);
const find = (monitors, saved) => run('findSavedMonitor(monitors, saved)', { monitors, saved });
const screen = (name, x, extra = {}) => ({ name, x, y: 0, width: 1920, height: 1080, ...extra });

test('le nom prime sur la position', () => {
  const monitors = [screen('Dell', 0), screen('Epson', -1920)];
  assert.equal(find(monitors, screen('Epson', 1920)).name, 'Epson');
  // Écran inconnu : à défaut du nom, même position et même taille.
  assert.equal(find(monitors, screen('Sony', 0)).name, 'Dell');
  assert.equal(find(monitors, screen('Sony', 500)), null);
});

test('deux écrans du même modèle : même position, sinon le plus proche', () => {
  const monitors = [screen('Epson', 1920), screen('Epson', 3840)];
  assert.equal(find(monitors, screen('Epson', 3840)).x, 3840);
  assert.equal(find(monitors, screen('Epson', 3000)).x, 3840);
});

test('un ancien nom brut se retrouve par la position', () => {
  assert.equal(find([screen('Dell', 0), screen('Epson', 1920)], screen('Monitor #42', 1920)).name, 'Epson');
});

test('aucun écran mémorisé', () => assert.equal(find([screen('Dell', 0)], null), null));
