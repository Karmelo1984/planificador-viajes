/** Límites min/max de los campos de fecha. */
import * as M from "../../domain/index.js";
import { $ } from "./dom.js";
import { state } from "../state/state.js";
import { esc } from "./format.js";
import { nightsText } from "../forms/trip.js";

export function dateAttrs(min, max = "", withTime = false) {
  return (
    (min ? 'min="' + esc(min + (withTime ? "T00:00" : "")) + '"' : "") +
    (max ? ' max="' + esc(max + (withTime ? "T23:59" : "")) + '"' : "")
  );
}

export function travelDateAttrs(zone = "", withTime = false) {
  const b = M.dateBounds(state.trip.route, zone);
  return dateAttrs(b.min, b.max, withTime);
}

export function applyTravelBounds(el, zone = "", withTime = false) {
  if (!el) return;
  const b = M.dateBounds(state.trip.route, zone);
  el.min = b.min + (withTime ? "T00:00" : "");
  el.max = b.max ? b.max + (withTime ? "T23:59" : "") : "";
}

export function tripConfigBounds() {
  const first = $("f-earliestDate"),
    last = $("f-latestDate");
  if (first && last) {
    first.min = M.today();
    first.max = last.value || "";
    last.min = first.value > M.today() ? first.value : M.today();
    const el = $("trip-nights");
    if (el) el.textContent = nightsText({ earliestDate: first.value, latestDate: last.value });
  }
}

export function stayBounds(checkin, checkout, zone = "") {
  if (!checkin || !checkout) return;
  applyTravelBounds(checkin, zone);
  applyTravelBounds(checkout, zone);
  const next = M.addDays(checkin.value, 1);
  if (next > checkout.min) checkout.min = next;
}

export const hotelBounds = () => stayBounds($("f-checkin"), $("f-checkout"));

export function checkoutAttrs(checkin, zone = "") {
  const min = [M.dateBounds(state.trip.route, zone).min, M.addDays(checkin, 1)].sort().at(-1);
  return dateAttrs(min, state.trip.route.latestDate);
}
