/** Vista de comparación de viajes. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, date, duration, esc, money, place, time } from "../utils/format.js";
import { renderControls } from "./compare-controls.js";
import { legName } from "./route.js";
import { costs, empty, offerLink, pill, status, summaryCard } from "../components/html.js";

const routeText = (r) =>
  r.choices
    .map((c) => c.origin.name)
    .concat(r.choices.at(-1).target.name)
    .join(" → ");

const scheduleState = (r) =>
  r.uncertain
    ? "Horarios sin comprobar"
    : r.estimated
      ? "Horarios estimados"
      : "Horarios confirmados";

function discardSummary({ rejected, discarded = {} }) {
  const detail = Object.entries(discarded).map(([k, n]) => n + " " + M.DISCARD_REASONS[k]);
  return rejected + " descartadas" + (detail.length ? ": " + detail.join(", ") : "");
}

const BADGES = {
  cheapest: ["Más económica", "good"],
  fastest: ["Más rápida", "good"],
  fewestTransfers: ["Menos transbordos", "good"],
  bagCompatible: ["Equipaje compatible", "good"],
};

const filtered = () =>
  M.sortResults(
    M.applyFilters(state.comparison.results, state.trip.filters),
    state.trip.filters.sort,
  );

const scopeName = () => {
  const { scope } = state.trip.filters;
  return scope === "all" ? "Viaje completo" : legName(state.coverage.legs[scope]);
};

/** Pestaña completa: controles (solo al entrar o cambiar los criterios del motor) y resultados. */
export function renderComparison() {
  renderControls();
  renderResults();
}

export function renderResults() {
  const { filters } = state.trip,
    all = state.comparison.results,
    results = filtered(),
    best = M.highlights(results),
    complete = results.filter((r) => r.total !== null),
    durations = results.filter((r) => r.duration !== null),
    min = complete.length ? Math.min(...complete.map((r) => r.total)) : null,
    fast = durations.length ? Math.min(...durations.map((r) => r.duration)) : null,
    partial = filters.scope !== "all";
  $("summary").innerHTML =
    summaryCard(
      partial ? "Alternativas del tramo" : "Combinaciones sin conflicto conocido",
      results.length.toLocaleString("es-ES") +
        (results.length < all.length ? " de " + all.length : ""),
      discardSummary(state.comparison),
    ) +
    summaryCard(
      "Menor coste completo registrado",
      min === null ? "—" : money(min),
      min === null
        ? "Sin presupuestos completos"
        : money(min / state.trip.travelers) + " / persona de media",
    ) +
    summaryCard(
      "Menor tiempo en trayectos",
      fast === null ? "—" : duration(fast),
      "Incluye los transbordos",
    ) +
    summaryCard(
      "Con equipaje suficiente",
      String(results.filter((r) => M.bagState(r) === "compatible").length),
      "En todos los trayectos",
    );
  if (!results.length) {
    const reasons = M.emptyReasons(all, results, filters, state.comparison.reason);
    $("comparison").innerHTML =
      empty("Sin alternativas", "No hay resultados en «" + scopeName() + "».") +
      '<ul class="reasons">' +
      reasons.map((t) => "<li>" + esc(t) + "</li>").join("") +
      "</ul>" +
      (all.length ? "" : coveragePrompt());
    $("combination-detail").hidden = true;
    return;
  }
  const pageSize = 15,
    pages = Math.ceil(results.length / pageSize);
  state.page = Math.min(state.page, pages - 1);
  if (!results.some((r) => r.id === state.selectedCombination))
    state.selectedCombination = results[0].id;
  let html =
    (partial
      ? '<p class="notice">Comparación parcial del tramo «' +
        esc(scopeName()) +
        "». Los costes marcados como condicionales dependen de completar una oferta posterior y no son costes confirmados.</p>"
      : "") +
    '<div class="table-scroll"><table><thead><tr><th>Combinación</th><th>Fechas</th><th>Trayectos / duración</th><th>Equipaje</th><th>Coste total</th></tr></thead><tbody>';
  for (const r of results.slice(state.page * pageSize, (state.page + 1) * pageSize)) {
    const badges = Object.entries(BADGES)
      .filter(([k]) => best[k] === r.id)
      .map(([, [label, tone]]) => pill(label, tone))
      .join("");
    html +=
      '<tr data-combo="' +
      esc(r.id) +
      '" class="' +
      (r.id === state.selectedCombination ? "selected" : "") +
      '"><td><button class="text-button combo-name" data-action="show-combo" data-combo="' +
      esc(r.id) +
      '">' +
      esc(r.choices.map((c) => c.option.name).join(" / ")) +
      '</button><div class="subtle">' +
      esc(routeText(r)) +
      '</div><div class="subtle">' +
      scheduleState(r) +
      (r.nights !== null ? " · " + count(r.nights, "noche", "noches") + " de calendario" : "") +
      "</div>" +
      badges +
      (state.trip.itinerary?.id === r.id ? pill("Itinerario elegido", "good") : "") +
      "</td><td>" +
      esc(date(r.depart)) +
      '<br><span class="muted">' +
      esc(date(r.arrive)) +
      "</span></td><td>" +
      esc(duration(r.duration)) +
      '<div class="subtle">' +
      count(r.choices.length, "reserva", "reservas") +
      " · " +
      count(M.transferCount(r), "transbordo", "transbordos") +
      "</div></td><td>" +
      status(r) +
      '</td><td><span class="price">' +
      esc(costs(r)) +
      (r.conditional ? " (condicional)" : "") +
      '</span><div class="subtle">' +
      (r.total === null
        ? "Precio incompleto"
        : esc(money(r.total / state.trip.travelers)) + " / persona de media") +
      "</div></td></tr>";
  }
  html +=
    '</tbody></table></div><div class="pagination"><span class="subtle">' +
    (state.page * pageSize + 1) +
    "–" +
    Math.min((state.page + 1) * pageSize, results.length) +
    " de " +
    results.length +
    " · " +
    state.comparison.potential +
    ' combinaciones posibles</span><div class="actions" data-tip="ui.pagination"><button class="button aux compact-button" data-action="prev-page" ' +
    (state.page === 0 ? "disabled" : "") +
    '>Anterior</button><button class="button aux compact-button" data-action="next-page" ' +
    (state.page === pages - 1 ? "disabled" : "") +
    ">Siguiente</button></div></div>";
  $("comparison").innerHTML = html;
  showDetail(results.find((r) => r.id === state.selectedCombination));
}

