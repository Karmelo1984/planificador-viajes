/** Medidas objetivas de una distribución, calculadas sobre el trazado real de sus aristas. */
import { overlaps, routeEdges } from "./routing.js";

/** Márgenes con los que encuadra el grafo la vista: 30 unidades alrededor y la leyenda abajo. */
const FRAME = { x: 60, y: 120 };

const segments = (points) =>
  points.slice(1).map((b, i) => {
    const a = points[i],
      horizontal = a.y === b.y;
    return {
      horizontal,
      at: horizontal ? a.y : a.x,
      from: Math.min(horizontal ? a.x : a.y, horizontal ? b.x : b.y),
      to: Math.max(horizontal ? a.x : a.y, horizontal ? b.x : b.y),
    };
  });

const inside = (s, r) => {
  const [lo, hi, a, b] = s.horizontal
    ? [r.x, r.x + r.width, r.y, r.y + r.height]
    : [r.y, r.y + r.height, r.x, r.x + r.width];
  return s.at > a && s.at < b && s.from < hi && s.to > lo;
};

const cross = (s, t) =>
  s.horizontal !== t.horizontal && t.at > s.from && t.at < s.to && s.at > t.from && s.at < t.to;

/**
 * Solapes, aristas que atraviesan nodos o tarjetas ajenos, cruces entre aristas, longitud total,
 * factor de zoom necesario para encuadrarlo en `size` (sin ampliar por encima de 1) y fracción
 * del lienzo que ocupa una vez encuadrado.
 */
export function measure(nodes, edges, positions, size) {
  const placed = nodes.map((n) => ({ ...n, ...positions[n.id] })),
    routes = routeEdges(placed, edges),
    labels = routes.map((r) => r.label),
    boxes = [...placed, ...labels],
    lines = routes.map((r) => segments(r.points));
  let overlapCount = 0,
    through = 0,
    crossings = 0,
    length = 0;
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) if (overlaps(boxes[i], boxes[j])) overlapCount++;
  const index = new Map(placed.map((n, k) => [n.id, k]));
  edges.forEach((e, i) => {
    const mine = [index.get(e.from), index.get(e.to), placed.length + i];
    boxes.forEach((box, k) => {
      if (!mine.includes(k) && lines[i].some((s) => inside(s, box))) through++;
    });
    for (const s of lines[i]) length += s.to - s.from;
    for (let j = i + 1; j < lines.length; j++)
      for (const s of lines[i]) for (const t of lines[j]) if (cross(s, t)) crossings++;
  });
  const pts = routes.flatMap((r) => r.points),
    xs = [...boxes.flatMap((b) => [b.x, b.x + b.width]), ...pts.map((p) => p.x)],
    ys = [...boxes.flatMap((b) => [b.y, b.y + b.height]), ...pts.map((p) => p.y)],
    width = Math.max(...xs) - Math.min(...xs) + FRAME.x,
    height = Math.max(...ys) - Math.min(...ys) + FRAME.y,
    zoom = Math.min(1, size.width / width, size.height / height);
  return {
    overlaps: overlapCount,
    through,
    crossings,
    length,
    zoom,
    usage: Math.min(1, (width * zoom * height * zoom) / (size.width * size.height)),
  };
}
