/* Pruebas de integración de la lógica de interfaz con un DOM mínimo.
   No sustituyen pruebas visuales ni de interacción en un navegador real. */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as model from "../js/domain/index.js";
import { startApp } from "../js/ui/app.js";
import { state } from "../js/ui/state/state.js";
import { cityTrip } from "./helpers.js";
const fixedNow = new Date("2026-12-20T12:00:00Z");
mock.timers.enable({ apis: ["Date"], now: fixedNow });
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
function fixture({
  savedTheme = null,
  systemDark = false,
  storedTrip = JSON.stringify(cityTrip()),
} = {}) {
  class Element {
    constructor() {
      this.innerHTML = "";
      this.textContent = "";
      this.hidden = false;
      this.checked = false;
      this.dataset = {};
      this.classList = { toggle() {} };
      this.listeners = {};
      this.value = "";
      this.attributes = {};
    }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    }
    querySelector() {
      return null;
    }
    addEventListener(name, fn) {
      this.listeners[name] = fn;
    }
    showModal() {
      this.open = true;
      if (this === elements.decision) {
        this.returnValue = "yes";
        this.close();
        this.onclose();
      }
    }
    close() {
      this.open = false;
      this.listeners.close?.();
    }
  }
  const elements = Object.fromEntries(
    [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => [m[1], new Element()]),
  );
  const events = {},
    handlers = {},
    storage = new Map(),
    root = new Element(),
    downloads = [];
  let pendingBlob = null;
  root.dataset.theme = "light";
  if (savedTheme !== null) storage.set("travel-planner-v1-theme", savedTheme);
  if (storedTrip !== null) storage.set("travel-planner-v1", storedTrip);
  const document = {
    documentElement: root,
    getElementById: (id) => elements[id],
    addEventListener: (name, fn) => {
      (handlers[name] ||= []).push(fn);
      events[name] = (e) => handlers[name].forEach((h) => h(e));
    },
    createElement: () => {
      const a = new Element();
      a.click = () => downloads.push({ name: a.download, blob: pendingBlob });
      return a;
    },
  };
  class TestURL extends URL {
    static createObjectURL(blob) {
      pendingBlob = blob;
      return "blob:test";
    }
    static revokeObjectURL() {}
  }
  const globals = {
    document,
    localStorage: {
      get length() {
        return storage.size;
      },
      key: (i) => [...storage.keys()][i] ?? null,
      removeItem: (k) => storage.delete(k),
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
    },
    FormData: class {
      constructor(t) {
        this.target = t.formValues || t;
      }
      get(k) {
        return this.target[k] ?? null;
      }
    },

    matchMedia: () => ({ matches: systemDark }),
    setTimeout: () => 0,
    clearTimeout() {},
    URL: TestURL,
    Blob,
  };
  for (const [name, value] of Object.entries(globals))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  startApp();
  const simulateAction = (action, ids = {}) =>
    events.click({ target: { closest: () => ({ dataset: { action, ...ids } }) } });
  const submit = (target) => elements["dialog-form"].onsubmit({ target, preventDefault() {} });
  /* Crea la conexión por el formulario y deja abierta su primera opción. */
  const connect = async (from, to) => {
    elements["add-connection"].onclick();
    const values = {};
    for (const [side, [city, country]] of [
      ["from", from],
      ["to", to],
    ]) {
      const known = (storage.has("travel-planner-v1") ? trip().locations : []).find(
        (l) => l.city === city,
      );
      values[side] = known ? known.id : "__new__";
      if (!known)
        Object.assign(values, {
          [side + "-name"]: city,
          [side + "-type"]: "other",
          [side + "-city"]: city,
          [side + "-country"]: country,
        });
    }
    await submit(values);
  };
  const trip = () => JSON.parse(storage.get("travel-planner-v1"));
  /* Guarda una primera opción mínima para que la conexión quede registrada. */
  const select = (connection) => simulateAction("select-connection", { connection });
  return {
    connect,
    select,
    elements,
    storage,
    root,
    downloads,
    simulateAction,
    submit,
    get trip() {
      return JSON.parse(storage.get("travel-planner-v1"));
    },
  };
}
const VLC = ["Valencia", "ES"],
  MAD = ["Madrid", "ES"];
async function configureRoute(f, city, country, kind = "oneway") {
  f.elements["edit-trip"].onclick();
  await f.submit({
    title: "Viaje de prueba",
    kind,
    "r0-city": "Valencia",
    "r0-country": "ES",
    "r1-city": city,
    "r1-country": country,
    "r1-minNights": "0",
    earliestDate: "",
    latestDate: "",
    minConnection: "0",
  });
  assert.equal(f.trip.route.stops.length, 2);
}
test("renderiza el ejemplo y el resultado exhaustivo", async () => {
  const f = fixture(),
    e = f.elements;
  assert.match(e["trip-summary"].innerHTML, /Valencia · Seúl · Tokio/);
  assert.match(e["trip-summary"].innerHTML, /2 viajeros/);
  assert.equal(e.panel.hidden, true, "sin selección no se reserva el panel");
  assert.match(e.coverage.innerHTML, /Seúl/);
  assert.match(e["graph-content"].innerHTML, /data-node=/);
  f.select(f.trip.connections[0].id);
  assert.match(e.panel.innerHTML, /Vía Madrid|Vía Estambul/);
  assert.equal(e["combination-count"].textContent, "12");
  e["tab-compare"].onclick();
  assert.equal(e["plan-view"].hidden, true);
  assert.equal(e["compare-view"].hidden, false);
  assert.equal((e.comparison.innerHTML.match(/<tr data-combo=/g) || []).length, 12);
  assert.match(e["combination-detail"].innerHTML, /Seúl/);
});

