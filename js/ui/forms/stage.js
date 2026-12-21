/** Formulario de conexión. */
import * as M from "../../domain/index.js";
import { state } from "../state/state.js";
import { notify } from "../components/notify.js";
import { countrySelect, field, grid, required } from "../components/html.js";
import { openDialog } from "../components/dialog.js";
import { editTrip } from "./trip.js";

export function editStage(s = null) {
  if (!s && !M.routeReady(state.trip.route)) {
    notify("Configura el viaje antes de añadir conexiones.");
    editTrip();
    return;
  }
  const fresh = !s,
    uncovered = M.coverage(state.trip).legs.find((l) => !l.covered),
    suggestion = uncovered?.suggestions?.[0],
    first = M.requiredStops(state.trip.route)[0],
    next = M.requiredStops(state.trip.route)[1];
  const from = suggestion?.from || uncovered?.from || first,
    to = suggestion?.to || uncovered?.to || next;
  const sn =
    s || M.newStage(from?.city || "", to?.city || "", from?.country || "", to?.country || "");
  openDialog(
    fresh ? "Nueva conexión" : "Editar conexión",
    '<fieldset class="route-config"><legend>Origen</legend>' +
      grid(
        field("origin", "Ciudad", sn.origin, "text", required),
        countrySelect("originCountry", "País", sn.originCountry),
      ) +
      "</fieldset>" +
      '<fieldset class="route-config"><legend>Destino</legend>' +
      grid(
        field("destination", "Ciudad", sn.destination, "text", required),
        countrySelect("destinationCountry", "País", sn.destinationCountry),
      ) +
      "</fieldset>" +
      '<p class="subtle">Usa el origen y el destino final de la oferta que compras. No registres sus escalas internas como conexiones independientes.</p>',
    (f) => {
      const origin = String(f.get("origin") || "").trim(),
        destination = String(f.get("destination") || "").trim(),
        originCountry = f.get("originCountry") || sn.originCountry,
        destinationCountry = f.get("destinationCountry") || sn.destinationCountry;
      if (
        !origin ||
        !destination ||
        !M.knownCountry(originCountry) ||
        !M.knownCountry(destinationCountry)
      )
        throw Error("Introduce ciudad y país en ambos extremos.");
      const a = M.nodeKey(origin, originCountry),
        b = M.nodeKey(destination, destinationCountry);
      if (a === b)
        throw Error(
          "Una conexión entre ciudades requiere extremos distintos. Añade desplazamientos urbanos dentro de la opción de transporte.",
        );
      if (
        state.trip.stages.some(
          (x) =>
            x.id !== sn.id &&
            M.nodeKey(x.origin, x.originCountry) === a &&
            M.nodeKey(x.destination, x.destinationCountry) === b,
        )
      )
        throw Error("Ya existe esa conexión. Añade una nueva opción de transporte en ella.");
      if (fresh && state.trip.stages.length >= 50) throw Error("Máximo 50 conexiones.");
      if (
        !fresh &&
        sn.options.length &&
        (M.nodeKey(sn.origin, sn.originCountry) !== a ||
          M.nodeKey(sn.destination, sn.destinationCountry) !== b)
      ) {
        if (
          !confirm(
            "La conexión tiene opciones guardadas. Se conservarán sus ciudades, horarios y precios; revisa si siguen cubriendo los nuevos extremos. ¿Continuar?",
          )
        )
          return false;
      }
      Object.assign(sn, { origin, destination, originCountry, destinationCountry });
      if (fresh) state.trip.stages.push(sn);
      state.trip.selectedId = sn.id;
      state.view = "plan";
      return true;
    },
  );
}
