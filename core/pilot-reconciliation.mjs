import { billFinancials, calculatePurchaseFinancials, directPurchaseFinancials } from "../src/shared/invoice-calculations.js";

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
    const sections = { sales: lines ?? [], exchange: trade?.exchangeLines ?? [], return: trade?.returnLines ?? [] };
    const basePaise = Math.round(billFinancials({ sections }).invoiceTotal * 100);
    const adjustments = trade?.adjustmentsPaise;
    const expected = billFinancials({
      sections: { sales: [{ amount: basePaise }], exchange: [], return: [] },
      adjustments: { coupon: trade?.couponPaise, salesOrder: adjustments?.salesOrder },
      totals: { ...adjustments, flatDiscount: invoice.discountPaise, billAmountRoundOff: trade?.roundOffPaise },
      paymentBreakup: payment?.breakup
    });
    if (!lines || expected.invoiceTotal !== invoice.totalPaise) {
      exceptions.push({ source: invoice.id, issue: "Invoice amount differs from its saved lines." });
    }
    const received = expected.cashReceived;
    const due = expected.refundAmount ? 0 : expected.balance;
    if (payment && (payment.receivedPaise !== received || payment.balancePaise !== expected.balance ||
                    payment.refundPaise !== expected.refundAmount)) {
      exceptions.push({ source: invoice.id, issue: "Payment or balance differs from its saved breakdown." });
    }
    if (invoice.reversed) {
      sales.reversed += 1;
      continue;
    }
    sales.posted += 1;
    sales.invoicedPaise += invoice.totalPaise;
    sales.receivedPaise += received;
    sales.duePaise += due;
    sales.refundDuePaise += expected.refundAmount;
    for (const mode of modes) paymentTotalsPaise[mode] += payment?.breakup[mode] ?? 0;
  }
  if (Object.values(sales).some((value) => !Number.isSafeInteger(value))) throw new RangeError("Reconciliation totals exceed the supported range.");
  const stock = db.prepare(`
    SELECT COUNT(*) AS tags, COALESCE(SUM(s.gross_units - s.stone_units), 0) AS netUnits,
      COUNT(a.barcode) AS soldTags, COALESCE(SUM(CASE WHEN a.barcode IS NOT NULL THEN s.gross_units - s.stone_units ELSE 0 END), 0) AS soldNetUnits,
      COUNT(w.barcode) AS pendingWorkTags, COALESCE(SUM(CASE WHEN w.barcode IS NOT NULL THEN s.gross_units - s.stone_units ELSE 0 END), 0) AS pendingWorkNetUnits,
      COALESCE(SUM(h.barcode IS NOT NULL OR ir.intake_id IS NOT NULL OR rf.barcode IS NOT NULL), 0) AS removedTags,
      COALESCE(SUM(CASE WHEN h.barcode IS NOT NULL OR ir.intake_id IS NOT NULL OR rf.barcode IS NOT NULL THEN s.gross_units - s.stone_units ELSE 0 END), 0) AS removedNetUnits,
      COALESCE(SUM(a.barcode IS NULL AND w.barcode IS NULL AND h.barcode IS NULL AND ir.intake_id IS NULL AND rf.barcode IS NULL), 0) AS availableTags,
      COALESCE(SUM(CASE WHEN a.barcode IS NULL AND w.barcode IS NULL AND h.barcode IS NULL AND ir.intake_id IS NULL AND rf.barcode IS NULL
        THEN s.gross_units - s.stone_units ELSE 0 END), 0) AS availableNetUnits
    FROM tagged_stock s LEFT JOIN sale_tags a USING (barcode)
    LEFT JOIN pilot_refinery_closed_tags rf ON rf.barcode = s.barcode
    LEFT JOIN pilot_work_tags w ON w.barcode = s.barcode AND w.return_id IS NULL AND rf.barcode IS NULL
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
  const transfers = db.prepare(`
    WITH active_moves AS (
      SELECT d.id, json_extract(line.value, '$.barcode') AS barcode,
        json_extract(line.value, '$.toLocation') AS destination,
        ROW_NUMBER() OVER (PARTITION BY json_extract(line.value, '$.barcode') ORDER BY d.rowid DESC) AS latest
      FROM pilot_stock_documents d, json_each(d.snapshot, '$.lines') line
      WHERE d.reversal IS NULL AND json_extract(d.snapshot, '$.kind') = 'item-transfer'
    )
    SELECT m.id AS source, m.barcode FROM active_moves m
    LEFT JOIN pilot_stock_locations l USING (barcode)
    WHERE m.latest = 1 AND COALESCE(l.location, 'Main Stock') IS NOT m.destination
    UNION ALL
    SELECT 'stock', l.barcode FROM pilot_stock_locations l
    WHERE NOT EXISTS (SELECT 1 FROM active_moves m WHERE m.barcode = l.barcode)
  `).all();
  for (const { source, barcode } of transfers) {
    exceptions.push({ source, issue: `Tag ${barcode} location differs from its active transfer history.` });
  }
  const purchases = { posted: 0, reversed: 0, invoicedPaise: 0, paidPaise: 0, balancePaise: 0 };
  const purchaseReturns = { posted: 0, reversed: 0, invoicedPaise: 0, paidPaise: 0, balancePaise: 0 };
  const purchaseRows = db.prepare(`
    SELECT p.invoice AS snapshot, r.intake_id IS NOT NULL AS reversed, 0 AS is_return
      FROM pilot_purchase_invoices p LEFT JOIN pilot_intake_reversals r ON r.intake_id = p.id
    UNION ALL
    SELECT snapshot, reversal IS NOT NULL, 1 FROM pilot_stock_documents WHERE kind = 'purchase-return'
  `).iterate();
  const paise = (amount) => Math.round(Number(Number(amount || 0).toFixed(2)) * 100);
  for (const row of purchaseRows) {
    const record = JSON.parse(row.snapshot);
    const target = row.is_return ? purchaseReturns : purchases;
    const direct = ["direct", "direct-purchase-return"].includes(record.kind);
    const inputs = record.amounts || record.header?.amounts || {};
    const calculated = direct ? directPurchaseFinancials({ ...inputs, lines: record.lines }) : calculatePurchaseFinancials(record.lines, inputs);
    if (["invoiceTotal", "payment", "accountBalance", "gstVat"].some((field) =>
      paise(calculated[field]) !== paise(record.financials[field]))) {
      exceptions.push({ source: record.id, issue: "Purchase figures differ from the saved lines and payment." });
    }
    if (row.reversed) {
      target.reversed += 1;
      continue;
    }
    const invoiced = paise(record.financials.invoiceTotal);
    const paid = row.is_return && !direct ? (record.header.paymentMode === "Cash" ? invoiced : 0) : paise(record.financials.payment);
    target.posted += 1;
    target.invoicedPaise += invoiced;
    target.paidPaise += paid;
    target.balancePaise += invoiced - paid;
  }
  const journal = db.prepare(`
    SELECT journal_id AS source FROM pilot_journal_lines GROUP BY journal_id
    HAVING SUM(debit_paise) <> SUM(credit_paise)
  `).all();
  for (const { source } of journal) exceptions.push({ source, issue: "Ledger debits and credits do not balance." });
  return { sales, paymentTotalsPaise, purchases, purchaseReturns, stock: { ...stock }, exceptions };
}
