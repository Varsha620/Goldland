import { readFile } from "node:fs/promises";
import { auditDiamondCash, backfillDiamondCash } from "../core/diamond-cash-backfill.mjs";

const [mode, path, manifest, ...extra] = process.argv.slice(2);
try {
  if (extra.length || !path || (mode === "audit" ? manifest : mode !== "apply" || !manifest)) {
    throw new Error("Usage: node scripts/diamond-cash-backfill.mjs audit <database> | apply <database> <verified-manifest.json>");
  }
  const rows = mode === "audit" ? auditDiamondCash(path) :
    backfillDiamondCash(path, JSON.parse(await readFile(manifest, "utf8")));
  const counts = Object.create(null);
  for (const { status } of rows) counts[status] = (counts[status] || 0) + 1;
  console.log(JSON.stringify({ counts, documents: rows }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
