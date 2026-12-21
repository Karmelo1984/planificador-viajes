/** Formato y escape de textos, importes, fechas y enlaces. */
import * as M from "../../domain/index.js";
import { state } from "../state/state.js";

export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

export const money = (n) =>
  n === null
    ? "Sin precio"
    : new Intl.NumberFormat("es-ES", {
        style: "currency",
        currency: state.trip.currency,
        maximumFractionDigits: M.decimals(state.trip.currency),
      }).format(n);

export const duration = (n) => {
  if (n === null) return "Sin calcular";
  const x = Math.round(n),
    h = Math.floor(x / 60),
    m = x % 60;
  return (h ? h + " h" : "") + (h && m ? " " : "") + (m ? m + " min" : h ? "" : "0 min");
};

export const date = (d) => (d ? M.formatDay(d) : "Sin fecha");

export const time = (d) =>
  d ? date(d) + (d.length > 10 ? " · " + d.slice(11, 16) : "") : "Sin horario";

export function rangeLabel(route = state.trip.route) {
  return route.earliestDate && route.latestDate
    ? date(route.earliestDate) + " – " + date(route.latestDate)
    : route.earliestDate
      ? "Desde " + date(route.earliestDate)
      : route.latestDate
        ? "Hasta " + date(route.latestDate)
        : "";
}

export const count = (n, one, many) => n + " " + (n === 1 ? one : many);

export const safeUrl = (s) => (M.isHttpUrl(s) ? new URL(s).href : null);

export const place = (city, station) => city + (station ? " · " + station : "");
