/** Convierte las cajas medidas en el navegador a trazos y texto seleccionable en puntos PDF. */
import { PRINT } from "../../constants/itinerary.js";
const pt = (n) => parseFloat(n) * PRINT.pointsPerPixel;
const color = (rgb) =>
  "#" +
  rgb
    .match(/\d+/g)
    .slice(0, 3)
    .map((n) => Number(n).toString(16).padStart(2, "0"))
    .join("");
export function vectorPage(page) {
  const origin = page.getBoundingClientRect(),
    canvas = [],
    lines = [],
    doc = page.ownerDocument;
  const rect = (r) => ({
    x: pt(r.left - origin.left),
    y: pt(r.top - origin.top),
    w: pt(r.width),
    h: pt(r.height),
  });
  const line = (x1, y1, x2, y2, lineWidth, lineColor) =>
    canvas.push({ type: "line", x1, y1, x2, y2, lineWidth, lineColor });
  function draw(el) {
    const s = doc.defaultView.getComputedStyle(el);
    const { x, y, w, h } = rect(el.getBoundingClientRect()),
      r = pt(s.borderTopLeftRadius);
    const top = pt(s.borderTopWidth),
      bottom = pt(s.borderBottomWidth),
      left = pt(s.borderLeftWidth);
    const fill = s.backgroundColor.endsWith(", 0)") ? null : color(s.backgroundColor);
    if (fill || r)
      canvas.push({
        type: "rect",
        x,
        y,
        w,
        h,
        r,
        ...(fill ? { color: fill } : {}),
        ...(top ? { lineWidth: top, lineColor: color(s.borderTopColor) } : {}),
      });
    if (!r && top) line(x, y, x + w, y, top, color(s.borderTopColor));
    if (!r && bottom) line(x, y + h, x + w, y + h, bottom, color(s.borderBottomColor));
    if (left > top)
      line(x + left / 2, y + r / 2, x + left / 2, y + h - r / 2, left, color(s.borderLeftColor));
    for (const node of el.childNodes) {
      if (node.nodeType === 1) draw(node);
      else if (node.nodeType === 3 && node.textContent.trim()) {
        const range = doc.createRange();
        let prev = null;
        const flush = () => {
          if (!prev || !prev.text.trim()) return;
          const fontSize = pt(s.fontSize),
            link = el.closest("a")?.href;
          lines.push({
            text: prev.text,
            noWrap: true,
            fontSize,
            bold: parseInt(s.fontWeight) >= 600,
            color: color(s.color),
            characterSpacing: pt(s.letterSpacing) || 0,
            absolutePosition: { x: prev.x, y: prev.y + (prev.h - fontSize) / 2 },
            ...(link ? { link, decoration: "underline" } : {}),
          });
        };
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const pos = rect(range.getBoundingClientRect());
          if (!pos.w) continue;
          if (!prev || prev.y !== pos.y) {
            flush();
            prev = { ...pos, text: "" };
          }
          prev.text += node.data[i];
        }
        flush();
      }
    }
  }
  draw(page);
  return [{ canvas, absolutePosition: { x: 0, y: 0 } }, ...lines];
}
