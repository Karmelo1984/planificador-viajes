import { ask } from "../../components/confirm.js";
/** Editor de opción: validación y guardado. */
import { MAX_OPTIONS_PER_CONNECTION } from "../../../constants/limits.js";
import { NEW } from "../../../constants/forms.js";
import { message } from "../../../constants/messages.js";
import * as M from "../../../domain/index.js";
import { state } from "../../state/state.js";
import { captureOptionDraft, provisionalSegment, resolveZone } from "./draft-data.js";
import { redrawOption } from "./markup.js";
import { lockEndpoints, refreshDraft } from "./draft.js";
import { commitSession, draftFare, endpointLocation } from "./session.js";
import { normalizeLocation } from "../location.js";
import { assertAmount, cleanHotel, validateLink } from "../../utils/validate.js";

function segmentFromEntry(entry, index, flexible) {
  const r = entry.raw,
    label = "Trayecto " + (index + 1) + ": ";
  const seg = provisionalSegment(entry);
  if (flexible)
    Object.assign(seg, {
      depart: "",
      arrive: "",
      departOffset: "",
      arriveOffset: "",
      duration: null,
    });
  if (!seg.origin || !seg.destination)
    throw Error(label + "indica las ciudades de salida y llegada.");
  if (!Object.hasOwn(M.MODES, seg.mode)) throw Error(label + "medio de transporte no válido.");
  if (!M.knownCountry(seg.originCountry) || !M.knownCountry(seg.destinationCountry))
    throw Error(label + "selecciona el país de salida y llegada (o completa la ubicación).");
  seg.departZone = resolveZone(seg.originCountry, seg.origin, seg.departZone);
  seg.arriveZone = resolveZone(seg.destinationCountry, seg.destination, seg.arriveZone);
  if (
    !M.zoneFor(seg.originCountry, seg.departZone) ||
    !M.zoneFor(seg.destinationCountry, seg.arriveZone)
  )
    throw Error(label + "selecciona una zona horaria válida para cada país.");
  seg.departOffset = M.zoneOffset(seg.depart, seg.departZone, seg.departOffset);
  seg.arriveOffset = M.zoneOffset(seg.arrive, seg.arriveZone, seg.arriveOffset);
  const error = M.segmentDateError(seg, undefined, state.trip.route);
  if (error) throw Error(label + error);
  assertAmount(r.basePrice, label + "tarifa");
  seg.url = validateLink(r.url, label + "URL");
  for (const k of Object.keys(M.BAGS)) {
    const b = seg.bags[k],
      p = "bag-" + k + "-";
    for (const f of ["included", "added", "addedGroup", "max"]) {
      const value = r[p + f];
      if (
        value !== "" &&
        value !== null &&
        value !== undefined &&
        (M.integer(value) === null || Number(value) > 100)
      )
        throw Error(label + M.BAGS[k] + ": cantidad no válida.");
    }
    for (const f of ["weightKg", "heightCm", "widthCm", "lengthCm", "extraPrice"]) {
      const v = r[p + f],
        n = f === "extraPrice" ? M.price(v) : M.number(v),
        factor = f === "extraPrice" ? 10 ** M.decimals(state.trip.currency) : 10;
      if (
        v !== "" &&
        v !== null &&
        v !== undefined &&
        (n === null ||
          (Math.abs(n * factor - Math.round(n * factor)) > 1e-6 &&
            n !== entry.segment.bags[k]?.[f]))
      )
        throw Error(label + M.BAGS[k] + ": revisa los decimales y valores no negativos.");
    }
    for (const value of r[p + "piecePrices"] || []) assertAmount(value, label + M.BAGS[k]);
    if (!M.bagValid(b, state.trip.travelers))
      throw Error(
        label + M.BAGS[k] + ": los bultos incluidos y extra superan el máximo permitido.",
      );
  }
  for (const [i, x] of seg.stops.entries()) {
    const raw = entry.stops[i];
    if (!x.city) throw Error(label + "indica la ciudad de la escala " + (i + 1) + ".");
    if (
      (raw.minutes !== "" && (M.integer(raw.minutes) === null || Number(raw.minutes) > 59)) ||
      (raw.hours !== "" && (M.integer(raw.hours) === null || Number(raw.hours) > 9999))
    )
      throw Error(label + "tiempo de espera de escala no válido.");
    if (x.hotel) {
      const hotelLabel = label + "escala " + (i + 1) + ": ";
      assertAmount(raw.hotel.price, hotelLabel + "precio del hotel");
      x.hotel = cleanHotel(x.hotel, hotelLabel);
      const hotelError = M.scaleHotelError(seg, x, undefined, state.trip.route);
      if (hotelError) throw Error(label + hotelError);
    }
  }
  return seg;
}

function scheduleFromDraft(d) {
  const m = d.metadata,
    type = m.scheduleType;
  if (type === "fixed") return M.newSchedule();
  const duration = M.integer(m.scheduleDuration),
    estimate = M.integer(type === "regular" ? m.frequency : m.wait);
  if (!duration) throw Error("Indica la duración estimada en minutos.");
  if (estimate === null || (type === "regular" && !estimate))
    throw Error(
      type === "regular" ? "Indica la frecuencia estimada." : "Indica la espera estimada.",
    );
  if (type === "regular" && !d.days.length) throw Error("Elige al menos un día de funcionamiento.");
  return {
    ...M.newSchedule(),
    type,
    days: type === "regular" ? d.days : [],
    from: String(m.scheduleFrom || ""),
    to: String(m.scheduleTo || ""),
    frequency: type === "regular" ? estimate : null,
    wait: type === "demand" ? estimate : null,
    duration,
  };
}

