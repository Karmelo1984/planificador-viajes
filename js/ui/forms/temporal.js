/** Controles de zona horaria y desfase. */
import { MINUTE_MS } from "../../constants/time.js";
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { duration } from "../utils/format.js";
import { applyTravelBounds, stayBounds } from "../utils/bounds.js";
import { options, select } from "../components/html.js";
import { resolveZone } from "./option/draft-data.js";

export function zoneOptions(country, city) {
  const auto = M.GEO.cityZone(country, city);
  return {
    "": "Selecciona zona horaria",
    ...Object.fromEntries(
      M.GEO.zones(country).map((z) => [
        z,
        z.replaceAll("_", " ") + (z === auto ? " · automática" : ""),
      ]),
    ),
  };
}

function offsetOptions(date, zone) {
  const candidates = M.zoneCandidates(date, zone);
  if (candidates.length === 1)
    return { [candidates[0].offset]: "UTC" + candidates[0].offset + " · automático" };
  if (candidates.length > 1)
    return {
      "": "Elige el desfase de la hora repetida",
      ...Object.fromEntries(candidates.map((x) => [x.offset, "UTC" + x.offset])),
    };
  return { "": "Se calcula con la zona y la fecha" };
}

export function offsetSelect(name, label, value, date, zone) {
  return select(
    name,
    label,
    value,
    offsetOptions(date, zone),
    M.zoneCandidates(date, zone).length > 1 ? "" : 'disabled data-disabled-tip="offset"',
  );
}

function offsetDifference(a, b) {
  const x = M.offsetMinutes(a),
    y = M.offsetMinutes(b);
  if (x === null || y === null)
    return "El desfase relativo se calcula al completar las fechas y zonas.";
  const delta = y - x;
  return delta === 0
    ? "Sin diferencia horaria entre salida y llegada."
    : "Diferencia horaria en llegada: " + (delta > 0 ? "+" : "−") + duration(Math.abs(delta)) + ".";
}

export function scaleHotelBounds(prefix) {
  const get = (k) => $("f-" + prefix + k);
  const zone = M.GEO.cityZone(get("country")?.value || "", get("city")?.value || "");
  stayBounds(get("hotel-checkin"), get("hotel-checkout"), zone);
}

export function locationZone(prefix) {
  const get = (k) => $("f-" + prefix + k),
    zone = get("zone"),
    country = get("country")?.value || "",
    city = get("city")?.value || "";
  if (zone)
    replaceChoices(zone, zoneOptions(country, city), M.GEO.cityZone(country, city) || zone.value);
}

function replaceChoices(element, values, selected) {
  if (!element) return;
  element.innerHTML = options(values, selected);
  element.value = Object.hasOwn(values, selected) ? selected : Object.keys(values)[0];
}

export function temporalControls(prefix, changedField = "") {
  const get = (k) => $("f-" + prefix + "-" + k);
  const pairs = [
    ["origin", "originCountry", "departZone", "depart", "departOffset"],
    ["destination", "destinationCountry", "arriveZone", "arrive", "arriveOffset"],
  ];
  for (const [city, country, zone, date, offset] of pairs) {
    const p = get(city),
      c = get(country),
      z = get(zone),
      d = get(date),
      o = get(offset);
    if (!p || !c || !z) continue;
    // Los extremos de la conexión los fija la ubicación: sus controles no se tocan.
    const locked = !!c.disabled,
      auto = M.GEO.cityZone(c.value, p.value);
    const changedEndpoint = changedField === city || changedField === country;
    if (!locked) {
      const next = resolveZone(c.value, p.value, changedEndpoint ? "" : z.value);
      replaceChoices(z, zoneOptions(c.value, p.value), next);
      z.disabled = !!auto;
    }
    // Disabled controls are omitted from FormData; keep their resolved values in the draft.
    const raw = state.optionDraft?.entries.find((e) => e.key === prefix)?.raw;
    if (raw) {
      raw[zone] = z.value;
      raw[city] = p.value;
      raw[country] = c.value;
    }
    if (!d || !o) continue;
    applyTravelBounds(d, z.value, true);
    const options = offsetOptions(d.value, z.value),
      derived = M.zoneOffset(d.value, z.value, o.value);
    replaceChoices(o, options, derived);
    o.disabled = M.zoneCandidates(d.value, z.value).length <= 1;
    if (raw) raw[offset] = o.value;
  }
  const depart = get("depart"),
    arrive = get("arrive"),
    dz = get("departZone"),
    az = get("arriveZone"),
    doo = get("departOffset"),
    ao = get("arriveOffset");
  if (depart && arrive && dz && az && doo && ao) {
    // Local min date is useful even across zones; use UTC for the precise ordering.
    const a = M.utcMillis(depart.value, M.zoneOffset(depart.value, dz.value, doo.value)),
      b = M.utcMillis(arrive.value, M.zoneOffset(arrive.value, az.value, ao.value));
    if (a !== null && az.value)
      try {
        const first = M.localAt(a + MINUTE_MS, az.value);
        if (first.slice(0, 10) > arrive.min.slice(0, 10))
          arrive.min = first.slice(0, 10) + "T00:00";
      } catch {}
    depart.setCustomValidity?.(M.rangeDateError(depart.value, state.trip.route, "salida"));
    arrive.setCustomValidity?.(
      M.rangeDateError(arrive.value, state.trip.route, "llegada") ||
        (a !== null && b !== null && b <= a
          ? "La llegada debe ser posterior a la salida en tiempo real."
          : ""),
    );
    const diff = get("offsetDifference");
    if (diff)
      diff.textContent =
        offsetDifference(
          M.zoneOffset(depart.value, dz.value, doo.value),
          M.zoneOffset(arrive.value, az.value, ao.value),
        ) +
        (a !== null && b !== null && b > a
          ? " Duración real: " + duration((b - a) / MINUTE_MS) + "."
          : "");
  }
}
