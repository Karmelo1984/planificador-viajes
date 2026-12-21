/** Coste de trayectos, hoteles y opciones. */
import { BAGS } from "../constants/baggage.js";
import { multiply, price, sumKnown, sumMoney } from "./money.js";
import { connectionStatus } from "./places.js";
import { effectiveZone, gapMinutes, nights, segmentDuration, spanMinutes } from "./time.js";
import { allHotels, layovers, transportMinutes } from "./stops.js";
import { bagExtraCost, bagStatus, bagTotal } from "./baggage.js";
import { hotelDateError, optionRangeError, segmentDateError } from "./dates.js";

export function segmentCost(s, travelers, currency) {
  const forBasis = (value, basis) => multiply(value, basis === "person" ? travelers : 1, currency);
  const base = forBasis(s.basePrice, s.priceBasis),
    surcharge = s.historicSurcharge;
  // El suplemento histórico global sustituye a los precios por bulto: nunca se suman ambos.
  const fees = surcharge
    ? [forBasis(surcharge.amount, surcharge.basis)]
    : Object.values(s.bags).map((b) => bagExtraCost(b, travelers, currency));
  const knownFee = sumKnown(fees, currency),
    fee = fees.includes(null) ? null : knownFee;
  return { base, fee, knownFee, total: sumMoney([base, fee], currency) };
}

export function hotelCost(h, currency) {
  if (h.basis !== "night") return price(h.price);
  const n = nights(h.checkin, h.checkout);
  return n !== null && n > 0 ? multiply(h.price, h.rooms * n, currency) : null;
}

/** Resumen de una opción: coste, duración, equipaje y problemas de fechas o conexión. */
export function calculateOption(option, trip, now = new Date()) {
  const costs = [],
    baggageCosts = [],
    hotelCosts = [],
    currency = trip.currency;
  let costsMissing = 0,
    knownMinutes = 0,
    transportTotal = 0,
    transportMissing = 0,
    timesMissing = 0,
    insufficient = 0,
    unknown = 0,
    ok = 0,
    invalidReason = "",
    timeUnverified = false;
  // Se conserva el primer motivo de descarte encontrado.
  const reject = (reason) => (invalidReason ||= reason);
  const segments = option.segments,
    connections = [],
    dateRangeError = optionRangeError(option, trip.route);
  if (dateRangeError) reject("dates");
  const limits = Object.fromEntries(Object.keys(BAGS).map((k) => [k, Infinity]));
  const allKnown = Object.fromEntries(Object.keys(BAGS).map((k) => [k, true]));
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i],
      c = segmentCost(s, trip.travelers, currency),
      d = segmentDuration(s),
      status = bagStatus(s, trip.requirements, trip.travelers, trip.groupRequirements);
    costs.push(c.base, c.knownFee);
    baggageCosts.push(c.knownFee);
    if (c.total === null) costsMissing++;
    if (d === null) timesMissing++;
    else knownMinutes += d;
    const moving = transportMinutes(s);
    if (moving === null) transportMissing++;
    else transportTotal += moving;
    if (status === "insufficient") insufficient++;
    else if (status === "unknown") unknown++;
    else ok++;
    for (const k of Object.keys(BAGS)) {
      const n = bagTotal(s, k, trip.travelers);
      if (n === null) allKnown[k] = false;
      else limits[k] = Math.min(limits[k], n);
    }
    const absolute = spanMinutes(s);
    if (segmentDateError(s, now, trip.route) || (absolute !== null && absolute <= 0))
      reject("dates");
    if ((s.stops || []).some((x) => x.minutes === null || !x.city || !x.country))
      timeUnverified = true;
    if ((s.stops || []).some((x) => x.minutes !== null && x.minutes < option.minConnection))
      reject("connections");
    if (
      !s.depart ||
      !s.arrive ||
      absolute === null ||
      !s.originCountry ||
      !s.destinationCountry ||
      !effectiveZone(s, "depart") ||
      !effectiveZone(s, "arrive")
    )
      timeUnverified = true;
    if (i) {
      const prev = segments[i - 1],
        wait = gapMinutes(prev, s),
        station = connectionStatus(prev, s, wait, option.minConnection);
      if (station === "incompatible") reject("connections");
      if (wait === null || station === "unknown" || station === "transfer") timeUnverified = true;
      connections.push({ wait, status: station });
    }
  }
  let hotelNights = 0;
  for (const h of allHotels(option)) {
    const cost = hotelCost(h, currency),
      n = nights(h.checkin, h.checkout);
    if (option.hotels.includes(h) && hotelDateError(h, now, trip.route)) reject("lodging");
    if (cost === null) costsMissing++;
    else {
      costs.push(cost);
      hotelCosts.push(cost);
    }
    if (n !== null && n > 0) hotelNights += n;
    else timeUnverified = true;
    if (n !== null && n <= 0) reject("lodging");
  }
  const extra = price(option.extraPrice);
  costs.push(extra);
  if (extra === null) costsMissing++;
  const first = segments[0],
    last = segments[segments.length - 1];
  let elapsed = first && last ? spanMinutes(first, last) : null;
  const invalid = !!invalidReason;
  if (invalid || (elapsed !== null && elapsed <= 0)) elapsed = null;
  if (
    elapsed === null &&
    !timesMissing &&
    segments.length &&
    connections.every((c) => c.wait !== null && c.wait >= 0) &&
    !invalid
  )
    elapsed = knownMinutes + connections.reduce((sum, c) => sum + c.wait, 0);
  const minimums = Object.fromEntries(
    Object.keys(BAGS).map((k) => [k, allKnown[k] && limits[k] !== Infinity ? limits[k] : null]),
  );
  const knownCost = sumKnown(costs, currency);
  return {
    option,
    first,
    last,
    knownCost,
    total: segments.length && !costsMissing ? knownCost : null,
    costsMissing,
    baggageCost: sumKnown(baggageCosts, currency),
    hotelTotal: sumKnown(hotelCosts, currency),
    hotelNights,
    knownMinutes,
    dateRangeError,
    duration: elapsed,
    travelOnly: segments.length && !transportMissing ? transportTotal : null,
    timesMissing,
    insufficient,
    unknown,
    ok,
    minimums,
    invalid,
    invalidReason,
    timeUnverified,
    connections,
    segments: segments.length,
    layoverCount: segments.reduce((n, s) => n + layovers(s).length, 0),
  };
}
