/** Persistencia en el navegador. */
import * as M from "../../domain/index.js";
import { $ } from "../utils/dom.js";
import { state } from "./state.js";
import { STORAGE_KEY } from "../../constants/storage.js";
import { notify } from "../components/notify.js";
import { ensureLayout } from "../views/graph-model.js";
import { record } from "./history.js";

export function save({ history = true } = {}) {
  // Los nodos nuevos se guardan ya con posición.
  ensureLayout(state.trip);
  state.positionsSaved = false;
  try {
    if (state.previousVersionBackup !== null) {
      localStorage.setItem(
        STORAGE_KEY + "-recovery-" + new Date().toISOString(),
        state.previousVersionBackup,
      );
      state.previousVersionBackup = null;
    }
    if (state.unreadableBackup !== null) {
      localStorage.setItem(
        STORAGE_KEY + "-recovery-" + new Date().toISOString(),
        state.unreadableBackup,
      );
      state.unreadableBackup = null;
      notify("Se ha conservado una copia local de los datos antiguos que no se podían leer.");
    }
    const snapshot = JSON.stringify(state.trip);
    localStorage.setItem(STORAGE_KEY, snapshot);
    if (history) record(snapshot);
    state.storageAvailable = true;
    state.positionsSaved = true;
  } catch {
    state.storageAvailable = false;
  }
  $("storage-warning").hidden = state.storageAvailable;
  $("storage-warning").textContent =
    state.unreadableBackup !== null
      ? "Los datos anteriores no se han sobrescrito porque no se pueden leer. Exporta el viaje actual o importa una copia JSON."
      : "No se ha podido guardar en este navegador. Exporta el viaje para conservarlo.";
  $("save-status").textContent = state.storageAvailable
    ? "Datos guardados en este navegador"
    : "Guardado local no disponible";
}

/* Carga el viaje guardado; los datos ilegibles se apartan para no sobrescribirlos. */
export function loadTrip() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const data = JSON.parse(saved);
        state.trip = M.importTrip(data);
        state.positionsSaved = Object.keys(data.layout || {}).length > 0;
        // Antes de sobrescribir datos de un esquema anterior se guarda una copia.
        if (data.schemaVersion !== M.SCHEMA_VERSION) state.previousVersionBackup = saved;
      } catch {
        state.unreadableBackup = saved;
        state.trip = M.newTrip();
        state.storageAvailable = false;
      }
    } else state.trip = M.demoTrip();
  } catch {
    state.trip = M.demoTrip();
    state.storageAvailable = false;
  }
}
