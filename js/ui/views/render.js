/** Repintado general. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, esc, rangeLabel } from "../utils/format.js";
import { pill } from "../components/html.js";
import { renderCoverage } from "./route.js";
import { renderGraph } from "./graph.js";
import { renderList } from "./list.js";
import { renderPanel } from "./panel.js";
import { renderComparison } from "./comparison.js";
import { renderItinerary } from "./itinerary.js";

let cacheKey, cached;

/** Recalcula solo si cambia algo de lo que dependen el viaje y sus criterios (no la disposición). */
function analysis(trip) {
  const key = JSON.stringify([
    trip.route,
    trip.locations,
    trip.connections,
    trip.offers,
    trip.travelers,
    trip.currency,
    trip.filters.requirements,
    trip.filters.groupRequirements,
    trip.filters.minConnection,
    trip.filters.stays,
    trip.filters.scope,
    trip.itinerary,
    // Los husos cambian de día en múltiplos de 15 minutos.
    Math.floor(Date.now() / 900000),
  ]);
  if (key !== cacheKey) {
    cached = {
      comparison: M.compare(trip),
      coverage: M.coverage(trip),
      itinerary: M.resolveItinerary(trip),
    };
    cacheKey = key;
  }
  return cached;
}

/** Descarta referencias a elementos que ya no existen. */
function pruneSelection() {
  const { trip, selection } = state;
  if (selection) {
    const list = { node: trip.locations, offer: trip.offers, connection: trip.connections }[
      selection.type
    ];
    if (!list.some((x) => x.id === selection.id)) state.selection = null;
  }
  // Las posiciones se guardan por id de ubicación (nodos) y de opción o conexión (tarjetas).
  const ids = new Set([
    ...trip.locations.map((l) => l.id),
    ...trip.connections.flatMap((c) => [c.id, ...c.options.map((o) => o.id)]),
  ]);
  for (const layout of [trip.layout, ...Object.values(trip.legLayouts)])
    for (const id of Object.keys(layout)) if (!ids.has(id)) delete layout[id];
}

const VIEWS = {
  guide: "guide-view",
  plan: "plan-view",
  compare: "compare-view",
  itinerary: "itinerary-view",
};

/** Cabecera: nombre, viajeros, fechas y recorrido previsto. */
function renderHeader() {
  const { trip } = state,
    range = rangeLabel(),
    invalid = trip.connections.reduce(
      (n, c) => n + c.options.filter((o) => M.optionRangeError(o, trip.route)).length,
      0,
    );
  $("trip-summary").innerHTML =
    "<strong>" +
    esc(trip.title) +
    "</strong>" +
    pill(count(trip.travelers, "viajero", "viajeros")) +
    (range ? pill(range) : "") +
    (invalid
      ? pill(count(invalid, "opción fuera de fechas", "opciones fuera de fechas"), "warn")
      : "") +
    (trip.demo ? pill("Datos ficticios", "warn") : "");
  const stops = M.requiredStops(trip.route);
  // Un regreso sin conexión se indica como pendiente; nunca se crea una arista por él.
  const back = state.coverage.legs.at(-1),
    pending =
      trip.route.kind === "roundtrip" && back?.suggestion
        ? " · Enlace pendiente: " +
          [back.suggestion.from, back.suggestion.to].map((x) => x.name ?? x.city).join(" → ")
        : "";
  $("route-line").textContent = stops.length ? stops.map((s) => s.city).join(" → ") + pending : "";
}

export function render() {
  pruneSelection();
  Object.assign(state, analysis(state.trip));
  if (state.focusLeg !== null && !state.coverage.legs[state.focusLeg]) state.focusLeg = null;
  renderHeader();
  $("combination-count").textContent = state.comparison.results.length.toLocaleString("es-ES");
  for (const [view, id] of Object.entries(VIEWS)) {
    const tab = $("tab-" + view);
    tab.classList.toggle("active", state.view === view);
    tab.setAttribute("aria-pressed", state.view === view);
    $(id).hidden = state.view !== view;
  }
  renderCoverage();
  renderList();
  renderPanel();
  renderGraph();
  if (state.view === "compare") renderComparison();
  if (state.view === "itinerary") renderItinerary();
}
