import { build } from "esbuild";
import { polyfillNode } from "esbuild-plugin-polyfill-node";
import path from "node:path";

// GramJS в браузере должен брать свою криптографию (telegram/crypto/crypto.js), а не node:crypto
const gramBrowser = {
  name: "gram-browser",
  setup(b) {
    b.onResolve({ filter: /^\.\/CryptoFile$/ }, () => ({ path: "gram-crypto-file", namespace: "gram" }));
    b.onLoad({ filter: /.*/, namespace: "gram" }, () => ({
      contents: 'const c = require("telegram/crypto/crypto"); module.exports = { __esModule: true, default: c };',
      resolveDir: process.cwd(), loader: "js",
    }));
  },
};

await build({
  entryPoints: ["build/entry.js"],
  outfile: "vendor/telegram.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["safari15", "chrome100"],
  minify: true,
  legalComments: "none",
  define: { global: "globalThis" },
  plugins: [gramBrowser, polyfillNode({ globals: { buffer: true, process: true }, polyfills: { fs: "empty", net: "empty", tls: "empty", dns: "empty", child_process: "empty"} })],
  logLevel: "info",
});
