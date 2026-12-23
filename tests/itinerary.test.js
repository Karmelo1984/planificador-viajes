import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/domain/index.js";
import { state } from "../js/ui/state/state.js";
import { clockPair, itineraryModel } from "../js/ui/itinerary/model.js";
import { footer, card } from "../js/ui/itinerary/template.js";
import { SITE_URL } from "../js/constants/itinerary.js";

test("la referencia horaria respeta el cambio de día sin editar los horarios", () => {
  const s = {
    originCountry: "ES",
    destinationCountry: "KR",
    depart: "2027-02-21T14:00",
    departZone: "Europe/Madrid",
    arrive: "2027-02-22T01:00",
    arriveZone: "Asia/Seoul",
  };
  const original = { ...s };
  assert.deepEqual(clockPair(s, s, "depart")[1], {
    day: "21/02/2027",
    hour: "17:00",
    zone: "UTC+01:00",
  });
  assert.equal(clockPair(s, s, "arrive")[0].hour, "22:00");
  assert.equal(clockPair(s, s, "local")[1].hour, "01:00");
  assert.deepEqual(s, original);
});
test("el PDF conserva las visitas, las condiciones, los enlaces y el pie público", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  const trip = M.demoTrip(now);
  state.trip = trip;
  const combination = M.combine(trip, now, "all").results[0];
  const o = combination.choices[0].option;
  o.notes = "Aviso largo\n".repeat(90) + "Fin del aviso";
  o.terms = { changes: "Cambios con coste" };
  o.links = [{ label: "Tarifas", url: "https://example.org/tarifas" }];
  const m = itineraryModel(trip, { combination, partial: false }, "local");
  assert.deepEqual(
    m.rows.map((r) => r[0]),
    ["Valencia", "Seúl", "Tokio", "Valencia"],
  );
  const foot = footer(m, 1, 2);
  assert.ok(foot.includes(`href="${SITE_URL}">${SITE_URL}<`));
  const text = m.stages.map(card).join("");
  for (const value of ["Fin del aviso", o.terms.changes, o.links[0].url])
    assert.ok(text.includes(value));
  assert.equal(m.span, itineraryModel(trip, { combination, partial: false }, "depart").span);
});
