import { renderInvoiceCopy } from "../src/shared/invoice-copy.js";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const money = (value) => currency.format(value ?? 0);
const grams = (value) => `${Number(value ?? 0).toFixed(4)} g`;
const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

function table(headers, rows) {
  const cells = (values, tag) => values.map((value) => `<${tag}>${escape(value)}</${tag}>`).join("");
  return `<div class="table-wrap"><table><thead><tr>${cells(headers, "th")}</tr></thead><tbody>${rows.map((row) =>
    `<tr>${cells(row, "td")}</tr>`).join("")}</tbody></table></div>`;
}

export function printPilotInvoice(sale) {
  const exchanges = sale.exchangeLines ?? [];
  const returns = sale.returnLines ?? [];
  const lines = [...sale.lines, ...exchanges.map((line) => ({ ...line, amount: -line.amount,
    itemName: `Exchange · ${line.itemName}` })), ...returns.map((line) => ({ ...line,
    amount: sale.lines.length ? -line.amount : line.amount, itemName: `Return · ${line.itemName}` }))];
  const payments = sale.payment;
  const names = { cash: "Cash", gpay: "Google Pay", card: "Card", bank: "Bank", other: "Other" };
  const modes = Object.entries(names).filter(([key]) => payments?.breakup[key]).map(([key, name]) =>
    `${name} ${money(payments.breakup[key] / 100)}`);
  if (payments?.breakup.reference) modes.push(payments.breakup.reference);
  const copy = renderInvoiceCopy({
    id: escape(sale.header?.billNo || sale.id),
    date: escape(sale.header?.date || new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short"
    }).format(new Date(sale.postedAt))),
    time: escape(sale.header?.time || ""),
    customer: escape(sale.customer?.name || "—"),
    phone: escape(sale.customer?.phone || ""),
    address: escape(sale.customer?.address || ""),
    staffName: escape(sale.header?.staffName || sale.postedBy),
    staffId: escape(sale.header?.staffId || ""),
    rateSnapshot: [...new Set(lines.map(({ rate }) => money(rate)))].join(", "),
    paymentMode: escape(modes.join(" · ") || "Unpaid"),
    lines: lines.map((line) => ({ ...line, itemName: [line.itemName, line.barcode].filter(Boolean).join(" · ") })),
    discount: ((sale.discountPaise ?? 0) + (sale.couponPaise ?? 0)) / 100,
    taxAmount: lines.reduce((total, line) => total + line.tax, 0),
    amount: sale.totalPaise / 100,
    paid: (payments?.receivedPaise ?? 0) / 100,
    balance: (payments?.balancePaise ?? sale.totalPaise) / 100
  }, {
    table, money, grams,
    documentStatus: [sale.reversal ? "Reversed invoice" : "", sale.originalSaleId ?
      `Original invoice ${escape(sale.originalSaleId)}` : ""].filter(Boolean).join(" · "),
    balanceLabel: payments?.refundPaise ? "Refund due" : "Balance"
  });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Goldland invoice</title>
<link rel="stylesheet" href="/src/styles.css"><script type="module" src="/pilot/print.js"></script>
<body><button id="print-invoice" class="primary no-print" type="button">Print customer copy</button>${copy}</body></html>`;
}

export function printPilotTestInvoice() {
  return printPilotInvoice({
    id: "TEST PRINT",
    header: { date: "01/01/2026", staffName: "Print Setup" },
    customer: { name: "Sample only" },
    lines: [{ itemName: "Sample item", barcode: "TEST", qty: 1, gross: 1, net: 1, rate: 1000,
      va: 0, makingCharge: 0, tax: 30, amount: 1030 }],
    totalPaise: 103000,
    payment: { breakup: { cash: 103000 }, receivedPaise: 103000, balancePaise: 0 }
  });
}
