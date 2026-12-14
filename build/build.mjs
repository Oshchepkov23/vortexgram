import { build } from "esbuild";
import { polyfillNode } from "esbuild-plugin-polyfill-node";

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
  plugins: [polyfillNode({ globals: { buffer: true, process: true }, polyfills: { fs: "empty", net: "empty", tls: "empty", dns: "empty", child_process: "empty", crypto: "empty" } })],
  logLevel: "info",
});
