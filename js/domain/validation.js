import { NAME_LIMIT } from "../constants/limits.js";
/** Validación del modelo actual (frontera de confianza). Lo antiguo se migra antes. */
import {
  MAX_CONNECTIONS,
  MAX_HOTELS_PER_OPTION,
  MAX_LOCATIONS,
  MAX_OFFERS,
  MAX_OPTIONS_PER_CONNECTION,
  MAX_SEGMENTS_PER_OPTION,
  MAX_STOPS_PER_SEGMENT,
  MAX_TRAVELERS,
  MAX_URL_LENGTH,
} from "../constants/limits.js";
import { LAYOUT_MODES } from "./layout.js";
import { LOCATION_TYPES, MODES, SCHEDULE_TYPES, WEEKDAYS } from "../constants/transport.js";
import { BAGS } from "../constants/baggage.js";
import { CURRENCIES } from "../constants/money.js";
import { offsetMinutes, validDay, validLocal, zoneFor } from "./time.js";
import { knownCountry } from "./places.js";
import { allHotels } from "./stops.js";
import { FARE_FIELDS } from "../constants/itinerary.js";
import { isHttpUrl } from "./utils.js";
import { bagValid } from "./baggage.js";
import { price } from "./money.js";
import { newBag, newSchedule, SCHEMA_VERSION } from "./factories.js";
import { syncTrip } from "./sync.js";

const onlyKeys = (value, model) => Object.keys(value).every((k) => Object.hasOwn(model, k));

const SORTS = ["price", "duration", "transfers", "baggage", "nights"];
const limit = (v, max) => v === null || (Number.isFinite(v) && v >= 0 && v <= max);
const count = (v) => Number.isInteger(v) && v >= 0 && v <= 100;

function validFilters(f) {
  const bags = (o) => !!o && onlyKeys(o, BAGS) && Object.keys(BAGS).every((k) => count(o[k]));
  return (
    !!f &&
    bags(f.requirements) &&
    bags(f.groupRequirements) &&
    (f.scope === "all" || (Number.isInteger(f.scope) && f.scope >= 0 && f.scope < 100)) &&
    limit(f.maxBudget, 1e9) &&
    limit(f.maxDuration, 1e6) &&
    (f.maxTransfers === null || count(f.maxTransfers)) &&
    Number.isInteger(f.minConnection) &&
    f.minConnection >= 0 &&
    f.minConnection <= 1440 &&
    !!f.stays &&
    typeof f.stays === "object" &&
    Object.values(f.stays).every((n) => Number.isInteger(n) && n >= 0 && n <= 365) &&
    Array.isArray(f.modes) &&
    f.modes.every((m) => Object.hasOwn(MODES, m)) &&
    ["any", "confirmed"].includes(f.schedule) &&
    ["any", "noconflict", "compatible"].includes(f.baggage) &&
    SORTS.includes(f.sort)
  );
}

const validItinerary = (i) =>
  i === null ||
  (!!i &&
    typeof i.id === "string" &&
    i.id.length > 0 &&
    i.id.length <= 20000 &&
    (i.scope === "all" || (Number.isInteger(i.scope) && i.scope >= 0 && i.scope < 100)));

/** Lanza Error si el viaje no es seguro. */
const validLayout = (l) =>
  !!l &&
  typeof l === "object" &&
  Object.values(l).every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y));

/** Solo se conservan las coordenadas y la marca manual: nada más llega al dibujo del grafo. */
const cleanLayout = (l) =>
  Object.fromEntries(
    Object.entries(l).map(([k, p]) => [
      k,
      p.manual === true ? { x: p.x, y: p.y, manual: true } : { x: p.x, y: p.y },
    ]),
  );

