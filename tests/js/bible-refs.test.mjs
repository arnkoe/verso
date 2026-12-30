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

test('un livre à plusieurs mots, avec apostrophe ou abrégé avec un point', () => {
  assert.deepEqual(resolve('cantique des cantiques 2'), { book: 'Cantique des Cantiques', chapter: 2 });
  assert.deepEqual(resolve('Cantique des 2:3'), { book: 'Cantique des Cantiques', chapter: 2 });
  assert.deepEqual(resolve('l’ecclésiaste 3'), { book: "L'Ecclésiaste", chapter: 3 });
  assert.deepEqual(resolve('gen. 3'), { book: 'Genèse', chapter: 3 });
  assert.deepEqual(resolve('1 jean. 3'), { book: '1 Jean', chapter: 3 });
});

test('le verset est ignoré, quelle que soit la ponctuation', () => {
  const rest = [':', ': ', ' : 16', '.16', ',16', ' 16', ':16–18', ':16 - 18', ':16,18', '-4', ':16;18'];
  for (const end of rest) {
    assert.deepEqual(resolve(`jean 3${end}`), { book: 'Jean', chapter: 3 }, end);
    assert.equal(run('chapterOnly(q)', { q: `3${end}` }), 3, end);
  }
  assert.equal(run('chapterOnly(q)', { q: 'jean 3' }), null);
  assert.equal(run('chapterOnly(q)', { q: '1 jean' }), null);
  assert.equal(resolve('jean 3 abc'), null);
  for (const q of ['3', '1 3', '. 3', '!!! 3', '']) assert.equal(resolve(q), null, q);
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

test('ligatures, apostrophes et ponctuation ne comptent pas dans une recherche', () => {
  const key = s => run('searchKey(s)', { s });
  assert.equal(key('Ô Cœur, Ægypte !'), 'ocoeuraegypte');
  for (const s of ["l'ami", 'l’ami', 'l ami', 'lami', 'L‘AMI']) assert.equal(key(s), 'lami', s);
  assert.equal(key('<b>« … »</b>'), 'bb');
  assert.deepEqual(run('findBooks(books, needle)', { books, needle: ' !' }), []);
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
