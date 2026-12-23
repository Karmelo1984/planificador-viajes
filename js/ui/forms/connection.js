/** Creación y edición de conexiones entre dos ubicaciones. */
import { MAX_CONNECTIONS, MAX_LOCATIONS } from "../../constants/limits.js";
import { NEW } from "../../constants/forms.js";
import { message } from "../../constants/messages.js";
import * as M from "../../domain/index.js";
import { state } from "../state/state.js";
import { select } from "../components/html.js";
import { openDialog, closeDialog } from "../components/dialog.js";
import { locationFields, readLocation } from "./location.js";
import { editOption } from "./option/draft.js";
import { select as selectItem } from "../state/store.js";

const choices = () => ({
  "": "Selecciona una ubicación",
  ...Object.fromEntries(state.trip.locations.map((l) => [l.id, l.name + " · " + l.city])),
  [NEW]: "+ Crear nueva ubicación",
});

function endpoint(side, legend, value) {
  return (
    '<fieldset class="route-config"><legend>' +
    legend +
    "</legend>" +
    select(side, "Ubicación", value, choices(), "required") +
    '<div id="new-' +
    side +
    '"></div></fieldset>'
  );
}

/** Muestra u oculta el alta en línea de la ubicación de un extremo. */
export function toggleNewLocation(side, value) {
  const el = document.getElementById("new-" + side);
  if (el) el.innerHTML = value === NEW ? locationFields(side + "-", M.newLocation()) : "";
}

const existing = (fromId, toId) =>
  state.trip.connections.find((c) => c.fromId === fromId && c.toId === toId);

/**
 * Selecciona la conexión dirigida si existe; si no, abre su primera opción. Las ubicaciones
 * recién escritas (`created`) siguen siendo temporales: se guardan con la opción o se descartan.
 */
export function openConnection(fromId, toId, created = []) {
  const current = existing(fromId, toId);
  if (current && !created.length) {
    selectItem({ type: "connection", id: current.id });
    return;
  }
  selectItem(state.selection);
  editOption(M.newConnection(fromId, toId), null, created);
}

/** Errores de dominio por campo: mismo origen y destino, duplicados y conexión repetida. */
function connectionCheck(connection) {
  return (form) => {
    const errors = {},
      from = form.get("from"),
      to = form.get("to");
    if (from && from === to && from !== NEW) errors.to = message("sameLocation");
    const typed = [];
    for (const side of ["from", "to"]) {
      if (form.get(side) !== NEW) continue;
      const name = String(form.get(side + "-name") ?? "").trim(),
        city = String(form.get(side + "-city") ?? "").trim(),
        country = String(form.get(side + "-country") ?? ""),
        key = M.locationKey({ name, city, country });
      if (!name || !city || !country) continue;
      const twin = [...state.trip.locations, ...typed].find((l) => M.locationKey(l) === key);
      if (twin)
        errors[side + "-name"] = message("duplicateLocation", {
          nombre: twin.name,
          ciudad: twin.city,
        });
      typed.push({ name, city, country });
    }
    if (connection && from && to && from !== to) {
      const twin = existing(from, to);
      if (twin && twin !== connection) errors.to = message("duplicateConnection");
    }
    return errors;
  };
}

export function connectionForm(connection = null, fromId = "") {
  const fresh = !connection;
  openDialog(
    fresh ? "Nueva conexión" : "Cambiar extremos",
    endpoint("from", "Origen", connection?.fromId ?? fromId) +
      endpoint("to", "Destino", connection?.toId || ""),
    (f) => {
      const created = [],
        ids = [];
      for (const side of ["from", "to"]) {
        const value = f.get(side);
        if (value === NEW) {
          const location = readLocation(f, side + "-", M.newLocation(), [
            ...state.trip.locations,
            ...created,
          ]);
          created.push(location);
          ids.push(location.id);
        } else if (M.locationById(state.trip, value)) ids.push(value);
        else throw Error(message("endpoints"));
      }
      const [a, b] = ids;
      if (a === b) throw Error(message("sameLocation"));
      if (state.trip.locations.length + created.length > MAX_LOCATIONS)
        throw Error(message("maxLocations", { max: MAX_LOCATIONS }));
      const twin = existing(a, b);
      if (!fresh && twin && twin !== connection) throw Error(message("duplicateConnection"));
      if (fresh && !twin && state.trip.connections.length >= MAX_CONNECTIONS)
        throw Error(message("maxConnections", { max: MAX_CONNECTIONS }));
      if (!fresh) {
        state.trip.locations.push(...created);
        Object.assign(connection, { fromId: a, toId: b });
        M.syncTrip(state.trip);
        state.selection = { type: "connection", id: connection.id };
        return true;
      }
      closeDialog();
      openConnection(a, b, created);
      return false;
    },
    false,
    connectionCheck(connection),
  );
}
