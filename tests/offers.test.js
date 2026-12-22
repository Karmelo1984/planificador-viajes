/* Ofertas comerciales: precio conjunto, contratación independiente y optimizador. */
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/domain/index.js";

const now = new Date("2026-12-20T12:00:00Z");

function flight(name, price, depart, arrive, standalone = true) {
  const o = M.newOption(name),
    s = M.newSegment();
  Object.assign(s, { mode: "flight", company: "Aerolínea", depart, arrive, basePrice: price });
  Object.assign(o, { segments: [s], standalone });
  return o;
}

/** Madrid ⇄ Seúl, ida y vuelta, 1 viajero; ida 550, vuelta 600. */
function trip(extra = {}) {
  const t = M.newTrip(),
    mad = M.newLocation("Barajas", "Madrid", "ES", "airport", "Europe/Madrid"),
    icn = M.newLocation("Incheon", "Seúl", "KR", "airport", "Asia/Seoul"),
    out = M.newConnection(mad.id, icn.id),
    back = M.newConnection(icn.id, mad.id);
  out.options.push(flight("Ida", 550, "2027-03-01T10:00", "2027-03-02T07:00", extra.outStandalone));
  back.options.push(
    flight("Vuelta", 600, "2027-03-20T11:00", "2027-03-20T17:00", extra.backStandalone),
  );
  Object.assign(t, { locations: [mad, icn], connections: [out, back] });
  t.requirements = { personal: 0, cabin: 0, checked: 0, special: 0 };
  t.route.stops = [
    { city: "Madrid", country: "ES", minNights: 0, locationId: mad.id },
    { city: "Seúl", country: "KR", minNights: 0, locationId: icn.id },
  ];
  return t;
}
const ids = (t) => t.connections.flatMap((c) => c.options.map((o) => o.id));
const offer = (t, price, basis = "person", which = ids(t)) =>
  Object.assign(M.newOffer(which), { price, priceBasis: basis });
const best = (t) => M.combine(t, now);

test("sin ofertas el itinerario suma las tarifas individuales", () => {
  const [r] = best(trip()).results;
  assert.equal(r.total, 1150);
  assert.equal(r.commercial.offers.length, 0);
});

test("caso de aceptación: 550 + 600 por separado, 900 en oferta, ahorro 250", () => {
  const t = trip();
  t.offers.push(offer(t, 900));
  const { results } = best(t);
  assert.equal(results.length, 1);
  assert.equal(results[0].total, 900);
  assert.equal(results[0].commercial.individualTotal, 1150);
  assert.equal(results[0].commercial.savings, 250);
  assert.deepEqual(
    results[0].commercial.breakdown.map((b) => b.mode),
    ["offer", "offer"],
  );
  assert.equal(
    M.offerSavings(t, t.offers[0], (o) => M.edgeInfo(o, t, now).total),
    250,
  );
});

test("el importe por persona se multiplica por los viajeros; el de grupo no", () => {
  const t = trip();
  t.travelers = 2;
  t.offers.push(offer(t, 900));
  assert.equal(best(t).results[0].total, 1800);
  t.offers[0].priceBasis = "group";
  assert.equal(best(t).results[0].total, 900);
});

test("una oferta más cara que contratar por separado no se aplica", () => {
  const t = trip();
  t.offers.push(offer(t, 1300));
  const [r] = best(t).results;
  assert.equal(r.total, 1150);
  assert.equal(r.commercial.savings, null);
  assert.deepEqual(
    r.commercial.breakdown.map((b) => b.mode),
    ["individual", "individual"],
  );
});

test("sin disponibilidad independiente solo se puede contratar la oferta (ida y vuelta)", () => {
  for (const [out, back] of [
    [false, true],
    [true, false],
    [false, false],
  ]) {
    const t = trip({ outStandalone: out, backStandalone: back });
    t.offers.push(offer(t, 900));
    const [r] = best(t).results;
    assert.equal(r.total, 900, `${out}/${back}`);
    assert.equal(r.commercial.savings, null, "sin precio individual comparable no hay ahorro");
  }
});

test("una opción sin disponibilidad independiente y sin oferta invalida el itinerario", () => {
  const t = trip({ outStandalone: false });
  const r = best(t);
  assert.equal(r.results.length, 0);
  assert.equal(r.discarded.commercial, 1);
});

test("solo ida: se admite si la ida se vende sola y se invalida si no", () => {
  const t = trip();
  t.route.kind = "oneway";
  t.offers.push(offer(t, 900));
  assert.equal(best(t).results[0].total, 550);
  t.connections[0].options[0].standalone = false;
  assert.equal(best(t).results.length, 0);
});

