import { createRequire } from "node:module";
import { cpSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const require = createRequire(import.meta.url);
const root = dirname(require.resolve("pdfjs-dist/package.json"));
const destination = new URL("../public/pdfjs/", import.meta.url);
mkdirSync(destination, { recursive: true });
for (const name of ["cmaps", "standard_fonts", "wasm", "iccs", "LICENSE"]) {
  cpSync(resolve(root, name), new URL(name, destination), { recursive: true });
}
cpSync(
  resolve(root, "build/pdf.worker.min.mjs"),
  new URL("pdf.worker.min.mjs", destination),
);
