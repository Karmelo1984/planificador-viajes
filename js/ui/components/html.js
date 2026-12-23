import { RESERVATION } from "../../constants/itinerary.js";
/** Fragmentos HTML reutilizables. */
import * as M from "../../domain/index.js";
import { esc, money, rangeLabel, safeUrl } from "../utils/format.js";
import { state } from "../state/state.js";
import { MAX_AMOUNT } from "../../constants/limits.js";
import { PLACEHOLDERS } from "../../constants/placeholders.js";
import { fieldKey } from "./tooltip.js";

export function rangeNotice() {
  const label = rangeLabel();
  return label ? '<p class="notice">Fechas del viaje: ' + esc(label) + "</p>" : "";
}

export const pill = (label, type = "", tip = "ui.pill") =>
  '<span class="pill ' + type + '" data-tip="' + tip + '">' + esc(label) + "</span>";

const dataButton = (className, label, kind, ids, title = "") =>
  '<button type="button" class="button ' +
  className +
  '" data-action="' +
  esc(kind) +
  '" ' +
  Object.entries(ids)
    .map(([k, v]) => "data-" + k + '="' + esc(v) + '"')
    .join(" ") +
  (title ? ' aria-label="' + esc(title) + '"' : "") +
  ">" +
  esc(label) +
  "</button>";

export const action = (label, kind, ids = {}, type = "aux", title = "") =>
  dataButton("compact-button " + type, label, kind, ids, title);

export const button = (label, kind, ids = {}, type = "create") =>
  dataButton(type, label, kind, ids);

export const empty = (title, body) =>
  '<div class="empty"><h3>' + esc(title) + "</h3><p>" + esc(body) + "</p></div>";

export function offerLink(url, label = "Abrir oferta") {
  const href = safeUrl(url);
  return href
    ? '<a class="offer-link" href="' +
        esc(href) +
        '" target="_blank" rel="noopener noreferrer">' +
        esc(label) +
        " ↗</a>"
    : "";
}

export function status(c) {
  return c.insufficient
    ? pill("Equipaje insuficiente", "bad")
    : c.unknown
      ? pill("Equipaje sin confirmar", "warn")
      : pill("Equipaje suficiente", "good");
}

export function costs(c) {
  return c.total === null
    ? c.knownCost > 0
      ? money(c.knownCost) + " + pendiente"
      : "Sin precio"
    : money(c.total);
}

export function summaryCard(label, value, note) {
  return (
    '<div class="summary-card"><div class="metric-label">' +
    esc(label) +
    '</div><div class="metric">' +
    esc(value) +
    '</div><div class="subtle">' +
    esc(note) +
    "</div></div>"
  );
}

/* Contenedor común de los campos: etiqueta, control y ayuda opcional. */
const fieldWrapper = (name, label, control, hint = "") =>
  '<div class="field"><label for="f-' +
  name +
  '">' +
  esc(label) +
  "</label>" +
  control +
  (hint ? "<small>" + esc(hint) + "</small>" : "") +
  "</div>";

/** Ejemplo del campo; un `placeholder=` explícito en `attrs` (nombres de ubicación u hotel) manda. */
const placeholderAttr = (name, attrs) => {
  const text = PLACEHOLDERS[fieldKey(name)];
  return text && !attrs.includes("placeholder=") ? ` placeholder="${esc(text)}"` : "";
};

export function field(name, label, value = "", type = "text", attrs = "", hint = "") {
  const example = ["text", "number"].includes(type) ? placeholderAttr(name, attrs) : "";
  const control = `<input id="f-${name}" name="${name}" type="${type}" value="${esc(value ?? "")}"${example} ${attrs}>`;
  return fieldWrapper(name, label, control, hint);
}

export function textArea(name, label, value = "", hint = "") {
  const control = `<textarea id="f-${name}" name="${name}" maxlength="2000" rows="3"${placeholderAttr(name, "")}>${esc(value)}</textarea>`;
  return fieldWrapper(name, label, control, hint);
}

export const options = (values, selected) =>
  Object.entries(values)
    .map(
      ([k, v]) =>
        `<option value="${esc(k)}" ${k === selected ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("");

export function select(name, label, value, values, attrs = "") {
  const control = `<select id="f-${name}" name="${name}" ${attrs}>${options(values, value)}</select>`;
  return fieldWrapper(name, label, control);
}

export const grid = (...fields) => '<div class="form-grid">' + fields.join("") + "</div>";

/** Importe con los decimales de la moneda; admite cualquiera si ya se guardó con más. */
export function inputNum(name, label, value, attrs = "") {
  const factor = 10 ** M.decimals(state.trip.currency),
    n = M.number(value),
    step = n !== null && Math.abs(n * factor - Math.round(n * factor)) > 1e-6 ? "any" : 1 / factor;
  return field(name, label, value, "number", `min="0" max="${MAX_AMOUNT}" step="${step}" ` + attrs);
}

export const intField = (name, label, value, attrs = "") =>
  field(name, label, value, "number", 'step="1" min="0" max="100" ' + attrs);

export const required = 'required maxlength="150"',
  /** Atributos de los nombres propios de ubicación y hotel: su ejemplo difiere del de una opción. */
  locationName = `required maxlength="150" placeholder="${PLACEHOLDERS.locationName}"`,
  hotelName = `required maxlength="150" placeholder="${PLACEHOLDERS.hotelName}"`,
  maxText = 'maxlength="2000"';

/** Único selector de países de la aplicación: prioritarios, separador y resto. */
export function countrySelect(name, label, value, attrs = "required") {
  const group = ({ label: heading, codes }) =>
    `<optgroup label="${esc(heading)}">${options(Object.fromEntries(codes.map((c) => [c, M.GEO.name(c)])), value)}</optgroup>`;
  const [priority, rest] = M.GEO.groups;
  const control = `<select id="f-${name}" name="${name}" ${attrs}><option value="">Selecciona un país</option>${group(priority)}<hr>${group(rest)}</select>`;
  return fieldWrapper(name, label, control);
}

export function optionLinks(option) {
  return [
    offerLink(option.url, option.linkName || RESERVATION),
    ...(option.links || []).map((l) => offerLink(l.url, l.label)),
  ]
    .filter(Boolean)
    .join(" ");
}
