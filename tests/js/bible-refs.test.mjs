import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const run = load(['bible-refs.js']);
const books = ['Genèse', 'Jean', '1 Jean', '2 Jean', 'Jude', 'Juges', 'Cantique des Cantiques', "L'Ecclésiaste"];
const resolve = q => run('resolveRef(q, books)', { q, books });

test('une saisie désigne un livre et un chapitre', () => {
  assert.deepEqual(resolve('genese 3'), { book: 'Genèse', chapter: 3 });
  assert.deepEqual(resolve('GEN3'), { book: 'Genèse', chapter: 3 });
  assert.deepEqual(resolve('jean 3:16'), { book: 'Jean', chapter: 3 });
  assert.deepEqual(resolve('jean 3:16-18'), { book: 'Jean', chapter: 3 });
});

test('le chiffre initial distingue les épîtres', () => {
  assert.deepEqual(resolve('1jean3'), { book: '1 Jean', chapter: 3 });
  assert.deepEqual(resolve('1 Jean 3:16'), { book: '1 Jean', chapter: 3 });
  // Épître inconnue de cette Bible : celles qui existent sont proposées.
  assert.deepEqual(resolve('3 jean 1'), { ambiguous: true, candidates: ['1 Jean', '2 Jean'], chapter: 1 });
});

test('une saisie ambiguë propose tous les livres', () => {
  assert.deepEqual(resolve('ju 2'), { ambiguous: true, candidates: ['Jude', 'Juges'], chapter: 2 });
});

test('un nom de livre seul n’est pas une référence', () => {
  assert.equal(resolve('jean'), null);
  assert.equal(resolve('inconnu 3'), null);
});

test('la recherche de livres ignore accents, espaces et forme des apostrophes', () => {
  const find = needle => run('findBooks(books, needle)', { needle, books });
  assert.deepEqual(find('GENESE'), ['Genèse']);
  assert.deepEqual(find('cantique des'), ['Cantique des Cantiques']);
  assert.deepEqual(find('l’ecclesiaste'), ["L'Ecclésiaste"]);
  // Égalité, puis début, puis contenu.
  assert.deepEqual(find('jean'), ['Jean']);
});

test('un livre se retrouve dans une autre traduction par son nom, sinon par son rang', () => {
  const bookIn = (books, name, rank, total) => run('bookIn(books, from)', { books, from: { name, rank, total } });
  assert.equal(bookIn(['Genesis', 'Exodus'], 'Exode', 1, 2), 'Exodus');
  assert.equal(bookIn(['Actes des Apôtres', 'Romains'], 'Actes', 5, 9), 'Actes des Apôtres');
  assert.equal(bookIn(['Psaume', 'Proverbes'], 'Psaumes', 0, 2), 'Psaume');
  // Nombre de livres différent : le rang ne prouve rien.
  assert.equal(bookIn(['Matthew', 'Mark'], 'Genèse', 0, 66), null);
  assert.equal(bookIn(['Genèse'], 'Tobie'), null);
});

test('un verset décalé d’un numéro est retrouvé par son texte', () => {
  const verses = [
    { verse: 1, text: 'Au chef des chantres. Psaume de David.' },
    { verse: 2, text: 'Éternel, le roi se réjouit de ta protection puissante' },
    { verse: 3, text: 'Tu lui as donné ce que désirait son cœur' },
  ];
  const match = (num, text) => run('bestVerseMatch(verses, num, text)', { verses, num, text });
  assert.equal(match(1, 'Le roi se réjouit de ta protection, Éternel'), 1);
  assert.equal(match(1, 'Rien de commun ici'), -1);
  assert.equal(match(9, 'Le roi se réjouit de ta protection, Éternel'), -1);
});
