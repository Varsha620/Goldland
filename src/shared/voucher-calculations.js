function voucherSum(lines, field) {
  return lines.reduce((total, line) => total + Number(line?.[field] || 0), 0);
}

export function pdcAllocationBalance(billAmount, paid, received) {
  return billAmount - paid - received;
}

export function pdcFinancials(record = {}, type = record.type || "submission") {
  const lines = record.lines || [];
  if (type === "submission" || type === "clearance") return { totalAmount: voucherSum(lines, "amount") };
  const chequeAmount = Number(record.chequeAmount || 0);
  if (["receipt", "issue", "pdcRequest"].includes(type)) {
    const totalAmount = voucherSum(lines, "received");
    return { totalAmount, chequeAmount, balanceAmount: chequeAmount - totalAmount };
  }
  if (type === "bounce") return { totalAmount: voucherSum(lines, "amount"),
    totalServiceChargeBank: voucherSum(lines, "serviceChargeBank"), totalServiceChargeParty: voucherSum(lines, "serviceChargeParty") };
  return { totalAmount: chequeAmount };
}

export function bankTransactionFinancials(record) {
  return { totalAmount: voucherSum(record.lines || [], "amount") };
}

export function expenseLineAmounts(line) {
  const taxable = Number(line.taxable || 0);
  const gst = Number(line.gst || 0);
  const tdsPercent = Number(line.tdsPercent || 0);
  const tds = Number(line.tds || (taxable * tdsPercent / 100) || 0);
  return { taxable, gst, tdsPercent, tds, total: taxable + gst - tds };
}

export function expenseTotals(lines) {
  return { billAmount: voucherSum(lines, "taxable"), gstAmount: voucherSum(lines, "gst"),
    tdsAmount: voucherSum(lines, "tds"), invoiceTotal: voucherSum(lines, "total") };
}

export function cashVoucherFinancials(record = {}, type = "receipt") {
  const lines = record.lines || [];
  const grossAmount = voucherSum(lines, "amount");
  const discountAmount = type === "receipt" ? voucherSum(lines, "discount") : 0;
  const totalAmount = Math.max(0, grossAmount - discountAmount);
  const openingBalance = Number(record.openingBalance || 0);
  const closingBalance = type === "payment" ? openingBalance - totalAmount : openingBalance + totalAmount;
  return { grossAmount, discountAmount, totalAmount, openingBalance, closingBalance };
}
