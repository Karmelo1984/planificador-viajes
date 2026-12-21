/** Avisos temporales. */
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";

export function notify(message) {
  clearTimeout(state.toastTimer);
  $("message").textContent = message;
  $("message").hidden = false;
  state.toastTimer = setTimeout(() => ($("message").hidden = true), 3200);
}
