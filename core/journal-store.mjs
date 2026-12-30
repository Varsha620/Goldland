import { createHash } from "node:crypto";
import { dmdMoneySum } from "../src/shared/invoice-calculations.js";
import { bankTransactionFinancials, cashVoucherFinancials, expenseLineAmounts, expenseTotals } from "../src/shared/voucher-calculations.js";

export class JournalConflict extends Error {}

const cashAccount = "Cash in Hand";
const diamondSettlementAccount = "Diamond Customer Settlements";
const voucherLabels = {
  "cash-receipt": "Cash Receipt", "cash-payment": "Cash Payment",
  "bank-deposit": "Bank Deposit", "bank-withdrawal": "Bank Withdrawal", expense: "Expense Entry",
  "direct-entry": "Direct Entry", "billwise-collection": "Bill Wise Collection", "billwise-payment": "Bill Wise Payment",
  "billwise-credit": "Discount in Credit Note", "billwise-debit": "Discount in Debit Note", "custom-voucher": "Custom Voucher"
};
const voucherPaise = (value) => Math.round(Number(value.toFixed(2)) * 100);
const invoiceJournalId = (kind, id) => `invoice-${createHash("sha256").update(`${kind}:${id}`).digest("hex").slice(0, 48)}`;
const voucherPosting = (account, signed) => ({ account, debitPaise: Math.max(0, signed), creditPaise: Math.max(0, -signed) });

function prepareAccountEntry(kind, { id, header, lines }, postedBy, resolveInvoice, prior) {
  const direct = kind === "direct-entry";
  const note = kind === "billwise-credit" || kind === "billwise-debit";
  const collection = kind === "billwise-collection" || kind === "billwise-credit";
  const settlement = voucherText(direct ? header.cashBank : note ? header.discountAccount : header.cashAccount);
  const party = direct ? "" : voucherText(header.partyName || header.customerName);
  if (!settlement || (!direct && (!party || party === settlement))) throw new TypeError("Choose the settlement and party accounts.");
  const entries = [];
  const lineDates = [];
  const allocations = [];
  for (const line of lines) {
    if (direct) {
      const account = voucherText(line.accountHead);
      const receipt = voucherPaise(voucherAmount(line.receipt ?? 0));
      const payment = voucherPaise(voucherAmount(line.payment ?? 0));
      const date = cashDocumentDate(line.date);
      if (!validJournalDate(date) || !account || account === settlement || (!receipt && !payment)) throw new TypeError("Enter a valid dated receipt or payment line.");
      for (const signed of [receipt, -payment].filter(Boolean)) {
        entries.push(voucherPosting(settlement, signed), voucherPosting(account, -signed));
        lineDates.push(date, date);
      }
    } else {
      const amount = voucherPaise(voucherAmount((note || collection ? line.received : line.paid) ?? 0));
      const discount = collection && !note ? voucherPaise(voucherAmount(line.discount ?? 0)) : 0;
      if (!amount && !discount) continue;
      const invoice = resolveInvoice(collection, voucherText(line.invoiceNo), party);
      const applied = amount + discount;
      const used = [...prior, ...allocations].filter((item) => item.id === invoice.id && item.collection === collection)
        .reduce((sum, item) => sum + item.amountPaise, 0);
      if (applied + used > invoice.duePaise) throw new JournalConflict("Allocation exceeds the outstanding invoice balance.");
      allocations.push({ id: invoice.id, collection, amountPaise: applied });
      if (amount) entries.push(voucherPosting(settlement, collection ? amount : -amount));
      if (discount) {
        const discountAccount = voucherText(header.discountAccount || "Discount");
        if (!discountAccount || [party, settlement].includes(discountAccount)) throw new TypeError("Choose a separate discount account.");
        entries.push(voucherPosting(discountAccount, discount));
      }
      entries.push(voucherPosting(party, collection ? -applied : applied));
    }
  }
  const voucher = { ...header, id, lines };
  return { id, date: direct ? lineDates[0] : cashDocumentDate(header.date), reference: voucherText(header.entryNo || header.refNo || id),
    postedBy, lines: entries, details: { voucherKind: kind, voucher, ...(direct ? { lineDates } : { allocations }) } };
}

