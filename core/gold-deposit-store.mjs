import { createHash } from "node:crypto";
import { goldDepositAmountWeights, goldDepositFinancials, normalizeGoldDepositLineValues,
  workflowRound, dmdMoneySum } from "../src/shared/invoice-calculations.js";

const physical = ["gross", "stone", "net"];
const zero = { qty: 0, gross: 0, stone: 0, net: 0, partyWeight: 0, amount: 0 };
const partyTypes = ["Customer", "Supplier", "Smith", "Jeweller", "Refiner"];

export function installGoldDeposits(db, transaction, Conflict, barcodeExists) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_gold_deposit_documents (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, entry_no TEXT NOT NULL,
      request TEXT NOT NULL, snapshot TEXT NOT NULL, reversal TEXT,
      UNIQUE (kind, entry_no)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_gold_deposit_buckets (
      barcode TEXT PRIMARY KEY, party_id TEXT NOT NULL, item_id TEXT NOT NULL, item_name TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_gold_deposit_events (
      sequence INTEGER PRIMARY KEY, document_id TEXT NOT NULL REFERENCES pilot_gold_deposit_documents(id),
      barcode TEXT NOT NULL REFERENCES pilot_gold_deposit_buckets(barcode), event TEXT NOT NULL,
      at TEXT NOT NULL, staff TEXT NOT NULL, before_balance TEXT NOT NULL, after_balance TEXT NOT NULL,
      UNIQUE (document_id, barcode, event)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS pilot_gold_deposit_history ON pilot_gold_deposit_events(barcode, sequence);
  `);
  const document = db.prepare("SELECT * FROM pilot_gold_deposit_documents WHERE id = ?");
  const byKind = db.prepare("SELECT id FROM pilot_gold_deposit_documents WHERE kind = ? ORDER BY rowid DESC LIMIT ?");
  const byNumber = db.prepare("SELECT id FROM pilot_gold_deposit_documents WHERE kind = ? AND entry_no = ?");
  const lastNumber = db.prepare("SELECT MAX(CAST(substr(entry_no, 3) AS INTEGER)) AS n FROM pilot_gold_deposit_documents WHERE kind = ? AND entry_no GLOB ?");
  const put = db.prepare("INSERT INTO pilot_gold_deposit_documents (id, kind, entry_no, request, snapshot) VALUES (?, ?, ?, ?, ?)");
  const markReversed = db.prepare("UPDATE pilot_gold_deposit_documents SET reversal = ? WHERE id = ?");
  const bucket = db.prepare("SELECT * FROM pilot_gold_deposit_buckets WHERE barcode = ?");
  const allBuckets = db.prepare("SELECT * FROM pilot_gold_deposit_buckets");
  const partyBuckets = db.prepare("SELECT barcode FROM pilot_gold_deposit_buckets WHERE party_id = ?");
  const addBucket = db.prepare("INSERT INTO pilot_gold_deposit_buckets VALUES (?, ?, ?, ?)");
  const addEvent = db.prepare("INSERT INTO pilot_gold_deposit_events (document_id, barcode, event, at, staff, before_balance, after_balance) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const events = db.prepare("SELECT * FROM pilot_gold_deposit_events WHERE barcode = ? ORDER BY sequence");
  const latest = db.prepare("SELECT after_balance FROM pilot_gold_deposit_events WHERE barcode = ? ORDER BY sequence DESC LIMIT 1");
  const latestActive = db.prepare(`SELECT e.document_id AS id FROM pilot_gold_deposit_events e
    JOIN pilot_gold_deposit_documents d ON d.id = e.document_id
    WHERE e.barcode = ? AND d.reversal IS NULL ORDER BY e.sequence DESC LIMIT 1`);

  const current = (barcode) => JSON.parse(latest.get(barcode)?.after_balance ?? "null") || zero;
  const autoNumber = (kind) => {
    const prefix = kind === "gold-deposit" ? "GD" : "GW";
    return prefix + String((lastNumber.get(kind, prefix + "[0-9]*").n || 0) + 1).padStart(5, "0");
  };
  function get(kind, id) {
    const row = document.get(id);
    return row?.kind === kind ? { ...JSON.parse(row.snapshot), reversal: JSON.parse(row.reversal ?? "null") } : null;
  }
  function applyBalance(base, delta, sign) {
    const next = Object.fromEntries([...physical, "partyWeight"].map((key) => [key, workflowRound(base[key] + sign * delta[key])]));
    if (physical.some((key) => next[key] < -0.000001)) throw new Conflict("Insufficient deposited gold for this party and item.");
    for (const key of physical) next[key] = Math.max(0, next[key]);
    return { ...next, qty: 0, amount: dmdMoneySum([base.amount, sign * delta.amount]) };
  }
  function post(kind, { id, header, lines, postedBy }) {
    const request = JSON.stringify({ kind, header, lines, postedBy });
    return transaction(() => {
      const existing = document.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("This ID belongs to a different gold entry.");
        return get(kind, id);
      }
      const fields = ["entryNo", "refNo", "date", "time", "partyName", "preparedBy", "remarks", "dueDate"];
      if (fields.some((key) => typeof header[key] !== "string" || header[key].length > 500) ||
          !header.date.trim() || !header.partyName.trim() || typeof header.byAmount !== "boolean") {
        throw new TypeError("Enter valid dates and party details.");
      }
      const parties = JSON.parse(db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get()?.data ?? "{}").parties || [];
      const partyKey = header.partyName.trim().toUpperCase();
      const matches = parties.filter((party) => partyTypes.includes(party.type) &&
        [party.name, party.customerCode || party.id].some((value) => String(value || "").trim().toUpperCase() === partyKey));
      if (matches.length !== 1) throw new Conflict("Enter a unique shared party name or account ID.");
      const party = matches[0];
      const partyId = party.id || party.customerCode;
      const prepared = lines.map((line, index) => {
        if (!line || typeof line.itemId !== "string" || !line.itemId.trim() || line.itemId.length > 120 ||
            typeof line.itemName !== "string" || line.itemName.length > 200 || line.active === false) {
          throw new TypeError("Enter a valid gold item.");
        }
        for (const key of ["gross", "stone", "mudless", "touch", "rate", "amount"]) {
          if (key === "amount" && line[key] === undefined) continue;
          if (!Number.isFinite(line[key]) || line[key] < 0 || line[key] > (key === "touch" ? 100 : 1000000000)) {
            throw new TypeError("Enter valid gold weights, rates and amounts.");
          }
        }
        const { itemId, itemName, gross, stone, mudless, touch, rate, amount } = line;
        const values = { id: `${id}-${index + 1}`, itemId: itemId.trim(), itemName, gross, stone, mudless, touch, rate, amount };
        const normalized = normalizeGoldDepositLineValues(header.byAmount ? goldDepositAmountWeights(values) : values);
        if (normalized.gross <= 0 || stone + mudless > normalized.gross + 0.000001 ||
            (header.byAmount && (!amount || !rate))) throw new TypeError("Enter positive gold weight and valid deductions.");
        return normalized;
      });
      const entryNo = header.entryNo.trim() || autoNumber(kind);
      if (byNumber.get(kind, entryNo)) throw new Conflict("Entry number already exists. Use a unique entry number.");
      const sign = kind === "gold-deposit" ? 1 : -1;
      const movements = new Map();
      for (const line of prepared) {
        const barcode = "DEPOSIT-" + createHash("sha256").update(JSON.stringify([partyId, line.itemId.toUpperCase()]))
          .digest("hex").slice(0, 24).toUpperCase();
        if (!bucket.get(barcode)) {
          if (barcodeExists(barcode)) throw new Conflict("The deposit stock code already belongs to a tagged item.");
          if (sign < 0) throw new Conflict("There is no deposited gold for this party and item.");
          addBucket.run(barcode, partyId, line.itemId, line.itemName);
        }
        const movement = movements.get(barcode) || { barcode, before: current(barcode), delta: zero };
        movement.delta = applyBalance(movement.delta, { ...line,
          net: workflowRound(line.gross - line.stone - line.mudless) }, 1);
        movements.set(barcode, movement);
      }
      const stock = [...movements.values()].map(({ barcode, before, delta }) => ({
        barcode, before, after: applyBalance(before, delta, sign)
      }));
      const updated = new Map(stock.map(({ barcode, after }) => [barcode, after]));
      const balance = partyBuckets.all(partyId).reduce((sum, { barcode }) =>
        applyBalance(sum, updated.get(barcode) || current(barcode), 1), zero);
      const postedAt = new Date().toISOString();
      const saved = { id, kind, header: { ...Object.fromEntries(fields.map((key) => [key, header[key]])),
        entryNo, partyName: party.name, partyId, byAmount: header.byAmount }, lines: prepared,
        financials: goldDepositFinancials({ lines: prepared }), balance, stock, postedAt, postedBy };
      put.run(id, kind, entryNo, request, JSON.stringify(saved));
      for (const { barcode, before, after } of stock) {
        addEvent.run(id, barcode, kind, postedAt, postedBy, JSON.stringify(before), JSON.stringify(after));
      }
      return get(kind, id);
    });
  }
  function reverse(kind, id, { reason, reversedBy }) {
    return transaction(() => {
      const saved = get(kind, id);
      if (!saved) return null;
      if (saved.reversal) {
        if (saved.reversal.reason !== reason || saved.reversal.reversedBy !== reversedBy) {
          throw new Conflict("This gold entry has already been reversed.");
        }
        return saved;
      }
      const reversedAt = new Date().toISOString();
      for (const { barcode, before, after } of saved.stock) {
        if (latestActive.get(barcode)?.id !== id) throw new Conflict("Reverse the later gold movement first.");
        addEvent.run(id, barcode, `${kind}-reversal`, reversedAt, reversedBy, JSON.stringify(after), JSON.stringify(before));
      }
      markReversed.run(JSON.stringify({ reason, reversedBy, reversedAt }), id);
      return get(kind, id);
    });
  }
  return {
    get, post, reverse, autoNumber,
    list: (kind, limit = 100) => byKind.all(kind, limit).map(({ id }) => get(kind, id)),
    has: (barcode) => Boolean(bucket.get(barcode)),
    history: (barcode) => events.all(barcode).map((row) => ({
      id: row.document_id, kind: row.event, at: row.at, by: row.staff,
      before: JSON.parse(row.before_balance), after: JSON.parse(row.after_balance),
      ...(row.event.endsWith("-reversal") && { reason: JSON.parse(document.get(row.document_id).reversal).reason })
    })),
    stock: () => allBuckets.all().map(({ barcode, item_id, item_name }) => {
      const balance = current(barcode);
      let addition = 0, deduction = 0;
      for (const event of events.all(barcode)) {
        const delta = JSON.parse(event.after_balance).net - JSON.parse(event.before_balance).net;
        addition += Math.max(0, delta);
        deduction += Math.max(0, -delta);
      }
      return { id: barcode, barcode, itemId: item_id, itemName: item_name, ...balance,
        opening: 0, addition: workflowRound(addition), deduction: workflowRound(deduction), closing: balance.net,
        stockLocation: "Gold Deposit", status: balance.gross > 0 ? "On Deposit" : "Withdrawn" };
    })
  };
}
