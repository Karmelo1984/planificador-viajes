/* Distribución del grafo: modos, ida y vuelta, ámbitos, persistencia y ausencia de efectos en el optimizador. */
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/domain/index.js";
import { ensureLayout, graphModel } from "../js/ui/views/graph-model.js";
import { state } from "../js/ui/state/state.js";

const now = new Date("2026-12-20T12:00:00Z"),
  wide = { width: 1400, height: 700 },
  tall = { width: 500, height: 900 };

/** Valencia → Seúl → Tokio → Valencia: el viaje de ejemplo con regreso. */
function demo(kind = "roundtrip") {
  const t = M.demoTrip(now);
  t.route.kind = kind;
  state.trip = t;
  return t;
}
const place = (t, name) => t.locations.find((l) => l.name === name);
const context = (t, size) => ({ sequence: M.routeSequence(t), starts: M.startIds(t), size });
const candidates = (t, size) => {
  const model = graphModel(t);
  return { model, list: M.layoutCandidates(model.nodes, model.edges, context(t, size)) };
};
const best = (list) => list.reduce((a, c) => (c.cost < a.cost ? c : a));

test("ida y vuelta a otra ubicación de la ciudad: ambos nodos, sin conexión inventada", () => {
  const t = demo(),
    casa = place(t, "Casa").id,
    airport = place(t, "Aeropuerto VLC").id,
    seq = M.routeSequence(t),
    connections = JSON.stringify(t.connections);
  assert.deepEqual([seq[0], seq.at(-1)], [casa, airport]);
  const { list } = candidates(t, wide);
  for (const c of list) assert.notDeepEqual(c.positions[casa], c.positions[airport]);
  assert.equal(JSON.stringify(t.connections), connections);
});

test("ida y vuelta a la misma ubicación: un único nodo para el origen y el final", () => {
  const t = demo(),
    casa = place(t, "Casa"),
    airport = place(t, "Aeropuerto VLC");
  for (const c of t.connections)
    if (c.toId === airport.id && c.fromId === place(t, "Narita").id) c.toId = casa.id;
  t.route.stops[0].locationId = casa.id;
  const seq = M.routeSequence(t),
    model = graphModel(t),
    { list } = candidates(t, wide);
  assert.equal(seq[0], seq.at(-1));
  assert.equal(new Set(seq).size, seq.length - 1);
  for (const c of list) assert.equal(Object.keys(c.positions).length, model.nodes.length);
  // El sentido de cada arista es el de su conexión.
  for (const e of model.edges) assert.deepEqual([e.from, e.to], [e.c.fromId, e.c.toId]);
  assert.equal(best(list).mode, "circular");
});

test("sin enlace de regreso se indica como pendiente y no se crea ninguna arista", () => {
  const t = demo(),
    airport = place(t, "Aeropuerto VLC").id,
    casa = place(t, "Casa");
  t.route.stops[0].locationId = casa.id;
  t.route.stops.push({ ...t.route.stops[0] });
  t.route.kind = "oneway";
  t.connections = t.connections.filter((c) => c.toId !== airport);
  const before = t.connections.length,
    leg = M.coverage(t, now).legs.at(-1);
  assert.equal(leg.covered, false);
  assert.equal(leg.suggestion.to.locationId, casa.id);
  graphModel(t);
  assert.equal(t.connections.length, before);
});

test("la automática mejora el zoom y el aprovechamiento de la horizontal en un viaje de ida y vuelta", () => {
  const t = demo(),
    { list } = candidates(t, wide),
    chosen = best(list),
    horizontal = list.find((c) => c.mode === "horizontal");
  assert.notEqual(chosen.mode, "horizontal");
  assert.ok(chosen.metrics.zoom > horizontal.metrics.zoom * 1.3);
  assert.ok(chosen.metrics.usage > horizontal.metrics.usage);
  assert.ok(chosen.metrics.crossings <= horizontal.metrics.crossings * 8);
});

