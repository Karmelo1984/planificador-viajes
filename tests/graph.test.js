/* Regresiones del multigrafo de ubicaciones, horarios flexibles y distribución. */
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/domain/index.js";
import { cityTrip, v2 } from "./helpers.js";
import { ensureLayout, graphModel } from "../js/ui/views/graph-model.js";
import { state } from "../js/ui/state/state.js";

const now = new Date("2026-12-20T12:00:00Z");
// Las tarjetas formatean importes en la moneda del viaje abierto.
state.trip = M.newTrip();

/** El escenario de la maqueta, de ida, con margen para los vuelos. */
function oneWay() {
  const t = M.demoTrip(now);
  t.route.kind = "oneway";
  t.route.stops = t.route.stops.slice(0, 2);
  return t;
}
const place = (t, name) => t.locations.find((l) => l.name === name);
const link = (t, a, b) =>
  t.connections.find((c) => c.fromId === place(t, a).id && c.toId === place(t, b).id);
const only = (connection, name) =>
  (connection.options = connection.options.filter((o) => o.name === name));
const drop = (t, a, b) => (t.connections = t.connections.filter((c) => c !== link(t, a, b)));
/** Deja solo Casa → Sorolla → Atocha → Barajas → Incheon, una opción por conexión. */
function railway() {
  const t = oneWay();
  drop(t, "Casa", "Aeropuerto VLC");
  only(link(t, "Casa", "Joaquín Sorolla"), "Taxi");
  only(link(t, "Joaquín Sorolla", "Atocha"), "AVE");
  only(link(t, "Atocha", "Barajas T4"), "Cercanías");
  return t;
}

test("la demostración es válida y cubre los tres tramos, el primero con tres rutas físicas", () => {
  const t = M.validateTrip(M.demoTrip(now)),
    c = M.coverage(t, now);
  assert.equal(c.covered, 3);
  assert.equal(c.total, 3);
  assert.equal(c.legs[0].routeCount, 3);
  assert.deepEqual(
    c.legs.map((l) => l.status),
    ["covered", "verified", "verified"],
  );
});

test("las aristas paralelas generan itinerarios independientes", () => {
  const t = railway();
  const only = link(t, "Atocha", "Barajas T4").options[0];
  for (const name of ["B", "C"])
    link(t, "Atocha", "Barajas T4").options.push({ ...structuredClone(only), id: M.uid(), name });
  t.connections
    .flatMap((c) => c.options)
    .forEach((o, i) => o.segments.forEach((s) => (s.id = "seg" + i + s.id)));
  t.connections.flatMap((c) => c.options).forEach((o) => (o.hotels = []));
  const r = M.combine(t, now);
  assert.equal(r.results.length, 3);
  assert.equal(r.coverage.legs[0].routeCount, 1);
});

test("admite conexiones urbanas y no salta entre estaciones de la misma ciudad", () => {
  const t = railway();
  assert.equal(M.combine(t, now).results.length, 1);
  drop(t, "Atocha", "Barajas T4");
  assert.equal(M.coverage(t, now).covered, 0);
  assert.equal(M.combine(t, now).results.length, 0);
});

test("no permite bucles ni conexiones duplicadas; la inversa es independiente", () => {
  const t = oneWay(),
    [first] = t.connections;
  t.connections.push(M.newConnection(first.toId, first.fromId));
  assert.doesNotThrow(() => M.validateTrip(t));
  t.connections.push(M.newConnection(first.fromId, first.toId));
  assert.throws(() => M.validateTrip(t), /Conexión/);
  t.connections.pop();
  t.connections.push(M.newConnection(first.fromId, first.fromId));
  assert.throws(() => M.validateTrip(t), /Conexión/);
});

test("los horarios flexibles se ajustan al transporte fijo anterior y siguiente", () => {
  const t = railway(),
    [r] = M.combine(t, now).results,
    [taxi, ave, local, flight] = r.choices;
  assert.equal(r.estimated, true);
  assert.equal(r.uncertain, false);
  // Antes del primer horario fijo: lo más tarde posible.
  assert.equal(taxi.last.arrive.slice(11), ave.first.depart.slice(11));
  // Después: en cuanto pasa la frecuencia del servicio.
  assert.equal(local.first.depart.slice(11), "09:15");
  assert.equal(local.last.arrive.slice(11), "09:55");
  assert.equal(flight.first.depart.slice(11), "14:00");
});

test("el margen de embarque y la franja de servicio descartan itinerarios", () => {
  const t = railway(),
    cercanias = link(t, "Atocha", "Barajas T4").options[0];
  link(t, "Barajas T4", "Incheon").options[0].boardingMargin = 300;
  assert.equal(M.combine(t, now).discarded.connections, 1);
  link(t, "Barajas T4", "Incheon").options[0].boardingMargin = 60;
  Object.assign(cercanias.schedule, { from: "22:00", to: "23:00" });
  assert.equal(M.combine(t, now).discarded.connections, 1);
});

