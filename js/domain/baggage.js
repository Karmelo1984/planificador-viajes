/** Recuento, cobertura y coste del equipaje. */
import { BAGS } from "../constants/baggage.js";
import { integer } from "./utils.js";
import { multiply, price, sumMoney } from "./money.js";

export const requiredBagTotal = (trip, k) =>
  trip.travelers * (trip.filters.requirements[k] || 0) + (trip.filters.groupRequirements[k] || 0);

/**
 * Admisión de una categoría, deducida de sus cantidades: sin ninguna cantidad es «sin confirmar»;
 * todo a cero, «no permitido»; en otro caso, «permitido».
 */
export const bagAdmission = (b) =>
  b.included === null && !b.added && !b.addedGroup
    ? "unknown"
    : b.included === 0 && !b.added && !b.addedGroup
      ? "denied"
      : "allowed";

export function bagCounts(b, travelers = 1) {
  const inc = integer(b?.included),
    add = integer(b?.added),
    group = integer(b?.addedGroup ?? 0);
  const extras = add === null || group === null ? null : add * travelers + group;
  return { extras, total: inc === null || extras === null ? null : inc * travelers + extras };
}

export function bagExtraCost(b, travelers, currency) {
  const { extras } = bagCounts(b, travelers);
  if (extras === 0) return 0;
  if (extras === null) return null;
  if (Array.isArray(b.piecePrices))
    return b.piecePrices.length === extras ? sumMoney(b.piecePrices.map(price), currency) : null;
  return multiply(b.extraPrice, extras, currency);
}

/** Estado del equipaje de un tipo frente a lo que necesitan los viajeros. */
export function bagCoverage(b, perPerson, group, travelers) {
  const { total } = bagCounts(b, travelers),
    required = perPerson * travelers + group,
    max = integer(b?.max);
  if (!bagValid(b, travelers)) return "incompatible";
  if (
    (max !== null && (max < perPerson || max * travelers < required)) ||
    (total !== null &&
      (total < required ||
        (integer(b.included) + integer(b.added) < perPerson &&
          extrasAssignable(b, perPerson, travelers) === false)))
  )
    return "insufficient";
  return total === null ? "unknown" : "ok";
}

function extrasAssignable(b, perPerson, travelers) {
  return (b.addedGroup ?? 0) >= Math.max(0, perPerson - (b.included + b.added)) * travelers;
}

export function bagTotal(s, k, travelers = 1) {
  return bagCounts(s.bags[k], travelers).total;
}

export function bagValid(bag, travelers = null) {
  if (!bag) return false;
  const max = integer(bag.max),
    inc = integer(bag.included),
    added = integer(bag.added),
    group = integer(bag.addedGroup ?? 0);
  if (max === null) return true;
  if (
    (inc !== null && inc > max) ||
    (added !== null && added > max) ||
    (inc !== null && added !== null && inc + added > max)
  )
    return false;
  return (
    travelers === null ||
    inc === null ||
    added === null ||
    group === null ||
    (inc + added) * travelers + group <= max * travelers
  );
}

export function bagStatus(s, req, travelers = 1, groupReq = {}) {
  let unknown = false;
  for (const k of Object.keys(BAGS)) {
    if (!req[k] && !groupReq[k]) continue;
    const status = bagCoverage(s.bags[k], req[k] || 0, groupReq[k] || 0, travelers);
    if (status === "insufficient" || status === "incompatible") return "insufficient";
    if (status === "unknown") unknown = true;
  }
  return unknown ? "unknown" : "ok";
}
