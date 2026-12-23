/** Cambios de estado que requieren guardar y repintar. */
import { state } from "./state.js";
import { notify } from "../components/notify.js";
import { save } from "./storage.js";
import { render } from "../views/render.js";
import { step } from "./history.js";
import * as M from "../../domain/index.js";

export function resetSelection() {
  state.page = 0;
  state.selectedCombination = null;
}

export function changed(message) {
  save();
  resetSelection();
  render();
  if (message) notify(message);
}

export function select(selection) {
  state.selection = selection;
  state.view = "plan";
  render();
}

/** Sustituye el viaje completo: descarta selección, foco y encuadre. */
export function replaceTrip(trip) {
  Object.assign(state, {
    trip,
    view: "plan",
    selection: null,
    focusLeg: null,
    fitPending: true,
  });
}

/** Deshace (-1) o rehace (+1) el último cambio de datos o posiciones. */
export function travel(delta) {
  const snapshot = step(delta);
  if (snapshot === null) return;
  state.trip = M.importTrip(JSON.parse(snapshot));
  save({ history: false });
  resetSelection();
  render();
}

/** Cierra el panel contextual; no toca datos ni posiciones. */
export function closePanel() {
  if (!state.selection) return;
  state.selection = null;
  render();
}
