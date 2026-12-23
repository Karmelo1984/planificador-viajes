/* Tres recorridos completos. Los casos límite se cubren en las pruebas unitarias. */
import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  // Reloj fijo: las fechas de los recorridos no caducan.
  await page.clock.setFixedTime(new Date("2026-12-20T12:00:00Z"));

  await page.goto("/");
});

/* Acciones del menú Archivo. */
const fileMenu = async (page, name) => {
  await page.getByRole("button", { name: /Archivo/ }).click();
  await page.getByRole("menuitem", { name }).click();
  if (name === "Limpiar datos locales") await page.locator("#decision-accept").click();
};

const save = async (page) => {
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.locator("#dialog")).toBeHidden();
};

async function pickDateTime(page, field, month, day, hour) {
  await page.locator("#pick-" + field).click();
  const calendar = page.locator("#cal-" + field);
  for (let i = 0; i < 12 && !(await calendar.getByText(month).isVisible()); i++)
    await calendar.getByRole("button", { name: "Mes siguiente" }).click();
  await calendar.locator(`[data-day="${day}"]`).click();
  await page.locator("#hour-" + field).selectOption(hour);
}

/* Crea la conexión por formulario (alta de ubicaciones incluida) y su primera opción. */
async function addConnection(page, from, to) {
  await page.getByRole("button", { name: "+ Añadir conexión" }).click();
  for (const [side, [city, country]] of [
    ["from", from],
    ["to", to],
  ]) {
    const select = page.locator("#f-" + side);
    const known = select.locator("option", { hasText: city + " · " + city });
    if (await known.count()) await select.selectOption(await known.getAttribute("value"));
    else {
      await select.selectOption("__new__");
      await page.locator(`#f-${side}-name`).fill(city);
      await page.locator(`#f-${side}-city`).fill(city);
      await page.locator(`#f-${side}-country`).selectOption(country);
    }
  }
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.locator("#dialog-title")).toHaveText("Nueva opción");
}

async function addOption(page, name, price, day, arrivalHour = "12") {
  if (!(await page.locator("#dialog").isVisible()))
    await page.getByRole("button", { name: "+ Nueva alternativa" }).click();
  await page.locator("#f-name").fill(name);
  await pickDateTime(page, "t0-depart", "mayo de 2027", day, "08");
  await pickDateTime(page, "t0-arrive", "mayo de 2027", day, arrivalHour);
  await page.getByRole("tab", { name: "Precio y condiciones" }).click();
  await page.locator("#f-t0-basePrice").fill(price);
  await save(page);
}

test("viaje multidestino de ida y vuelta con conexiones alternativas", async ({ page }) => {
  await fileMenu(page, "Limpiar datos locales");
  await page.getByRole("button", { name: "Configurar" }).click();
  await page.locator("#f-title").fill("Iberia");
  const stops = [
    ["r0", "Valencia", "ES"],
    ["r1", "Madrid", "ES"],
    ["r2", "Lisboa", "PT"],
  ];
  await page.getByRole("button", { name: "+ Añadir destino" }).click();
  for (const [key, city, country] of stops) {
    await page.locator(`#f-${key}-city`).fill(city);
    await page.locator(`#f-${key}-country`).selectOption(country);
  }
  await save(page);

  await addConnection(page, ["Valencia", "ES"], ["Madrid", "ES"]);
  await addOption(page, "Tren", "30", "2027-05-03");
  await addOption(page, "Autobús", "15", "2027-05-03", "14");
  await addConnection(page, ["Madrid", "ES"], ["Lisboa", "PT"]);
  await addOption(page, "Vuelo", "60", "2027-05-05");
  await addConnection(page, ["Lisboa", "PT"], ["Valencia", "ES"]);
  await addOption(page, "Regreso", "80", "2027-05-08");

  await expect(page.locator("#coverage")).toContainText("3/3");
  await page.getByRole("button", { name: /Comparador/ }).click();
  const rows = page.locator("#comparison tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Autobús / Vuelo / Regreso");
  await expect(rows.first()).toContainText("155,00");
});

