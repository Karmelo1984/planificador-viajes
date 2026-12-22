/**
 * Estado de validación común de campos, formularios y diálogos:
 *  - opcional vacío: neutro y sin mensajes;
 *  - obligatorio vacío: resaltado desde la apertura, sin texto;
 *  - con error: resaltado y mensaje asociado al campo (aria-describedby);
 *  - válido: vuelve a neutro y el mensaje desaparece.
 */
import { FORM, fill, message } from "../../constants/messages.js";

/** Controles de un contenedor que participan en la validación. */
const controls = (root) =>
  [...(root.querySelectorAll?.("input, select, textarea") ?? [])].filter(
    (el) => el.type !== "hidden" && el.type !== "button" && !el.closest("[data-novalidate]"),
  );

const wrapper = (el) => el.closest(".field");
const isDate = (el) => !!wrapper(el)?.classList?.contains?.("calendar-field");
/** Elemento visible que recibe el foco: el botón del calendario si el campo es una fecha. */
const focusTarget = (el) => (isDate(el) ? wrapper(el).querySelector(".calendar-trigger") : el);

const empty = (el) => !String(el.value ?? "").trim();

/** Mensaje de la regla nativa incumplida, con sus parámetros, o null si el valor es válido. */
export function nativeMessage(el) {
  const v = el.validity;
  if (!v || v.valid) return null;
  if (v.valueMissing) return message("valueMissing");
  const params = { min: el.min, max: el.max ?? el.maxLength, campo: "" };
  if (v.badInput) return message("badInput");
  if (v.typeMismatch) return message("typeMismatch");
  if (v.rangeUnderflow) return message("rangeUnderflow", params);
  if (v.rangeOverflow) return message("rangeOverflow", params);
  if (v.stepMismatch) return message("stepMismatch");
  if (v.tooLong) return message("tooLong", { max: el.maxLength });
  if (v.tooShort) return message("tooShort", { min: el.minLength });
  return el.validationMessage || message("typeMismatch");
}

function errorBox(el) {
  const field = wrapper(el),
    id = "err-" + (el.id || el.name);
  let box = field.querySelector?.("." + "field-error");
  if (!box) {
    box = document.createElement("small");
    box.className = "field-error";
    box.id = id;
    box.setAttribute("role", "alert");
    field.append(box);
  }
  return box;
}

/** Aplica el estado visual y de accesibilidad de un campo. `error` es el texto o null. */
function paint(el, { error, missing }) {
  const field = wrapper(el);
  if (!field) return;
  field.classList.toggle("is-invalid", !!error);
  field.classList.toggle("is-required-empty", !error && missing);
  el.setAttribute("aria-invalid", error ? "true" : "false");
  const existing = field.querySelector?.(".field-error");
  if (error) {
    const box = errorBox(el);
    box.textContent = error;
    box.hidden = false;
    el.setAttribute("aria-describedby", box.id);
  } else if (existing) {
    existing.textContent = "";
    existing.hidden = true;
    el.removeAttribute("aria-describedby");
  }
}

/**
 * Evalúa un control. `attempted` indica que ya se intentó guardar: solo entonces un campo
 * obligatorio vacío recibe mensaje. Devuelve el mensaje de error actual o null.
 */
export function refreshField(el, attempted = false, custom = null) {
  if (!wrapper(el) || el.disabled || el.hidden) return null;
  const native = nativeMessage(el),
    missing = !!el.required && empty(el) && el.type !== "checkbox",
    error = custom || (missing ? (attempted ? native : null) : native);
  paint(el, { error, missing });
  return custom || native;
}

/**
 * Refresca todos los campos de un contenedor. `custom` es un mapa nombre → mensaje con los
 * errores de reglas de dominio. Devuelve los controles inválidos en orden de aparición.
 */
export function refreshFields(root, { attempted = false, custom = {} } = {}) {
  const invalid = [];
  for (const el of controls(root)) {
    if (refreshField(el, attempted, custom[el.name] ?? null)) invalid.push(el);
  }
  return invalid;
}

/** Intento de guardado: valida todo, abre su panel y enfoca el primer campo inválido. */
export function validateForm(root, custom = {}) {
  const invalid = refreshFields(root, { attempted: true, custom });
  if (!invalid.length) return { ok: true, count: 0 };
  const first = invalid[0],
    panel = first.closest?.("details");
  if (panel) panel.open = true;
  focusTarget(first)?.focus?.();
  return { ok: false, count: invalid.length, first };
}

export function focusField(el) {
  if (el) focusTarget(el)?.focus?.();
}

export const invalidSummary = (count) =>
  count > 1 ? fill(FORM.invalidCount, { n: count }) : FORM.invalid;
