import { open, readFile } from "node:fs/promises";
import { planLegacyOrderImport } from "../core/legacy-order-import.mjs";
import { openSalesStore } from "../core/sales-store.mjs";

const [database, source, mode, ...extra] = process.argv.slice(2);
let store;
try {
  if (!database || !source || extra.length || (mode && mode !== "--apply")) {
    throw new Error("Usage: node scripts/import-legacy-orders.mjs <existing-pilot-db> <browser-order-export.json> [--apply]");
  }
  const handle = await open(database, "r");
  try {
    const bytes = Buffer.alloc(16);
    await handle.read(bytes);
    if (bytes.toString("ascii", 0, 16) !== "SQLite format 3\0") throw new Error("Select an existing pilot SQLite database.");
  } finally {
    await handle.close();
  }
  const plan = planLegacyOrderImport(JSON.parse((await readFile(source, "utf8")).replace(/^\uFEFF/, "")));
  store = openSalesStore(database);
  const result = store.importLegacyOrders({ ...plan, apply: mode === "--apply", actor: "legacy-order-import" });
  const expected = new Map(plan.orders.map(({ order, netPaise }) => [order.entryNo, netPaise]));
  console.log(JSON.stringify({ applied: mode === "--apply", ...result, balances: result.balances.map((row) => ({
    ...row, legacyNetPaise: expected.get(row.reference)
  })) }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  store?.close();
}
