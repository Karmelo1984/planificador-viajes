/* Tres recorridos completos. Los casos límite se cubren en las pruebas unitarias. */
import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  // Reloj fijo: las fechas de los recorridos no caducan.
  await page.clock.setFixedTime(new Date("2026-12-20T12:00:00Z"));
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/");
});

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

async function addConnection(page, [from, fromCountry], [to, toCountry]) {
  await page.getByRole("button", { name: "+ Añadir conexión" }).click();
  await page.locator("#f-origin").fill(from);
  await page.locator("#f-originCountry").selectOption(fromCountry);
  await page.locator("#f-destination").fill(to);
  await page.locator("#f-destinationCountry").selectOption(toCountry);
  await save(page);
}

async function addOption(page, name, price, day, arrivalHour = "12") {
  await page.getByRole("button", { name: "+ Nueva opción" }).click();
  await page.locator("#f-name").fill(name);
  await pickDateTime(page, "t0-depart", "mayo de 2027", day, "08");
  await pickDateTime(page, "t0-arrive", "mayo de 2027", day, arrivalHour);
  await page.getByRole("tab", { name: "Precio y condiciones" }).click();
  await page.locator("#f-t0-basePrice").fill(price);
  await save(page);
}

test("viaje multidestino de ida y vuelta con conexiones alternativas", async ({ page }) => {
  await page.getByRole("button", { name: /Reiniciar/ }).click();
  await page.getByRole("button", { name: "Configurar viaje" }).click();
  await page.locator("#f-title").fill("Iberia");
  const stops = [
    ["r0", "Valencia", "ES"],
    ["r1", "Madrid", "ES"],
    ["r2", "Lisboa", "PT"],
  ];
  await page.getByRole("button", { name: "+ Añadir destino obligatorio" }).click();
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

  await expect(page.locator("#coverage")).toContainText("3 de 3 tramos cubiertos");
  await page.getByRole("button", { name: /Comparar viajes/ }).click();
  const rows = page.locator("#comparison tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Autobús / Vuelo / Regreso");
  await expect(rows.first()).toContainText("155,00");
});

test("opción con escalas y equipaje extra individual y grupal", async ({ page }) => {
  await page.locator("[data-action=edit-option]").first().click();
  const total = page.locator("#option-cost-total");
  await page.getByRole("tab", { name: "Precio y condiciones" }).click();
  await page.locator("#f-t0-basePrice").fill("100");

  await page.getByRole("tab", { name: "Transporte y horarios" }).click();
  await page.getByRole("button", { name: "+ Añadir escala" }).click();
  await page.locator("#f-t0-stop-1-city").fill("Roma");
  await page.locator("#f-t0-stop-1-country").selectOption("IT");

  await page.getByRole("tab", { name: "Equipaje" }).click();
  await page.locator("#f-t0-bag-checked-added").fill("1");
  await page.locator("#f-t0-bag-checked-addedGroup").fill("1");
  await page.locator("#f-t0-bag-checked-extraPrice").fill("20");
  // Dos viajeros: 1 extra cada uno más 1 del grupo.
  await expect(page.locator("#bag-price-t0-bag-checked-")).toContainText("60,00");
  await page.getByRole("tab", { name: "Precio y condiciones" }).click();
  await expect(page.locator("#fee-t0")).toContainText("60,00");
  const expected = await total.textContent();
  await save(page);
  await expect(page.locator(".option-card").first().locator(".option-header strong")).toHaveText(
    expected,
  );
  await expect(page.locator(".option-card").first()).toContainText("Estambul, Roma");
});

test("persistencia, exportación, restablecimiento e importación", async ({ page }) => {
  await page.getByRole("button", { name: "Configurar viaje" }).click();
  await page.locator("#f-title").fill("Viaje conservado");
  await save(page);
  await page.reload();
  await expect(page.locator("#trip-name")).toHaveText("Viaje conservado");

  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("travel-planner-v1")));
  const original = await stored();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar JSON" }).click(),
  ]);
  const file = await download.path();
  expect(JSON.parse(await fs.readFile(file, "utf8"))).toEqual(original);

  await page.getByRole("button", { name: /Reiniciar/ }).click();
  await expect(page.locator("#stages")).toBeEmpty();
  await page.locator("#import-file").setInputFiles(file);
  await expect(page.locator("#trip-name")).toHaveText("Viaje conservado");
  expect(await stored()).toEqual(original);
});
