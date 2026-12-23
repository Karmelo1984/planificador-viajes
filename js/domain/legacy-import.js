/** Adaptadores de importación: único punto que conoce los esquemas 1 y 2. */
import { BAGS } from "../constants/baggage.js";
import { GEO } from "./countries.js";
import {
  newBag,
  newConnection,
  newFilters,
  newLayover,
  newLocation,
  newRoute,
  newSchedule,
  SCHEMA_VERSION,
} from "./factories.js";
import { knownCountry, locationKey, node, nodeKey, stayKey } from "./places.js";
import { effectiveOffset, effectiveZone, zoneFor } from "./time.js";
import { normalize, number, splitStation } from "./utils.js";
import { validateTrip } from "./validation.js";

/** Países de las ciudades que los datos antiguos guardaban sin país. */
const CITY_COUNTRIES = {
  valencia: "ES",
  madrid: "ES",
  barcelona: "ES",
  seul: "KR",
  seoul: "KR",
  tokio: "JP",
  tokyo: "JP",
  estambul: "TR",
  istanbul: "TR",
  helsinki: "FI",
  paris: "FR",
  pekin: "CN",
  beijing: "CN",
  zurich: "CH",
  londres: "GB",
  roma: "IT",
  osaka: "JP",
  kioto: "JP",
  kyoto: "JP",
  busan: "KR",
};

const inferCountry = (city) => CITY_COUNTRIES[normalize(city)] || "";

const isObject = (v) => !!v && typeof v === "object";
const list = (v) => (Array.isArray(v) ? v.filter(isObject) : []);

/** «Madrid» cubre «Madrid Chamartín» o «Madrid (MAD)». */
const cityMatches = (city, place) => {
  const a = normalize(city),
    b = normalize(place);
  return !!a && !!b && (b === a || [" ", "(", ",", "-", "/"].some((x) => b.startsWith(a + x)));
};

/** Reconstruye la ruta de datos sin ella, solo si las conexiones forman una cadena. */
function inferRoute(stages) {
  const route = { ...newRoute(), kind: "oneway" };
  const chain = stages.every(
    (s, i) =>
      !i ||
      nodeKey(stages[i - 1].destination, stages[i - 1].destinationCountry) ===
        nodeKey(s.origin, s.originCountry),
  );
  if (!stages.length || !chain) return route;
  route.stops = [
    node(stages[0].origin, stages[0].originCountry),
    ...stages.map((s) => ({
      ...node(s.destination, s.destinationCountry),
      minNights: s.minNights ?? 0,
    })),
  ];
  const { stops } = route;
  if (
    stops.length > 2 &&
    nodeKey(stops[0].city, stops[0].country) === nodeKey(stops.at(-1).city, stops.at(-1).country)
  ) {
    route.kind = "roundtrip";
    stops.pop();
  }
  return route;
}

