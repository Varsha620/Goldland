export function normalizePaymentBreakup(paymentBreakup = {}) {
  return {
    cash: Number(paymentBreakup.cash || 0),
    gpay: Number(paymentBreakup.gpay || 0),
    card: Number(paymentBreakup.card || 0),
    bank: Number(paymentBreakup.bank || 0),
    other: Number(paymentBreakup.other || 0),
    reference: paymentBreakup.reference || ""
  };
}

export function calculateBillLine(line, sectionKey = "sales", fallbackAmount = 0) {
  const isWeightDeductSection = (sectionKey === "exchange" || sectionKey === "purchase");
  const wStn = Math.max(0, Number(line.gross || 0) - Number(line.stone || 0));

  let lessWeight = Number(line.lessWeight || 0);
  if (isWeightDeductSection && Number(line.lessPct || 0) > 0) {
    lessWeight = Math.max(0, wStn - Number(line.mudLess || 0)) * (Number(line.lessPct || 0) / 100);
  }

  let touchLess = Number(line.touchLess || 0);
  const wLess = Math.max(0, wStn - Number(line.mudLess || 0) - lessWeight);
  if (isWeightDeductSection && Number(line.touchPct || 0) > 0 && Number(line.touchPct || 0) < 100) {
    touchLess = wLess * (1 - Number(line.touchPct || 0) / 100);
  }

  const net = isWeightDeductSection
    ? Math.max(0, wLess - touchLess)
    : wStn;

  const rate = Number(line.rate || 0);
  const metalValue = net * rate;
  const makingChargeWeight = calculateMakingChargeWeight(net, line.va, sectionKey);
  const manualMc = resolveMakingChargePair(line, net, rate, makingChargeWeight, sectionKey);
  const makingCharge = manualMc.makingCharge;
  const vaAmount = makingCharge;
  const vaAfterDiscount = Math.max(0, vaAmount - (vaAmount * (Number(line.vaDiscountPct || 0) / 100)));
  const rateLess = (sectionKey === "exchange" || sectionKey === "purchase") ? metalValue * (Number(line.rateLessPct || 0) / 100) : 0;
  const stoneCharge = Number(line.stoneCharge || 0);
  const beforeTax = Math.max(0, metalValue + makingCharge + stoneCharge - rateLess - Number(line.discount || 0));
  const tax = sectionKey === "exchange" ? 0 : beforeTax * (Number(line.taxPct || 0) / 100);
  const cessAmount = beforeTax * (Number(line.cessPct || 0) / 100);
  const amount = Math.round(beforeTax + tax + cessAmount);
  const computedAmount = amount || Number(fallbackAmount || 0);
  return {
    ...line,
    lessWeight,
    touchLess,
    net,
    metalValue,
    makingChargeWeight,
    mcPerGm: manualMc.mcPerGm,
    vaAmount,
    vaAfterDiscount,
    makingCharge,
    totalMc: makingCharge,
    tax,
    cessAmount,
    amount: computedAmount,
    itemTotal: computedAmount
  };
}

export function calculateMakingChargeWeight(netWeight, vaPercent, sectionKey = "sales") {
  if (sectionKey === "exchange") return 0;
  return Number(netWeight || 0) * (Number(vaPercent || 0) / 100);
}

export function calculateMakingChargeAmount(makingChargeWeight, rate) {
  return Number((Number(makingChargeWeight || 0) * Number(rate || 0)).toFixed(2));
}

export function resolveMakingChargePair(line, netWeight, rate, makingChargeWeight, sectionKey = "sales") {
  if (sectionKey === "exchange" || sectionKey === "purchase") return { mcPerGm: 0, makingCharge: 0 };
  const net = Number(netWeight || 0);
  if (["sales", "order", "return"].includes(sectionKey)) {
    const makingCharge = calculateMakingChargeAmount(makingChargeWeight, rate);
    return {
      mcPerGm: net > 0 ? makingCharge / net : 0,
      makingCharge
    };
  }
  const editedField = line._editedField || "";
  const enteredMcPerGm = Number(line.mcPerGm || 0);
  const enteredTotalMc = Number(line.makingCharge || line.totalMc || 0);
  if (editedField === "makingCharge" || editedField === "totalMc") {
    return {
      mcPerGm: net > 0 ? enteredTotalMc / net : enteredMcPerGm,
      makingCharge: enteredTotalMc
    };
  }
  if (enteredMcPerGm > 0) {
    return {
      mcPerGm: enteredMcPerGm,
      makingCharge: net * enteredMcPerGm
    };
  }
  if (enteredTotalMc > 0) {
    return {
      mcPerGm: net > 0 ? enteredTotalMc / net : 0,
      makingCharge: enteredTotalMc
    };
  }
  return {
    mcPerGm: enteredMcPerGm,
    makingCharge: calculateMakingChargeAmount(makingChargeWeight, rate)
  };
}

