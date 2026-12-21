const modes = ["cash", "gpay", "card", "bank", "other"];

export function readPilotReconciliation(db) {
  const invoices = db.prepare(`
    SELECT s.sale_id AS id, COALESCE(json_extract(x.snapshot, '$.totalPaise'), s.total_paise) AS totalPaise,
           d.lines, p.snapshot, x.snapshot AS trade,
           COALESCE(t.discount_paise, 0) AS discountPaise, r.sale_id IS NOT NULL AS reversed
    FROM sales s LEFT JOIN sale_invoice_details d USING (sale_id)
    LEFT JOIN sale_payments p USING (sale_id) LEFT JOIN sale_reversals r USING (sale_id)
    LEFT JOIN sale_terms t USING (sale_id)
    LEFT JOIN pilot_sale_trade x USING (sale_id)
    ORDER BY s.sale_id
  `).iterate();
  const sales = { posted: 0, reversed: 0, invoicedPaise: 0, receivedPaise: 0, duePaise: 0, refundDuePaise: 0 };
  const paymentTotalsPaise = Object.fromEntries(modes.map((mode) => [mode, 0]));
  const exceptions = [];
  for (const invoice of invoices) {
    const lines = JSON.parse(invoice.lines ?? "null");
    const payment = JSON.parse(invoice.snapshot ?? "null");
    const trade = JSON.parse(invoice.trade ?? "null");
    const sum = (rows = []) => rows.reduce((total, { amount }) => total + Math.round(amount * 100), 0);
    if (!lines || sum(lines) - sum(trade?.exchangeLines) - sum(trade?.returnLines) - invoice.discountPaise !== invoice.totalPaise) {
      exceptions.push({ source: invoice.id, issue: "Invoice amount differs from its saved lines." });
    }
    const received = modes.reduce((sum, mode) => sum + (payment?.breakup[mode] ?? 0), 0);
    const due = invoice.totalPaise - received;
    if (payment && (payment.receivedPaise !== received || payment.balancePaise !== Math.abs(due) ||
                    payment.refundPaise !== Math.max(-due, 0))) {
      exceptions.push({ source: invoice.id, issue: "Payment or balance differs from its saved breakdown." });
    }
    if (invoice.reversed) {
      sales.reversed += 1;
      continue;
    }
    sales.posted += 1;
    sales.invoicedPaise += invoice.totalPaise;
    sales.receivedPaise += received;
    sales.duePaise += Math.max(0, due);
    sales.refundDuePaise += Math.max(0, -due);
    for (const mode of modes) paymentTotalsPaise[mode] += payment?.breakup[mode] ?? 0;
  }
  if (Object.values(sales).some((value) => !Number.isSafeInteger(value))) throw new RangeError("Reconciliation totals exceed the supported range.");
  const stock = db.prepare(`
    SELECT COUNT(*) AS tags, COALESCE(SUM(s.gross_units - s.stone_units), 0) AS netUnits,
      COUNT(a.barcode) AS soldTags, COALESCE(SUM(CASE WHEN a.barcode IS NOT NULL THEN s.gross_units - s.stone_units ELSE 0 END), 0) AS soldNetUnits,
      COUNT(w.barcode) AS pendingWorkTags, COALESCE(SUM(CASE WHEN w.barcode IS NOT NULL THEN s.gross_units - s.stone_units ELSE 0 END), 0) AS pendingWorkNetUnits,
      COALESCE(SUM(h.barcode IS NOT NULL OR ir.intake_id IS NOT NULL), 0) AS removedTags,
      COALESCE(SUM(CASE WHEN h.barcode IS NOT NULL OR ir.intake_id IS NOT NULL THEN s.gross_units - s.stone_units ELSE 0 END), 0) AS removedNetUnits,
      COALESCE(SUM(a.barcode IS NULL AND w.barcode IS NULL AND h.barcode IS NULL AND ir.intake_id IS NULL), 0) AS availableTags,
      COALESCE(SUM(CASE WHEN a.barcode IS NULL AND w.barcode IS NULL AND h.barcode IS NULL AND ir.intake_id IS NULL
        THEN s.gross_units - s.stone_units ELSE 0 END), 0) AS availableNetUnits
    FROM tagged_stock s LEFT JOIN sale_tags a USING (barcode)
    LEFT JOIN pilot_work_tags w ON w.barcode = s.barcode AND w.return_id IS NULL
    LEFT JOIN pilot_stock_holds h ON h.barcode = s.barcode
    LEFT JOIN stock_intake_tags it ON it.barcode = s.barcode
    LEFT JOIN pilot_intake_reversals ir ON ir.intake_id = it.intake_id
  `).get();
  if (stock.tags !== stock.soldTags + stock.pendingWorkTags + stock.availableTags + stock.removedTags ||
      stock.netUnits !== stock.soldNetUnits + stock.pendingWorkNetUnits + stock.availableNetUnits + stock.removedNetUnits) {
    exceptions.push({ source: "stock", issue: "Available, sold, removed and work-order custody do not reconcile to tagged stock." });
  }
  const movements = db.prepare(`
    WITH issued AS (
      SELECT j.value AS line, d.sale_id FROM sale_invoice_details d
      JOIN sale_tags a USING (sale_id) JOIN json_each(d.lines) j
      WHERE json_extract(j.value, '$.barcode') = a.barcode
    )
    SELECT a.sale_id AS source, a.barcode FROM sale_tags a JOIN tagged_stock s USING (barcode)
    LEFT JOIN issued i ON i.sale_id = a.sale_id AND json_extract(i.line, '$.barcode') = a.barcode
    WHERE i.line IS NULL
       OR ROUND(json_extract(i.line, '$.gross') * 10000) <> s.gross_units
       OR ROUND(json_extract(i.line, '$.stone') * 10000) <> s.stone_units
  `).all();
  for (const { source, barcode } of movements) {
    exceptions.push({ source, issue: `Sold tag ${barcode} differs from its posted invoice line.` });
  }
  const custody = db.prepare(`
    SELECT w.order_id AS source, w.barcode FROM pilot_work_tags w
    JOIN tagged_stock s USING (barcode) WHERE w.return_id IS NULL
      AND (w.gross_units <> s.gross_units OR w.stone_units <> s.stone_units)
  `).all();
  for (const { source, barcode } of custody) {
    exceptions.push({ source, issue: `Tag ${barcode} differs from its pending work-order weight.` });
  }
  return { sales, paymentTotalsPaise, stock: { ...stock }, exceptions };
}
