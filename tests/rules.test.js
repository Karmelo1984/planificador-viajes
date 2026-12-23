/* Regresiones de fechas, importes, conexiones y motivos de descarte. */
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/domain/index.js";
import { cityTrip } from "./helpers.js";

const fixedNow = new Date("2026-12-20T12:00:00Z");
const demo = () => cityTrip();
const option = (t) => t.connections[0].options[0];

for (const [name, set] of [
  ["salida", (t) => (option(t).segments[0].depart = "2027-02-30T10:00")],
  ["entrada de hotel", (t) => (option(t).hotels[0].checkin = "2027-02-30")],
  ["límite del viaje", (t) => (t.route.latestDate = "2027-04-31")],
])
  test("rechaza una fecha inexistente en la " + name, () => {
    const t = demo();
    set(t);
    assert.throws(() => M.validateTrip(t));
  });

test("los cálculos no desplazan fechas inexistentes al mes siguiente", () => {
  assert.equal(M.utcMillis("2027-02-30T10:00", "+01:00"), null);
  assert.equal(M.nights("2027-02-28", "2027-02-30"), null);
  assert.equal(M.addDays("2027-02-30", 1), "");
  assert.match(M.hotelDateError({ checkin: "2027-02-30" }, fixedNow), /no válida/);
});

for (const [name, set] of [
  ["precio infinito", (t) => (option(t).segments[0].basePrice = Infinity)],
  ["precio negativo", (t) => (option(t).extraPrice = -1)],
  ["precio desmesurado", (t) => (option(t).hotels[0].price = 1e300)],
  ["precio por bulto desmesurado", (t) => (option(t).segments[0].bags.cabin.piecePrices = [1e300])],
  ["tipo de equipaje desconocido", (t) => (option(t).segments[0].bags.trunk = M.newBag())],
  ["propiedad de equipaje desconocida", (t) => (option(t).segments[0].bags.cabin.fee = 5)],
  ["necesidad desconocida", (t) => (t.filters.requirements.trunk = 1)],
])
  test("rechaza en la importación: " + name, () => {
    const t = demo();
    set(t);
    assert.throws(() => M.validateTrip(t));
  });

test("una propiedad heredada introducida en un JSON actual no altera el coste", () => {
  const t = demo(),
    s = option(t).segments[0],
    before = M.segmentCost(s, 2).total;
  s.bagFee = 999;
  assert.equal(
    M.segmentCost(M.validateTrip(t).connections[0].options[0].segments[0], 2).total,
    before,
  );
});

test("suma sin errores de precisión y respeta los decimales de cada moneda", () => {
  assert.equal(M.sumMoney([0.1, 0.2]), 0.3);
  assert.equal(M.sumMoney(Array(1000).fill(0.1)), 100);
  assert.equal(M.sumMoney([100.4, 100.4], "JPY"), 200);
  assert.equal(M.sumMoney([1, null]), null);
  assert.equal(M.price("1e400"), null);
  assert.equal(M.price(""), null);
  assert.equal(M.price("0"), 0);
});

test("extras por persona y por grupo se cobran una sola vez", () => {
  const s = M.newSegment();
  s.basePrice = 10;
  Object.assign(s.bags.checked, { included: 0, added: 1, addedGroup: 1, extraPrice: 20 });
  assert.equal(M.segmentCost(s, 3).fee, 80);
  assert.equal(M.segmentCost(s, 3).total, 110);
});

function twoLegs(station) {
  const segment = (values) => Object.assign(M.newSegment(), values);
  return Object.assign(M.newOption(), {
    segments: [
      segment({
        origin: "Valencia",
        originCountry: "ES",
        destination: "Madrid",
        destinationCountry: "ES",
        destinationStation: "Chamartín",
        depart: "2027-05-05T08:00",
        arrive: "2027-05-05T10:00",
      }),
      segment({
        origin: "Madrid",
        originCountry: "ES",
        originStation: station,
        destination: "Seúl",
        destinationCountry: "KR",
        depart: "2027-05-05T12:00",
        arrive: "2027-05-06T09:00",
      }),
    ],
  });
}

for (const [station, minimum, status] of [
  ["Chamartín", 0, "same"],
  ["", 0, "unknown"],
  ["Barajas", 0, "transfer"],
  ["Chamartín", 180, "incompatible"],
])
  test("distingue la conexión " + status, () => {
    const o = Object.assign(twoLegs(station), { minConnection: minimum }),
      result = M.calculateOption(o, M.newTrip(), fixedNow);
    assert.equal(result.connections[0].status, status);
    assert.equal(result.invalid, status === "incompatible");
    assert.equal(result.timeUnverified, status === "unknown" || status === "transfer");
  });

for (const [reason, break_] of [
  ["stays", (t) => (t.filters.stays[M.stayKey(t.route.stops[1])] = 4)],
  ["connections", (t) => (option(t).minConnection = 181)],
  ["lodging", (t) => (option(t).hotels[0].checkout = "2027-02-23")],
  ["dates", (t) => (option(t).segments[0].depart = "2026-12-01T12:00")],
])
  test("identifica el motivo de descarte: " + reason, () => {
    const t = demo();
    break_(t);
    const r = M.combine(t, fixedNow);
    assert.deepEqual(Object.keys(r.discarded), [reason]);
    assert.equal(r.discarded[reason], r.rejected);
  });

test("en solo ida no se exigen noches en el último destino; en ida y vuelta sí", () => {
  const t = demo();
  t.filters.stays[M.stayKey(t.route.stops[2])] = 30;
  assert.equal(M.combine(t, fixedNow).results.length, 0);
  t.route.kind = "oneway";
  assert.equal(M.combine(t, fixedNow).results.length, 4);
});
