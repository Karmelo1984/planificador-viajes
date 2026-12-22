/**
 * Ofertas comerciales. No son aristas: vinculan opciones concretas (por id) con un precio
 * conjunto que sustituye a sus tarifas individuales. Las conexiones físicas no cambian.
 */
import { multiply, sumKnown, sumMoney } from "./money.js";

export const offerOptions = (trip, offer) =>
  offer.optionIds.map((id) => findOption(trip, id)).filter(Boolean);

/** Opción y conexión por id de opción. */
export function findOption(trip, id) {
  for (const connection of trip.connections) {
    const option = connection.options.find((o) => o.id === id);
    if (option) return option;
  }
  return null;
}

export const offersOf = (trip, optionId) =>
  trip.offers.filter((o) => o.optionIds.includes(optionId));

/** Precio conjunto para todo el grupo, o null si no está informado. */
export const offerPrice = (offer, travelers, currency) =>
  multiply(offer.price, offer.priceBasis === "person" ? travelers : 1, currency);

/**
 * Ahorro de una oferta frente a contratar por separado todas sus opciones, o null si algún
 * precio individual no existe o alguna opción no se puede contratar sola. Nunca se usa 0
 * como sustituto de un precio desconocido.
 */
export function offerSavings(trip, offer, fareOf) {
  const fares = offer.optionIds.map((id) => {
      const option = findOption(trip, id);
      return option?.standalone ? fareOf(option) : null;
    }),
    joint = offerPrice(offer, trip.travelers, trip.currency);
  if (joint === null || fares.includes(null)) return null;
  return sumMoney([sumMoney(fares, trip.currency), -joint], trip.currency);
}

/** Ofertas que incluyen alguna de las opciones indicadas. */
export function offersTouching(trip, optionIds) {
  const ids = new Set(optionIds);
  return trip.offers.filter((o) => o.optionIds.some((id) => ids.has(id)));
}

/** Elimina las ofertas que dejarían de ser válidas al borrar esas opciones; devuelve cuántas. */
export function dropOffers(trip, optionIds) {
  const gone = new Set(offersTouching(trip, optionIds).map((o) => o.id));
  trip.offers = trip.offers.filter((o) => !gone.has(o.id));
  return gone.size;
}

/** Subconjuntos de ofertas sin opciones en común; el vacío incluido. */
function* disjoint(offers, from = 0, taken = new Set(), chosen = []) {
  yield chosen;
  for (let i = from; i < offers.length; i++) {
    if (offers[i].optionIds.some((id) => taken.has(id))) continue;
    const next = new Set([...taken, ...offers[i].optionIds]);
    yield* disjoint(offers, i + 1, next, [...chosen, offers[i]]);
  }
}

/**
 * Mejor contratación de un itinerario. `choices` son los resultados de calculateOption de las
 * opciones usadas. Cada opción se contrata sola (si puede) o dentro de una única oferta
 * completa; el precio conjunto sustituye a las tarifas individuales que cubre.
 * Devuelve null si ninguna combinación es posible.
 */
export function priceItinerary(trip, choices) {
  const { currency, travelers } = trip,
    ids = new Set(choices.map((c) => c.option.id)),
    satisfied = trip.offers.filter(
      (o) => o.optionIds.length && o.optionIds.every((id) => ids.has(id)),
    ),
    ancillary = choices.some((c) => c.ancillaryMissing)
      ? null
      : sumMoney(
          choices.map((c) => c.ancillary),
          currency,
        ),
    known = sumMoney(
      choices.map((c) => c.ancillary),
      currency,
    );
  let best = null;
  for (const used of disjoint(satisfied)) {
    const covered = new Set(used.flatMap((o) => o.optionIds)),
      alone = choices.filter((c) => !covered.has(c.option.id));
    if (alone.some((c) => !c.option.standalone)) continue;
    const parts = [
        ...used.map((o) => offerPrice(o, travelers, currency)),
        ...alone.map((c) => c.fare),
      ],
      total =
        parts.includes(null) || ancillary === null
          ? null
          : sumMoney([...parts, ancillary], currency),
      candidate = { used, covered, total, known: sumKnown([...parts, known], currency) };
    if (
      !best ||
      (total !== null && (best.total === null || total < best.total)) ||
      (total === null && best.total === null && known < best.known)
    )
      best = candidate;
  }
  if (!best) return null;
  const fares = choices.map((c) => (c.option.standalone ? c.fare : null)),
    individual =
      fares.includes(null) || ancillary === null ? null : sumMoney([...fares, ancillary], currency),
    savings =
      best.used.length && individual !== null && best.total !== null
        ? sumMoney([individual, -best.total], currency)
        : null;
  return {
    total: best.total,
    knownCost: best.known,
    individualTotal: individual,
    savings,
    /** Qué opciones se contratan sueltas y cuáles dentro de qué oferta. */
    breakdown: choices.map((c) => ({
      optionId: c.option.id,
      mode: best.covered.has(c.option.id) ? "offer" : "individual",
      offerId: best.used.find((o) => o.optionIds.includes(c.option.id))?.id ?? null,
    })),
    offers: best.used.map((o) => ({
      id: o.id,
      optionIds: o.optionIds,
      price: offerPrice(o, travelers, currency),
    })),
  };
}
