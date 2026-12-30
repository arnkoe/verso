import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

// Écrans tels que `list_monitors` (monitors.rs) les renvoie : pixels de l'écran, nom
// vide si le système n'en donne pas, `is_internal` seulement sous Windows.
const run = load(['utils.js']);
const find = (monitors, saved) => run('findSavedMonitor(monitors, saved)', { monitors, saved });
const screen = (name, x, y, width, height, extra = {}) =>
  ({ name, x, y, width, height, is_primary: false, is_internal: false, ...extra });

const retina = screen('Écran Retina intégré', 0, 0, 2880, 1800, { is_primary: true });
const epson = screen('EPSON PJ', 1440, 0, 1920, 1080);

test('aucun écran, ou un seul', () => {
  assert.deepEqual(find([], epson), null);
  assert.deepEqual(find([retina], epson), null);
  assert.deepEqual(find([retina], retina), retina);
});

test('écran débranché puis rebranché ailleurs, avec une autre échelle', () => {
  assert.deepEqual(find([retina], epson), null);
  const moved = screen('EPSON PJ', -3840, 200, 3840, 2160);
  assert.deepEqual(find([retina, moved], epson), moved);
});

test('deux écrans de même nom et de même taille', () => {
  const left = screen('EPSON PJ', -1920, 0, 1920, 1080);
  assert.deepEqual(find([retina, left, epson], epson), epson);
  assert.deepEqual(find([retina, left, epson], left), left);
  assert.deepEqual(find([left, epson], screen('EPSON PJ', 1500, 0, 1280, 720)), epson);
});

test('écran sans nom : dalle intégrée, sinon même position et même taille', () => {
  const panel = screen('', 0, 0, 1920, 1080, { is_internal: true });
  const unnamed = screen('', 1920, 0, 1280, 720);
  assert.deepEqual(find([unnamed, { ...panel, x: 1280 }], panel).is_internal, true);
  assert.deepEqual(find([panel, unnamed], unnamed), unnamed);
  assert.deepEqual(find([panel, { ...unnamed, x: 1000 }], unnamed), null);
});

test("un autre écran à la place de l'ancien est accepté s'il a la même géométrie", () => {
  const sony = screen('SONY', 1440, 0, 1920, 1080);
  assert.deepEqual(find([retina, sony], epson), sony);
});
