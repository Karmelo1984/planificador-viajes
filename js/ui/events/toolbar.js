/** Pestañas, ordenación, filtros y botones principales. */
import { $ } from "../utils/dom.js";
import { connectionForm } from "../forms/connection.js";
import { editLocation } from "../forms/location.js";
import { fit, renderGraph, zoom } from "../views/graph.js";
import { resetSelection } from "../state/store.js";
import { state } from "../state/state.js";
import { save } from "../state/storage.js";
import { editTrip } from "../forms/trip.js";
import { render } from "../views/render.js";
import { renderComparison } from "../views/comparison.js";
export function bindToolbar() {
  $("edit-trip").onclick = editTrip;
  $("add-location").onclick = () => editLocation();
  $("add-connection").onclick = () => connectionForm();
  $("view-mode").onclick = () => {
    state.graphMode = state.graphMode === "graph" ? "list" : "graph";
    render();
  };
  $("zoom-in").onclick = () => zoom(1.2);
  $("zoom-out").onclick = () => zoom(1 / 1.2);
  $("fit").onclick = () => fit();
  $("arrange").onclick = () => {
    const manual = Object.values(state.trip.layout).some((p) => p.manual);
    if (manual && !confirm("Se perderá la distribución ajustada a mano. ¿Reorganizar el grafo?"))
      return;
    state.trip.layout = {};
    save();
    renderGraph();
    fit();
  };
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
