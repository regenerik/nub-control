const fs = require("node:fs"),
  vm = require("node:vm"),
  crypto = require("node:crypto");
const src = [
  "Crypto",
  "Access",
  "Push",
  "Rules",
  "Store",
  "Operations",
  "Schedule",
  "Images",
  "Import",
]
  .map((name) => fs.readFileSync("backend/" + name + ".gs", "utf8"))
  .join("\n");
function fixture() {
  const cache = new Map(),
    props = new Map();
  const context = vm.createContext({
    console,
    PropertiesService: {
      getScriptProperties: () => ({
        setProperty: (k, v) => props.set(k, v),
        deleteProperty: (k) => props.delete(k),
      }),
    },
    Utilities: {
      getUuid: crypto.randomUUID,
      DigestAlgorithm: { SHA_256: "sha256" },
      computeDigest: (alg, s) =>
        Array.from(crypto.createHash(alg).update(s).digest()),
      newBlob: (s) => ({ getBytes: () => Array.from(Buffer.from(s)) }),
      base64EncodeWebSafe: (b) => Buffer.from(b).toString("base64url"),
      base64DecodeWebSafe: (s) => Array.from(Buffer.from(s, "base64url")),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => cache.get(k),
        put: (k, v) => cache.set(k, v),
        remove: (k) => cache.delete(k),
      }),
    },
  });
  vm.runInContext(
    src +
      "\nthis.rules=DEFAULTS;this.clean=CLEAN;this.services=SERVICES;this.nowLocal_=()=>'2026-12-11T10:15';this.digest_=x=>'hash'+x;this.prop_=()=>'';",
    context,
  );
  const tables = new Map(),
    db = {
      rows: [],
      list: (k) => [...(tables.get(k)?.values() || [])],
      get: (k, id) => tables.get(k)?.get(id),
      put(k, id, data) {
        if (!tables.has(k)) tables.set(k, new Map());
        const obj = { ...data, id };
        tables.get(k).set(id, obj);
        return obj;
      },
    };
  db.put("rule", "2000-01", { rules: context.rules });
  for (const [id, role] of [
    ["a", "Administrador"],
    ["r", "Recepcionista"],
    ["r2", "Recepcionista"],
    ["b", "Barbero"],
    ["c", "Barbero"],
  ]) {
    db.put("user", id, {
      active: true,
      role,
      name: id,
      username: id + "-local",
      email: id + "@example.com",
      version: 1,
    });
    db.put("credential", id, { hash: "unset" });
    db.put("session", "hash" + id, {
      user: id,
      version: 1,
      expires: Date.now() + 100000,
    });
  }
  const call = (token, action, data = {}) =>
    context.dispatch_(db, {
      token,
      action,
      data: { reason: "Prueba", ...data },
    });
  return { c: context, db, call };
}

module.exports = { fixture };
