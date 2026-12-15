const { test, expect } = require("@playwright/test");
for (const role of ["Barbero", "Recepcionista", "Administrador"]) {
  test(role + " · navegación, filtros y ancho móvil", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() =>
      sessionStorage.setItem("nub.session", "fixture"),
    );
    const user = {
        id: role === "Barbero" ? "b" : "staff",
        name: "Usuario de prueba",
        role,
        active: true,
      },
      result = {
        id: "b",
        name: "Barbero de prueba",
        active: true,
        rate: 32,
        base: 32,
        maximum: 40,
        ceiling: 40,
        stats: [],
        trend: [],
        closed: false,
        covered: false,
        prior: null,
        payout: null,
        photo: "",
        plan: { days: null, revenue: null },
      };
    const d = {
      user,
      results: [result],
      now: "2026-12-11T10:00",
      reports: [],
      slots: [],
      types: [],
      schedules: [],
      absences: [],
      images: [],
      audit: [],
      rules: { custom: [] },
      clean: [],
      services: [],
      levels: [32],
      users: [user],
    };
    let detailRequests=0;
    await page.route("https://api.example.test/test", (route) => {
      const action=route.request().postDataJSON().action;
      if(action==='barberHistory') return route.fulfill({json:{ok:true,data:[{month:'2026-11',closed:true,revenue:100000,rate:35,payout:35000},{month:'2026-10',closed:true,revenue:50000,rate:32,payout:16000}]}});
      if(action==='barberHistoryDetails'){detailRequests++;return route.fulfill({json:{ok:true,data:[{id:'control',date:'2026-11-04',time:'12:00',type:'Servicios',answers:{estado:'En horario'},score:[1,1],notes:''}]}});}
      return route.fulfill({ json: { ok: true, data: d } });
    });
    await page.goto("/");
    if (role === "Barbero") {
      await expect(page.locator('.barber-hero')).toBeVisible();
      await expect(page.getByText('Desempeño mensual')).toBeHidden();
    } else {
      await expect(page.getByRole("heading", {
        name: role === "Recepcionista" ? "Controles" : "Resumen",
        exact: true,
      })).toBeVisible();
    }
    if (role === "Barbero") {
      await expect(page.getByText("Nivel 1 de 9")).toBeVisible();
      await expect(page.getByText("Tu ganancia por servicios hasta ahora")).toBeVisible();
      await expect(page.getByText("Comisión alcanzada hasta ahora")).toBeVisible();
      await expect(page.locator('.barber-hero').getByLabel('Período')).toBeVisible();
      await page.setViewportSize({ width: 320, height: 700 });
      const positions = await page.locator('.barber-hero').evaluate(el => {
        const photo = el.querySelector('.avatar').getBoundingClientRect();
        const rate = el.querySelector('.rate').getBoundingClientRect();
        const level = [...el.querySelectorAll('small')].find(x => x.textContent.includes('Nivel')).getBoundingClientRect();
        const payout = el.querySelector('.barber-payout').getBoundingClientRect();
        return { photoRight: photo.right, photoBottom: photo.bottom, levelBottom: level.bottom, payoutTop: payout.top, rateLeft: rate.left, width: document.documentElement.scrollWidth, viewport: innerWidth };
      });
      expect(positions.photoRight).toBeLessThanOrEqual(positions.rateLeft);
      expect(positions.photoBottom).toBeGreaterThanOrEqual(positions.levelBottom);
      expect(positions.payoutTop).toBeGreaterThanOrEqual(positions.photoBottom);
      expect(positions.width).toBeLessThanOrEqual(positions.viewport);
      await page.setViewportSize({ width: 390, height: 844 });
    }
    if (role !== "Recepcionista") await page.getByRole('button', {name:'Menú', exact:true}).click();
    await page.getByRole("button", { name: "Historial", exact: true }).click();
    if (role === "Barbero") {
      await expect(page.getByText('noviembre de 2026')).toBeVisible();
      expect(detailRequests).toBe(0);
      await expect(page.getByRole('button',{name:'Exportar CSV'})).toHaveCount(0);
      await page.getByRole('button',{name:/noviembre de 2026/i}).click();
      await expect(page.getByText('Servicio en horario')).toBeVisible();
      expect(detailRequests).toBe(1);
      await page.getByRole('button',{name:/noviembre de 2026/i}).click();
      await page.getByRole('button',{name:/noviembre de 2026/i}).click();
      expect(detailRequests).toBe(1);
      await expect(
        page.getByRole("button", { name: "Administración", exact: true }),
      ).toHaveCount(0);
    } else {
      await expect(page.getByText("No hay controles para estos filtros.")).toBeVisible();
      if (role === "Administrador") await page.getByRole('button', {name:'Menú', exact:true}).click();
      await page.getByRole("button", { name: "Controles", exact: true }).click();
      await page
        .getByRole("button", { name: "Registrar control", exact: true })
        .click();
      await expect(page.getByLabel("Hora real de llegada")).toBeVisible();
    }
    if (role === "Administrador") {
      await page.getByRole('button', {name:'Menú', exact:true}).click();
      await page
        .getByRole("button", { name: "Administración", exact: true })
        .click();
      await expect(page.getByLabel("Usuario de acceso")).toBeVisible();
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (role !== "Recepcionista") await page.getByRole('button', {name:'Menú', exact:true}).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(
      page.getByRole("heading", { name: "Ingresá a tu panel." }),
    ).toBeVisible();
  });
}
test("Error temporal legible y reintento", async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("nub.session", "fixture"),
  );
  await page.route("https://api.example.test/test", (r) =>
    r.fulfill({ status: 503, body: "Temporal" }),
  );
  await page.goto("/");
  await expect(page.getByRole("status")).toContainText("503");
  await expect(
    page.getByRole("button", { name: "Volver a intentar" }),
  ).toBeVisible();
});