test("una ubicación concreta como destino obligatorio exige llegar a ella", () => {
  const t = oneWay();
  t.route.stops.splice(1, 0, { city: "Zúrich", country: "CH" });
  assert.equal(M.combine(t, now).results.length, 2);
  t.route.stops[1] = { ...t.route.stops[1], locationId: place(t, "Atocha").id, city: "Madrid" };
  t.route.stops[1].country = "ES";
  const r = M.combine(t, now);
  assert.ok(r.results.length > 0);
  assert.ok(r.results.every((x) => x.choices.some((c) => c.target.name === "Atocha")));
});

test("una escala interna no visita un destino obligatorio", () => {
  const t = oneWay();
  drop(t, "Aeropuerto VLC", "Aeropuerto ZRH");
  link(t, "Aeropuerto VLC", "Incheon").options[0].segments[0].stops = [
    { ...M.newLayover(), city: "Zúrich", country: "CH", minutes: 60 },
  ];
  t.route.stops.splice(1, 0, { city: "Zúrich", country: "CH" });
  assert.equal(M.coverage(t, now).legs[0].covered, false);
});

test("una alternativa incompleta no invalida otra completa; verificado exige horarios fijos", () => {
  const t = oneWay();
  link(t, "Aeropuerto VLC", "Incheon").options[0].segments[0].basePrice = null;
  let [leg] = M.coverage(t, now).legs;
  assert.equal(leg.status, "covered");
  assert.equal(leg.checks.cost, true);
  link(t, "Aeropuerto VLC", "Incheon").options[0].segments[0].basePrice = 100;
  const home = place(t, "Casa");
  t.route.stops[0] = { ...t.route.stops[0], locationId: place(t, "Aeropuerto VLC").id };
  assert.notEqual(home.id, t.route.stops[0].locationId);
  [leg] = M.coverage(t, now).legs;
  assert.equal(leg.status, "verified");
});

test("el coste suma cada opción una sola vez, con grupo y persona", () => {
  const [r] = M.combine(railway(), now).results;
  // Taxi 12 (grupo) + AVE 45×2 + Cercanías 3×2 + avión 455×2.
  assert.equal(r.total, 1018);
});

test("editar una ubicación se refleja en todas las opciones que la referencian", () => {
  const t = oneWay(),
    vlc = place(t, "Aeropuerto VLC");
  Object.assign(vlc, { name: "Manises", city: "Las Palmas", zone: "Atlantic/Canary" });
  M.validateTrip(t);
  const flight = link(t, "Manises", "Incheon").options[0].segments[0];
  assert.equal(flight.originStation, "Manises");
  assert.equal(flight.departZone, "Atlantic/Canary");
  assert.equal(flight.departOffset, "+00:00");
});

test("la migración no inventa estaciones ni desplazamientos y es persistente", () => {
  const data = v2();
  data.stages[0].options[0].segments[0].originStation = "";
  const t = M.importTrip(data);
  assert.ok(
    t.locations.some((l) => l.provisional && l.name === "Valencia (pendiente de confirmar)"),
  );
  assert.equal(t.connections.flatMap((c) => c.options).length, 7);
  // Llega a ICN pero sale de GMP: sin conexión entre ambos no se enlazan.
  assert.equal(M.combine(t, now).results.length, 2);
  assert.deepEqual(M.importTrip(JSON.parse(JSON.stringify(t))), t);
  assert.equal(cityTrip().locations.length, 3);
});

test("detecta posibles duplicados normalizando nombre, ciudad y país", () => {
  const a = M.newLocation("Atocha", "Madrid", "ES"),
    b = M.newLocation("  ATOCHA ", "madrid", "ES");
  assert.equal(M.locationKey(a), M.locationKey(b));
  assert.notEqual(M.locationKey(a), M.locationKey({ ...b, country: "US" }));
});

const demoLayout = () => {
  const t = M.demoTrip(now),
    model = graphModel(t);
  ensureLayout(t, model);
  const nodes = model.nodes.map((n) => ({ ...n, ...t.layout[n.id] }));
  return { t, model, nodes, paths: M.routeEdges(nodes, model.edges) };
};

/** Tramos rectos de un recorrido, con el eje y el intervalo que ocupan. */
const segments = (points) =>
  points.slice(1).map((b, i) => {
    const a = points[i],
      axis = a.y === b.y ? "h" : "v",
      [p, q] = axis === "h" ? [a.x, b.x] : [a.y, b.y];
    return { axis, at: axis === "h" ? a.y : a.x, from: Math.min(p, q), to: Math.max(p, q) };
  });

test("la distribución es determinista y, en horizontal, va de izquierda a derecha", () => {
  const { t, model } = demoLayout(),
    again = M.autoLayout(model.nodes, model.edges, {
      sequence: M.routeSequence(t),
      starts: M.startIds(t),
    });
  assert.deepEqual(again, t.layout);
  assert.deepEqual(
    M.routeEdges(
      model.nodes.map((n) => ({ ...n, ...again[n.id] })),
      model.edges,
    ),
    demoLayout().paths,
  );
  // Sin el regreso, que cierra un ciclo, todas las conexiones van de izquierda a derecha.
  const acyclic = M.demoTrip(now),
    narita = place(acyclic, "Narita").id;
  acyclic.connections = acyclic.connections.filter((c) => c.fromId !== narita);
  const model2 = graphModel(acyclic),
    layout = M.autoLayout(model2.nodes, model2.edges, {
      mode: "horizontal",
      starts: M.startIds(acyclic),
    });
  for (const c of acyclic.connections) assert.ok(layout[c.fromId].x < layout[c.toId].x);
});

