/** Coste de trayectos, hoteles y opciones. */
import { BAGS } from "../constants/baggage.js";
import { multiply, price, sumKnown, sumMoney } from "./money.js";
import { connectionStatus } from "./places.js";
import { effectiveZone, gapMinutes, nights, segmentDuration, spanMinutes } from "./time.js";
import { allHotels, layovers, transportMinutes } from "./stops.js";
import { isFlexible } from "./schedule.js";
import { bagAdmission, bagExtraCost, bagStatus, bagTotal } from "./baggage.js";
import { hotelDateError, optionRangeError, segmentDateError } from "./dates.js";

export function segmentCost(s, travelers, currency) {
  const forBasis = (value, basis) => multiply(value, basis === "person" ? travelers : 1, currency);
  const base = forBasis(s.basePrice, s.priceBasis),
    surcharge = s.historicSurcharge;
  // El suplemento histórico global sustituye a los precios por bulto: nunca se suman ambos.
  const fees = surcharge
    ? [forBasis(surcharge.amount, surcharge.basis)]
    : // Solo una categoría permitida puede tener extras de pago; las demás no aportan coste.
      Object.values(s.bags).map((b) =>
        bagAdmission(b) === "allowed" ? bagExtraCost(b, travelers, currency) : 0,
      );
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
    fares = [],
    baggageCosts = [],
    hotelCosts = [],
    currency = trip.currency;
  let costsMissing = 0,
    ancillaryMissing = 0,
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
  const flexible = isFlexible(option);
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
      status = bagStatus(
        s,
        trip.filters.requirements,
        trip.travelers,
        trip.filters.groupRequirements,
      );
    costs.push(c.base, c.knownFee);
    fares.push(c.base);
    baggageCosts.push(c.knownFee);
    if (c.total === null) costsMissing++;
    if (c.fee === null) ancillaryMissing++;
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
    if (flexible) {
      // Sin horas que comprobar: el comparador las estima.
    } else if (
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
      if (!flexible && (wait === null || station === "unknown" || station === "transfer"))
        timeUnverified = true;
      connections.push({ wait, status: station });
    }
  }
  let hotelNights = 0;
  for (const h of allHotels(option)) {
    const cost = hotelCost(h, currency),
      n = nights(h.checkin, h.checkout);
    if (option.hotels.includes(h) && hotelDateError(h, now, trip.route)) reject("lodging");
    if (cost === null) {
      costsMissing++;
      ancillaryMissing++;
    } else {
      costs.push(cost);
      hotelCosts.push(cost);
    }
    if (n !== null && n > 0) hotelNights += n;
    else timeUnverified = true;
    if (n !== null && n <= 0) reject("lodging");
  }
  const extra = price(option.extraPrice);
  costs.push(extra);
  if (extra === null) {
    costsMissing++;
    ancillaryMissing++;
  }
  const first = segments[0],
    last = segments[segments.length - 1];
  let elapsed = first && last ? spanMinutes(first, last) : null;
  const invalid = !!invalidReason;
  if (flexible) {
    const estimated = option.schedule.duration || null;
    elapsed = estimated;
    if (!estimated || !segments.length) timeUnverified = true;
  }
  if (invalid || (elapsed !== null && elapsed <= 0)) elapsed = null;
  if (
    !flexible &&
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
  const knownCost = sumKnown(costs, currency),
    knownFare = sumKnown(fares, currency);
  return {
    option,
    first,
    last,
    knownCost,
    /** Tarifa de los trayectos (la que sustituye una oferta); null si alguna es desconocida. */
    fare: segments.length && !fares.includes(null) ? knownFare : null,
    /** Todo lo que no es tarifa y se paga con cualquier modalidad: equipaje, hoteles y otros gastos. */
    ancillary: sumMoney([knownCost, -knownFare], currency),
    ancillaryMissing,
    total: segments.length && !costsMissing ? knownCost : null,
    costsMissing,
    baggageCost: sumKnown(baggageCosts, currency),
    hotelTotal: sumKnown(hotelCosts, currency),
    hotelNights,
    knownMinutes,
    dateRangeError,
    duration: elapsed,
    estimated: flexible,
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
