/** Vista secundaria: conexiones agrupadas por ciudad de origen. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { count, esc, money } from "../utils/format.js";
import { empty } from "../components/html.js";

const KINDS = {
  urban: "Desplazamientos urbanos",
  national: "Entre ciudades del mismo país",
  international: "Internacionales",
};

const kindOf = (from, to) =>
  M.nodeKey(from.city, from.country) === M.nodeKey(to.city, to.country)
    ? "urban"
    : from.country === to.country
      ? "national"
      : "international";

export const connectionKind = (from, to) =>
  ({ urban: "Urbano", national: "Nacional", international: "Internacional" })[kindOf(from, to)];

function row(c) {
  const from = M.locationById(state.trip, c.fromId),
    to = M.locationById(state.trip, c.toId),
    prices = c.options.map((o) => M.calculateOption(o, state.trip).total).filter((n) => n !== null),
    selected = state.selection?.type === "connection" && state.selection.id === c.id;
  return (
    '<button type="button" class="list-row' +
    (selected ? " selected" : "") +
    '" data-action="select-connection" data-connection="' +
    esc(c.id) +
    '" aria-pressed="' +
    selected +
    '"><strong>' +
    esc(from.name) +
    " → " +
    esc(to.name) +
    '</strong><span class="subtle">' +
    count(c.options.length, "alternativa", "alternativas") +
    " · " +
    (prices.length ? "desde " + esc(money(Math.min(...prices))) + " (grupo)" : "sin precio") +
    "</span></button>"
  );
}

export function renderList() {
  const cities = new Map();
  for (const c of state.trip.connections) {
    const from = M.locationById(state.trip, c.fromId),
      to = M.locationById(state.trip, c.toId),
      city = from.city || "Ciudad pendiente";
    if (!cities.has(city)) cities.set(city, { urban: [], national: [], international: [] });
    cities.get(city)[kindOf(from, to)].push(c);
  }
  // Las ubicaciones sin conexiones también deben poder seleccionarse desde la lista.
  const loose = state.trip.locations.filter(
    (l) => !state.trip.connections.some((c) => c.fromId === l.id || c.toId === l.id),
  );
  $("list-view").innerHTML =
    ([...cities]
      .map(
        ([city, groups]) =>
          '<section class="list-city"><h3>' +
          esc(city) +
          "</h3>" +
          Object.entries(KINDS)
            .filter(([k]) => groups[k].length)
            .map(([k, label]) => "<h4>" + label + "</h4>" + groups[k].map(row).join(""))
            .join("") +
          "</section>",
      )
      .join("") || empty("Sin conexiones", "Añade ubicaciones y conéctalas.")) +
    (loose.length
      ? '<section class="list-city"><h3>Ubicaciones sin conexiones</h3>' +
        loose
          .map(
            (l) =>
              '<button type="button" class="list-row" data-action="select-node" data-location="' +
              esc(l.id) +
              '"><strong>' +
              esc(l.name) +
              '</strong><span class="subtle">' +
              esc(l.city) +
              "</span></button>",
          )
          .join("") +
        "</section>"
      : "");
}
