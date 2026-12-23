/** Multigrafo de ubicaciones: cobertura de la ruta, combinaciones y ordenación. */
import { MAX_COMBINATIONS, MAX_EVALUATED_EDGES, MAX_SEARCH_STEPS } from "../constants/limits.js";
import { sumMoney } from "./money.js";
import { matchesStop, nodeKey, requiredStops, routeReady } from "./places.js";
import { gapMinutes, nights } from "./time.js";
import { calculateOption } from "./costs.js";
import { priceItinerary } from "./offers.js";
import { analysisTrip } from "./scope.js";
import { isFlexible, scheduleChoices, waitEstimate } from "./schedule.js";

function optionConnected(o) {
  return (
    o.segments.length > 0 &&
    o.segments.every(
      (seg, i) =>
        !i ||
        nodeKey(o.segments[i - 1].destination, o.segments[i - 1].destinationCountry) ===
          nodeKey(seg.origin, seg.originCountry),
    )
  );
}

/** Cada opción es una arista independiente entre dos ubicaciones. */
function graph(trip, now) {
  const out = new Map(),
    rev = new Map(),
    nodes = new Map(trip.locations.map((l) => [l.id, l]));
  const add = (map, k, v) => {
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(v);
  };
  for (const connection of trip.connections) {
    const origin = nodes.get(connection.fromId),
      target = nodes.get(connection.toId);
    if (!origin || !target || origin === target) continue;
    for (const option of connection.options.filter(optionConnected)) {
      const edge = {
        from: origin.id,
        to: target.id,
        origin,
        target,
        connection,
        ...calculateOption(option, trip, now),
      };
      add(out, edge.from, edge);
      add(rev, edge.to, edge);
    }
  }
  return { out, rev, nodes };
}

/** Alcanzables desde `starts`; con `stops`, sin expandir más allá de esos nodos. */
function reachable(g, starts, reverse = false, stops = new Set()) {
  const seen = new Set(starts),
    queue = [...seen],
    map = reverse ? g.rev : g.out;
  for (let i = 0; i < queue.length; i++) {
    if (stops.has(queue[i]) && !starts.includes(queue[i])) continue;
    for (const e of map.get(queue[i]) || []) {
      const k = reverse ? e.from : e.to;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(k);
      }
    }
  }
  return seen;
}

const matching = (g, stop) =>
  [...g.nodes.values()].filter((l) => matchesStop(l, stop)).map((l) => l.id);

/** Sin ubicación concreta se parte del domicilio de esa ciudad; si no hay, de cualquiera. */
function startNodes(g, stop) {
  const all = matching(g, stop),
    homes = all.filter((id) => g.nodes.get(id).type === "home");
  return homes.length ? homes : all;
}

/** Nodos de partida del viaje configurado. */
export function startIds(trip) {
  const [first] = requiredStops(trip.route);
  if (!first) return [];
  const nodes = new Map(trip.locations.map((l) => [l.id, l]));
  return startNodes({ nodes }, first);
}

/**
 * Ubicación que representa cada destino obligatorio, en orden de visita: la origen, el domicilio
 * si lo hay; el resto, la que más conexiones recibe (null si ninguna la cubre). Un regreso a la misma ubicación repite su id.
 */
export function routeSequence(trip) {
  const nodes = new Map(trip.locations.map((l) => [l.id, l])),
    count = (id, side) => trip.connections.filter((c) => c[side] === id).length;
  return requiredStops(trip.route).map((stop, i) => {
    const found = i ? matching({ nodes }, stop) : startNodes({ nodes }, stop),
      best = found.sort(
        (a, b) => count(b, "toId") - count(a, "toId") || count(b, "fromId") - count(a, "fromId"),
      )[0];
    return best ?? null;
  });
}

/** Caminos simples desde un nodo hasta la primera ubicación que cubra el destino. */
function searchPaths(g, start, targets, budget) {
  const back = reachable(g, targets, true),
    goals = new Set(targets),
    paths = [];
  if (!back.has(start)) return paths;
  const seen = new Set([start]),
    path = [];
  function walk(k) {
    if (budget.exceeded) return;
    if (++budget.steps > MAX_SEARCH_STEPS) {
      budget.exceeded = true;
      return;
    }
    if (path.length && goals.has(k)) {
      paths.push([...path]);
      if (paths.length > MAX_COMBINATIONS) budget.exceeded = true;
      return;
    }
    for (const edge of g.out.get(k) || []) {
      if (seen.has(edge.to) || !back.has(edge.to)) continue;
      seen.add(edge.to);
      path.push(edge);
      walk(edge.to);
      path.pop();
      seen.delete(edge.to);
      if (budget.exceeded) return;
    }
  }
  walk(start);
  return paths;
}

