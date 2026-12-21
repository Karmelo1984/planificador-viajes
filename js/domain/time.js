/** Horas locales, desfases UTC y zonas horarias. */
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../constants/time.js";
import { GEO } from "./countries.js";
import { knownCountry } from "./places.js";
import { number } from "./utils.js";

export const offsetMinutes = (value) => {
  if (typeof value !== "string" || !/^[+-](?:0[0-9]|1[0-4]):[0-5][0-9]$/.test(value)) return null;
  const min = Number(value.slice(1, 3)) * 60 + Number(value.slice(4, 6));
  if (min > 840 || (value[0] === "-" && min > 720)) return null;
  return (value[0] === "-" ? -1 : 1) * min;
};

export const utcMillis = (date, offset) =>
  validLocal(date) && offsetMinutes(offset) !== null
    ? Date.parse(date + ":00Z") - offsetMinutes(offset) * MINUTE_MS
    : null;

const formatters = new Map();

function formatter(zone) {
  if (!formatters.has(zone))
    formatters.set(
      zone,
      new Intl.DateTimeFormat("en-CA", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }),
    );
  return formatters.get(zone);
}

export function partsAt(ms, zone) {
  const p = Object.fromEntries(
    formatter(zone)
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute;
}

export function today(zone = "", now = new Date()) {
  try {
    if (zone) return partsAt(+now, zone).slice(0, 10);
  } catch {}
  return (
    now.getFullYear() +
    "-" +
    String(now.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(now.getDate()).padStart(2, "0")
  );
}

function offsetLabel(minutes) {
  const abs = Math.abs(minutes);
  return (
    (minutes < 0 ? "-" : "+") +
    String(Math.floor(abs / 60)).padStart(2, "0") +
    ":" +
    String(abs % 60).padStart(2, "0")
  );
}

/** Fecha y hora «AAAA-MM-DDTHH:MM» que existe en el calendario (rechaza 30 de febrero). */
export function validLocal(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const t = Date.parse(value + ":00Z");
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 16) === value;
}

export const validDay = (value) => typeof value === "string" && validLocal(value + "T00:00");

/** «AAAA-MM-DD…» como «DD/MM/AAAA». */
export const formatDay = (value) => value.slice(0, 10).split("-").reverse().join("/");

const zoneCache = new Map();

/** Desfases posibles de una hora local en una zona (0 si no existe, 2 si se repite). */
export function zoneCandidates(value, zone) {
  if (!validLocal(value) || !zone) return [];
  const key = zone + "|" + value;
  if (zoneCache.has(key)) return zoneCache.get(key);
  const naive = Date.parse(value + ":00Z"),
    found = new Map();
  try {
    // The sampled offsets on both sides of the target local time cover DST gaps/folds.
    for (const delta of [-48, -24, -12, 0, 12, 24, 48]) {
      const sample = naive + delta * HOUR_MS,
        local = partsAt(sample, zone),
        minutes = Math.round((Date.parse(local + ":00Z") - sample) / MINUTE_MS),
        utc = naive - minutes * MINUTE_MS;
      if (partsAt(utc, zone) === value) found.set(utc, { utc, offset: offsetLabel(minutes) });
    }
  } catch {
    return [];
  }
  const result = [...found.values()].sort((a, b) => a.utc - b.utc);
  if (zoneCache.size >= 8192) zoneCache.clear();
  zoneCache.set(key, result);
  return result;
}

export function zoneOffset(value, zone, preferred = "") {
  const matches = zoneCandidates(value, zone);
  return matches.length === 1
    ? matches[0].offset
    : (matches.find((x) => x.offset === preferred)?.offset ?? "");
}

export function zoneFor(code, zone) {
  return knownCountry(code) && GEO.zones(code).includes(zone);
}

export function effectiveZone(s, side) {
  const d = side === "depart",
    country = d ? s.originCountry : s.destinationCountry,
    city = d ? s.origin : s.destination,
    stored = d ? s.departZone : s.arriveZone;
  return GEO.cityZone(country, city) || (zoneFor(country, stored) ? stored : "");
}

export function effectiveOffset(s, side) {
  const depart = side === "depart",
    zone = effectiveZone(s, side),
    date = depart ? s.depart : s.arrive,
    offset = depart ? s.departOffset : s.arriveOffset;
  return zone
    ? zoneOffset(date, zone, offset)
    : knownCountry(depart ? s.originCountry : s.destinationCountry)
      ? ""
      : offset;
}

function between(a, offA, b, offB) {
  const t1 = utcMillis(a, offA),
    t2 = utcMillis(b, offB);
  if (t1 !== null && t2 !== null) return (t2 - t1) / MINUTE_MS;
  // Without two verified UTC offsets, a real duration cannot be inferred.
  return null;
}

export function nights(a, b) {
  const x = a?.slice(0, 10),
    y = b?.slice(0, 10);
  return validDay(x) && validDay(y) ? (Date.parse(y) - Date.parse(x)) / DAY_MS : null;
}

/** Minutos reales desde la salida de un trayecto hasta la llegada de otro (o del mismo). */
export const spanMinutes = (first, last = first) =>
  between(
    first.depart,
    effectiveOffset(first, "depart"),
    last.arrive,
    effectiveOffset(last, "arrive"),
  );

/** Minutos de espera entre la llegada de un trayecto y la salida del siguiente. */
export const gapMinutes = (prev, next) =>
  between(
    prev.arrive,
    effectiveOffset(prev, "arrive"),
    next.depart,
    effectiveOffset(next, "depart"),
  );

export const addDays = (d, n) =>
  validDay(d) ? new Date(Date.parse(d) + n * DAY_MS).toISOString().slice(0, 10) : "";

/** Duración real si hay horarios comprobables; si no, la introducida a mano. */
export function segmentDuration(s) {
  const calculated = spanMinutes(s);
  if (calculated !== null) return calculated > 0 ? calculated : null;
  const manual = number(s.duration);
  return manual !== null && manual > 0 ? manual : null;
}