test("duplica opciones, modifica configuración, persiste y genera un viaje nuevo", async () => {
  const f = fixture(),
    e = f.elements,
    stage = f.trip.connections[0],
    option = stage.options[0];
  await f.simulateAction("duplicate-option", { connection: stage.id, option: option.id });
  assert.equal(f.trip.connections[0].options.length, 3);
  assert.equal(e["combination-count"].textContent, "18");
  e["edit-trip"].onclick();
  await f.submit({
    title: "Nuevo título",
    travelers: "3",
    currency: "EUR",
    personal: "1",
    cabin: "0",
    checked: "1",
    notes: "",
  });
  assert.equal(f.trip.title, "Nuevo título");
  assert.equal(f.trip.travelers, 3);
  await e.reset.onclick();
  assert.equal(f.trip.connections.length, 0);
  assert.equal(e.panel.hidden, true);
});
test("crea una etapa, opción, transportes y hotel mediante los formularios", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Madrid", "ES");
  await f.connect(["Valencia", "ES"], ["Madrid", "ES"]);
  await f.submit({
    name: "Tren",
    extraPrice: "0",
    minConnection: "0",
    notes: "",
    "t0-mode": "train",
    "t0-company": "Tren de ejemplo",
    "t0-origin": "Valencia",
    "t0-originStation": "Joaquín Sorolla",
    "t0-destination": "Madrid",
    "t0-destinationStation": "Chamartín",
    "t0-depart": "2027-02-01T10:00",
    "t0-arrive": "2027-02-01T12:00",
    "t0-departOffset": "+01:00",
    "t0-arriveOffset": "+01:00",
    "t0-basePrice": "35",
    "t0-priceBasis": "person",
    "t0-bag-personal-admission": "allowed",
    "t0-bag-personal-included": "1",
    "t0-bag-personal-added": "0",
    "t0-bag-checked-admission": "allowed",
    "t0-bag-checked-included": "1",
    "t0-bag-checked-added": "0",
    "t0-url": "https://example.test/offer?from=VLC&to=MAD",
  });
  const stage = f.trip.connections[0];
  const option = f.trip.connections[0].options[0];
  assert.equal(f.trip.connections[0].options[0].segments.length, 1);
  await f.simulateAction("add-hotel", { connection: stage.id, option: option.id });
  await f.submit({
    name: "Alojamiento",
    city: "Madrid",
    location: "destination",
    checkin: "2027-02-01",
    checkout: "2027-02-03",
    rooms: "1",
    basis: "night",
    price: "70",
    notes: "",
    url: "https://example.test/hotel",
  });
  assert.equal(f.trip.connections[0].options[0].hotels.length, 1);
  assert.equal(model.combine(f.trip, fixedNow).results[0].total, 175);
  assert.equal(e["combination-count"].textContent, "1");
});
test("claro por defecto aunque el sistema prefiera oscuro y migración del tema automático", async () => {
  for (const savedTheme of [null, "system", "desconocido"]) {
    const f = fixture({ savedTheme, systemDark: true });
    assert.equal(f.root.dataset.theme, "light");
    assert.equal(f.elements.theme.attributes["aria-pressed"], "false");
    assert.equal(f.elements.theme.title, "Activar modo oscuro");
  }
});
test("el cambio de tema es accesible y conserva la selección explícita sin modificar el viaje", async () => {
  const f = fixture({ savedTheme: "dark" });
  assert.equal(f.root.dataset.theme, "dark");
  assert.equal(f.elements.theme.attributes["aria-pressed"], "true");
  const original = JSON.stringify(f.trip);
  f.elements.theme.onclick();
  assert.equal(f.root.dataset.theme, "light");
  assert.equal(f.storage.get("travel-planner-v1-theme"), "light");
  assert.equal(JSON.stringify(f.trip), original);
  f.elements.theme.onclick();
  assert.equal(f.root.dataset.theme, "dark");
  assert.equal(f.elements.theme.title, "Activar modo claro");
  assert.equal(f.storage.get("travel-planner-v1-theme"), "dark");
});
test("una conexión nueva no se guarda si se cancela y una repetida se selecciona", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Madrid", "ES");
  await f.connect(VLC, MAD);
  assert.equal(e.dialog.open, true);
  e["cancel-dialog"].onclick();
  assert.equal(f.trip.connections.length, 0);
  // Las ubicaciones escritas en el formulario tampoco se guardan al cancelar.
  assert.equal(f.trip.locations.length, 0);
  await f.connect(VLC, MAD);
  await f.submit({ name: "Tren" });
  assert.equal(f.trip.connections.length, 1);
  await f.connect(VLC, MAD);
  assert.equal(e.dialog.open, false);
  assert.equal(f.trip.connections.length, 1);
  assert.equal((e.panel.innerHTML.match(/data-action="add-option"/g) || []).length, 1);
});
test("la vista de lista comparte modelo con el grafo y agrupa por tipo de desplazamiento", async () => {
  const f = fixture({ storedTrip: null }),
    e = f.elements;
  e["view-mode"].onclick();
  assert.equal(e["graph-view"].hidden, true);
  assert.match(e["list-view"].innerHTML, /Desplazamientos urbanos/);
  assert.match(e["list-view"].innerHTML, /Entre ciudades del mismo país/);
  assert.match(e["list-view"].innerHTML, /Internacionales/);
  const [c] = f.trip.connections;
  await f.simulateAction("delete-connection", { connection: c.id });
  assert.equal(f.trip.connections.length, 9);
  assert.doesNotMatch(e["graph-content"].innerHTML, new RegExp(c.id));
  assert.doesNotMatch(e["list-view"].innerHTML, new RegExp(c.id));
});
test("eliminar una ubicación informa de lo afectado y conserva el destino obligatorio", async () => {
  const f = fixture({ storedTrip: null }),
    e = f.elements,
    home = f.trip.locations.find((l) => l.name === "Casa");
  await f.simulateAction("delete-location", { location: home.id });
  assert.match(e["dialog-body"].innerHTML, /Casa → Joaquín Sorolla/);
  assert.doesNotMatch(e["dialog-body"].innerHTML, /name="replacement"/);
  await f.submit({});
  assert.equal(f.trip.locations.length, 7);
  assert.equal(f.trip.connections.length, 8);
  assert.equal(f.trip.route.stops[0].city, "Valencia");
  assert.match(e.coverage.innerHTML, /Todo el viaje/);
});
test("editar una ubicación actualiza las opciones y avisa de duplicados", async () => {
  const f = fixture({ storedTrip: null }),
    atocha = f.trip.locations.find((l) => l.name === "Atocha");
  await f.simulateAction("edit-location", { location: atocha.id });
  await f.submit({
    name: "Madrid Puerta de Atocha",
    type: "train",
    city: "Madrid",
    country: "ES",
    zone: "Europe/Madrid",
    notes: "",
  });
  const segments = f.trip.connections
    .filter((c) => c.fromId === atocha.id)
    .flatMap((c) => c.options.map((o) => o.segments[0]));
  assert.ok(segments.every((s) => s.originStation === "Madrid Puerta de Atocha"));
});
test("un servicio regular se guarda sin fechas y con horario estimado", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Madrid", "ES");
  await f.connect(VLC, MAD);
  e["dialog-form"].formValues = { name: "Lanzadera", scheduleType: "regular" };
  e["dialog-body"].listeners.change({ target: { name: "scheduleType", value: "regular" } });
  assert.match(e["dialog-body"].innerHTML, /name="frequency"/);
  assert.doesNotMatch(e["dialog-body"].innerHTML, /name="t0-depart"/);
  delete e["dialog-form"].formValues;
  await f.submit({ scheduleDuration: "40" });
  assert.match(e["form-error"].textContent, /frecuencia/);
  await f.submit({ frequency: "20" });
  const [o] = f.trip.connections[0].options;
  assert.equal(o.schedule.type, "regular");
  assert.equal(o.segments[0].depart, "");
  assert.match(e.panel.innerHTML, /Horario estimado/);
  assert.match(e.panel.innerHTML, /Horarios flexibles/);
});

