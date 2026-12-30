import { complimentaryPurchaseLineTotal, complimentaryPurchaseTotals } from "../src/shared/invoice-calculations.js";
import { cashDocumentDate, validJournalDate } from "./journal-store.mjs";

function complimentaryDate(date) {
  const abbreviated = /^(\d{2})-([a-z]{3})-(\d{2}|\d{4})$/i.exec(date);
  if (!abbreviated) return cashDocumentDate(date);
  const [, day, monthName, year] = abbreviated;
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    .indexOf(monthName.toLowerCase()) + 1;
  return `${year.length === 2 ? "20" + year : year}-${String(month).padStart(2, "0")}-${day}`;
}

export function installComplimentary(db, transaction, Conflict) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_complimentary_documents (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, entry_no TEXT NOT NULL,
      request TEXT NOT NULL, snapshot TEXT NOT NULL, reversal TEXT,
      UNIQUE (kind, entry_no)
    ) STRICT;
  `);
  const find = db.prepare("SELECT * FROM pilot_complimentary_documents WHERE id = ?");
  const rows = db.prepare("SELECT id FROM pilot_complimentary_documents WHERE kind = ? ORDER BY rowid DESC");
  const active = db.prepare("SELECT snapshot FROM pilot_complimentary_documents WHERE reversal IS NULL ORDER BY rowid");
  const byNumber = db.prepare("SELECT id FROM pilot_complimentary_documents WHERE kind = ? AND entry_no = ?");
  const insert = db.prepare("INSERT INTO pilot_complimentary_documents VALUES (?, ?, ?, ?, ?, NULL)");
  const mark = db.prepare("UPDATE pilot_complimentary_documents SET reversal = ? WHERE id = ?");
  const purchaseKind = "complimentary-purchase";
  const unitKey = (unit) => unit.trim().toUpperCase();

  function next(kind) {
    const prefix = kind === purchaseKind ? "CP" : "CI";
    let sequence = rows.all(kind).length + 1;
    while (byNumber.get(kind, prefix + String(sequence).padStart(5, "0"))) sequence += 1;
    return prefix + String(sequence).padStart(5, "0");
  }
  function stock() {
    const items = new Map();
    for (const row of active.iterate()) {
      const document = JSON.parse(row.snapshot);
      for (const line of document.lines) {
        const item = items.get(line.itemName) || { itemId: line.itemId, itemName: line.itemName,
          unit: line.unit, purchased: 0, issued: 0 };
        if (unitKey(item.unit) !== unitKey(line.unit)) throw new Conflict(`Use the recorded unit for ${line.itemName}.`);
        item.itemId = line.itemId || item.itemId;
        item[document.kind === purchaseKind ? "purchased" : "issued"] += line.quantity;
        items.set(line.itemName, item);
      }
    }
    return [...items.values()].map((item) => ({ ...item, balance: item.purchased - item.issued }))
      .sort((a, b) => a.itemName.localeCompare(b.itemName));
  }
  function verifyStock() {
    if (stock().some(({ balance }) => balance < -0.000001)) {
      throw new Conflict("Insufficient complimentary stock. Reverse related issues before removing stock.");
    }
  }
  function get(kind, id) {
    const row = find.get(id);
    if (row?.kind !== kind) return null;
    const document = JSON.parse(row.snapshot);
    const balances = new Map(stock().map((item) => [item.itemName, item]));
    const stockBalances = [...new Map(document.lines.map(({ itemName, itemId, unit }) => [itemName,
      balances.get(itemName) || { itemName, itemId, unit, purchased: 0, issued: 0, balance: 0 }
    ])).values()];
    return { ...document, reversal: JSON.parse(row.reversal ?? "null"), stockBalances };
  }
  function post(kind, { id, header, lines, postedBy }) {
    const request = JSON.stringify({ kind, header, lines, postedBy });
    return transaction(() => {
      const previous = find.get(id);
      if (previous) {
        if (previous.request !== request) throw new Conflict("This complimentary ID already belongs to another posting.");
        return get(kind, id);
      }
      const purchase = kind === purchaseKind;
      const clean = {};
      for (const key of ["entryNo", "refNo", "date", "time", "mode", "partyId", "partyName", "address", "preparedBy", "issueType", "invoiceNo", "remarks"]) {
        const value = header[key] ?? "";
        if (typeof value !== "string" || value.length > 500) throw new TypeError("Invalid complimentary entry details.");
        clean[key] = value.trim();
      }
      if (!validJournalDate(complimentaryDate(clean.date))) throw new TypeError("Enter a valid complimentary entry date.");
      clean.mode ||= "Credit";
      clean.issueType ||= "Sales / Issue";
      if ((purchase && !["Credit", "Cash", "Bank"].includes(clean.mode)) ||
          (!purchase && !["Sales / Issue", "Gift Issue", "Customer Scheme", "Promotion", "Damaged Replacement"].includes(clean.issueType))) {
        throw new TypeError("Select a valid complimentary entry type.");
      }
      const prepared = lines.map((line, index) => {
        const { quantity, foc = 0, price = 0 } = line || {};
        const itemName = typeof line?.itemName === "string" ? line.itemName.trim() : "";
        const unit = typeof line?.unit === "string" ? line.unit.trim() : "";
        const itemId = typeof line?.itemId === "string" ? line.itemId.trim() : "";
        if (!itemName || itemName.length > 200 || itemId.length > 120 || !unit || unit.length > 60 ||
            !Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000000 ||
            (unitKey(unit) === "NOS" && !Number.isInteger(quantity))) throw new TypeError("Enter a valid complimentary item and quantity.");
        const saved = { id: `${id}-${index + 1}`, itemId, itemName, unit, quantity };
        if (!purchase) return saved;
        if (!Number.isFinite(foc) || foc < 0 || foc > quantity || !Number.isFinite(price) || price < 0 || price > 1000000000) {
          throw new TypeError("Enter a valid price and free quantity.");
        }
        return { ...saved, foc, price, total: complimentaryPurchaseLineTotal(quantity, foc, price) };
      });
      let financials;
      if (purchase) {
        for (const key of ["addition", "discount"]) {
          const value = header[key] ?? 0;
          if (!Number.isFinite(value) || value < 0 || value > 1000000000) throw new TypeError("Invalid complimentary purchase adjustment.");
          clean[key] = value;
        }
        financials = complimentaryPurchaseTotals({ ...clean, lines: prepared });
        if (financials.invoiceTotal < 0) throw new TypeError("Discount exceeds purchase amount.");
      }
      clean.entryNo ||= next(kind);
      if (byNumber.get(kind, clean.entryNo)) throw new Conflict("Complimentary entry number already exists.");
      const saved = { id, kind, header: clean, lines: prepared, financials, postedBy, postedAt: new Date().toISOString() };
      insert.run(id, kind, clean.entryNo, request, JSON.stringify(saved));
      verifyStock();
      return get(kind, id);
    });
  }
  function reverse(kind, id, { reason, reversedBy }) {
    return transaction(() => {
      const saved = get(kind, id);
      if (!saved) return null;
      if (saved.reversal) {
        if (saved.reversal.reason !== reason || saved.reversal.reversedBy !== reversedBy) {
          throw new Conflict("This complimentary document has already been reversed.");
        }
        return saved;
      }
      mark.run(JSON.stringify({ reason, reversedBy, reversedAt: new Date().toISOString() }), id);
      verifyStock();
      return get(kind, id);
    });
  }
  return { get, next, stock, post, reverse, list: (kind, limit = 100) =>
    (limit < 0 ? rows.all(kind) : rows.all(kind).slice(0, limit)).map(({ id }) => get(kind, id)) };
}
