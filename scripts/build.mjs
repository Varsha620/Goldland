import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { readAppSource } from "./app-source.mjs";

const output = new URL("../dist/", import.meta.url);
const source = await readAppSource();
await mkdir(new URL("src/shared/", output), { recursive: true });
await Promise.all([
  writeFile(new URL("src/app.js", output), source),
  ...["index.html", "src/styles.css", "src/barcode.css", "src/shared/invoice-calculations.js", "src/shared/invoice-copy.js", "src/shared/voucher-calculations.js", "src/shared/scheme-calculations.js"].map((path) =>
    copyFile(new URL(`../${path}`, import.meta.url), new URL(path, output))
  )
]);

console.log("Built Goldland's browser files in dist/.");
