/** Controles del comparador: ámbito, ordenación y filtros opcionales. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { esc } from "../utils/format.js";
import { save } from "../state/storage.js";
import { resetSelection } from "../state/store.js";
import { render } from "./render.js";
import { renderResults } from "./comparison.js";
import { legName } from "./route.js";

const SORTS = {
  price: "Más económica",
  duration: "Más rápida",
  transfers: "Menos transbordos",
  baggage: "Mejor equipaje",
  nights: "Menos noches",
};

const input = (name, label, value, tip, attrs = "") =>
  '<label class="filter" data-tip="' +
  tip +
  '"><span>' +
  esc(label) +
  '</span><input name="' +
  esc(name) +
  '" type="number" min="0" step="1" value="' +
  esc(value ?? "") +
  '" ' +
  attrs +
  "></label>";

const choice = (name, label, value, values, tip) =>
  '<label class="filter" data-tip="' +
  tip +
  '"><span>' +
  esc(label) +
  '</span><select name="' +
  esc(name) +
  '">' +
  Object.entries(values)
    .map(
      ([k, v]) =>
        '<option value="' +
        esc(k) +
        '"' +
        (String(k) === String(value) ? " selected" : "") +
        ">" +
        esc(v) +
        "</option>",
    )
    .join("") +
  "</select></label>";

/** Destinos con estancia mínima: todos salvo el origen (y, en solo ida, el último). */
const stayStops = (trip) =>
  trip.route.stops.filter(
    (s, i) => i > 0 && (trip.route.kind === "roundtrip" || i < trip.route.stops.length - 1),
  );

export function renderControls() {
  const { trip, coverage } = state,
    f = trip.filters,
    el = $("compare-controls");
  const expanded = el.querySelector?.("details")?.open;
  const scopes = {
    all: "Viaje completo",
    ...Object.fromEntries(coverage.legs.map((l, i) => [i, "Tramo " + (i + 1) + ": " + legName(l)])),
  };
  const bags = Object.entries(M.BAGS)
    .map(
      ([k, label]) =>
        "<tr><th scope=row>" +
        esc(label) +
        "</th><td>" +
        input(
          "req-" + k,
          label + " por persona",
          f.requirements[k],
          "ui.filterRequirement",
          'max="100"',
        ) +
        "</td><td>" +
        input(
          "group-" + k,
          label + " adicional del grupo",
          f.groupRequirements[k],
          "ui.filterGroup",
          'max="100"',
        ) +
        "</td></tr>",
    )
    .join("");
  const stays = stayStops(trip)
    .map((s) =>
      input(
        "stay-" + M.stayKey(s),
        "Noches en " + s.city,
        f.stays[M.stayKey(s)] ?? 0,
        "ui.filterStay",
        'max="365"',
      ),
    )
    .join("");
  el.innerHTML =
    '<div class="compare-row">' +
    choice("scope", "Ámbito", f.scope, scopes, "ui.filterScope") +
    choice("sort", "Ordenar por", f.sort, SORTS, "ui.filterSort") +
    '<button type="button" class="button aux" id="reset-filters" data-tip="ui.resetFilters">Restablecer filtros</button></div>' +
    '<details class="filter-box" ' +
    (expanded ? "open" : "") +
    '><summary>Equipaje y restricciones del viaje</summary><div class="filter-columns"><div><h3>Equipaje requerido</h3><table class="bag-filter"><thead><tr><th></th><th>Por persona</th><th>Extra del grupo</th></tr></thead><tbody>' +
    bags +
    "</tbody></table></div>" +
    '<div><h3>Restricciones del viaje</h3><div class="compare-row">' +
    input("maxBudget", "Presupuesto máximo", f.maxBudget, "ui.filterBudget") +
    input(
      "maxDuration",
      "Duración máxima (h)",
      f.maxDuration === null ? "" : +(f.maxDuration / 60).toFixed(2),
      "ui.filterDuration",
      'step="any"',
    ) +
    input(
      "maxTransfers",
      "Transbordos máximos",
      f.maxTransfers,
      "ui.filterTransfers",
      'max="100"',
    ) +
    input(
      "minConnection",
      "Conexión mínima (min)",
      f.minConnection,
      "ui.filterConnection",
      'max="1440"',
    ) +
    stays +
    "</div>" +
    '<fieldset class="mode-filter" data-tip="ui.filterModes"><legend>Medios admitidos (ninguno marcado = todos)</legend>' +
    Object.entries(M.MODES)
      .map(
        ([k, label]) =>
          '<label><input type="checkbox" name="mode-' +
          esc(k) +
          '"' +
          (f.modes.includes(k) ? " checked" : "") +
          "> " +
          esc(label) +
          "</label>",
      )
      .join("") +
    "</fieldset>" +
    '<div class="compare-row">' +
    choice(
      "schedule",
      "Horarios",
      f.schedule,
      { any: "Confirmados o estimados", confirmed: "Solo confirmados" },
      "ui.filterSchedule",
    ) +
    choice(
      "baggage",
      "Compatibilidad de equipaje",
      f.baggage,
      {
        any: "Sin exigir",
        noconflict: "Descartar incompatibles",
        compatible: "Solo compatibles confirmados",
      },
      "ui.filterBaggage",
    ) +
    "</div></div></div></details>";
}

