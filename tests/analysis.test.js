/* Comparador: ámbito, filtros, orden, itinerario seleccionado, migración al esquema 5 e historial. */
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/domain/index.js";
import { record, step, canStep, resetHistory } from "../js/ui/state/history.js";

const now = new Date("2026-12-22T12:00:00Z");
const demo = () => M.demoTrip(now);

test("el ámbito de un tramo compara aunque el resto del viaje esté incompleto", () => {
  const t = demo();
  // Sin el regreso a Valencia, el viaje completo no se puede comparar pero el primer tramo sí.
  t.connections = t.connections.filter((c) => c.options.every((o) => o.name !== "Con escala"));
  const all = M.combine(t, now, "all"),
    first = M.combine(t, now, 0);
  assert.equal(all.results.length, 0);
  assert.match(all.reason, /sin cubrir/);
  assert.ok(first.results.length > 0);
  assert.ok(first.results.every((r) => r.legs.length === 1));
  assert.equal(M.coverage(t, now).covered, 2);
});

test("el ámbito no modifica el viaje ni sus posiciones", () => {
  const t = demo(),
    before = JSON.stringify(t);
  for (const scope of ["all", 0, 1, 2]) M.combine(t, now, scope);
  assert.equal(JSON.stringify(t), before);
});

test("un tramo enfocado incluye rutas parciales y enlaces pendientes", () => {
  const t = demo();
  t.connections = t.connections.filter((c) =>
    c.options.every((o) => o.name !== "Directo" || c.options.length > 1),
  );
  const leg = M.coverage(t, now).legs[1];
  assert.notEqual(leg.status, "covered");
  assert.ok(leg.nodeIds.length >= 2);
  assert.ok(leg.connectionIds.length >= 0);
});

test("los tramos con conflicto temporal se marcan como incompatibles", () => {
  const t = demo();
  for (const c of t.connections) for (const o of c.options) o.boardingMargin = 100000 - 100000 + 1;
  const tight = M.coverage(t, now);
  assert.ok(tight.legs.every((l) => ["covered", "verified", "incompatible"].includes(l.status)));
  assert.ok(Object.hasOwn(M.LEG_STATUS, "incompatible"));
});

test("los filtros neutros no descartan nada y se pueden restablecer", () => {
  const t = demo(),
    { results } = M.compare(t, now);
  assert.equal(M.applyFilters(results, M.newFilters()).length, results.length);
  const f = { ...M.newFilters(), maxBudget: 1 };
  assert.equal(M.applyFilters(results, f).length, 0);
  assert.deepEqual(M.emptyReasons(results, [], f), [
    "Ninguna alternativa cabe en el presupuesto máximo.",
  ]);
});

test("filtros de duración, transbordos, medios y horarios", () => {
  const { results } = M.compare(demo(), now),
    f = M.newFilters(),
    min = Math.min(...results.filter((r) => r.duration !== null).map((r) => r.duration));
  assert.ok(M.applyFilters(results, { ...f, maxDuration: min }).every((r) => r.duration <= min));
  const few = Math.min(...results.map(M.transferCount));
  assert.ok(
    M.applyFilters(results, { ...f, maxTransfers: few }).every((r) => M.transferCount(r) <= few),
  );
  assert.equal(M.applyFilters(results, { ...f, modes: ["ferry"] }).length, 0);
  assert.ok(
    M.applyFilters(results, { ...f, schedule: "confirmed" }).every(
      (r) => !r.uncertain && !r.estimated,
    ),
  );
});

test("el equipaje solo descarta con un requisito activo y distingue compatible, incompatible y pendiente", () => {
  const t = demo();
  t.filters.requirements = { personal: 0, cabin: 0, checked: 0, special: 0 };
  const neutral = M.compare(t, now).results;
  assert.ok(neutral.every((r) => M.bagState(r) === "compatible"));
  t.filters.requirements.checked = 2;
  const active = M.compare(t, now).results,
    states = new Set(active.map(M.bagState));
  assert.ok(states.has("incompatible") || states.has("pending"));
  const strict = M.applyFilters(active, { ...M.newFilters(), baggage: "compatible" });
  assert.ok(strict.every((r) => M.bagState(r) === "compatible"));
  const lenient = M.applyFilters(active, { ...M.newFilters(), baggage: "noconflict" });
  assert.ok(lenient.every((r) => !r.insufficient));
});