/** Un tramo se verifica con un camino de horarios fijos, equipaje y precios completos. */
function legChecks(paths, trip, stops, now) {
  const checks = { time: false, baggage: false, cost: false, verified: false };
  for (const path of paths) {
    const chosen = scheduleChoices([path], stops, trip.route.minConnection, now);
    const time = chosen.every((c, i) => {
        if (c.invalid) return false;
        if (!i) return true;
        const wait = gapMinutes(chosen[i - 1].last, c.first);
        return (
          wait === null || wait >= Math.max(trip.route.minConnection, c.option.boardingMargin || 0)
        );
      }),
      baggage = chosen.every((c) => !c.insufficient && !c.unknown),
      cost = chosen.every((c) => c.total !== null);
    checks.time ||= time;
    checks.baggage ||= baggage;
    checks.cost ||= cost;
    checks.verified ||=
      time && baggage && cost && chosen.every((c) => !c.estimated && !c.timeUnverified);
    if (checks.verified) break;
  }
  return checks;
}

/** Enlace que podría completar un tramo: desde lo alcanzable hasta lo que llega al destino. */
function missingLink(g, forward, targets, from, to) {
  const goals = new Set(targets),
    origin = [...forward].at(-1),
    entry = [...reachable(g, targets, true)].filter((k) => !goals.has(k) && !forward.has(k)).at(-1);
  return { from: g.nodes.get(origin) || from, to: g.nodes.get(entry) || to };
}

export const LEG_STATUS = {
  uncovered: "Sin cubrir",
  partial: "Parcialmente cubierto",
  covered: "Cubierto",
  verified: "Verificado",
  incompatible: "Con incompatibilidades",
};

/**
 * Elementos que se muestran al enfocar un tramo: caminos completos, rutas parciales que salen
 * de su origen o llegan a su destino, y las conexiones aún sin opciones entre ellos.
 */
function relevant(trip, g, starts, targets, paths, covered) {
  const ids = new Set([
    ...starts,
    ...targets,
    ...paths.flat().flatMap((e) => [e.from, e.to]),
    ...reachable(g, starts, false, new Set(targets)),
    // Con el tramo cubierto, lo que llega al destino ya está en sus caminos.
    ...(covered ? [] : reachable(g, targets, true, new Set(starts))),
  ]);
  return {
    nodeIds: [...ids],
    connectionIds: trip.connections
      .filter((c) => ids.has(c.fromId) && ids.has(c.toId))
      .map((c) => c.id),
  };
}

/** Estado de cada tramo obligatorio: caminos dirigidos y, aparte, comprobaciones. */
export const coverage = (stored, now = new Date()) => legCoverage(analysisTrip(stored, "all"), now);

function legCoverage(trip, now) {
  const stops = requiredStops(trip.route),
    g = graph(trip, now),
    budget = { steps: 0, exceeded: false },
    legs = [];
  let starts = stops.length ? startNodes(g, stops[0]) : [];
  for (let i = 1; i < stops.length; i++) {
    const from = stops[i - 1],
      to = stops[i],
      targets = matching(g, to),
      forward = reachable(g, starts),
      reached = targets.filter((t) => forward.has(t) && !starts.includes(t)),
      covered = reached.length > 0,
      paths = [],
      seen = new Set();
    if (covered)
      for (const start of starts)
        for (const path of searchPaths(g, start, targets, budget)) {
          paths.push(path);
          // Rutas físicas distintas: varias opciones de una misma conexión cuentan una vez.
          seen.add(path.map((e) => e.connection.id).join());
        }
    const touched = starts.some((s) => g.out.has(s)) || targets.some((t) => g.rev.has(t)),
      checks = legChecks(paths, trip, [from, to], now);
    legs.push({
      from,
      to,
      covered,
      status: covered
        ? !checks.time
          ? "incompatible"
          : checks.verified
            ? "verified"
            : "covered"
        : touched
          ? "partial"
          : "uncovered",
      checks,
      routeCount: seen.size,
      suggestion: covered ? null : missingLink(g, forward, targets, from, to),
      ...relevant(trip, g, starts, targets, paths, covered),
    });
    starts = covered ? reached : targets;
  }
  return {
    configured: routeReady(trip.route),
    legs,
    covered: legs.filter((l) => l.covered).length,
    total: legs.length,
  };
}

