/** Ruta obligatoria y su cobertura. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, esc } from "../utils/format.js";
import { pill } from "../components/html.js";

export function renderRoute() {
  const stops = M.requiredStops(state.trip.route);
  $("route").hidden = !stops.length;
  $("route").innerHTML = stops
    .map(
      (stop, i) =>
        (i ? '<div class="route-connector" aria-hidden="true"></div>' : "") +
        '<div class="route-node"><span class="route-point ' +
        (i === stops.length - 1 ? "end" : "") +
        '"></span><span>' +
        esc(stop.city) +
        '<small class="route-country">' +
        esc(M.GEO.name(stop.country)) +
        (i === stops.length - 1 && state.trip.route.kind === "roundtrip" ? " · Vuelta" : "") +
        "</small></span></div>",
    )
    .join("");
}

export function renderCoverage() {
  const cov = state.comparison.coverage || M.coverage(state.trip),
    el = $("coverage");
  el.hidden = !cov.configured && !state.trip.stages.length;
  if (!cov.configured) {
    el.innerHTML = state.trip.stages.length
      ? '<div class="coverage-heading"><div><h2>Ruta obligatoria pendiente</h2><p class="subtle">Las conexiones guardadas se conservan. Configura los destinos y países antes de comparar.</p></div></div>'
      : "";
    return;
  }
  el.innerHTML =
    '<div class="coverage-heading"><div><h2>Cobertura de la ruta obligatoria</h2><p class="subtle">Conexiones dirigidas registradas; las fechas se comprueban al comparar.</p></div>' +
    pill(
      cov.covered + " de " + cov.total + " tramos cubiertos",
      cov.covered === cov.total ? "good" : "warn",
    ) +
    "</div>" +
    '<div class="coverage-grid">' +
    cov.legs
      .map(
        (l) =>
          '<div class="coverage-leg ' +
          (l.covered ? "covered" : "missing") +
          '"><div class="coverage-leg-heading"><strong>' +
          esc(l.from.city) +
          " → " +
          esc(l.to.city) +
          "</strong>" +
          pill(l.covered ? "Cubierto" : "Sin cubrir", l.covered ? "good" : "bad") +
          '</div><div class="subtle">' +
          esc(M.GEO.name(l.from.country)) +
          " → " +
          esc(M.GEO.name(l.to.country)) +
          "</div>" +
          (l.covered
            ? l.pathCount !== undefined
              ? '<p class="subtle">' +
                count(l.pathCount, "ruta de transporte", "rutas de transporte") +
                "</p>"
              : ""
            : '<p class="subtle coverage-hint">Posible enlace pendiente: ' +
              l.suggestions
                .slice(0, 2)
                .map((s) => esc(s.from.city) + " → " + esc(s.to.city))
                .join(" · ") +
              "</p>") +
          "</div>",
      )
      .join("") +
    "</div>";
}
