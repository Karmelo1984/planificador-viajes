/** Tema claro y oscuro. */
import { $ } from "../utils/dom.js";
import { THEME_STORAGE_KEY } from "../../constants/storage.js";

export function setTheme(theme, persist = false) {
  const next = theme === "dark" ? "dark" : "light";
  const dark = next === "dark";
  document.documentElement.dataset.theme = next;
  const toggle = $("theme");
  toggle.textContent = dark ? "☀︎" : "☾";
  toggle.title = dark ? "Activar modo claro" : "Activar modo oscuro";
  toggle.setAttribute("aria-pressed", String(dark));
  if (persist)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
}

export function loadTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY);
  } catch {}
  setTheme(saved);
}