export function validateTrip(data) {
  // Los viajes guardados antes de existir estas preferencias reciben sus valores iniciales.
  if (data && typeof data === "object") {
    data.legLayouts ??= {};
    data.layoutMode ??= "circular";
  }
  const str = (v, max = 2000) => typeof v === "string" && v.length <= max;
  const nonnegative = (v) => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0);
  const qty = (v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100);
  const date = (v) => v === "" || validLocal(v);
  const day = (v) => v === "" || validDay(v);
  const money = (v) => v === null || (typeof v === "number" && price(v) !== null);
  const surcharge = (v) =>
    v === null || (!!v && money(v.amount) && ["person", "group"].includes(v.basis));
  const country = (v) => v === "" || knownCountry(v);
  const zone = (v, c) => v === "" || zoneFor(c, v);
  const offset = (v) => v === "" || offsetMinutes(v) !== null;
  const ids = new Set(),
    id = (v) => {
      if (!str(v, 200) || !v || v.includes("|") || ids.has(v)) return false;
      ids.add(v);
      return true;
    };
  const named = (v) => str(v, NAME_LIMIT) && !!v.trim();
  const link = (v) => str(v, MAX_URL_LENGTH) && (v === "" || isHttpUrl(v));
  if (
    !data ||
    typeof data !== "object" ||
    data.schemaVersion !== SCHEMA_VERSION ||
    !named(data.title) ||
    !str(data.notes) ||
    typeof data.demo !== "boolean" ||
    !Number.isInteger(data.travelers) ||
    data.travelers < 1 ||
    data.travelers > MAX_TRAVELERS ||
    !CURRENCIES.includes(data.currency) ||
    !Array.isArray(data.locations) ||
    data.locations.length > MAX_LOCATIONS ||
    !Array.isArray(data.connections) ||
    data.connections.length > MAX_CONNECTIONS ||
    !Array.isArray(data.offers) ||
    data.offers.length > MAX_OFFERS ||
    !validLayout(data.layout) ||
    !data.legLayouts ||
    typeof data.legLayouts !== "object" ||
    !Object.entries(data.legLayouts).every(([k, l]) => /^\d{1,2}$/.test(k) && validLayout(l)) ||
    !Object.hasOwn(LAYOUT_MODES, data.layoutMode) ||
    !validFilters(data.filters) ||
    !validItinerary(data.itinerary)
  )
    throw new Error("Formato de viaje o versión de esquema no válidos.");
  data.layout = cleanLayout(data.layout);
  data.legLayouts = Object.fromEntries(
    Object.entries(data.legLayouts).map(([k, l]) => [k, cleanLayout(l)]),
  );
  const route = data.route;
  if (
    !route ||
    !["oneway", "roundtrip"].includes(route.kind) ||
    !Array.isArray(route.stops) ||
    route.stops.length > 50 ||
    !route.stops.every(
      (x) => x && named(x.city) && country(x.country) && str(x.locationId ?? "", 200),
    ) ||
    !day(route.earliestDate) ||
    !day(route.latestDate) ||
    (route.earliestDate && route.latestDate && route.latestDate < route.earliestDate)
  )
    throw new Error("Configuración de ruta no válida.");
  const locations = new Set();
  for (const l of data.locations) {
    if (
      !l ||
      !id(l.id) ||
      !named(l.name) ||
      !str(l.city, 150) ||
      !country(l.country) ||
      !zone(l.zone, l.country) ||
      !Object.hasOwn(LOCATION_TYPES, l.type) ||
      !str(l.notes) ||
      typeof l.provisional !== "boolean" ||
      (!l.provisional && (!l.city.trim() || !l.country))
    )
      throw new Error("Ubicación no válida.");
    locations.add(l.id);
  }
  if (route.stops.some((x) => x.locationId && !locations.has(x.locationId)))
    throw new Error("Un destino obligatorio apunta a una ubicación inexistente.");
  const pairs = new Set();
  for (const s of data.connections) {
    const pair = s && s.fromId + ">" + s.toId;
    if (
      !s ||
      !id(s.id) ||
      !locations.has(s.fromId) ||
      !locations.has(s.toId) ||
      s.fromId === s.toId ||
      pairs.has(pair) ||
      !Array.isArray(s.options) ||
      s.options.length > MAX_OPTIONS_PER_CONNECTION
    )
      throw new Error("Conexión no válida.");
    pairs.add(pair);
    if (!s.options.every((o) => o && Array.isArray(o.segments) && o.segments.every(Boolean)))
      throw new Error("Opción no válida.");
  }
  syncTrip(data);
  const time = (v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
    minutes = (v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 600000);
  const schedule = (x) =>
    !!x &&
    onlyKeys(x, newSchedule()) &&
    Object.hasOwn(SCHEDULE_TYPES, x.type) &&
    Array.isArray(x.days) &&
    x.days.every((d) => Object.hasOwn(WEEKDAYS, d) && Number.isInteger(d)) &&
    time(x.from) &&
    time(x.to) &&
    minutes(x.frequency) &&
    minutes(x.duration) &&
    x.duration !== 0 &&
    minutes(x.wait);
  for (const s of data.connections) {
    for (const o of s.options) {
      if (
        !o ||
        !id(o.id) ||
        !named(o.name) ||
        !str(o.notes) ||
        !link(o.url) ||
        (o.terms !== undefined &&
          (!o.terms ||
            typeof o.terms !== "object" ||
            Array.isArray(o.terms) ||
            !Object.entries(o.terms).every(
              ([key, v]) => Object.hasOwn(FARE_FIELDS, key) && str(v),
            ))) ||
        (o.linkName !== undefined && !str(o.linkName, NAME_LIMIT)) ||
        (o.links !== undefined &&
          (!Array.isArray(o.links) ||
            !o.links.every((l) => l && named(l.label) && l.url && link(l.url)))) ||
        typeof o.standalone !== "boolean" ||
        !money(o.extraPrice) ||
        !Number.isInteger(o.minConnection) ||
        o.minConnection < 0 ||
        o.minConnection > 1440 ||
        !schedule(o.schedule) ||
        !Number.isInteger(o.boardingMargin) ||
        o.boardingMargin < 0 ||
        o.boardingMargin > 1440 ||
        !Array.isArray(o.segments) ||
        o.segments.length > MAX_SEGMENTS_PER_OPTION ||
        !Array.isArray(o.hotels) ||
        o.hotels.length > MAX_HOTELS_PER_OPTION
      )
        throw new Error("Opción no válida.");
      for (const h of allHotels(o)) {
        if (
          !h ||
          !id(h.id) ||
          !named(h.name) ||
          !str(h.city, 150) ||
          !day(h.checkin) ||
          !day(h.checkout) ||
          !Number.isInteger(h.rooms) ||
          h.rooms < 1 ||
          h.rooms > 100 ||
          !["total", "night"].includes(h.basis) ||
          !money(h.price) ||
          !["destination", "transit"].includes(h.location) ||
          !str(h.notes) ||
          !link(h.url)
        )
          throw new Error("Hotel no válido.");
      }
      for (const t of o.segments) {
        if (
          !t ||
          !id(t.id) ||
          !Object.hasOwn(MODES, t.mode) ||
          ![
            "company",
            "reference",
            "origin",
            "destination",
            "originStation",
            "destinationStation",
            "fare",
            "notes",
          ].every((k) => str(t[k])) ||
          !link(t.url) ||
          !country(t.originCountry) ||
          !country(t.destinationCountry) ||
          !zone(t.departZone, t.originCountry) ||
          !zone(t.arriveZone, t.destinationCountry) ||
          !date(t.depart) ||
          !date(t.arrive) ||
          !offset(t.departOffset) ||
          !offset(t.arriveOffset) ||
          !nonnegative(t.duration) ||
          t.duration === 0 ||
          !money(t.basePrice) ||
          !["person", "group"].includes(t.priceBasis) ||
          !surcharge(t.historicSurcharge) ||
          !Array.isArray(t.stops) ||
          t.stops.length > MAX_STOPS_PER_SEGMENT ||
          !t.stops.every(
            (x) =>
              x &&
              id(x.id) &&
              str(x.city, 150) &&
              country(x.country) &&
              str(x.station, 2000) &&
              (x.minutes === null ||
                (Number.isInteger(x.minutes) && x.minutes >= 0 && x.minutes <= 600000)) &&
              (x.hotel === null || x.hotel?.location === "transit"),
          ) ||
          !t.bags ||
          !onlyKeys(t.bags, BAGS) ||
          !Object.keys(BAGS).every(
            (k) =>
              t.bags[k] &&
              onlyKeys(t.bags[k], newBag()) &&
              qty(t.bags[k].included) &&
              qty(t.bags[k].added) &&
              qty(t.bags[k].max) &&
              nonnegative(t.bags[k].weightKg) &&
              str(t.bags[k].dimensionsNote, 150) &&
              qty(t.bags[k].addedGroup) &&
              t.bags[k].addedGroup !== null &&
              ["heightCm", "widthCm", "lengthCm"].every((f) => nonnegative(t.bags[k][f])) &&
              money(t.bags[k].extraPrice) &&
              (t.bags[k].piecePrices === null ||
                (Array.isArray(t.bags[k].piecePrices) &&
                  t.bags[k].piecePrices.length <= 10100 &&
                  t.bags[k].piecePrices.every(money))) &&
              bagValid(t.bags[k]),
          )
        )
          throw new Error("Trayecto no válido.");
      }
    }
  }
  const optionIds = new Set(data.connections.flatMap((c) => c.options.map((o) => o.id)));
  for (const offer of data.offers) {
    if (
      !offer ||
      !id(offer.id) ||
      !Array.isArray(offer.optionIds) ||
      offer.optionIds.length < 2 ||
      new Set(offer.optionIds).size !== offer.optionIds.length ||
      !offer.optionIds.every((x) => optionIds.has(x)) ||
      typeof offer.price !== "number" ||
      !money(offer.price) ||
      !["person", "group"].includes(offer.priceBasis) ||
      !link(offer.url) ||
      !str(offer.notes)
    )
      throw new Error("Oferta comercial no válida.");
  }
  return data;
}