const num = (v) => (v === "" || Number.isNaN(Number(v)) || Number(v) < 0 ? null : Number(v));

/** Aplica un cambio de control a los filtros; devuelve si hay que recalcular el motor. */
export function applyControl(name, value, checked = false) {
  const f = state.trip.filters;
  if (name === "scope") f.scope = value === "all" ? "all" : Number(value);
  else if (name === "sort") f.sort = value;
  else if (name === "schedule" || name === "baggage") f[name] = value;
  else if (name === "maxBudget") f.maxBudget = num(value);
  else if (name === "maxDuration")
    f.maxDuration = num(value) === null ? null : Math.round(num(value) * 60);
  else if (name === "maxTransfers")
    f.maxTransfers = num(value) === null ? null : Math.floor(num(value));
  else if (name === "minConnection") f.minConnection = Math.min(1440, Math.floor(num(value) ?? 0));
  else if (name.startsWith("req-") || name.startsWith("group-")) {
    const [kind, bag] = name.split("-"),
      target = kind === "req" ? f.requirements : f.groupRequirements;
    target[bag] = Math.min(100, Math.floor(num(value) ?? 0));
  } else if (name.startsWith("stay-"))
    f.stays[name.slice(5)] = Math.min(365, Math.floor(num(value) ?? 0));
  else if (name.startsWith("mode-")) {
    const mode = name.slice(5);
    f.modes = checked ? [...new Set([...f.modes, mode])] : f.modes.filter((m) => m !== mode);
  }
  return (
    !["sort", "schedule", "baggage", "maxBudget", "maxDuration", "maxTransfers"].includes(name) &&
    !name.startsWith("mode-")
  );
}

export function resetFilters() {
  const neutral = M.newFilters();
  // El ámbito y el orden son de visualización: se conservan; los criterios vuelven a neutros.
  Object.assign(state.trip.filters, {
    ...neutral,
    scope: state.trip.filters.scope,
    sort: state.trip.filters.sort,
  });
  save();
  resetSelection();
  render();
}

export function bindCompareControls() {
  const box = $("compare-controls");
  box.onchange = (e) => {
    const { name, value, checked } = e.target;
    if (!name) return;
    const engine = applyControl(name, value, checked);
    save();
    resetSelection();
    if (engine) {
      render();
      box.querySelector?.('[name="' + name.replaceAll(/["\\]/g, "\\$&") + '"]')?.focus?.();
    } else renderResults();
  };
  box.onclick = (e) => {
    if (e.target.closest?.("#reset-filters")) resetFilters();
  };
}
