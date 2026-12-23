import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/domain/index.js";
import { cityTrip } from "./helpers.js";
const fixedNow = new Date("2026-12-20T12:00:00Z");

test("el ejemplo contiene 12 combinaciones completas y el coste incluye hoteles", () => {
  const trip = M.validateTrip(cityTrip()),
    result = M.combine(trip, fixedNow);
  assert.equal(result.potential, 12);
  assert.equal(result.results.length, 12);
  const cheapest = M.rank(result.results, "price")[0];
  assert.equal(cheapest.total, 3455);
  assert.equal(cheapest.hotelTotal, 1145);
  assert.equal(cheapest.baggageCost, 80);
  assert.equal(cheapest.choices.length, 3);
  assert.equal(cheapest.insufficient, 0);
  assert.deepEqual(cheapest.stays, [3, 10]);
});
test("zona horaria y cruce de medianoche", () => {
  const t = M.newSegment();
  Object.assign(t, {
    depart: "2027-02-18T21:00",
    departOffset: "+03:00",
    arrive: "2027-02-19T13:00",
    arriveOffset: "+09:00",
  });
  assert.equal(M.segmentDuration(t), 600);
  assert.equal(M.offsetMinutes("+05:30"), 330);
  assert.equal(M.offsetMinutes("+14:30"), null);
  assert.equal(M.offsetMinutes("-13:00"), null);
});
test("el precio de grupo no se multiplica y el equipaje añadido sí suma plazas", () => {
  const t = M.newSegment();
  Object.assign(t, { basePrice: 100, priceBasis: "person" });
  t.bags.checked = { included: 0, added: 0, addedGroup: 1, extraPrice: 40 };
  assert.equal(M.segmentCost(t, 3).total, 340);
  t.priceBasis = "group";
  assert.equal(M.segmentCost(t, 3).total, 140);
  assert.equal(M.bagTotal(t, "checked"), 1);
  assert.equal(M.bagStatus(t, { checked: 2 }), "insufficient");
  assert.equal(M.bagStatus(t, { cabin: 1 }), "unknown");
});
test("el coste por habitación y noche calcula todas las habitaciones", () => {
  const h = M.newHotel();
  Object.assign(h, {
    price: 80,
    basis: "night",
    rooms: 2,
    checkin: "2027-03-01",
    checkout: "2027-03-04",
  });
  assert.equal(M.hotelCost(h), 480);
  h.checkout = "";
  assert.equal(M.hotelCost(h), null);
  h.basis = "total";
  assert.equal(M.hotelCost(h), 80);
});
test("los costes incompletos quedan fuera de los totales comparables", () => {
  const t = cityTrip();
  t.connections[0].options[0].segments[0].basePrice = null;
  const r = M.combine(t, fixedNow).results.filter(
    (v) => v.choices[0].option === t.connections[0].options[0],
  );
  assert.ok(r.every((v) => v.total === null && v.knownCost > 0));
  assert.equal(
    M.rank(M.combine(t, fixedNow).results, "price")[0].choices[0].option.name,
    "Vía Madrid",
  );
});
test("descarta colisiones de fechas y conserva el recuento exacto", () => {
  const t = cityTrip();
  const s = t.connections[1].options[0].segments[0];
  s.depart = "2027-02-18T09:00";
  s.arrive = "2027-02-18T11:30";
  const r = M.combine(t, fixedNow);
  assert.equal(r.results.length, 6);
  assert.equal(r.rejected, 6);
});
test("descarta estancias mínimas incumplidas", () => {
  const t = cityTrip();
  t.filters.stays[M.stayKey(t.route.stops[1])] = 4;
  const r = M.combine(t, fixedNow);
  assert.equal(r.results.length, 0);
  assert.equal(r.rejected, 12);
});
test("descarta el hotel que excede la estancia en destino", () => {
  const t = cityTrip();
  t.connections[0].options[0].hotels[0].checkout = "2027-02-23";
  const r = M.combine(t, fixedNow);
  assert.equal(r.results.length, 6);
  assert.equal(r.rejected, 6);
});
test("detecta transbordos temporalmente incompatibles", () => {
  const t = cityTrip();
  const o = t.connections[0].options[0];
  o.segments[1].depart = "2027-02-18T17:00";
  assert.equal(M.calculateOption(o, t, fixedNow).invalid, true);
  assert.equal(M.combine(t, fixedNow).results.length, 6);
});
test("la ubicación manda sobre los extremos de cualquier opción", () => {
  const t = cityTrip(),
    last = t.connections[0].options[0].segments.at(-1);
  last.destination = "Busan";
  assert.equal(M.validateTrip(t).connections[0].options[0].segments.at(-1).destination, "Seúl");
});
test("distingue horarios incompletos y no los declara comprobados", () => {
  const t = cityTrip();
  t.connections[0].options[0].segments[0].depart = "";
  const result = M.combine(t, fixedNow);
  assert.equal(result.results.length, 12);
  assert.equal(result.results.filter((r) => r.uncertain).length, 6);
});
test("rechaza datos importados mal formados", () => {
  const t = cityTrip();
  t.travelers = -1;
  assert.throws(() => M.validateTrip(t));
  const other = cityTrip();
  other.connections[1].id = other.connections[0].id;
  assert.throws(() => M.validateTrip(other));
});
test("no devuelve una selección parcial si supera el límite combinatorio", () => {
  const t = cityTrip();
  for (const stage of t.connections) {
    const source = stage.options[0];
    stage.options = Array.from({ length: 28 }, () => ({ ...source, id: M.uid() }));
  }
  const r = M.combine(t, fixedNow);
  assert.equal(r.results.length, 0);
  assert.equal(r.potential, 21952);
  assert.match(r.reason, /Reduce/);
});
test("respeta el margen mínimo de transbordo configurable", () => {
  const t = cityTrip();
  t.connections[0].options[0].minConnection = 181;
  const r = M.combine(t, fixedNow);
  assert.equal(r.results.length, 6);
  assert.equal(r.rejected, 6);
});
test("amplía tipos de transporte, límites de equipaje y precio de suplemento por persona", () => {
  const s = M.newSegment();
  Object.assign(s, {
    mode: "metro",
    basePrice: 35,
    priceBasis: "person",
  });
  s.bags.checked = { included: 1, added: 1, max: 2, weightKg: 23, extraPrice: 12 };
  assert.equal(M.segmentCost(s, 3).total, 141);
  assert.equal(M.bagTotal(s, "checked"), 2);
  assert.equal(M.bagStatus(s, { checked: 3 }), "insufficient");
  assert.equal(M.bagValid({ ...s.bags.checked, max: 1 }), false);
  assert.equal(M.bagValid(s.bags.checked), true);
  assert.equal(M.MODES.tram, "Tranvía");
  assert.equal(M.MODES.trolleybus, "Trolebús");
});
test("los enlaces extensos se conservan y los esquemas no seguros se rechazan", () => {
  const t = cityTrip(),
    o = t.connections[0].options[0];
  o.url = "https://example.test/search?q=" + "a".repeat(4096);
  assert.equal(M.validateTrip(JSON.parse(JSON.stringify(t))).connections[0].options[0].url, o.url);
  o.url = "javascript:alert(1)";
  assert.throws(() => M.validateTrip(t));
});
function place(trip, city, country, zone) {
  let l = trip.locations.find((x) => x.city === city && x.country === country);
  if (!l) {
    l = M.newLocation(city, city, country, "other", zone || M.GEO.cityZone(country, city));
    l.provisional = true;
    trip.locations.push(l);
  }
  return l;
}
function edge(trip, from, fc, to, tc, depart, arrive, price, zoneA, zoneB) {
  const a = place(trip, from, fc, zoneA),
    b = place(trip, to, tc, zoneB),
    connection = M.newConnection(a.id, b.id),
    option = M.newOption(from + " a " + to),
    seg = M.newSegment();
  Object.assign(seg, {
    origin: from,
    originCountry: fc,
    destination: to,
    destinationCountry: tc,
    depart,
    arrive,
    departZone: a.zone,
    arriveZone: b.zone,
    basePrice: price,
  });
  option.segments.push(seg);
  connection.options.push(option);
  trip.connections.push(connection);
  return connection;
}
function graphTrip(
  kind = "oneway",
  stops = [
    { city: "Valencia", country: "ES" },
    { city: "Seúl", country: "KR" },
  ],
) {
  const t = M.newTrip();
  t.route = { kind, stops, earliestDate: "", latestDate: "", minConnection: 0 };
  return t;
}
test("detecta la conexión pendiente Valencia → Madrid sin inventar cobertura Madrid → Seúl", () => {
  const t = graphTrip();
  edge(t, "Madrid", "ES", "Seúl", "KR", "2027-05-05T09:00", "2027-05-06T06:00", 350);
  const c = M.coverage(t);
  assert.equal(c.covered, 0);
  assert.equal(c.total, 1);
  assert.equal(c.legs[0].suggestion.from.city, "Valencia");
  assert.equal(c.legs[0].suggestion.to.city, "Madrid");
  assert.equal(M.combine(t, fixedNow).results.length, 0);
});
test("encuentra caminos dirigidos por Madrid o Zúrich, suma pesos y ordena distinto por tiempo y precio", () => {
  const t = graphTrip();
  edge(t, "Madrid", "ES", "Seúl", "KR", "2027-05-05T09:00", "2027-05-06T06:00", 350);
  edge(t, "Zúrich", "CH", "Seúl", "KR", "2027-05-05T14:00", "2027-05-06T10:00", 300);
  edge(t, "Valencia", "ES", "Madrid", "ES", "2027-05-05T05:45", "2027-05-05T07:45", 50);
  edge(t, "Valencia", "ES", "Zúrich", "CH", "2027-05-05T06:00", "2027-05-05T09:00", 40);
  const r = M.combine(t, fixedNow);
  assert.equal(r.results.length, 2);
  assert.equal(r.coverage.legs[0].routeCount, 2);
  const cheapest = M.rank(r.results, "price")[0],
    fastest = M.rank(r.results, "duration")[0];
  assert.equal(cheapest.total, 340);
  assert.equal(cheapest.choices[0].target.city, "Zúrich");
  assert.equal(fastest.total, 400);
  assert.equal(fastest.duration, 1035);
  assert.equal(fastest.transfers[0].wait, 75);
  t.filters.minConnection = 90;
  assert.equal(M.combine(t, fixedNow).results.length, 1);
});
test("ida y vuelta genera Tokio → Valencia; solo ida no la exige", () => {
  const t = graphTrip("roundtrip", [
    { city: "Valencia", country: "ES" },
    { city: "Seúl", country: "KR" },
    { city: "Tokio", country: "JP" },
  ]);
  t.filters.stays = { "KR|seul": 2, "JP|tokio": 3 };
  edge(t, "Valencia", "ES", "Seúl", "KR", "2027-05-05T09:00", "2027-05-06T06:00", 450);
  edge(t, "Seúl", "KR", "Tokio", "JP", "2027-05-08T10:00", "2027-05-08T12:00", 100);
  assert.deepEqual(
    M.requiredStops(t.route).map((s) => s.city),
    ["Valencia", "Seúl", "Tokio", "Valencia"],
  );
  assert.equal(M.coverage(t).covered, 2);
  assert.equal(M.coverage(t).total, 3);
  assert.equal(M.combine(t, fixedNow).results.length, 0);
  t.route.kind = "oneway";
  assert.equal(M.combine(t, fixedNow).results.length, 1);
  t.route.kind = "roundtrip";
  edge(t, "Tokio", "JP", "Valencia", "ES", "2027-05-11T12:00", "2027-05-11T23:00", 500);
  assert.equal(M.combine(t, fixedNow).results.length, 1);
  t.filters.stays[M.stayKey(t.route.stops[2])] = 4;
  assert.equal(M.combine(t, fixedNow).results.length, 0);
});
test("no une países homónimos ni invierte automáticamente las conexiones", () => {
  const t = graphTrip();
  edge(t, "Seúl", "KR", "Madrid", "ES", "2027-05-05T09:00", "2027-05-05T16:00", 500);
  edge(t, "Valencia", "ES", "Madrid", "ES", "2027-05-05T05:45", "2027-05-05T07:45", 50);
  assert.equal(M.coverage(t).covered, 0);
  edge(
    t,
    "Madrid",
    "US",
    "Seúl",
    "KR",
    "2027-05-05T09:00",
    "2027-05-06T06:00",
    350,
    "America/New_York",
  );
  assert.equal(M.coverage(t).covered, 0);
});
test("excluye combinaciones con fechas pasadas, llegada previa o conexión imposible", () => {
  const t = graphTrip();
  const s = edge(t, "Valencia", "ES", "Seúl", "KR", "2026-12-19T10:00", "2026-12-20T10:00", 300);
  assert.equal(M.coverage(t).covered, 1);
  assert.equal(M.combine(t, fixedNow).results.length, 0);
  s.options[0].segments[0].depart = "2027-05-05T10:00";
  s.options[0].segments[0].arrive = "2027-05-05T12:00";
  assert.match(M.segmentDateError(s.options[0].segments[0], fixedNow), /posterior/);
  assert.equal(M.combine(t, fixedNow).results.length, 0);
});
test("calcula horario de verano, países con varias zonas y cambios de fecha usando UTC real", () => {
  assert.equal(M.zoneOffset("2027-05-05T05:45", "Europe/Madrid"), "+02:00");
  assert.equal(M.zoneOffset("2027-01-05T05:45", "Europe/Madrid"), "+01:00");
  assert.equal(M.zoneOffset("2027-05-05T09:15", "Europe/Madrid"), "+02:00");
  assert.equal(M.zoneOffset("2027-05-05T09:15", "Atlantic/Canary"), "+01:00");
  assert.equal(M.zoneCandidates("2027-03-28T02:30", "Europe/Madrid").length, 0);
  assert.equal(M.zoneCandidates("2027-10-31T02:30", "Europe/Madrid").length, 2);
  const s = M.newSegment();
  Object.assign(s, {
    originCountry: "JP",
    destinationCountry: "US",
    departZone: "Asia/Tokyo",
    arriveZone: "Pacific/Honolulu",
    depart: "2027-05-06T01:00",
    arrive: "2027-05-05T14:00",
  });
  assert.equal(M.segmentDateError(s, fixedNow), "");
  assert.equal(M.segmentDuration(s), 480);
});
test("demo de grafo ofrece 12 combinaciones con el mismo presupuesto que la reserva agrupada", () => {
  const trip = M.validateTrip(cityTrip("v2-graph")),
    r = M.combine(trip, fixedNow);
  assert.equal(trip.connections.length, 5);
  assert.equal(r.results.length, 12);
  assert.equal(M.rank(r.results, "price")[0].total, 3455);
});
test("las rutas simples evitan ciclos y rechazan una reserva con salto de ciudad no cubierto", () => {
  const t = graphTrip();
  edge(t, "Valencia", "ES", "Madrid", "ES", "2027-05-05T05:45", "2027-05-05T07:45", 50);
  edge(t, "Madrid", "ES", "Valencia", "ES", "2027-05-05T09:00", "2027-05-05T11:00", 50);
  edge(t, "Madrid", "ES", "Seúl", "KR", "2027-05-05T12:00", "2027-05-06T09:00", 400);
  const r = M.combine(t, fixedNow);
  assert.equal(r.results.length, 1);
  assert.deepEqual(
    r.results[0].choices.map((c) => c.target.city),
    ["Madrid", "Seúl"],
  );
  const bad = graphTrip(),
    s = edge(bad, "Valencia", "ES", "Seúl", "KR", "2027-05-05T05:45", "2027-05-05T07:45", 50);
  s.options[0].segments[0].destination = "Madrid";
  s.options[0].segments[0].destinationCountry = "ES";
  s.options[0].segments[0].arriveZone = "Europe/Madrid";
  const missing = M.newSegment();
  Object.assign(missing, {
    origin: "Zúrich",
    originCountry: "CH",
    destination: "Seúl",
    destinationCountry: "KR",
    departZone: "Europe/Zurich",
    arriveZone: "Asia/Seoul",
  });
  s.options[0].segments.push(missing);
  assert.equal(M.coverage(bad).covered, 0);
});
test("las escalas de una reserva son informativas, no nodos ni aristas reutilizables", () => {
  const t = graphTrip();
  const direct = edge(
    t,
    "Valencia",
    "ES",
    "Seúl",
    "KR",
    "2027-05-05T10:00",
    "2027-05-06T09:00",
    600,
  );
  const via = Object.assign(M.newOption("Billete vía Zúrich"), {
    segments: [
      Object.assign(M.newSegment(), direct.options[0].segments[0], {
        id: M.uid(),
        stops: [{ ...M.newLayover(), city: "Zúrich", country: "CH", minutes: 90 }],
        basePrice: 420,
      }),
    ],
  });
  direct.options.push(via);
  const madrid = edge(t, "Madrid", "ES", "Seúl", "KR", "2027-05-05T14:00", "2027-05-06T10:00", 300);
  madrid.options[0].segments[0].stops = [{ ...M.newLayover(), city: "Pekín", country: "CN" }];
  assert.equal(M.combine(t, fixedNow).results.length, 2);
  assert.equal(M.coverage(t).covered, 1);
  edge(t, "Valencia", "ES", "Madrid", "ES", "2027-05-05T06:00", "2027-05-05T08:00", 40);
  const result = M.combine(t, fixedNow);
  assert.equal(result.results.length, 3);
  assert.equal(M.rank(result.results, "price")[0].total, 340);
  const combined = result.results.find((r) => r.choices[0].option === via);
  assert.equal(combined.duration, 960);
  assert.equal(combined.total, 420);
  assert.equal(combined.layoverCount, 1);
  assert.equal(combined.choices.length, 1);
  t.route.stops.splice(1, 0, { city: "Zúrich", country: "CH" });
  assert.equal(M.coverage(t).covered, 0);
  assert.equal(M.combine(t, fixedNow).results.length, 0);
});
test("resuelve las zonas de ciudades conocidas y no adivina las desconocidas", () => {
  const G = M.GEO;
  assert.equal(G.cityZone("ES", "València"), "Europe/Madrid");
  assert.equal(G.cityZone("ES", "Santa Cruz de Tenerife"), "Atlantic/Canary");
  assert.equal(G.cityZone("ES", "Ceuta"), "Africa/Ceuta");
  assert.equal(G.cityZone("CN", "Pekín"), "Asia/Shanghai");
  assert.equal(G.cityZone("KR", "Seúl"), "Asia/Seoul");
  assert.equal(G.cityZone("JP", "Tokio"), "Asia/Tokyo");
  assert.equal(G.cityZone("US", "Los Ángeles"), "America/Los_Angeles");
  assert.equal(G.cityZone("US", "Nueva York"), "America/New_York");
  assert.equal(G.cityZone("US", "Springfield"), "");
  assert.equal(G.cityZone("ES", "Población sin catalogar"), "");
  assert.equal(G.cityZone("ES", ""), "");
});
test("dos extremos en el mismo país pueden tener distinto desfase: hora real automática", () => {
  const s = Object.assign(M.newSegment(), {
    origin: "Valencia",
    originCountry: "ES",
    destination: "Las Palmas",
    destinationCountry: "ES",
    depart: "2027-05-05T10:00",
    arrive: "2027-05-05T12:45",
    departZone: "Europe/Madrid",
    arriveZone: "Europe/Madrid",
  });
  assert.equal(M.effectiveZone(s, "arrive"), "Atlantic/Canary");
  assert.equal(M.segmentDuration(s), 225);
  assert.equal(M.effectiveOffset(s, "depart"), "+02:00");
  assert.equal(M.effectiveOffset(s, "arrive"), "+01:00");
});
test("no deduce una duración real a partir de horas locales si falta la zona", () => {
  const s = Object.assign(M.newSegment(), {
    origin: "Springfield",
    originCountry: "US",
    destination: "Nueva York",
    destinationCountry: "US",
    depart: "2027-05-05T10:00",
    arrive: "2027-05-05T12:00",
    departOffset: "-05:00",
  });
  assert.equal(M.effectiveOffset(s, "depart"), "");
  assert.equal(M.segmentDuration(s), null);
  s.departZone = "America/Chicago";
  assert.equal(M.segmentDuration(s), 60);
});
test("intervalo inclusivo de viaje para todos los extremos y límites opcionales", () => {
  const route = { earliestDate: "2027-05-10", latestDate: "2027-06-10" };
  assert.deepEqual(M.dateBounds(route, "Europe/Madrid", fixedNow), {
    min: "2027-05-10",
    max: "2027-06-10",
  });
  const s = Object.assign(M.newSegment(), {
    origin: "Valencia",
    originCountry: "ES",
    destination: "Seúl",
    destinationCountry: "KR",
    depart: "2027-05-10T00:00",
    arrive: "2027-06-10T23:59",
  });
  assert.equal(M.segmentDateError(s, fixedNow, route), "");
  s.depart = "2027-05-09T23:59";
  assert.match(M.segmentDateError(s, fixedNow, route), /anterior al inicio/);
  s.depart = "2027-05-10T00:00";
  s.arrive = "2027-06-11T00:00";
  assert.match(M.segmentDateError(s, fixedNow, route), /posterior al final/);
  assert.equal(M.segmentDateError(s, fixedNow, { earliestDate: "2027-05-10", latestDate: "" }), "");
  assert.deepEqual(M.dateBounds({ latestDate: "2027-06-10" }, "Asia/Seoul", fixedNow), {
    min: "2026-12-20",
    max: "2027-06-10",
  });
  assert.deepEqual(M.dateBounds({ earliestDate: "2026-12-01" }, "Asia/Seoul", fixedNow), {
    min: "2026-12-20",
    max: "",
  });
});
test("el comparador comprueba también escalas desglosadas con fechas locales anteriores al intervalo", () => {
  const t = graphTrip("oneway", [
    { city: "Tokio", country: "JP" },
    { city: "Los Ángeles", country: "US" },
  ]);
  const st = edge(
    t,
    "Tokio",
    "JP",
    "Los Ángeles",
    "US",
    "2027-05-10T02:00",
    "2027-05-10T16:00",
    300,
    "Asia/Tokyo",
    "America/Los_Angeles",
  );
  const o = st.options[0],
    s = o.segments[0];
  Object.assign(s, {
    destination: "Honolulu",
    destinationCountry: "US",
    arrive: "2027-05-09T12:00",
    arriveZone: "Pacific/Honolulu",
  });
  o.segments.push(
    Object.assign(M.newSegment(), {
      origin: "Honolulu",
      originCountry: "US",
      destination: "Los Ángeles",
      destinationCountry: "US",
      depart: "2027-05-10T08:00",
      arrive: "2027-05-10T16:00",
      departZone: "Pacific/Honolulu",
      arriveZone: "America/Los_Angeles",
      basePrice: 100,
    }),
  );
  assert.equal(M.combine(t, fixedNow).results.length, 1);
  t.route.earliestDate = "2027-05-10";
  t.route.latestDate = "2027-06-10";
  assert.match(M.optionRangeError(o, t.route), /anterior al inicio/);
  assert.equal(M.calculateOption(o, t, fixedNow).invalid, true);
  assert.equal(M.combine(t, fixedNow).results.length, 0);
  // Old/imported entries remain recoverable, but do not participate.
  const loaded = M.validateTrip(JSON.parse(JSON.stringify(t)));
  assert.equal(loaded.connections[0].options[0].segments[0].arrive, "2027-05-09T12:00");
  assert.equal(M.combine(loaded, fixedNow).results.length, 0);
});
test("los hoteles deben estar íntegramente dentro del intervalo, incluso el último alojamiento", () => {
  const t = graphTrip();
  Object.assign(t.route, { earliestDate: "2027-05-10", latestDate: "2027-06-10" });
  const s = edge(t, "Valencia", "ES", "Seúl", "KR", "2027-05-10T10:00", "2027-05-11T09:00", 420);
  const o = s.options[0],
    h = Object.assign(M.newHotel(), {
      name: "Hotel",
      city: "Seúl",
      checkin: "2027-05-11",
      checkout: "2027-06-10",
      price: 60,
    });
  o.hotels.push(h);
  assert.equal(M.hotelDateError(h, fixedNow, t.route), "");
  assert.equal(M.combine(t, fixedNow).results.length, 1);
  h.checkout = "2027-06-11";
  assert.match(M.hotelDateError(h, fixedNow, t.route), /posterior al final/);
  assert.equal(M.combine(t, fixedNow).results.length, 0);
  h.checkout = "2027-06-10";
  h.checkin = "2027-05-09";
  assert.match(M.hotelDateError(h, fixedNow, t.route), /anterior al inicio/);
  assert.equal(M.combine(t, fixedNow).results.length, 0);
});
test("las horas de salida y llegada pertenecen a su zona local, no a la del dispositivo", () => {
  const s = Object.assign(M.newSegment(), {
    origin: "Madrid",
    originCountry: "ES",
    destination: "Seúl",
    destinationCountry: "KR",
    depart: "2027-05-10T10:00",
    arrive: "2027-05-11T09:00",
  });
  const route = { earliestDate: "2027-05-10", latestDate: "2027-06-10" };
  assert.equal(M.effectiveOffset(s, "depart"), "+02:00");
  assert.equal(M.effectiveOffset(s, "arrive"), "+09:00");
  assert.equal(
    new Date(M.utcMillis(s.depart, M.effectiveOffset(s, "depart"))).toISOString(),
    "2027-05-10T08:00:00.000Z",
  );
  assert.equal(
    new Date(M.utcMillis(s.arrive, M.effectiveOffset(s, "arrive"))).toISOString(),
    "2027-05-11T00:00:00.000Z",
  );
  assert.equal(M.segmentDuration(s), 16 * 60);
  assert.equal(M.segmentDateError(s, fixedNow, route), "");
  // A local arrival date before departure can be valid across time zones.
  const west = Object.assign(M.newSegment(), {
    origin: "Tokio",
    originCountry: "JP",
    destination: "Honolulu",
    destinationCountry: "US",
    depart: "2027-05-11T02:00",
    arrive: "2027-05-10T12:00",
  });
  assert.equal(M.segmentDateError(west, fixedNow, route), "");
  assert.equal(M.segmentDuration(west), 5 * 60);
});

