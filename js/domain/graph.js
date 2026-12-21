/** Grafo de conexiones: cobertura de la ruta, combinaciones y ordenación. */
import { MAX_COMBINATIONS, MAX_EVALUATED_EDGES, MAX_SEARCH_STEPS } from "../constants/limits.js";
import { sumMoney } from "./money.js";
import {
  coversStage,
  knownCountry,
  node,
  nodeKey,
  requiredStops,
  routeReady,
  stationStatus,
} from "./places.js";
import { gapMinutes, nights } from "./time.js";
import { calculateOption } from "./costs.js";

function optionConnected(o) {
  return o.segments.every(
    (seg, i) =>
      !i ||
      nodeKey(o.segments[i - 1].destination, o.segments[i - 1].destinationCountry) ===
        nodeKey(seg.origin, seg.originCountry),
  );
}

function graph(trip, withWeights = false, now = new Date()) {
  const out = new Map(),
    rev = new Map(),
    nodes = new Map();
  const add = (map, k, v) => {
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(v);
  };
  for (const stop of requiredStops(trip.route)) nodes.set(nodeKey(stop.city, stop.country), stop);
  for (const stage of trip.stages) {
    if (!knownCountry(stage.originCountry) || !knownCountry(stage.destinationCountry)) continue;
    const from = nodeKey(stage.origin, stage.originCountry),
      to = nodeKey(stage.destination, stage.destinationCountry);
    if (from === to) continue;
    nodes.set(from, node(stage.origin, stage.originCountry));
    nodes.set(to, node(stage.destination, stage.destinationCountry));
    for (const option of stage.options.filter((o) => coversStage(stage, o) && optionConnected(o))) {
      const edge = {
        from,
        to,
        stage,
        option,
        ...(withWeights ? calculateOption(option, trip, now) : {}),
      };
      add(out, from, edge);
      add(rev, to, edge);
    }
  }
  return { out, rev, nodes };
}

function reachable(g, start, reverse = false) {
  const seen = new Set([start]),
    queue = [start],
    map = reverse ? g.rev : g.out;
  for (let i = 0; i < queue.length; i++)
    for (const e of map.get(queue[i]) || []) {
      const k = reverse ? e.from : e.to;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(k);
      }
    }
  return seen;
}

/** Qué tramos obligatorios tienen un camino dirigido, sin mirar horarios. */
export function coverage(trip) {
  const stops = requiredStops(trip.route),
    g = graph(trip),
    legs = [];
  for (let i = 1; i < stops.length; i++) {
    const from = stops[i - 1],
      to = stops[i],
      a = nodeKey(from.city, from.country),
      b = nodeKey(to.city, to.country);
    const forward = reachable(g, a),
      back = reachable(g, b, true),
      covered = forward.has(b);
    const suggestions = [];
    if (!covered) {
      const exits = [...forward].reverse(),
        entries = [...back].filter((k) => k !== b);
      for (const x of exits)
        for (const y of entries) {
          if (x === y || suggestions.length >= 3) continue;
          suggestions.push({ from: g.nodes.get(x) || from, to: g.nodes.get(y) || to });
        }
      if (!suggestions.length) suggestions.push({ from, to });
    }
    legs.push({ from, to, covered, suggestions });
  }
  return {
    configured: routeReady(trip.route),
    legs,
    covered: legs.filter((l) => l.covered).length,
    total: legs.length,
  };
}

function searchPaths(g, start, end, budget) {
  const back = reachable(g, end, true),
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
    if (k === end) {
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

/** Motivos de descarte de una combinación, con su texto para la interfaz. */
export const DISCARD_REASONS = {
  dates: "por fechas u horarios",
  connections: "por conexiones",
  stays: "por estancias mínimas",
  lodging: "por alojamiento",
  repeated: "por repetir una oferta",
};

/** Todas las combinaciones válidas que cubren la ruta; nunca devuelve resultados parciales. */
export function combine(trip, now = new Date()) {
  const cov = coverage(trip);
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
    g = graph(trip, true, now),
    budget = { steps: 0, exceeded: false },
    legs = [];
  let potential = 1;
  for (let i = 1; i < stops.length; i++) {
    const paths = searchPaths(
      g,
      nodeKey(stops[i - 1].city, stops[i - 1].country),
      nodeKey(stops[i].city, stops[i].country),
      budget,
    );
    potential *= paths.length;
    if (budget.exceeded || potential > MAX_COMBINATIONS)
      return failure(
        "Se ha superado el límite de búsqueda exhaustiva (20.000 combinaciones o 200.000 expansiones). Reduce las conexiones u opciones.",
        potential,
      );
    cov.legs[i - 1].pathCount = paths.length;
    legs.push(paths);
  }
  const results = [],
    discarded = {};
  let rejected = 0,
    evaluatedEdges = 0,
    workLimit = false;
  function evaluate(paths) {
    const chosen = paths.flat(),
      first = chosen[0].first,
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
          if (wait !== null && wait < trip.route.minConnection) return "connections";
          if (mandatory && stay !== null && stay < minimum) return "stays";
          const station = mandatory ? null : stationStatus(previous.last, c.first);
          // A change in terminal/station is only an unverified connection, not a fictional free transfer.
          if (wait === null || (mandatory && stay === null) || (!mandatory && station !== "same"))
            uncertain = true;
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
            station,
            nights: mandatory ? stay : null,
            city: c.stage.origin,
          };
          if (!mandatory) {
            if (wait === null) known = false;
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
    const total = (key) =>
        sumMoney(
          chosen.map((c) => c[key]),
          trip.currency,
        ),
      totalKnown = total("knownCost"),
      span = nights(first.depart, last.arrive);
    return {
      id: chosen.map((c) => c.option.id).join("|"),
      choices: chosen,
      legs: legDetails,
      stays,
      transfers,
      knownCost: totalKnown,
      total: chosen.every((c) => c.total !== null) ? totalKnown : null,
      duration: durationComplete ? routeDuration : null,
      baggageCost: total("baggageCost"),
      hotelTotal: total("hotelTotal"),
      hotelNights: chosen.reduce((n, c) => n + c.hotelNights, 0),
      insufficient: chosen.reduce((n, c) => n + c.insufficient, 0),
      unknown: chosen.reduce((n, c) => n + c.unknown, 0),
      segments: chosen.reduce((n, c) => n + c.segments, 0),
      layoverCount: chosen.reduce((n, c) => n + c.layoverCount, 0),
      uncertain,
      depart: first.depart,
      arrive: last.arrive,
      nights: span !== null && span >= 0 ? span : null,
    };
  }
  function visit(i, paths) {
    if (workLimit) return;
    if (i === legs.length) {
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
    for (const path of legs[i]) {
      visit(i + 1, [...paths, path]);
      if (workLimit) return;
    }
  }
  visit(0, []);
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