test("el editor de opción permite añadir escalas sin perder lo introducido y guarda una sola vez", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Seúl", "KR");
  await f.connect(["Valencia", "ES"], ["Seúl", "KR"]);
  assert.match(e["dialog-body"].innerHTML, /name="t0-mode"/);
  assert.match(e["dialog-body"].innerHTML, /Tranvía/);
  assert.match(e["dialog-body"].innerHTML, /Trolebús/);
  assert.match(e["dialog-body"].innerHTML, /name="t0-originStation"/);
  assert.match(e["dialog-body"].innerHTML, /name="t0-bag-checked-admission"/);
  assert.doesNotMatch(e["dialog-body"].innerHTML, /name="t0-bag-checked-max"/);
  e["dialog-form"].formValues = {
    "t0-bag-personal-admission": "allowed",
    "t0-bag-checked-admission": "allowed",
  };
  e["dialog-body"].listeners.change({ target: { name: "t0-bag-checked-admission" } });
  await f.simulateAction("bag-max", { key: "t0", bag: "checked" });
  assert.match(e["dialog-body"].innerHTML, /name="t0-bag-checked-max"/);
  assert.doesNotMatch(e["dialog-body"].innerHTML, /name="t0-bag-cabin-included"/);
  e["dialog-form"].formValues = {
    name: "Vía Madrid",
    "t0-destinationCountry": "ES",
    "t0-arriveZone": "Europe/Madrid",
    "t0-mode": "train",
    "t0-company": "Renfe",
    "t0-origin": "Valencia",
    "t0-originStation": "Joaquín Sorolla",
    "t0-destination": "Madrid",
    "t0-destinationStation": "Chamartín",
    "t0-basePrice": "40",
    "t0-bag-personal-included": "1",
    "t0-bag-checked-included": "1",
    "t0-bag-checked-max": "2",
    "t0-bag-checked-weightKg": "23",
    "t0-bag-checked-dimensions": "70 × 50 × 30 cm",
    "t0-url": "https://example.test/offer?a=1&b=2",
  };
  await f.simulateAction("draft-add");
  assert.match(e["dialog-body"].innerHTML, /name="t1-origin" type="text" value="Madrid"/);
  assert.match(e["dialog-body"].innerHTML, /name="t0-company" type="text" value="Renfe"/);
  assert.equal(f.trip.connections.length, 0);
  delete e["dialog-form"].formValues;
  await f.submit({
    "t1-mode": "flight",
    "t1-company": "Korean Air",
    "t1-origin": "Madrid",
    "t1-originStation": "Barajas",
    "t1-destination": "Seúl",
    "t1-destinationStation": "ICN",
    "t1-basePrice": "450",
    "t1-bag-personal-admission": "allowed",
    "t1-bag-personal-included": "1",
    "t1-bag-checked-admission": "allowed",
    "t1-bag-checked-included": "1",
    url: "https://example.test/reserva?x=3#offer",
  });
  const stage = f.trip.connections[0],
    option = stage.options[0];
  assert.equal(option.segments.length, 2);
  assert.equal(option.segments[0].company, "Renfe");
  // El extremo lo define la ubicación de la conexión; las estaciones intermedias se conservan.
  assert.equal(option.segments[0].originStation, "Valencia");
  assert.equal(option.segments[0].destinationStation, "Chamartín");
  assert.equal(option.segments[0].bags.checked.weightKg, 23);
  assert.equal(option.segments[0].url, "https://example.test/offer?a=1&b=2");
  assert.equal(option.url, "https://example.test/reserva?x=3#offer");
  assert.equal(option.segments[1].company, "Korean Air");
  assert.match(e.panel.innerHTML, /Chamartín/);
  assert.match(e.panel.innerHTML, /Ver oferta/);
  assert.doesNotMatch(e.panel.innerHTML, /data-action="(?:edit-segment|add-segment)"/);
  await f.simulateAction("edit-option", { connection: stage.id, option: option.id });
  assert.match(e["dialog-body"].innerHTML, /name="t1-company" type="text" value="Korean Air"/);
  const old = JSON.stringify(f.trip);
  await f.submit({ "t0-bag-checked-included": "3", "t0-bag-checked-max": "2" });
  assert.equal(e["form-error"].hidden, false);
  assert.equal(JSON.stringify(f.trip), old);
  e["cancel-dialog"].onclick();
  assert.equal(JSON.stringify(f.trip), old);
});
test("las cuatro categorías de equipaje se muestran siempre y los detalles solo si están permitidas", async () => {
  const f = fixture(),
    e = f.elements,
    stage = f.trip.connections[0],
    option = stage.options[0];
  await f.simulateAction("edit-option", { connection: stage.id, option: option.id });
  const body = () => e["dialog-body"].innerHTML;
  for (const k of ["personal", "cabin", "checked", "special"])
    assert.match(body(), new RegExp('name="t0-bag-' + k + '-admission"'));
  assert.match(body(), /name="t0-bag-checked-included"/);
  // Sin confirmar no muestra cantidades ni precios: no se interpreta como gratis.
  assert.doesNotMatch(body(), /name="t0-bag-special-included"/);
  e["dialog-form"].formValues = {
    "t0-bag-checked-admission": "denied",
    "t0-bag-special-admission": "unknown",
  };
  e["dialog-body"].listeners.change({ target: { name: "t0-bag-checked-admission" } });
  assert.doesNotMatch(body(), /name="t0-bag-checked-included"/);
  delete e["dialog-form"].formValues;
  await f.submit({ name: option.name });
  const saved = f.trip.connections[0].options[0].segments[0].bags;
  assert.deepEqual(
    [model.bagAdmission(saved.checked), saved.checked.included, saved.checked.added],
    ["denied", 0, 0],
  );
  assert.deepEqual(
    [model.bagAdmission(saved.special), saved.special.included, saved.special.added],
    ["unknown", null, null],
  );
});
test("exporta JSON descargable e importa todos sus campos, rechazando copias inválidas", async () => {
  const f = fixture(),
    e = f.elements,
    original = f.trip;
  e.export.onclick();
  assert.equal(f.downloads.length, 1);
  assert.match(f.downloads[0].name, /\.json$/);
  const json = await f.downloads[0].blob.text();
  assert.deepEqual(JSON.parse(json), original);
  await e.reset.onclick();
  assert.equal(f.trip.connections.length, 0);
  await e["import-file"].onchange({
    target: { files: [{ size: json.length, text: async () => json }], value: "" },
  });
  assert.deepEqual(f.trip, original);
  await e["import-file"].onchange({
    target: { files: [{ size: 12, text: async () => "{no válido" }], value: "" },
  });
  assert.deepEqual(f.trip, original);
  assert.match(e.message.textContent, /No se pudo importar/);
});
test("los datos locales ilegibles se conservan antes de guardar un viaje nuevo", async () => {
  const invalid = "{datos corruptos";
  const f = fixture({ storedTrip: invalid });
  const backup = [...f.storage].find(([k]) => k.startsWith("travel-planner-v1-recovery-"));
  assert.equal(backup[1], invalid);
  assert.equal(f.trip.connections.length, 0);
});
test("reordena y elimina trayectos en el borrador sin modificar el itinerario guardado hasta aceptar", async () => {
  const f = fixture(),
    e = f.elements,
    s = f.trip.connections[0],
    o = s.options[0],
    before = JSON.stringify(f.trip);
  await f.simulateAction("edit-option", { connection: s.id, option: o.id });
  e["dialog-form"].formValues = { "t0-company": "Compañía modificada" };
  await f.simulateAction("draft-move", { key: "t0", delta: "1" });
  assert.ok(
    e["dialog-body"].innerHTML.indexOf('name="t1-company"') <
      e["dialog-body"].innerHTML.indexOf('name="t0-company"'),
  );
  assert.match(e["dialog-body"].innerHTML, /Compañía modificada/);
  assert.equal(JSON.stringify(f.trip), before);
  delete e["dialog-form"].formValues;
  await f.simulateAction("draft-remove", { key: "t1" });
  assert.doesNotMatch(e["dialog-body"].innerHTML, /name="t1-company"/);
  assert.match(e["dialog-body"].innerHTML, /Compañía modificada/);
  e["cancel-dialog"].onclick();
  assert.equal(JSON.stringify(f.trip), before);
});
test("el ejemplo inicial muestra la red completa y filtra el grafo por tramo sin tocar posiciones", async () => {
  const f = fixture({ storedTrip: null }),
    e = f.elements;
  assert.equal(f.trip.connections.length, 10);
  assert.match(e.coverage.innerHTML, /Todo el viaje <small>3\/3<\/small>/);
  assert.match(e["graph-content"].innerHTML, /Barajas T4/);
  assert.match(e["graph-content"].innerHTML, /Narita/);
  const layout = JSON.stringify(f.trip.layout);
  await f.simulateAction("focus-leg", { leg: "0" });
  assert.match(e.coverage.innerHTML, /data-leg="0" aria-pressed="true"/);
  assert.match(e["graph-content"].innerHTML, /Barajas T4/);
  assert.doesNotMatch(e["graph-content"].innerHTML, /Narita/);
  await f.simulateAction("focus-leg", { leg: "0" });
  assert.match(e["graph-content"].innerHTML, /Narita/);
  assert.equal(JSON.stringify(f.trip.layout), layout);
});

