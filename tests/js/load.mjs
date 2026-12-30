// Charge des scripts classiques de src/assets/js/ dans un même contexte, comme le
// fait une page, et renvoie de quoi y évaluer une expression. Seul ce que ces
// scripts lisent au chargement est simulé : pas de DOM.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function load(files, { lang = 'fr' } = {}) {
  const context = vm.createContext({
    localStorage: { getItem: key => (key === 'verso.lang' ? lang : null), setItem() {} },
    navigator: { platform: 'MacIntel', userAgent: '', language: lang },
  });
  for (const file of files) {
    const url = new URL(`../../src/assets/js/${file}`, import.meta.url);
    vm.runInContext(readFileSync(url, 'utf8'), context, { filename: file });
  }
  // Copie : les objets d'un autre contexte n'ont pas les mêmes prototypes.
  return (expression, args = {}) => {
    Object.assign(context, args);
    const value = vm.runInContext(expression, context);
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  };
}
