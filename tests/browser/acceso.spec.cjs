const { test, expect } = require("@playwright/test");
const { fixture } = require("../fixture.cjs");
test("Ingreso por usuario y contraseña desde el formulario publicado", async ({
  page,
}) => {
  const { db, c, call } = fixture();
  call("a", "user", {
    id: "b",
    username: "bruno",
    password: "clave de prueba",
    name: "Bruno",
    role: "Barbero",
    active: true,
  });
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
  await page.getByLabel("Usuario", { exact: true }).fill("bruno");
  await page.getByLabel("Contraseña", { exact: true }).fill("incorrecta");
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Usuario o contraseña incorrectos",
  );
  await page.getByLabel("Contraseña", { exact: true }).fill("clave de prueba");
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Resumen", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveValue("");
});
