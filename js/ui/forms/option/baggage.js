/** Editor de opción: pestaña de equipaje. */
import { MAX_PIECE_PRICES } from "../../../constants/limits.js";
import * as M from "../../../domain/index.js";
import { state } from "../../state/state.js";
import { count, esc, money } from "../../utils/format.js";
import { button, field, inputNum, pill, select } from "../../components/html.js";

export function bagFromRaw(r, k) {
  const p = "bag-" + k + "-",
    num = (f) => M.number(r[p + f]),
    amount = (f) => M.price(r[p + f]),
    qty = (f) => M.integer(r[p + f]),
    admission = r[p + "admission"] || "unknown";
  // «No permitido» y «Sin confirmar» no admiten cantidades: ni 0 gratuito ni límites inventados.
  if (admission !== "allowed")
    return {
      ...M.newBag(),
      included: admission === "denied" ? 0 : null,
      added: admission === "denied" ? 0 : null,
      addedGroup: 0,
    };
  return {
    included: qty("included"),
    added: qty("added"),
    addedGroup: qty("addedGroup") ?? 0,
    max: qty("max"),
    weightKg: num("weightKg"),
    dimensionsNote: String(r[p + "dimensionsNote"] || "").trim(),
    heightCm: num("heightCm"),
    widthCm: num("widthCm"),
    lengthCm: num("lengthCm"),
    extraPrice: amount("extraPrice"),
    piecePrices: Array.isArray(r[p + "piecePrices"]) ? r[p + "piecePrices"].map(M.price) : null,
  };
}

export function bagIndicator(b, k, admission = M.bagAdmission(b)) {
  const required =
    state.trip.filters.requirements[k] > 0 || state.trip.filters.groupRequirements[k] > 0;
  if (!required)
    return {
      allowed: ["Permitido", "good"],
      denied: ["No permitido", "bad"],
      unknown: ["Sin confirmar", "warn"],
    }[admission];
  const coverage = M.bagCoverage(
    b,
    state.trip.filters.requirements[k] || 0,
    state.trip.filters.groupRequirements[k] || 0,
    state.trip.travelers,
  );
  return {
    ok: ["Cantidad cubierta", "good"],
    insufficient: ["Insuficiente", "bad"],
    unknown: ["Sin confirmar", "warn"],
    incompatible: ["Incompatible", "bad"],
  }[coverage];
}

export const bagCountText = ({ total, extras }) =>
  (total === null ? "Cantidad sin confirmar" : count(total, "bulto total", "bultos totales")) +
  " · " +
  (extras === null ? "extras sin confirmar" : extras + " extra");

export const bagPriceText = (b, historic) =>
  historic
    ? "Suplemento histórico"
    : money(M.bagExtraCost(b, state.trip.travelers, state.trip.currency)) + " extra";