test("configura el viaje, añade destino obligatorio y activa o quita la vuelta sin eliminar conexiones", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  e["edit-trip"].onclick();
  e["dialog-form"].formValues = {
    title: "Valencia-Seúl-Tokio",
    kind: "roundtrip",
    "r0-city": "Valencia",
    "r0-country": "ES",
    "r1-city": "Seúl",
    "r1-country": "KR",
    "r1-minNights": "2",
  };
  await f.simulateAction("route-add");
  assert.match(e["dialog-body"].innerHTML, /name="r2-country"/);
  delete e["dialog-form"].formValues;
  await f.submit({ "r2-city": "Tokio", "r2-country": "JP", "r2-minNights": "5" });
  assert.equal(f.trip.route.stops.length, 3);
  assert.match(e.coverage.innerHTML, /Todo el viaje <small>0\/3<\/small>/);
  assert.match(e.coverage.innerHTML, /Seúl → Tokio/);
  await f.connect(["Madrid", "ES"], ["Seúl", "KR"]);
  await f.submit({ name: "Vuelo" });
  assert.equal(f.trip.connections.length, 1);
  e["edit-trip"].onclick();
  await f.submit({ kind: "oneway" });
  assert.equal(f.trip.connections.length, 1);
  assert.equal(f.trip.route.kind, "oneway");
  assert.match(e.coverage.innerHTML, /Todo el viaje <small>0\/2<\/small>/);
});
test("protege las fechas en UI y descarta desfases antiguos incorrectos por zona", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Madrid", "ES");
  await f.connect(["Valencia", "ES"], ["Madrid", "ES"]);
  assert.match(e["dialog-body"].innerHTML, /name="t0-originCountry" required/);
  assert.match(e["dialog-body"].innerHTML, /min="2026-12-20T00:00"/);
  await f.submit({
    name: "Tren",
    "t0-depart": "2026-12-19T05:45",
    "t0-arrive": "2026-12-19T09:15",
  });
  assert.match(e["form-error"].textContent, /pasado/);
  assert.equal(f.trip.connections.length, 0);
  await f.submit({ "t0-depart": "2027-05-05T05:45", "t0-arrive": "2027-05-05T04:15" });
  assert.match(e["form-error"].textContent, /posterior/);
  await f.submit({
    "t0-arrive": "2027-05-05T09:15",
    "t0-departOffset": "+01:00",
    "t0-arriveOffset": "+09:00",
    "t0-basePrice": "50",
  });
  const s = f.trip.connections[0].options[0].segments[0];
  assert.equal(s.departOffset, "+02:00");
  assert.equal(s.arriveOffset, "+02:00");
  assert.equal(model.segmentDuration(s), 210);
});
test("reiniciar elimina solo claves del planificador, incluidas preferencias y recuperación", async () => {
  const f = fixture({ savedTheme: "dark" });
  f.storage.set("travel-planner-v1-recovery-test", "old");
  f.storage.set("otra-aplicacion", "intacto");
  await f.elements.reset.onclick();
  assert.equal(f.trip.connections.length, 0);
  assert.equal(f.trip.route.stops.length, 0);
  assert.equal(f.root.dataset.theme, "light");
  assert.equal(f.storage.has("travel-planner-v1-theme"), false);
  assert.equal(f.storage.has("travel-planner-v1-recovery-test"), false);
  assert.equal(f.storage.get("otra-aplicacion"), "intacto");
});
test("registra una sola reserva con escala y duración absoluta sin crear nodos nuevos", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Seúl", "KR");
  await f.connect(["Valencia", "ES"], ["Seúl", "KR"]);
  assert.match(e["dialog-body"].innerHTML, /Escalas incluidas en este billete/);
  assert.match(e["dialog-body"].innerHTML, /Europe\/Madrid · automática/);
  assert.match(e["dialog-body"].innerHTML, /Asia\/Seoul · automática/);
  e["dialog-form"].formValues = { name: "Vía Zúrich" };
  await f.simulateAction("stop-enable", { key: "t0" });
  delete e["dialog-form"].formValues;
  await f.submit({
    name: "Vía Zúrich",
    "t0-stop-0-city": "Zúrich",
    "t0-stop-0-country": "CH",
    "t0-depart": "2027-05-05T10:00",
    "t0-arrive": "2027-05-06T09:00",
    "t0-basePrice": "420",
  });
  assert.equal(f.trip.connections.length, 1);
  const s = f.trip.connections[0].options[0].segments[0];
  assert.equal(s.stops[0].city, "Zúrich");
  assert.equal(s.departZone, "Europe/Madrid");
  assert.equal(s.arriveZone, "Asia/Seoul");
  assert.equal(model.segmentDuration(s), 960);
  assert.match(e.panel.innerHTML, /Escalas incluidas: Zúrich/);
  assert.match(e.coverage.innerHTML, /Todo el viaje <small>1\/1<\/small>/);
  e["tab-compare"].onclick();
  assert.match(e["combination-detail"].innerHTML, /vía Zúrich/);
});
test("actualiza la zona automáticamente cuando cambia una ciudad y no arrastra un desfase anterior", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Madrid", "ES");
  await f.connect(["Valencia", "ES"], ["Madrid", "ES"]);
  const fields = {
    origin: "Valencia",
    originCountry: "ES",
    departZone: "Europe/Madrid",
    depart: "2027-05-05T10:00",
    departOffset: "",
    destination: "Las Palmas",
    destinationCountry: "ES",
    arriveZone: "Europe/Madrid",
    arrive: "2027-05-05T12:45",
    arriveOffset: "",
    offsetDifference: "",
  };
  for (const [k, v] of Object.entries(fields))
    e["f-t0-" + k] = { value: v, textContent: "", innerHTML: "", setCustomValidity() {} };
  const notifyChange = (name) =>
    e["dialog-body"].listeners.change({
      target: { name: "t0-" + name, value: e["f-t0-" + name].value },
    });
  notifyChange("destination");
  assert.equal(e["f-t0-arriveZone"].value, "Atlantic/Canary");
  assert.equal(e["f-t0-arriveZone"].disabled, true);
  assert.equal(e["f-t0-arriveOffset"].value, "+01:00");
  assert.match(e["f-t0-offsetDifference"].textContent, /3 h 45 min/);
  e["f-t0-destination"].value = "Ciudad desconocida";
  notifyChange("destination");
  assert.equal(e["f-t0-arriveZone"].value, "");
  assert.equal(e["f-t0-arriveZone"].disabled, false);
  assert.equal(e["f-t0-arriveOffset"].value, "");
});
test("los calendarios de cada trayecto heredan ambos límites del viaje, incluidos los desgloses", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Seúl", "KR");
  e["edit-trip"].onclick();
  await f.submit({ earliestDate: "2027-05-10", latestDate: "2027-06-10" });
  await f.connect(["Valencia", "ES"], ["Seúl", "KR"]);
  for (const name of ["t0-depart", "t0-arrive"]) {
    assert.match(
      e["dialog-body"].innerHTML,
      new RegExp(
        'name="' +
          name +
          '" type="datetime-local" value="" min="2027-05-10T00:00" max="2027-06-10T23:59"',
      ),
    );
  }
  assert.match(e["dialog-body"].innerHTML, /Fechas del viaje: 10\/05\/2027 – 10\/06\/2027/);
  await f.simulateAction("draft-add");
  for (const name of ["t1-depart", "t1-arrive"])
    assert.match(
      e["dialog-body"].innerHTML,
      new RegExp(
        'name="' +
          name +
          '" type="datetime-local" value="" min="2027-05-10T00:00" max="2027-06-10T23:59"',
      ),
    );
  await f.simulateAction("draft-remove", { key: "t1" });
  await f.submit({
    name: "Billete",
    "t0-depart": "2027-05-09T10:00",
    "t0-arrive": "2027-05-11T09:00",
    "t0-basePrice": "420",
  });
  assert.match(e["form-error"].textContent, /anterior al inicio del viaje/);
  assert.equal(f.trip.connections.length, 0);
  await f.submit({ "t0-depart": "2027-05-10T10:00", "t0-arrive": "2027-06-11T09:00" });
  assert.match(e["form-error"].textContent, /posterior al final del viaje/);
  assert.equal(f.trip.connections.length, 0);
  await f.submit({ "t0-arrive": "2027-06-10T23:59" });
  assert.equal(f.trip.connections[0].options.length, 1);
  assert.equal(e["combination-count"].textContent, "1");
});
test("los cambios de zona y salida no eliminan el rango de los datepicker", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Seúl", "KR");
  e["edit-trip"].onclick();
  await f.submit({ earliestDate: "2027-05-10", latestDate: "2027-06-10" });
  await f.connect(["Valencia", "ES"], ["Seúl", "KR"]);
  const fields = {
    origin: "Valencia",
    originCountry: "ES",
    departZone: "Europe/Madrid",
    depart: "2027-05-20T22:00",
    departOffset: "",
    destination: "Seúl",
    destinationCountry: "KR",
    arriveZone: "Asia/Seoul",
    arrive: "2027-05-21T11:00",
    arriveOffset: "",
    offsetDifference: "",
  };
  for (const [k, v] of Object.entries(fields))
    e["f-t0-" + k] = {
      value: v,
      textContent: "",
      innerHTML: "",
      validityMessage: "",
      setCustomValidity(v) {
        this.validityMessage = v;
      },
    };
  const notifyChange = (name) =>
    e["dialog-body"].listeners.change({
      target: { name: "t0-" + name, value: e["f-t0-" + name].value },
    });
  notifyChange("depart");
  assert.equal(e["f-t0-depart"].min, "2027-05-10T00:00");
  assert.equal(e["f-t0-depart"].max, "2027-06-10T23:59");
  assert.equal(e["f-t0-arrive"].min, "2027-05-21T00:00");
  assert.equal(e["f-t0-arrive"].max, "2027-06-10T23:59");
  e["f-t0-depart"].value = "";
  notifyChange("depart");
  assert.equal(e["f-t0-arrive"].min, "2027-05-10T00:00");
  assert.equal(e["f-t0-arrive"].max, "2027-06-10T23:59");
  e["f-t0-depart"].value = "2027-05-09T23:00";
  notifyChange("depart");
  assert.match(e["f-t0-depart"].validityMessage, /anterior al inicio/);
  e["f-t0-depart"].value = "2027-05-10T08:00";
  notifyChange("depart");
  assert.equal(e["f-t0-depart"].validityMessage, "");
});
test("al cambiar el rango las opciones anteriores se conservan e indican por qué quedan excluidas", async () => {
  const f = fixture(),
    e = f.elements;
  const before = f.trip.connections;
  e["edit-trip"].onclick();
  await f.submit({ earliestDate: "2027-05-10", latestDate: "2027-06-10" });
  assert.deepEqual(f.trip.connections, before);
  f.select(before[0].id);
  assert.equal(e["combination-count"].textContent, "0");
  assert.match(e["trip-summary"].innerHTML, /opciones fuera de fechas/);
  assert.match(e.panel.innerHTML, /Fuera de las fechas del viaje/);
  e["edit-trip"].onclick();
  await f.submit({ earliestDate: "2027-02-01", latestDate: "2027-03-10" });
  assert.equal(e["combination-count"].textContent, "12");
  assert.doesNotMatch(e["trip-summary"].innerHTML, /opciones fuera de fechas/);
});
test("precio y registro de hotel se guardan únicamente cuando ambas fechas están dentro del viaje", async () => {
  const f = fixture(),
    e = f.elements;
  e["edit-trip"].onclick();
  await f.submit({ earliestDate: "2027-02-01", latestDate: "2027-03-10" });
  const stage = f.trip.connections[0],
    option = stage.options[0];
  await f.simulateAction("add-hotel", { connection: stage.id, option: option.id });
  assert.match(
    e["dialog-body"].innerHTML,
    /name="checkin" type="date" value="2027-02-19" min="2027-02-01" max="2027-03-10"/,
  );
  assert.match(
    e["dialog-body"].innerHTML,
    /name="checkout" type="date" value="" min="2027-02-20" max="2027-03-10"/,
  );
  const values = {
    name: "Hotel",
    city: "Seúl",
    checkin: "2027-02-19",
    checkout: "2027-03-11",
    location: "destination",
    rooms: "1",
    basis: "total",
    price: "100",
    notes: "",
    url: "",
  };
  await f.submit(values);
  assert.match(e["form-error"].textContent, /posterior al final del viaje/);
  assert.equal(f.trip.connections[0].options[0].hotels.length, option.hotels.length);
  await f.submit({ ...values, checkout: "2027-03-10" });
  assert.equal(f.trip.connections[0].options[0].hotels.length, option.hotels.length + 1);
});
test("la configuración enlaza ambos datepicker y los formularios identifican la hora local", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Seúl", "KR");
  e["edit-trip"].onclick();
  e["f-earliestDate"] = { value: "2027-05-10" };
  e["f-latestDate"] = { value: "2027-06-10" };
  e["dialog-body"].listeners.input({ target: { name: "earliestDate", value: "2027-05-10" } });
  assert.equal(e["f-latestDate"].min, "2027-05-10");
  assert.equal(e["f-earliestDate"].max, "2027-06-10");
  e["f-latestDate"].value = "";
  e["dialog-body"].listeners.change({ target: { name: "latestDate", value: "" } });
  assert.equal(e["f-earliestDate"].max, "");
  await f.submit({ earliestDate: "2027-05-10", latestDate: "2027-06-10" });
  await f.connect(["Valencia", "ES"], ["Seúl", "KR"]);
  assert.match(e["dialog-body"].innerHTML, /Fecha y hora local de salida/);
  assert.match(e["dialog-body"].innerHTML, /Fecha y hora local de llegada/);
  assert.match(e["dialog-body"].innerHTML, /Hora local del origen/);
  assert.match(e["dialog-body"].innerHTML, /Hora local del destino/);
});
test("el check-out respeta el día siguiente a la entrada y no pierde el límite del viaje", async () => {
  const f = fixture(),
    e = f.elements;
  e["edit-trip"].onclick();
  await f.submit({ earliestDate: "2027-02-01", latestDate: "2027-03-10" });
  const stage = f.trip.connections[0],
    option = stage.options[0];
  await f.simulateAction("add-hotel", { connection: stage.id, option: option.id });
  e["f-checkin"] = { value: "2027-03-08" };
  e["f-checkout"] = { value: "" };
  e["dialog-body"].listeners.input({ target: { name: "checkin", value: "2027-03-08" } });
  assert.equal(e["f-checkout"].min, "2027-03-09");
  assert.equal(e["f-checkout"].max, "2027-03-10");
  e["f-checkin"].value = "";
  e["dialog-body"].listeners.change({ target: { name: "checkin", value: "" } });
  assert.equal(e["f-checkout"].min, "2027-02-01");
  assert.equal(e["f-checkout"].max, "2027-03-10");
});

