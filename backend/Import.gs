/** Migración optativa desde paneles exportados. Solo se ejecuta en el editor. */
function importPanels_() {
  return locked_(() => {
    const db = db_(),
      rows = JSON.parse(prop_("IMPORT_PANELS") || "[]");
    ensure_(
      Array.isArray(rows) && rows.length > 0,
      "Configurá IMPORT_PANELS con los registros revisados",
    );
    db.action = "Importación de facturación";
    db.reason = "Panel individual original";
    for (const row of rows) {
      const month = month_(row.month),
        user = db
          .list("user")
          .find(
            (u) =>
              loginName_(u) === normalizedUser_(row.username || row.email) &&
              u.role === "Barbero",
          );
      ensure_(user, "Creá primero la cuenta de cada barbero");
      ensure_(
        Number.isFinite(row.revenue) && row.revenue >= 0,
        "Facturación inválida",
      );
      const key = user.id + "/" + month;
      if (db.get("import", key)) continue;
      open_(db, user.id, month);
      const previous = plan_(db, user.id, month);
      ensure_(previous.revenue == null, "Ya existe facturación en el período");
      db.put("plan", key, { days: previous.days, revenue: row.revenue });
      db.put("import", key, { month, barber: user.id });
    }
    db.commit();
  });
}
