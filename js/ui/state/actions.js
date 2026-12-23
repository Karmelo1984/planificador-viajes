import { ask } from "../components/confirm.js";
/** Acciones sobre el viaje: duplicar y eliminar. */
import { MAX_OPTIONS_PER_CONNECTION } from "../../constants/limits.js";
import { count } from "../utils/format.js";
import { notify } from "../components/notify.js";
import * as M from "../../domain/index.js";
import { state } from "./state.js";
import { changed } from "./store.js";

/**
 * Elimina un elemento tras confirmarlo. Si borra opciones que forman parte de ofertas
 * comerciales, avisa y elimina también esas ofertas: nunca quedan referencias huérfanas.
 */
export async function remove(array, id, message, optionIds = []) {
  const offers = M.offersTouching(state.trip, optionIds),
    warning = offers.length
      ? "\n\n" +
        count(
          offers.length,
          "oferta comercial vinculada se eliminará",
          "ofertas comerciales vinculadas se eliminarán",
        ) +
        " también; las demás opciones que incluía se conservan."
      : "";
  if (await ask(message + warning, "Eliminar")) {
    const index = array.findIndex((x) => x.id === id);
    if (index >= 0) array.splice(index, 1);
    M.dropOffers(state.trip, optionIds);
    changed("Eliminado.");
  }
}

export function duplicateOption(connection, o) {
  if (M.optionRangeError(o, state.trip.route)) {
    notify("Corrige las fechas de la opción antes de duplicarla.");
    return;
  }
  if (connection.options.length >= MAX_OPTIONS_PER_CONNECTION) {
    notify("Máximo 200 opciones por conexión.");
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
  connection.options.push(copy);
  state.selection = { type: "connection", id: connection.id, optionId: copy.id };
  changed("Opción duplicada.");
}
