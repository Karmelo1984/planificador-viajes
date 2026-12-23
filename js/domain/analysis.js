/**
 * Análisis del comparador: construye el viaje que ve el motor (criterios + ámbito),
 * filtra y ordena los resultados y destaca las mejores alternativas.
 */
import { combine } from "./graph.js";

/** Combinaciones del ámbito activo; marca las que dependen de completar una oferta. */
export function compare(trip, now = new Date()) {
  const result = combine(trip, now, trip.filters.scope);
  for (const r of result.results) r.conditional = r.choices.some((c) => c.option.conditional);
  return result;
}

const transfers = (r) => r.segments - r.legs.length + r.layoverCount;
export { transfers as transferCount };

const bagState = (r) => (r.insufficient ? "incompatible" : r.unknown ? "pending" : "compatible");
export { bagState };

/** Aplica los filtros opcionales; los filtros neutros no descartan nada. */
export function applyFilters(results, filters) {
  return results.filter(
    (r) =>
      (filters.maxBudget === null || (r.total !== null && r.total <= filters.maxBudget)) &&
      (filters.maxDuration === null ||
        (r.duration !== null && r.duration <= filters.maxDuration)) &&
      (filters.maxTransfers === null || transfers(r) <= filters.maxTransfers) &&
      (!filters.modes.length ||
        r.choices.every((c) => c.option.segments.every((s) => filters.modes.includes(s.mode)))) &&
      (filters.schedule !== "confirmed" || (!r.uncertain && !r.estimated)) &&
      (filters.baggage === "any" ||
        (filters.baggage === "noconflict" ? !r.insufficient : bagState(r) === "compatible")),
  );
}

const v = (n) => (n === null ? Infinity : n);
const cmp = (a, b) => (a === b ? 0 : a < b ? -1 : 1);
const BAG_RANK = { compatible: 0, pending: 1, incompatible: 2 };

/** Ordena sin mutar la lista. Criterios: price, duration, transfers, baggage, nights. */
export function sortResults(results, sort) {
  return [...results].sort((a, b) => {
    if (sort === "duration")
      return cmp(v(a.duration), v(b.duration)) || cmp(v(a.total), v(b.total));
    if (sort === "transfers") return cmp(transfers(a), transfers(b)) || cmp(v(a.total), v(b.total));
    if (sort === "nights") return cmp(v(a.nights), v(b.nights)) || cmp(v(a.total), v(b.total));
    if (sort === "baggage")
      return BAG_RANK[bagState(a)] - BAG_RANK[bagState(b)] || cmp(v(a.total), v(b.total));
    return cmp(v(a.total), v(b.total)) || cmp(v(a.duration), v(b.duration));
  });
}

/** Ids de las mejores alternativas por criterio (solo con datos conocidos). */
export function highlights(results) {
  const best = (list, key) => {
    const known = list.filter((r) => key(r) !== null);
    if (!known.length) return null;
    const min = Math.min(...known.map(key));
    return known.find((r) => key(r) === min).id;
  };
  return {
    cheapest: best(results, (r) => r.total),
    fastest: best(results, (r) => r.duration),
    fewestTransfers: best(results, transfers),
    bagCompatible: best(
      results.filter((r) => bagState(r) === "compatible"),
      (r) => r.total,
    ),
  };
}

/** Motivos concretos cuando no hay alternativas tras filtrar. */
export function emptyReasons(all, filtered, filters, engineReason = "") {
  if (!all.length) return [engineReason || "No hay combinaciones compatibles en este ámbito."];
  if (filtered.length) return [];
  const reasons = [];
  const none = (test, text) => all.every((r) => !test(r)) && reasons.push(text);
  if (filters.maxBudget !== null)
    none(
      (r) => r.total !== null && r.total <= filters.maxBudget,
      "Ninguna alternativa cabe en el presupuesto máximo.",
    );
  if (filters.maxDuration !== null)
    none(
      (r) => r.duration !== null && r.duration <= filters.maxDuration,
      "Ninguna alternativa respeta la duración máxima.",
    );
  if (filters.maxTransfers !== null)
    none(
      (r) => transfers(r) <= filters.maxTransfers,
      "Ninguna alternativa respeta el número máximo de transbordos.",
    );
  if (filters.modes.length)
    none(
      (r) => r.choices.every((c) => c.option.segments.every((s) => filters.modes.includes(s.mode))),
      "Ninguna alternativa usa solo los medios admitidos.",
    );
  if (filters.schedule === "confirmed")
    none(
      (r) => !r.uncertain && !r.estimated,
      "Ninguna alternativa tiene todos los horarios confirmados.",
    );
  if (filters.baggage !== "any")
    none(
      (r) => (filters.baggage === "noconflict" ? !r.insufficient : bagState(r) === "compatible"),
      "Ninguna alternativa es compatible con el equipaje requerido.",
    );
  return reasons.length ? reasons : ["Los filtros combinados descartan todas las alternativas."];
}

/** ¿Sigue siendo válido el itinerario elegido? Devuelve la combinación o el motivo del aviso. */
export function resolveItinerary(trip, now = new Date()) {
  const sel = trip.itinerary;
  if (!sel) return null;
  const result = combine(trip, now, sel.scope),
    found = result.results.find((r) => r.id === sel.id);
  return found
    ? { combination: found, partial: sel.scope !== "all", valid: true }
    : { combination: null, partial: sel.scope !== "all", valid: false };
}
