/** Repintado general. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, rangeLabel } from "../utils/format.js";
import { pill } from "../components/html.js";
import { renderCoverage } from "./route.js";
import { renderGraph } from "./graph.js";
import { renderList } from "./list.js";
import { renderPanel } from "./panel.js";
import { renderComparison } from "./comparison.js";

let cacheKey, cached;

/** Recalcula las combinaciones solo si cambia algo de lo que dependen (no la disposición). */
function comparison(trip) {
  const key = JSON.stringify([
    trip.route,
    trip.locations,
    trip.connections,
    trip.offers,
    trip.travelers,
    trip.currency,
    trip.requirements,
    trip.groupRequirements,
    // Los husos cambian de día en múltiplos de 15 minutos.
    Math.floor(Date.now() / 900000),
  ]);
  if (key !== cacheKey) {
    cached = M.combine(trip);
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
  for (const id of Object.keys(trip.layout)) if (!ids.has(id)) delete trip.layout[id];
}

export function render() {
  pruneSelection();
  state.comparison = comparison(state.trip);
  if (state.focusLeg !== null && !state.comparison.coverage.legs[state.focusLeg])
    state.focusLeg = null;
  $("trip-name").textContent = state.trip.title;
  $("trip-description").textContent =
    state.trip.notes || "Organiza tus trayectos y compara combinaciones completas.";
  const invalidDates = state.trip.connections.reduce(
    (n, c) => n + c.options.filter((o) => M.optionRangeError(o, state.trip.route)).length,
    0,
  );
  $("trip-meta").innerHTML =
    (rangeLabel() ? pill(rangeLabel()) : "") +
    (invalidDates
      ? pill(count(invalidDates, "opción fuera de fechas", "opciones fuera de fechas"), "warn")
      : "") +
    pill(count(state.trip.travelers, "viajero", "viajeros")) +
    pill(state.trip.currency) +
    pill(state.trip.route.kind === "roundtrip" ? "Ida y vuelta" : "Solo ida") +
    Object.entries(M.BAGS)
      .filter(([k]) => state.trip.requirements[k] || state.trip.groupRequirements[k])
      .map(([k, label]) =>
        pill(
          state.trip.requirements[k] +
            " " +
            label.toLowerCase() +
            "/persona" +
            (state.trip.groupRequirements[k]
              ? " + " + state.trip.groupRequirements[k] + " grupo"
              : ""),
        ),
      )
      .join("") +
    (state.trip.demo ? pill("Datos ficticios", "warn") : "");
  $("combination-count").textContent = state.comparison.results.length.toLocaleString("es-ES");
  $("tab-plan").classList.toggle("active", state.view === "plan");
  $("tab-plan").setAttribute("aria-pressed", state.view === "plan");
  $("tab-compare").classList.toggle("active", state.view === "compare");
  $("tab-compare").setAttribute("aria-pressed", state.view === "compare");
  $("plan-view").hidden = state.view !== "plan";
  $("compare-view").hidden = state.view !== "compare";
  renderCoverage();
  renderList();
  renderPanel();
  renderGraph();
  if (state.view === "compare") renderComparison();
}