test("sin solapes entre nodos y tarjetas; ninguna arista cruza otros elementos", () => {
  const { model, nodes, paths } = demoLayout(),
    boxes = [...nodes, ...paths.map((p) => p.label)];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(!M.overlaps(a, b))));
  paths.forEach((path, i) => {
    const own = [model.edges[i].from, model.edges[i].to];
    for (const s of segments(path.points))
      for (const box of boxes) {
        if (box === path.label || own.includes(box.id)) continue;
        const rect =
          s.axis === "h"
            ? { x: s.from, y: s.at, width: s.to - s.from, height: 0 }
            : { x: s.at, y: s.from, width: 0, height: s.to - s.from };
        assert.ok(!M.overlaps(rect, box), "arista " + i);
      }
  });
  assert.ok(M.overlaps(nodes[0], nodes[0]));
});

test("las aristas paralelas tienen anclajes y carriles propios", () => {
  const { paths } = demoLayout(),
    ends = paths.flatMap((p) => [p.points[0], p.points.at(-1)]).map((p) => p.x + "," + p.y);
  assert.equal(new Set(ends).size, ends.length);
  paths.forEach((a, i) =>
    paths.slice(i + 1).forEach((b) => {
      for (const s of segments(a.points))
        for (const r of segments(b.points))
          assert.ok(
            s.axis !== r.axis || s.at !== r.at || Math.min(s.to, r.to) <= Math.max(s.from, r.from),
          );
    }),
  );
});

test("editar y añadir no mueve los nodos colocados; el nuevo cae en un hueco libre", () => {
  const { t } = demoLayout(),
    before = structuredClone(t.layout),
    atocha = place(t, "Atocha");
  atocha.name = "Puerta de Atocha, un nombre bastante más largo";
  link(t, "Casa", "Joaquín Sorolla").options.push({ ...M.newOption("Bici") });
  const extra = M.newLocation("Hotel", "Madrid", "ES");
  t.locations.push(extra);
  t.connections.push(M.newConnection(atocha.id, extra.id));
  const model = graphModel(t);
  ensureLayout(t, model);
  for (const [id, p] of Object.entries(before)) assert.deepEqual(t.layout[id], p);
  assert.ok(t.layout[extra.id].x > t.layout[atocha.id].x);
  const boxes = model.nodes.map((n) => ({ ...n, ...t.layout[n.id] })),
    added = boxes.find((n) => n.id === extra.id);
  assert.ok(boxes.every((b) => b === added || !M.overlaps(added, b)));
});

test("las posiciones se conservan en el JSON y un fichero sin ellas recibe una distribución", () => {
  const { t } = demoLayout();
  t.layout[t.locations[0].id].manual = true;
  assert.deepEqual(M.importTrip(JSON.parse(JSON.stringify(t))).layout, t.layout);
  const old = M.importTrip(v2());
  assert.deepEqual(old.layout, {});
  ensureLayout(old);
  assert.equal(Object.keys(old.layout).length, old.locations.length);
});

test("valores informativos de nodos y aristas", () => {
  const t = M.demoTrip(now),
    info = M.nodeInfo(t, now),
    at = (name) => info.get(place(t, name).id);
  assert.deepEqual(at("Casa"), {
    offset: "UTC+01:00",
    arrivals: "—",
    departures: "Flexible",
    cost: 0,
  });
  assert.equal(at("Atocha").arrivals, "08:55–10:05");
  assert.equal(at("Barajas T4").arrivals, "Según traslado");
  // Metro 1,5×2 + OUIGO 29×2 + Cercanías 3×2.
  assert.equal(at("Barajas T4").cost, 67);
  assert.match(at("Incheon").arrivals, /^\d\d\/\d\d · 08:00–10:30$/);
  for (const c of t.connections.filter((x) => x.toId === place(t, "Aeropuerto VLC").id))
    for (const o of c.options) o.segments[0].basePrice = null;
  assert.equal(M.nodeInfo(t, now).get(place(t, "Aeropuerto VLC").id).cost, null);
  const flight = M.edgeInfo(link(t, "Aeropuerto VLC", "Incheon").options[0], t, now);
  assert.equal(flight.total, 1220);
  // 12:00 en Valencia (UTC+1) → 08:00 del día siguiente en Seúl (UTC+9).
  assert.equal(flight.duration, 720);
  const taxi = M.edgeInfo(link(t, "Casa", "Joaquín Sorolla").options[0], t, now);
  assert.deepEqual([taxi.flexible, taxi.depart, taxi.duration], [true, "", 15]);
});
