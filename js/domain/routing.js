/**
 * Trazado ortogonal del grafo: sitúa la tarjeta de cada arista en un hueco libre y busca su
 * recorrido (A*) sobre una rejilla, evitando nodos, tarjetas y tramos de otras aristas.
 */
export const CELL = 12;

/** ¿Se solapan dos rectángulos {x, y, width, height} dejando un margen? */
export const overlaps = (a, b, margin = 0) =>
  a.x < b.x + b.width + margin &&
  b.x < a.x + a.width + margin &&
  a.y < b.y + b.height + margin &&
  b.y < a.y + a.height + margin;

/**
 * Desplazamientos en celdas, del más cercano al más lejano. Se prefiere moverse a lo largo del
 * eje transversal al flujo: en vertical antes que en horizontal y viceversa.
 */
const nearby = {};
function offsets(vertical) {
  if (!nearby[vertical]) {
    const list = [];
    for (let x = -90; x <= 90; x++) for (let y = -90; y <= 90; y++) list.push([x, y]);
    const [major, minor] = vertical ? [1, 0] : [0, 1],
      cost = (p) => Math.abs(p[minor]) * 2 + Math.abs(p[major]);
    nearby[vertical] = list.sort((a, b) => cost(a) - cost(b) || a[1] - b[1] || a[0] - b[0]);
  }
  return nearby[vertical];
}

/**
 * Dirección de una arista de `a` a `b`: 0 derecha, 1 abajo, 2 izquierda, 3 arriba. Fluye por el
 * eje con mayor separación libre (con ventaja para el horizontal); si se solapan, hacia la derecha.
 */
export function flowOf(a, b) {
  const right = b.x - (a.x + a.width),
    left = a.x - (b.x + b.width),
    down = b.y - (a.y + a.height),
    up = a.y - (b.y + b.height),
    horizontal = Math.max(right, left),
    vertical = Math.max(down, up);
  if (horizontal <= 0 && vertical <= 0) return 0;
  if (horizontal * 1.6 >= vertical) return right >= left ? 0 : 2;
  return down >= up ? 1 : 3;
}

const overlapping = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function placeLabels(byId, edges) {
  const degree = new Map(),
    groups = new Map(),
    placed = [],
    labels = [];
  const key = (e) => [e.from, e.to].sort().join("\n");
  for (const e of edges) {
    for (const id of [e.from, e.to]) degree.set(id, (degree.get(id) || 0) + 1);
    if (!groups.has(key(e))) groups.set(key(e), []);
    groups.get(key(e)).push(e);
  }
  const nodes = [...byId.values()],
    size = (e) => [Math.ceil(e.width / CELL) * CELL, Math.ceil(e.height / (2 * CELL)) * 2 * CELL];
  // Las tarjetas colocadas a mano (`pin`) mandan: el resto se reparte alrededor.
  edges.forEach((e, i) => {
    if (!e.pin) return;
    const [width, height] = size(e),
      box = {
        x: Math.round(e.pin.x / CELL) * CELL,
        y: Math.round(e.pin.y / CELL) * CELL,
        width,
        height,
      };
    placed.push(box);
    labels[i] = box;
  });
  edges.forEach((e, i) => {
    if (e.pin) return;
    const a = byId.get(e.from),
      b = byId.get(e.to),
      group = groups.get(key(e)),
      [width, height] = size(e),
      flow = flowOf(a, b),
      vertical = flow & 1,
      // La tarjeta se alinea con el extremo menos concurrido del abanico.
      end = degree.get(e.from) < degree.get(e.to) ? a : b,
      spread =
        (group.indexOf(e) - (group.length - 1) / 2) * ((vertical ? width : height) + 2 * CELL),
      x = vertical
        ? end.x + end.width / 2 + spread
        : flow === 0
          ? (a.x + a.width + b.x) / 2
          : (b.x + b.width + a.x) / 2,
      y = vertical
        ? flow === 1
          ? (a.y + a.height + b.y) / 2
          : (b.y + b.height + a.y) / 2
        : end.y + end.height / 2 + spread,
      left = Math.round((x - width / 2) / CELL) * CELL,
      mid = Math.round(y / CELL) * CELL;
    let box;
    for (const [dx, dy] of offsets(vertical)) {
      box = { x: left + dx * CELL, y: mid - height / 2 + dy * CELL, width, height };
      if (
        !nodes.some((n) => overlaps(box, n, 3 * CELL)) &&
        !placed.some((p) => overlaps(box, p, 1.5 * CELL))
      )
        break;
    }
    placed.push(box);
    labels[i] = box;
  });
  return labels;
}

