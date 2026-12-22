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
  grid,
  intField,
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
        { city: "", country: "", minNights: 0 },
        { city: "", country: "", minNights: 0 },
      ];
  state.tripDraft = {
    meta: {
      title: state.trip.title,
      travelers: state.trip.travelers,
      currency: state.trip.currency,
      notes: state.trip.notes,
      ...state.trip.requirements,
      ...Object.fromEntries(
        Object.keys(M.BAGS).map((k) => ["group-" + k, state.trip.groupRequirements[k]]),
      ),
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
    for (const k of ["city", "country", "locationId", "minNights"]) {
      const value = form.get(stop.key + "-" + k);
      if (value !== null) stop[k] = value;
    }
}

export function routePreview(d) {
  const first = d.stops[0],
    last = d.stops.at(-1);
  return d.meta.kind === "roundtrip" && first.city && last.city
    ? "Vuelta automática: " + last.city + " → " + first.city
    : d.meta.kind === "oneway"
      ? "Solo ida: el viaje termina en el último destino."
      : "La vuelta se añadirá desde el último destino al origen.";
}

function tripDraftMarkup() {
  const d = state.tripDraft,
    m = d.meta,
    today = M.today();
  return (
    field("title", "Nombre del viaje", m.title, "text", required) +
    grid(
      field(
        "travelers",
        "Número de viajeros",
        m.travelers,
        "number",
        'required min="1" max="100" step="1"',
      ),
      select(
        "currency",
        "Moneda de comparación",
        m.currency,
        Object.fromEntries(M.CURRENCIES.map((c) => [c, c])),
      ),
    ) +
    '<fieldset class="route-config"><legend>Ruta obligatoria</legend>' +
    select(
      "kind",
      "Tipo de viaje",
      m.kind,
      { roundtrip: "Ida y vuelta", oneway: "Solo ida" },
      "required",
    ) +
    d.stops
      .map(
        (stop, i) =>
          '<div class="route-stop-form"><div class="route-stop-heading"><strong>' +
          (i === 0
            ? "Origen del viaje"
            : i === d.stops.length - 1
              ? "Destino final"
              : "Destino intermedio " + i) +
          '</strong><div class="actions">' +
          (i > 1
            ? action("↑", "route-move", { key: stop.key, delta: -1 }, "aux", "Subir destino")
            : "") +
          (i > 0 && i < d.stops.length - 1
            ? action("↓", "route-move", { key: stop.key, delta: 1 }, "aux", "Bajar destino")
            : "") +
          (i > 0 && d.stops.length > 2
            ? action("Eliminar", "route-remove", { key: stop.key }, "delete")
            : "") +
          "</div></div>" +
          (state.trip.locations.length
            ? select(
                stop.key + "-locationId",
                "Ubicación concreta (opcional)",
                stop.locationId || "",
                {
                  "": "Cualquiera de la ciudad",
                  ...Object.fromEntries(
                    state.trip.locations.map((l) => [l.id, l.name + " · " + l.city]),
                  ),
                },
              )
            : "") +
          stopPlace(stop) +
          // En solo ida no hay salida posterior al último destino con la que comprobarlas.
          (i > 0 && (m.kind === "roundtrip" || i < d.stops.length - 1)
            ? field(
                stop.key + "-minNights",
                "Noches mínimas antes de continuar",
                stop.minNights,
                "number",
                'required min="0" max="365" step="1"',
              )
            : "") +
          "</div>",
      )
      .join("") +
    "<div>" +
    button("+ Añadir destino obligatorio", "route-add") +
    '</div><p class="notice" id="route-preview">' +
    esc(routePreview(d)) +
    "</p></fieldset>" +
    '<fieldset class="route-config"><legend>Fechas y tiempo de conexión</legend>' +
    grid(
      field(
        "earliestDate",
        "Fecha más temprana de salida",
        m.earliestDate,
        "date",
        dateAttrs(today, m.latestDate),
      ),
      field(
        "latestDate",
        "Fecha límite de llegada",
        m.latestDate,
        "date",
        dateAttrs(m.earliestDate > today ? m.earliestDate : today),
      ),
    ) +
    '<p class="subtle">Todas las fechas locales de transporte y alojamiento deben estar dentro de este intervalo, inclusive.</p>' +
    field(
      "minConnection",
      "Tiempo mínimo entre conexiones independientes (min)",
      m.minConnection,
      "number",
      'required min="0" max="1440" step="1"',
      "0 si no quieres exigir un margen.",
    ) +
    "</fieldset>" +
    '<fieldset><legend>Equipaje necesario</legend><div class="requirements-grid"><span></span><strong>Por persona</strong><strong>Extra del grupo</strong>' +
    Object.entries(M.BAGS)
      .map(
        ([k, label]) =>
          "<strong>" +
          esc(label) +
          "</strong>" +
          intField(k, label + " por persona", m[k], "required") +
          intField("group-" + k, label + " extra del grupo", m["group-" + k], "required"),
      )
      .join("") +
    "</div></fieldset>" +
    textArea("notes", "Notas", m.notes)
  );
}

/** Con ubicación concreta, ciudad y país salen de ella. */
function stopPlace(stop) {
  const l = stop.locationId && M.locationById(state.trip, stop.locationId);
  if (l) Object.assign(stop, { city: l.city, country: l.country });
  const lock = l ? ' disabled data-disabled-tip="stopPlace"' : "";
  return grid(
    field(stop.key + "-city", "Ciudad", stop.city, "text", required + lock),
    countrySelect(stop.key + "-country", "País", stop.country, "required" + lock),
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
    d.stops.push({ key: "r" + d.next++, city: "", country: "", minNights: 0 });
  } else if (kind === "route-remove" && i > 0 && d.stops.length > 2) d.stops.splice(i, 1);
  else if (kind === "route-move" && i > 0) {
    const j = i + Number(ids.delta);
    if (j > 0 && j < d.stops.length) [d.stops[i], d.stops[j]] = [d.stops[j], d.stops[i]];
  }
  $("dialog-body").innerHTML = tripDraftMarkup();
  refreshDialogFields();
}

function saveTripDraft(form) {
  captureTripDraft(form);
  const d = state.tripDraft,
    m = d.meta,
    title = String(m.title).trim();
  if (!title) throw Error("Introduce un nombre.");
  const stops = d.stops.map((s, i) => {
    const l = s.locationId && M.locationById(state.trip, s.locationId);
    return {
      city: l ? l.city : String(s.city).trim(),
      country: l ? l.country : s.country,
      minNights: i ? M.integer(s.minNights) : 0,
      ...(l ? { locationId: l.id } : {}),
    };
  });
  if (!stops.every((s) => s.city && M.knownCountry(s.country)))
    throw Error("Selecciona ciudad y país para el origen y todos los destinos.");
  const route = {
    kind: m.kind,
    stops,
    earliestDate: String(m.earliestDate || ""),
    latestDate: String(m.latestDate || ""),
    minConnection: M.integer(m.minConnection),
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
    !confirm("Cambiar la moneda no convierte los importes. ¿Continuar?")
  )
    return false;
  const candidate = {
    ...state.trip,
    title,
    route,
    travelers: Number(m.travelers),
    currency: m.currency,
    notes: String(m.notes).trim(),
    requirements: Object.fromEntries(Object.keys(M.BAGS).map((k) => [k, Number(m[k] || 0)])),
    groupRequirements: Object.fromEntries(
      Object.keys(M.BAGS).map((k) => [k, Number(m["group-" + k] || 0)]),
    ),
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
      !confirm(
        count(affected, "opción quedará", "opciones quedarán") +
          " fuera de las fechas del viaje. Se conservarán, pero no se incluirán en las combinaciones hasta corregirlas. ¿Continuar?",
      )
    )
      return false;
  }
  state.trip = candidate;
  return true;
}
