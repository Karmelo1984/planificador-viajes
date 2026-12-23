/**
 * Distribución del grafo: horizontal y vertical por niveles, circular sobre un óvalo y automática
 * (la mejor de las anteriores según medidas objetivas). Una distribución es solo visual: no
 * altera las conexiones ni crea ninguna.
 */
import { measure } from "./layout-metrics.js";
import { CELL, flowOf, overlaps } from "./routing.js";

export const LAYOUT_MODES = {
  auto: "Automática",
  horizontal: "Horizontal",
  vertical: "Vertical",
  circular: "Circular",
};

/** Lienzo supuesto mientras no se conoce el real (vista oculta o sin medir). */
const DEFAULT_SIZE = { width: 1200, height: 700 };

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

/** Por niveles de izquierda a derecha: `nodes` son {id, width, height}; `edges` {from, to, width, height}. */
function layered(nodes, edges, startIds) {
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

const swap = (items) => items.map((i) => ({ ...i, width: i.height, height: i.width }));

/** De arriba abajo: la misma ordenación por niveles con los ejes intercambiados. */
function columns(nodes, edges, starts) {
  const flat = layered(swap(nodes), swap(edges), starts);
  return Object.fromEntries(Object.entries(flat).map(([id, p]) => [id, { x: p.y, y: p.x }]));
}

/** Ubicaciones conectadas entre sí (sin tener en cuenta el sentido de las aristas). */
function components(nodes, edges) {
  const parent = new Map(nodes.map((n) => [n.id, n.id])),
    root = (id) => (parent.get(id) === id ? id : parent.set(id, root(parent.get(id))).get(id));
  for (const e of edges) parent.set(root(e.from), root(e.to));
  const groups = new Map();
  for (const n of nodes) {
    const r = root(n.id);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(n.id);
  }
  return [...groups.values()];
}

/** Distancias (saltos) desde `from`, siguiendo las aristas en el sentido indicado o en ambos. */
function distances(edges, from, direction) {
  const next = new Map(),
    add = (a, b) => next.set(a, [...(next.get(a) || []), b]);
  for (const e of edges) {
    if (direction !== "back") add(e.from, e.to);
    if (direction !== "forward") add(e.to, e.from);
  }
  const dist = new Map([[from, 0]]),
    queue = [from];
  for (let i = 0; i < queue.length; i++)
    for (const k of next.get(queue[i]) || [])
      if (!dist.has(k)) {
        dist.set(k, dist.get(queue[i]) + 1);
        queue.push(k);
      }
  return dist;
}

const OVAL_GAP = 8 * CELL;

/**
 * Circular: los destinos obligatorios, en orden de visita, sobre un óvalo con la proporción del
 * lienzo; las ubicaciones intermedias, dentro, junto a su tramo. El óvalo crece lo justo para que
 * nada se solape. Un recorrido que vuelve a su origen cierra el óvalo con un único nodo.
 */
function oval(nodes, edges, { sequence }, aspect) {
  const byId = new Map(nodes.map((n) => [n.id, n])),
    seq = sequence.filter((id) => byId.has(id)),
    anchors = [...new Set(seq.length ? seq : [nodes[0].id])],
    closed = seq.length > 1 && seq[0] === seq.at(-1),
    segments = seq.slice(1).map((to, i) => [seq[i], to]),
    forward = new Map(anchors.map((a) => [a, distances(edges, a, "forward")])),
    back = new Map(anchors.map((a) => [a, distances(edges, a, "back")])),
    near = new Map(anchors.map((a) => [a, distances(edges, a, "both")])),
    inner = segments.map(() => []),
    loose = [];
  for (const n of nodes) {
    if (anchors.includes(n.id)) continue;
    const via = segments
      .map(([a, b], i) => [
        (forward.get(a).get(n.id) ?? Infinity) + (back.get(b).get(n.id) ?? Infinity),
        i,
      ])
      .filter(([cost]) => cost < Infinity)
      .sort((p, q) => p[0] - q[0] || p[1] - q[1])[0];
    const owner = anchors
      .map((a) => [near.get(a).get(n.id) ?? Infinity, a])
      .sort((p, q) => p[0] - q[0])[0];
    const segment = via
      ? via[1]
      : Math.min(Math.max(0, seq.indexOf(owner[1])), segments.length - 1);
    (segment >= 0 ? inner[segment] : loose).push(n.id);
  }
  // Cada tramo recibe un arco proporcional a las ubicaciones que debe alojar.
  const share = segments.map((_, i) => 1 + 0.9 * inner[i].length),
    total = share.reduce((n, v) => n + v, 0) + (closed ? 0 : 1),
    theta = new Map([[anchors[0], Math.PI]]);
  let used = 0;
  segments.forEach(([, to], i) => {
    used += share[i];
    if (!theta.has(to)) theta.set(to, Math.PI + (2 * Math.PI * used) / total);
  });
  const place = (scale) => {
    const centre = new Map(),
      at = (angle, k) => ({
        x: Math.cos(angle) * scale * aspect * k,
        y: Math.sin(angle) * scale * k,
      });
    for (const [id, angle] of theta) centre.set(id, at(angle, 1));
    segments.forEach(([from, to], i) => {
      const start = theta.get(from),
        span =
          (((theta.get(to) - start) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI,
        list = inner[i]
          .map((id) => [forward.get(from).get(id) ?? Infinity, id])
          .sort((p, q) => p[0] - q[0]);
      list.forEach(([, id], j) =>
        centre.set(id, at(start + (span * (j + 1)) / (list.length + 1), j % 2 ? 0.42 : 0.68)),
      );
    });
    loose.forEach((id, j) => centre.set(id, at(Math.PI + (2 * Math.PI * j) / loose.length, 0.4)));
    return centre;
  };
  // Dos ubicaciones unidas dejan entre sí sitio para sus tarjetas y los carriles de sus aristas.
  const links = new Map();
  for (const e of edges.filter((x) => x.from !== x.to)) {
    const key = [e.from, e.to].sort().join("\n"),
      link = links.get(key) ?? { a: e.from, b: e.to, width: 0, height: 0 };
    links.set(key, {
      ...link,
      width: Math.max(link.width, e.width),
      height: Math.max(link.height, e.height),
    });
  }
  const free = (centre) => {
    const box = (id) => {
        const n = byId.get(id),
          c = centre.get(id);
        return { x: c.x - n.width / 2, y: c.y - n.height / 2, width: n.width, height: n.height };
      },
      boxes = new Map([...centre.keys()].map((id) => [id, box(id)])),
      ids = [...boxes.keys()];
    return (
      ids.every((a, i) =>
        ids.slice(i + 1).every((b) => !overlaps(boxes.get(a), boxes.get(b), OVAL_GAP)),
      ) &&
      [...links.values()].every(({ a, b, width, height }) => {
        const [p, q] = [boxes.get(a), boxes.get(b)];
        if (!p || !q) return true;
        const vertical = flowOf(p, q) & 1;
        return !overlaps(p, q, (vertical ? height : width) + 10 * CELL);
      })
    );
  };
  let scale = 80,
    centre = place(scale);
  for (let i = 0; i < 80 && !free(centre); i++) centre = place((scale *= 1.06));
  const result = {};
  for (const [id, c] of centre) {
    const n = byId.get(id);
    result[id] = {
      x: Math.round((c.x - n.width / 2) / CELL) * CELL,
      y: Math.round((c.y - n.height / 2) / CELL) * CELL,
    };
  }
  return result;
}

/** Desplaza las posiciones para que la esquina superior izquierda sea el origen y mide el conjunto. */
function normalize(nodes, positions) {
  const ids = nodes.filter((n) => positions[n.id]),
    x = Math.min(...ids.map((n) => positions[n.id].x)),
    y = Math.min(...ids.map((n) => positions[n.id].y)),
    moved = Object.fromEntries(
      ids.map((n) => [n.id, { x: positions[n.id].x - x, y: positions[n.id].y - y }]),
    );
  return {
    positions: moved,
    width: Math.max(...ids.map((n) => moved[n.id].x + n.width)),
    height: Math.max(...ids.map((n) => moved[n.id].y + n.height)),
  };
}

/** Grupos desconectados: en filas bajo el recorrido principal, sin alargarlo. */
function pack(main, blocks) {
  const result = { ...main.positions },
    limit = Math.max(main.width, ...blocks.map((b) => b.width));
  let x = 0,
    y = main.height + 4 * CELL,
    row = 0;
  for (const b of blocks) {
    if (x && x + b.width > limit) [x, y, row] = [0, y + row + 2 * CELL, 0];
    for (const [id, p] of Object.entries(b.positions)) result[id] = { x: x + p.x, y: y + p.y };
    x += b.width + 4 * CELL;
    row = Math.max(row, b.height);
  }
  return result;
}

const GENERATORS = {
  horizontal: (nodes, edges, ctx) => layered(nodes, edges, ctx.starts),
  vertical: (nodes, edges, ctx) => columns(nodes, edges, ctx.starts),
  circular: oval,
};

/** Tramos del recorrido que retroceden según el eje principal de la distribución. */
const backward = (positions, sequence, axis) =>
  sequence
    .slice(1)
    .filter(
      (id, i) =>
        positions[id] &&
        positions[sequence[i]] &&
        positions[id][axis] < positions[sequence[i]][axis],
    ).length;

function build(mode, nodes, edges, ctx) {
  const anchors = new Set([...ctx.sequence, ...ctx.starts]),
    groups = components(nodes, edges),
    withAnchor = groups.filter((g) => g.some((id) => anchors.has(id))),
    // El recorrido principal es lo conectado a los destinos obligatorios; el resto se aparta.
    primary = withAnchor.length ? withAnchor.flat() : groups.sort((a, b) => b.length - a.length)[0],
    part = (ids) => {
      const set = new Set(ids);
      return {
        nodes: nodes.filter((n) => set.has(n.id)),
        edges: edges.filter((e) => set.has(e.from)),
      };
    },
    aspect = Math.min(2.2, Math.max(0.6, ctx.size.width / ctx.size.height)),
    main = part(primary),
    block = normalize(main.nodes, GENERATORS[mode](main.nodes, main.edges, ctx, aspect)),
    rest = groups
      .filter((g) => !g.some((id) => primary.includes(id)))
      .map((g) => {
        const { nodes: list, edges: links } = part(g),
          linear = GENERATORS[mode === "vertical" ? "vertical" : "horizontal"];
        return normalize(list, linear(list, links, { ...ctx, starts: [] }));
      }),
    positions = pack(block, rest),
    axis = { horizontal: "x", vertical: "y" }[mode];
  return { positions, backward: axis ? backward(positions, ctx.sequence, axis) : 0 };
}

/** Pesos de cada criterio: sin solapes ni atravesar elementos, y legible antes que corto. */
const WEIGHTS = {
  overlaps: 1e6,
  through: 4e3,
  crossings: 600,
  zoom: 8e3,
  usage: 2e3,
  backward: 1.2e3,
  length: 0.01,
};

const cost = (m, back) =>
  m.overlaps * WEIGHTS.overlaps +
  m.through * WEIGHTS.through +
  m.crossings * WEIGHTS.crossings +
  (1 / m.zoom - 1) * WEIGHTS.zoom +
  (1 - m.usage) * WEIGHTS.usage +
  back * WEIGHTS.backward +
  m.length * WEIGHTS.length;

const withDefaults = (ctx) => ({
  ...ctx,
  sequence: ctx.sequence ?? [],
  starts: ctx.starts ?? [],
  size: ctx.size?.width && ctx.size?.height ? ctx.size : DEFAULT_SIZE,
});

/**
 * Las tres distribuciones con sus medidas y su coste (menor es mejor). `ctx`: `sequence` (ids de
 * los destinos obligatorios en orden de visita; repetir el primero al final cierra el recorrido),
 * `starts` (nodos de partida), `size` (lienzo útil {width, height}) y `modes` (los que se evalúan).
 */
export function layoutCandidates(nodes, edges, ctx = {}) {
  const full = withDefaults(ctx);
  if (!nodes.length) return [];
  return (full.modes ?? ["horizontal", "vertical", "circular"]).map((mode) => {
    const { positions, backward: back } = build(mode, nodes, edges, full),
      metrics = measure(nodes, edges, positions, full.size);
    return { mode, positions, metrics, cost: cost(metrics, back) };
  });
}

/**
 * Posición (esquina superior izquierda) de cada nodo según `ctx.mode` (por defecto, circular).
 * `nodes` son {id, width, height} y `edges` {from, to, width, height}: medidas reales de las tarjetas.
 */
export function autoLayout(nodes, edges, ctx = {}) {
  const mode = ctx.mode ?? "circular";
  if (!nodes.length) return {};
  if (mode !== "auto") {
    const full = withDefaults(ctx);
    return build(mode, nodes, edges, full).positions;
  }
  return layoutCandidates(nodes, edges, ctx).reduce((best, c) => (c.cost < best.cost ? c : best))
    .positions;
}

/** Mapa de posiciones de un ámbito: `null` es el viaje completo; un número, ese tramo. */
export const layoutFor = (trip, leg = null) =>
  leg === null ? trip.layout : (trip.legLayouts[leg] ??= {});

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
