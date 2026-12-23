import { ask } from "../components/confirm.js";
/** Formulario de configuración del viaje. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, esc } from "../utils/format.js";
import { dateAttrs } from "../utils/bounds.js";
import {
  action,
  button,
  countrySelect,
  field,
  required,
  select,
  textArea,
} from "../components/html.js";
import { notify } from "../components/notify.js";
import { openDialog, refreshDialogFields } from "../components/dialog.js";
import { ROUTE_FIELDS } from "../../constants/forms.js";

export function editTrip() {
  const stops = state.trip.route.stops.length
    ? state.trip.route.stops
    : [
        { city: "", country: "" },
        { city: "", country: "" },
      ];
  state.tripDraft = {
    meta: {
      title: state.trip.title,
      travelers: state.trip.travelers,
      currency: state.trip.currency,
      notes: state.trip.notes,
      ...Object.fromEntries(ROUTE_FIELDS.map((k) => [k, state.trip.route[k]])),
    },
    stops: stops.map((s, i) => ({ ...s, key: "r" + i })),
    next: stops.length,
  };
  openDialog("Configurar viaje", tripDraftMarkup(), saveTripDraft, true);
}

export function captureTripDraft(form) {
  if (!state.tripDraft) return;
  for (const k of Object.keys(state.tripDraft.meta)) {
    const value = form.get(k);
    if (value !== null) state.tripDraft.meta[k] = value;
  }
  for (const stop of state.tripDraft.stops)
    for (const k of ["city", "country"]) {
      const value = form.get(stop.key + "-" + k);
      if (value !== null) stop[k] = value;
    }
}

/** Recorrido completo; en ida y vuelta el regreso al origen es un dato calculado. */
export function routePreview(d) {
  const cities = d.stops.map((s) => s.city).filter(Boolean);
  if (cities.length < 2) return "Indica el origen y al menos un destino.";
  return cities.join(" → ") + (d.meta.kind === "roundtrip" ? " → " + cities[0] + " (regreso)" : "");
}

/** Noches entre la fecha inicial y la final, o null si falta alguna. */
export const tripNights = (m) => M.nights(m.earliestDate, m.latestDate);

export const nightsText = (m) => {
  const n = tripNights(m);
  return n === null
    ? "Indica ambas fechas para calcular la duración."
    : "Duración: " + count(n, "noche", "noches");
};

function stopRow(d, stop, i) {
  const last = i === d.stops.length - 1;
  return (
    '<div class="route-row"><span class="route-role">' +
    (i === 0 ? "Origen" : "Destino " + i) +
    "</span>" +
    field(stop.key + "-city", "Ciudad", stop.city, "text", required) +
    countrySelect(stop.key + "-country", "País", stop.country, "required") +
    (i > 0
      ? '<span class="route-tools">' +
        (i > 1
          ? action("↑", "route-move", { key: stop.key, delta: -1 }, "aux", "Subir destino")
          : "") +
        (!last
          ? action("↓", "route-move", { key: stop.key, delta: 1 }, "aux", "Bajar destino")
          : "") +
        (d.stops.length > 2
          ? action("×", "route-remove", { key: stop.key }, "delete", "Eliminar destino")
          : "") +
        "</span>"
      : '<span class="route-tools"></span>') +
    "</div>"
  );
}

function tripDraftMarkup() {
  const d = state.tripDraft,
    m = d.meta,
    today = M.today();
  return (
    '<div class="trip-row trip-row-1">' +
    field("title", "Nombre del viaje", m.title, "text", required) +
    field(
      "travelers",
      "Número de viajeros",
      m.travelers,
      "number",
      'required min="1" max="100" step="1"',
    ) +
    select(
      "currency",
      "Moneda de comparación",
      m.currency,
      Object.fromEntries(M.CURRENCIES.map((c) => [c, c])),
    ) +
    "</div>" +
    '<div class="trip-row trip-row-2">' +
    field(
      "earliestDate",
      "Fecha inicial del viaje",
      m.earliestDate,
      "date",
      dateAttrs(today, m.latestDate),
    ) +
    field(
      "latestDate",
      "Fecha final del viaje",
      m.latestDate,
      "date",
      dateAttrs(m.earliestDate > today ? m.earliestDate : today),
    ) +
    "</div>" +
    '<p class="notice" id="trip-nights">' +
    esc(nightsText(m)) +
    "</p>" +
    '<fieldset class="route-config"><legend>Recorrido</legend>' +
    select(
      "kind",
      "Tipo de viaje",
      m.kind,
      { oneway: "Solo ida", roundtrip: "Ida y vuelta" },
      "required",
    ) +
    d.stops.map((stop, i) => stopRow(d, stop, i)).join("") +
    (m.kind === "roundtrip" && d.stops[0].city
      ? '<p class="route-return subtle" data-tip="ui.routeReturn">Regreso calculado: ' +
        esc((d.stops.at(-1).city || "último destino") + " → " + d.stops[0].city) +
        "</p>"
      : "") +
    "<div>" +
    button("+ Añadir destino", "route-add") +
    "</div>" +
    '<p class="notice" id="route-preview">' +
    esc(routePreview(d)) +
    "</p></fieldset>" +
    textArea("notes", "Notas del viaje (opcional)", m.notes)
  );
}