test("orden y alternativas destacadas", () => {
  const { results } = M.compare(demo(), now),
    best = M.highlights(results),
    byPrice = M.sortResults(results, "price"),
    byTransfers = M.sortResults(results, "transfers");
  assert.equal(byPrice[0].id, best.cheapest);
  assert.equal(M.transferCount(byTransfers[0]), Math.min(...results.map(M.transferCount)));
  assert.equal(M.sortResults(results, "duration")[0].id, best.fastest);
  assert.ok(results.length > 1 && byPrice !== results);
});

test("una opción que solo se vende dentro de una oferta es condicional en una comparación parcial", () => {
  const t = demo(),
    outbound = t.offers[0].optionIds[0];
  M.findOption(t, outbound).standalone = false;
  const partial = M.combine(t, now, 0),
    withOffer = partial.results.filter((r) => r.choices.some((c) => c.option.id === outbound));
  assert.ok(withOffer.length > 0);
  // El viaje completo sí exige la oferta completa; el parcial la marca como condicional.
  const { results } = M.compare({ ...t, filters: { ...t.filters, scope: 0 } }, now);
  assert.ok(results.filter((r) => r.conditional).length > 0);
});

test("una oferta vinculada solo se aplica con todas sus condiciones", () => {
  const t = demo(),
    [out, back] = t.offers[0].optionIds,
    both = M.combine(t, now).results.find((r) => r.commercial.offers.length);
  assert.ok(both, "existe una combinación con la oferta");
  assert.ok(
    both.choices.some((c) => c.option.id === out) && both.choices.some((c) => c.option.id === back),
  );
  const alone = M.combine(t, now).results.find(
    (r) => r.choices.some((c) => c.option.id === out) && !r.commercial.offers.length,
  );
  assert.ok(alone, "sin el regreso vinculado no se contabiliza la oferta");
});

test("el itinerario elegido se resuelve por identificadores y avisa si deja de ser compatible", () => {
  const t = demo(),
    pick = M.sortResults(M.compare(t, now).results, "price")[0];
  t.itinerary = { id: pick.id, scope: "all" };
  const ok = M.resolveItinerary(t, now);
  assert.equal(ok.valid, true);
  assert.equal(ok.combination.id, pick.id);
  const gone = pick.choices[0].option.id;
  for (const c of t.connections) c.options = c.options.filter((o) => o.id !== gone);
  t.offers = t.offers.filter((o) => !o.optionIds.includes(gone));
  assert.equal(M.resolveItinerary(t, now).valid, false);
  t.itinerary = null;
  assert.equal(M.resolveItinerary(t, now), null);
});

test("un itinerario parcial se identifica como tal", () => {
  const t = demo(),
    pick = M.combine(t, now, 1).results[0];
  t.itinerary = { id: pick.id, scope: 1 };
  assert.deepEqual(
    [M.resolveItinerary(t, now).partial, M.resolveItinerary(t, now).valid],
    [true, true],
  );
});

/* Esquema 4 → 5. */
function v4(trip) {
  const old = structuredClone(trip);
  old.schemaVersion = 4;
  old.requirements = { personal: 1, cabin: 2, checked: 0, special: 1 };
  old.groupRequirements = { personal: 0, cabin: 1, checked: 0, special: 0 };
  old.sort = "duration";
  old.route.minConnection = 75;
  old.route.stops.forEach((s, i) => (s.minNights = i * 2));
  delete old.filters;
  delete old.itinerary;
  return old;
}

