/**
 * pop-menu.js - menu ouvert sous un bouton ou une liste déroulante des Réglages.
 */

// Menu ouvert sous un bouton (« Exporter ») ou une liste déroulante, en position
// fixe ; il s'ouvre au-dessus s'il manque de place en dessous. Fermeture : choix,
// Échap, Tab, clic ailleurs, défilement.
let _popMenu = null; // { el, trigger }

function _closePopMenu(focusTrigger) {
  if (!_popMenu) return;
  const { el, trigger } = _popMenu;
  _popMenu = null;
  el.remove();
  trigger.setAttribute('aria-expanded', 'false');
  if (focusTrigger) trigger.focus();
}

// `items` : { value, label, desc?, title?, selected? }. `choice` : une seule
// valeur est retenue, et cochée.
function _openPopMenu(trigger, { items, onPick, parent = document.body, choice = false }) {
  _closePopMenu(false);
  if (!items.length) return;
  const el = document.createElement('div');
  el.className = 'pop-menu';
  el.setAttribute('role', 'menu');
  el.innerHTML = items.map(it => `
    <button type="button" class="pop-menu-item" title="${esc(it.title || '')}"
      ${choice ? `role="menuitemradio" aria-checked="${!!it.selected}"` : 'role="menuitem"'}>
      <span class="pop-menu-label">${esc(it.label)}</span>
      ${it.desc ? `<span class="pop-menu-desc">${esc(it.desc)}</span>` : ''}
    </button>`).join('');
  parent.appendChild(el);
  const r = trigger.getBoundingClientRect();
  if (choice) el.style.minWidth = `${r.width}px`;
  const m = el.getBoundingClientRect();
  const gap = 4, edge = 8;
  let top = r.bottom + gap;
  if (top + m.height > window.innerHeight - edge) top = Math.max(edge, r.top - gap - m.height);
  const left = Math.min(Math.max(edge, r.right - m.width), window.innerWidth - m.width - edge);
  el.style.top = `${top}px`;
  el.style.left = `${left}px`;
  trigger.setAttribute('aria-expanded', 'true');
  _popMenu = { el, trigger };
  const buttons = [...el.querySelectorAll('.pop-menu-item')];
  el.addEventListener('click', e => {
    const i = buttons.indexOf(e.target.closest('.pop-menu-item'));
    if (i < 0) return;
    _closePopMenu(true);
    onPick(items[i].value);
  });
  el.addEventListener('keydown', e => {
    const i = buttons.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      buttons[(i + step + buttons.length) % buttons.length].focus();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      _closePopMenu(true);
    }
  });
  buttons[Math.max(0, items.findIndex(it => it.selected))]?.focus();
}

document.addEventListener('mousedown', e => {
  if (!_popMenu) return;
  if (_popMenu.el.contains(e.target) || _popMenu.trigger.contains(e.target)) return;
  _closePopMenu(false);
  // Ce clic ferme le menu, pas en plus la modale s'il tombe sur le voile.
  _backdropPressTarget = null;
}, true);
// Échap ferme le menu avant la modale qui le porte.
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !_popMenu) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  _closePopMenu(true);
}, true);
document.addEventListener('scroll', e => {
  if (_popMenu && !_popMenu.el.contains(e.target)) _closePopMenu(false);
}, true);
window.addEventListener('resize', () => _closePopMenu(false));

// Listes déroulantes : le <select> garde ses options, sa valeur et son événement
// `change` ; seul le menu du système est remplacé.
function _openSelectMenu(select) {
  _openPopMenu(select, {
    choice: true,
    items: [...select.options].filter(o => !o.disabled).map(o => ({
      value: o.value, label: o.textContent, title: o.title, selected: o.selected,
    })),
    onPick: value => {
      if (select.value === value) return;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    },
  });
}

// Les options ont changé pendant que le menu était ouvert (le retour du focus sur
// la fenêtre relit les écrans) : on le reconstruit.
function _refreshSelectMenu(select) {
  if (_popMenu?.trigger === select) _openSelectMenu(select);
}

document.querySelectorAll('.settings-select').forEach(select => {
  select.setAttribute('aria-haspopup', 'menu');
  select.setAttribute('aria-expanded', 'false');
  select.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (_popMenu?.trigger === select) _closePopMenu(true);
    else _openSelectMenu(select);
  });
  select.addEventListener('keydown', e => {
    if (![' ', 'Enter', 'ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) return;
    e.preventDefault();
    _openSelectMenu(select);
  });
});
