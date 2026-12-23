/** Selector de ámbito del grafo: todo el viaje o un tramo obligatorio, con su cobertura. */
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { esc } from "../utils/format.js";
import { LEG_STATUS } from "../../domain/graph.js";

/** Marca compacta y texto accesible de cada estado de cobertura. */
const MARKS = { uncovered: "○", partial: "◐", covered: "●", verified: "●", incompatible: "⚠" };
const TONES = {
  uncovered: "bad",
  partial: "warn",
  covered: "good",
  verified: "good",
  incompatible: "bad",
};

export const legName = (leg) => leg.from.city + " → " + leg.to.city;

const chip = (label, leg, pressed, tone, mark, tip) =>
  '<button type="button" class="scope-chip ' +
  tone +
  '" data-action="focus-leg"' +
  (leg === null ? "" : ' data-leg="' + leg + '"') +
  ' aria-pressed="' +
  pressed +
  '" data-tip="' +
  tip +
  '"><span aria-hidden="true">' +
  mark +
  "</span> " +
  label +
  "</button>";

export function renderCoverage() {
  const cov = state.coverage,
    el = $("coverage");
  el.hidden = !cov.configured;
  if (!cov.configured) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML =
    '<span class="scope-label">Ámbito</span>' +
    chip(
      "Todo el viaje <small>" + cov.covered + "/" + cov.total + "</small>",
      null,
      state.focusLeg === null,
      "",
      "◎",
      "ui.scopeAll",
    ) +
    cov.legs
      .map((l, i) =>
        chip(
          esc(legName(l)) + '<span class="visually-hidden"> · ' + LEG_STATUS[l.status] + "</span>",
          i,
          state.focusLeg === i,
          TONES[l.status] + " " + l.status,
          MARKS[l.status],
          "ui.coverageLeg",
        ),
      )
      .join("");
}
