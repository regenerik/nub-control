const { test, expect } = require("@playwright/test"),
  { fixture } = require("../fixture.cjs");
test("Ingreso registrado desde recepción alimenta el panel y el historial", async ({
  page,
}) => {
  const { c, db } = fixture();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => sessionStorage.setItem("nub.session", "r"));
  await page.route("https://api.example.test/test", async (route) => {
    let json;
    try {
      json = {
        ok: true,
        data: c.dispatch_(db, JSON.parse(route.request().postData())),
      };
    } catch (e) {
      json = { ok: false, error: e.message };
    }
    await route.fulfill({ json });
  });
  await page.goto("/");
  await page.getByLabel("Período").fill("2026-12");
  await page
    .getByRole("button", { name: "Registrar control", exact: true })
    .click();
  await page.getByLabel("Hora real de llegada").fill("10:00");
  await page
    .getByRole("combobox", { name: "Resultado", exact: true })
    .selectOption("Cumple");
  await page.getByRole("button", { name: "Guardar control" }).click();
  await expect(page.getByRole("status")).toContainText("Cambio guardado");
  expect(db.list("report")).toHaveLength(1);
  await page.getByRole("button", { name: "Historial", exact: true }).click();
  await expect(page.locator("summary")).toContainText("Positivo");
  await page.getByRole("button", { name: "Resumen", exact: true }).click();
  await expect(
    page.getByText("1 / 1 favorables", { exact: false }),
  ).toBeVisible();
});
