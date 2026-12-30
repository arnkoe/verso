/**
 * verses.js - types de sections d'un chant, et passage des sections au texte de
 * l'éditeur et inversement.
 *
 * Fonctions pures, sans DOM ni appel Tauri : testées par tests/js/. Dépend de
 * t() (i18n.js). Chargé avant operator.js.
 */

// Types de section canoniques (stockés tels quels dans les recueils). Le choix
// est international et indépendant de la langue : l'affichage est traduit, mais
// la donnée ne l'est pas.
// `middle`, `solo` et `other` viennent d'OpenLyrics (sections m, s et o).
const VERSE_TYPES = ['verse', 'chorus', 'bridge', 'intro', 'outro', 'prechorus', 'middle', 'solo', 'other'];

// Alias acceptés en saisie -> type canonique. Insensible à la casse. Couvre les
// lettres courtes (FR + EN) et les mots entiers, sans collision : `C` est
// réservé à Chorus (jamais Couplet), le couplet/strophe s'écrit `S`, `V`,
// « strophe », « couplet » ou « verse ».
const VERSE_TYPE_ALIASES = {
  v: 'verse', s: 'verse', verse: 'verse', strophe: 'verse', couplet: 'verse',
  c: 'chorus', r: 'chorus', chorus: 'chorus', refrain: 'chorus',
  b: 'bridge', p: 'bridge', bridge: 'bridge', pont: 'bridge',
  i: 'intro', intro: 'intro', introduction: 'intro',
  o: 'outro', outro: 'outro', final: 'outro', coda: 'outro',
  pc: 'prechorus', prechorus: 'prechorus', 'pre-chorus': 'prechorus',
  'pré-refrain': 'prechorus', 'pre-refrain': 'prechorus',
  'pré-r': 'prechorus', 'pre-r': 'prechorus',
  middle: 'middle', transition: 'middle',
  solo: 'solo',
  other: 'other', autre: 'other',
};

// Normalise un type canonique : retombe sur `verse` pour toute valeur inconnue.
function canonVerseType(type) {
  return VERSE_TYPES.includes(type) ? type : 'verse';
}

// Libellé court traduit (badge dans la liste et la projection). Tiré d'une clé
// i18n dédiée par type, pour éviter les collisions d'initiales (ex. en français
// « Pont » et « Pré-refrain » commencent tous deux par P). Pour `verse`, on
// suffixe le numéro.
function verseShortLabel(type, number) {
  const canon = canonVerseType(type);
  const head = t('verse.short.' + canon);
  return canon === 'verse' && number != null ? head + number : head;
}

// Le numéro est écrit pour tous les types, même ceux dont le badge ne le montre
// pas (« R2 ») : sans lui, enregistrer le chant l'effacerait. Une ligne vide sépare
// deux sections : celle qu'un texte contiendrait est retirée, pour ne pas le couper.
function versesToText(verses) {
  return verses.map(v => verseShortLabel(v.type) + (v.number ?? '') + '\n'
    + v.text.replace(/\n(?:[^\S\n]*\n)+/g, '\n')).join('\n\n');
}

function textToVerses(text) {
  // Une ligne qui ne contient que des espaces est vide, elle aussi.
  const blocks = text.trim().split(/\n(?:[^\S\n]*\n)+/);
  // En-tête de bloc : un mot (lettres/accents/tiret) suivi d'un numéro
  // optionnel, ex. « Refrain », « Strophe 2 », « V1 », « PC ».
  const labelRe = /^([\p{L}-]+)\s*(\d*)$/u;
  const verses = [];
  let sNum = 0;
  for (const block of blocks) {
    const lines = block.trim().split('\n');
    if (!lines.length) continue;
    let type = 'verse', number = null, bodyLines = lines;
    const m = lines[0].trim().normalize('NFC').match(labelRe);
    const alias = m ? VERSE_TYPE_ALIASES[m[1].toLowerCase()] : undefined;
    if (alias) {
      type = alias;
      number = m[2] ? parseInt(m[2], 10) : null;
      bodyLines = lines.slice(1);
    }
    const txt = bodyLines.join('\n').trim();
    if (!txt) continue;
    // Sans numéro, une strophe suit la précédente, que son numéro soit saisi ou non.
    if (type === 'verse') {
      number ??= sNum + 1;
      sNum = number;
    }
    verses.push({ type, number, text: txt });
  }
  return verses;
}
