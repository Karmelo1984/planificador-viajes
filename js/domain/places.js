/** Comparación de ciudades y ruta obligatoria. */
import { GEO } from "./countries.js";
import { normalize } from "./utils.js";

const samePlace = (a, b) => !!a && !!b && normalize(a) === normalize(b);

export const knownCountry = (code) =>
  typeof code === "string" && Object.hasOwn(GEO.countries, code);

export const nodeKey = (city, country) => String(country || "") + "|" + normalize(city);

export const node = (city, country, minNights = 0) => ({ city, country, minNights });

export const routeReady = (route) =>
  !!route &&
  Array.isArray(route.stops) &&
  route.stops.length >= 2 &&
  route.stops.every((x) => x.city.trim() && knownCountry(x.country)) &&
  route.stops.every(
    (x, i) =>
      !i ||
      nodeKey(x.city, x.country) !== nodeKey(route.stops[i - 1].city, route.stops[i - 1].country),
  ) &&
  (route.kind !== "roundtrip" ||
    nodeKey(route.stops[0].city, route.stops[0].country) !==
      nodeKey(route.stops.at(-1).city, route.stops.at(-1).country));

export function requiredStops(route) {
  if (!routeReady(route)) return [];
  return route.kind === "roundtrip"
    ? [...route.stops, { ...route.stops[0], minNights: 0 }]
    : route.stops;
}

const endpointMatches = (country, city, segmentCountry, segmentCity) =>
  (!country || country === segmentCountry) && samePlace(city, segmentCity);

export function coversStage(stage, option) {
  const first = option.segments[0],
    last = option.segments.at(-1);
  if (!first || !last) return false;
  return (
    endpointMatches(stage.originCountry, stage.origin, first.originCountry, first.origin) &&
    endpointMatches(
      stage.destinationCountry,
      stage.destination,
      last.destinationCountry,
      last.destination,
    )
  );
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

/** Estado de una conexión; «incompatible» si cambia de ciudad o no llega a tiempo. */
export const connectionStatus = (prev, next, wait, minimum) =>
  !sameCity(prev, next) || (wait !== null && wait < minimum)
    ? "incompatible"
    : stationStatus(prev, next);
