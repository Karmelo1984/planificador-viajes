import { changed, closePanel, select } from "../state/store.js";
import { connectionForm } from "../forms/connection.js";
import { deleteLocation, editLocation } from "../forms/location.js";
import { fit } from "../views/graph.js";
import { render } from "../views/render.js";
import { remove, duplicateOption } from "../state/actions.js";
import { editOption, refreshDraft } from "../forms/option/draft.js";
import { openCalendar, renderCalendar, closeCalendar } from "../components/calendar.js";
import { updateCalendarValue } from "./dialog.js";
import { $ } from "../utils/dom.js";
import { refreshTripDraft } from "../forms/trip.js";
import { editHotel } from "../forms/hotel.js";
import { state } from "../state/state.js";
import * as M from "../../domain/index.js";
import { renderResults } from "../views/comparison.js";
/* Delegación de los botones generados por las vistas (atributo data-action). */
export function bindClicks() {
  document.addEventListener("click", (event) => {
    const b = event.target.closest("[data-action]");
    if (!b) {
      const row = event.target.closest("[data-combo]");
      if (row && row.tagName === "TR") {
        state.selectedCombination = row.dataset.combo;
        renderResults();
      }
      return;
    }
    const d = b.dataset,
      s = state.trip.connections.find((x) => x.id === d.connection),
      o = s?.options.find((x) => x.id === d.option),
      h = o?.hotels.find((x) => x.id === d.hotel),
      l = state.trip.locations.find((x) => x.id === d.location);
    switch (d.action) {
      case "select-connection":
        if (s) select({ type: "connection", id: s.id });
        break;
      case "select-option":
        if (o) select({ type: "connection", id: s.id, optionId: o.id });
        break;
      case "select-node":
        if (l) select({ type: "node", id: l.id });
        break;
      case "edit-connection":
        if (s) connectionForm(s);
        break;
      case "delete-connection":
        if (s)
          remove(
            state.trip.connections,
            s.id,
            "¿Eliminar esta conexión y todas sus opciones?",
            s.options.map((x) => x.id),
          );
        break;
      case "select-offer":
        select({ type: "offer", id: d.offer });
        break;
      case "edit-offer": {
        const offer = state.trip.offers.find((x) => x.id === d.offer),
          first = offer && M.findOption(state.trip, offer.optionIds[0]);
        if (first)
          editOption(
            state.trip.connections.find((c) => c.options.includes(first)),
            first,
          );
        break;
      }
      case "delete-offer":
        remove(
          state.trip.offers,
          d.offer,
          "¿Eliminar la oferta? Las opciones vinculadas se conservan; las que solo se vendían dentro de ella quedarán sin contratación hasta que las marques como contratables por separado.",
        );
        break;
      case "edit-location":
        if (l) editLocation(l);
        break;
      case "delete-location":
        if (l) deleteLocation(l);
        break;
      case "focus-leg": {
        const i = d.leg === undefined ? null : Number(d.leg);
        // En el comparador el tramo es el ámbito de la comparación; en la planificación, del grafo.
        if (state.view === "compare") {
          state.trip.filters.scope = i === null ? "all" : i;
          changed();
          break;
        }
        state.focusLeg = state.focusLeg === i ? null : i;
        state.view = "plan";
        state.graphMode = "graph";
        render();
        fit(state.coverage.legs[state.focusLeg]?.nodeIds);
        break;
      }
      case "close-panel":
        closePanel();
        break;
      case "go-compare":
        state.view = "compare";
        render();
        break;
      case "choose-itinerary": {
        const scope = state.trip.filters.scope;
        state.trip.itinerary = { id: d.combo, scope };
        state.view = "itinerary";
        changed("Itinerario seleccionado.");
        break;
      }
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
        if (o) remove(s.options, o.id, "¿Eliminar esta opción y sus trayectos y hoteles?", [o.id]);
        break;
      case "draft-add":
      case "draft-move":
      case "draft-remove":
      case "draft-tab":
      case "draft-pair":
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
        renderResults();
        break;
      case "prev-page":
        state.page = Math.max(0, state.page - 1);
        renderResults();
        break;
      case "next-page":
        state.page++;
        renderResults();
        break;
    }
  });
}
