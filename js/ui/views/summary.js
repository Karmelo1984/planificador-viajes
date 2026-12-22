/** Resumen de una opción compartido por el grafo, el panel y la lista. */
import * as M from "../../domain/index.js";
import { state } from "../state/state.js";
import { duration, time } from "../utils/format.js";

export function scheduleText(option) {
  const s = option.schedule;
  if (s.type === "fixed") return M.SCHEDULE_TYPES.fixed;
  const window = s.from || s.to ? (s.from || "00:00") + "–" + (s.to || "23:59") : "";
  const days =
    s.type === "regular" && s.days.length && s.days.length < 7
      ? [1, 2, 3, 4, 5, 6, 0]
          .filter((d) => s.days.includes(d))
          .map((d) => M.WEEKDAYS[d])
          .join("")
      : "";
  return [
    M.SCHEDULE_TYPES[s.type],
    days,
    window,
    s.type === "regular"
      ? s.frequency !== null && "cada " + duration(s.frequency)
      : s.wait !== null && "espera " + duration(s.wait),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function optionSummary(option) {
  const c = M.calculateOption(option, state.trip),
    fixed = !M.isFlexible(option);
  return {
    ...c,
    schedule: scheduleText(option),
    times:
      fixed && c.first && (c.first.depart || c.last.arrive)
        ? time(c.first.depart) + " → " + time(c.last.arrive)
        : "",
    transfers: Math.max(0, c.segments - 1) + c.layoverCount,
    perPerson:
      option.segments.some((s) => s.priceBasis === "person") && c.total !== null
        ? c.total / state.trip.travelers
        : null,
  };
}
