import { OPENING_STOCK_DESCRIPTIONS, calculateOpeningStockLine } from "../src/shared/invoice-calculations.js";

export function installOpeningStock(db, transaction, Conflict) {
  db.exec(`CREATE TABLE IF NOT EXISTS pilot_opening_balances (
    id TEXT PRIMARY KEY, opening_date TEXT NOT NULL, revision INTEGER NOT NULL,
    request TEXT NOT NULL, snapshot TEXT NOT NULL, UNIQUE(opening_date, revision)
  ) STRICT;`);
  const latest = db.prepare("SELECT snapshot FROM pilot_opening_balances WHERE opening_date = ? ORDER BY revision DESC LIMIT 1");
  const previous = db.prepare("SELECT request, snapshot FROM pilot_opening_balances WHERE id = ?");
  const insert = db.prepare("INSERT INTO pilot_opening_balances VALUES (?, ?, ?, ?, ?)");
  const getOpeningStock = (date) => JSON.parse(latest.get(date)?.snapshot ?? "null");

  function saveOpeningStock({ id, openingDate, revision, lines, postedBy }) {
    const date = new Date(`${openingDate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(openingDate) || !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== openingDate ||
        !Number.isSafeInteger(revision) || revision < 0 || lines.length !== OPENING_STOCK_DESCRIPTIONS.length) {
      throw new TypeError("Enter a valid opening stock date and balance rows.");
    }
    const fields = ["weight", "stone", "rate", "percent"];
    const snapshots = OPENING_STOCK_DESCRIPTIONS.map((description) => {
      const line = lines.find((row) => row?.description === description);
      if (!line || fields.some((key) => !Number.isFinite(line[key]) || line[key] < 0) ||
          line.stone > line.weight || line.percent > 100) throw new TypeError(`Invalid opening balance for ${description}.`);
      const calculated = calculateOpeningStockLine({
        description, ...Object.fromEntries(fields.map((key) => [key, line[key]]))
      });
      if (!Number.isFinite(calculated.amount) || !Number.isFinite(calculated.pureWeight)) {
        throw new TypeError(`Opening balance exceeds the supported range for ${description}.`);
      }
      return calculated;
    });
    if (!snapshots.some(({ weight }) => weight > 0)) throw new TypeError("Enter at least one opening stock balance.");
    const request = JSON.stringify({ openingDate, revision, lines: snapshots, postedBy });
    return transaction(() => {
      const existing = previous.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("This ID belongs to a different opening balance posting.");
        return JSON.parse(existing.snapshot);
      }
      if ((getOpeningStock(openingDate)?.revision ?? 0) !== revision) {
        throw new Conflict("Opening balances changed. Use Show to load the latest balances before posting.");
      }
      const record = { id, openingDate, revision: revision + 1, lines: snapshots, postedBy,
        postedAt: new Date().toISOString() };
      insert.run(id, openingDate, record.revision, request, JSON.stringify(record));
      return record;
    });
  }

  return { getOpeningStock, saveOpeningStock };
}
