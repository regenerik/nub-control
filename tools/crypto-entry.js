import { hashSync, compareSync, encodeBase64 } from "bcryptjs";
import { p256 } from "@noble/curves/p256";
import { sha256 } from "@noble/hashes/sha256";
import { hkdf } from "@noble/hashes/hkdf";
import { concatBytes } from "@noble/hashes/utils";
import { gcm } from "@noble/ciphers/aes";
export function passwordHash(password, salt) {
  return hashSync(password, "$2b$10$" + encodeBase64(salt, 16));
}
export { compareSync as passwordMatches };
export const publicKey = (secret) => p256.getPublicKey(secret, false);
export const sign = (bytes, secret) =>
  p256.sign(sha256(bytes), secret).toCompactRawBytes();
const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
// RFC 8291, sections 3.4 and 4. Single final record, no optional padding.
export function encryptPush(message, recipient, auth, secret, salt) {
  const sender = publicKey(secret),
    shared = p256.getSharedSecret(secret, recipient, false).slice(1, 33);
  const material = hkdf(
    sha256,
    shared,
    auth,
    concatBytes(ascii("WebPush: info\0"), recipient, sender),
    32,
  );
  const derive = (name, n) =>
    hkdf(sha256, material, salt, ascii("Content-Encoding: " + name + "\0"), n);
  const encrypted = gcm(derive("aes128gcm", 16), derive("nonce", 12)).encrypt(
    concatBytes(message, Uint8Array.of(2)),
  );
  return concatBytes(salt, Uint8Array.of(0, 0, 16, 0, 65), sender, encrypted);
}
