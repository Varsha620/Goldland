import { normalizeServiceLineValues, serviceFinancialsValues } from "../src/shared/invoice-calculations.js";
import { cashDocumentDate, validJournalDate } from "./journal-store.mjs";

const openStatuses = ["Pending", "In Progress", "Ready"];

export function installServiceJobs(db, transaction, Conflict) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_service_documents (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, entry_no TEXT NOT NULL,
      source_id TEXT REFERENCES pilot_service_documents(id),
      request TEXT NOT NULL, snapshot TEXT NOT NULL, reversal TEXT,
      UNIQUE (kind, entry_no)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS pilot_service_active_close
      ON pilot_service_documents(source_id) WHERE reversal IS NULL AND source_id IS NOT NULL;
  `);
  const byId = db.prepare("SELECT * FROM pilot_service_documents WHERE id = ?");
  const byKind = db.prepare("SELECT id FROM pilot_service_documents WHERE kind = ? ORDER BY rowid DESC");
  const byNumber = db.prepare("SELECT id FROM pilot_service_documents WHERE kind = ? AND entry_no = ?");
  const activeClose = db.prepare("SELECT snapshot FROM pilot_service_documents WHERE source_id = ? AND reversal IS NULL");
  const insert = db.prepare("INSERT INTO pilot_service_documents VALUES (?, ?, ?, ?, ?, ?, NULL)");
  const mark = db.prepare("UPDATE pilot_service_documents SET reversal = ? WHERE id = ?");

  function next(kind) {
    const prefix = kind === "service-new" ? "JB" : "JBC";
    let sequence = byKind.all(kind).length + 1;
    while (byNumber.get(kind, prefix + String(sequence).padStart(5, "0"))) sequence += 1;
    return prefix + String(sequence).padStart(5, "0");
  }
  function get(kind, id) {
    const row = byId.get(id);
    if (row?.kind !== kind) return null;
    const saved = JSON.parse(row.snapshot);
    const reversal = JSON.parse(row.reversal ?? "null");
    const sourceRow = row.source_id ? byId.get(row.source_id) : row;
    const source = JSON.parse(sourceRow.snapshot);
    const close = JSON.parse(activeClose.get(source.id)?.snapshot ?? "null");
    const jobStatus = sourceRow.reversal ? "Reversed" : close ? "Closed" : source.header.jobStatus;
    const pending = openStatuses.includes(jobStatus);
    return {
      ...saved, reversal, jobStatus, closeoutId: close?.id ?? null,
      pending: pending ? { jobs: 1, nos: source.financials.nos, net: source.financials.net, balance: source.financials.balance } :
        { jobs: 0, nos: 0, net: 0, balance: 0 },
      currentBalance: sourceRow.reversal ? 0 : (close || source).financials.balance
    };
  }
  const list = (kind) => byKind.all(kind).map(({ id }) => get(kind, id));

  function post(kind, { id, header, lines, postedBy }) {
    const request = JSON.stringify({ kind, header, lines, postedBy });
    return transaction(() => {
      const existing = byId.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("This service job ID already belongs to a different posting.");
        return get(kind, id);
      }
      const closing = kind === "service-close";
      const clean = {};
      for (const key of ["entryNo", "refNo", "date", "time", "dueDate", "salesMan", "jobStatus", "partyAccount",
        "partyName", "place", "contactNo", "remarks", "sourceJobId"]) {
        const value = header[key] ?? "";
        if (typeof value !== "string" || value.length > 500) throw new TypeError("Invalid service job details.");
        clean[key] = value.trim();
      }
      const date = cashDocumentDate(clean.date);
      if (!validJournalDate(date) || (clean.dueDate && !validJournalDate(cashDocumentDate(clean.dueDate)))) {
        throw new TypeError("Enter valid service job dates.");
      }
      for (const key of ["dueDays", "approxAmount", "advance", "cashPayment"]) {
        const value = header[key] ?? 0;
        if (!Number.isFinite(value) || value < 0 || value > 1000000000) throw new TypeError("Invalid service charges or due days.");
        clean[key] = value;
      }
      if (closing) {
        const source = get("service-new", clean.sourceJobId);
        if (!source || !source.pending.jobs) throw new Conflict("Select an open service job to close.");
        if (cashDocumentDate(source.header.date) > date) throw new Conflict("Closeout date cannot precede the intake date.");
        if (source.header.partyName.toUpperCase() !== clean.partyName.toUpperCase() || source.header.advance !== clean.advance ||
            source.header.partyAccount.toUpperCase() !== clean.partyAccount.toUpperCase()) {
          throw new Conflict("Use the party and advance from the original service job.");
        }
        clean.partyName = source.header.partyName;
        clean.partyAccount = source.header.partyAccount;
        clean.jobStatus = "Closed";
      } else {
        if (!clean.partyName) throw new TypeError("Enter the service job party.");
        if (clean.cashPayment) throw new TypeError("Record the final payment on the service closeout.");
        clean.jobStatus ||= "Pending";
        if (![...openStatuses, "Closed", "Cancelled"].includes(clean.jobStatus)) throw new TypeError("Invalid service job status.");
        clean.sourceJobId = "";
      }
      const prepared = lines.map((line, index) => {
        const values = { id: `${id}-${index + 1}` };
        for (const key of ["itemName", "description", "complaint"]) {
          const value = line?.[key] ?? "";
          if (typeof value !== "string" || value.length > 500) throw new TypeError("Invalid service line details.");
          values[key] = value.trim();
        }
        for (const key of ["nos", "gross", "stone"]) {
          const value = line?.[key];
          if (!Number.isFinite(value) || value < 0 || value > 1000000000) throw new TypeError("Invalid service item quantities.");
          values[key] = value;
        }
        if (!Number.isInteger(values.nos) || values.stone > values.gross + 0.000001) throw new TypeError("Invalid service item weight or count.");
        return normalizeServiceLineValues(values);
      });
      clean.entryNo ||= next(kind);
      if (byNumber.get(kind, clean.entryNo)) throw new Conflict("Service entry number already exists.");
      const saved = { id, kind, header: clean, lines: prepared, financials: serviceFinancialsValues({ ...clean, lines: prepared }),
        postedBy, postedAt: new Date().toISOString() };
      insert.run(id, kind, clean.entryNo, clean.sourceJobId || null, request, JSON.stringify(saved));
      return get(kind, id);
    });
  }

  function reverse(kind, id, { reason, reversedBy }) {
    return transaction(() => {
      const saved = get(kind, id);
      if (!saved) return null;
      if (saved.reversal) {
        if (saved.reversal.reason !== reason || saved.reversal.reversedBy !== reversedBy) {
          throw new Conflict("This service document has already been reversed.");
        }
        return saved;
      }
      if (kind === "service-new" && saved.closeoutId) throw new Conflict("Reverse the closeout before reversing the intake.");
      mark.run(JSON.stringify({ reason, reversedBy, reversedAt: new Date().toISOString() }), id);
      return get(kind, id);
    });
  }

  return { get, list, next, post, reverse };
}
