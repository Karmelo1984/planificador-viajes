/** Escalas, hoteles asociados y tiempos de espera. */
import { integer, number } from "./utils.js";
import { segmentDuration } from "./time.js";

export const layovers = (s) => (s.stops || []).map((x) => x.city || "Escala pendiente");

export const allHotels = (o) => [
  ...o.hotels,
  ...o.segments.flatMap((s) =>
    Array.isArray(s?.stops) ? s.stops.flatMap((x) => (x?.hotel ? [x.hotel] : [])) : [],
  ),
];

export const waitMinutes = (s) =>
  (s.stops || []).every((x) => integer(x.minutes) !== null)
    ? (s.stops || []).reduce((n, x) => n + x.minutes, 0)
    : null;

export function transportMinutes(s) {
  const d = segmentDuration(s),
    w = waitMinutes(s);
  return d !== null && w !== null && d >= w ? d - w : null;
}

export function stopTimeError(s) {
  const d = segmentDuration(s),
    stops = s.stops || [],
    known = stops.reduce((n, x) => n + (number(x.minutes) || 0), 0);
  return d !== null && known >= d && stops.length
    ? "La suma de las escalas debe ser inferior a la duración total."
    : "";
}
