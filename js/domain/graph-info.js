/** Valores informativos de las tarjetas de nodos y aristas. No intervienen en los cálculos. */
import { calculateOption } from "./costs.js";
import { startIds } from "./graph.js";
import { sumMoney } from "./money.js";
import { offersOf } from "./offers.js";
import { isFlexible } from "./schedule.js";
import { effectiveOffset, spanMinutes, today, zoneOffset } from "./time.js";

/** «DD/MM» de una fecha local. */
export const shortDay = (value) => value.slice(8, 10) + "/" + value.slice(5, 7);

/** Primera y última hora; la fecha se antepone si hay varios días o difiere de la de referencia. */
function range(times, reference) {
  if (!times.length) return "";
  const sorted = [...times].sort(),
    first = sorted[0],
    last = sorted.at(-1),
    sameDay = first.slice(0, 10) === last.slice(0, 10),
    dated = !sameDay || (reference && first.slice(0, 10) !== reference),
    full = (v) => shortDay(v) + " · " + v.slice(11, 16);
  if (first === last) return dated ? full(first) : first.slice(11, 16);
  if (!sameDay) return full(first) + "–" + full(last);
  return (dated ? full(first) : first.slice(11, 16)) + "–" + last.slice(11, 16);
}

/** Menor coste conocido desde el origen sumando precios totales del grupo. */
function costs(trip, options) {
  const best = new Map(startIds(trip).map((id) => [id, 0]));
  // Importes no negativos: se relajan las aristas hasta que no mejora ninguna.
  for (let changed = true; changed;) {
    changed = false;
    for (const { connection, option, calculated } of options) {
      const base = best.get(connection.fromId);
      // Una opción que solo existe dentro de una oferta no da un coste firme por sí sola.
      if (base === undefined || calculated.total === null || !option.standalone) continue;
      const total = sumMoney([base, calculated.total], trip.currency);
      if (!best.has(connection.toId) || total < best.get(connection.toId)) {
        best.set(connection.toId, total);
        changed = true;
      }
    }
  }
  return best;
}

/** Por ubicación: {offset, arrivals, departures, cost}. `cost` null es «sin confirmar». */
export function nodeInfo(trip, now = new Date()) {
  const options = trip.connections.flatMap((connection) =>
      connection.options.map((option) => ({
        connection,
        option,
        calculated: calculateOption(option, trip, now),
      })),
    ),
    fixed = options.filter((x) => !isFlexible(x.option) && x.option.segments.length),
    reference =
      fixed
        .map((x) => x.calculated.first.depart)
        .filter(Boolean)
        .sort()[0]
        ?.slice(0, 10) || "",
    best = costs(trip, options);
  return new Map(
    trip.locations.map((location) => {
      const offsets = new Set();
      const side = (end, segment, field, flexibleText) => {
        const list = options.filter((x) => x.connection[end] === location.id),
          times = [];
        for (const { option } of list.filter((x) => !isFlexible(x.option))) {
          const s = option.segments[segment === "first" ? 0 : option.segments.length - 1];
          if (!s?.[field]) continue;
          times.push(s[field]);
          const offset = effectiveOffset(s, field);
          if (offset) offsets.add(offset);
        }
        return (
          [range(times, reference), list.some((x) => isFlexible(x.option)) && flexibleText]
            .filter(Boolean)
            .join(" · ") || "—"
        );
      };
      const arrivals = side("toId", "last", "arrive", "Según traslado"),
        departures = side("fromId", "first", "depart", "Flexible");
      if (!offsets.size && location.zone) {
        const day = reference || trip.route.earliestDate || today(location.zone, now),
          offset = zoneOffset(day + "T12:00", location.zone);
        if (offset) offsets.add(offset);
      }
      return [
        location.id,
        {
          offset: offsets.size ? "UTC" + [...offsets].sort().join("/") : "",
          arrivals,
          departures,
          cost: best.get(location.id) ?? null,
        },
      ];
    }),
  );
}

/** Datos de la tarjeta de una opción: horas locales de cada extremo y duración absoluta. */
export function edgeInfo(option, trip, now = new Date()) {
  const c = calculateOption(option, trip, now),
    flexible = isFlexible(option),
    elapsed = !flexible && c.first ? spanMinutes(c.first, c.last) : null;
  return {
    flexible,
    type: option.schedule.type,
    companies: [...new Set(option.segments.map((s) => s.company).filter(Boolean))],
    total: c.total,
    standalone: option.standalone,
    offers: offersOf(trip, option.id),
    depart: flexible ? "" : c.first?.depart || "",
    arrive: flexible ? "" : c.last?.arrive || "",
    duration: flexible
      ? option.schedule.duration || null
      : (c.duration ?? (elapsed > 0 ? elapsed : null)),
  };
}