/** Valida un borrador y devuelve la opción resultante; no escribe nada en el viaje. */
function buildOption(d) {
  const m = d.metadata,
    name = String(m.name).trim();
  if (!name) throw Error(message("optionName"));
  const minConnection = M.integer(m.minConnection),
    boardingMargin = M.integer(m.boardingMargin);
  if (minConnection === null || minConnection > 1440)
    throw Error("Tiempo mínimo de conexión no válido.");
  if (boardingMargin === null || boardingMargin > 1440)
    throw Error("Margen de embarque no válido.");
  const schedule = scheduleFromDraft(d);
  assertAmount(m.extraPrice, "Otros gastos");
  let segments;
  try {
    segments = d.entries.map((e, i) => segmentFromEntry(e, i, schedule.type !== "fixed"));
  } catch (error) {
    const match = error.message.match(/^Trayecto (\d+):/);
    if (match) {
      const entry = d.entries[Number(match[1]) - 1];
      d.openKey = entry.key;
      d.tab = Object.values(M.BAGS).some((k) => error.message.includes(k)) ? "bags" : "transport";
      state.optionDraft = d;
      redrawOption();
    }
    throw error;
  }
  M.applyEndpoints(segments, d.from, d.to);
  return {
    ...d.opt,
    name,
    extraPrice: M.price(m.extraPrice),
    minConnection,
    boardingMargin,
    schedule,
    notes: String(m.notes).trim(),
    url: validateLink(d.links[0]?.url ?? m.url, "Reserva"),
    linkName: d.links[0]?.label.trim() || "",
    links: d.links
      .slice(1)
      .map((l) => ({ label: l.label.trim(), url: validateLink(l.url, "Enlace") })),
    terms: Object.fromEntries(Object.entries(d.terms).map(([k, v]) => [k, v.trim()])),
    standalone: m.standalone,
    segments,
  };
}

/** Errores de reglas de dominio por campo del formulario de opción (al escribir y al guardar). */
export function optionCheck(form) {
  const from = form.get("retFrom"),
    to = form.get("retTo");
  return from && from === to && from !== NEW ? { retTo: message("sameLocation") } : {};
}

/** Extremos del regreso: los nuevos se validan igual que en el formulario de ubicación. */
function returnEndpoints(ret) {
  const resolve = (side) => {
    const l = endpointLocation(ret.endpoint, side);
    return ret.endpoint[side] === NEW ? normalizeLocation(l, state.trip.locations) : l;
  };
  const [from, to] = [resolve("from"), resolve("to")];
  if (from.id === to.id) throw Error(message("sameLocation"));
  Object.assign(ret, { from, to, connection: { ...ret.connection, fromId: from.id, toId: to.id } });
  lockEndpoints(ret);
}

export async function saveOptionDraft(form) {
  captureOptionDraft(form);
  const s = state.optionSession,
    roundtrip = s.modality === "roundtrip",
    { primary } = s,
    original = primary.original;
  if (!original) {
    const holder = state.trip.connections.find(
      (c) => c.fromId === primary.from.id && c.toId === primary.to.id,
    );
    if (holder && holder.options.length >= MAX_OPTIONS_PER_CONNECTION)
      throw Error(message("maxOptions", { max: MAX_OPTIONS_PER_CONNECTION }));
  }
  if (roundtrip) {
    if (!s.partner) throw Error(message("returnMissing"));
    if (M.price(s.offer.price) === null) {
      state.optionDraft = primary;
      redrawOption();
      throw Error(message("jointPrice"));
    }
    if (s.partner === NEW && !s.ret) {
      refreshDraft("draft-pair", { role: "return" });
      throw Error("Completa la opción de regreso y guarda de nuevo.");
    }
  }
  // Una opción que se contrata por separado dentro de una oferta necesita su precio individual.
  const needsFare = (d) => {
    if (!roundtrip || !d.metadata.standalone || draftFare(d) !== null) return;
    Object.assign(d, {
      tab: "price",
      openKey: d.entries.find((e) => M.price(e.raw.basePrice) === null).key,
    });
    state.optionDraft = d;
    redrawOption();
    throw Error(message("standalonePrice"));
  };
  const built = { primary: buildOption(primary), ret: null };
  needsFare(primary);
  if (roundtrip && s.partner !== NEW && s.partnerStandalone) {
    const partner = M.findOption(state.trip, s.partner);
    if (M.calculateOption(partner, state.trip).fare === null)
      throw Error(message("standalonePrice"));
  }
  if (roundtrip && s.partner === NEW) {
    try {
      returnEndpoints(s.ret);
      built.ret = buildOption(s.ret);
      needsFare(s.ret);
    } catch (error) {
      state.optionDraft = s.ret;
      redrawOption();
      throw error;
    }
  }
  const dropped =
    !roundtrip && s.offerId && state.trip.offers.some((o) => o.id === s.offerId)
      ? "Esta opción dejará de estar vinculada a su oferta de ida y vuelta y la oferta se eliminará. ¿Continuar?"
      : "";
  if (dropped && !(await ask(dropped))) return false;
  // Se valida sobre una copia: si algo falla no se escribe ninguna parte.
  const candidate = structuredClone(state.trip);
  commitSession(candidate, s, built);
  M.validateTrip(structuredClone(candidate));
  commitSession(state.trip, s, built);
  const holder = state.trip.connections.find((c) =>
    c.options.some((o) => o.id === built.primary.id),
  );
  state.selection = { type: "connection", id: holder.id, optionId: built.primary.id };
  return true;
}
