/** Formularios de ubicación: alta, edición y borrado. */
import { MAX_LOCATIONS } from "../../constants/limits.js";
import * as M from "../../domain/index.js";
import { state } from "../state/state.js";
import { count, esc } from "../utils/format.js";
import {
  countrySelect,
  field,
  grid,
  locationName,
  required,
  select,
  textArea,
} from "../components/html.js";
import { openDialog } from "../components/dialog.js";
import { notify } from "../components/notify.js";
import { zoneOptions } from "./temporal.js";
import { message } from "../../constants/messages.js";

/** Campos de una ubicación; `prefix` permite usarlos varias veces en un mismo formulario. */
export const locationFields = (prefix, l) =>
  grid(
    field(prefix + "name", "Nombre", l.name, "text", locationName),
    select(prefix + "type", "Tipo de ubicación", l.type, M.LOCATION_TYPES),
  ) +
  grid(
    field(prefix + "city", "Ciudad", l.city, "text", required),
    countrySelect(prefix + "country", "País", l.country),
  ) +
  select(prefix + "zone", "Zona horaria", l.zone, zoneOptions(l.country, l.city), "required") +
  textArea(prefix + "notes", "Notas", l.notes);

/**
 * Valida una ubicación escrita en un formulario y devuelve su versión normalizada. `others` son
 * las ubicaciones con las que no puede coincidir: no se admiten duplicados (mismo nombre,
 * ciudad y país); dos ubicaciones distintas de una misma ciudad sí son válidas.
 */
export function normalizeLocation(location, others) {
  const text = (k) => String(location[k] ?? "").trim(),
    next = {
      ...location,
      name: text("name"),
      city: text("city"),
      country: text("country"),
      type: text("type"),
      notes: text("notes"),
      provisional: false,
    };
  if (!next.name || !next.city || !M.knownCountry(next.country))
    throw Error("Introduce nombre, ciudad y país de la ubicación.");
  const zone = M.GEO.cityZone(next.country, next.city) || text("zone");
  if (!M.GEO.zones(next.country).includes(zone)) throw Error(message("zone"));
  next.zone = zone;
  const key = M.locationKey(next),
    twin = others.find((l) => l.id !== next.id && M.locationKey(l) === key);
  if (twin) throw Error(message("duplicateLocation", { nombre: twin.name, ciudad: twin.city }));
  return next;
}

/** Lee y valida una ubicación escrita con los campos `locationFields(prefix)`. */
export function readLocation(form, prefix, base = M.newLocation(), others = state.trip.locations) {
  const raw = { ...base };
  for (const k of ["name", "city", "country", "type", "notes", "zone"])
    raw[k] = form.get(prefix + k) ?? base[k] ?? "";
  return normalizeLocation(raw, others);
}

/** Duplicados al escribir: mismo nombre, ciudad y país que otra ubicación. */
const locationCheck = (current) => (form) => {
  const raw = (k) => String(form.get(k) ?? "").trim(),
    name = raw("name"),
    city = raw("city"),
    country = raw("country"),
    twin =
      name &&
      city &&
      country &&
      state.trip.locations.find(
        (l) => l.id !== current.id && M.locationKey(l) === M.locationKey({ name, city, country }),
      );
  return twin
    ? { name: message("duplicateLocation", { nombre: twin.name, ciudad: twin.city }) }
    : {};
};

export function editLocation(location = null) {
  const fresh = !location,
    current = location || M.newLocation();
  openDialog(
    fresh ? "Nueva ubicación" : "Editar ubicación",
    locationFields("", current),
    (f) => {
      if (fresh && state.trip.locations.length >= MAX_LOCATIONS)
        throw Error("Máximo 200 ubicaciones.");
      const next = readLocation(f, "", current);
      if (fresh) state.trip.locations.push(next);
      else Object.assign(current, next);
      M.syncTrip(state.trip);
      state.selection = { type: "node", id: next.id };
      state.view = "plan";
      return true;
    },
    false,
    locationCheck(current),
  );
}

/** Muestra lo afectado y pide confirmación; un destino obligatorio exige reasignarlo antes. */
export function deleteLocation(location) {
  const { trip } = state,
    affected = trip.connections.filter((c) => c.fromId === location.id || c.toId === location.id),
    mandatory = trip.route.stops.some((s) => s.locationId === location.id),
    list = affected.length
      ? "<p>Se eliminarán estas conexiones y sus opciones:</p><ul>" +
        affected
          .map(
            (c) =>
              "<li>" +
              esc(M.locationById(trip, c.fromId).name) +
              " → " +
              esc(M.locationById(trip, c.toId).name) +
              ": " +
              esc(c.options.map((o) => o.name).join(", ") || "sin opciones") +
              "</li>",
          )
          .join("") +
        "</ul>"
      : "<p>No hay conexiones afectadas.</p>";
  const offers = M.offersTouching(
    trip,
    affected.flatMap((c) => c.options.map((o) => o.id)),
  ).length;
  const others = trip.locations.filter((l) => l.id !== location.id);
  if (mandatory && !others.length) {
    notify("Es un destino obligatorio y no hay otra ubicación a la que reasignarlo.");
    return;
  }
  openDialog(
    "Eliminar " + location.name,
    list +
      (mandatory
        ? '<p class="notice warning">Es una ubicación obligatoria de la ruta. Elige cuál la sustituye.</p>' +
          select(
            "replacement",
            "Reasignar a",
            "",
            {
              "": "Selecciona una ubicación",
              ...Object.fromEntries(others.map((l) => [l.id, l.name + " · " + l.city])),
            },
            "required",
          )
        : "") +
      "<p>" +
      count(affected.length, "conexión afectada", "conexiones afectadas") +
      (offers ? " y " + count(offers, "oferta comercial", "ofertas comerciales") : "") +
      ". Pulsa «Guardar» para confirmar la eliminación.</p>",
    (f) => {
      if (mandatory) {
        const next = M.locationById(trip, f.get("replacement"));
        if (!next || next.id === location.id) throw Error("Elige la ubicación sustituta.");
        for (const stop of trip.route.stops)
          if (stop.locationId === location.id)
            Object.assign(stop, { locationId: next.id, city: next.city, country: next.country });
        if (!M.routeReady(trip.route)) {
          for (const stop of trip.route.stops)
            if (stop.locationId === next.id)
              Object.assign(stop, {
                locationId: location.id,
                city: location.city,
                country: location.country,
              });
          throw Error("La sustitución repetiría destinos consecutivos en la ruta.");
        }
      }
      M.dropOffers(
        trip,
        affected.flatMap((c) => c.options.map((o) => o.id)),
      );
      trip.connections = trip.connections.filter((c) => !affected.includes(c));
      trip.locations = trip.locations.filter((l) => l.id !== location.id);
      delete trip.layout[location.id];
      state.selection = null;
      return true;
    },
  );
}
