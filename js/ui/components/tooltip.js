/** Tooltip común: ratón, teclado y táctil. Los textos viven en constants/tooltips.js. */
import { TIPS } from "../../constants/tooltips.js";
import { fill } from "../../constants/messages.js";

/** Espera antes de mostrar la ayuda con ratón o teclado, para no molestar al usar la interfaz. */
const TIP_DELAY_MS = 600;

const providers = new Map();

/** Registra cómo obtener los parámetros dinámicos de una clave (`grupo.clave`). */
export const registerTipParams = (key, provider) => providers.set(key, provider);

/** Sin líneas vacías: los parámetros opcionales que faltan no dejan huecos. */
const clean = (text) =>
  text
    .split("\n")
    .filter((line) => line.trim())
    .join("\n");

/** Texto de una clave `grupo.clave` con sus parámetros; null si no existe. */
export function tipText(key, params = {}) {
  const [group, name] = String(key).split(/\.(.+)/);
  const text = TIPS[group]?.[name];
  return text === undefined ? null : clean(fill(text, params));
}

/** Clave del campo sin los prefijos de trayecto, escala, lado de la conexión o ruta. */
export function fieldKey(name, inOption = false) {
  if (/^linkLabel-/.test(name)) return "linkName";
  if (/^linkUrl-/.test(name)) return "url";
  if (/^term-/.test(name)) return "fareTerms";
  const key = String(name)
    .replace(/^t\d+-/, "")
    .replace(/^stop-\d+-/, "")
    .replace(/^((from|to|ret|r\d+)-)+/, "")
    .replace(/^hotel-/, "")
    .replace(/^bag-\w+-piece-\d+$/, "piece")
    .replace(/^bag-\w+-(\w+)$/, "$1")
    .replace(/^day-\d+$/, "day")
    .replace(/^(hour|minute)-.*/, "$1")
    .replace(/^group-\w+$/, "groupRequirement");
  if (["personal", "cabin", "checked", "special"].includes(key)) return "requirement";
  return key === "minConnection" && inOption ? "minConnectionOption" : key;
}

/** Clave `grupo.clave` de un elemento descrito por sus atributos, o null si no tiene ayuda. */
export function tipKey({ tip, id, action, name, inOption }) {
  const candidates = [
    tip,
    action && "actions." + action,
    id && "ids." + id,
    name && "fields." + fieldKey(name, inOption),
  ];
  return candidates.find((key) => key && tipText(key) !== null) ?? null;
}

const near = (el, selector) => el.closest?.(selector) ?? null;

/** Elemento que describe el ratón o el foco: el propio control o el campo que lo contiene. */
function describe(el) {
  const marked = near(el, "[data-tip]");
  if (marked) return { target: marked, tip: marked.dataset.tip };
  const control =
    near(el, "button, a, [data-action], input, select, textarea") ||
    near(el, ".field")?.querySelector?.("input, select, textarea") ||
    near(el, "label[for]") ||
    el;
  const label = control.tagName === "LABEL" ? document.getElementById(control.htmlFor) : null,
    source = label || control;
  return {
    target: near(el, ".field") && source !== control ? control : source,
    id: source.id,
    action: source.dataset?.action,
    name: source.name,
    disabled: source.disabled ? source.dataset?.disabledTip : undefined,
    inOption: !!near(source, ".option-dialog"),
  };
}

/** Texto final del elemento: su ayuda y, si está deshabilitado, el motivo. */
export function tipFor(el) {
  const d = describe(el),
    key = tipKey(d),
    text = key ? tipText(key, providers.get(key)?.(d.target)) : null,
    reason = d.disabled && tipText("disabled." + d.disabled);
  return {
    target: d.target,
    text: [text, reason && "Deshabilitado: " + reason].filter(Boolean).join("\n"),
  };
}

let current = null;
let timer = 0;

const box = () => document.getElementById("tooltip");

function place(target, tip) {
  const t = target.getBoundingClientRect(),
    w = tip.offsetWidth,
    h = tip.offsetHeight,
    margin = 8,
    left = Math.min(Math.max(margin, t.left + t.width / 2 - w / 2), innerWidth - w - margin),
    below = t.bottom + margin + h <= innerHeight,
    top = below ? t.bottom + margin : Math.max(margin, t.top - margin - h);
  tip.style.left = Math.round(left) + "px";
  tip.style.top = Math.round(top) + "px";
}

export function hideTip() {
  clearTimeout(timer);
  if (current) current.removeAttribute?.("aria-describedby");
  current = null;
  const tip = box();
  if (tip?.matches?.(":popover-open")) tip.hidePopover();
}

export function showTip(el) {
  const { target, text } = tipFor(el),
    tip = box();
  if (!tip || !text) return hideTip();
  if (target === current) return;
  hideTip();
  current = target;
  tip.textContent = text;
  // Capa superior: queda por encima del diálogo modal.
  tip.showPopover?.();
  target.setAttribute?.("aria-describedby", "tooltip");
  place(target, tip);
}

export function bindTooltips() {
  const touch = (e) => e.pointerType === "touch";
  document.addEventListener("pointerover", (e) => {
    if (touch(e)) return;
    clearTimeout(timer);
    timer = setTimeout(() => showTip(e.target), TIP_DELAY_MS);
  });
  document.addEventListener("pointerout", (e) => {
    if (!touch(e)) hideTip();
  });
  document.addEventListener("focusin", (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => showTip(e.target), TIP_DELAY_MS);
  });
  document.addEventListener("focusout", hideTip);
  document.addEventListener("keydown", (e) => e.key === "Escape" && hideTip());
  document.addEventListener("pointerdown", (e) => {
    hideTip();
    if (!touch(e)) return;
    // Táctil: se muestra al tocar y se oculta solo.
    showTip(e.target);
    timer = setTimeout(hideTip, 3500);
  });
  document.addEventListener("scroll", hideTip, true);
}
