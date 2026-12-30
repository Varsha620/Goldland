export function installSharedAudit(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS pilot_utility_events (
    id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, reference TEXT NOT NULL
  ) STRICT`);
  const insert = db.prepare("INSERT INTO pilot_utility_events (at, actor, action, reference) VALUES (?, ?, ?, ?)");
  return (actor, action, reference = "") => insert.run(new Date().toISOString(), actor, action, reference);
}

export function readSharedDiagnostics(db) {
  const count = (table) => db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
  const integrity = db.prepare("PRAGMA quick_check").all().every(({ quick_check }) => quick_check === "ok");
  const missingReferences = db.prepare("PRAGMA foreign_key_check").all().length;
  const invalidTotals = db.prepare(`SELECT COUNT(*) AS count FROM (
    SELECT journal_id FROM pilot_journal_lines GROUP BY journal_id
    HAVING SUM(debit_paise) <> SUM(credit_paise)
  )`).get().count;
  const duplicateBarcodes = db.prepare(`SELECT COUNT(*) AS count FROM (
    SELECT UPPER(TRIM(barcode)) FROM tagged_stock GROUP BY UPPER(TRIM(barcode)) HAVING COUNT(*) > 1
  )`).get().count;
  return { integrity, missingReferences, invalidTotals, duplicateBarcodes, sales: count("sales"), purchases: count("pilot_purchase_invoices"),
    stockTags: count("tagged_stock"), journals: count("pilot_journal") };
}

export function readSharedAudit(db) {
  return db.prepare(`
    SELECT at, actor, action, reference FROM (
      SELECT at, actor, action, reference FROM pilot_utility_events
      UNION ALL SELECT s.posted_at, p.username, 'Sale posted', s.sale_id FROM sales s JOIN sale_posters p USING (sale_id)
      UNION ALL SELECT reversed_at, username, 'Sale reversed', sale_id FROM sale_reversals
      UNION ALL SELECT posted_at, posted_by, 'Stock intake posted', reference FROM stock_intakes
      UNION ALL SELECT reversed_at, reversed_by, 'Stock intake reversed', intake_id FROM pilot_intake_reversals
      UNION ALL SELECT posted_at, posted_by, 'Journal posted', reference FROM pilot_journal
      UNION ALL SELECT r.reversed_at, r.reversed_by, 'Journal reversed', j.reference
        FROM pilot_journal_reversals r JOIN pilot_journal j USING (id)
    ) ORDER BY at DESC, action, reference LIMIT 200
  `).all();
}
