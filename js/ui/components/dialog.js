/** Apertura y cierre del diálogo modal. */
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { closeCalendar } from "./calendar.js";

export function openDialog(title, contents, onSave, wide = false) {
  $("dialog").classList.toggle("wide-dialog", wide);
  $("dialog").classList.toggle("option-dialog", !!state.optionDraft);
  $("dialog-form").noValidate = !!state.optionDraft;
  $("dialog-title").textContent = title;
  $("dialog-body").innerHTML = contents;
  $("form-error").hidden = true;
  state.modalSave = onSave;
  $("dialog").showModal();
  $("dialog-body").scrollTop = 0;
}

export function closeDialog() {
  if ($("dialog").open) $("dialog").close();
  discardDialogState();
}

export function discardDialogState() {
  closeCalendar();
  state.modalSave = null;
  state.optionDraft = null;
  state.tripDraft = null;
}
