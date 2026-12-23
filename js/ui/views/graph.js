/** Editor gráfico: multigrafo de ubicaciones en SVG. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { activeLayout, state } from "../state/state.js";
import { duration, esc, money } from "../utils/format.js";
import { optionSummary } from "./summary.js";
import { cardText, ensureLayout, graphModel } from "./graph-model.js";
import { registerTipParams, tipText } from "../components/tooltip.js";

/** Alto en píxeles de la leyenda superpuesta al lienzo. */
const LEGEND_HEIGHT = 60;

let routeKey, routes, bounds, last;

/** El trazado solo se recalcula si cambian las posiciones o las medidas. */
function route(nodes, edges) {
  const key = JSON.stringify([
    nodes.map((n) => [n.id, n.x, n.y, n.width, n.height]),
    edges.map((e) => [e.from, e.to, e.width, e.height, e.pin?.x, e.pin?.y]),
  ]);
  if (key !== routeKey) {
    routes = M.routeEdges(nodes, edges);
    routeKey = key;
  }
  return routes;
}

/** Texto de una oferta: opciones vinculadas, precio conjunto, condiciones y ahorro. */
export function offerDescription(trip, offer, fareOf) {
  const names = M.offerOptions(trip, offer).map((o) => o.name),
    savings = M.offerSavings(trip, offer, fareOf),
    joint = M.offerPrice(offer, trip.travelers, trip.currency);
  return tipText("graph.offer", {
    opciones: names.join(" + "),
    precio: joint === null ? "pendiente" : money(joint),
    unidad: offer.priceBasis === "person" ? money(offer.price) + " por persona" : "grupo completo",
    ahorro:
      savings === null
        ? tipText("graph.savingsNone")
        : tipText("graph.savings", { importe: money(savings) }),
    condiciones: offer.notes,
  });
}

/** Parámetros del tooltip de una arista; el texto vive en constants/tooltips.js. */
function edgeParams(option, names) {
  const s = option ? optionSummary(option) : null;
  return {
    nombres: names,
    opcion: option?.name ?? "",
    transporte: option
      ? [
          [...new Set(option.segments.map((t) => M.MODES[t.mode]))].join(" + "),
          [...new Set(option.segments.map((t) => t.company).filter(Boolean))].join(" + "),
        ]
          .filter(Boolean)
          .join(" · ")
      : "",
    horario: s?.schedule ?? "",
    total: s ? (s.total === null ? "pendiente" : money(s.total)) : "",
    duracion: s ? duration(s.duration) : "",
    horas: s?.times ?? "",
    vinculo: option?.standalone === false ? "Solo se contrata dentro de una oferta." : "",
  };
}

/** Trazo ortogonal con las esquinas redondeadas. */
function pathData(points) {
  const toward = (a, b, r) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1,
      k = Math.min(r, length / 2) / length;
    return a.x + (b.x - a.x) * k + " " + (a.y + (b.y - a.y) * k);
  };
  let d = "M" + points[0].x + " " + points[0].y;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    d +=
      " L" +
      toward(p, points[i - 1], 10) +
      " Q" +
      p.x +
      " " +
      p.y +
      " " +
      toward(p, points[i + 1], 10);
  }
  return d + " L" + points.at(-1).x + " " + points.at(-1).y;
}

const target = ({ c, option }) =>
  '" data-connection="' + esc(c.id) + '" data-option="' + esc(option?.id || "") + '"';

function lineMarkup(item) {
  const path = pathData(item.points);
  return (
    '<g class="edge' +
    item.classes +
    target(item) +
    ' tabindex="0" role="button" data-tip="' +
    (item.option ? "graph.edge" : "graph.edgeEmpty") +
    '" aria-label="' +
    esc(item.title) +
    '"><path class="edge-hit" d="' +
    path +
    '"/><path class="edge-line" d="' +
    path +
    '" marker-end="url(#arrow' +
    (item.classes.includes("selected") ? "-selected" : "") +
    ')"/></g>'
  );
}