test("ofertas solapadas: no se acumulan y se elige la combinación más barata", () => {
  const t = trip(),
    [a, b] = ids(t);
  t.offers.push(offer(t, 900), offer(t, 850, "person", [a, b]));
  const [r] = best(t).results;
  assert.equal(r.total, 850);
  assert.equal(r.commercial.offers.length, 1);
});

test("un precio individual desconocido no se sustituye por cero", () => {
  const t = trip();
  t.connections[0].options[0].segments[0].basePrice = null;
  t.offers.push(offer(t, 900));
  const [r] = best(t).results;
  assert.equal(r.total, 900);
  assert.equal(r.commercial.individualTotal, null);
  assert.equal(r.commercial.savings, null);
});

test("el coste mínimo del nodo ignora las opciones que solo existen dentro de una oferta", () => {
  const t = trip({ outStandalone: false });
  t.offers.push(offer(t, 900));
  const info = M.nodeInfo(t, now);
  assert.equal(info.get(t.locations[1].id).cost, null);
  t.connections[0].options[0].standalone = true;
  assert.equal(M.nodeInfo(t, now).get(t.locations[1].id).cost, 550);
});

test("la validación rechaza ofertas con referencias inexistentes o sin precio", () => {
  const t = trip();
  t.offers.push(offer(t, 900));
  assert.doesNotThrow(() => M.validateTrip(structuredClone(t)));
  for (const mutate of [
    (x) => (x.offers[0].optionIds[0] = "no-existe"),
    (x) => (x.offers[0].price = null),
    (x) => (x.offers[0].optionIds = [x.offers[0].optionIds[0]]),
    (x) => (x.connections[0].options[0].standalone = "sí"),
  ]) {
    const copy = structuredClone(t);
    mutate(copy);
    assert.throws(() => M.validateTrip(copy));
  }
});

test("importar un esquema 3 asigna contratación independiente y conserva los datos", () => {
  const old = structuredClone(trip());
  old.schemaVersion = 3;
  delete old.offers;
  for (const c of old.connections) for (const o of c.options) delete o.standalone;
  const migrated = M.importTrip(old);
  assert.equal(migrated.schemaVersion, M.SCHEMA_VERSION);
  assert.deepEqual(migrated.offers, []);
  assert.ok(migrated.connections.every((c) => c.options.every((o) => o.standalone === true)));
  assert.equal(migrated.connections[0].options[0].segments[0].basePrice, 550);
});

test("exportar e importar conserva ofertas y posiciones", () => {
  const t = trip();
  t.offers.push(offer(t, 900));
  t.layout = { [t.locations[0].id]: { x: 10, y: 20, manual: true } };
  const again = M.importTrip(JSON.parse(JSON.stringify(t)));
  assert.deepEqual(again.offers, t.offers);
  assert.deepEqual(again.layout, t.layout);
});

test("eliminar una opción vinculada elimina sus ofertas y no deja referencias huérfanas", () => {
  const t = trip();
  t.offers.push(offer(t, 900));
  assert.equal(M.offersTouching(t, [ids(t)[0]]).length, 1);
  const gone = t.connections[0].options.shift();
  assert.equal(M.dropOffers(t, [gone.id]), 1);
  assert.deepEqual(t.offers, []);
  assert.doesNotThrow(() => M.validateTrip(structuredClone(t)));
});

test("una tarjeta de arista fijada a mano conserva su posición al trazar", () => {
  const nodes = [
      { id: "a", x: 0, y: 0, width: 120, height: 96 },
      { id: "b", x: 600, y: 0, width: 120, height: 96 },
    ],
    edge = { from: "a", to: "b", width: 168, height: 96 };
  const [free] = M.routeEdges(nodes, [edge]);
  const [pinned] = M.routeEdges(nodes, [{ ...edge, pin: { x: 300, y: 240 } }]);
  assert.notDeepEqual([free.label.x, free.label.y], [300, 240]);
  assert.deepEqual([pinned.label.x, pinned.label.y], [300, 240]);
});

test("la importación descarta claves ajenas de las posiciones del grafo", () => {
  const t = trip();
  t.layout = { [t.locations[0].id]: { x: 1, y: 2, manual: true, width: '"><x', evil: 1 } };
  assert.deepEqual(M.importTrip(JSON.parse(JSON.stringify(t))).layout, {
    [t.locations[0].id]: { x: 1, y: 2, manual: true },
  });
});
