const paths = {
  list: "M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11",
  graph: "M5 8v8m3-10 9 5m-9 7 9-5M2 3h6v5H2zM2 16h6v5H2zM16 9h6v6h-6z",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  arrange: "M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4M5 16v-4h14v4",
  expand: "M14 3h7v7m0-7-7 7M3 14v7h7m-7 0 7-7",
  shrink: "M21 3l-7 7m0-7v7h7M3 21l7-7m0 7v-7H3",
  undo: "M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2",
  redo: "m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2",
};
export function iconButton(button, icon, name) {
  button.setAttribute("aria-label", name);
  button.classList.toggle("tool-icon", true);
  button.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[icon]}"/></svg>`;
}
