/** Editor de opción: lectura del formulario y conversión del borrador al modelo. */
import * as M from "../../../domain/index.js";
import { state } from "../../state/state.js";
import { SEGMENT_FIELDS } from "../../../constants/forms.js";
import { bagFromRaw } from "./baggage.js";

function rememberedZone(country, city) {
  const key = M.nodeKey(city, country),
    zones = new Set();
  for (const s of state.trip.stages)
    for (const o of s.options)
      for (const t of o.segments) {
        if (M.nodeKey(t.origin, t.originCountry) === key && M.zoneFor(country, t.departZone))
          zones.add(t.departZone);
        if (
          M.nodeKey(t.destination, t.destinationCountry) === key &&
          M.zoneFor(country, t.arriveZone)
        )
          zones.add(t.arriveZone);
      }
  return zones.size === 1 ? [...zones][0] : "";
}

/** Zona de la ciudad; si no está catalogada, la indicada o la ya usada para esa misma ciudad. */
export const resolveZone = (country, city, stored = "") =>
  M.GEO.cityZone(country, city) ||
  (M.zoneFor(country, stored) ? stored : rememberedZone(country, city));

export function captureOptionDraft(form) {
  if (!state.optionDraft) return;
  for (const k of Object.keys(state.optionDraft.metadata)) {
    const value = form.get(k);
    if (value !== null) state.optionDraft.metadata[k] = value;
  }
  for (const entry of state.optionDraft.entries) {
    for (const k of Object.keys(entry.raw)) {
      if (k.endsWith("piecePrices") || k.endsWith("maxEnabled")) continue;
      const value = form.get(entry.key + "-" + k);
      if (value !== null) entry.raw[k] = value;
    }
    for (const k of Object.keys(M.BAGS)) {
      const p = "bag-" + k + "-",
        prices = entry.raw[p + "piecePrices"];
      if (Array.isArray(prices))
        entry.raw[p + "piecePrices"] = prices.map(
          (v, i) => form.get(entry.key + "-" + p + "piece-" + i) ?? v,
        );
    }
    for (const [i, stop] of entry.stops.entries()) {
      const p = entry.key + "-stop-" + i + "-";
      for (const field of ["city", "country", "station", "hours", "minutes"]) {
        const v = form.get(p + field);
        if (v !== null) stop[field] = v;
      }
      if (stop.hotel)
        for (const field of Object.keys(M.newHotel())) {
          const v = form.get(p + "hotel-" + field);
          if (v !== null) stop.hotel[field] = v;
        }
    }
  }
}

/** Trayecto que resultaría del borrador, sin validar. */
export function provisionalSegment(entry) {
  const r = entry.raw,
    seg = { ...entry.segment, historicSurcharge: entry.historicSurcharge };
  for (const k of SEGMENT_FIELDS) seg[k] = typeof r[k] === "string" ? r[k].trim() : r[k];
  seg.duration = M.number(r.duration);
  seg.basePrice = M.price(r.basePrice);
  seg.bags = Object.fromEntries(Object.keys(M.BAGS).map((k) => [k, bagFromRaw(r, k)]));
  seg.stops = entry.stops.map((x) => ({
    id: x.id,
    city: String(x.city).trim(),
    country: x.country,
    station: String(x.station).trim(),
    minutes:
      x.hours === "" && x.minutes === ""
        ? null
        : (M.integer(x.hours) ?? 0) * 60 + (M.integer(x.minutes) ?? 0),
    hotel: x.hotel
      ? {
          ...x.hotel,
          city: String(x.city).trim(),
          location: "transit",
          rooms: M.integer(x.hotel.rooms),
          price: M.price(x.hotel.price),
        }
      : null,
  }));
  return seg;
}
