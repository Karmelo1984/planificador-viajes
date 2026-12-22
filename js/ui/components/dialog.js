/** Apertura y cierre del diálogo modal. */
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { closeCalendar } from "./calendar.js";
import { refreshFields } from "./validation.js";

/**
 * `check(formData)` devuelve {nombreDeCampo: mensaje} con los errores de reglas de dominio;
 * se evalúa al escribir y al guardar.
 */
export function openDialog(title, contents, onSave, wide = false, check = null) {
  $("dialog").classList.toggle("wide-dialog", wide);
  $("dialog").classList.toggle("option-dialog", !!state.optionDraft);
  // La validación la hace refreshFields: mensajes propios, asociados a cada campo.
  $("dialog-form").noValidate = true;
  $("dialog-title").textContent = title;
  $("dialog-body").innerHTML = contents;
  $("form-error").hidden = true;
  state.modalSave = onSave;
  state.dialogCheck = check;
  state.dialogAttempted = false;
  $("dialog").showModal();
  refreshDialogFields();
  $("dialog-body").scrollTop = 0;
}

/** Repinta el estado de los campos del diálogo (al abrir, redibujar o escribir). */
export function refreshDialogFields() {
  const body = $("dialog-body"),
    custom = state.dialogCheck?.(new FormData($("dialog-form"))) ?? {};
  return refreshFields(body, { attempted: state.dialogAttempted, custom });
}

export function closeDialog() {
  if ($("dialog").open) $("dialog").close();
  discardDialogState();
}

export function discardDialogState() {
  closeCalendar();
  state.modalSave = null;
  state.dialogCheck = null;
  state.dialogAttempted = false;
  state.optionDraft = null;
  state.optionSession = null;
  state.tripDraft = null;
}
