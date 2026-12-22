/** Cambios de estado que requieren guardar y repintar. */
import { state } from "./state.js";
import { notify } from "../components/notify.js";
import { save } from "./storage.js";
import { render } from "../views/render.js";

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
