import { selectStage } from "../state/store.js";
import { editStage } from "../forms/stage.js";
import { remove, duplicateOption } from "../state/actions.js";
import { editOption, refreshDraft } from "../forms/option/draft.js";
import { openCalendar, renderCalendar, closeCalendar } from "../components/calendar.js";
import { updateCalendarValue } from "./dialog.js";
import { $ } from "../utils/dom.js";
import { refreshTripDraft } from "../forms/trip.js";
import { editHotel } from "../forms/hotel.js";
import { state } from "../state/state.js";
import { renderComparison } from "../views/comparison.js";
/* Delegación de los botones generados por las vistas (atributo data-action). */
export function bindClicks() {
  document.addEventListener("click", (event) => {
    const b = event.target.closest("[data-action]");
    if (!b) {
      const row = event.target.closest("[data-combo]");
      if (row && row.tagName === "TR") {
        state.selectedCombination = row.dataset.combo;
        renderComparison();
      }
      return;
    }
    const d = b.dataset,
      s = state.trip.stages.find((x) => x.id === d.stage),
      o = s?.options.find((x) => x.id === d.option),
      h = o?.hotels.find((x) => x.id === d.hotel);
    switch (d.action) {
      case "select-stage":
        selectStage(d.stage);
        break;
      case "edit-stage":
        if (s) editStage(s);
        break;
      case "delete-stage":
        if (s) remove(state.trip.stages, s.id, "¿Eliminar esta etapa y todas sus opciones?");
        break;
      case "add-option":
        if (s) editOption(s);
        break;
      case "edit-option":
        if (o) editOption(s, o);
        break;
      case "duplicate-option":
        if (o) duplicateOption(s, o);
        break;
      case "delete-option":
        if (o) remove(s.options, o.id, "¿Eliminar esta opción y sus trayectos y hoteles?");
        break;
      case "draft-add":
      case "draft-move":
      case "draft-remove":
      case "draft-tab":
      case "stop-none":
      case "stop-enable":
      case "stop-add":
      case "stop-remove":
      case "stop-hotel":
      case "bag-max":
      case "bag-piece-prices":
      case "bag-split-surcharge":
        refreshDraft(d.action, d);
        break;
      case "calendar-open":
        openCalendar(d.field);
        break;
      case "calendar-month":
        state.calendarMonth = d.month;
        renderCalendar();
        $("cal-" + state.activeCalendar)
          ?.querySelector?.(".calendar-day:not(:disabled)")
          ?.focus();
        break;
      case "calendar-day":
        if (state.activeCalendar) {
          const el = $("f-" + state.activeCalendar);
          if (
            el &&
            (!el.min || d.day >= el.min.slice(0, 10)) &&
            (!el.max || d.day <= el.max.slice(0, 10))
          )
            updateCalendarValue(state.activeCalendar, d.day);
          closeCalendar(true);
        }
        break;
      case "calendar-clear":
        if (state.activeCalendar) {
          updateCalendarValue(state.activeCalendar, "");
          closeCalendar(true);
        }
        break;
      case "calendar-close":
        closeCalendar(true);
        break;
      case "route-add":
      case "route-move":
      case "route-remove":
        refreshTripDraft(d.action, d);
        break;
      case "add-hotel":
        if (o) editHotel(s, o);
        break;
      case "edit-hotel":
        if (h) editHotel(s, o, h);
        break;
      case "delete-hotel":
        if (h) remove(o.hotels, h.id, "¿Eliminar este hotel?");
        break;
      case "show-combo":
        state.selectedCombination = d.combo;
        renderComparison();
        break;
      case "prev-page":
        state.page = Math.max(0, state.page - 1);
        renderComparison();
        break;
      case "next-page":
        state.page++;
        renderComparison();
        break;
    }
  });
}
