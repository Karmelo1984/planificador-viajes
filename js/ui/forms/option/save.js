/** Editor de opción: validación y guardado. */
import { MAX_OPTIONS_PER_STAGE } from "../../../constants/limits.js";
import * as M from "../../../domain/index.js";
import { state } from "../../state/state.js";
import { captureOptionDraft, provisionalSegment, resolveZone } from "./draft-data.js";
import { redrawOption } from "./markup.js";
import { assertAmount, cleanHotel, validateLink } from "../../utils/validate.js";

function segmentFromEntry(entry, index) {
  const r = entry.raw,
    label = "Trayecto " + (index + 1) + ": ";
  const seg = provisionalSegment(entry);
  if (!seg.origin || !seg.destination)
    throw Error(label + "indica las ciudades de salida y llegada.");
  if (!Object.hasOwn(M.MODES, seg.mode)) throw Error(label + "medio de transporte no válido.");
  if (!M.knownCountry(seg.originCountry) || !M.knownCountry(seg.destinationCountry))
    throw Error(label + "selecciona el país de salida y llegada.");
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

export function saveOptionDraft(form) {
  captureOptionDraft(form);
  const d = state.optionDraft,
    m = d.metadata,
    name = String(m.name).trim();
  if (!name) throw Error("Introduce un nombre para la opción.");
  if (!d.original && d.stage.options.length >= MAX_OPTIONS_PER_STAGE)
    throw Error("Máximo 200 opciones por etapa.");
  const minConnection = M.integer(m.minConnection);
  if (minConnection === null || minConnection > 1440)
    throw Error("Tiempo mínimo de conexión no válido.");
  assertAmount(m.extraPrice, "Otros gastos");
  let segments;
  try {
    segments = d.entries.map(segmentFromEntry);
  } catch (error) {
    const match = error.message.match(/^Trayecto (\d+):/);
    if (match) {
      const entry = d.entries[Number(match[1]) - 1];
      d.openKey = entry.key;
      d.tab = Object.values(M.BAGS).some((k) => error.message.includes(k)) ? "bags" : "transport";
      redrawOption();
    }
    throw error;
  }
  const next = {
    ...d.opt,
    name,
    extraPrice: M.price(m.extraPrice),
    minConnection,
    notes: String(m.notes).trim(),
    url: validateLink(m.url, "Oferta conjunta"),
    segments,
  };
  // Validate a detached candidate. No partial edits are written if one field is invalid.
  const candidate = {
    ...state.trip,
    stages: state.trip.stages.map((stage) =>
      stage.id === d.stage.id
        ? {
            ...stage,
            options: d.original
              ? stage.options.map((o) => (o.id === next.id ? next : o))
              : [...stage.options, next],
          }
        : stage,
    ),
  };
  M.validateTrip(JSON.parse(JSON.stringify(candidate)));
  if (d.original) Object.assign(d.original, next);
  else d.stage.options.push(next);
  return true;
}
