/**
 * modals.js - pile des modales, partagée par la fenêtre opérateur et les
 * fenêtres utilitaires : focus, Tab, Échap et clic sur le voile.
 *
 * Chargé après utils.js, avant les scripts qui ouvrent des modales.
 */

// ─── MODALES : FOCUS ────────────────────────────────────────────────────────

// Modales ouvertes, la plus haute en dernier : { modal, opener }. `opener` est le
// bouton qui l'a ouverte, à qui la fermeture rend le focus. On retient le bouton
// cliqué (_actionTrigger) : sur macOS, un clic ne donne pas le focus à un bouton.
const _modalStack = [];
let _actionTrigger = null;

function _openModal(modal, focusEl, opener = _actionTrigger || document.activeElement) {
  if (!_modalStack.some(m => m.modal === modal)) _modalStack.push({ modal, opener });
  modal.hidden = false;
  focusEl?.focus();
}

function _closeModal(modal) {
  const i = _modalStack.findIndex(m => m.modal === modal);
  if (i < 0) return;
  const top = i === _modalStack.length - 1;
  const [{ opener }] = _modalStack.splice(i, 1);
  modal.hidden = true;
  if (top) opener?.focus();
}

// Un bouton désactivé pendant l'attente, ou un champ qui vient d'être masqué,
// perd le focus : on le remet dans la modale.
function _restoreModalFocus(modal, el) {
  const active = document.activeElement;
  if (!modal.hidden && !(modal.contains(active) && active.getClientRects().length)) el.focus();
}

// Boîte de fichiers du système (`null` si elle est annulée). Sur macOS, sa
// fermeture ne rend pas le focus au bouton `btn` qui l'a ouverte.
async function _systemDialog(open, btn) {
  try { return await open(); }
  catch (_) { return null; }
  finally { _restoreModalFocus(btn.closest('.content-modal'), btn); }
}

// Tab et Maj+Tab bouclent dans la modale la plus haute. Tout le parcours est
// géré ici : sur macOS, Tab saute les boutons par défaut.
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  const modal = _modalStack[_modalStack.length - 1]?.modal;
  if (!modal) return;
  e.preventDefault();
  const items = [...modal.querySelectorAll('button, input, textarea, select, a[href]')]
    .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
  items[next].focus();
});

// Ne ferme une modale que si le clic a commencé ET fini sur le fond : un
// glisser depuis l'intérieur (sélection de texte…) relâché dehors ne compte pas.
let _backdropPressTarget = null;
document.addEventListener('mousedown', e => { _backdropPressTarget = e.target; }, true);

document.addEventListener('click', e => {
  if (e.target !== _backdropPressTarget) return;
  if (e.target.id === 'replaceModal') closeReplaceConfirm();
  else if (e.target.id === 'olImportModal') closeOpenLyricsImport();
  else if (e.target.id === 'zefImportModal') closeBibleImport();
  else if (e.target.id === 'editModal') closeContentEdit();
  else if (e.target.id === 'feedbackModal') closeFeedback();
  else if (e.target.id === 'contentModal') closeContentManager();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (_popMenu) {
    e.preventDefault();
    e.stopImmediatePropagation();
    _closePopMenu(true);
    return;
  }
  const importModal = document.getElementById('olImportModal');
  const bibleModal = document.getElementById('zefImportModal');
  const modal = document.getElementById('contentModal');
  const feedbackModal = document.getElementById('feedbackModal');
  if (feedbackModal && !feedbackModal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeFeedback();
  } else if (_replaceConfirm) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeReplaceConfirm();
  } else if (importModal && !importModal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeOpenLyricsImport();
  } else if (bibleModal && !bibleModal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeBibleImport();
  } else if (_contentEdit) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeContentEdit();
  } else if (modal && !modal.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeContentManager();
  }
});
