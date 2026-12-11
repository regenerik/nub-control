import { build } from "esbuild";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
const result = await build({
  entryPoints: ["tools/crypto-entry.js"],
  bundle: true,
  platform: "browser",
  format: "iife",
  globalName: "NubCrypto",
  target: "es2020",
  minify: true,
  write: false,
  plugins: [
    {
      name: "apps-script",
      setup(b) {
        b.onResolve({ filter: /^crypto$/ }, () => ({
          path: "crypto",
          namespace: "unused",
        }));
        b.onLoad({ filter: /.*/, namespace: "unused" }, () => ({
          contents: "export default {}",
        }));
      },
    },
  ],
});
const licenses = await Promise.all(
  ["bcryptjs", "@noble/hashes", "@noble/curves", "@noble/ciphers"].map(
    async (name) =>
      name +
      "\n" +
      (await readFile("node_modules/" + name + "/LICENSE", "utf8")),
  ),
);
await writeFile(
  "backend/Crypto.gs",
  "/* " +
    licenses.join("\n").replaceAll("*/", "* /") +
    " */\n" +
    "var NubCrypto=(function(){const setTimeout=()=>{throw Error('Solo se admite bcrypt sincrónico')};const TextEncoder=class{encode(s){return Uint8Array.from(Utilities.newBlob(s).getBytes())}};\n" +
    result.outputFiles[0].text +
    "\nreturn NubCrypto;})();\n",
);
await mkdir("instalacion", { recursive: true });
const files = (await readdir("backend"))
  .filter((n) => n.endsWith(".gs"))
  .sort();
await writeFile(
  "instalacion/Code.gs",
  (await Promise.all(files.map((n) => readFile("backend/" + n, "utf8")))).join(
    "\n",
  ),
);
