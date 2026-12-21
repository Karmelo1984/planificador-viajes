/** Pestañas, ordenación, filtros y botones principales. */
import { $ } from "../utils/dom.js";
import { editStage } from "../forms/stage.js";
import { resetSelection } from "../state/store.js";
import { state } from "../state/state.js";
import { save } from "../state/storage.js";
import { editTrip } from "../forms/trip.js";
import { render } from "../views/render.js";
import { renderComparison } from "../views/comparison.js";
export function bindToolbar() {
  $("edit-trip").onclick = editTrip;
  $("add-stage").onclick = () => editStage();
  for (const view of ["plan", "compare"])
    $("tab-" + view).onclick = () => {
      state.view = view;
      render();
    };
  $("sort").onchange = () => {
    state.trip.sort = $("sort").value;
    save();
    resetSelection();
    renderComparison();
  };
  for (const id of ["filter-bag", "filter-time"])
    $(id).onchange = () => {
      resetSelection();
      renderComparison();
    };
}