test("las tres pestañas conservan la edición de equipaje y muestran precio unitario para todos los tipos", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Seúl", "KR");
  e["edit-trip"].onclick();
  await f.submit({ travelers: "5" });
  await f.connect(["Valencia", "ES"], ["Seúl", "KR"]);
  for (const tab of ["transport", "bags", "price"])
    assert.match(e["dialog-body"].innerHTML, new RegExp('role="tab"[^>]+data-tab="' + tab + '"'));
  e["dialog-form"].formValues = {
    name: "Vuelo de prueba",
    "t0-basePrice": "425.90",
    "t0-depart": "2027-05-05T10:00",
    "t0-arrive": "2027-05-06T09:00",
    "t0-bag-personal-admission": "allowed",
    "t0-bag-cabin-admission": "allowed",
    "t0-bag-checked-admission": "allowed",
  };
  await f.simulateAction("draft-tab", { tab: "bags" });
  assert.match(
    e["dialog-body"].innerHTML,
    /id="option-tab-bags" role="tab" tabindex="0" aria-selected="true"/,
  );
  for (const k of ["personal", "cabin", "checked"]) {
    assert.match(e["dialog-body"].innerHTML, new RegExp('name="t0-bag-' + k + '-extraPrice"'));
    for (const dim of ["heightCm", "widthCm", "lengthCm"])
      assert.match(
        e["dialog-body"].innerHTML,
        new RegExp('name="t0-bag-' + k + "-" + dim + '"[^>]+step="0.1"'),
      );
  }
  e["dialog-form"].formValues = {
    "t0-bag-personal-included": "1",
    "t0-bag-cabin-included": "1",
    "t0-bag-checked-included": "1",
    "t0-bag-checked-addedGroup": "1",
    "t0-bag-checked-extraPrice": "45",
    "t0-bag-checked-heightCm": "70.5",
  };
  await f.simulateAction("draft-tab", { tab: "price" });
  assert.match(
    e["dialog-body"].innerHTML,
    /name="t0-bag-checked-extraPrice" type="number" value="45"/,
  );
  assert.match(e["dialog-body"].innerHTML, /class="calculated-value"/);
  await f.submit({ extraPrice: "25", url: "https://example.test/offer" });
  const o = f.trip.connections[0].options[0];
  assert.equal(o.segments[0].bags.checked.addedGroup, 1);
  assert.equal(o.segments[0].bags.checked.heightCm, 70.5);
  assert.equal(model.calculateOption(o, f.trip, fixedNow).total, 2199.5);
});
test("precios diferentes por pieza y máximo opcional se guardan de forma atómica", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Madrid", "ES");
  await f.connect(["Valencia", "ES"], ["Madrid", "ES"]);
  e["dialog-form"].formValues = {
    name: "Opción",
    "t0-bag-checked-admission": "allowed",
    "t0-bag-checked-included": "1",
    "t0-bag-checked-addedGroup": "2",
    "t0-bag-checked-extraPrice": "40",
  };
  await f.simulateAction("bag-piece-prices", { key: "t0", bag: "checked" });
  assert.match(
    e["dialog-body"].innerHTML,
    /name="t0-bag-checked-piece-0" type="number" value="40"/,
  );
  e["dialog-form"].formValues = { "t0-bag-checked-piece-0": "45", "t0-bag-checked-piece-1": "60" };
  await f.simulateAction("bag-max", { key: "t0", bag: "checked" });
  const old = JSON.stringify(f.trip);
  await f.submit({ "t0-bag-checked-max": "2", "t0-basePrice": "100" });
  assert.equal(JSON.stringify(f.trip), old);
  assert.match(e["form-error"].textContent, /máximo/);
  await f.submit({ "t0-bag-checked-max": "3" });
  const b = f.trip.connections[0].options[0].segments[0].bags.checked;
  assert.deepEqual(b.piecePrices, [45, 60]);
  assert.equal(b.max, 3);
  assert.equal(model.bagExtraCost(b, 1), 105);
});
test("crea una escala con hotel desde el mismo modal y duplica la opción sin repetir identificadores", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Seúl", "KR");
  await f.connect(["Valencia", "ES"], ["Seúl", "KR"]);
  e["dialog-form"].formValues = {
    name: "Vía Estambul",
    "t0-depart": "2027-05-05T10:00",
    "t0-arrive": "2027-05-06T23:00",
    "t0-basePrice": "400",
  };
  await f.simulateAction("stop-enable", { key: "t0" });
  assert.match(e["dialog-body"].innerHTML, /name="t0-stop-0-city"/);
  e["dialog-form"].formValues = {
    "t0-stop-0-city": "Estambul",
    "t0-stop-0-country": "TR",
    "t0-stop-0-hours": "14",
    "t0-stop-0-minutes": "0",
  };
  await f.simulateAction("stop-hotel", { key: "t0", index: "0" });
  assert.match(e["dialog-body"].innerHTML, /name="t0-stop-0-hotel-price"/);
  await f.submit({
    "t0-stop-0-hotel-name": "Hotel de escala",
    "t0-stop-0-hotel-checkin": "2027-05-05",
    "t0-stop-0-hotel-checkout": "2027-05-06",
    "t0-stop-0-hotel-price": "70",
  });
  const stage = f.trip.connections[0];
  const o = f.trip.connections[0].options[0],
    s = o.segments[0];
  assert.equal(s.stops[0].minutes, 840);
  assert.equal(s.stops[0].hotel.price, 70);
  assert.equal(model.calculateOption(o, f.trip, fixedNow).total, 470);
  assert.equal(f.trip.connections.length, 1);
  assert.match(e.panel.innerHTML, /Hotel de escala/);
  await f.simulateAction("duplicate-option", { connection: stage.id, option: o.id });
  const options = f.trip.connections[0].options;
  assert.notEqual(options[0].segments[0].stops[0].id, options[1].segments[0].stops[0].id);
  assert.notEqual(
    options[0].segments[0].stops[0].hotel.id,
    options[1].segments[0].stops[0].hotel.id,
  );
  assert.doesNotThrow(() => model.validateTrip(f.trip));
});
test("calendario propio en español: navegación, días deshabilitados y selección local", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Seúl", "KR");
  e["edit-trip"].onclick();
  await f.submit({ earliestDate: "2027-05-10", latestDate: "2027-06-10" });
  await f.connect(["Valencia", "ES"], ["Seúl", "KR"]);
  const name = "t0-depart";
  for (const key of ["f-", "pick-", "date-", "cal-", "hour-", "minute-"])
    e[key + name] = {
      value: "",
      innerHTML: "",
      hidden: true,
      setAttribute() {},
      querySelector() {
        return null;
      },
      focus() {},
    };
  Object.assign(e["f-" + name], {
    type: "datetime-local",
    min: "2027-05-10T00:00",
    max: "2027-06-10T23:59",
  });
  e["hour-" + name].value = "21";
  e["minute-" + name].value = "35";
  await f.simulateAction("calendar-open", { field: name });
  assert.match(e["cal-" + name].innerHTML, /mayo de 2027/);
  assert.match(e["cal-" + name].innerHTML, /data-day="2027-05-09"[^>]+disabled/);
  assert.doesNotMatch(e["cal-" + name].innerHTML, /data-day="2027-05-10"[^>]+disabled/);
  await f.simulateAction("calendar-month", { month: "2027-06" });
  assert.match(e["cal-" + name].innerHTML, /data-day="2027-06-11"[^>]+disabled/);
  await f.simulateAction("calendar-day", { day: "2027-06-11" });
  assert.equal(e["f-" + name].value, "");
  await f.simulateAction("calendar-open", { field: name });
  await f.simulateAction("calendar-day", { day: "2027-05-10" });
  assert.equal(e["f-" + name].value, "2027-05-10T21:35");
  assert.equal(e["date-" + name].textContent, "10/05/2027");
});
test("el modal multi-trayecto tiene identificadores únicos y controles de pestañas enlazados", async () => {
  const f = fixture(),
    e = f.elements,
    s = f.trip.connections[0],
    o = s.options[0];
  await f.simulateAction("edit-option", { connection: s.id, option: o.id });
  const body = e["dialog-body"].innerHTML,
    ids = [...body.matchAll(/\bid="([^"]+)"/g)].map((x) => x[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, target] of body.matchAll(/aria-controls="([^"]+)"/g))
    assert.ok(ids.includes(target));
  assert.equal((body.match(/data-action="draft-add"/g) || []).length, 1);
});

