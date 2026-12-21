export function renderInvoiceCopy(bill, { table, grams, money, documentStatus = "", balanceLabel = "Balance", paidLabel = "Cash Received" }) {
  if (!bill) return `<p class="soft-note">No bill available yet.</p>`;
  const lines = bill.lines || [bill.line];
  return `
    <article class="invoice-copy" id="printableInvoice">
      <header>
        <div>
          <h2>MT GOLD LAND</h2>
          <p>M.T Plaza, Ooty Road</p>
          <p>Customer Copy</p>
        </div>
        <div>
          <strong>${bill.id}</strong>
          <span>${bill.date} ${bill.time}</span>
        </div>
      </header>
      ${documentStatus ? `<p class="invoice-note">${documentStatus}</p>` : ""}
      <section class="invoice-meta">
        <span><strong>Customer</strong>${bill.customer}</span>
        <span><strong>Handled By</strong>${bill.staffName || "-"} (${bill.staffId || "-"})</span>
        <span><strong>Phone</strong>${bill.phone || "-"}</span>
        <span><strong>Address</strong>${bill.address || "-"}</span>
        <span><strong>Rate Used</strong>${bill.rateSnapshot}</span>
        <span><strong>Payment</strong>${bill.paymentMode || "Cash"}</span>
      </section>
      ${table(["Item", "Qty", "Gross", "Stone", "Wastage", "Net", "Rate", "VA%", "Making Charge", "Tax", "Amount"], lines.map((line) => [line.itemName, line.qty, grams(line.gross), grams(line.stone), grams(line.wastage), grams(line.net), money(line.rate), line.va, money(line.makingCharge), money(line.tax), money(line.amount)]))}
      <footer>
        <div>
          <span>Discount</span>
          <strong>${money(bill.discount)}</strong>
        </div>
        <div>
          <span>Tax</span>
          <strong>${money(bill.taxAmount)}</strong>
        </div>
        <div>
          <span>Bill Amount</span>
          <strong>${money(bill.amount)}</strong>
        </div>
        <div>
          <span>${paidLabel}</span>
          <strong>${money(bill.paid)}</strong>
        </div>
        <div>
          <span>${balanceLabel}</span>
          <strong>${money(bill.balance)}</strong>
        </div>
      </footer>
      <p class="invoice-note">Thank you. Please keep this bill for exchange, return, and service reference.</p>
    </article>
  `;
}