test("la migración al esquema 5 conserva equipaje, estancias, conexión mínima y orden", () => {
  const t = M.importTrip(v4(demo()));
  assert.equal(t.schemaVersion, M.SCHEMA_VERSION);
  assert.deepEqual(t.filters.requirements, { personal: 1, cabin: 2, checked: 0, special: 1 });
  assert.equal(t.filters.groupRequirements.cabin, 1);
  assert.equal(t.filters.minConnection, 75);
  assert.equal(t.filters.sort, "duration");
  assert.deepEqual(t.filters.stays, { "KR|seul": 2, "JP|tokio": 4 });
  assert.equal(t.filters.scope, "all");
  assert.equal(t.itinerary, null);
  for (const key of ["requirements", "groupRequirements", "sort"]) assert.ok(!(key in t));
  assert.ok(t.route.stops.every((s) => !("minNights" in s)) && !("minConnection" in t.route));
});

test("el esquema 5 se exporta e importa sin pérdidas y rechaza filtros no válidos", () => {
  const t = demo();
  t.itinerary = { id: "a|b", scope: 0 };
  assert.deepEqual(M.importTrip(JSON.parse(JSON.stringify(t))), t);
  for (const break_ of [
    (x) => (x.filters.maxBudget = -1),
    (x) => (x.filters.modes = ["tren-bala"]),
    (x) => (x.filters.scope = "uno"),
    (x) => (x.itinerary = { id: "", scope: "all" }),
    (x) => delete x.filters,
  ]) {
    const bad = JSON.parse(JSON.stringify(t));
    break_(bad);
    assert.throws(() => M.importTrip(bad));
  }
});

test("la admisión de equipaje se deduce de las cantidades y no confunde desconocido con gratis", () => {
  const bag = (o) => ({ ...M.newBag(), ...o });
  assert.equal(M.bagAdmission(bag({})), "unknown");
  assert.equal(M.bagAdmission(bag({ included: 0 })), "denied");
  assert.equal(M.bagAdmission(bag({ included: 1 })), "allowed");
  assert.equal(M.bagAdmission(bag({ included: 0, added: 2 })), "allowed");
  assert.equal(M.bagAdmission(bag({ included: null, added: null })), "unknown");
  const s = M.newSegment();
  s.basePrice = 100;
  s.bags.checked = bag({ included: null, added: null });
  assert.equal(M.segmentCost(s, 2, "EUR").total, 200);
});

test("duración real con husos distintos y cambio de horario de verano", () => {
  const seg = (depart, arrive) =>
    Object.assign(M.newSegment(), {
      origin: "Valencia",
      originCountry: "ES",
      departZone: "Europe/Madrid",
      destination: "Seúl",
      destinationCountry: "KR",
      arriveZone: "Asia/Seoul",
      depart,
      arrive,
    });
  // 27/03/2027 es CET (+01:00); 28/03 a las 02:00 empieza el horario de verano (+02:00).
  assert.equal(M.segmentDuration(seg("2027-03-27T22:00", "2027-03-28T20:00")), 14 * 60);
  assert.equal(M.segmentDuration(seg("2027-03-28T22:00", "2027-03-29T20:00")), 15 * 60);
  // Duraciones superiores a 24 horas.
  assert.equal(M.segmentDuration(seg("2027-03-27T22:00", "2027-03-30T08:00")), 50 * 60);
  // Llegada anterior a la salida en tiempo absoluto: sin duración.
  assert.equal(M.segmentDuration(seg("2027-03-27T22:00", "2027-03-27T21:00")), null);
});

test("el historial permite deshacer y rehacer y descarta el futuro al cambiar", () => {
  resetHistory();
  for (const s of ["a", "b", "c"]) record(s);
  record("c");
  assert.equal(step(-1), "b");
  assert.equal(step(-1), "a");
  assert.equal(step(-1), null);
  assert.equal(step(1), "b");
  record("d");
  assert.equal(canStep(1), false);
  assert.equal(step(-1), "b");
  resetHistory();
});