/* Las tarjetas van en una capa superior para que ninguna línea las tape. */
/** Indicador de vinculación comercial: abre el detalle de la oferta; no es una arista. */
function offerBadge(item, selectedOffer) {
  const offers = item.card.info?.offers ?? [];
  if (!offers.length) return "";
  const text = "⇄ " + (offers.length > 1 ? offers.length + " ofertas" : "Oferta"),
    width = 22 + text.length * 6.5;
  return (
    '<g class="offer-badge' +
    (offers.some((o) => o.id === selectedOffer?.id) ? " selected" : "") +
    '" data-offer="' +
    esc(offers[0].id) +
    '" data-offers="' +
    esc(offers.map((o) => o.id).join(" ")) +
    '" data-tip="graph.offerAll" tabindex="0" role="button" aria-label="' +
    esc("Oferta comercial vinculada a esta opción") +
    '" transform="translate(' +
    (item.label.width - width / 2 - 14) +
    ' -9)"><rect x="' +
    -width / 2 +
    '" width="' +
    width +
    '" height="18" rx="9"/><text y="13">' +
    esc(text) +
    "</text></g>"
  );
}

function tagMarkup(item, selectedOffer) {
  const { label, card } = item;
  return (
    '<g class="edge-tag' +
    item.classes +
    target(item) +
    ' transform="translate(' +
    label.x +
    " " +
    label.y +
    ')"><rect class="card" width="' +
    label.width +
    '" height="' +
    label.height +
    '" rx="9"/>' +
    cardText({ ...card, width: label.width }, esc) +
    offerBadge(item, selectedOffer) +
    "</g>"
  );
}

function nodeMarkup(node, classes) {
  const l = node.location,
    text = node.card.lines
      .filter((x) => x.type !== "sep")
      .map((x) => [x.left, x.right].filter(Boolean).join(" "))
      .join(", "),
    label = text + (l.provisional ? ", pendiente de confirmar" : "");
  return (
    '<g class="node' +
    classes +
    '" data-node="' +
    esc(l.id) +
    '" transform="translate(' +
    node.x +
    " " +
    node.y +
    ')" tabindex="0" role="button" aria-label="' +
    esc(label) +
    '"><title>' +
    esc(label) +
    '</title><rect class="card" width="' +
    node.width +
    '" height="' +
    node.height +
    '" rx="10"/>' +
    cardText(node.card, esc) +
    '<circle class="node-handle" data-link="' +
    esc(l.id) +
    '" cx="' +
    node.width +
    '" cy="' +
    node.height / 2 +
    '" r="7"><title>Arrastra para crear una conexión</title></circle></g>'
  );
}

/** Nivel de detalle según el zoom: «overview», «normal» o «detail». */
export const detailLevel = (k) => (k < 0.65 ? "overview" : k > 1.1 ? "detail" : "normal");

export function applyViewport() {
  const { x, y, k } = state.viewport;
  $("graph-content").setAttribute("transform", `translate(${x} ${y}) scale(${k})`);
  $("graph").dataset.detail = detailLevel(k);
  $("zoom-level").textContent = Math.round(k * 100) + " %";
}

export function zoom(factor, center) {
  const v = state.viewport,
    svg = $("graph"),
    c = center || { x: (svg.clientWidth || 0) / 2, y: (svg.clientHeight || 0) / 2 },
    k = Math.min(2, Math.max(0.05, v.k * factor));
  v.x = c.x - ((c.x - v.x) / v.k) * k;
  v.y = c.y - ((c.y - v.y) / v.k) * k;
  v.k = k;
  applyViewport();
}

/** Encuadra los nodos indicados (o el grafo completo). No mueve ningún nodo ni fija un zoom mínimo. */
export function fit(ids) {
  const svg = $("graph"),
    width = svg.clientWidth,
    height = svg.clientHeight;
  state.fitPending = !width || !height;
  if (state.fitPending || !bounds) return;
  const boxes = ids ? ids.map((id) => bounds.nodes.get(id)).filter(Boolean) : bounds.all;
  if (!boxes.length) return;
  const x = Math.min(...boxes.map((b) => b.x)) - 30,
    y = Math.min(...boxes.map((b) => b.y)) - 30,
    w = Math.max(...boxes.map((b) => b.x + b.width)) + 30 - x,
    h = Math.max(...boxes.map((b) => b.y + b.height)) + 30 - y,
    // La leyenda ocupa el borde inferior del lienzo, con independencia del zoom.
    usable = height - LEGEND_HEIGHT,
    k = Math.min(1.2, width / w, usable / h);
  state.viewport = {
    x: Math.max(0, (width - w * k) / 2) - x * k,
    y: (usable - h * k) / 2 - y * k,
    k,
  };
  applyViewport();
}

