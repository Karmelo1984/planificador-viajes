import { iconButton } from "../components/icons.js";
import { ask } from "../components/confirm.js";
/** Pestañas, menú Archivo, barra del grafo, deshacer/rehacer y teclas globales. */
import { $ } from "../utils/dom.js";
import { connectionForm } from "../forms/connection.js";
import { editLocation } from "../forms/location.js";
import { fit, renderGraph, zoom } from "../views/graph.js";
import { closePanel, travel } from "../state/store.js";
import { activeLayout, state } from "../state/state.js";
import { save } from "../state/storage.js";
import { editTrip } from "../forms/trip.js";
import { render } from "../views/render.js";
import { bindCompareControls } from "../views/compare-controls.js";

function toggleMenu(open) {
  $("file-menu-list").hidden = !open;
  $("file-menu").setAttribute("aria-expanded", String(open));
}

/** Recalcula las posiciones del ámbito visible con el modo indicado; se puede deshacer. */
async function reorganize(mode) {
  const layout = activeLayout();
  if (
    Object.values(layout).some((p) => p.manual) &&
    !(await ask(
      "Se perderán las posiciones ajustadas a mano en este ámbito. ¿Reorganizar el grafo?",
      "Reorganizar",
    ))
  ) {
    $("layout-mode").value = state.trip.layoutMode;
    return;
  }
  state.trip.layoutMode = mode;
  for (const id of Object.keys(layout)) delete layout[id];
  renderGraph();
  save();
  renderGraph();
  fit();
}

export function bindToolbar() {
  for (const [id, name] of Object.entries({
    fit: "Centrar grafo",
    arrange: "Reorganizar grafo",
    undo: "Deshacer",
    redo: "Rehacer",
    fullscreen: "Pantalla completa",
  }))
    iconButton($(id), id === "fullscreen" ? "expand" : id, name);
  $("edit-trip").onclick = editTrip;
  // Con una ubicación seleccionada, es el origen predeterminado de la nueva conexión.
  $("add-location").onclick = () => editLocation();
  $("add-connection").onclick = () =>
    connectionForm(null, state.selection?.type === "node" ? state.selection.id : "");
  $("view-mode").onclick = () => {
    state.graphMode = state.graphMode === "graph" ? "list" : "graph";
    render();
  };
  $("zoom-in").onclick = () => zoom(1.2);
  $("zoom-out").onclick = () => zoom(1 / 1.2);
  $("fit").onclick = () => fit();
  $("undo").onclick = () => travel(-1);
  $("redo").onclick = () => travel(1);
  $("fullscreen").onclick = () => {
    const full = !document.body.classList.contains("graph-full");
    document.body.classList.toggle("graph-full", full);
    $("fullscreen").setAttribute("aria-pressed", String(full));
    iconButton(
      $("fullscreen"),
      full ? "shrink" : "expand",
      full ? "Salir de pantalla completa" : "Pantalla completa",
    );
    fit();
  };
  $("arrange").onclick = () => reorganize(state.trip.layoutMode);
  $("layout-mode").onchange = (e) => reorganize(e.target.value);
  // El encuadre sigue a la ventana; las posiciones, manuales o no, no se tocan.
  globalThis.addEventListener?.("resize", () => fit());
  for (const view of ["guide", "plan", "compare", "itinerary"])
    $("tab-" + view).onclick = () => {
      state.view = view;
      render();
    };
  $("file-menu").onclick = () => toggleMenu($("file-menu-list").hidden);
  $("file-menu-list").onclick = () => toggleMenu(false);
  bindCompareControls();
  document.addEventListener("keydown", (e) => {
    if ($("decision").open || e.key !== "Escape") return;
    toggleMenu(false);
    if (!$("dialog").open) closePanel();
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest?.(".menu")) toggleMenu(false);
  });
}
