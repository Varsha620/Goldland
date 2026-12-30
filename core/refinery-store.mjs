import {
  normalizeRefineryIssueLineValues, normalizeRefineryReturnLineValues, normalizeRefineryFinalLineValues,
  refineryIssueFinancialsValues, refineryReturnFinancialsValues, refineryFinalFinancialsValues,
  normalizeMeltingIssueLineValues, normalizeMeltingReturnLineValues, meltingReturnFinancialsValues, dmdMoneySum
} from "../src/shared/invoice-calculations.js";
import { cashDocumentDate, validJournalDate } from "./journal-store.mjs";

const processStages = {
  "refinery-issue": ["NR", normalizeRefineryIssueLineValues, refineryIssueFinancialsValues],
  "refinery-return": ["RR", normalizeRefineryReturnLineValues, refineryReturnFinancialsValues],
  "refinery-final": ["FR", normalizeRefineryFinalLineValues, refineryFinalFinancialsValues],
  "melting-issue": ["MI", normalizeMeltingIssueLineValues, refineryIssueFinancialsValues],
  "melting-return": ["MR", normalizeMeltingReturnLineValues, meltingReturnFinancialsValues]
};
const closeEnough = (a, b) => Math.abs(a - b) <= 0.000001;

export function installRefinery(db, transaction, Conflict, workOrders, barcodeExists) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_refinery_documents (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, entry_no TEXT NOT NULL, issue_id TEXT,
      request TEXT NOT NULL, snapshot TEXT NOT NULL, reversal TEXT, UNIQUE (kind, entry_no)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS pilot_refinery_active_stage
      ON pilot_refinery_documents(kind, issue_id) WHERE reversal IS NULL;
    CREATE TABLE IF NOT EXISTS pilot_refinery_closed_tags (
      barcode TEXT PRIMARY KEY REFERENCES tagged_stock(barcode), document_id TEXT NOT NULL REFERENCES pilot_refinery_documents(id)
    ) STRICT;
  `);
  const find = db.prepare("SELECT * FROM pilot_refinery_documents WHERE id = ?");
  const numbered = db.prepare("SELECT id FROM pilot_refinery_documents WHERE kind = ? AND entry_no = ?");
  const activeStage = db.prepare("SELECT id FROM pilot_refinery_documents WHERE kind = ? AND issue_id = ? AND reversal IS NULL");
  const rows = db.prepare("SELECT id FROM pilot_refinery_documents WHERE kind = ? ORDER BY rowid DESC");
  const put = db.prepare("INSERT INTO pilot_refinery_documents VALUES (?, ?, ?, ?, ?, ?, NULL)");
  const mark = db.prepare("UPDATE pilot_refinery_documents SET reversal = ? WHERE id = ?");
  const closeTag = db.prepare("INSERT INTO pilot_refinery_closed_tags VALUES (?, ?)");
  const reopenTags = db.prepare("DELETE FROM pilot_refinery_closed_tags WHERE document_id = ?");
  const clearCustody = db.prepare("DELETE FROM pilot_work_tags WHERE order_id = ?");
  const outputRow = db.prepare(`SELECT id FROM pilot_refinery_documents
    WHERE kind IN ('refinery-final', 'melting-return') AND EXISTS (SELECT 1 FROM json_each(snapshot, '$.outputs') WHERE json_extract(value, '$.barcode') = ?)`);
  const barcodeIssue = db.prepare(`SELECT id FROM pilot_refinery_documents
    WHERE kind IN ('refinery-issue', 'melting-issue') AND EXISTS (SELECT 1 FROM json_each(snapshot, '$.lines') WHERE json_extract(value, '$.barcode') = ?)`);
  const raw = (row) => ({ ...JSON.parse(row.snapshot), reversal: JSON.parse(row.reversal ?? "null") });
  const active = (kind, source) => {
    const match = activeStage.get(kind, source);
    return match ? raw(find.get(match.id)) : null;
  };
  const next = (kind) => {
    const prefix = processStages[kind][0];
    let sequence = rows.all(kind).length + 1;
    while (numbered.get(kind, prefix + String(sequence).padStart(5, "0"))) sequence += 1;
    return prefix + String(sequence).padStart(5, "0");
  };
  function get(kind, id) {
    const row = find.get(id);
    if (row?.kind !== kind) return null;
    const doc = raw(row);
    const issueId = doc.issueId || id;
    const issue = raw(find.get(issueId));
    const final = active(issue.kind === "melting-issue" ? "melting-return" : "refinery-final", issueId);
    return { ...doc, pendingWeight: issue.reversal || final ? 0 : issue.financials.issueWeight,
      ...(issue.kind === "melting-issue" && { returnedWeight: final?.financials.receivedWeight ?? 0 }) };
  }
  function post(kind, { id, header, lines, postedBy }) {
    const request = JSON.stringify({ kind, header, lines, postedBy });
    return transaction(() => {
      const existing = find.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("This refinery document ID already belongs to a different posting.");
        return get(kind, id);
      }
      const melting = kind.startsWith("melting-");
      const issuing = kind.endsWith("-issue");
      const testing = kind === "refinery-return";
      const [ , normalize, calculate] = processStages[kind];
      const clean = {};
      for (const key of ["entryNo", "refNo", "date", "time", "preparedBy", "remark", "refinerName", "metalType", "issueType", "pendingIssueId"]) {
        const value = header[key] ?? "";
        if (typeof value !== "string" || value.length > 500) throw new TypeError("Invalid refinery header.");
        clean[key] = value.trim();
      }
      const date = cashDocumentDate(clean.date);
      if (!validJournalDate(date)) throw new TypeError("Enter a valid refinery date.");
      for (const key of ["expectedTouch", "refinerCharge", "addition", "discount", "cashPaid"]) {
        const value = header[key] ?? 0;
        if (!Number.isFinite(value) || value < 0 || value > (key === "expectedTouch" ? 100 : 1000000000)) {
          throw new TypeError("Invalid refinery charge or touch.");
        }
        clean[key] = value;
      }
      const source = issuing ? null : get(melting ? "melting-issue" : "refinery-issue", clean.pendingIssueId);
      const test = kind === "refinery-final" ? active("refinery-return", clean.pendingIssueId) : null;
      if (!issuing && (!source || source.reversal || active(kind, source.id) || (kind === "refinery-final" && !test))) {
        throw new Conflict(melting ? "Select a pending Melting Issue." : "Select the pending refinery issue and complete any preceding stage.");
      }
      if (source && (date < cashDocumentDate((test || source).header.date) || lines.length !== source.lines.length)) {
        throw new Conflict("Match the issue rows and use a date on or after the preceding stage.");
      }
      if (issuing) {
        const parties = JSON.parse(db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get()?.data ?? "{}").parties || [];
        if (!parties.some((party) => party.type === "Refiner" && party.name === clean.refinerName)) throw new Conflict("Select a shared Refiner.");
      }
      const numeric = issuing ? ["qty", "gross", "stone", "rate"] : melting ?
        ["issuedWeight", "receivedWeight", "meltingLoss", "bottleStockWeight", "testWeight", "touch", "rate"] : testing ?
        ["issuedWeight", "receivedWeight", "meltingLoss", "bottleStockWeight", "testWeight", "reissueWeight"] :
        ["receivedWeight", "testWeight", "acidingLoss", "bottleStockWeight", "touch", "rate"];
      const prepared = lines.map((line, index) => {
        const saved = { id: `${id}-${index + 1}` };
        for (const key of ["itemName", "itemId", "barcode"]) {
          const value = line?.[key] ?? "";
          if (typeof value !== "string" || value.length > 200) throw new TypeError("Invalid refinery item.");
          saved[key] = value.trim();
        }
        for (const key of numeric) {
          const value = line?.[key];
          if (!Number.isFinite(value) || value < 0 || value > (key === "touch" ? 100 : 1000000000)) {
            throw new TypeError("Invalid refinery weights or rates.");
          }
          saved[key] = value;
        }
        if (issuing) {
          saved.barcode = saved.barcode.toUpperCase();
          if (!saved.barcode || saved.qty !== 1 || saved.stone > saved.gross) throw new TypeError("Enter a whole refinery issue barcode.");
        } else if (melting) {
          const net = source.lines[index].net;
          if (!closeEnough(saved.issuedWeight, net) ||
              !closeEnough(net, saved.receivedWeight + saved.meltingLoss + saved.bottleStockWeight) ||
              saved.testWeight > saved.receivedWeight + 0.000001) throw new Conflict("Account for the full issued weight on each Melting Return row.");
          saved.itemName = source.lines[index].itemName;
        } else if (testing) {
          const net = source.lines[index].net;
          if (!closeEnough(saved.issuedWeight, net) || !closeEnough(net, saved.receivedWeight + saved.meltingLoss + saved.bottleStockWeight + saved.reissueWeight) ||
              saved.testWeight > saved.receivedWeight + 0.000001) throw new Conflict("Account for the full issued weight on each test return row.");
          saved.itemName = source.lines[index].itemName;
        } else {
          const prior = test.lines[index];
          if (!closeEnough(saved.receivedWeight, prior.receivedWeight) || !closeEnough(saved.receivedWeight, saved.testWeight + saved.acidingLoss) ||
              saved.bottleStockWeight > prior.bottleStockWeight + 0.000001) throw new Conflict("Match the received weight and bottle stock from the test return.");
          saved.itemName = prior.itemName;
        }
        return normalize(saved);
      });
      const postedAt = new Date().toISOString();
      if (issuing) {
        const order = workOrders.issueWorkOrder({ id, kind: melting ? "melting" : "refinery", party: clean.refinerName,
          barcodes: prepared.map(({ barcode }) => barcode), postedBy }, (write) => write());
        for (const tag of order.tags) {
          const line = prepared.find(({ barcode }) => barcode === tag.barcode);
          if (line.gross !== tag.grossUnits / 10000 || line.stone !== tag.stoneUnits / 10000) {
            throw new Conflict(`Use the recorded stock weight for ${tag.barcode}.`);
          }
        }
      }
      const outputs = !issuing && !testing ? prepared.flatMap((line, index) => {
        const net = melting ? line.receivedWeight : line.testWeight;
        return net > 0 ? [{ barcode: `${melting ? "MELTED" : "REFINED"}-${id.toUpperCase()}-${index + 1}`, net }] : [];
      }) : [];
      if (outputs.some(({ barcode }) => barcodeExists(barcode) || outputRow.get(barcode))) throw new Conflict("Refined output code already exists.");
      const entryNo = clean.entryNo || next(kind);
      if (numbered.get(kind, entryNo)) throw new Conflict("Refinery entry number already exists.");
      clean.entryNo = entryNo;
      const financials = calculate({ ...clean, lines: prepared });
      if (melting && !issuing && clean.discount > dmdMoneySum([financials.amount, clean.addition, clean.refinerCharge])) {
        throw new TypeError("Discount exceeds the amount plus additions.");
      }
      const saved = { id, kind, header: clean, issueId: source?.id, lines: prepared, outputs, financials, postedBy, postedAt };
      put.run(id, kind, entryNo, source?.id ?? null, request, JSON.stringify(saved));
      for (const { barcode } of !issuing && !testing ? source.lines : []) closeTag.run(barcode, id);
      return get(kind, id);
    });
  }
  function reverse(kind, id, { reason, reversedBy }) {
    return transaction(() => {
      const doc = get(kind, id);
      if (!doc) return null;
      if (doc.reversal) {
        if (doc.reversal.reason !== reason || doc.reversal.reversedBy !== reversedBy) throw new Conflict("This refinery document has already been reversed.");
        return doc;
      }
      if ((kind === "melting-issue" && active("melting-return", id)) ||
          (kind === "refinery-issue" && active("refinery-return", id)) ||
          (kind === "refinery-return" && active("refinery-final", doc.issueId))) throw new Conflict("Reverse the later refinery stage first.");
      if (kind.endsWith("-issue")) clearCustody.run(id);
      if (kind === "refinery-final" || kind === "melting-return") reopenTags.run(id);
      mark.run(JSON.stringify({ reason, reversedBy, reversedAt: new Date().toISOString() }), id);
      return get(kind, id);
    });
  }
  const list = (kind) => rows.all(kind).map(({ id }) => get(kind, id));
  const outputInfo = (barcode) => {
    const row = outputRow.get(barcode);
    return row && raw(find.get(row.id));
  };
  return {
    post, reverse, get, list, next,
    hasOutput: (barcode) => Boolean(outputRow.get(barcode)),
    stock: () => [...list("refinery-final"), ...list("melting-return")].flatMap((doc) => doc.outputs.map(({ barcode, net }) => ({
      id: barcode, barcode, itemId: "REFINED-GOLD", itemName: "Refined Gold", qty: 0, stone: 0,
      gross: doc.reversal ? 0 : net, net: doc.reversal ? 0 : net, opening: 0, addition: net,
      deduction: doc.reversal ? net : 0, closing: doc.reversal ? 0 : net,
      status: doc.reversal ? "Receipt Reversed" : "Refined Bulk", date: doc.header.date
    }))),
    history(barcode) {
      const zero = { qty: 0, gross: 0, stone: 0 };
      const movement = (doc, kind, before, after) => [
        { id: doc.id, kind, at: doc.postedAt, by: doc.postedBy, before, after },
        ...(doc.reversal ? [{ id: doc.id, kind: `${kind}-reversal`, at: doc.reversal.reversedAt,
          by: doc.reversal.reversedBy, reason: doc.reversal.reason, before: after, after: before }] : [])
      ];
      const output = outputInfo(barcode);
      if (output) return movement(output, output.kind === "melting-return" ? "melting-output" : "refinery-output",
        zero, { ...zero, gross: output.outputs.find((row) => row.barcode === barcode).net });
      return barcodeIssue.all(barcode).flatMap(({ id }) => {
        const doc = raw(find.get(id));
        const { gross, stone, qty } = doc.lines.find((line) => line.barcode === barcode);
        return movement(doc, doc.kind, { qty, gross, stone }, zero);
      });
    }
  };
}
