/** Distribución automática por niveles, de izquierda a derecha, con el tamaño real de las tarjetas. */
import { CELL, overlaps } from "./routing.js";

const GAP = 2 * CELL;
/** Hueco mínimo a cada lado de una tarjeta de arista para que giren los carriles. */
const MARGIN = 5 * CELL;

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const stack = (cards) => cards.reduce((n, c) => n + c.height + GAP, 0);

/** Niveles topológicos: las conexiones de retorno de un ciclo no cuentan. */
function layers(ids, edges, startIds) {
  const out = new Map(ids.map((id) => [id, []]));
  for (const e of edges) out.get(e.from)?.push(e.to);
  const seen = new Map(),
    order = [],
    forward = [];
  function visit(id) {
    seen.set(id, 1);
    for (const next of out.get(id)) {
      if (seen.get(next) === 1) continue;
      forward.push([id, next]);
      if (!seen.has(next)) visit(next);
    }
    seen.set(id, 2);
    order.unshift(id);
  }
  const incoming = new Set(edges.map((e) => e.to));
  for (const id of [...startIds, ...ids.filter((x) => !incoming.has(x)), ...ids])
    if (out.has(id) && !seen.has(id)) visit(id);
  const layer = new Map(ids.map((id) => [id, 0]));
  for (const id of order)
    for (const [a, b] of forward)
      if (a === id) layer.set(b, Math.max(layer.get(b), layer.get(a) + 1));
  return { order, forward, layer };
}

function crossings(columns, links) {
  const rank = new Map(columns.flatMap((col) => col.map((item, i) => [item, i])));
  let n = 0;
  for (let i = 0; i < links.length; i++)
    for (let j = i + 1; j < links.length; j++) {
      const [a, b] = links[i],
        [c, d] = links[j];
      if (a.layer === c.layer && (rank.get(a) - rank.get(c)) * (rank.get(b) - rank.get(d)) < 0) n++;
    }
  return n;
}

/** Ordena cada nivel por el baricentro de sus vecinos y conserva la mejor ordenación. */
function reduceCrossings(columns, links) {
  let best = columns.map((col) => [...col]),
    score = crossings(columns, links);
  for (let pass = 0; pass < 8 && score; pass++) {
    const down = pass % 2 === 0;
    for (const col of down ? columns : [...columns].reverse()) {
      const rank = new Map(columns.flatMap((c) => c.map((x, i) => [x, i - (c.length - 1) / 2])));
      const weights = new Map(
        col.map((item) => {
          const near = links
            .filter((l) => l[down ? 1 : 0] === item)
            .map((l) => rank.get(l[down ? 0 : 1]));
          return [item, near.length ? mean(near) : rank.get(item)];
        }),
      );
      col.sort((a, b) => weights.get(a) - weights.get(b));
    }
    const next = crossings(columns, links);
    if (next < score) [best, score] = [columns.map((col) => [...col]), next];
  }
  return best;
}

/** Apila un nivel sin solapes, centrado respecto a las posiciones deseadas. */
function arrange(column, wanted) {
  let floor = -Infinity;
  const centres = column.map((item) => {
    const y = Math.max(wanted(item) - item.slot / 2, floor);
    floor = y + item.slot;
    return y + item.slot / 2;
  });
  const shift = mean(column.map((item, i) => wanted(item) - centres[i]));
  column.forEach((item, i) => (item.centre = centres[i] + shift));
}

/**
 * Posición (esquina superior izquierda) de cada nodo. `nodes` son {id, width, height} y `edges`
 * {from, to, width, height}, con las medidas de la tarjeta de cada arista.
 */
export function autoLayout(nodes, edges, startIds = []) {
  if (!nodes.length) return {};
  const ids = nodes.map((n) => n.id),
    { order, forward, layer } = layers(ids, edges, startIds),
    byId = new Map(nodes.map((n) => [n.id, { ...n, layer: layer.get(n.id), in: [], out: [] }])),
    columns = [],
    links = [],
    gaps = [];
  for (const id of order) (columns[layer.get(id)] ||= []).push(byId.get(id));
  const pairs = new Set(forward.map((p) => p.join("\n")));
  for (const key of pairs) {
    const [a, b] = key.split("\n"),
      cards = edges.filter(
        (e) =>
          (e.from === a && e.to === b) || (e.from === b && e.to === a && !pairs.has(b + "\n" + a)),
      );
    let from = byId.get(a);
    for (let k = from.layer + 1; k < layer.get(b); k++) {
      // Las aristas largas reservan sitio en los niveles que atraviesan.
      const first = k === layer.get(a) + 1;
      const dummy = { layer: k, height: first ? stack(cards) : GAP, width: 0, in: [], out: [] };
      if (first) from.out.push(...cards);
      columns[k].push(dummy);
      links.push([from, dummy]);
      from = dummy;
    }
    const to = byId.get(b);
    if (from === byId.get(a)) from.out.push(...cards);
    to.in.push(...cards);
    links.push([from, to]);
    gaps[layer.get(a)] = Math.max(gaps[layer.get(a)] || 0, ...cards.map((c) => c.width));
  }
  const ordered = reduceCrossings(columns, links);
  for (const item of ordered.flat())
    item.slot = Math.max(item.height, stack(item.in), stack(item.out)) + GAP;
  const near = (side) => (item) => {
    const list = links.filter((l) => l[side] === item).map((l) => l[1 - side].centre);
    return list.length ? mean(list) : (item.centre ?? 0);
  };
  for (const col of ordered) arrange(col, near(1));
  for (const col of [...ordered].reverse()) arrange(col, near(0));
  for (const col of ordered) arrange(col, near(1));
  const top = Math.min(...[...byId.values()].map((n) => n.centre - n.height / 2)),
    result = {};
  let x = 0;
  ordered.forEach((col, i) => {
    const width = Math.max(...col.map((n) => n.width));
    for (const n of col)
      if (n.id)
        result[n.id] = {
          x: Math.round(x + (width - n.width) / 2),
          y: Math.round((n.centre - n.height / 2 - top) / CELL) * CELL,
        };
    x += width + (gaps[i] || 0) + 2 * MARGIN;
  });
  return result;
}

/** Posición libre, próxima a sus conexiones, para los nodos que aún no la tienen. */
export function placeMissing(nodes, edges, positions) {
  const result = { ...positions },
    boxes = () => nodes.filter((n) => result[n.id]).map((n) => ({ ...n, ...result[n.id] }));
  for (const n of nodes) {
    if (result[n.id]) continue;
    const placed = boxes(),
      linked = (from, to) =>
        edges.filter((e) => e[from] === n.id && placed.some((p) => p.id === e[to])),
      before = linked("to", "from"),
      after = linked("from", "to"),
      list = before.length ? before : after,
      others = list.map((e) => placed.find((p) => p.id === (before.length ? e.from : e.to))),
      room = Math.max(0, ...list.map((e) => e.width)) + 2 * MARGIN;
    let x = Math.min(0, ...placed.map((p) => p.x)),
      y = Math.max(0, ...placed.map((p) => p.y + p.height + GAP));
    if (others.length) {
      x = before.length
        ? Math.max(...others.map((p) => p.x + p.width)) + room
        : Math.min(...others.map((p) => p.x)) - room - n.width;
      y = Math.round(mean(others.map((p) => p.y)) / CELL) * CELL;
    }
    for (let step = 0; ; step++) {
      const at = { x: Math.round(x), y: y + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * GAP };
      if (placed.some((p) => overlaps({ ...n, ...at }, p, GAP))) continue;
      result[n.id] = at;
      break;
    }
  }
  return result;
}
