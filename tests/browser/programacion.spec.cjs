const { test, expect } = require("@playwright/test"),
  { fixture } = require("../fixture.cjs");
test("Administración crea y edita una programación semanal y ajusta el mínimo de limpieza", async ({
  page,
}) => {
  const { c, db } = fixture();
  await page.addInitScript(() => sessionStorage.setItem("nub.session", "a"));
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
    .getByRole("button", { name: "Administración", exact: true })
    .click();
  await page.getByRole("button", { name: "Programación", exact: true }).click();
  await page.getByRole("button", { name: "Nueva programación" }).click();
  await page.getByLabel("Cuándo hacer los controles").selectOption("week");
  await page.getByLabel("Controles por semana").fill("3");
  await expect(page.getByText("Motivo del cambio")).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar programación" }).click();
  await expect(
    page.getByText("3 controles por semana", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await page.getByLabel("Controles por semana").fill("4");
  await page.getByLabel("Motivo del cambio").fill("Nuevo ritmo semanal");
  await page.getByRole("button", { name: "Guardar programación" }).click();
  await expect(
    page.getByText("4 controles por semana", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Mínimo mensual por barbero").fill("6");
  await page.getByRole("button", { name: "Guardar mínimo" }).click();
  await expect.poll(() => c.rules_(db, "2026-12").cleanMinimum).toBe(6);
  await page.getByRole("button", { name: "Reglas", exact: true }).click();
  await expect(page.getByLabel("Aplicar a partir de")).toHaveValue("2026-12");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Comisión inicial (%)").fill("33");
  await page
    .getByLabel("Motivo para la auditoría")
    .fill("Actualización de diciembre");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect.poll(() => c.rules_(db, "2026-12").base).toBe(33);
  expect(c.rules_(db, "2026-12").cleanMinimum).toBe(6);
});
