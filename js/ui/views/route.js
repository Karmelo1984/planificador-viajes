/** Ruta obligatoria y su cobertura. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, esc } from "../utils/format.js";

const TONES = { uncovered: "bad", partial: "warn", covered: "good", verified: "good" };

const CHECKS = { time: "Horarios", baggage: "Equipaje", cost: "Coste" };

export const legName = (leg) => leg.from.city + " → " + leg.to.city;

export function renderCoverage() {
  const cov = state.comparison.coverage,
    el = $("coverage");
  el.hidden = !cov.configured && !state.trip.connections.length;
  if (!cov.configured) {
    el.innerHTML = state.trip.connections.length
      ? '<div class="coverage-heading"><h2>Ruta obligatoria pendiente</h2><p class="subtle">Las conexiones guardadas se conservan. Configura los destinos y países antes de comparar.</p></div>'
      : "";
    return;
  }
  el.innerHTML =
    '<div class="coverage-heading"><h2>Ruta obligatoria</h2><p class="subtle">' +
    cov.covered +
    " de " +
    cov.total +
    " tramos cubiertos</p>" +
    (state.focusLeg === null
      ? ""
      : '<button type="button" class="text-button" data-action="focus-leg">Ver viaje completo</button>') +
    '</div><div class="coverage-grid">' +
    cov.legs
      .map(
        (l, i) =>
          '<button type="button" class="coverage-leg ' +
          l.status +
          '" data-action="focus-leg" data-leg="' +
          i +
          '" aria-pressed="' +
          (state.focusLeg === i) +
          '" data-tip="ui.coverageLeg"><span class="coverage-leg-heading"><strong>' +
          esc(legName(l)) +
          '</strong><span class="pill ' +
          TONES[l.status] +
          '">' +
          M.LEG_STATUS[l.status] +
          "</span></span>" +
          (l.covered
            ? '<span class="subtle">' +
              count(l.routeCount, "ruta posible", "rutas posibles") +
              " · " +
              Object.entries(CHECKS)
                .map(([k, label]) => label + " " + (l.checks[k] ? "✓" : "✗"))
                .join(" · ") +
              "</span>"
            : '<span class="subtle">Posible enlace pendiente: ' +
              esc(l.suggestion.from.city + " → " + l.suggestion.to.city) +
              "</span>") +
          "</button>",
      )
      .join("") +
    "</div>";
}
