import { createHash } from "node:crypto";
import { dmdMoneySum } from "../src/shared/invoice-calculations.js";

export class JournalConflict extends Error {}

const cashAccount = "Cash in Hand";
const diamondSettlementAccount = "Diamond Customer Settlements";

export function cashDocumentDate(date) {
  const iso = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(date);
  return iso ? `${iso[3]}-${iso[2]}-${iso[1]}` : date;
}

export function validJournalDate(date) {
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date + "T00:00:00Z");
  return isoDate && Number.isFinite(isoDate.getTime()) && isoDate.toISOString().slice(0, 10) === date;
}

export function diamondCashPaise(amount) {
  return Math.round(dmdMoneySum([amount]) * 100);
}

export function installJournal(db, transaction) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_journal (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      reference TEXT NOT NULL,
      posted_by TEXT NOT NULL,
      posted_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_journal_lines (
      journal_id TEXT NOT NULL REFERENCES pilot_journal(id),
      line_no INTEGER NOT NULL,
      account TEXT NOT NULL,
      debit_paise INTEGER NOT NULL CHECK (debit_paise >= 0),
      credit_paise INTEGER NOT NULL CHECK (credit_paise >= 0),
      PRIMARY KEY (journal_id, line_no)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_journal_details (
      id TEXT PRIMARY KEY REFERENCES pilot_journal(id),
      details TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_journal_reversals (
      id TEXT PRIMARY KEY REFERENCES pilot_journal(id),
      reversed_by TEXT NOT NULL,
      reversed_at TEXT NOT NULL,
      reason TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_diamond_cash_journals (
      document_id TEXT PRIMARY KEY,
      journal_id TEXT NOT NULL UNIQUE REFERENCES pilot_journal(id),
      kind TEXT NOT NULL CHECK (kind IN ('receipt', 'refund'))
    ) STRICT;
  `);
  const select = db.prepare("SELECT id, date, reference, posted_by AS postedBy, posted_at AS postedAt FROM pilot_journal WHERE id = ?");
  const selectLines = db.prepare("SELECT account, debit_paise AS debitPaise, credit_paise AS creditPaise FROM pilot_journal_lines WHERE journal_id = ? ORDER BY line_no");
  const insert = db.prepare("INSERT INTO pilot_journal VALUES (?, ?, ?, ?, ?)");
  const insertLine = db.prepare("INSERT INTO pilot_journal_lines VALUES (?, ?, ?, ?, ?)");
  const selectIds = db.prepare("SELECT id FROM pilot_journal ORDER BY posted_at DESC, rowid DESC LIMIT 100");
  const selectDetails = db.prepare("SELECT details FROM pilot_journal_details WHERE id = ?");
  const insertDetails = db.prepare("INSERT INTO pilot_journal_details VALUES (?, ?)");
  const selectReversal = db.prepare("SELECT reversed_by AS reversedBy, reversed_at AS reversedAt, reason FROM pilot_journal_reversals WHERE id = ?");
  const insertReversal = db.prepare("INSERT INTO pilot_journal_reversals VALUES (?, ?, ?, ?)");
  const linkDiamondCash = db.prepare("INSERT INTO pilot_diamond_cash_journals VALUES (?, ?, ?)");
  const managedJournal = db.prepare("SELECT journal_id AS id FROM pilot_diamond_cash_journals WHERE document_id = ?");
  const managedSource = db.prepare("SELECT document_id FROM pilot_diamond_cash_journals WHERE journal_id = ?");
  const cashRows = db.prepare(`
    WITH cash AS (
      SELECT j.id, j.date, j.reference, j.posted_at AS at,
        COALESCE('Diamond ' || d.kind, 'Journal Voucher') AS particular,
        l.debit_paise AS debitPaise, l.credit_paise AS creditPaise, l.line_no AS lineNo, 0 AS reversal
      FROM pilot_journal j JOIN pilot_journal_lines l ON l.journal_id = j.id
      LEFT JOIN pilot_diamond_cash_journals d ON d.journal_id = j.id
      WHERE l.account = ?
      UNION ALL
      SELECT j.id, date(r.reversed_at, '+330 minutes'), j.reference, r.reversed_at,
        COALESCE('Diamond ' || d.kind, 'Journal Voucher') || ' reversal',
        l.credit_paise, l.debit_paise, l.line_no, 1
      FROM pilot_journal j JOIN pilot_journal_lines l ON l.journal_id = j.id
      JOIN pilot_journal_reversals r USING (id)
      LEFT JOIN pilot_diamond_cash_journals d ON d.journal_id = j.id
      WHERE l.account = ?
    )
    SELECT * FROM cash ORDER BY date, at, reversal, id, lineNo
  `);
  const balances = db.prepare(`
    SELECT account, SUM(debit_paise) AS debitPaise, SUM(credit_paise) AS creditPaise,
           SUM(debit_paise - credit_paise) AS balancePaise
    FROM (
      SELECT account, debit_paise, credit_paise FROM pilot_journal_lines
      UNION ALL
      SELECT account, credit_paise, debit_paise FROM pilot_journal_lines
      JOIN pilot_journal_reversals r ON r.id = journal_id
    ) GROUP BY account ORDER BY account
  `);
  function getJournal(id) {
    const entry = select.get(id);
    if (!entry) return null;
    const details = selectDetails.get(id);
    const reversal = selectReversal.get(id);
    return { ...entry, lines: selectLines.all(id).map((row) => ({ ...row })),
      ...(details && { details: JSON.parse(details.details) }), ...(reversal && { reversal }) };
  }
  return {
    getJournal,
    listJournals: () => transaction(() => selectIds.all().map(({ id }) => getJournal(id))),
    reverseJournal({ id, reversedBy, reason }) {
      return transaction(() => {
        const existing = getJournal(id);
        if (!existing) return null;
        if (managedSource.get(id)) throw new JournalConflict("Reverse this cash posting from its diamond document.");
        if (existing.reversal) {
          if (existing.reversal.reversedBy !== reversedBy || existing.reversal.reason !== reason) {
            throw new JournalConflict("Journal voucher has already been reversed.");
          }
          return existing;
        }
        insertReversal.run(id, reversedBy, new Date().toISOString(), reason);
        return getJournal(id);
      });
    },
    postJournal({ id, date, reference, postedBy, lines, details }) {
      if (!validJournalDate(date)) {
        throw new TypeError("Enter a valid journal date.");
      }
      const entries = lines.map(({ account, debitPaise = 0, creditPaise = 0 }) => {
        if (typeof account !== "string" || !account.trim() || account.length > 120 ||
            [debitPaise, creditPaise].some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
          throw new TypeError("Enter a valid account and non-negative paise amounts.");
        }
        return { account: account.trim(), debitPaise, creditPaise };
      });
      const debit = entries.reduce((sum, line) => sum + line.debitPaise, 0);
      const credit = entries.reduce((sum, line) => sum + line.creditPaise, 0);
      if (!debit || !Number.isSafeInteger(debit) || credit !== debit) throw new TypeError("Debit and credit totals must match.");
      return transaction(() => {
        const existing = getJournal(id);
        if (existing) {
          if (existing.date !== date || existing.reference !== reference || existing.postedBy !== postedBy ||
              JSON.stringify(existing.lines) !== JSON.stringify(entries) ||
              JSON.stringify(existing.details) !== JSON.stringify(details)) {
            throw new JournalConflict("Journal ID already belongs to a different posting.");
          }
          return existing;
        }
        insert.run(id, date, reference, postedBy, new Date().toISOString());
        if (details) insertDetails.run(id, JSON.stringify(details));
        for (const [index, line] of entries.entries()) insertLine.run(id, index, line.account, line.debitPaise, line.creditPaise);
        return getJournal(id);
      });
    },
    // These two operations participate in the diamond document's existing transaction.
    postDiamondCashInTransaction({ id, date, postedBy, postedAt, amount, refund = false }) {
      if (!amount) return;
      const journalDate = cashDocumentDate(date);
      if (!validJournalDate(journalDate)) throw new TypeError("Enter a valid diamond document date for the cash ledger.");
      const paise = diamondCashPaise(amount);
      if (!Number.isSafeInteger(paise) || paise < 0) throw new TypeError("Diamond cash amount is outside the supported range.");
      if (!paise) return;
      const journalId = `dmd-cash-${createHash("sha256").update(id).digest("hex").slice(0, 48)}`;
      if (select.get(journalId)) throw new JournalConflict("Diamond cash journal ID already exists.");
      insert.run(journalId, journalDate, id, postedBy, postedAt);
      insertLine.run(journalId, 0, cashAccount, refund ? 0 : paise, refund ? paise : 0);
      insertLine.run(journalId, 1, diamondSettlementAccount, refund ? paise : 0, refund ? 0 : paise);
      linkDiamondCash.run(id, journalId, refund ? "refund" : "receipt");
      return journalId;
    },
    reverseDiamondCashInTransaction(id, journalId, { reversedBy, reversedAt, reason }) {
      const linked = managedJournal.get(id);
      if (linked?.id !== journalId) throw new JournalConflict("The linked diamond cash entry could not be verified.");
      insertReversal.run(journalId, reversedBy, reversedAt, reason);
    },
    listCashRows: () => cashRows.all(cashAccount, cashAccount),
    getJournalBalances() {
      return balances.all().map((row) => ({ ...row }));
    }
  };
}