export function redrawTripDraft() {
  captureTripDraft(new FormData($("dialog-form")));
  $("dialog-body").innerHTML = tripDraftMarkup();
  refreshDialogFields();
  $("f-kind")?.focus?.();
}

export function refreshTripDraft(kind, ids) {
  const d = state.tripDraft;
  if (!d) return;
  captureTripDraft(new FormData($("dialog-form")));
  const i = d.stops.findIndex((x) => x.key === ids.key);
  if (kind === "route-add") {
    if (d.stops.length >= 50) {
      notify("Máximo 50 destinos.");
      return;
    }
    d.stops.push({ key: "r" + d.next++, city: "", country: "" });
  } else if (kind === "route-remove" && i > 0 && d.stops.length > 2) d.stops.splice(i, 1);
  else if (kind === "route-move" && i > 0) {
    const j = i + Number(ids.delta);
    if (j > 0 && j < d.stops.length) [d.stops[i], d.stops[j]] = [d.stops[j], d.stops[i]];
  }
  $("dialog-body").innerHTML = tripDraftMarkup();
  refreshDialogFields();
}

async function saveTripDraft(form) {
  captureTripDraft(form);
  const d = state.tripDraft,
    m = d.meta,
    title = String(m.title).trim();
  if (!title) throw Error("Introduce un nombre.");
  const stops = d.stops.map((s) => {
    const city = String(s.city).trim(),
      l = s.locationId && M.locationById(state.trip, s.locationId),
      // La ubicación concreta solo se conserva mientras ciudad y país sigan siendo los suyos.
      keep = l && l.city === city && l.country === s.country;
    return { city, country: s.country, ...(keep ? { locationId: l.id } : {}) };
  });
  if (!stops.every((s) => s.city && M.knownCountry(s.country)))
    throw Error("Selecciona ciudad y país para el origen y todos los destinos.");
  const route = {
    kind: m.kind,
    stops,
    earliestDate: String(m.earliestDate || ""),
    latestDate: String(m.latestDate || ""),
  };
  if (!M.routeReady(route))
    throw Error(
      "No repitas destinos consecutivos. En ida y vuelta no añadas el origen como último destino: la vuelta se crea automáticamente.",
    );
  const today = M.today();
  if (
    (route.earliestDate && route.earliestDate < today) ||
    (route.latestDate && route.latestDate < today)
  )
    throw Error("Las fechas del viaje no pueden estar en el pasado.");
  if (route.earliestDate && route.latestDate && route.latestDate < route.earliestDate)
    throw Error("La fecha límite de llegada no puede ser anterior a la salida.");
  if (
    m.currency !== state.trip.currency &&
    state.trip.connections.some((s) => s.options.length) &&
    !(await ask("Cambiar la moneda no convierte los importes. ¿Continuar?"))
  )
    return false;
  const candidate = {
    ...state.trip,
    title,
    route,
    travelers: Number(m.travelers),
    currency: m.currency,
    notes: String(m.notes).trim(),
    filters: {
      ...state.trip.filters,
      stays: Object.fromEntries(
        Object.entries(state.trip.filters.stays).filter(([key]) =>
          stops.some((s) => M.stayKey(s) === key),
        ),
      ),
    },
  };
  M.validateTrip(JSON.parse(JSON.stringify(candidate)));
  if (
    route.earliestDate !== state.trip.route.earliestDate ||
    route.latestDate !== state.trip.route.latestDate
  ) {
    const affected = state.trip.connections.reduce(
      (n, s) => n + s.options.filter((o) => M.optionRangeError(o, route)).length,
      0,
    );
    if (
      affected &&
      !(await ask(
        count(affected, "opción quedará", "opciones quedarán") +
          " fuera de las fechas del viaje. Se conservarán, pero no se incluirán en las combinaciones hasta corregirlas. ¿Continuar?",
      ))
    )
      return false;
  }
  state.trip = candidate;
  return true;
}
