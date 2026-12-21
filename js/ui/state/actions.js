/** Acciones sobre el viaje: duplicar y eliminar. */
import { MAX_OPTIONS_PER_STAGE } from "../../constants/limits.js";
import { notify } from "../components/notify.js";
import * as M from "../../domain/index.js";
import { state } from "./state.js";
import { changed } from "./store.js";

export function remove(array, id, message) {
  if (confirm(message)) {
    const index = array.findIndex((x) => x.id === id);
    if (index >= 0) array.splice(index, 1);
    if (!state.trip.stages.some((s) => s.id === state.trip.selectedId))
      state.trip.selectedId = state.trip.stages[0]?.id ?? null;
    changed("Eliminado.");
  }
}

export function duplicateOption(s, o) {
  if (M.optionRangeError(o, state.trip.route)) {
    notify("Corrige las fechas de la opción antes de duplicarla.");
    return;
  }
  if (s.options.length >= MAX_OPTIONS_PER_STAGE) {
    notify("Máximo 200 opciones por etapa.");
    return;
  }
  const copy = JSON.parse(JSON.stringify(o));
  copy.id = M.uid();
  copy.name = o.name.slice(0, 140) + " (copia)";
  copy.segments.forEach((x) => {
    x.id = M.uid();
    for (const stop of x.stops || []) {
      stop.id = M.uid();
      if (stop.hotel) stop.hotel.id = M.uid();
    }
  });
  copy.hotels.forEach((x) => (x.id = M.uid()));
  s.options.push(copy);
  changed("Opción duplicada.");
}
