/** Ratón, tacto y teclado sobre el lienzo del grafo. */
import { $ } from "../utils/dom.js";
import { activeLayout, state } from "../state/state.js";
import { save } from "../state/storage.js";
import { select } from "../state/store.js";
import * as M from "../../domain/index.js";
import { editLocation } from "../forms/location.js";
import { openConnection } from "../forms/connection.js";
import { editOption } from "../forms/option/draft.js";
import { applyViewport, labelAt, nodeBox, renderGraph, zoom } from "../views/graph.js";

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const activateNode = (id) => select({ type: "node", id });

const activateOffer = (id) => select({ type: "offer", id });

const activateEdge = (edge) =>
  select({ type: "connection", id: edge.connection, optionId: edge.option || undefined });

function refocus(selector) {
  $("graph-content").querySelector?.(selector)?.focus();
}

/** Mueve un nodo (id de ubicación) o la tarjeta de una arista (id de su opción). */
function moveItem(id, x, y) {
  activeLayout()[id] = { x: Math.round(x), y: Math.round(y), manual: true };
  state.positionsSaved = false;
  renderGraph();
}

function savePositions() {
  save();
  renderGraph();
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Coordenadas del lienzo (sin zoom ni desplazamiento) bajo un evento de puntero. */
function canvasPoint(svg, e) {
  const box = svg.getBoundingClientRect(),
    { x, y, k } = state.viewport;
  return { x: (e.clientX - box.left - x) / k, y: (e.clientY - box.top - y) / k };
}

/** Punto de conexión (borde derecho, centro vertical) de la tarjeta de una ubicación. */
const handlePoint = (id) => {
  const n = nodeBox(id);
  return { x: n.x + n.width, y: n.y + n.height / 2 };
};

export function bindGraph() {
  const svg = $("graph");
  let drag = null,
    preview = null;
  const endLink = () => {
    preview?.remove();
    preview = null;
    drag = null;
  };
  // En captura y antes que el resto: Escape cancela el arrastre sin cerrar el panel.
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !drag?.link) return;
      e.stopImmediatePropagation();
      endLink();
    },
    true,
  );
  // El grafo se repinta al seleccionar y sustituye los elementos: el doble clic nativo no llega.
  let lastTap = null;
  const doubleTap = (key) => {
    const now = Date.now(),
      twice = lastTap?.key === key && now - lastTap.at < 400;
    lastTap = twice ? null : { key, at: now };
    return twice;
  };
  const edit = ({ id, edge }) => {
    if (id) {
      const l = M.locationById(state.trip, id);
      if (l) editLocation(l);
    } else {
      const c = state.trip.connections.find((x) => x.id === edge.connection),
        o = c?.options.find((x) => x.id === edge.option);
      if (c) editOption(c, o ?? null);
    }
  };
  svg.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    const handle = e.target.closest?.("[data-link]");
    if (handle) {
      const from = activeLayout()[handle.dataset.link];
      if (!from) return;
      drag = { link: handle.dataset.link, moved: false };
      preview = document.createElementNS(SVG_NS, "path");
      preview.setAttribute("class", "link-preview");
      $("graph-content").append(preview);
      svg.setPointerCapture?.(e.pointerId);
      return;
    }
    const node = e.target.closest?.("[data-node]"),
      badge = e.target.closest?.("[data-offer]"),
      tag = !badge && e.target.closest?.(".edge-tag"),
      edge = e.target.closest?.("[data-connection]"),
      // Los nodos y las tarjetas de arista se identifican por su id estable.
      id = node?.dataset.node ?? (tag && (tag.dataset.option || tag.dataset.connection));
    drag = {
      x: e.clientX,
      y: e.clientY,
      id,
      offer: badge?.dataset.offer,
      edge: edge && { connection: edge.dataset.connection, option: edge.dataset.option },
      origin: id
        ? { ...(node ? activeLayout()[id] : labelAt(id)) }
        : { x: state.viewport.x, y: state.viewport.y },
      moved: false,
    };
    svg.setPointerCapture?.(e.pointerId);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (drag.link) {
      const a = handlePoint(drag.link),
        b = canvasPoint(svg, e);
      drag.moved = true;
      preview.setAttribute("d", `M${a.x} ${a.y} L${b.x} ${b.y}`);
      return;
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const { k } = state.viewport;
    if (drag.id) moveItem(drag.id, drag.origin.x + dx / k, drag.origin.y + dy / k);
    else {
      Object.assign(state.viewport, { x: drag.origin.x + dx, y: drag.origin.y + dy });
      applyViewport();
    }
  });
  svg.addEventListener("pointerup", (e) => {
    const done = drag;
    if (done?.link) {
      endLink();
      if (!done.moved) return;
      const hit = document.elementFromPoint?.(e.clientX, e.clientY)?.closest?.("[data-node]"),
        target = hit?.dataset.node;
      if (target === done.link) return;
      if (target) openConnection(done.link, target);
      else
        editLocation(null, {
          at: canvasPoint(svg, e),
          then: (l) => openConnection(done.link, l.id),
        });
      return;
    }
    drag = null;
    if (!done) return;
    if (done.moved) {
      if (done.id) savePositions();
    } else if (done.offer) activateOffer(done.offer);
    else if (done.edge) {
      activateEdge(done.edge);
      if (doubleTap(done.edge.connection + "/" + done.edge.option)) edit({ edge: done.edge });
    } else if (done.id) {
      activateNode(done.id);
      if (doubleTap(done.id)) edit({ id: done.id });
    } else if (state.selection) select(null);
  });
  svg.addEventListener("pointercancel", () => {
    if (drag?.link) return endLink();
    if (drag?.id && drag.moved) savePositions();
    drag = null;
  });
  svg.addEventListener(
    "wheel",
    (e) => {
      // Sin Ctrl/⌘ (o pellizco) la rueda sigue desplazando la página.
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const box = svg.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY / 300), { x: e.clientX - box.left, y: e.clientY - box.top });
    },
    { passive: false },
  );
  svg.addEventListener("keydown", (e) => {
    const node = e.target.closest?.("[data-node]"),
      badge = e.target.closest?.("[data-offer]"),
      edge = e.target.closest?.("[data-connection]");
    if (e.key === "Enter" || e.key === " ") {
      if (!node && !edge && !badge) return;
      e.preventDefault();
      if (badge) activateOffer(badge.dataset.offer);
      else if (node) {
        const id = node.dataset.node;
        activateNode(id);
        if (!$("dialog").open) refocus('[data-node="' + id + '"]');
      } else {
        const { connection, option } = edge.dataset;
        activateEdge({ connection, option });
        refocus('[data-connection="' + connection + '"][data-option="' + option + '"]');
      }
    } else if (ARROWS[e.key]) {
      e.preventDefault();
      const [x, y] = ARROWS[e.key];
      if (node) {
        const id = node.dataset.node,
          p = activeLayout()[id];
        moveItem(id, p.x + x * 20, p.y + y * 20);
        savePositions();
        refocus('[data-node="' + id + '"]');
      } else {
        state.viewport.x -= x * 40;
        state.viewport.y -= y * 40;
        applyViewport();
      }
    } else if (e.key === "+" || e.key === "-") zoom(e.key === "+" ? 1.2 : 1 / 1.2);
  });
}