test("editor gráfico: seleccionar, arrastrar y editar una opción con escalas y equipaje", async ({
  page,
}) => {
  await expect(page.locator(".node")).toHaveCount(8);
  await expect(page.locator(".edge")).toHaveCount(17);

  // El grafo completo no cabe al abrir: se encuadra para poder pulsar cualquier nodo.
  const center = () => page.getByRole("button", { name: "Centrar grafo" }).click();
  await center();

  // Teclado: seleccionar un nodo y crear una conexión con el modo visual.
  const node = (name) => page.locator(".node", { hasText: name });
  await node("Atocha").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#panel h2")).toHaveText("Atocha");
  await page.getByRole("button", { name: "+ Añadir conexión" }).click();
  const atocha = page.locator("#f-from option", { hasText: "Atocha" });
  await page.locator("#f-from").selectOption(await atocha.getAttribute("value"));
  const barajas = page.locator("#f-to option", { hasText: "Barajas T4" });
  await page.locator("#f-to").selectOption(await barajas.getAttribute("value"));
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.locator("#panel h2")).toHaveText("Atocha → Barajas T4");
  await expect(page.locator(".option-card")).toHaveCount(3);

  // Ninguna tarjeta se solapa con otra ni con un nodo.
  const overlapping = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll(".node, .edge-tag")].map((g) =>
      g.querySelector(".card").getBoundingClientRect(),
    );
    return boxes.filter((a, i) =>
      boxes
        .slice(i + 1)
        .some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
    ).length;
  });
  expect(overlapping).toBe(0);

  // Arrastrar guarda la posición, que se conserva tras cambiar de tema, vista y recargar.
  const stored = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("travel-planner-v1")).layout);
  await center();
  const before = await node("Casa").boundingBox();
  await page.mouse.move(before.x + 10, before.y + 5);
  await page.mouse.down();
  await page.mouse.move(before.x + 40, before.y + 45, { steps: 4 });
  await page.mouse.up();
  const moved = await stored();
  expect(Object.keys(moved)).toHaveLength(8);
  expect(Object.values(moved).filter((p) => p.manual)).toHaveLength(1);
  await expect(page.locator("#positions-status")).toBeVisible();
  await page.getByRole("button", { name: "Vista lista" }).click();
  await page.getByRole("button", { name: "Vista grafo" }).click();
  await page.locator("#theme").click();
  await page.setViewportSize({ width: 900, height: 700 });
  await page.reload();
  expect(await stored()).toEqual(moved);

  // Reorganizar pide confirmación y sustituye las posiciones manuales.
  await page.getByRole("button", { name: "Reorganizar grafo" }).click();
  await page.locator("#decision-cancel").click();
  await expect(page.locator("#decision")).toBeHidden();
  expect(await stored()).toEqual(moved);
  await page.getByRole("button", { name: "Reorganizar grafo" }).click();
  await page.locator("#decision-accept").click();
  await expect.poll(async () => Object.values(await stored()).some((p) => p.manual)).toBe(false);
  await center();

  await node("Barajas T4").click();
  await expect(page.locator("#panel h2")).toHaveText("Barajas T4");
  await page.locator('.edge[aria-label^="Barajas T4 → Incheon"]').focus();
  await page.keyboard.press("Enter");
  await page.locator("[data-action=edit-option]").first().click();
  const total = page.locator("#option-cost-total");
  await page.getByRole("button", { name: "Con escalas" }).click();
  await page.locator("#f-t0-stop-0-city").fill("Roma");
  await page.locator("#f-t0-stop-0-country").selectOption("IT");

  await page.getByRole("tab", { name: "Equipaje" }).click();
  await page.locator("#f-t0-bag-checked-added").fill("1");
  await page.locator("#f-t0-bag-checked-addedGroup").fill("1");
  await page.locator("#f-t0-bag-checked-extraPrice").fill("20");
  // Dos viajeros: 1 extra cada uno más 1 del grupo.
  await expect(page.locator("#bag-price-t0-bag-checked-")).toContainText("60,00");
  await page.getByRole("tab", { name: "Precio y condiciones" }).click();
  await expect(page.locator("#fee-t0")).toContainText("60,00");
  await page.locator("#f-term-changes").fill("Cambios con coste");
  await page.locator("[data-action=link-add]").click();
  await page.locator('input[name^="linkLabel-"]').last().fill("Equipaje");
  await page.locator(".link-row input[type=url]").last().fill("https://example.org/equipaje");
  const expected = await total.textContent();
  await save(page);
  const card = page.locator(".option-card.current");
  await expect(card.locator(".option-header strong")).toHaveText(expected);
  await expect(card).toContainText("Roma");
  await expect(card.getByRole("link", { name: "Equipaje ↗", exact: true })).toHaveAttribute(
    "href",
    "https://example.org/equipaje",
  );
  await page.click("#tab-compare");
  await expect(page.locator("tr[data-combo]")).toHaveCount(64);
  await page
    .locator("tr[data-combo]")
    .filter({ hasText: "Barajas T4" })
    .first()
    .locator("button")
    .click();
  await page.click("[data-action=choose-itinerary]");
  await expect(page.locator("#itinerary-view")).toContainText("Cambios con coste");
  const download = page.waitForEvent("download");
  await page.click("[data-action=export-pdf]");
  const pdf = await fs.readFile(await (await download).path());
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
});