/** El texto «vía» pasa a escalas; si ya las había y no coincide, se conserva en las notas. */
function migrateVia(seg) {
  const cities = String(seg.via || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (!Object.hasOwn(seg, "stops") || (Array.isArray(seg.stops) && !seg.stops.length))
    seg.stops = cities.map((city) => ({ ...newLayover(), city, country: inferCountry(city) }));
  else if (
    cities.length &&
    Array.isArray(seg.stops) &&
    normalize(cities.join(",")) !== normalize(seg.stops.map((x) => x?.city).join(","))
  )
    seg.notes = [seg.notes, "Vía (dato histórico): " + cities.join(", ")]
      .filter(Boolean)
      .join("\n");
  delete seg.via;
}

/** El suplemento global sustituía a los precios por bulto: se conserva aparte, sin repartirlo. */
function migrateSurcharge(seg) {
  const global =
    seg.legacyBagPricing ??
    (seg.bagFee !== 0 ||
      Object.values(seg.bags || {}).some((b) => number(b?.added) > 0 || b?.added === null));
  seg.historicSurcharge =
    global === true || (seg.bagFee !== undefined && seg.bagFee !== 0)
      ? { amount: seg.bagFee, basis: seg.bagFeeBasis ?? "group" }
      : null;
  delete seg.bagFee;
  delete seg.bagFeeBasis;
  delete seg.legacyBagPricing;
}

function migrateBag(old) {
  if (!isObject(old)) return old;
  const bag = Object.fromEntries(
    Object.entries(newBag()).map(([k, v]) => [k, Object.hasOwn(old, k) ? old[k] : v]),
  );

  const text = old.dimensions ?? "",
    dims =
      typeof text === "string" &&
      text.match(
        /^\s*(\d+(?:[.,]\d)?)\s*[x×]\s*(\d+(?:[.,]\d)?)\s*[x×]\s*(\d+(?:[.,]\d)?)\s*(?:cm)?\s*$/i,
      );
  if (dims && [bag.heightCm, bag.widthCm, bag.lengthCm].every((x) => x === null))
    [bag.heightCm, bag.widthCm, bag.lengthCm] = dims
      .slice(1)
      .map((x) => Number(x.replace(",", ".")));
  else bag.dimensionsNote = text;
  return bag;
}

function migrateSegment(seg, stage) {
  for (const [city, station] of [
    ["origin", "originStation"],
    ["destination", "destinationStation"],
  ]) {
    if (Object.hasOwn(seg, station)) continue;
    const parts = splitStation(seg[city]);
    seg[station] = parts ? parts.station : "";
    if (parts) seg[city] = parts.city;
  }
  for (const [city, country] of [
    ["origin", "originCountry"],
    ["destination", "destinationCountry"],
  ])
    if (!Object.hasOwn(seg, country))
      seg[country] = cityMatches(stage[city], seg[city]) ? stage[country] : inferCountry(seg[city]);
  seg.departZone ??= "";
  seg.arriveZone ??= "";
  seg.fare ??= "";
  // Una ciudad catalogada prevalece sobre las antiguas sugerencias por país.
  for (const [city, country, zone, offset, side] of [
    ["origin", "originCountry", "departZone", "departOffset", "depart"],
    ["destination", "destinationCountry", "arriveZone", "arriveOffset", "arrive"],
  ]) {
    const detected = GEO.cityZone(seg[country], seg[city]);
    if (detected) {
      seg[zone] = detected;
      seg[offset] = effectiveOffset(seg, side);
    }
  }
  migrateVia(seg);
  migrateSurcharge(seg);
  if (isObject(seg.bags)) {
    seg.bags.special ??= newBag();
    for (const k of Object.keys(BAGS)) seg.bags[k] = migrateBag(seg.bags[k]);
  }
}

function migrateV1(data) {
  data.schemaVersion = 2;
  if (isObject(data.requirements)) data.requirements.special ??= 0;
  data.groupRequirements ??= Object.fromEntries(Object.keys(BAGS).map((k) => [k, 0]));
  const stages = list(data.stages);
  for (const stage of stages) {
    stage.originCountry ??= inferCountry(stage.origin);
    stage.destinationCountry ??= inferCountry(stage.destination);
    for (const option of list(stage.options)) {
      option.url ??= "";
      for (const hotel of list(option.hotels)) hotel.url ??= "";
      for (const seg of list(option.segments)) migrateSegment(seg, stage);
    }
  }
  data.route ??= inferRoute(stages);
  for (const stage of stages) delete stage.minNights;
  return data;
}

const PENDING = " (pendiente de confirmar)";

const MODE_PLACES = {
  flight: "airport",
  train: "train",
  metro: "metro",
  bus: "bus",
  ferry: "port",
};

/**
 * Esquema 2 (grafo de ciudades) a 3 (grafo de ubicaciones). Cada extremo con estación pasa a
 * una ubicación; sin estación se crea una provisional de la ciudad. No inventa desplazamientos:
 * dos estaciones distintas quedan sin conectar.
 */
function migrateV2(data) {
  if (!Array.isArray(data.stages) || !data.stages.every(isObject))
    throw new Error("Formato de viaje o versión de esquema no válidos.");
  const locations = new Map(),
    connections = new Map();
  function place(stage, segment, side) {
    const from = side === "depart",
      city = String(
        segment?.[from ? "origin" : "destination"] || stage[from ? "origin" : "destination"] || "",
      ),
      raw =
        segment?.[from ? "originCountry" : "destinationCountry"] ||
        stage[from ? "originCountry" : "destinationCountry"],
      country = knownCountry(raw) ? raw : "",
      station = String(segment?.[from ? "originStation" : "destinationStation"] || "").trim();
    const location = newLocation(
      (station || city + PENDING).slice(0, 150),
      city,
      country,
      station ? MODE_PLACES[segment.mode] || "other" : "other",
    );
    const zone = segment ? effectiveZone(segment, side) : "";
    location.zone = zone && zoneFor(country, zone) ? zone : GEO.cityZone(country, city);
    location.provisional = !station || !city || !country;
    const key = locationKey(location) + "|" + location.provisional;
    if (!locations.has(key)) locations.set(key, location);
    else if (!locations.get(key).zone) locations.get(key).zone = location.zone;
    return locations.get(key);
  }
  function connection(a, b, preferred) {
    const key = a.id + ">" + b.id;
    if (!connections.has(key)) {
      const c = newConnection(a.id, b.id);
      if (preferred && ![...connections.values()].some((x) => x.id === preferred)) c.id = preferred;
      connections.set(key, c);
    }
    return connections.get(key);
  }
  for (const stage of data.stages) {
    if (!Array.isArray(stage.options)) throw new Error("Etapa no válida.");
    if (!stage.options.length)
      connection(place(stage, null, "depart"), place(stage, null, "arrive"), stage.id);
    for (const option of stage.options) {
      if (!isObject(option) || !Array.isArray(option.segments))
        throw new Error("Opción no válida.");
      const first = option.segments[0],
        last = option.segments.at(-1);
      let a = place(stage, first, "depart"),
        b = place(stage, last, "arrive");
      if (a === b) {
        option.notes = [
          option.notes,
          "Extremos históricos: " + [first?.originStation, last?.destinationStation].join(" → "),
        ]
          .filter(Boolean)
          .join("\n");
        a = place(stage, null, "depart");
        b = place(stage, null, "arrive");
      }
      option.schedule ??= newSchedule();
      option.boardingMargin ??= 0;
      connection(a, b, stage.id).options.push(option);
    }
  }
  const used = new Set([...connections.values()].flatMap((c) => [c.fromId, c.toId]));
  data.locations = [...locations.values()].filter((l) => used.has(l.id));
  data.connections = [...connections.values()];
  data.layout = {};
  data.schemaVersion = 3;
  delete data.stages;
  delete data.selectedId;
  return data;
}

/** Esquema 3 → 4: las opciones antiguas se contratan por separado y no hay ofertas. */
function migrateV3(data) {
  for (const c of list(data.connections)) for (const o of list(c.options)) o.standalone ??= true;
  data.offers = [];
  data.schemaVersion = 4;
  return data;
}

/**
 * Esquema 4 → 5: equipaje, tiempo mínimo de conexión, estancias y orden pasan de la definición
 * del viaje a los filtros del comparador, conservando sus valores.
 */
function migrateV4(data) {
  const filters = newFilters(),
    route = isObject(data.route) ? data.route : {};
  for (const [key, source] of [
    ["requirements", data.requirements],
    ["groupRequirements", data.groupRequirements],
  ])
    if (isObject(source))
      for (const k of Object.keys(BAGS))
        if (Number.isInteger(source[k])) filters[key][k] = source[k];
  if (Number.isInteger(route.minConnection)) filters.minConnection = route.minConnection;
  for (const stop of list(route.stops)) {
    if (Number.isInteger(stop.minNights) && stop.minNights > 0 && stop.city && stop.country)
      filters.stays[stayKey(stop)] = stop.minNights;
    delete stop.minNights;
  }
  if (typeof data.sort === "string")
    filters.sort =
      data.sort === "price" ||
      data.sort === "duration" ||
      data.sort === "baggage" ||
      data.sort === "nights"
        ? data.sort
        : "price";
  data.filters = filters;
  data.itinerary = null;
  delete route.minConnection;
  delete data.requirements;
  delete data.groupRequirements;
  delete data.sort;
  data.schemaVersion = SCHEMA_VERSION;
  return data;
}

/** Frontera de entrada (fichero o almacenamiento): migra lo antiguo y valida siempre. */
export function importTrip(data) {
  const version = data?.schemaVersion;
  if (![1, 2, 3, 4].includes(version)) return validateTrip(data);
  let copy = structuredClone(data);
  if (version === 1) copy = migrateV1(copy);
  if (version <= 2) copy = migrateV2(copy);
  if (version <= 3) copy = migrateV3(copy);
  return validateTrip(migrateV4(copy));
}
