/* Importación de copias históricas (esquema 1). */
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/domain/index.js";
import { v2 } from "./helpers.js";

const fixedNow = new Date("2026-12-20T12:00:00Z");
const clone = (v) => JSON.parse(JSON.stringify(v));

/** Devuelve el ejemplo con la forma que guardaba el esquema 1. */
function v1Trip() {
  const t = v2();
  t.schemaVersion = 1;
  t.stages.forEach((stage, i) => {
    stage.minNights = [2, 5, 0][i];
    for (const o of stage.options)
      for (const s of o.segments) {
        delete s.historicSurcharge;
        Object.assign(s, { via: "", bagFee: 0, bagFeeBasis: "group", legacyBagPricing: false });
        for (const b of Object.values(s.bags)) {
          delete b.dimensionsNote;
          b.dimensions = "";
        }
      }
  });
  return t;
}
/* Antes de migrar, el viaje tiene etapas; después, conexiones. */
const firstSegment = (t) => (t.stages || t.connections)[0].options[0].segments[0];

test("la copia original sin países, estaciones ni ruta se migra sin perder datos ni costes", () => {
  const t = v1Trip();
  delete t.requirements.special;
  delete t.groupRequirements;
  delete t.route;
  for (const stage of t.stages) {
    delete stage.originCountry;
    delete stage.destinationCountry;
    for (const option of stage.options) {
      delete option.url;
      for (const h of option.hotels) delete h.url;
      for (const s of option.segments) {
        if (s.originStation) s.origin += " (" + s.originStation + ")";
        if (s.destinationStation) s.destination += " (" + s.destinationStation + ")";
        for (const k of ["originStation", "destinationStation", "originCountry", "fare", "stops"])
          delete s[k];
        for (const k of ["destinationCountry", "departZone", "arriveZone", "bagFeeBasis"])
          delete s[k];
        delete s.bags.special;
      }
    }
  }
  firstSegment(t).url = "https://example.test/offer?p=1&x=2";
  const original = clone(t),
    loaded = M.importTrip(t),
    s = firstSegment(loaded);
  assert.deepEqual(t, original, "no modifica los datos de entrada");
  assert.equal(loaded.schemaVersion, M.SCHEMA_VERSION);
  assert.equal(s.origin, "Valencia");
  assert.equal(s.originStation, "VLC");
  assert.equal(s.url, "https://example.test/offer?p=1&x=2");
  assert.deepEqual(Object.values(loaded.filters.stays), [2, 5]);
  assert.ok(loaded.route.stops.every((x) => !("minNights" in x)));
  assert.equal(loaded.filters.requirements.checked, t.requirements.checked);
  assert.ok(!("stages" in loaded));
  assert.ok(loaded.locations.some((l) => l.name === "VLC" && !l.provisional));
  assert.equal(M.rank(M.combine(loaded, fixedNow).results, "price")[0].total, 3479);
  assert.deepEqual(M.importTrip(clone(loaded)), loaded);
});

test("el suplemento global se conserva aparte y no se suma a los precios por bulto", () => {
  const t = v1Trip(),
    old = t.stages[1].options[1].segments[0];
  Object.assign(old, { bagFee: 80, legacyBagPricing: true });
  old.bags.checked.extraPrice = 40;
  const s = M.importTrip(t)
    .connections.flatMap((c) => c.options)
    .find((o) => o.name === "Tarifa básica + equipaje").segments[0];
  assert.deepEqual(s.historicSurcharge, { amount: 80, basis: "group" });
  assert.equal(M.segmentCost(s, 2).fee, 80);
  for (const k of ["bagFee", "bagFeeBasis", "legacyBagPricing", "via"]) assert.ok(!(k in s), k);
});

for (const [name, legacy, expected] of [
  ["escalas en texto", { via: "Zúrich, Roma", stops: [] }, ["Zúrich", "Roma"]],
  ["sin escalas", { via: "" }, []],
])
  test("migra " + name, () => {
    const t = v1Trip();
    Object.assign(firstSegment(t), legacy);
    assert.deepEqual(
      firstSegment(M.importTrip(t)).stops.map((x) => x.city),
      expected,
    );
  });

test("un texto «vía» que contradice las escalas se conserva en las notas", () => {
  const t = v1Trip();
  Object.assign(firstSegment(t), {
    via: "Roma",
    stops: [{ ...M.newLayover(), city: "Zúrich", country: "CH" }],
  });
  assert.match(firstSegment(M.importTrip(t)).notes, /Vía \(dato histórico\): Roma/);
});

for (const [text, measures, note] of [
  ["70,5 × 50 × 30 cm", [70.5, 50, 30], ""],
  ["maleta blanda, 158 cm lineales", [null, null, null], "maleta blanda, 158 cm lineales"],
])
  test("dimensiones antiguas: " + text, () => {
    const t = v1Trip();
    firstSegment(t).bags.checked.dimensions = text;
    const b = firstSegment(M.importTrip(t)).bags.checked;
    assert.deepEqual([b.heightCm, b.widthCm, b.lengthCm], measures);
    assert.equal(b.dimensionsNote, note);
    assert.ok(!("dimensions" in b));
  });

test("corrige una antigua selección peninsular para Canarias", () => {
  const t = v1Trip();
  Object.assign(firstSegment(t), {
    destination: "Las Palmas",
    destinationCountry: "ES",
    arriveZone: "Europe/Madrid",
    arrive: "2027-02-18T18:00",
  });
  const s = firstSegment(M.importTrip(t));
  assert.equal(s.arriveZone, "Atlantic/Canary");
  assert.equal(s.arriveOffset, "+00:00");
});

test("acepta copias históricas con fechas ya pasadas", () => {
  assert.doesNotThrow(() => M.importTrip(v1Trip()));
  const t = v1Trip();
  firstSegment(t).depart = "2020-01-01T10:00";
  assert.doesNotThrow(() => M.importTrip(t));
});

test("los datos actuales no se migran", () => {
  const t = M.demoTrip(fixedNow);
  assert.equal(M.importTrip(t), t);
  delete t.filters.groupRequirements;
  assert.throws(() => M.importTrip(t));
});
