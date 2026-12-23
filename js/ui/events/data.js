import { ask } from "../components/confirm.js";
import { MAX_IMPORT_BYTES } from "../../constants/limits.js";
import { $ } from "../utils/dom.js";
import { setTheme } from "../components/theme.js";
import { notify } from "../components/notify.js";
import { changed, replaceTrip } from "../state/store.js";
import { state } from "../state/state.js";
import { STORAGE_KEY } from "../../constants/storage.js";
import * as M from "../../domain/index.js";
import { editTrip } from "../forms/trip.js";
/* Tema, exportación, importación, ejemplo y reinicio. */
export function bindDataActions() {
  $("theme").onclick = () =>
    setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
  $("export").onclick = () => {
    const blob = new Blob([JSON.stringify(state.trip, null, 2)], { type: "application/json" }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download =
      "viaje-" +
      (state.trip.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "plan") +
      "-" +
      new Date().toISOString().slice(0, 19).replace(/:/g, "-") +
      ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Viaje exportado.");
  };
  $("new-trip").onclick = async () => {
    if (
      !(await ask(
        "¿Empezar un viaje nuevo? Exporta antes el actual si quieres conservarlo.",
        "Crear viaje",
      ))
    )
      return;
    replaceTrip(M.newTrip());
    changed("Viaje nuevo creado. Configúralo para empezar.");
    editTrip();
  };
  $("import").onclick = () => $("import-file").click();
  $("import-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_BYTES) throw Error("El archivo supera 15 MB.");
      const next = M.importTrip(JSON.parse(await file.text()));
      if (await ask("¿Sustituir el viaje actual por el archivo importado?", "Importar viaje")) {
        replaceTrip(next);
        changed("Viaje importado.");
      }
    } catch (err) {
      notify("No se pudo importar: " + err.message);
    } finally {
      e.target.value = "";
    }
  };
  $("demo").onclick = async () => {
    if (
      await ask(
        "¿Sustituir el viaje actual por el ejemplo ficticio? Exporta antes si quieres conservarlo.",
        "Cargar ejemplo",
      )
    ) {
      replaceTrip(M.demoTrip());
      changed("Ejemplo cargado.");
    }
  };
  $("reset").onclick = async () => {
    if (
      !(await ask(
        "¿Borrar todos los datos locales de este planificador, incluidas preferencias y copias de recuperación? Exporta antes si quieres conservar el viaje.",
        "Borrar datos",
      ))
    )
      return;
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key === STORAGE_KEY || key?.startsWith(STORAGE_KEY + "-")) keys.push(key);
      }
      keys.forEach((key) => localStorage.removeItem(key));
      state.unreadableBackup = null;
      state.previousVersionBackup = null;
      setTheme("light");
      replaceTrip(M.newTrip());
      changed("Datos locales borrados. Configura un nuevo viaje.");
    } catch {
      notify("No se pudieron borrar los datos locales. Revisa los permisos del navegador.");
    }
  };
}
