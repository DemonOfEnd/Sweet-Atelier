/* Машина состояний 3D-подсистемы.
   IDLE → PRELOADING → LOADING → READY → ACTIVE → SUSPENDED → DISPOSED
   Плюс безопасные переходы через ERROR и повторное открытие из кэша. */

export const STATES = {
  IDLE: 'IDLE',
  PRELOADING: 'PRELOADING',
  LOADING: 'LOADING',
  READY: 'READY',
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  DISPOSED: 'DISPOSED',
  ERROR: 'ERROR'
};

const TRANSITIONS = {
  IDLE: ['PRELOADING', 'LOADING', 'ERROR'],
  PRELOADING: ['IDLE', 'LOADING', 'ERROR'],
  LOADING: ['READY', 'ERROR', 'SUSPENDED', 'DISPOSED'],
  READY: ['ACTIVE', 'SUSPENDED', 'DISPOSED', 'ERROR'],
  ACTIVE: ['SUSPENDED', 'READY', 'DISPOSED', 'ERROR'],
  SUSPENDED: ['ACTIVE', 'LOADING', 'DISPOSED', 'ERROR'],
  DISPOSED: ['LOADING', 'ERROR'],
  ERROR: ['LOADING', 'DISPOSED', 'IDLE']
};

export function canTransition(from, to) {
  return Boolean(TRANSITIONS[from] && TRANSITIONS[from].indexOf(to) !== -1);
}

export function createLifecycle(initial, onChange) {
  let state = STATES[initial || 'IDLE'];
  const history = [state];
  const listeners = [];

  function setState(next, meta) {
    if (next === state) return true;
    if (!canTransition(state, next)) {
      if (typeof onChange === 'function') onChange(state, next, meta, false);
      return false;
    }
    const prev = state;
    state = next;
    history.push(next);
    if (history.length > 60) history.shift();
    if (typeof onChange === 'function') onChange(prev, next, meta, true);
    listeners.slice().forEach((fn) => {
      try { fn(next, prev, meta); } catch (e) { /* слушатель не должен ломать FSM */ }
    });
    return true;
  }

  return {
    get state() { return state; },
    get history() { return history.slice(); },
    is(...names) { return names.indexOf(state) !== -1; },
    set: setState,
    subscribe(fn) {
      listeners.push(fn);
      return function unsubscribe() {
        const i = listeners.indexOf(fn);
        if (i !== -1) listeners.splice(i, 1);
      };
    }
  };
}