test("ningún modo solapa elementos ni atraviesa nodos o tarjetas, en lienzos anchos y altos", () => {
  for (const kind of ["oneway", "roundtrip"])
    for (const size of [wide, tall])
      for (const c of candidates(demo(kind), size).list) {
        assert.equal(c.metrics.overlaps, 0, kind + " " + c.mode);
        assert.equal(c.metrics.through, 0, kind + " " + c.mode);
      }
});

test("un lienzo alto prefiere apilar y nunca queda peor que la horizontal", () => {
  const { list } = candidates(demo("oneway"), tall),
    chosen = best(list);
  assert.ok(chosen.metrics.zoom >= list.find((c) => c.mode === "horizontal").metrics.zoom);
  assert.equal(chosen.mode, "vertical");
});

test("los nodos desconectados van aparte y no alargan el recorrido principal", () => {
  const t = demo(),
    extras = ["Museo", "Hotel"].map((n) => M.newLocation(n, "Madrid", "ES"));
  t.locations.push(...extras);
  const model = graphModel(t),
    main = model.nodes.filter((n) => !extras.some((x) => x.id === n.id));
  for (const mode of ["horizontal", "vertical", "circular"]) {
    const positions = M.autoLayout(model.nodes, model.edges, { ...context(t, wide), mode }),
      bottom = Math.max(...main.map((n) => positions[n.id].y + n.height));
    for (const x of extras) assert.ok(positions[x.id].y >= bottom, mode);
    const boxes = model.nodes.map((n) => ({ ...n, ...positions[n.id] }));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(!M.overlaps(a, b), mode)));
  }
});

test("un ámbito de tramo tiene sus posiciones y no toca las del viaje completo", () => {
  const t = demo();
  ensureLayout(t, graphModel(t));
  const all = structuredClone(t.layout),
    focus = M.coverage(t, now).legs[0],
    model = graphModel(t, M.layoutFor(t, 0));
  ensureLayout(t, model, { leg: 0, focus });
  assert.deepEqual(t.layout, all);
  assert.deepEqual(Object.keys(t.legLayouts[0]).sort(), [...focus.nodeIds].sort());
});

test("modo y posiciones por ámbito sobreviven a exportar e importar; lo antiguo recibe valores iniciales", () => {
  const t = demo();
  t.layoutMode = "circular";
  ensureLayout(t, graphModel(t));
  t.legLayouts[1] = { [t.locations[0].id]: { x: 5, y: 6, manual: true, evil: 1 } };
  const again = M.importTrip(JSON.parse(JSON.stringify(t)));
  assert.equal(again.layoutMode, "circular");
  assert.deepEqual(again.layout, t.layout);
  assert.deepEqual(again.legLayouts, { 1: { [t.locations[0].id]: { x: 5, y: 6, manual: true } } });
  const old = JSON.parse(JSON.stringify(t));
  delete old.layoutMode;
  delete old.legLayouts;
  assert.deepEqual([M.importTrip(old).layoutMode, M.importTrip(old).legLayouts], ["circular", {}]);
  for (const bad of [
    { layoutMode: "espiral" },
    { legLayouts: { x: {} } },
    { legLayouts: { 0: { a: {} } } },
  ])
    assert.throws(() => M.importTrip({ ...JSON.parse(JSON.stringify(t)), ...bad }));
});

test("reorganizar no cambia los resultados del optimizador", () => {
  const t = demo(),
    expected = JSON.stringify(M.combine(t, now));
  for (const layoutMode of Object.keys(M.LAYOUT_MODES)) {
    t.layoutMode = layoutMode;
    t.layout = {};
    ensureLayout(t, graphModel(t));
    assert.equal(JSON.stringify(M.combine(t, now)), expected, layoutMode);
  }
});

test("casos límite: sin nodos, un nodo y una sola ubicación obligatoria", () => {
  assert.deepEqual(M.autoLayout([], []), {});
  assert.deepEqual(M.layoutCandidates([], []), []);
  const one = [{ id: "a", width: 192, height: 120 }];
  for (const mode of Object.keys(M.LAYOUT_MODES))
    assert.deepEqual(Object.keys(M.autoLayout(one, [], { mode, sequence: ["a"] })), ["a"]);
});