export function renderGraph() {
  const { trip, selection } = state,
    cov = state.coverage,
    focus = state.focusLeg === null ? null : cov.legs[state.focusLeg],
    selected =
      selection?.type === "connection" && trip.connections.find((c) => c.id === selection.id),
    offer = selection?.type === "offer" && trip.offers.find((o) => o.id === selection.id),
    members = new Set(offer ? offer.optionIds : []),
    layout = activeLayout(),
    model = graphModel(trip, layout),
    svg = $("graph");
  ensureLayout(trip, model, {
    leg: state.focusLeg,
    focus,
    size: { width: svg.clientWidth, height: svg.clientHeight },
  });
  // Cada ámbito traza solo sus elementos, con sus propias posiciones guardadas.
  const shown = focus
      ? {
          nodes: model.nodes.filter((n) => focus.nodeIds.includes(n.id)),
          edges: model.edges.filter((e) => focus.connectionIds.includes(e.c.id)),
        }
      : model,
    placed = shown.nodes.map((n) => ({ ...n, x: layout[n.id].x, y: layout[n.id].y })),
    paths = route(placed, shown.edges);
  const nodes = placed.map((n) => {
    const l = n.location,
      chosen =
        (selection?.type === "node" && selection.id === l.id) ||
        (selected && (selected.fromId === l.id || selected.toId === l.id));
    return nodeMarkup(
      n,
      (n.role ? " " + (n.role === "Origen" ? "origin" : "destination") : "") +
        (chosen ? " selected" : "") +
        (l.provisional ? " pending" : ""),
    );
  });
  const items = shown.edges.map((e, i) => {
    const { c, option } = e,
      chosen = selection?.type === "connection" && selection.id === c.id,
      names = M.locationById(trip, c.fromId).name + " → " + M.locationById(trip, c.toId).name;
    return {
      ...e,
      ...paths[i],
      classes:
        (chosen ? " selected" : "") +
        (chosen && option && selection.optionId === option.id ? " current" : "") +
        (option ? (e.card.info.flexible ? " flexible" : "") : " pending") +
        (option && members.has(option.id) ? " offer-member" : ""),
      title: tipText(option ? "graph.edge" : "graph.edgeEmpty", edgeParams(option, names)),
      params: edgeParams(option, names),
    };
  });
  last = { model: shown, items };
  bounds = {
    nodes: new Map(placed.map((n) => [n.id, n])),
    all: [
      ...placed,
      ...items.map((i) => i.label),
      ...items.flatMap((i) => i.points.map((p) => ({ ...p, width: 0, height: 0 }))),
    ],
  };
  $("graph-content").innerHTML =
    items.map(lineMarkup).join("") +
    nodes.join("") +
    items.map((i) => tagMarkup(i, offer)).join("");
  $("positions-status").hidden = !(
    state.positionsSaved &&
    state.storageAvailable &&
    trip.locations.length
  );
  $("layout-mode").value = trip.layoutMode;
  $("graph-empty").hidden = trip.locations.length > 0;
  $("graph-view").hidden = state.graphMode !== "graph";
  $("list-view").hidden = state.graphMode !== "list";
  $("view-mode").textContent = state.graphMode === "graph" ? "Vista lista" : "Vista grafo";
  if (state.fitPending) fit();
  else applyViewport();
}

/** Caja actual de un nodo del lienzo. */
export const nodeBox = (id) => bounds.nodes.get(id);

/** Posición actual de la tarjeta de una arista (para moverla a mano). */
export const labelAt = (id) => last?.items.find((i) => i.id === id)?.label;

registerTipParams("graph.node", (el) => {
  const node = last?.model.nodes.find((n) => n.id === el.dataset.node),
    info = node?.info;
  return node
    ? {
        nombre: node.location.name,
        ciudad: node.location.city + ", " + M.GEO.name(node.location.country),
        llegadas: info.arrivals,
        salidas: info.departures,
        coste: info.cost === null ? "sin confirmar" : money(info.cost),
      }
    : {};
});

const edgeOf = (el) =>
  last?.items.find(
    (i) => i.c.id === el.dataset.connection && (i.option?.id || "") === el.dataset.option,
  );

registerTipParams("graph.edge", (el) => edgeOf(el)?.params);
registerTipParams("graph.edgeEmpty", (el) => edgeOf(el)?.params);

registerTipParams("graph.offerAll", (el) => {
  const { trip } = state,
    fareOf = (o) => M.calculateOption(o, trip).fare,
    offers = el.dataset.offers.split(" ").map((id) => trip.offers.find((o) => o.id === id)),
    text = offers.filter(Boolean).map((o) => offerDescription(trip, o, fareOf));
  return { detalle: text.join("\n") };
});
