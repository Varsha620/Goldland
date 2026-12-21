import { DatabaseSync } from "node:sqlite";
import { cashDocumentDate, diamondCashPaise, installJournal, validJournalDate } from "./journal-store.mjs";

const snapshotQuery = `SELECT id, snapshot, reversal FROM pilot_diamond_documents
  WHERE kind IN ('DMD Sales WholeSales', 'DMD Sales Return') ORDER BY sequence`;

function inspect(db) {
  const tables = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map(({ name }) => name));
  if (!tables.has("pilot_diamond_documents")) return [];
  const sources = db.prepare(snapshotQuery).all();
  if (!sources.length) return [];
  if (!["pilot_journal", "pilot_journal_lines", "pilot_journal_details", "pilot_journal_reversals"].every((name) => tables.has(name))) {
    throw new Error("The shared Cash Book schema is missing. Verify the source database before proceeding.");
  }
  const cash = db.prepare(`SELECT j.id, j.reference, j.date, details.details, r.id IS NOT NULL AS reversed,
    l.debit_paise AS debit, l.credit_paise AS credit
    FROM pilot_journal j JOIN pilot_journal_lines l ON j.id = l.journal_id
    LEFT JOIN pilot_journal_details details ON j.id = details.id
    LEFT JOIN pilot_journal_reversals r ON j.id = r.id
    WHERE l.account = 'Cash in Hand' AND (l.debit_paise > 0 OR l.credit_paise > 0)`).all().map((row) => {
    const details = JSON.parse(row.details || "{}");
    const references = [row.reference, details.refNo, details.voucherNo].filter(Boolean)
      .map((value) => String(value).trim().toLowerCase());
    return { ...row, references };
  });
  const owners = new Map(tables.has("pilot_diamond_cash_journals") ? db.prepare(
    "SELECT journal_id, document_id FROM pilot_diamond_cash_journals"
  ).all().map(({ journal_id, document_id }) => [journal_id, document_id]) : []);
  return sources.flatMap(({ id, snapshot, reversal }) => {
    const document = JSON.parse(snapshot);
    const refund = document.kind === "DMD Sales Return";
    if (!refund && document.header.paymentMode === "Bank") return [];
    const amount = refund ? document.financials.cashPayment : document.financials.cash;
    if (!amount) return [];
    const paise = diamondCashPaise(amount);
    if (!paise) return [];
    const date = cashDocumentDate(document.header.date);
    const originalReversal = JSON.parse(reversal || "null");
    const row = { id, kind: refund ? "refund" : "receipt", date, paise, reversed: Boolean(originalReversal) };
    if (!validJournalDate(date) || !Number.isSafeInteger(paise) || paise < 0) {
      return [{ ...row, status: "review", journalIds: [] }];
    }
    const expected = (entry) => entry.date === date && entry.debit === (refund ? 0 : paise) &&
      entry.credit === (refund ? paise : 0);
    const exactReference = (entry) => entry.references.includes(id.toLowerCase());
    const linked = cash.filter((entry) => entry.id === document.cashJournalId);
    if (document.cashJournalId) {
      const otherReferences = cash.filter((entry) => entry.id !== document.cashJournalId && exactReference(entry));
      const consistent = linked.length === 1 && expected(linked[0]) && exactReference(linked[0]) &&
        Boolean(linked[0].reversed) === row.reversed && owners.get(document.cashJournalId) === id && !otherReferences.length;
      return [{ ...row, status: consistent ? "already-linked" : "review",
        journalIds: [...new Set([document.cashJournalId, ...otherReferences.map((entry) => entry.id)])] }];
    }
    const references = cash.filter((entry) => !owners.has(entry.id) && exactReference(entry));
    const related = references.length ? references : cash.filter((entry) => !owners.has(entry.id) && expected(entry));
    const exact = references.length === 1 && expected(references[0]) && Boolean(references[0].reversed) === row.reversed;
    return [{ ...row, status: exact ? "matched-existing" : related.length ? "review" : "unverified-missing",
      journalIds: [...new Set(related.map((entry) => entry.id))] }];
  });
}

export function auditDiamondCash(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("BEGIN");
    return inspect(db);
  } finally {
    db.close();
  }
}

export function backfillDiamondCash(path, { reviewedBy, documents }) {
  if (typeof reviewedBy !== "string" || !reviewedBy.trim() || reviewedBy.length > 120 ||
      !Array.isArray(documents) || !documents.length ||
      documents.some((row) => typeof row?.id !== "string" || !row.id.trim() || typeof row.evidence !== "string" ||
        !row.evidence.trim() || row.evidence.length > 500) ||
      new Set(documents.map(({ id }) => id)).size !== documents.length) {
    throw new TypeError("Provide a reviewer and unique document IDs with evidence of missing Cash Book entries.");
  }
  const initialAudit = auditDiamondCash(path);
  if (!initialAudit.length) throw new Error("This database has no eligible diamond cash documents.");
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON");
    const journal = installJournal(db, () => { throw new Error("Expected the backfill transaction."); });
    db.exec("BEGIN IMMEDIATE");
    try {
      const audit = new Map(inspect(db).map((row) => [row.id, row]));
      const select = db.prepare("SELECT snapshot, reversal FROM pilot_diamond_documents WHERE id = ?");
      const update = db.prepare("UPDATE pilot_diamond_documents SET snapshot = ? WHERE id = ?");
      const result = documents.map(({ id, evidence }) => {
        const row = audit.get(id);
        if (row?.status === "already-linked" || row?.status === "matched-existing") return row;
        if (row?.status !== "unverified-missing") throw new Error(`Document ${id} cannot be verified as missing.`);
        const saved = select.get(id);
        const document = JSON.parse(saved.snapshot);
        const refund = row.kind === "refund";
        const journalId = journal.postDiamondCashInTransaction({
          id, date: row.date, postedBy: document.postedBy, postedAt: document.postedAt,
          amount: refund ? document.financials.cashPayment : document.financials.cash, refund
        });
        if (saved.reversal) journal.reverseDiamondCashInTransaction(id, journalId, JSON.parse(saved.reversal));
        document.cashJournalId = journalId;
        document.cashBackfill = { reviewedBy: reviewedBy.trim(), evidence: evidence.trim(), postedAt: new Date().toISOString() };
        update.run(JSON.stringify(document), id);
        return { ...row, status: "backfilled", journalIds: [journalId] };
      });
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
}