test("el configurador es simple: regreso calculado y sin criterios de comparación", async () => {
  const f = fixture(),
    e = f.elements,
    change = () => e["dialog-body"].listeners.change({ target: { name: "kind" } });
  e["edit-trip"].onclick();
  const body = () => e["dialog-body"].innerHTML;
  assert.match(body(), /Regreso calculado: Tokio → Valencia/);
  for (const gone of ["minConnection", "minNights", 'name="checked"', "Equipaje necesario"])
    assert.doesNotMatch(body(), new RegExp(gone));
  e["dialog-form"].formValues = { kind: "oneway" };
  change();
  assert.doesNotMatch(body(), /Regreso calculado/);
  e["dialog-form"].formValues = { kind: "roundtrip" };
  change();
  assert.match(body(), /Regreso calculado/);
  assert.equal(model.nights("2027-02-01", "2027-02-11"), 10);
});

test("eliminar un destino conserva ubicaciones y conexiones; el regreso no es un destino", async () => {
  const f = fixture(),
    e = f.elements,
    before = JSON.stringify(f.trip.connections),
    locations = f.trip.locations.length;
  e["edit-trip"].onclick();
  await f.simulateAction("route-remove", { key: "r2" });
  await f.submit({});
  assert.deepEqual(
    f.trip.route.stops.map((s) => s.city),
    ["Valencia", "Seúl"],
  );
  assert.equal(JSON.stringify(f.trip.connections), before);
  assert.equal(f.trip.locations.length, locations);
});

