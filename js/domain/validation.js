/** Validación del modelo actual (frontera de confianza). Lo antiguo se migra antes. */
import {
  MAX_HOTELS_PER_OPTION,
  MAX_OPTIONS_PER_STAGE,
  MAX_SEGMENTS_PER_OPTION,
  MAX_STOPS_PER_SEGMENT,
  MAX_TRAVELERS,
  MAX_URL_LENGTH,
} from "../constants/limits.js";
import { MODES } from "../constants/transport.js";
import { BAGS } from "../constants/baggage.js";
import { CURRENCIES } from "../constants/money.js";
import { offsetMinutes, validDay, validLocal, zoneFor } from "./time.js";
import { knownCountry } from "./places.js";
import { allHotels } from "./stops.js";
import { isHttpUrl } from "./utils.js";
import { bagValid } from "./baggage.js";
import { price } from "./money.js";
import { newBag, SCHEMA_VERSION } from "./factories.js";

const onlyKeys = (value, model) => Object.keys(value).every((k) => Object.hasOwn(model, k));

/** Lanza Error si el viaje no es seguro. */
export function validateTrip(data) {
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
  const named = (v) => str(v, 150) && !!v.trim();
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
    !data.requirements ||
    !onlyKeys(data.requirements, BAGS) ||
    !Object.keys(BAGS).every((k) => qty(data.requirements[k]) && data.requirements[k] !== null) ||
    !data.groupRequirements ||
    !onlyKeys(data.groupRequirements, BAGS) ||
    !Object.keys(BAGS).every(
      (k) => qty(data.groupRequirements[k]) && data.groupRequirements[k] !== null,
    ) ||
    !Array.isArray(data.stages) ||
    data.stages.length > 50 ||
    !["price", "duration", "baggage", "nights"].includes(data.sort)
  )
    throw new Error("Formato de viaje o versión de esquema no válidos.");
  const route = data.route;
  if (
    !route ||
    !["oneway", "roundtrip"].includes(route.kind) ||
    !Array.isArray(route.stops) ||
    route.stops.length > 50 ||
    !route.stops.every(
      (x) =>
        x &&
        named(x.city) &&
        country(x.country) &&
        Number.isInteger(x.minNights) &&
        x.minNights >= 0 &&
        x.minNights <= 365,
    ) ||
    !day(route.earliestDate) ||
    !day(route.latestDate) ||
    (route.earliestDate && route.latestDate && route.latestDate < route.earliestDate) ||
    !Number.isInteger(route.minConnection) ||
    route.minConnection < 0 ||
    route.minConnection > 1440
  )
    throw new Error("Configuración de ruta no válida.");
  for (const s of data.stages) {
    if (
      !s ||
      !id(s.id) ||
      !named(s.origin) ||
      !named(s.destination) ||
      !country(s.originCountry) ||
      !country(s.destinationCountry) ||
      !Array.isArray(s.options) ||
      s.options.length > MAX_OPTIONS_PER_STAGE
    )
      throw new Error("Etapa no válida.");
    for (const o of s.options) {
      if (
        !o ||
        !id(o.id) ||
        !named(o.name) ||
        !str(o.notes) ||
        !link(o.url) ||
        !money(o.extraPrice) ||
        !Number.isInteger(o.minConnection) ||
        o.minConnection < 0 ||
        o.minConnection > 1440 ||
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
  data.selectedId =
    data.stages.find((s) => s.id === data.selectedId)?.id ?? data.stages[0]?.id ?? null;
  return data;
}