/* Puertos: un punto de anclaje distinto por arista en cada lado de cada nodo (0 der., 1 abajo, 2 izq., 3 arriba). */
function ports(byId, edges, labels) {
  const sides = new Map(),
    result = edges.map(() => []);
  edges.forEach((e, i) => {
    const a = byId.get(e.from),
      b = byId.get(e.to),
      flow = flowOf(a, b),
      overlap = overlapping(a, b);
    // Con los nodos solapados la arista da la vuelta por un mismo lado.
    for (const [end, node, side] of [
      [0, a, overlap ? 0 : flow],
      [1, b, overlap ? 0 : flow ^ 2],
    ]) {
      const key = node.id + "\n" + side;
      if (!sides.has(key)) sides.set(key, []);
      const c = labels[i];
      sides
        .get(key)
        .push({ i, end, node, side, at: side & 1 ? c.x + c.width / 2 : c.y + c.height / 2 });
    }
  });
  for (const list of sides.values()) {
    list.sort((a, b) => a.at - b.at || a.i - b.i);
    const { node, side } = list[0],
      vertical = side & 1,
      origin = vertical ? node.x : node.y,
      extent = vertical ? node.width : node.height,
      first = Math.ceil((origin + CELL) / CELL),
      last = Math.floor((origin + extent - CELL) / CELL),
      // Dos filas entre anclajes si caben; cada uno, lo más a la altura de su tarjeta.
      gap = Math.min(2, Math.floor((last - first) / Math.max(1, list.length - 1))),
      rows = list.map((p) => Math.round(p.at / CELL)),
      fixed = [node.x + node.width, node.y + node.height, node.x, node.y][side];
    for (let k = 0; k < rows.length; k++)
      rows[k] = Math.max(rows[k], k ? rows[k - 1] + gap : first);
    for (let k = rows.length - 1; k >= 0; k--)
      rows[k] = Math.min(rows[k], k < rows.length - 1 ? rows[k + 1] - gap : last);
    list.forEach((p, k) => {
      const at = rows[k] * CELL;
      result[p.i][p.end] = vertical ? { x: at, y: fixed, side } : { x: fixed, y: at, side };
    });
  }
  return result;
}

const STEPS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

function grid(rects) {
  const x0 = Math.floor(Math.min(...rects.map((r) => r.x)) / CELL) - 10,
    y0 = Math.floor(Math.min(...rects.map((r) => r.y)) / CELL) - 10,
    cols = Math.ceil(Math.max(...rects.map((r) => r.x + r.width)) / CELL) + 10 - x0 + 1,
    rows = Math.ceil(Math.max(...rects.map((r) => r.y + r.height)) / CELL) + 10 - y0 + 1,
    size = cols * rows,
    blocked = new Uint8Array(size),
    used = [new Uint8Array(size), new Uint8Array(size)];
  for (const r of rects)
    for (let y = Math.floor(r.y / CELL); y * CELL < r.y + r.height + CELL; y++)
      for (let x = Math.floor(r.x / CELL); x * CELL < r.x + r.width + CELL; x++)
        if (x * CELL > r.x - CELL && y * CELL > r.y - CELL) blocked[(y - y0) * cols + x - x0] = 1;
  return { x0, y0, cols, rows, blocked, used };
}

function push(heap, item) {
  let i = heap.push(item) - 1;
  while (i) {
    const up = (i - 1) >> 1;
    if (heap[up][0] <= item[0]) break;
    heap[i] = heap[up];
    i = up;
  }
  heap[i] = item;
}

function pop(heap) {
  const top = heap[0],
    last = heap.pop();
  if (heap.length) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= heap.length) break;
      if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
      if (heap[c][0] >= last[0]) break;
      heap[i] = heap[c];
      i = c;
    }
    heap[i] = last;
  }
  return top;
}

