function normalizedUser_(value) {
  const name = String(value || "")
    .trim()
    .toLowerCase();
  ensure_(
    /^[a-z0-9][a-z0-9._@+-]{1,253}$/.test(name),
    "Usá un usuario de 2 a 254 caracteres con letras, números, punto o guion.",
  );
  return name;
}
function loginName_(user) {
  return String(user.username || user.email || "")
    .trim()
    .toLowerCase();
}
function entropy_() {
  return Uint8Array.from(
    Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      uid_() + uid_() + uid_(),
    ),
  );
}
function savePassword_(db, id, password) {
  ensure_(
    typeof password === "string" &&
      password.length >= 10 &&
      Utilities.newBlob(password).getBytes().length <= 72,
    "La contraseña debe tener al menos 10 caracteres y hasta 72 bytes.",
  );
  db.put("credential", id, {
    hash: NubCrypto.passwordHash(password, entropy_().slice(0, 16)),
  });
}
function initializeAccess_(db) {
  const users = db.list("user");
  if (
    users.some(
      (u) =>
        u.active && u.role === "Administrador" && db.get("credential", u.id),
    )
  )
    return;
  const username = normalizedUser_(prop_("INITIAL_ADMIN_USER") || "admin");
  const admins = users.filter((u) => u.role === "Administrador" && u.active);
  const admin =
    admins.find((u) => loginName_(u) === username) ||
    (admins.length === 1 ? admins[0] : null);
  ensure_(
    !users.length || admin,
    "Indicá el usuario de un administrador activo en INITIAL_ADMIN_USER.",
  );
  ensure_(
    !users.some((u) => u.id !== admin?.id && loginName_(u) === username),
    "Usuario en uso",
  );
  const id = admin?.id || uid_();
  savePassword_(db, id, prop_("INITIAL_ADMIN_PASSWORD"));
  db.put("user", id, {
    ...admin,
    name: admin?.name || "Administrador principal",
    username,
    role: "Administrador",
    active: true,
    version: (admin?.version || 0) + 1,
  });
}
function login_(db, input) {
  const cache = CacheService.getScriptCache(),
    username = String(input?.username || "")
      .trim()
      .toLowerCase(),
    password = input?.password;
  const denied = "Usuario o contraseña incorrectos.";
  ensure_(
    username.length <= 254 &&
      typeof password === "string" &&
      password.length <= 72 &&
      Utilities.newBlob(password).getBytes().length <= 72,
    denied,
  );
  const key = "attempt/" + digest_(username),
    count = Number(cache.get(key) || 0),
    all = Number(cache.get("login-window") || 0);
  ensure_(
    count < 5 && all < 60,
    "Demasiados intentos. Esperá unos minutos para volver a ingresar.",
  );
  cache.put("login-window", String(all + 1), 60);
  cache.put(key, String(count + 1), 600);
  const user = db.list("user").find((u) => loginName_(u) === username),
    saved = user && db.get("credential", user.id);
  const matches = NubCrypto.passwordMatches(
    password,
    saved?.hash ||
      "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy",
  );
  ensure_(matches && saved && user.active, denied);
  cache.remove(key);
  db.actor = user;
  db.action = "Inicio de sesión";
  const token = uid_() + uid_();
  db.put("session", digest_(token), {
    user: user.id,
    version: user.version,
    expires: Date.now() + 8 * 3600000,
  });
  return { token, user: publicUser_(user) };
}

// Recuperación privada desde el editor para el propietario de la hoja.
function resetAdminPassword_() {
  return locked_(() => {
    const db = db_(),
      name = normalizedUser_(prop_("INITIAL_ADMIN_USER") || "admin");
    const user = db
      .list("user")
      .find(
        (u) => loginName_(u) === name && u.active && u.role === "Administrador",
      );
    ensure_(user, "Elegí un administrador activo en INITIAL_ADMIN_USER.");
    db.action = "Restablecimiento de contraseña";
    db.reason = "Recuperación desde el editor";
    savePassword_(db, user.id, prop_("INITIAL_ADMIN_PASSWORD"));
    db.put("user", user.id, { ...user, version: user.version + 1 });
    db.commit();
    PropertiesService.getScriptProperties().deleteProperty(
      "INITIAL_ADMIN_PASSWORD",
    );
  });
}
