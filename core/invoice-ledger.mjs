const cash = "Cash in Hand";
const paymentAccounts = { cash, gpay: "UPI Clearing", card: "Card Clearing", bank: "Bank Clearing", other: "Other Payment Clearing" };

function paise(value) {
  return Math.round(Number(Number(value || 0).toFixed(2)) * 100);
}

export function saleLedgerEntries({ lines, returnLines, exchangeLines, customer, discountPaise, roundOffPaise = 0, totalPaise, breakup,
  adjustmentsPaise = {} }) {
  const party = customer?.name || "Walk-in Customer Settlements";
  const netCharge = (key) => paise(lines.reduce((sum, item) => sum + Number(item[key] || 0), 0)) -
    paise(returnLines.reduce((sum, item) => sum + Number(item[key] || 0), 0));
  const tax = netCharge("tax");
  const cess = netCharge("cessAmount");
  const exchange = paise(exchangeLines.reduce((sum, line) => sum + line.amount, 0));
  const { salesOrder = 0, addition = 0, rateDifference = 0, dmdAmount = 0, kfcGstAmount = 0 } = adjustmentsPaise;
  const grossSales = totalPaise + exchange + discountPaise + salesOrder - addition - rateDifference - dmdAmount - kfcGstAmount;
  const entries = [[party, totalPaise + roundOffPaise], ["Exchange Stock", exchange], ["Discount", discountPaise], ["Round Off", -roundOffPaise],
      ["Sales", -(grossSales - tax - cess)], ["Output Tax", -tax], ["Output Cess", -cess],
      ["Customer Advances", salesOrder], ["Sales Additions", -addition], ["Sales Rate Difference", -rateDifference],
      ["Diamond Sales", -dmdAmount], ["Output Tax", -kfcGstAmount]];
  for (const [mode, account] of Object.entries(paymentAccounts)) {
    const payment = breakup[mode] || 0;
    if (payment) entries.push([account, payment], [party, -payment]);
  }
  return entries;
}

export function purchaseLedgerEntries(document, returning = false) {
  const { financials, header, supplier, kind } = document;
  const total = paise(financials.invoiceTotal);
  const tax = paise(financials.gstVat);
  const cess = paise(financials.cess);
  const direction = returning ? -1 : 1;
  const payment = kind === "purchase-return"
    ? (header.paymentMode === "Cash" ? total : 0)
    : paise(financials.payment);
  const account = header?.paymentMode === "Bank" ? (header.bankAccount || "Bank Clearing") : cash;
  const party = supplier || "Supplier Settlements";
  return [[party, -direction * total], ["Purchase", direction * (total - tax - cess)],
    ["Input Tax", direction * tax], ["Input Cess", direction * cess],
    [party, direction * payment], [account, -direction * payment]];
}