export function bagCard(entry, k) {
  const r = entry.raw,
    p = entry.key + "-bag-" + k + "-",
    key = "bag-" + k + "-",
    b = bagFromRaw(r, k),
    admission = r[key + "admission"] || "unknown",
    status = bagIndicator(b, k, admission),
    counts = M.bagCounts(b, state.trip.travelers);
  const qty = (f, l) =>
    field(
      p + f,
      l,
      r[key + f],
      "number",
      'min="0" max="' +
        (Number(r[key + f]) === 100 ? 100 : 99) +
        '" step="1"' +
        (f === "addedGroup" ? " required" : ""),
    );
  const dim = (f, l) => {
    const n = M.number(entry.segment.bags[k]?.[f]);
    return field(
      p + f,
      l,
      r[key + f],
      "number",
      'min="0" step="' +
        (n !== null && Math.abs(n * 10 - Math.round(n * 10)) > 1e-6 ? "any" : "0.1") +
        '"',
    );
  };
  const maxEnabled = r[key + "maxEnabled"];
  const historic = !!entry.historicSurcharge;
  return (
    '<article class="bag-type-card"><header class="bag-type-title"><div><h3>' +
    esc(M.BAGS[k]) +
    '</h3></div><span id="bag-status-' +
    p +
    '">' +
    pill(...status) +
    "</span>" +
    select(p + "admission", "Admisión", admission, M.BAG_ADMISSION) +
    "</header>" +
    (admission === "allowed" ? allowedFields() : "") +
    "</article>"
  );
  function allowedFields() {
    return (
      '<div class="bag-layout"><section class="bag-quantities"><h4>Cantidades</h4><div class="bag-quantity-fields">' +
      qty("included", "Incluidos por persona") +
      qty("added", "Extras por persona") +
      qty("addedGroup", "Extras del grupo") +
      "</div></section>" +
      '<section class="bag-limits"><h4>Límites por pieza</h4><div class="bag-limit-fields">' +
      dim("weightKg", "Peso (kg)") +
      '<div class="dimension-fields">' +
      dim("heightCm", "Alto") +
      "<span>×</span>" +
      dim("widthCm", "Ancho") +
      "<span>×</span>" +
      dim("lengthCm", "Largo") +
      '</div></div><div class="dimension-caption">Dimensiones máximas (cm)</div>' +
      (b.dimensionsNote
        ? field(
            p + "dimensionsNote",
            "Dimensiones antiguas sin estructurar",
            b.dimensionsNote,
            "text",
            'maxlength="150"',
          )
        : "") +
      "</section></div>" +
      '<div class="bag-maximum"><label class="inline-check"><input type="checkbox" data-action="bag-max" data-key="' +
      entry.key +
      '" data-bag="' +
      k +
      '" ' +
      (maxEnabled ? "checked" : "") +
      "> Registrar máximo por viajero</label>" +
      (maxEnabled ? qty("max", "Máx.") : "") +
      "</div>" +
      '<div class="bag-price-row"><div class="bag-unit-price">' +
      inputNum(
        p + "extraPrice",
        "Precio por cada bulto extra (" + state.trip.currency + ")",
        r[key + "extraPrice"],
        historic || Array.isArray(b.piecePrices) ? 'disabled data-disabled-tip="unitPrice"' : "",
      ) +
      "</div>" +
      (!historic &&
      (Array.isArray(b.piecePrices) || (counts.extras >= 2 && counts.extras <= MAX_PIECE_PRICES))
        ? '<label class="inline-check"><input type="checkbox" data-action="bag-piece-prices" data-key="' +
          entry.key +
          '" data-bag="' +
          k +
          '" ' +
          (Array.isArray(b.piecePrices) ? "checked" : "") +
          "> Precios diferentes por bulto</label>"
        : "") +
      "</div>" +
      (!historic && Array.isArray(b.piecePrices)
        ? '<div class="individual-prices">' +
          b.piecePrices
            .slice(0, MAX_PIECE_PRICES)
            .map((v, i) => inputNum(p + "piece-" + i, "Bulto " + (i + 1), v))
            .join("") +
          "</div>"
        : "") +
      (!historic && counts.extras > MAX_PIECE_PRICES
        ? '<p class="subtle">Para más de 200 extras, usa un precio unitario común. Si habías desglosado precios, desactiva esa opción para completar el cálculo.</p>'
        : "") +
      '<div class="bag-total-strip"><span id="bag-count-' +
      p +
      '">' +
      esc(bagCountText(counts)) +
      '</span><strong id="bag-price-' +
      p +
      '">' +
      esc(bagPriceText(b, historic)) +
      "</strong></div>"
    );
  }
}

export function baggageMarkup(entry) {
  return (
    (entry.historicSurcharge
      ? '<div class="notice legacy-fee"><strong>Suplemento histórico de equipaje</strong><p>Se conserva el importe global importado. Desglósalo para calcular por cada bulto y evitar duplicar gastos.</p>' +
        button("Desglosar precios por bulto", "bag-split-surcharge", { key: entry.key }, "edit") +
        "</div>"
      : "") +
    Object.keys(M.BAGS)
      .map((k) => bagCard(entry, k))
      .join("") +
    '<p class="subtle">En una categoría permitida, vacío = sin confirmar; 0 = ninguno o gratis. Los extras del grupo se cuentan una sola vez.</p>'
  );
}
