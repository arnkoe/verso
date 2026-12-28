/**
 * modals.js - pile des modales de la fenêtre opérateur : focus, Tab, Échap et
 * clic sur le voile.
 *
 * Chargé après utils.js et avant les scripts qui ouvrent des modales : ses
 * écouteurs doivent passer avant les leurs.
 */

// Modales ouvertes, la plus haute en dernier : { modal, close, opener }. `close`
// est la fonction appelée par Échap et par un clic sur le voile ; elle peut
// refuser (ajout en cours), et reçoit 'outside' quand l'utilisateur ne l'a pas
// demandé sur la modale elle-même (voile, autre modale). `opener` est l'élément à
// qui la fermeture rend le focus : le bouton cliqué, retenu par runAction() car sur
// macOS un clic ne donne pas le focus à un bouton, sinon l'élément qui l'avait à
// l'ouverture.
const _modalStack = [];
let _actionTrigger = null;

/** Exécute l'action d'un clic en retenant le bouton `el` qui l'a déclenchée. */
function runAction(el, run) {
  _actionTrigger = el;
  try { run(); }
  finally { _actionTrigger = null; }
}

/** Vrai tant qu'une modale est ouverte : les raccourcis de l'opérateur sont inactifs. */
function modalOpen() {
  return _modalStack.length > 0;
}

function _topModal() {
  return _modalStack[_modalStack.length - 1];
}

// Une seule modale porte `aria-modal` : avec deux à la fois, même si l'une est
// refermée, WebKit vide l'arbre d'accessibilité de la page. Il ignore aussi
// l'attribut posé sur une modale encore masquée : l'afficher d'abord.
function _markTopModal() {
  for (const m of _modalStack) m.modal.setAttribute('aria-modal', String(m === _topModal()));
}

function _openModal(modal, focusEl, close, opener = _actionTrigger || document.activeElement) {
  if (!_modalStack.some(m => m.modal === modal)) _modalStack.push({ modal, close, opener });
  modal.hidden = false;
  _markTopModal();
  focusEl?.focus();
}

function _closeModal(modal) {
  const i = _modalStack.findIndex(m => m.modal === modal);
  if (i < 0) return;
  const top = i === _modalStack.length - 1;
  const [{ opener }] = _modalStack.splice(i, 1);
  // Un champ masqué peut rester l'élément actif, et capter alors les touches.
  if (modal.contains(document.activeElement)) document.activeElement.blur();
  modal.hidden = true;
  modal.setAttribute('aria-modal', 'false');
  _markTopModal();
  if (top) opener?.focus();
}

/** Réglages et À propos ne se superposent pas : ferme celle qui est ouverte pour
 *  laisser la place à l'autre. Faux si une boîte attend une réponse. */
function _makeRoomForModal() {
  // Le choix de l'écran, au lancement d'une projection, attend sa réponse.
  if (_modalStack.length > 1 || document.querySelector('.screen-modal-overlay')) return false;
  _topModal()?.close('outside');
  return !modalOpen();
}

const _MODAL_CONTROLS = 'button, input, textarea, select, a[href]';

// Un bouton désactivé pendant l'attente, ou un champ qui vient d'être masqué,
// perd le focus : on le remet dans la modale.
function _restoreModalFocus(modal, el) {
  const active = document.activeElement;
  const kept = modal.contains(active) && active.matches(_MODAL_CONTROLS) && active.getClientRects().length;
  if (!modal.hidden && !kept) el.focus();
}

// Tab et Maj+Tab bouclent dans la modale la plus haute. Tout le parcours est
// géré ici : sur macOS, Tab saute les boutons par défaut.
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  const modal = _topModal()?.modal;
  if (!modal) return;
  e.preventDefault();
  const items = [...modal.querySelectorAll(_MODAL_CONTROLS)]
    .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
  items[next].focus();
});

// Échap ferme la modale la plus haute, et elle seule.
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !modalOpen()) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  _topModal().close();
});

// Ne ferme une modale que si le clic a commencé ET fini sur le fond : un
// glisser depuis l'intérieur (sélection de texte…) relâché dehors ne compte pas.
let _backdropPressTarget = null;
document.addEventListener('mousedown', e => { _backdropPressTarget = e.target; }, true);
document.addEventListener('click', e => {
  const top = _topModal();
  if (top && e.target === top.modal && e.target === _backdropPressTarget) top.close('outside');
});
