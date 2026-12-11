function b64_(bytes) {
  return Utilities.base64EncodeWebSafe(
    Array.from(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)),
  ).replace(/=+$/, "");
}
function decode64_(s) {
  return Uint8Array.from(
    Utilities.base64DecodeWebSafe(s + "=".repeat((4 - (s.length % 4)) % 4)),
  );
}
function pushKeys_() {
  let stored = prop_("PUSH_PRIVATE_KEY");
  if (!stored) {
    stored = b64_(entropy_());
    PropertiesService.getScriptProperties().setProperty(
      "PUSH_PRIVATE_KEY",
      stored,
    );
  }
  const secret = decode64_(stored);
  return { secret, pub: b64_(NubCrypto.publicKey(secret)) };
}
function subscription_(p) {
  const endpoint = txt_(p?.endpoint, 2048);
  const allowed =
    /^https:\/\/(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)\/[a-zA-Z0-9._~%:/?&=+-]+$/;
  ensure_(allowed.test(endpoint), "Proveedor de avisos no compatible");
  const { p256dh, auth } = p.keys || {};
  ensure_(
    /^[\w-]{87}$/.test(p256dh) &&
      /^[\w-]{22}$/.test(auth) &&
      decode64_(p256dh)[0] === 4,
    "Suscripción inválida",
  );
  return { endpoint, keys: { p256dh, auth } };
}
function sendPush_(sub, slot) {
  const { secret, pub } = pushKeys_(),
    origin = sub.endpoint.split("/").slice(0, 3).join("/");
  const bytes = (s) => Uint8Array.from(Utilities.newBlob(s).getBytes());
  const token = [
    { alg: "ES256", typ: "JWT" },
    {
      aud: origin,
      exp: Math.floor(Date.now() / 1000) + 3600,
      sub: ScriptApp.getService().getUrl(),
    },
  ]
    .map((x) => b64_(bytes(JSON.stringify(x))))
    .join(".");
  const signed = token + "." + b64_(NubCrypto.sign(bytes(token), secret));
  const message = JSON.stringify({
    data: {
      slot: slot.id,
      title: "NUB Control",
      body: slot.id==="prueba"?"Este es un aviso de prueba de NUB Control.":"Hay un control pendiente. Abrí la agenda para ver el detalle.",
    },
  });
  const encrypted = NubCrypto.encryptPush(
    bytes(message),
    decode64_(sub.keys.p256dh),
    decode64_(sub.keys.auth),
    entropy_(),
    entropy_().slice(0, 16),
  );
  return UrlFetchApp.fetch(sub.endpoint, {
    method: "post",
    followRedirects: false,
    muteHttpExceptions: true,
    contentType: "application/octet-stream",
    payload: Array.from(
      new Int8Array(
        encrypted.buffer,
        encrypted.byteOffset,
        encrypted.byteLength,
      ),
    ),
    headers: {
      Authorization: "vapid t=" + signed + ", k=" + pub,
      TTL: "300",
      "Content-Encoding": "aes128gcm",
    },
  }).getResponseCode();
}
