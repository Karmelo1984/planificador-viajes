/** Ubicaciones, ciudades y ruta obligatoria. */
import { GEO } from "./countries.js";
import { normalize } from "./utils.js";

const samePlace = (a, b) => !!a && !!b && normalize(a) === normalize(b);

export const knownCountry = (code) =>
  typeof code === "string" && Object.hasOwn(GEO.countries, code);

export const nodeKey = (city, country) => String(country || "") + "|" + normalize(city);

/** Clave para avisar de posibles duplicados del catálogo; nunca fusiona nada. */
export const locationKey = (l) => nodeKey(l.city, l.country) + "|" + normalize(l.name);

export const node = (city, country) => ({ city, country });

export const locationById = (trip, id) => trip.locations.find((l) => l.id === id);

/** ¿La ubicación cubre la parada obligatoria? Por id si se concretó; si no, por ciudad y país. */
export const matchesStop = (location, stop) =>
  stop.locationId
    ? location.id === stop.locationId
    : nodeKey(location.city, location.country) === nodeKey(stop.city, stop.country);

/** Clave de los criterios por destino (estancias): ciudad y país, estable aunque cambie la ubicación. */
export const stayKey = (stop) => nodeKey(stop.city, stop.country);

const stopKey = (stop) => stop.locationId || nodeKey(stop.city, stop.country);

export const routeReady = (route) =>
  !!route &&
  Array.isArray(route.stops) &&
  route.stops.length >= 2 &&
  route.stops.every((x) => x.city.trim() && knownCountry(x.country)) &&
  route.stops.every((x, i) => !i || stopKey(x) !== stopKey(route.stops[i - 1])) &&
  (route.kind !== "roundtrip" || stopKey(route.stops[0]) !== stopKey(route.stops.at(-1)));

export function requiredStops(route) {
  if (!routeReady(route)) return [];
  return route.kind === "roundtrip" ? [...route.stops, { ...route.stops[0] }] : route.stops;
}

/** El siguiente trayecto sale de la ciudad a la que llega el anterior. */
const sameCity = (prev, next) =>
  samePlace(prev.destination, next.origin) &&
  (!prev.destinationCountry ||
    !next.originCountry ||
    prev.destinationCountry === next.originCountry);

/** «same»: misma estación confirmada; «unknown»: sin dato; «transfer»: hay que desplazarse. */
export function stationStatus(prev, next) {
  if (!prev.destinationStation || !next.originStation) return "unknown";
  return samePlace(prev.destinationStation, next.originStation) ? "same" : "transfer";
}

/** Estado de un transbordo interno; «incompatible» si cambia de ciudad o no llega a tiempo. */
export const connectionStatus = (prev, next, wait, minimum) =>
  !sameCity(prev, next) || (wait !== null && wait < minimum)
    ? "incompatible"
    : stationStatus(prev, next);