/** Sin alternativas en el ámbito: orienta hacia los tramos que necesitan conexiones. */
function coveragePrompt() {
  const pending = state.coverage.legs.map((l, i) => [l, i]).filter(([l]) => !l.covered);
  return pending.length
    ? '<p class="subtle">Tramos pendientes:</p><div class="scope-list">' +
        pending
          .map(
            ([l, i]) =>
              '<button type="button" class="scope-chip" data-action="focus-leg" data-leg="' +
              i +
              '">' +
              esc(legName(l)) +
              "</button>",
          )
          .join("") +
        "</div>"
    : "";
}

/** Cómo se contrata el itinerario: opciones sueltas, ofertas aplicadas y ahorro. */
function commercialSummary(r) {
  const { offers, individualTotal, savings } = r.commercial;
  if (!offers.length)
    return '<div class="small muted">Contratación: cada opción por separado.</div>';
  return (
    '<div class="small muted">Contratación: ' +
    esc(count(offers.length, "oferta aplicada", "ofertas aplicadas")) +
    " · conjunto " +
    esc(money(offers.reduce((sum, o) => sum + o.price, 0))) +
    (individualTotal === null ? "" : " · por separado " + esc(money(individualTotal))) +
    (savings === null ? " · ahorro no calculable" : " · ahorro " + esc(money(savings))) +
    "</div>"
  );
}

function showDetail(r) {
  const el = $("combination-detail");
  if (!r) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML =
    '<div class="panel-header"><div><h2>Detalle del viaje seleccionado</h2><p>' +
    esc(routeText(r)) +
    '</p><button type="button" class="button create" data-action="choose-itinerary" data-combo="' +
    esc(r.id) +
    '">' +
    (state.trip.itinerary?.id === r.id ? "Itinerario elegido" : "Usar este itinerario") +
    '</button></div><div class="option-price"><strong>' +
    esc(costs(r)) +
    '</strong><div class="small muted">Hoteles: ' +
    esc(money(r.hotelTotal)) +
    " · Equipaje: " +
    esc(money(r.baggageCost)) +
    "</div>" +
    commercialSummary(r) +
    '</div></div><div class="detail-grid">' +
    r.choices
      .map((c, i) => {
        return (
          '<div class="detail-stage"><div class="subtle">' +
          esc(c.origin.name) +
          " → " +
          esc(c.target.name) +
          "</div><h3>" +
          esc(c.option.name) +
          '</h3><div class="price">' +
          esc(r.commercial.breakdown[i].mode === "offer" ? "En oferta" : costs(c)) +
          '</div><div class="subtle">' +
          (c.estimated ? "Estimado: " : "") +
          esc(time(c.first.depart)) +
          " — " +
          esc(time(c.last.arrive)) +
          "</div>" +
          offerLink(c.option.url, "Oferta conjunta") +
          "<ul>" +
          c.option.segments
            .map(
              (t) =>
                "<li>" +
                esc(M.MODES[t.mode]) +
                " · " +
                esc(place(t.origin, t.originStation)) +
                " → " +
                esc(place(t.destination, t.destinationStation)) +
                (M.layovers(t).length ? " (vía " + esc(M.layovers(t).join(", ")) + ")" : "") +
                " · " +
                esc(money(M.segmentCost(t, state.trip.travelers, state.trip.currency).total)) +
                (t.url ? " · " + offerLink(t.url, "Oferta") : "") +
                "</li>",
            )
            .join("") +
          M.allHotels(c.option)
            .map(
              (h) =>
                "<li>Hotel · " +
                esc(h.name) +
                " · " +
                esc(money(M.hotelCost(h, state.trip.currency))) +
                (h.url ? " · " + offerLink(h.url, "Oferta") : "") +
                "</li>",
            )
            .join("") +
          "</ul>" +
          (r.transfers[i]
            ? pill(
                r.transfers[i].mandatory
                  ? r.transfers[i].nights === null
                    ? "Estancia sin determinar"
                    : count(r.transfers[i].nights, "noche", "noches") + " en " + c.target.city
                  : "Conexión en " + c.target.name + ": " + duration(r.transfers[i].wait),
              )
            : "") +
          "</div>"
        );
      })
      .join("") +
    "</div>";
}
