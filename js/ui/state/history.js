/** Historial centralizado de deshacer y rehacer: instantáneas serializadas del viaje. */
const LIMIT = 100;

const history = { stack: [], index: -1 };

export const resetHistory = () => Object.assign(history, { stack: [], index: -1 });

/** Registra el estado tras un cambio; un cambio idéntico al actual no crea entrada. */
export function record(snapshot) {
  if (history.stack[history.index] === snapshot) return;
  history.stack.length = history.index + 1;
  history.stack.push(snapshot);
  if (history.stack.length > LIMIT) history.stack.shift();
  history.index = history.stack.length - 1;
}

export const canStep = (delta) => !!history.stack[history.index + delta];

/** Desplaza el puntero y devuelve la instantánea a restaurar, o null si no hay más. */
export function step(delta) {
  if (!canStep(delta)) return null;
  history.index += delta;
  return history.stack[history.index];
}
