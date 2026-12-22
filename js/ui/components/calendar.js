/** Calendario emergente en español. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { date, esc } from "../utils/format.js";

const pad = (n) => String(n).padStart(2, "0");

const timeOptions = (max, value) =>
  Array.from(
    { length: max + 1 },
    (_, i) =>
      '<option value="' +
      pad(i) +
      '" ' +
      (pad(i) === value ? "selected" : "") +
      ">" +
      pad(i) +
      "</option>",
  ).join("");

export function calendarField(
  name,
  label,
  value,
  attrs = "",
  withTime = false,
  hint = "",
  clock = {},
) {
  const day = String(value || "").slice(0, 10),
    hour = String(value || "").slice(11, 13) || clock.hour || "00",
    minute = String(value || "").slice(14, 16) || clock.minute || "00";
  return (
    '<div class="field calendar-field"><label id="label-' +
    name +
    '" for="pick-' +
    name +
    '">' +
    esc(label) +
    '</label><input hidden id="f-' +
    name +
    '" name="' +
    name +
    '" type="' +
    (withTime ? "datetime-local" : "date") +
    '" value="' +
    esc(value || "") +
    '" ' +
    attrs +
    '><div class="calendar-controls"><button type="button" class="calendar-trigger" id="pick-' +
    name +
    '" aria-haspopup="dialog" aria-expanded="false" aria-labelledby="label-' +
    name +
    " date-" +
    name +
    '" data-action="calendar-open" data-field="' +
    name +
    '"><span id="date-' +
    name +
    '">' +
    esc(day ? date(day) : "Elegir fecha") +
    '</span><span class="calendar-glyph" aria-hidden="true">▦</span></button>' +
    (withTime
      ? '<div class="clock-controls"><div><label for="hour-' +
        name +
        '">Hora</label><select id="hour-' +
        name +
        '" name="' +
        name +
        'Hour" data-clock="' +
        name +
        '">' +
        timeOptions(23, hour) +
        '</select></div><b aria-hidden="true">:</b><div><label for="minute-' +
        name +
        '">Min</label><select id="minute-' +
        name +
        '" name="' +
        name +
        'Minute" data-clock="' +
        name +
        '">' +
        timeOptions(59, minute) +
        "</select></div></div>"
      : "") +
    "</div>" +
    '<div class="calendar-popover" id="cal-' +
    name +
    '" role="dialog" data-tip="ui.calendar" aria-label="' +
    esc(label) +
    '" hidden></div>' +
    (hint ? "<small>" + esc(hint) + "</small>" : "") +
    "</div>"
  );
}

export function closeCalendar(focus = false) {
  if (!state.activeCalendar) return;
  const pop = $("cal-" + state.activeCalendar),
    trigger = $("pick-" + state.activeCalendar);
  if (pop) pop.hidden = true;
  if (trigger) {
    trigger.setAttribute("aria-expanded", "false");
    if (focus) trigger.focus?.();
  }
  state.activeCalendar = null;
}

export function renderCalendar() {
  const name = state.activeCalendar,
    input = $("f-" + name),
    pop = $("cal-" + name);
  if (!input || !pop) return;
  const min = input.min?.slice(0, 10) || M.today(),
    max = input.max?.slice(0, 10) || "",
    day = input.value.slice(0, 10);
  const first = state.calendarMonth + "-01",
    start = new Date(first + "T00:00Z"),
    weekday = (start.getUTCDay() + 6) % 7;
  const monthShift = (n) =>
    new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + n, 1))
      .toISOString()
      .slice(0, 7);
  const prev = monthShift(-1),
    next = monthShift(1);
  const title = new Intl.DateTimeFormat("es-ES", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(start);
  const nav = (label, month, disabled) =>
    '<button type="button" class="calendar-nav" data-action="calendar-month" data-month="' +
    month +
    '" aria-label="' +
    label +
    '" ' +
    (disabled ? "disabled" : "") +
    ">" +
    (label === "Mes anterior" ? "‹" : "›") +
    "</button>";
  const lastDay = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  ).getUTCDate();
  pop.innerHTML =
    '<div class="calendar-heading">' +
    nav("Mes anterior", prev, prev < min.slice(0, 7)) +
    "<strong>" +
    esc(title) +
    "</strong>" +
    nav("Mes siguiente", next, !!max && next > max.slice(0, 7)) +
    '</div><div class="calendar-days">' +
    ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"]
      .map((x) => '<span class="calendar-weekday">' + x + "</span>")
      .join("") +
    Array.from({ length: weekday }, () => "<span></span>").join("") +
    Array.from({ length: lastDay }, (_, i) => {
      const val = state.calendarMonth + "-" + pad(i + 1),
        disabled = val < min || (!!max && val > max);
      return (
        '<button type="button" data-action="calendar-day" data-day="' +
        val +
        '" aria-label="' +
        date(val) +
        '" aria-pressed="' +
        (val === day) +
        '" class="calendar-day ' +
        (val === day ? "selected" : "") +
        '" ' +
        (disabled ? "disabled" : "") +
        ">" +
        (i + 1) +
        "</button>"
      );
    }).join("") +
    '</div><div class="calendar-bottom"><button type="button" class="text-button" data-action="calendar-clear">Sin fecha</button><button type="button" class="text-button" data-action="calendar-close">Cerrar</button></div>';
}

export function openCalendar(name) {
  if (state.activeCalendar === name) {
    closeCalendar(true);
    return;
  }
  closeCalendar();
  const el = $("f-" + name);
  if (!el) return;
  const day = el.value.slice(0, 10),
    min = el.min?.slice(0, 10) || M.today(),
    max = el.max?.slice(0, 10) || "";
  state.calendarMonth = (day && day >= min && (!max || day <= max) ? day : min).slice(0, 7);
  state.activeCalendar = name;
  $("cal-" + name).hidden = false;
  $("pick-" + name).setAttribute("aria-expanded", "true");
  renderCalendar();
  $("cal-" + name)
    .querySelector?.(".calendar-day.selected:not(:disabled), .calendar-day:not(:disabled)")
    ?.focus();
}
