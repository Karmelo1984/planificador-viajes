/** Eventos del diálogo y sus formularios. */
import { MAX_PIECE_PRICES } from "../../constants/limits.js";
import { $ } from "../utils/dom.js";
import { closeDialog, discardDialogState, refreshDialogFields } from "../components/dialog.js";
import { focusField, invalidSummary, validateForm } from "../components/validation.js";
import { renderCalendar, closeCalendar } from "../components/calendar.js";
import { date } from "../utils/format.js";
import { refreshDraft } from "../forms/option/draft.js";
import { captureOptionDraft } from "../forms/option/draft-data.js";
import { captureTripDraft, redrawTripDraft, routePreview } from "../forms/trip.js";
import { toggleNewLocation } from "../forms/connection.js";
import { hotelBounds, tripConfigBounds } from "../utils/bounds.js";
import { bagCard, bagFromRaw } from "../forms/option/baggage.js";
import { changed } from "../state/store.js";
import { state } from "../state/state.js";
import { locationZone, scaleHotelBounds, temporalControls } from "../forms/temporal.js";
import { redrawOption, refreshLive } from "../forms/option/markup.js";
import * as M from "../../domain/index.js";
/** Escribe en un campo de fecha la elegida en el calendario y recalcula lo que depende de ella. */
export function updateCalendarValue(name, day) {
  const input = $("f-" + name);
  if (!input) return;
  const suffix =
    input.type === "datetime-local"
      ? "T" + ($("hour-" + name)?.value || "00") + ":" + ($("minute-" + name)?.value || "00")
      : "";
  input.value = day ? day + suffix : "";
  $("date-" + name).textContent = day ? date(day) : "Elegir fecha";
  const match = name.match(/^(t\d+)-(depart|arrive)$/);
  if (match) temporalControls(match[1], match[2]);
  const stay = name.match(/^(t\d+-stop-\d+-hotel-)(checkin|checkout)$/);
  if (stay) scaleHotelBounds(stay[1].replace(/hotel-$/, ""));
  refreshLive();
}

