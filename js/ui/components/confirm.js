import { $ } from "../utils/dom.js";

/** Diálogo independiente para no descartar el borrador del formulario inferior. */
export function ask(message, action = "Continuar") {
  const box = $("decision");
  if (box.open) return Promise.resolve(false);
  $("decision-text").textContent = message;
  $("decision-accept").textContent = action;
  $("decision-accept").className =
    "button " + (/^(Eliminar|Borrar)/.test(action) ? "delete" : "save");
  box.returnValue = "";
  return new Promise((resolve) => {
    box.onclose = () => {
      box.onclose = null;
      resolve(box.returnValue === "yes");
    };
    box.showModal();
  });
}