/** Camino entre dos puntos de la rejilla, saliendo y llegando en las direcciones dadas. */
function search(g, start, startDir, goal, goalDir) {
  const { cols, rows, blocked, used } = g,
    best = new Float64Array(cols * rows * 4).fill(Infinity),
    parent = new Int32Array(cols * rows * 4),
    gx = goal % cols,
    gy = (goal / cols) | 0,
    heap = [];
  const first = start * 4 + startDir;
  best[first] = 0;
  parent[first] = -1;
  push(heap, [0, 0, first]);
  let found = -1,
    foundCost = Infinity;
  while (heap.length) {
    const [estimate, cost, state] = pop(heap);
    if (estimate >= foundCost) break;
    if (cost > best[state]) continue;
    const at = state >> 2,
      dir = state & 3,
      x = at % cols,
      y = (at / cols) | 0;
    if (at === goal) {
      const total = cost + (dir === goalDir ? 0 : 4);
      if (total < foundCost) [found, foundCost] = [state, total];
      continue;
    }
    for (let d = 0; d < 4; d++) {
      if (d === (dir ^ 2)) continue;
      const nx = x + STEPS[d][0],
        ny = y + STEPS[d][1];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = ny * cols + nx,
        axis = d & 1,
        value =
          cost +
          1 +
          (d === dir ? 0 : 4) +
          (blocked[next] ? 500 : 0) +
          (used[axis][next] && (next !== goal || d !== goalDir) ? 60 : 0) +
          (used[axis ^ 1][next] ? 3 : 0),
        key = next * 4 + d;
      if (value >= best[key]) continue;
      best[key] = value;
      parent[key] = state;
      push(heap, [value + Math.abs(nx - gx) + Math.abs(ny - gy), value, key]);
    }
  }
  const path = [];
  for (let s = found; s >= 0; s = parent[s]) path.unshift(s >> 2);
  path.forEach((p, i) => {
    if (!i) return;
    const axis = Math.abs(p - path[i - 1]) === 1 ? 0 : 1;
    used[axis][p] = used[axis][path[i - 1]] = 1;
  });
  return path.map((p) => ({ x: (g.x0 + (p % cols)) * CELL, y: (g.y0 + ((p / cols) | 0)) * CELL }));
}

/** Quita los puntos intermedios de cada tramo recto. */
const simplify = (points) =>
  points.filter((p, i) => {
    const a = points[i - 1],
      b = points[i + 1];
    return !a || !b || !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
  });

/**
 * `nodes` son {id, x, y, width, height}; `edges` {from, to, width, height, pin?}. Devuelve, en el mismo
 * orden, {points, label} de cada arista.
 *
 * shortcut: la búsqueda es arista a arista; con cientos de aristas convendría trazar solo las
 * visibles o moverlo a un Web Worker.
 */
export function routeEdges(nodes, edges) {
  if (!edges.length) return [];
  const byId = new Map(nodes.map((n) => [n.id, n])),
    order = edges
      .map((e, i) => i)
      .sort((i, j) => {
        const [a, b, c, d] = [edges[i].from, edges[i].to, edges[j].from, edges[j].to].map((id) =>
          byId.get(id),
        );
        return a.x - c.x || a.y - c.y || b.x - d.x || b.y - d.y || i - j;
      }),
    sorted = order.map((i) => edges[i]),
    labels = placeLabels(byId, sorted),
    anchors = ports(byId, sorted, labels),
    g = grid([...nodes, ...labels]),
    index = (x, y) => (y / CELL - g.y0) * g.cols + x / CELL - g.x0,
    result = [];
  const ends = sorted.map((e, k) => {
    const label = labels[k],
      [from, to] = anchors[k],
      way = flowOf(byId.get(e.from), byId.get(e.to)),
      // Se cruza la tarjeta en el sentido del flujo: entra por un lado y sale por el opuesto.
      cx = label.x + label.width / 2,
      cy = label.y + label.height / 2,
      sides = [
        { x: label.x, y: cy },
        { x: cx, y: label.y },
        { x: label.x + label.width, y: cy },
        { x: cx, y: label.y + label.height },
      ],
      enter = sides[way],
      leave = sides[way ^ 2],
      [dx, dy] = STEPS[way],
      outside = (port) => {
        const [sx, sy] = STEPS[port.side];
        return {
          x:
            (sx > 0
              ? Math.ceil(port.x / CELL) + 1
              : sx < 0
                ? Math.floor(port.x / CELL) - 1
                : port.x / CELL) * CELL,
          y:
            (sy > 0
              ? Math.ceil(port.y / CELL) + 1
              : sy < 0
                ? Math.floor(port.y / CELL) - 1
                : port.y / CELL) * CELL,
        };
      };
    const points = [
      outside(from),
      { x: enter.x - dx * CELL, y: enter.y - dy * CELL },
      { x: leave.x + dx * CELL, y: leave.y + dy * CELL },
      outside(to),
    ];
    // Los arranques y llegadas quedan reservados antes de trazar ninguna arista.
    for (const p of points) g.used[way & 1][index(p.x, p.y)] = 1;
    return { label, from, to, way, enter, leave, points };
  });
  ends.forEach(({ label, from, to, way, enter, leave, points }, k) => {
    const [start, before, after, end] = points.map((p) => index(p.x, p.y)),
      head = search(g, start, from.side, before, way),
      tail = search(g, after, way, end, to.side ^ 2);
    result[order[k]] = {
      points: simplify([from, ...head, enter, leave, ...tail, to]).map(({ x, y }) => ({ x, y })),
      label,
    };
  });
  return result;
}