export function bindDialog() {
  $("close-dialog").onclick = closeDialog;
  $("cancel-dialog").onclick = closeDialog;
  // El evento llega tarde: si ya hay otro formulario abierto, su borrador se respeta.
  $("dialog").addEventListener("close", () => {
    if (!$("dialog").open) discardDialogState();
  });
  $("dialog").addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.activeCalendar) {
      e.preventDefault();
      e.stopPropagation();
      closeCalendar(true);
      return;
    }
    if (
      state.activeCalendar &&
      e.target.dataset?.day &&
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
    ) {
      e.preventDefault();
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key],
        day = M.addDays(e.target.dataset.day, step),
        input = $("f-" + state.activeCalendar);
      if (
        day &&
        (!input.min || day >= input.min.slice(0, 10)) &&
        (!input.max || day <= input.max.slice(0, 10))
      ) {
        if (day.slice(0, 7) !== state.calendarMonth) {
          state.calendarMonth = day.slice(0, 7);
          renderCalendar();
        }
        $("cal-" + state.activeCalendar)
          ?.querySelector?.('[data-day="' + day + '"]')
          ?.focus();
      }
    }
    if (
      state.optionDraft &&
      e.target.getAttribute?.("role") === "tab" &&
      ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
    ) {
      e.preventDefault();
      const tabs = ["transport", "bags", "price"],
        i = tabs.indexOf(state.optionDraft.tab),
        j = e.key === "Home" ? 0 : e.key === "End" ? 2 : (i + (e.key === "ArrowLeft" ? 2 : 1)) % 3;
      refreshDraft("draft-tab", { tab: tabs[j] });
    }
  });
  $("dialog-body").addEventListener("change", (e) => {
    const name = e.target.name || "";
    if (state.optionDraft && name === "activeSegment") {
      refreshDraft("draft-select", { key: e.target.value });
      return;
    }
    if (state.optionDraft && name === "scheduleType") {
      refreshDraft("draft-schedule");
      return;
    }
    if (
      state.optionDraft &&
      ["modality", "returnOption", "standalone", "partnerStandalone"].includes(name)
    )
      refreshDraft("draft-modality", { focus: name });
    if (state.optionDraft && /^t\d+-bag-\w+-admission$/.test(name)) {
      refreshDraft("draft-bag", { focus: name });
      return;
    }
    if (state.optionDraft && (name === "retFrom" || name === "retTo"))
      refreshDraft("draft-endpoint", { focus: name });
    if (name === "from" || name === "to") toggleNewLocation(name, e.target.value);
    refreshDialogFields();
    const place = name.match(/^(|from-|to-|ret-from-|ret-to-)(city|country)$/);
    if (place) locationZone(place[1]);
    if (state.tripDraft && /^r\d+-locationId$/.test(name)) redrawTripDraft();
    if (state.optionDraft && e.target.dataset?.clock) {
      const field = e.target.dataset.clock,
        input = $("f-" + field);
      if (input?.value) updateCalendarValue(field, input.value.slice(0, 10));
      else refreshLive();
      return;
    }
    const match = name.match(
      /^(t\d+)-(origin|destination|originCountry|destinationCountry|departZone|arriveZone|depart|arrive|departOffset|arriveOffset)$/,
    );
    if (match && state.optionDraft) temporalControls(match[1], match[2]);
    if (state.tripDraft && name === "kind") redrawTripDraft();
    if (state.tripDraft && /^r\d+-(city|country)$/.test(name)) {
      captureTripDraft(new FormData($("dialog-form")));
      const el = $("route-preview");
      if (el) el.textContent = routePreview(state.tripDraft);
    }
    if (state.tripDraft && (name === "earliestDate" || name === "latestDate")) tripConfigBounds();
    if (name === "checkin" || name === "checkout") hotelBounds();
    if (state.optionDraft) {
      const scale = name.match(/^(t\d+-stop-\d+-)(city|country)$/);
      if (scale) scaleHotelBounds(scale[1]);
      refreshLive();
      const bagQty = name.match(/^(t\d+)-bag-(\w+)-(added|addedGroup)$/);
      if (bagQty) {
        const entry = state.optionDraft.entries.find((x) => x.key === bagQty[1]),
          p = "bag-" + bagQty[2] + "-",
          prices = entry.raw[p + "piecePrices"],
          n = M.bagCounts(bagFromRaw(entry.raw, bagQty[2]), state.trip.travelers).extras;
        if (Array.isArray(prices) && n !== null && n <= MAX_PIECE_PRICES)
          entry.raw[p + "piecePrices"] =
            n >= 2
              ? Array.from({ length: n }, (_, i) => prices[i] ?? entry.raw[p + "extraPrice"])
              : null;
        const card = e.target.closest?.(".bag-type-card");
        if (card) {
          const template = document.createElement("template");
          template.innerHTML = bagCard(entry, bagQty[2]);
          const next = template.content.firstElementChild;
          // El precio unitario no se sustituye: puede estar recibiendo el foco en este momento.
          card.querySelector(".bag-unit-price input").disabled =
            next.querySelector(".bag-unit-price input").disabled;
          for (const [selector, insert] of [
            [
              ".bag-price-row > .inline-check",
              (el) => card.querySelector(".bag-price-row").append(el),
            ],
            [".individual-prices", (el) => card.querySelector(".bag-total-strip").before(el)],
          ]) {
            const before = card.querySelector(selector),
              after = next.querySelector(selector);
            if (before && !after) before.remove();
            else if (!before && after) insert(after);
            else if (before && before.outerHTML !== after.outerHTML) before.replaceWith(after);
          }
        }
      }
    }
  });
  $("dialog-body").addEventListener("input", (e) => {
    const name = e.target.name || "";
    refreshDialogFields();
    if (state.optionDraft) refreshLive();
    const datetime = name.match(/^(t\d+)-(depart|arrive)$/);
    if (datetime && state.optionDraft) {
      temporalControls(datetime[1], datetime[2]);
      return;
    }
    if (state.tripDraft && (name === "earliestDate" || name === "latestDate")) {
      tripConfigBounds();
      return;
    }
    if (name === "checkin" || name === "checkout") hotelBounds();
  });
  $("dialog-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      state.dialogAttempted = true;
      if (state.optionDraft) captureOptionDraft(new FormData(e.target));
      const verdict = validateForm(
        $("dialog-body"),
        state.dialogCheck?.(new FormData(e.target)) ?? {},
      );
      if (!verdict.ok) {
        const first = verdict.first;
        if (state.optionDraft) {
          // El campo puede estar en otro apartado o trayecto: se muestra antes de enfocarlo.
          const pane = first.closest?.(".option-pane"),
            segment = first.closest?.(".segment-pane"),
            id = first.id;
          if (pane) state.optionDraft.tab = pane.id.replace("option-pane-", "");
          if (segment) state.optionDraft.openKey = segment.dataset.segment;
          redrawOption();
          focusField($(id));
        }
        throw Error(invalidSummary(verdict.count));
      }
      if (state.modalSave && (await state.modalSave(new FormData(e.target))) !== false) {
        closeDialog();
        changed("Cambios guardados.");
      }
    } catch (error) {
      $("form-error").textContent = error.message;
      $("form-error").hidden = false;
    }
  };
}
