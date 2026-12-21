import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { auditDiamondCash, backfillDiamondCash } from "../core/diamond-cash-backfill.mjs";
import { installJournal } from "../core/journal-store.mjs";

test("cash backfill preserves manual matches, skips ambiguities, and posts confirmed gaps once", () => {
  const directory = mkdtempSync(join(tmpdir(), "goldland-diamond-backfill-"));
  const path = join(directory, "test.sqlite");
  const db = new DatabaseSync(path);
  try {
    const journal = installJournal(db, (write) => write());
    assert.deepEqual(auditDiamondCash(path), []);
    db.exec(`CREATE TABLE pilot_diamond_documents (
      sequence INTEGER PRIMARY KEY, id TEXT UNIQUE, kind TEXT, snapshot TEXT, reversal TEXT
    )`);
    const add = db.prepare("INSERT INTO pilot_diamond_documents(id, kind, snapshot, reversal) VALUES (?, ?, ?, ?)");
    const date = "2026-12-10";
    const postedAt = "2026-12-10T05:00:00Z";
    const reversal = { reversedBy: "manager", reversedAt: "2026-12-12T10:00:00Z", reason: "Returned in error" };
    const createDocument = (id, amount, { refund = false, reversed = false, paymentMode = "Cash" } = {}) => {
      const kind = refund ? "DMD Sales Return" : "DMD Sales WholeSales";
      const document = { id, kind, header: { date, paymentMode }, postedBy: "counter", postedAt,
        financials: refund ? { cashPayment: amount } : { cash: amount } };
      add.run(id, kind, JSON.stringify(document), reversed ? JSON.stringify(reversal) : null);
    };
    const manualReceipt = (id, reference, debitPaise) => journal.postJournal({ id, date, reference, postedBy: "office",
      lines: [{ account: "Cash in Hand", debitPaise }, { account: "Diamond Customer Settlements", creditPaise: debitPaise }] });
    createDocument("manual-already", 100);
    createDocument("ambiguous", 200);
    createDocument("missing-sale", 300.25);
    createDocument("missing-refund", 45.55, { refund: true, reversed: true });
    createDocument("bank-sale", 50, { paymentMode: "Bank" });
    manualReceipt("manual-exact", "manual-already", 10000);
    manualReceipt("manual-review", "unspecified", 20000);
    const review = { reviewedBy: "office", documents: [
      { id: "manual-already", evidence: "Existing voucher checked" },
      { id: "missing-sale", evidence: "Original invoice and daily cash register checked" },
      { id: "missing-refund", evidence: "Original refund and reversal vouchers checked" }
    ] };
    const statuses = () => Object.fromEntries(auditDiamondCash(path).map(({ id, status }) => [id, status]));
    assert.deepEqual(statuses(), { "manual-already": "matched-existing", ambiguous: "review",
      "missing-sale": "unverified-missing", "missing-refund": "unverified-missing" });
    assert.throws(() => backfillDiamondCash(path, { ...review, documents: [
      ...review.documents, { id: "ambiguous", evidence: "Competing amount" }
    ] }), /cannot be verified/);
    assert.equal(journal.listCashRows().length, 2);
    assert.deepEqual(backfillDiamondCash(path, review).map(({ status }) => status),
      ["matched-existing", "backfilled", "backfilled"]);
    const cash = journal.listCashRows();
    assert.deepEqual(cash.filter(({ reference }) => reference === "missing-sale")
      .map(({ debitPaise, creditPaise }) => [debitPaise, creditPaise]), [[30025, 0]]);
    assert.deepEqual(cash.filter(({ reference }) => reference === "missing-refund")
      .map(({ debitPaise, creditPaise, reversal }) => [debitPaise, creditPaise, reversal]),
    [[0, 4555, 0], [4555, 0, 1]]);
    assert.deepEqual(backfillDiamondCash(path, review).map(({ status }) => status),
      ["matched-existing", "already-linked", "already-linked"]);
    assert.deepEqual(journal.listCashRows(), cash);
    assert.equal(journal.getJournalBalances().find(({ account }) => account === "Cash in Hand").balancePaise, 60025);
    manualReceipt("duplicate-entered-later", "missing-sale", 30025);
    assert.equal(statuses()["missing-sale"], "review");
    assert.throws(() => backfillDiamondCash(path, review), /cannot be verified/);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
