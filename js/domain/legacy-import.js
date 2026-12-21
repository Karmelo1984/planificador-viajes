/** Adaptador de importación: único punto que conoce el esquema 1 y lo convierte al modelo actual. */
import { BAGS } from "../constants/baggage.js";
import { GEO } from "./countries.js";
import { newBag, newLayover, newRoute, SCHEMA_VERSION } from "./factories.js";
import { node, nodeKey } from "./places.js";
import { effectiveOffset } from "./time.js";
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
    ...stages.map((s) => node(s.destination, s.destinationCountry, s.minNights ?? 0)),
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
  data.schemaVersion = SCHEMA_VERSION;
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

/** Frontera de entrada (fichero o almacenamiento): migra lo antiguo y valida siempre. */
export const importTrip = (data) =>
  validateTrip(data?.schemaVersion === 1 ? migrateV1(structuredClone(data)) : data);