/** Motivos de descarte de una combinación, con su texto para la interfaz. */
export const DISCARD_REASONS = {
  dates: "por fechas u horarios",
  connections: "por conexiones",
  stays: "por estancias mínimas",
  lodging: "por alojamiento",
  repeated: "por repetir una opción",
  commercial: "por condiciones de contratación",
};

/** Combinaciones válidas del viaje completo o de un tramo (`scope`), según los criterios del viaje. */
export function combine(stored, now = new Date(), scope = "all") {
  const trip = analysisTrip(stored, scope),
    cov = legCoverage(trip, now);
  const failure = (reason, potential = 0, rejected = 0) => ({
    results: [],
    potential,
    rejected,
    discarded: {},
    reason,
    coverage: cov,
  });
  if (!cov.configured)
    return failure("Configura el origen, los destinos obligatorios y el tipo de viaje.");
  if (cov.covered < cov.total)
    return failure("Hay tramos obligatorios sin cubrir. Añade conexiones al grafo.");
  const stops = requiredStops(trip.route),
    g = graph(trip, now),
    budget = { steps: 0, exceeded: false },
    memo = new Map();
  const pathsFrom = (i, start) => {
    const key = i + "|" + start;
    if (!memo.has(key)) memo.set(key, searchPaths(g, start, matching(g, stops[i + 1]), budget));
    return memo.get(key);
  };
  // Cada tramo empieza donde terminó el anterior: no se salta entre estaciones de una ciudad.
  const counts = new Map();
  const count = (i, start) => {
    if (i === stops.length - 1) return 1;
    const key = i + "|" + start;
    if (!counts.has(key)) {
      let total = 0;
      for (const path of pathsFrom(i, start)) {
        total += count(i + 1, path.at(-1).to);
        if (budget.exceeded) break;
      }
      counts.set(key, total);
    }
    return counts.get(key);
  };
  const starts = startNodes(g, stops[0]),
    potential = starts.reduce((n, start) => n + count(0, start), 0);
  if (budget.exceeded || potential > MAX_COMBINATIONS)
    return failure(
      "Se ha superado el límite de búsqueda exhaustiva (20.000 combinaciones o 200.000 expansiones). Reduce las conexiones u opciones.",
      potential,
    );
  const results = [],
    discarded = {};
  let rejected = 0,
    evaluatedEdges = 0,
    workLimit = false;
  function evaluate(raw) {
    const chosen = scheduleChoices(raw, stops, trip.route.minConnection, now);
    let offset = 0;
    const paths = raw.map((p) => chosen.slice(offset, (offset += p.length)));
    const first = chosen[0].first,
      last = chosen.at(-1).last;
    if (new Set(chosen.map((c) => c.option.id)).size !== chosen.length) return "repeated";
    let uncertain = false,
      edgeIndex = 0,
      previous = null,
      routeDuration = 0,
      durationComplete = true;
    const stays = [],
      transfers = [],
      legDetails = [];
    if ((trip.route.earliestDate && !first.depart) || (trip.route.latestDate && !last.arrive))
      uncertain = true;
    for (let legIndex = 0; legIndex < paths.length; legIndex++) {
      const path = paths[legIndex];
      let legMinutes = 0,
        known = true;
      for (let j = 0; j < path.length; j++) {
        const c = path[j];
        if (c.invalid) return c.invalidReason;
        uncertain = uncertain || c.timeUnverified;
        const firstDate = c.first.depart?.slice(0, 10),
          lastDate = c.last.arrive?.slice(0, 10);
        if (
          c.option.hotels.some(
            (h) =>
              (h.location === "transit" &&
                ((firstDate && h.checkin && h.checkin < firstDate) ||
                  (lastDate && h.checkout && h.checkout > lastDate))) ||
              (h.location === "destination" && lastDate && h.checkin && h.checkin < lastDate),
          )
        )
          return "lodging";
        if (previous) {
          const mandatory = j === 0,
            wait = gapMinutes(previous.last, c.first);
          const stay = nights(previous.last.arrive, c.first.depart),
            minimum = mandatory ? stops[legIndex].minNights : 0;
          const margin = Math.max(trip.route.minConnection, c.option.boardingMargin || 0);
          if (wait !== null && wait < margin) return "connections";
          if (mandatory && stay !== null && stay < minimum) return "stays";
          // Sin horas estimables (todo flexible) no se puede comprobar el enlace.
          if (wait === null || (mandatory && stay === null)) uncertain = true;
          const prevDate = previous.last.arrive?.slice(0, 10),
            depDate = c.first.depart?.slice(0, 10),
            hotels = previous.option.hotels.filter((h) => h.location === "destination");
          if (
            hotels.some(
              (h) =>
                (prevDate && h.checkin && h.checkin < prevDate) ||
                (depDate && h.checkout && h.checkout > depDate),
            )
          )
            return "lodging";
          if (hotels.some((h) => !h.checkin || !h.checkout || !prevDate || !depDate))
            uncertain = true;
          stays[edgeIndex - 1] = mandatory ? stay : null;
          transfers[edgeIndex - 1] = {
            mandatory,
            wait,
            nights: mandatory ? stay : null,
            place: c.origin.name,
          };
          if (!mandatory) {
            if (wait === null && isFlexible(c.option))
              legMinutes += waitEstimate(c.option.schedule);
            else if (wait === null) known = false;
            else legMinutes += wait;
          }
        }
        if (c.duration === null) known = false;
        else legMinutes += c.duration;
        previous = c;
        edgeIndex++;
      }
      if (!known) durationComplete = false;
      else routeDuration += legMinutes;
      legDetails.push({
        from: stops[legIndex],
        to: stops[legIndex + 1],
        choices: path,
        duration: known ? legMinutes : null,
      });
    }
    const priced = priceItinerary(trip, chosen);
    if (!priced) return "commercial";
    const total = (key) =>
        sumMoney(
          chosen.map((c) => c[key]),
          trip.currency,
        ),
      span = nights(first.depart, last.arrive);
    return {
      id: chosen.map((c) => c.option.id).join("|"),
      choices: chosen,
      legs: legDetails,
      stays,
      transfers,
      knownCost: priced.knownCost,
      // Con una oferta, el total solo es firme si lo son su precio y el resto de importes.
      total: priced.total,
      commercial: priced,
      duration: durationComplete ? routeDuration : null,
      baggageCost: total("baggageCost"),
      hotelTotal: total("hotelTotal"),
      hotelNights: chosen.reduce((n, c) => n + c.hotelNights, 0),
      insufficient: chosen.reduce((n, c) => n + c.insufficient, 0),
      unknown: chosen.reduce((n, c) => n + c.unknown, 0),
      segments: chosen.reduce((n, c) => n + c.segments, 0),
      layoverCount: chosen.reduce((n, c) => n + c.layoverCount, 0),
      uncertain,
      estimated: chosen.some((c) => c.estimated),
      depart: first.depart,
      arrive: last.arrive,
      nights: span !== null && span >= 0 ? span : null,
    };
  }
  function visit(i, start, paths) {
    if (workLimit) return;
    if (i === stops.length - 1) {
      evaluatedEdges += paths.reduce((sum, p) => sum + p.length, 0);
      if (evaluatedEdges > MAX_EVALUATED_EDGES) {
        workLimit = true;
        return;
      }
      const r = evaluate(paths);
      if (typeof r !== "string") results.push(r);
      else {
        rejected++;
        discarded[r] = (discarded[r] || 0) + 1;
      }
      return;
    }
    for (const path of pathsFrom(i, start)) {
      visit(i + 1, path.at(-1).to, [...paths, path]);
      if (workLimit) return;
    }
  }
  for (const start of starts) visit(0, start, []);
  if (workLimit)
    return failure(
      "Se ha superado el límite de evaluación de 500.000 aristas. Reduce el número de rutas u opciones.",
      potential,
    );
  return {
    results,
    potential,
    rejected,
    discarded,
    coverage: cov,
    reason: results.length
      ? ""
      : "La red cubre los destinos, pero no existe una combinación compatible. Descartadas: " +
        Object.entries(discarded)
          .map(([k, n]) => n + " " + DISCARD_REASONS[k])
          .join(", ") +
        ".",
  };
}

/** Ordena resultados por precio, duración, equipaje o noches sin mutar la lista. */
export function rank(results, sort) {
  const v = (n) => (n === null ? Infinity : n),
    cmp = (a, b) => (a === b ? 0 : a < b ? -1 : 1);
  const bag = (r) => (r.insufficient ? 2 : r.unknown ? 1 : 0);
  return [...results].sort((a, b) => {
    if (sort === "duration")
      return cmp(v(a.duration), v(b.duration)) || cmp(v(a.total), v(b.total));
    if (sort === "nights") return cmp(v(a.nights), v(b.nights)) || cmp(v(a.total), v(b.total));
    if (sort === "baggage") return bag(a) - bag(b) || cmp(v(a.total), v(b.total));
    return cmp(v(a.total), v(b.total)) || cmp(v(a.duration), v(b.duration));
  });
}
