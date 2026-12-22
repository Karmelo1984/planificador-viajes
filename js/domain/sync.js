/** La ubicación es la única fuente de ciudad, país, estación y zona de los extremos. */
import { locationById } from "./places.js";
import { zoneOffset } from "./time.js";

const SIDES = {
  from: ["origin", "originCountry", "originStation", "departZone", "depart", "departOffset"],
  to: [
    "destination",
    "destinationCountry",
    "destinationStation",
    "arriveZone",
    "arrive",
    "arriveOffset",
  ],
};

function applyLocation(segment, location, side) {
  const [city, country, station, zone, date, offset] = SIDES[side];
  segment[city] = location.city;
  segment[country] = location.country;
  // Una ubicación provisional no es una estación real: no se escribe como tal.
  if (!location.provisional) segment[station] = location.name;
  if (location.zone) segment[zone] = location.zone;
  if (segment[date]) segment[offset] = zoneOffset(segment[date], segment[zone], segment[offset]);
}

/** Copia los extremos de la conexión al primer y último trayecto de una opción. */
export function applyEndpoints(segments, from, to) {
  if (!segments.length) return;
  applyLocation(segments[0], from, "from");
  applyLocation(segments.at(-1), to, "to");
}

/** Propaga el catálogo a las opciones y a las paradas obligatorias concretas. */
export function syncTrip(trip) {
  for (const c of trip.connections) {
    const from = locationById(trip, c.fromId),
      to = locationById(trip, c.toId);
    if (from && to) for (const o of c.options) applyEndpoints(o.segments, from, to);
  }
  for (const stop of trip.route.stops) {
    const l = stop.locationId && locationById(trip, stop.locationId);
    if (l) Object.assign(stop, { city: l.city, country: l.country });
  }
  return trip;
}