test("precio unitario de los tres tipos y extra del grupo no multiplicado por viajeros", () => {
  const s = M.newSegment(),
    t = M.newTrip();
  t.travelers = 5;
  t.filters.requirements = { personal: 1, cabin: 1, checked: 1, special: 0 };
  t.filters.groupRequirements.checked = 1;
  s.basePrice = 425.9;
  for (const k of ["personal", "cabin", "checked"]) s.bags[k].included = 1;
  Object.assign(s.bags.personal, { added: 1, extraPrice: 5 });
  Object.assign(s.bags.cabin, { addedGroup: 2, extraPrice: 10 });
  Object.assign(s.bags.checked, { addedGroup: 1, extraPrice: 45 });
  assert.equal(M.requiredBagTotal(t, "checked"), 6);
  assert.deepEqual(M.bagCounts(s.bags.checked, 5), { extras: 1, total: 6 });
  assert.equal(
    M.bagStatus(s, t.filters.requirements, t.travelers, t.filters.groupRequirements),
    "ok",
  );
  assert.equal(M.segmentCost(s, 5).fee, 90);
  assert.equal(M.segmentCost(s, 5).total, 2219.5);
  s.bags.checked.addedGroup = 0;
  assert.equal(
    M.bagStatus(s, t.filters.requirements, t.travelers, t.filters.groupRequirements),
    "insufficient",
  );
});
test("precio por pieza individual, cero explícito, precio pendiente y cantidad desconocida", () => {
  const s = M.newSegment();
  s.basePrice = 100;
  const bag = s.bags.checked;
  Object.assign(bag, { included: 1, addedGroup: 2, extraPrice: 99, piecePrices: [40, 60] });
  assert.equal(M.segmentCost(s, 5).fee, 100);
  bag.piecePrices = [40, null];
  assert.equal(M.segmentCost(s, 5).total, null);
  bag.piecePrices = [40];
  assert.equal(M.segmentCost(s, 5).total, null);
  bag.piecePrices = null;
  bag.extraPrice = 0;
  assert.equal(M.segmentCost(s, 5).fee, 0);
  bag.extraPrice = null;
  assert.equal(M.segmentCost(s, 5).total, null);
  bag.addedGroup = 0;
  assert.equal(M.segmentCost(s, 5).fee, 0);
  bag.added = null;
  assert.equal(M.segmentCost(s, 5).fee, null);
});
test("máximo opcional por viajero y capacidad del grupo, incluyendo extras no distribuidos", () => {
  const b = { ...M.newBag(), included: 1, added: 0, addedGroup: 1 };
  assert.equal(M.bagCoverage(b, 1, 1, 5), "ok");
  b.max = 1;
  assert.equal(M.bagCoverage(b, 1, 1, 5), "incompatible");
  b.max = 2;
  assert.equal(M.bagCoverage(b, 1, 1, 5), "ok");
  b.addedGroup = 6;
  assert.equal(M.bagCoverage(b, 1, 1, 5), "incompatible");
  b.max = null;
  assert.equal(M.bagValid(b, 5), true);
  b.included = null;
  assert.equal(M.bagCoverage(b, 1, 1, 5), "unknown");
});
test("los tipos requeridos exclusivamente por el grupo también se muestran y verifican", () => {
  const t = M.newTrip();
  t.filters.requirements.checked = 0;
  t.filters.groupRequirements.checked = 1;
  t.travelers = 5;
  const s = M.newSegment();
  Object.assign(s.bags.checked, { included: 0, addedGroup: 1, extraPrice: 35 });
  assert.ok(M.selectedBags(t).includes("checked"));
  assert.equal(M.bagCoverage(s.bags.checked, 0, 1, 5), "ok");
  assert.equal(M.segmentCost(s, 5).fee, 35);
});
test("las escalas estructuradas no crean aristas y su hotel se suma exactamente una vez", () => {
  const t = cityTrip("v2-graph"),
    o = t.connections[0].options[0],
    s = o.segments[0],
    stop = s.stops[0];
  const before = M.calculateOption(o, t, fixedNow);
  assert.ok(stop.minutes > 0);
  const old = M.segmentDuration(s);
  assert.equal(M.transportMinutes(s), old - stop.minutes);
  stop.hotel = {
    ...M.newHotel(),
    name: "Hotel en escala",
    city: stop.city,
    location: "transit",
    price: 60,
    basis: "total",
  };
  const after = M.calculateOption(o, t, fixedNow);
  assert.equal(after.total, before.total + 60);
  assert.equal(after.hotelTotal, before.hotelTotal + 60);
  assert.equal(after.duration, before.duration);
  assert.equal(after.layoverCount, 1);
  assert.equal(M.coverage(t).covered, 3);
  assert.equal(
    M.validateTrip(JSON.parse(JSON.stringify(t))).connections[0].options[0].segments[0].stops[0]
      .hotel.price,
    60,
  );
});
test("rechaza escalas más largas que el trayecto y hoteles fuera de la ventana local", () => {
  const t = cityTrip("v2-graph"),
    o = t.connections[0].options[0],
    s = o.segments[0],
    stop = s.stops[0];
  stop.minutes = M.segmentDuration(s);
  assert.match(M.segmentDateError(s, fixedNow, t.route), /escalas/);
  stop.minutes = 180;
  stop.hotel = {
    ...M.newHotel(),
    name: "Hotel",
    city: stop.city,
    location: "transit",
    checkin: "2027-02-25",
    checkout: "2027-02-26",
    price: 70,
  };
  assert.match(M.segmentDateError(s, fixedNow, t.route), /dentro del trayecto/);
  assert.equal(M.calculateOption(o, t, fixedNow).invalid, true);
  stop.hotel.checkin = "2027-02-18";
  stop.hotel.checkout = "2027-02-19";
  assert.equal(M.segmentDateError(s, fixedNow, t.route), "");
  stop.hotel.checkout = "2027-02-20";
  assert.match(M.optionRangeError(o, { latestDate: "2027-02-19" }), /hotel/);
});
