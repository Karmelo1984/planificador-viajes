/** Ratón, tacto y teclado sobre el lienzo del grafo. */
import { $ } from "../utils/dom.js";
import { state } from "../state/state.js";
import { save } from "../state/storage.js";
import { select } from "../state/store.js";
import { applyViewport, labelAt, renderGraph, zoom } from "../views/graph.js";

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
  state.trip.layout[id] = { x: Math.round(x), y: Math.round(y), manual: true };
  state.positionsSaved = false;
  renderGraph();
}

function savePositions() {
  save();
  renderGraph();
}

export function bindGraph() {
  const svg = $("graph");
  let drag = null;
  svg.addEventListener("pointerdown", (e) => {
    if (e.button) return;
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
        ? { ...(node ? state.trip.layout[id] : labelAt(id)) }
        : { x: state.viewport.x, y: state.viewport.y },
      moved: false,
    };
    svg.setPointerCapture?.(e.pointerId);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag) return;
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
  svg.addEventListener("pointerup", () => {
    const done = drag;
    drag = null;
    if (!done) return;
    if (done.moved) {
      if (done.id) savePositions();
    } else if (done.offer) activateOffer(done.offer);
    else if (done.edge) activateEdge(done.edge);
    else if (done.id) activateNode(done.id);
    else if (state.selection) select(null);
  });
  svg.addEventListener("pointercancel", () => {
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
          p = state.trip.layout[id];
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
