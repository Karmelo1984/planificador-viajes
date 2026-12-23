/** Contenido y medidas de las tarjetas del grafo, y posiciones de sus nodos. */
import * as M from "../../domain/index.js";
import { duration, money } from "../utils/format.js";

/* Anchura estimada por carácter (en em), al alza para que el texto nunca desborde. */
const charWidth = (c) =>
  /[ .,:;'|!ijlíIJ·()]/.test(c)
    ? 0.36
    : /[mwMW@%—]/.test(c)
      ? 0.98
      : /[A-ZÁÉÓÚÑ€+]/.test(c)
        ? 0.76
        : 0.63;
const measure = (text, size) => [...text].reduce((n, c) => n + charWidth(c) * size, 0);

const PAD = 12;
const NAME_WIDTH = 220;
const STYLES = {
  name: { size: 16, height: 21 },
  title: { size: 13, height: 20 },
  sub: { size: 12, height: 17 },
  row: { size: 12, height: 18 },
  total: { size: 12, height: 25 },
  foot: { size: 11, height: 17 },
  sep: { size: 0, height: 9 },
};

/** Reparte un texto largo en líneas: nunca se recorta. */
function wrap(text, size, max) {
  const lines = [""];
  for (const word of text.split(/\s+/)) {
    const next = (lines.at(-1) + " " + word).trim();
    if (lines.at(-1) && measure(next, size) > max) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

function card(rows, minWidth, minHeight = 0, heightStep = 2 * M.CELL) {
  const lines = rows.flatMap((r) => {
    const max = { name: NAME_WIDTH, title: NAME_WIDTH - 50 }[r.type];
    // El importe acompaña a la primera línea del título.
    return max
      ? wrap(r.left, STYLES[r.type].size, max).map((left, i) => ({
          ...r,
          left,
          right: i ? "" : r.right,
        }))
      : [r];
  });
  const needed = lines.map((l) => {
    const size = STYLES[l.type].size,
      // El importe destacado se dibuja algo mayor.
      right = l.right ? measure(l.right, l.strong ? size + 2 : size) + 14 : 0;
    return measure(l.left || "", size) * 1.05 + right + 2 * PAD;
  });
  const step = 2 * M.CELL,
    content = lines.reduce((n, l) => n + STYLES[l.type].height, 0) + 12;
  return {
    lines,
    width: Math.ceil(Math.max(minWidth, ...needed) / step) * step,
    height: Math.ceil(Math.max(content, minHeight) / heightStep) * heightStep,
  };
}

/** Elementos <text> de una tarjeta, con origen en su esquina superior izquierda. */
export function cardText({ lines, width }, esc) {
  let y = 6;
  return lines
    .map((l) => {
      const { height } = STYLES[l.type],
        top = y,
        base = top + height / 2 + 4;
      y += height;
      if (l.type === "sep")
        return `<path class="card-sep" d="M${PAD} ${top + 4} H${width - PAD}"/>`;
      const x = l.type === "foot" ? width / 2 : PAD,
        band =
          l.type === "total"
            ? `<rect class="card-total" x="6" y="${top + 2}" width="${width - 12}" height="${height - 4}" rx="5"/>`
            : "";
      return (
        band +
        `<text class="card-${l.type}" x="${x}" y="${base}">${esc(l.left || "")}</text>` +
        (l.right
          ? `<text class="card-value${l.strong ? " card-price" : ""}" x="${width - PAD}" y="${base}">${esc(l.right)}</text>`
          : "")
      );
    })
    .join("");
}

function nodeCard(location, info, role, degree) {
  const cost = info.cost === null ? "Sin confirmar" : money(info.cost);
  return card(
    [
      { type: "name", left: location.name },
      { type: "sub", left: [location.city, info.offset, role].filter(Boolean).join(" · ") },
      { type: "sep" },
      { type: "row", left: "Llegadas", right: info.arrivals },
      { type: "row", left: "Salidas", right: info.departures },
      { type: "total", left: "Desde origen", right: cost, strong: true },
    ],
    192,
    // Altura suficiente para un anclaje por arista.
    (degree + 2) * M.CELL,
    M.CELL,
  );
}

const when = (value) => (value ? M.shortDay(value) + " · " + value.slice(11, 16) : "—");

function edgeCard(option, trip) {
  if (!option) return { ...card([{ type: "title", left: "Sin opciones" }], 144), info: null };
  const info = M.edgeInfo(option, trip),
    extra = info.companies.filter((c) => !option.name.includes(c)),
    // Sin disponibilidad independiente no hay precio suelto: solo existe dentro de la oferta.
    price = !info.standalone
      ? "Solo oferta"
      : info.total === null
        ? "Sin precio"
        : money(info.total);
  return {
    ...card(
      [
        {
          type: "title",
          left: [option.name, ...extra].join(" · "),
          right: price,
          strong: true,
        },
        { type: "sep" },
        { type: "row", left: "Salida", right: info.flexible ? "Flexible" : when(info.depart) },
        {
          type: "row",
          left: "Llegada",
          right: info.flexible
            ? info.duration
              ? "+ " + duration(info.duration)
              : "Según traslado"
            : when(info.arrive),
        },
        {
          type: "foot",
          left: info.flexible
            ? M.SCHEDULE_TYPES[info.type] + " · Estimado"
            : duration(info.duration),
        },
      ],
      168,
    ),
    info,
  };
}

export function roleOf(location, stops) {
  if (!stops.length) return "";
  if (M.matchesStop(location, stops[0])) return "Origen";
  return stops.slice(1).some((s) => M.matchesStop(location, s)) ? "Destino" : "";
}

/** Nodos y aristas (una por opción) con su tarjeta y sus medidas. */
export function graphModel(trip, layout = trip.layout) {
  const info = M.nodeInfo(trip),
    stops = M.requiredStops(trip.route);
  const edges = trip.connections.flatMap((c) =>
    (c.options.length ? c.options : [null]).map((option) => {
      const tag = edgeCard(option, trip);
      return {
        id: option?.id ?? c.id,
        c,
        option,
        pin: layout[option?.id ?? c.id],
        from: c.fromId,
        to: c.toId,
        card: tag,
        width: tag.width,
        height: tag.height,
      };
    }),
  );
  const nodes = trip.locations.map((l) => {
    const degree = Math.max(
        edges.filter((e) => e.from === l.id).length,
        edges.filter((e) => e.to === l.id).length,
      ),
      role = roleOf(l, stops),
      box = nodeCard(l, info.get(l.id), role, degree);
    return {
      id: l.id,
      location: l,
      role,
      info: info.get(l.id),
      card: box,
      width: box.width,
      height: box.height,
    };
  });
  return { nodes, edges };
}

/**
 * Da posición a los nodos del ámbito (`leg`, o el viaje completo) que no la tienen, sin mover los
 * demás. Si no hay ninguna, calcula la distribución del modo elegido para el lienzo `size`.
 * `focus` limita el cálculo a los nodos y conexiones del tramo.
 */
export function ensureLayout(trip, model, { leg = null, focus = null, size } = {}) {
  const layout = M.layoutFor(trip, leg),
    all = model || graphModel(trip, layout),
    nodes = focus ? all.nodes.filter((n) => focus.nodeIds.includes(n.id)) : all.nodes,
    edges = focus ? all.edges.filter((e) => focus.connectionIds.includes(e.c.id)) : all.edges;
  if (nodes.every((n) => layout[n.id])) return;
  if (nodes.some((n) => layout[n.id]))
    return void Object.assign(layout, M.placeMissing(nodes, edges, layout));
  const sequence = M.routeSequence(trip),
    mode = trip.layoutMode;
  Object.assign(
    layout,
    M.autoLayout(nodes, edges, {
      mode,
      // En un tramo solo se barajan las distribuciones lineales.
      modes: focus && mode === "auto" ? ["horizontal", "vertical"] : undefined,
      sequence: (leg === null ? sequence : sequence.slice(leg, leg + 2)).filter(Boolean),
      starts: leg === null ? M.startIds(trip) : [],
      size,
    }),
  );
}
