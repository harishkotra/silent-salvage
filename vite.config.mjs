import { defineConfig } from "vite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
const dir = resolve("node_modules/@zama-fhe/relayer-sdk/bundle");
const assets = [
  "relayer-sdk-js.js",
  "workerHelpers.js",
  "tfhe_bg.wasm",
  "kms_lib_bg.wasm",
];
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};
export default defineConfig({
  server: { headers },
  preview: { headers },
  plugins: [
    {
      name: "local-zama-runtime",
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const name = (req.url || "").slice(1).split("?")[0];
          const file = name.replace(/^zama\//, "");
          if (!assets.includes(file)) return next();
          try {
            for (const [key, value] of Object.entries(headers))
              res.setHeader(key, value);
            res.setHeader(
              "Content-Type",
              file.endsWith(".wasm") ? "application/wasm" : "text/javascript",
            );
            res.end(await readFile(resolve(dir, file)));
          } catch (e) {
            next(e);
          }
        });
      },
      async generateBundle() {
        for (const name of assets)
          this.emitFile({
            type: "asset",
            fileName: (name === "relayer-sdk-js.js" ? "zama/" : "") + name,
            source: await readFile(resolve(dir, name)),
          });
      },
    },
  ],
});