export function billFinancials(bill) {
  if (!bill) return { salesTotal: 0, exchangeTotal: 0, returnTotal: 0, discountTotal: 0, taxTotal: 0, totalAdjustments: 0, invoiceTotal: 0, cashReceived: 0, balance: 0, refundAmount: 0, paymentLabel: "No cash payment needed" };
  const salesTotal = sumLines(bill.sections.sales);
  const exchangeTotal = sumLines(bill.sections.exchange);
  const returnTotal = sumLines(bill.sections.return);
  const salesOrder = Number(bill.adjustments?.salesOrder || 0);
  const coupon = Number(bill.adjustments?.coupon || 0);
  const flatDiscount = Number(bill.totals?.flatDiscount || bill.discount || 0);
  const addition = Number(bill.totals?.addition || 0);
  const dmdAmount = Number(bill.totals?.dmdAmount || 0);
  const kfcGstAmount = Number(bill.totals?.kfcGstAmount || 0);
  const rateDifference = Number(bill.totals?.rateDifference || 0);
  const paymentBreakup = normalizePaymentBreakup(bill.paymentBreakup);
  const paymentTotal = paymentBreakup.cash + paymentBreakup.gpay + paymentBreakup.card + paymentBreakup.bank + paymentBreakup.other;
  const cashReceived = paymentTotal > 0 ? paymentTotal : Number(bill.totals?.cashReceived || bill.paid || 0);
  const discountTotal = flatDiscount + coupon;
  const totalAdjustments = exchangeTotal + returnTotal + salesOrder + discountTotal;
  const taxTotal = ["sales", "return", "exchange"].reduce((sum, section) => {
    return sum + (bill.sections?.[section] || []).reduce((inner, line) => line.inactive ? inner : inner + Number(line.tax || 0), 0);
  }, 0);
  const invoiceTotal = salesTotal - exchangeTotal - returnTotal - salesOrder - discountTotal + addition + dmdAmount + kfcGstAmount + rateDifference;
  const ledgerAndRoundOff = Number(bill.totals?.ledgerBalance || 0) + Number(bill.totals?.billAmountRoundOff || 0);
  const netDue = invoiceTotal - cashReceived + ledgerAndRoundOff;
  const balance = Math.abs(netDue);
  const refundAmount = netDue < 0 ? Math.abs(netDue) : 0;
  const paymentLabel = netDue > 0 ? "Cash to be received from customer" : netDue < 0 ? "Cash to be paid/refunded to customer" : "No cash payment needed";
  return { salesTotal, exchangeTotal, returnTotal, discountTotal, taxTotal, totalAdjustments, invoiceTotal, cashReceived, balance, refundAmount, paymentLabel };
}

export function sumLines(rows = []) {
  return rows.reduce((sum, row) => row.inactive ? sum : sum + Number(row.amount || row.itemTotal || 0), 0);
}

export function calculatePurchaseFinancials(rows, bill) {
 const billAmount = sumLines(rows);
 const addition = Number(bill?.addition || 0), discount = Number(bill?.discount || 0);
 const gstVat = rows.reduce((sum,row)=>sum+Number(row.tax||0),0);
 const cess = Number(bill?.cess || 0) + rows.reduce((sum,row)=>sum+Number(row.cessAmount||0),0);
 const tdsTcs = Number(bill?.tdsTcs || 0), roundOff = Number(bill?.roundOff || 0);
 const invoiceTotal = Math.max(0,billAmount+addition-discount+Number(bill?.cess||0)+tdsTcs)+roundOff;
 const payment = Number(bill?.cashPayment ?? invoiceTotal);
 return {billAmount,addition,discount,gstVat,cess,tdsTcs,invoiceTotal,roundOff,payment,accountBalance:invoiceTotal-payment};
}
