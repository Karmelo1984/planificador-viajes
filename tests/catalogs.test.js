/* Catálogos centralizados: países, tooltips y mensajes. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as M from "../js/domain/index.js";
import { TIPS } from "../js/constants/tooltips.js";
import { fill, message, VALIDATION } from "../js/constants/messages.js";
import { fieldKey, tipKey, tipText } from "../js/ui/components/tooltip.js";

const [priority, rest] = M.GEO.groups;
const collator = new Intl.Collator("es");

test("países: prioritarios en su orden, resto alfabético y sin duplicados", () => {
  assert.deepEqual(
    priority.codes.map((c) => M.GEO.name(c)),
    ["Corea del Sur", "España", "Francia", "Italia", "Japón", "Portugal"],
  );
  assert.deepEqual(priority.codes, ["KR", "ES", "FR", "IT", "JP", "PT"]);
  assert.ok(!rest.codes.some((c) => priority.codes.includes(c)));
  const names = rest.codes.map((c) => M.GEO.name(c));
  assert.deepEqual(names, [...names].sort(collator.compare));
  assert.equal(
    new Set([...priority.codes, ...rest.codes]).size,
    Object.keys(M.GEO.countries).length,
  );
  assert.equal([priority.label, rest.label].join("|"), "Países prioritarios|Resto de países");
});

test("interpolación común de textos con parámetros", () => {
  assert.equal(fill("Hola {a} y {b}", { a: 1 }), "Hola 1 y {b}");
  assert.equal(
    message("rangeUnderflow", { min: 3 }),
    "El valor mínimo es 3. Introduce un valor igual o mayor.",
  );
  assert.equal(tipText("graph.edgeEmpty", { nombres: "A → B" }).startsWith("A → B"), true);
});

test("los nombres de campo se normalizan sin prefijos de trayecto, escala o lado", () => {
  const cases = {
    "t0-origin": "origin",
    "t1-stop-2-city": "city",
    "t0-stop-1-hotel-price": "price",
    "t0-bag-checked-weightKg": "weightKg",
    "t0-bag-cabin-piece-3": "piece",
    "from-name": "name",
    "ret-to-country": "country",
    "r2-minNights": "minNights",
    "group-checked": "groupRequirement",
    cabin: "requirement",
    "day-4": "day",
  };
  for (const [name, key] of Object.entries(cases)) assert.equal(fieldKey(name), key, name);
});

const read = (file) => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
const sources = fs
  .readdirSync(new URL("../js/", import.meta.url), { recursive: true })
  .map((file) => "js/" + file.split(path.sep).join("/"))
  .filter(
    (f) =>
      f.endsWith(".js") && !f.startsWith("js/vendor/") && !f.startsWith("js/constants/tooltips"),
  );

test("todo botón con acción, id de la página y campo con nombre tiene tooltip", () => {
  const code = [...sources.map(read), read("index.html")].join("\n");
  const missing = [];
  for (const [, action] of code.matchAll(/data-action="([a-z-]+)"/g))
    if (!TIPS.actions[action]) missing.push("acción " + action);
  for (const [, action] of code.matchAll(/(?:action|button)\(\s*"[^"]*",\s*"([a-z-]+)"/g))
    if (!TIPS.actions[action]) missing.push("acción " + action);
  for (const [, id] of read("index.html").matchAll(
    /<(?:button|select|input|span|section|svg|p|div)[^>]*\sid="([^"]+)"/g,
  ))
    if (
      !TIPS.ids[id] &&
      !/^(trip-|guide-view|decision-text|graph$|import-file|plan-view|compare-view|itinerary-view|compare-controls|file-menu-list|stage|comparison|summary|combination-detail|panel|coverage|message|dialog|graph-|list-|tooltip|dialog-)/.test(
        id,
      )
    )
      missing.push("id " + id);
  assert.deepEqual([...new Set(missing)], []);
});

test("todo campo de formulario escrito en el código resuelve su ayuda", () => {
  const names = new Set(),
    code = sources.map(read).join("\n");
  for (const [, name] of code.matchAll(
    /(?:field|select|inputNum|intField|textArea|countrySelect|calendarField)\(\s*(?:\w+\s*\+\s*)*"([A-Za-z]+)"/g,
  ))
    names.add(name);
  const unresolved = [...names].filter((n) => !tipKey({ name: n }) && !tipKey({ name: "t0-" + n }));
  assert.deepEqual(unresolved, []);
});

test("los mensajes de validación son textos en castellano con claves únicas", () => {
  for (const [key, text] of Object.entries(VALIDATION)) assert.ok(text.length > 10, key);
});

test("los campos de texto y número llevan un ejemplo acorde, y las fechas no", async () => {
  const { field, textArea } = await import("../js/ui/components/html.js");
  assert.match(field("name", "Nombre", "", "text", "required"), /placeholder="Ej\.: Taxi directo"/);
  assert.match(field("t0-basePrice", "Importe", "", "number"), /placeholder="Ej\.: 120,00"/);
  assert.match(textArea("notes", "Notas"), /placeholder="Ej\./);
  assert.doesNotMatch(field("depart", "Salida", "", "date"), /placeholder/);
});

test("el fondo del grafo carece de ayuda emergente y las tarjetas conservan la suya", () => {
  assert.equal(tipKey({ id: "graph" }), null);
  assert.equal(tipKey({ id: "graph-empty" }), null);
  for (const tip of ["graph.node", "graph.edge", "graph.edgeEmpty"])
    assert.equal(tipKey({ tip }), tip);
});