function prepareCustomVoucher({ id, header, lines }, postedBy) {
  const party = voucherText(header.partyName);
  const clearing = "Custom Voucher Clearing";
  const from = cashDocumentDate(header.periodFrom);
  const to = cashDocumentDate(header.periodTo);
  if (!party || party === clearing || !["Payable", "Receivable"].includes(header.accountType) ||
      !validJournalDate(from) || !validJournalDate(to) || from > to) {
    throw new TypeError("Choose a party, account type and valid voucher period.");
  }
  const total = voucherPaise(lines.reduce((sum, line) => sum + voucherAmount(line.amount), 0));
  const signed = header.accountType === "Payable" ? total : -total;
  const voucher = { ...header, id, lines };
  return { id, date: cashDocumentDate(header.date), reference: voucherText(header.entryNo || header.refNo || id), postedBy,
    lines: [voucherPosting(party, signed), voucherPosting(clearing, -signed)],
    details: { voucherKind: "custom-voucher", voucher } };
}

function voucherText(value = "", max = 120) {
  if (typeof value !== "string" || value.length > max) throw new TypeError("Invalid voucher text.");
  return value.trim();
}

function voucherAmount(value, min = 0) {
  if (!Number.isFinite(value) || value < min || value > 1e9) throw new TypeError("Invalid voucher amount.");
  return value;
}

function prepareExpense({ id, header, lines }, postedBy) {
  const text = voucherText;
  const snapshot = { id };
  for (const key of ["entryNo", "refNo", "date", "time", "costCenter", "cashAccount", "remarks", "supplier", "gstin",
    "preparedBy", "supplierType", "paymentMode", "workSourceId"]) snapshot[key] = text(header[key], key === "remarks" ? 500 : 120);
  if (!["Cash", "Credit"].includes(snapshot.paymentMode) ||
      !["Local", "Interstate", "Unregistered"].includes(snapshot.supplierType)) throw new TypeError("Choose an expense payment mode and supplier type.");
  const settlement = snapshot.paymentMode === "Credit" ? snapshot.supplier : snapshot.cashAccount;
  if (!settlement) throw new TypeError("Choose the supplier or settlement account.");
  snapshot.lines = lines.map((line, index) => {
    const ledgerHead = text(line.ledgerHead);
    const billDate = text(line.billDate);
    if (!ledgerHead || [settlement.toLowerCase(), "tds payable"].includes(ledgerHead.toLowerCase())) {
      throw new TypeError("Choose a separate expense ledger for each row.");
    }
    if (billDate && !validJournalDate(billDate)) throw new TypeError("Enter a valid expense bill date.");
    const amounts = expenseLineAmounts(Object.fromEntries(["taxable", "gst", "tdsPercent", "tds"]
      .map((key) => [key, voucherAmount(line[key] ?? 0)])));
    if (amounts.total < 0) throw new TypeError("TDS exceeds the expense row total.");
    return { id: `${id}-${index + 1}`, ledgerHead, billDate, billNo: text(line.billNo), hsnCode: text(line.hsnCode),
      remarks: text(line.remarks, 500), ...amounts };
  });
  const totals = expenseTotals(snapshot.lines);
  const netPaise = voucherPaise(totals.invoiceTotal);
  const tdsPaise = voucherPaise(totals.tdsAmount);
  if (tdsPaise && settlement.toLowerCase() === "tds payable") throw new TypeError("Choose a separate settlement ledger.");
  let allocated = 0;
  const postings = snapshot.lines.map((line, index) => {
    const running = expenseTotals(snapshot.lines.slice(0, index + 1));
    const grossPaise = voucherPaise(running.invoiceTotal) + voucherPaise(running.tdsAmount);
    const posting = voucherPosting(line.ledgerHead, grossPaise - allocated);
    allocated = grossPaise;
    return posting;
  });
  postings.push(voucherPosting(settlement, -netPaise), voucherPosting("TDS Payable", -tdsPaise));
  return { id, date: snapshot.date, postedBy, lines: postings.filter((line) => line.creditPaise || line.debitPaise),
    details: { voucherKind: "expense", requestedEntryNo: snapshot.entryNo, voucher: snapshot } };
}

