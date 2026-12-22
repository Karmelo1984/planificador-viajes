/**
 * Sesión de edición de una opción y, si procede, de la oferta de ida y vuelta que la vincula con
 * otra. Nada se escribe en el viaje hasta confirmar: ubicaciones, conexiones, opciones y la oferta
 * se guardan juntas (commitSession) o se descartan juntas.
 */
import * as M from "../../../domain/index.js";
import { NEW } from "../../../constants/forms.js";
import { state } from "../../state/state.js";
import { provisionalSegment } from "./draft-data.js";

export const MODALITY = { single: "Solo este trayecto", roundtrip: "Ida y vuelta" };

export function newSession(created = [], original = null) {
  const offer = original && M.offersOf(state.trip, original.id)[0];
  return {
    modality: offer ? "roundtrip" : "single",
    offerId: offer?.id ?? null,
    offer: {
      price: offer?.price ?? "",
      priceBasis: offer?.priceBasis ?? "person",
      url: offer?.url ?? "",
      notes: offer?.notes ?? "",
    },
    /** "" (sin elegir), NEW (crear aquí) o el id de una opción existente. */
    partner: offer?.optionIds.find((id) => id !== original.id) ?? "",
    /** ¿Se puede contratar por separado la opción de regreso ya existente? */
    partnerStandalone: true,
    created,
    primary: null,
    ret: null,
  };
}

/** Ubicación por id entre las del viaje y las creadas en esta sesión. */
export function findLocation(id) {
  const { created, ret } = state.optionSession;
  return (
    M.locationById(state.trip, id) ??
    [...created, ret?.endpoint.newFrom, ret?.endpoint.newTo].find((l) => l?.id === id)
  );
}

/** Ubicación elegida en un extremo del regreso: existente o la nueva que se está escribiendo. */
export const endpointLocation = (endpoint, side) =>
  endpoint[side] === NEW
    ? endpoint[side === "from" ? "newFrom" : "newTo"]
    : findLocation(endpoint[side]);

/** Opciones existentes que pueden ser el regreso, las de sentido inverso primero. */
export function partnerChoices() {
  const d = state.optionSession.primary,
    own = d.opt.id,
    list = state.trip.connections.flatMap((c) =>
      c.options
        .filter((o) => o.id !== own)
        .map((o) => ({
          id: o.id,
          reverse: c.fromId === d.to.id && c.toId === d.from.id,
          label:
            M.locationById(state.trip, c.fromId).name +
            " → " +
            M.locationById(state.trip, c.toId).name +
            " · " +
            o.name,
        })),
    );
  list.sort((a, b) => Number(b.reverse) - Number(a.reverse));
  return {
    "": "Selecciona la opción de regreso",
    [NEW]: "+ Crear opción de regreso",
    ...Object.fromEntries(list.map((x) => [x.id, x.label])),
  };
}

/** Borrador del regreso: sus extremos proponen los inversos de la ida, pero se pueden cambiar. */
export const endpointDraft = (primary) => ({
  from: primary.to.id,
  to: primary.from.id,
  newFrom: M.newLocation(),
  newTo: M.newLocation(),
});

/** Tarifa de un borrador: suma de los precios de sus trayectos; null si falta alguno. */
export function draftFare(d) {
  const { currency, travelers } = state.trip;
  return M.sumMoney(
    d.entries.map((e) => M.segmentCost(provisionalSegment(e), travelers, currency).base),
    currency,
  );
}

/** Vista previa de la oferta: precios individuales y conjunto, y ahorro solo si es comparable. */
export function offerPreview() {
  const s = state.optionSession,
    { currency, travelers } = state.trip,
    outFare = s.primary.metadata.standalone ? draftFare(s.primary) : null;
  let backFare = null;
  if (s.partner === NEW) backFare = s.ret?.metadata.standalone ? draftFare(s.ret) : null;
  else if (s.partner) {
    const option = M.findOption(state.trip, s.partner);
    backFare = option?.standalone && s.partnerStandalone ? M.price(partnerFare(option)) : null;
  }
  const joint = M.offerPrice(s.offer, travelers, currency),
    fares = [outFare, backFare],
    individual = fares.includes(null) ? null : M.sumMoney(fares, currency);
  return {
    outFare,
    backFare,
    joint,
    individual,
    savings:
      individual !== null && joint !== null ? M.sumMoney([individual, -joint], currency) : null,
  };
}

function partnerFare(option) {
  return M.calculateOption(option, state.trip).fare;
}

/** Aplica la sesión a un viaje (el real o una copia con la que validar antes). */
export function commitSession(trip, session, built) {
  const known = new Set(trip.locations.map((l) => l.id)),
    ensure = (draft) => {
      for (const l of [draft.from, draft.to]) {
        if (!known.has(l.id)) {
          trip.locations.push(structuredClone(l));
          known.add(l.id);
        }
      }
      let c = trip.connections.find((x) => x.fromId === draft.from.id && x.toId === draft.to.id);
      if (!c) {
        c = { id: draft.connection.id, fromId: draft.from.id, toId: draft.to.id, options: [] };
        trip.connections.push(c);
      }
      return c;
    },
    put = (draft, option) => {
      const holder = trip.connections.find((c) => c.options.some((o) => o.id === option.id));
      if (holder) holder.options = holder.options.map((o) => (o.id === option.id ? option : o));
      else ensure(draft).options.push(structuredClone(option));
    };
  put(session.primary, built.primary);
  const ids = [built.primary.id];
  if (session.modality === "roundtrip") {
    if (built.ret) put(session.ret, built.ret);
    else M.findOption(trip, session.partner).standalone = session.partnerStandalone;
    const partnerId = built.ret?.id ?? session.partner;
    ids.push(partnerId);
    const same = (o) => o.optionIds.length === 2 && ids.every((id) => o.optionIds.includes(id)),
      current =
        trip.offers.find((o) => o.id === session.offerId) ?? trip.offers.find((o) => same(o));
    const fields = {
      optionIds: ids,
      price: M.price(session.offer.price),
      priceBasis: session.offer.priceBasis,
      url: String(session.offer.url).trim(),
      notes: String(session.offer.notes).trim(),
    };
    if (current) Object.assign(current, fields);
    else trip.offers.push({ ...M.newOffer(), ...fields });
  } else if (session.offerId) {
    trip.offers = trip.offers.filter((o) => o.id !== session.offerId);
  }
}