test("un importe no admisible se rechaza en vez de guardarse como desconocido", async () => {
  const f = fixture(),
    e = f.elements,
    stage = f.trip.connections[0],
    before = JSON.stringify(f.trip);
  await f.simulateAction("edit-option", { connection: stage.id, option: stage.options[0].id });
  await f.submit({ name: "Opción", "t0-basePrice": "1e300" });
  assert.match(e["form-error"].textContent, /importe no válido/);
  assert.equal(JSON.stringify(f.trip), before);
});

test("un suplemento histórico se muestra y solo se sustituye tras confirmarlo", async () => {
  const trip = cityTrip();
  trip.connections[0].options[0].segments[0].historicSurcharge = { amount: 80, basis: "group" };
  const f = fixture({ storedTrip: JSON.stringify(trip) }),
    e = f.elements,
    stage = f.trip.connections[0],
    ids = { connection: stage.id, option: stage.options[0].id };
  await f.simulateAction("edit-option", ids);
  assert.match(e["dialog-body"].innerHTML, /Suplemento histórico de equipaje/);
  await f.simulateAction("bag-split-surcharge", { key: "t0" });
  assert.doesNotMatch(e["dialog-body"].innerHTML, /Suplemento histórico/);
  e["cancel-dialog"].onclick();
  assert.equal(f.trip.connections[0].options[0].segments[0].historicSurcharge.amount, 80);
});