function prepareVoucher(kind, { id, header, lines }, postedBy) {
  const cash = kind.startsWith("cash-");
  const receipt = kind === "cash-receipt";
  const incoming = receipt || kind === "bank-deposit";
  const text = voucherText;
  const amount = voucherAmount;
  const account = text(header[cash ? "cashAccount" : "bankAccount"]);
  if (!account || (cash && !["Cash in Hand", "Scheme Cash"].includes(account))) throw new TypeError("Choose a cash or bank account.");
  const snapshot = { id, date: text(header.date), voucherNo: text(header.voucherNo), refNo: text(header.refNo),
    time: text(header.time), preparedBy: text(header.preparedBy), costCenter: text(header.costCenter),
    handledBy: text(header.handledBy), narration: text(header.narration, 500),
    [cash ? "cashAccount" : "bankAccount"]: account };
  for (const flag of ["showAllAccount", "noPrint", "rateFixed", ...(cash ? ["enableCashAccount"] : [])]) {
    if (header[flag] !== undefined && typeof header[flag] !== "boolean") throw new TypeError("Invalid voucher option.");
    snapshot[flag] = Boolean(header[flag]);
  }
  if (cash) snapshot.openingBalance = amount(header.openingBalance ?? 0, -1e9);
  snapshot.lines = lines.map((line, index) => {
    const headId = text(line?.headId);
    const accountHead = text(line?.accountHead);
    const counterpart = accountHead || headId;
    if (!counterpart || counterpart.toLowerCase() === account.toLowerCase()) throw new TypeError("Choose a different account head for each voucher line.");
    const voucherDate = text(line.voucherDate);
    if (voucherDate && !validJournalDate(voucherDate)) throw new TypeError("Enter a valid line voucher date.");
    return { id: `${id}-${index + 1}`, headId, accountHead, amount: amount(line.amount),
      ...(receipt && { discount: amount(line.discount ?? 0) }),
      remarks: text(line.remarks, 500), voucherNo: text(line.voucherNo), voucherDate };
  });
  const financials = (record) => cash ? cashVoucherFinancials(record, receipt ? "receipt" : "payment") : bankTransactionFinancials(record);
  const paise = voucherPaise;
  const posting = voucherPosting;
  const total = paise(financials(snapshot).totalAmount);
  if (!total) throw new TypeError("Enter a positive voucher total.");
  let previous = 0;
  // Round the running allocation with the screen's display rule so the ledger agrees with the voucher total.
  const allocations = snapshot.lines.map((line, index) => {
    const running = snapshot.lines.slice(0, index + 1);
    const net = receipt
      ? cashVoucherFinancials({ lines: running }).grossAmount - cashVoucherFinancials({ lines: running }).discountAmount
      : bankTransactionFinancials({ lines: running }).totalAmount;
    const current = paise(net);
    const allocated = current - previous;
    previous = current;
    return posting(line.accountHead || line.headId, incoming ? -allocated : allocated);
  });
  return { id, date: snapshot.date, reference: snapshot.voucherNo || snapshot.refNo || id, postedBy,
    lines: [posting(account, incoming ? total : -total), ...allocations.filter((line) => line.debitPaise || line.creditPaise)],
    details: { voucherKind: kind, voucher: snapshot } };
}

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

