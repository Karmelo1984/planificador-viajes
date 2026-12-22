/**
 * Sitúa en el tiempo las opciones sin horario fijo (regulares y bajo demanda) según el
 * transporte anterior, su disponibilidad y la siguiente salida fija.
 */
import { DAY_MS, MINUTE_MS } from "../constants/time.js";
import { effectiveOffset, effectiveZone, partsAt, utcMillis, zoneCandidates } from "./time.js";

export const isFlexible = (option) => !!option.schedule && option.schedule.type !== "fixed";

/** Espera estimada en origen. En servicios regulares se asume el caso peor: una frecuencia. */
export const waitEstimate = (s) => (s.type === "regular" ? s.frequency : s.wait) || 0;

/** Instante UTC de una hora local; una hora inexistente por cambio horario se retrasa una hora. */
function toUtc(day, time, zone) {
  const found = zoneCandidates(day + "T" + time, zone)[0];
  if (found) return found.utc;
  const [h, m] = time.split(":");
  return (
    zoneCandidates(day + "T" + String(+h + 1).padStart(2, "0") + ":" + m, zone)[0]?.utc ?? null
  );
}

/** Franjas de servicio de los días cercanos a un instante. */
function* windows(schedule, zone, ms, direction) {
  const base = Date.parse(partsAt(ms, zone).slice(0, 10));
  for (let k = -1; k <= 8; k++) {
    const date = new Date(base + k * direction * DAY_MS),
      day = date.toISOString().slice(0, 10);
    if (schedule.days.length && !schedule.days.includes(date.getUTCDay())) continue;
    const from = schedule.from || "00:00",
      to = schedule.to || "23:59",
      // Una franja que cruza la medianoche termina al día siguiente.
      endDay = to <= from ? new Date(+date + DAY_MS).toISOString().slice(0, 10) : day,
      start = toUtc(day, from, zone),
      end = toUtc(endDay, to, zone);
    if (start !== null && end !== null) yield [start, end];
  }
}

/** Primera salida posible desde un instante, o null si no hay servicio. */
function nextSlot(schedule, zone, ms) {
  for (const [start, end] of windows(schedule, zone, ms, 1))
    if (end >= ms) return Math.max(ms, start);
  return null;
}

/** Última salida posible hasta un instante. */
function previousSlot(schedule, zone, ms) {
  for (const [start, end] of windows(schedule, zone, ms, -1))
    if (start <= ms) return Math.min(ms, end);
  return null;
}

export const departMillis = (choice) =>
  utcMillis(choice.first.depart, effectiveOffset(choice.first, "depart"));
export const arriveMillis = (choice) =>
  utcMillis(choice.last.arrive, effectiveOffset(choice.last, "arrive"));

/** Copia de la elección con las horas locales estimadas para una salida dada. */
function placed(choice, departMs) {
  const stamp = (segment, side, ms) => {
    const zone = effectiveZone(segment, side),
      local = partsAt(ms, zone),
      offset = zoneCandidates(local, zone).find((x) => x.utc === ms - (ms % MINUTE_MS))?.offset;
    return { ...segment, [side]: local, [side + "Offset"]: offset || "" };
  };
  const arriveMs = departMs + choice.duration * MINUTE_MS;
  return {
    ...choice,
    first: stamp(choice.first, "depart", departMs),
    last: stamp(choice.last, "arrive", arriveMs),
  };
}

/** Salida más temprana de una opción flexible a partir del instante en que se está listo. */
function forward(choice, readyMs) {
  const s = choice.option.schedule,
    zone = effectiveZone(choice.first, "depart");
  if (!zone || !effectiveZone(choice.last, "arrive") || !choice.duration) return choice;
  const start = nextSlot(s, zone, readyMs);
  if (start === null) return { ...choice, invalid: true, invalidReason: "dates" };
  const depart = nextSlot(s, zone, start + waitEstimate(s) * MINUTE_MS);
  return depart === null
    ? { ...choice, invalid: true, invalidReason: "dates" }
    : placed(choice, depart);
}

/** Salida más tardía de una opción flexible que llega antes del límite. */
function backward(choice, deadlineMs) {
  const s = choice.option.schedule,
    zone = effectiveZone(choice.first, "depart");
  if (!zone || !effectiveZone(choice.last, "arrive") || !choice.duration) return choice;
  const depart = previousSlot(s, zone, deadlineMs - choice.duration * MINUTE_MS);
  return depart === null
    ? { ...choice, invalid: true, invalidReason: "dates" }
    : placed(choice, depart);
}

/**
 * Devuelve las elecciones con horas asignadas. `legs` son las rutas de cada tramo obligatorio.
 * Tras un destino obligatorio (y al inicio) las opciones flexibles se ajustan a la siguiente
 * salida fija; dentro de un tramo, a la llegada anterior.
 */
export function scheduleChoices(legs, stops, minConnection, now) {
  const items = legs.flatMap((path, leg) =>
    path.map((choice, j) => ({ choice, leg, first: j === 0 })),
  );
  const margin = (c) => Math.max(minConnection, c.option.boardingMargin || 0) * MINUTE_MS;
  const out = items.map((x) => x.choice);
  for (let i = 0; i < items.length; i++) {
    if (!isFlexible(out[i].option)) continue;
    // Bloque de opciones flexibles consecutivas dentro del mismo tramo.
    let end = i + 1;
    while (end < items.length && isFlexible(out[end].option) && !items[end].first) end++;
    const next = out[end],
      anchored = next && !isFlexible(next.option) && departMillis(next) !== null,
      previous = i ? arriveMillis(out[i - 1]) : null;
    if (anchored && (i === 0 || items[i].first)) {
      let limit = departMillis(next) - margin(next);
      for (let k = end - 1; k >= i; k--) {
        out[k] = backward(out[k], limit);
        const depart = departMillis(out[k]);
        if (depart === null) break;
        limit = depart - waitEstimate(out[k].option.schedule) * MINUTE_MS - margin(out[k]);
      }
    } else if (previous !== null) {
      // La estancia mínima retrasa la continuación desde un destino obligatorio.
      let ready = previous + (items[i].first ? stops[items[i].leg].minNights * DAY_MS : 0);
      for (let k = i; k < end; k++) {
        out[k] = forward(out[k], ready + margin(out[k]));
        const arrive = arriveMillis(out[k]);
        if (arrive === null) break;
        ready = arrive;
      }
    }
    i = end - 1;
  }
  // Una salida estimada en el pasado no es utilizable.
  return out.map((c) => {
    const depart = isFlexible(c.option) ? departMillis(c) : null;
    return depart !== null && depart < +now ? { ...c, invalid: true, invalidReason: "dates" } : c;
  });
}