test("al cargar datos del esquema anterior conserva una copia antes de migrarlos", async () => {
  const old = model.newTrip();
  old.schemaVersion = 1;
  const saved = JSON.stringify(old),
    f = fixture({ storedTrip: saved }),
    backup = [...f.storage].find(([k]) => k.startsWith("travel-planner-v1-recovery-"));
  assert.equal(backup[1], saved);
  assert.equal(f.trip.schemaVersion, model.SCHEMA_VERSION);
});

test("sin espacio en el navegador avisa y no sobrescribe lo guardado", async () => {
  const f = fixture(),
    saved = f.storage.get("travel-planner-v1");
  globalThis.localStorage.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  await f.elements.demo.onclick();
  assert.equal(f.elements["storage-warning"].hidden, false);
  assert.equal(f.storage.get("travel-planner-v1"), saved);
});

test("una oferta de ida y vuelta guarda ubicaciones, conexiones, opciones y oferta de una vez", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Madrid", "ES");
  await f.connect(VLC, MAD);
  // Con el regreso pendiente no se guarda nada.
  await f.submit({ name: "Ida", modality: "roundtrip", returnOption: "__new__", jointPrice: "90" });
  assert.match(e["form-error"].textContent, /regreso/);
  assert.equal(f.trip.locations.length, 0);
  assert.equal(e.dialog.open, true);
  await f.submit({ name: "Vuelta", "t0-basePrice": "50" });
  // El precio individual de la ida también es obligatorio: se vuelve a la ida.
  assert.match(e["form-error"].textContent, /precio individual/);
  await f.submit({ name: "Ida", "t0-basePrice": "40" });
  assert.equal(e.dialog.open, false);
  const t = f.trip;
  assert.equal(t.locations.length, 2);
  assert.equal(t.connections.length, 2);
  assert.equal(t.offers.length, 1);
  const [ida, vuelta] = t.offers[0].optionIds.map((id) =>
    t.connections.flatMap((c) => c.options).find((o) => o.id === id),
  );
  assert.deepEqual([ida.name, vuelta.name], ["Ida", "Vuelta"]);
  assert.equal(t.offers[0].price, 90);
  assert.equal(t.connections[0].fromId, t.connections[1].toId);
});

test("una opción solo se elimina vinculada a una oferta tras eliminar también la oferta", async () => {
  const f = fixture(),
    e = f.elements;
  await e.reset.onclick();
  await configureRoute(f, "Madrid", "ES");
  await f.connect(VLC, MAD);
  await f.submit({ name: "Ida", modality: "roundtrip", returnOption: "__new__", jointPrice: "90" });
  await f.submit({ name: "Vuelta", "t0-basePrice": "50" });
  await f.submit({ name: "Ida", "t0-basePrice": "40" });
  const c = f.trip.connections[0];
  await f.simulateAction("delete-option", { connection: c.id, option: c.options[0].id });
  assert.equal(f.trip.offers.length, 0);
  assert.equal(f.trip.connections[0].options.length, 0);
});

test("cambiar la distribución reorganiza el ámbito, pide confirmar si hay posiciones manuales y se deshace y rehace", async () => {
  const f = fixture({ storedTrip: null }),
    e = f.elements,
    choose = (mode) => e["layout-mode"].onchange({ target: { value: mode } });
  assert.equal(f.trip.layoutMode, "circular");
  choose("horizontal");
  const horizontal = JSON.stringify(f.trip.layout);
  choose("circular");
  const circular = JSON.stringify(f.trip.layout);
  assert.equal(f.trip.layoutMode, "circular");
  assert.notEqual(circular, horizontal);
  assert.equal(e["layout-mode"].value, "circular");
  e.undo.onclick();
  assert.deepEqual([f.trip.layoutMode, JSON.stringify(f.trip.layout)], ["horizontal", horizontal]);
  e.redo.onclick();
  assert.deepEqual([f.trip.layoutMode, JSON.stringify(f.trip.layout)], ["circular", circular]);
  // «Reorganizar grafo» usa el modo elegido y rehace las posiciones.
  const id = state.trip.locations[0].id;
  state.trip.layout[id] = { x: 7, y: 9, manual: true };
  await e.arrange.onclick();
  assert.equal(state.trip.layout[id].manual, undefined);
  assert.equal(JSON.stringify(f.trip.layout), circular);
  assert.equal(JSON.parse(f.storage.get("travel-planner-v1")).layoutMode, "circular");
});