export function installJournal(db, transaction, resolveInvoice) {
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
    CREATE TABLE IF NOT EXISTS pilot_smith_weight_journals (
      document_id TEXT PRIMARY KEY, journal_id TEXT NOT NULL UNIQUE REFERENCES pilot_journal(id),
      kind TEXT NOT NULL CHECK (kind IN ('receipt', 'payment'))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_jeweller_weight_journals (
      document_id TEXT PRIMARY KEY, journal_id TEXT NOT NULL UNIQUE REFERENCES pilot_journal(id),
      kind TEXT NOT NULL CHECK (kind IN ('receipt', 'payment'))
    ) STRICT;
  `);
  const select = db.prepare("SELECT id, date, reference, posted_by AS postedBy, posted_at AS postedAt FROM pilot_journal WHERE id = ?");
  const selectLines = db.prepare("SELECT account, debit_paise AS debitPaise, credit_paise AS creditPaise FROM pilot_journal_lines WHERE journal_id = ? ORDER BY line_no");
  const insert = db.prepare("INSERT INTO pilot_journal VALUES (?, ?, ?, ?, ?)");
  const insertLine = db.prepare("INSERT INTO pilot_journal_lines VALUES (?, ?, ?, ?, ?)");
  const selectIds = db.prepare(`SELECT j.id FROM pilot_journal j LEFT JOIN pilot_journal_details d USING (id)
    WHERE COALESCE(json_extract(d.details, '$.voucherKind'), '') = ?
      AND json_extract(d.details, '$.invoiceSource') IS NULL
      AND json_extract(d.details, '$.documentSource') IS NULL
    ORDER BY posted_at DESC, j.rowid DESC LIMIT ?`);
  const selectDetails = db.prepare("SELECT details FROM pilot_journal_details WHERE id = ?");
  const expenseCount = db.prepare("SELECT COUNT(*) AS count FROM pilot_journal_details WHERE json_extract(details, '$.voucherKind') = 'expense'");
  const expenseNumber = db.prepare(`SELECT id FROM pilot_journal_details WHERE json_extract(details, '$.voucherKind') = 'expense'
    AND json_extract(details, '$.voucher.entryNo') = ? COLLATE NOCASE`);
  const insertDetails = db.prepare("INSERT INTO pilot_journal_details VALUES (?, ?)");
  const selectReversal = db.prepare("SELECT reversed_by AS reversedBy, reversed_at AS reversedAt, reason FROM pilot_journal_reversals WHERE id = ?");
  const insertReversal = db.prepare("INSERT INTO pilot_journal_reversals VALUES (?, ?, ?, ?)");
  const linkDiamondCash = db.prepare("INSERT INTO pilot_diamond_cash_journals VALUES (?, ?, ?)");
  const managedJournal = db.prepare("SELECT journal_id AS id FROM pilot_diamond_cash_journals WHERE document_id = ?");
  const managedSource = db.prepare("SELECT document_id FROM pilot_diamond_cash_journals WHERE journal_id = ?");
  const smithSource = db.prepare("SELECT document_id FROM pilot_smith_weight_journals WHERE journal_id = ?");
  const linkSmith = db.prepare("INSERT INTO pilot_smith_weight_journals VALUES (?, ?, ?)");
  const jewellerSource = db.prepare("SELECT document_id FROM pilot_jeweller_weight_journals WHERE journal_id = ?");
  const linkJeweller = db.prepare("INSERT INTO pilot_jeweller_weight_journals VALUES (?, ?, ?)");
  const ledgerRows = db.prepare(`
    WITH postings AS (
      SELECT j.id, COALESCE(json_extract(v.details, '$.lineDates[' || l.line_no || ']'), j.date) AS date, j.reference, j.posted_at AS at, l.account,
        COALESCE(json_extract(v.details, '$.documentSource.label'), json_extract(v.details, '$.invoiceSource.label'), REPLACE(json_extract(v.details, '$.voucherKind'), '-', ' '), 'Diamond ' || d.kind, 'Smith weight ' || s.kind, 'Jeweller weight ' || jw.kind, 'Journal Voucher') AS particular,
        l.debit_paise AS debitPaise, l.credit_paise AS creditPaise, l.line_no AS lineNo, 0 AS reversal
      FROM pilot_journal j JOIN pilot_journal_lines l ON l.journal_id = j.id
      LEFT JOIN pilot_diamond_cash_journals d ON d.journal_id = j.id
      LEFT JOIN pilot_smith_weight_journals s ON s.journal_id = j.id
      LEFT JOIN pilot_jeweller_weight_journals jw ON jw.journal_id = j.id
      LEFT JOIN pilot_journal_details v ON v.id = j.id
      WHERE l.account = COALESCE(?, l.account)
      UNION ALL
      SELECT j.id, date(r.reversed_at, '+330 minutes'), j.reference, r.reversed_at, l.account,
        COALESCE(json_extract(v.details, '$.documentSource.label'), json_extract(v.details, '$.invoiceSource.label'), REPLACE(json_extract(v.details, '$.voucherKind'), '-', ' '), 'Diamond ' || d.kind, 'Smith weight ' || s.kind, 'Jeweller weight ' || jw.kind, 'Journal Voucher') || ' reversal',
        l.credit_paise, l.debit_paise, l.line_no, 1
      FROM pilot_journal j JOIN pilot_journal_lines l ON l.journal_id = j.id
      JOIN pilot_journal_reversals r USING (id)
      LEFT JOIN pilot_diamond_cash_journals d ON d.journal_id = j.id
      LEFT JOIN pilot_smith_weight_journals s ON s.journal_id = j.id
      LEFT JOIN pilot_jeweller_weight_journals jw ON jw.journal_id = j.id
      LEFT JOIN pilot_journal_details v ON v.id = j.id
      WHERE l.account = COALESCE(?, l.account)
    )
    SELECT * FROM postings ORDER BY date, at, reversal, id, lineNo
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
  function getVoucher(kind, id) {
    const entry = getJournal(id);
    if (entry?.details?.voucherKind !== kind) return null;
    return { ...entry.details.voucher, postedBy: entry.postedBy, postedAt: entry.postedAt, reversal: entry.reversal };
  }
  function nextExpenseEntryNo() {
    let sequence = expenseCount.get().count + 1;
    let number;
    do {
      number = `EX${String(sequence++).padStart(5, "0")}`;
    } while (expenseNumber.get(number));
    return number;
  }
  const store = {
    hasActiveAllocation(id, collection) {
      return Boolean(db.prepare(`SELECT 1 FROM pilot_journal_details d, json_each(d.details, '$.allocations') a
        WHERE json_extract(a.value, '$.id') = ? AND json_extract(a.value, '$.collection') = ?
        AND NOT EXISTS (SELECT 1 FROM pilot_journal_reversals r WHERE r.id = d.id) LIMIT 1`).get(id, Number(collection)));
    },
    getJournal,
    nextExpenseEntryNo,
    listJournals: () => transaction(() => selectIds.all("", 100).map(({ id }) => getJournal(id))),
    listVouchers: (kind) => transaction(() => selectIds.all(kind, 100).map(({ id }) => getVoucher(kind, id))),
    listReportVouchers: (kind) => selectIds.all(kind, -1).map(({ id }) => getVoucher(kind, id)),
    getVoucher,
    postVoucher(kind, body, postedBy) {
      if (kind === "direct-entry" || kind.startsWith("billwise-")) return transaction(() => {
        const existing = getJournal(body.id);
        if (existing) {
          const snapshot = { ...body.header, id: body.id, lines: body.lines };
          if (existing.postedBy !== postedBy || existing.reversal || existing.details?.voucherKind !== kind ||
              JSON.stringify(existing.details.voucher) !== JSON.stringify(snapshot)) throw new JournalConflict("This entry ID has already been used.");
          return getVoucher(kind, body.id);
        }
        const prior = db.prepare(`SELECT d.details FROM pilot_journal_details d
          WHERE json_extract(d.details, '$.allocations') IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM pilot_journal_reversals r WHERE r.id = d.id)`).all()
          .flatMap(({ details }) => JSON.parse(details).allocations);
        store.postJournal(prepareAccountEntry(kind, body, postedBy, resolveInvoice, prior));
        return getVoucher(kind, body.id);
      });
      store.postJournal(kind === "expense" ? prepareExpense(body, postedBy) :
        kind === "custom-voucher" ? prepareCustomVoucher(body, postedBy) : prepareVoucher(kind, body, postedBy));
      return getVoucher(kind, body.id);
    },
    reverseVoucher(kind, id, audit) {
      const reversed = store.reverseJournal({ id, ...audit }, kind);
      return reversed ? getVoucher(kind, id) : null;
    },
    reverseJournal({ id, reversedBy, reason }, voucherKind) {
      return transaction(() => {
        const existing = getJournal(id);
        if (!existing) return null;
        if (existing.details?.invoiceSource || existing.details?.documentSource) throw new JournalConflict("Reverse this journal from its source document.");
        if (voucherKind && existing.details?.voucherKind !== voucherKind) return null;
        if (!voucherKind && existing.details?.voucherKind) {
          throw new JournalConflict(`Reverse this posting from ${voucherLabels[existing.details.voucherKind]}.`);
        }
        if (managedSource.get(id)) throw new JournalConflict("Reverse this cash posting from its diamond document.");
        if (smithSource.get(id)) throw new JournalConflict("Reverse this posting from Cash for Weight Smith.");
        if (jewellerSource.get(id)) throw new JournalConflict("Reverse this posting from Cash for Weight Jeweller.");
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
        if (details?.voucherKind === "expense") {
          const entryNo = details.requestedEntryNo ||
            (existing?.details?.voucherKind === "expense" ? existing.details.voucher.entryNo : nextExpenseEntryNo());
          const numberOwner = expenseNumber.get(entryNo);
          if (numberOwner && numberOwner.id !== id) throw new JournalConflict("Expense entry number already exists.");
          details.voucher.entryNo = entryNo;
          reference = entryNo;
        }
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
    postDocumentJournalInTransaction({ kind, id, reference, label, postedAt, postedBy, date, entries }) {
      const journalId = invoiceJournalId(kind, id);
      const postingDate = date ? cashDocumentDate(date) : new Date(Date.parse(postedAt) + 330 * 60000).toISOString().slice(0, 10);
      if (!validJournalDate(postingDate)) throw new TypeError("Enter a valid invoice date for the ledger.");
      const lines = entries.filter(([, amount]) => amount !== 0);
      const debits = lines.reduce((sum, [, amount]) => sum + Math.max(0, amount), 0);
      const credits = lines.reduce((sum, [, amount]) => sum + Math.max(0, -amount), 0);
      if (lines.some(([account, amount]) => !account || !Number.isSafeInteger(amount)) ||
          !Number.isSafeInteger(debits) || debits !== credits) throw new TypeError("Invoice ledger amounts do not balance.");
      if (!lines.length) return;
      if (select.get(journalId)) throw new JournalConflict("An invoice ledger posting already exists.");
      insert.run(journalId, postingDate, reference, postedBy, postedAt);
      insertDetails.run(journalId, JSON.stringify({ documentSource: { kind, id, label } }));
      for (const [index, [account, amount]] of lines.entries()) {
        insertLine.run(journalId, index, account, Math.max(0, amount), Math.max(0, -amount));
      }
    },
    reverseDocumentJournalInTransaction(kind, id, { reversedBy, reversedAt, reason }) {
      const journalId = invoiceJournalId(kind, id);
      const details = JSON.parse(selectDetails.get(journalId)?.details ?? "null");
      const source = details?.documentSource ?? details?.invoiceSource;
      if (source?.kind !== kind || source.id !== id || selectReversal.get(journalId)) return;
      insertReversal.run(journalId, reversedBy, reversedAt, reason);
    },
    // These operations participate in the diamond document's existing transaction.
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
    postWeightSettlementInTransaction({ id, date, postedBy, postedAt, amount, account, partyCode, receipt, jeweller }) {
      const paise = Math.round(amount * 100);
      const settlement = `${jeweller ? "Jeweller" : "Smith"} Weight Settlements: ${partyCode}`;
      if (!validJournalDate(date) || !Number.isSafeInteger(paise) || paise <= 0 ||
          !account || account.length > 120 || settlement.length > 120) {
        throw new TypeError("Enter a valid date, settlement amount and cash or bank account.");
      }
      const journalId = `${jeweller ? "jwl" : "smith"}-wt-${createHash("sha256").update(id).digest("hex").slice(0, 48)}`;
      if (select.get(journalId)) throw new JournalConflict("Weight settlement journal ID already exists.");
      insert.run(journalId, date, id, postedBy, postedAt);
      insertLine.run(journalId, 0, account, receipt ? paise : 0, receipt ? 0 : paise);
      insertLine.run(journalId, 1, settlement, receipt ? 0 : paise, receipt ? paise : 0);
      (jeweller ? linkJeweller : linkSmith).run(id, journalId, receipt ? "receipt" : "payment");
      return journalId;
    },
    reverseWeightSettlementInTransaction(id, journalId, { reversedBy, reversedAt, reason }, jeweller) {
      if ((jeweller ? jewellerSource : smithSource).get(journalId)?.document_id !== id) {
        throw new JournalConflict("The linked weight settlement journal could not be verified.");
      }
      insertReversal.run(journalId, reversedBy, reversedAt, reason);
    },
    listLedgerRows: () => ledgerRows.all(null, null),
    listDayAccountRows() {
      const metadata = db.prepare(`
        SELECT j.id, j.posted_by AS postedBy,
          COALESCE(json_extract(d.details, '$.documentSource.id'), json_extract(d.details, '$.invoiceSource.id')) AS sourceId,
          json_extract(d.details, '$.documentSource.kind') AS sourceKind,
          json_extract(d.details, '$.voucher.preparedBy') AS preparedBy,
          json_extract(d.details, '$.voucher.invoiceNo') AS invoiceNo,
          COALESCE(json_extract(d.details, '$.voucher.paymentMode'), json_extract(d.details, '$.voucher.mode')) AS paymentMode,
          COALESCE(json_extract(d.details, '$.voucher.paymentReference'), json_extract(d.details, '$.voucher.refNo')) AS paymentRef,
          json_extract(d.details, '$.voucher.costCenter') AS costCenter
        FROM pilot_journal j LEFT JOIN pilot_journal_details d USING (id)
      `).all();
      const byId = new Map(metadata.map(({ id, ...fields }) => [id, fields]));
      return store.listLedgerRows().map((row) => ({ ...row, ...byId.get(row.id) }));
    },
    listCashRows: () => ledgerRows.all(cashAccount, cashAccount).map(({ account, ...row }) => row),
    getJournalBalances() {
      return balances.all().map((row) => ({ ...row }));
    }
  };
  return store;
}
