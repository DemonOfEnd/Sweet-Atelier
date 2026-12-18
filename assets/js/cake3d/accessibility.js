/* Доступность модального просмотрщика: фокус-трап, Escape, возврат фокуса. */

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled])', 'select:not([disabled])',
  'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])'
].join(',');

export function getFocusable(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE)).filter((el) => {
    if (el.hidden) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

export function createFocusTrap(container, onEscape) {
  let active = false;
  let previous = null;

  function onKeyDown(e) {
    if (!active) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (typeof onEscape === 'function') onEscape();
      return;
    }
    if (e.key !== 'Tab') return;
    const list = getFocusable(container);
    if (!list.length) {
      e.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const current = document.activeElement;
    if (e.shiftKey) {
      if (current === first || !container.contains(current)) {
        e.preventDefault();
        last.focus();
      }
    } else if (current === last || !container.contains(current)) {
      e.preventDefault();
      first.focus();
    }
  }

  function activate(initialFocus) {
    if (active) return;
    active = true;
    previous = document.activeElement;
    document.addEventListener('keydown', onKeyDown, true);
    const target = initialFocus || getFocusable(container)[0] || container;
    if (target && typeof target.focus === 'function') {
      window.setTimeout(() => { try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); } }, 20);
    }
  }

  function deactivate() {
    if (!active) return;
    active = false;
    document.removeEventListener('keydown', onKeyDown, true);
    if (previous && typeof previous.focus === 'function') {
      const back = previous;
      window.setTimeout(() => { try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); } }, 20);
    }
    previous = null;
  }

  return { activate, deactivate, get active() { return active; } };
}
