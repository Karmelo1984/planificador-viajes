/** Reglas sobre las fechas permitidas. */
import { GEO } from "./countries.js";
import {
  effectiveOffset,
  effectiveZone,
  formatDay,
  nights,
  partsAt,
  spanMinutes,
  today,
  utcMillis,
  validDay,
  validLocal,
  zoneCandidates,
  zoneFor,
  zoneOffset,
} from "./time.js";
import { allHotels, stopTimeError } from "./stops.js";

// The trip window is an inclusive range of local calendar days. UTC is
// used separately for chronology and duration, never to shift this range.
/** Fechas mínima y máxima seleccionables según el viaje y el día actual. */
export function dateBounds(route = {}, zone = "", now = new Date()) {
  const current = today(zone, now),
    start = route.earliestDate || "";
  return { min: start > current ? start : current, max: route.latestDate || "" };
}

export function rangeDateError(value, route = {}, label = "fecha") {
  if (!value) return "";
  const day = value.slice(0, 10);
  if (route.earliestDate && day < route.earliestDate)
    return (
      "La fecha de " +
      label +
      " es anterior al inicio del viaje (" +
      formatDay(route.earliestDate) +
      ")."
    );
  if (route.latestDate && day > route.latestDate)
    return (
      "La fecha de " +
      label +
      " es posterior al final del viaje (" +
      formatDay(route.latestDate) +
      ")."
    );
  return "";
}

export function optionRangeError(option, route = {}) {
  for (const s of option.segments) {
    const error =
      rangeDateError(s.depart, route, "salida") || rangeDateError(s.arrive, route, "llegada");
    if (error) return error;
  }
  for (const h of allHotels(option)) {
    const error =
      rangeDateError(h.checkin, route, "entrada del hotel") ||
      rangeDateError(h.checkout, route, "salida del hotel");
    if (error) return error;
  }
  return "";
}

export function hotelDateError(h, now = new Date(), route = {}, zone = "") {
  for (const [value, label] of [
    [h.checkin, "entrada del hotel"],
    [h.checkout, "salida del hotel"],
  ]) {
    if (!value) continue;
    if (!validDay(value)) return "Fecha de " + label + " no válida.";
    if (value < today(zone, now)) return "Las fechas del hotel no pueden estar en el pasado.";
    const error = rangeDateError(value, route, label);
    if (error) return error;
  }
  const n = nights(h.checkin, h.checkout);
  return n !== null && n <= 0 ? "La salida debe ser posterior a la entrada." : "";
}

export function scaleHotelError(s, stop, now = new Date(), route = {}) {
  const hotel = stop.hotel;
  if (!hotel) return "";
  const zone = GEO.cityZone(stop.country, stop.city),
    error = hotelDateError(hotel, now, route, zone);
  if (error) return error;
  const a = utcMillis(s.depart, effectiveOffset(s, "depart")),
    b = utcMillis(s.arrive, effectiveOffset(s, "arrive"));
  if (zone && a !== null && b !== null) {
    const start = partsAt(a, zone).slice(0, 10),
      end = partsAt(b, zone).slice(0, 10);
    if ((hotel.checkin && hotel.checkin < start) || (hotel.checkout && hotel.checkout > end))
      return "El alojamiento de la escala debe quedar dentro del trayecto, en la fecha local de la escala.";
  }
  return "";
}

/** Mensaje de error de las fechas de un trayecto, o cadena vacía. */
export function segmentDateError(s, now = new Date(), route = {}) {
  for (const [date, zone, label, country] of [
    [s.depart, effectiveZone(s, "depart"), "salida", s.originCountry],
    [s.arrive, effectiveZone(s, "arrive"), "llegada", s.destinationCountry],
  ]) {
    if (!date) continue;
    if (!validLocal(date)) return "Fecha de " + label + " no válida.";
    if (date.slice(0, 10) < today(zone, now)) return "La fecha de " + label + " está en el pasado.";
    const rangeError = rangeDateError(date, route, label);
    if (rangeError) return rangeError;
    if (zone && !zoneFor(country, zone))
      return "Zona horaria de " + label + " no válida para su país.";
    if (zone && !zoneCandidates(date, zone).length)
      return "La hora de " + label + " no existe por el cambio horario.";
    if (zone && !zoneOffset(date, zone, label === "salida" ? s.departOffset : s.arriveOffset))
      return "Elige el desfase válido de la hora repetida de " + label + ".";
  }
  const span = spanMinutes(s);
  if (span !== null && span <= 0)
    return "La llegada debe ser posterior a la salida en tiempo real.";
  return (
    stopTimeError(s) ||
    (s.stops || []).map((x) => scaleHotelError(s, x, now, route)).find(Boolean) ||
    ""
  );
}
