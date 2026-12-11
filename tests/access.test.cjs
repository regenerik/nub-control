const test = require("node:test"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const { fixture } = require("./fixture.cjs");
test("Verificación de la contraseña y privacidad de la auditoría", () => {
  const { db, c, call } = fixture();
  for (const [id, name] of [
    ["b", "bruno"],
    ["c", "carla"],
  ])
    call("a", "user", {
      id,
      username: name,
      password: "prueba local 123",
      name,
      active: true,
      role: "Barbero",
    });
  const saved = db.get("credential", "b");
  assert.notEqual(saved.hash, db.get("credential", "c").hash);
  const month = "2026-12";
  db.rows.push([
    "credential",
    "b",
    month + "-01",
    "a",
    "Administrador",
    "user",
    '""',
    JSON.stringify(saved),
  ]);
  const view = JSON.stringify(call("a", "view", { month }));
  assert.ok(!view.includes(saved.hash) && !view.includes("prueba local 123"));
  call("a", "user", {
    id: "b",
    username: "bruno",
    name: "Bruno",
    role: "Barbero",
    active: true,
    password: "",
  });
  assert.ok(
    c.login_(db, { username: "bruno", password: "prueba local 123" }).token,
  );
  call("a", "user", {
    id: "b",
    username: "bruno",
    name: "Bruno",
    role: "Barbero",
    active: false,
    password: "",
  });
  assert.throws(
    () => c.login_(db, { username: "bruno", password: "prueba local 123" }),
    /incorrectos/,
  );
});
test("Migración de administrador anterior conserva identidad y sesiones antiguas vencen", () => {
  const { c, db } = fixture();
  // El almacén de prueba de esta instalación anterior contiene usuarios sin credenciales locales.
  const get = db.get;
  let migrated = false;
  db.get = (kind, id) =>
    kind === "credential" && !migrated ? undefined : get(kind, id);
  db.put("user", "a", {
    id: "a",
    name: "Dueño",
    email: "dueño@example.com",
    active: true,
    role: "Administrador",
    version: 1,
  });
  c.prop_ = (k) => (k === "INITIAL_ADMIN_PASSWORD" ? "clave migrada" : null);
  c.initializeAccess_(db);
  migrated = true;
  assert.equal(db.get("user", "a").username, "admin");
  assert.equal(db.get("user", "a").version, 2);
  assert.ok(
    c.login_(db, { username: "admin", password: "clave migrada" }).token,
  );
  assert.throws(() => c.authenticated_(db, "a"), /expirada/);
});
test("El aviso se descifra con la clave del dispositivo y la firma VAPID es verificable", () => {
  const { c } = fixture();
  const subscriber = crypto.createECDH("prime256v1");
  const clientPub = subscriber.generateKeys();
  const auth = crypto.randomBytes(16);
  const sub = {
    endpoint: "https://fcm.googleapis.com/wp/example",
    keys: {
      p256dh: clientPub.toString("base64url"),
      auth: auth.toString("base64url"),
    },
  };
  c.ScriptApp = {
    getService: () => ({
      getUrl: () => "https://script.google.com/macros/s/test/exec",
    }),
  };
  let request;
  c.UrlFetchApp = {
    fetch: (url, o) => {
      request = o;
      return { getResponseCode: () => 201 };
    },
  };
  assert.equal(c.sendPush_(c.subscription_(sub), { id: "slot-test" }), 201);
  assert.equal(request.followRedirects, false);
  const [, jwt, pub64] = request.headers.Authorization.match(
      /^vapid t=(.+), k=(.+)$/,
    ),
    [header, claims, signature] = jwt.split(".");
  const pub = Buffer.from(pub64, "base64url");
  const key = crypto.createPublicKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: pub.subarray(1, 33).toString("base64url"),
      y: pub.subarray(33).toString("base64url"),
    },
    format: "jwk",
  });
  assert.ok(
    crypto.verify(
      "sha256",
      Buffer.from(header + "." + claims),
      { key, dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "base64url"),
    ),
  );
  const packet = Buffer.from(request.payload),
    sender = packet.subarray(21, 86),
    salt = packet.subarray(0, 16);
  const derive = (ikm, salt, info, n) =>
    Buffer.from(crypto.hkdfSync("sha256", ikm, salt, info, n));
  const material = derive(
    subscriber.computeSecret(sender),
    auth,
    Buffer.concat([Buffer.from("WebPush: info\0"), clientPub, sender]),
    32,
  );
  const decipher = crypto.createDecipheriv(
    "aes-128-gcm",
    derive(material, salt, "Content-Encoding: aes128gcm\0", 16),
    derive(material, salt, "Content-Encoding: nonce\0", 12),
  );
  decipher.setAuthTag(packet.subarray(-16));
  const clear = Buffer.concat([
    decipher.update(packet.subarray(86, -16)),
    decipher.final(),
  ]);
  assert.equal(JSON.parse(clear.subarray(0, -1)).data.slot, "slot-test");
});