test("persistencia, exportación, restablecimiento e importación", async ({ page }) => {
  await page.getByRole("button", { name: "Configurar" }).click();
  await page.locator("#f-title").fill("Viaje conservado");
  await save(page);
  await page.reload();
  await expect(page.locator("#trip-summary")).toContainText("Viaje conservado");

  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("travel-planner-v1")));
  const original = await stored();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    fileMenu(page, "Exportar JSON"),
  ]);
  const file = await download.path();
  expect(JSON.parse(await fs.readFile(file, "utf8"))).toEqual(original);

  await fileMenu(page, "Limpiar datos locales");
  await expect(page.locator(".node")).toHaveCount(0);
  await page.locator("#import-file").setInputFiles(file);
  await page.locator("#decision-accept").click();
  await expect(page.locator("#trip-summary")).toContainText("Viaje conservado");
  expect(await stored()).toEqual(original);
});

test("oferta de ida y vuelta: alta conjunta, indicador en el grafo y tooltip", async ({ page }) => {
  await page.goto("/");
  await fileMenu(page, "Limpiar datos locales");
  await addConnection(page, ["Madrid", "ES"], ["Tokio", "JP"]);
  await page.locator("#f-name").fill("Ida");
  await page.getByRole("tab", { name: "Precio y condiciones" }).click();
  await page.locator("#f-modality").selectOption("roundtrip");
  await page.locator("#f-returnOption").selectOption("__new__");
  await page.locator("#f-jointPrice").fill("900");
  await page.getByRole("button", { name: "Opción de regreso" }).click();
  await page.locator("#f-name").fill("Vuelta");
  await page.getByRole("tab", { name: "Precio y condiciones" }).click();
  await page.locator("#f-t0-basePrice").fill("500");
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.locator("#f-name").fill("Ida");
  await page.locator("#f-t0-basePrice").fill("450");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.locator(".offer-badge")).toHaveCount(2);
  await page.locator(".offer-badge").first().hover();
  await expect(page.locator("#tooltip")).toContainText("precio conjunto");
  await page.locator(".offer-badge").first().click();
  await expect(page.locator("#panel h2")).toHaveText("Ida + Vuelta");
});

test("grafo: zoom semántico, doble clic y arrastre desde el punto de conexión", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Centrar grafo" }).click();
  const detail = () => page.locator("#graph").getAttribute("data-detail");
  await page.locator("#zoom-out").click();
  await page.locator("#zoom-out").click();
  await page.locator("#zoom-out").click();
  expect(await detail()).toBe("overview");
  await expect(page.locator(".node .card-row").first()).toBeHidden();
  for (let i = 0; i < 14; i++) await page.locator("#zoom-in").click();
  expect(await detail()).toBe("detail");
  await page.getByRole("button", { name: "Centrar grafo" }).click();

  // Doble clic: edita la ubicación.
  await page.locator(".node", { hasText: "Atocha" }).dblclick();
  await expect(page.locator("#dialog-title")).toHaveText("Editar ubicación");
  await page.keyboard.press("Escape");

  // Arrastrar a una zona vacía crea la ubicación y abre la conexión; Escape cancela antes.
  const handle = page.locator(".node", { hasText: "Atocha" }).locator(".node-handle");
  const box = await page.locator(".node", { hasText: "Atocha" }).boundingBox();
  await page.locator(".node", { hasText: "Atocha" }).hover();
  const h = await handle.boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + 5, h.y + 120, { steps: 4 });
  await expect(page.locator(".link-preview")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".link-preview")).toHaveCount(0);
  await page.mouse.up();
  await expect(page.locator("#dialog")).toBeHidden();
  expect(box).toBeTruthy();

  await page.locator(".node", { hasText: "Atocha" }).hover();
  const h2 = await handle.boundingBox();
  await page.mouse.move(h2.x + h2.width / 2, h2.y + h2.height / 2);
  await page.mouse.down();
  await page.mouse.move(h2.x + 5, h2.y + 140, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator("#dialog-title")).toHaveText("Nueva ubicación");
});
