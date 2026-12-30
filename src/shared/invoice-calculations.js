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

export const OPENING_STOCK_DESCRIPTIONS = [
  "Gold Ornaments", "Pure Gold", "Old Gold", "Diamond 18Ct", "Diamond Nos Item", "Diamond Ct",
  "Silver", "Old Silver", "Other", "Watch", "Stone", "Jeweller", "Smith", "Refiner"
];

export function calculateOpeningStockLine(line = {}) {
  const weight = Number(line.weight || 0);
  const stone = Number(line.stone || 0);
  const rate = Number(line.rate || 0);
  const percent = Number(line.percent || 0);
  const netWeight = Math.max(0, weight - stone);
  return { ...line, weight, stone, rate, percent, netWeight, amount: netWeight * rate,
    pureWeight: (netWeight * percent) / 100 };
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

export function calculateDirectPurchaseLine(line = {}) {
  const net = Math.max(0, Number(line.gross || 0) - Number(line.stone || 0));
  const metalValue = net * Number(line.rate || 0);
  const manualMc = resolveMakingChargePair(line, net, line.rate, 0, "direct");
  const totalMc = manualMc.makingCharge;
  const taxable = Math.max(0, metalValue + Number(line.stoneCharge || 0) + totalMc);
  const tax = taxable * (Number(line.taxPct || 0) / 100);
  const cessAmount = taxable * (Number(line.cessPct || 0) / 100);
  const amount = Math.round(taxable + tax + cessAmount);
  return { ...line, mcPerGm: manualMc.mcPerGm, net, metalValue, totalMc, tax, cessAmount, amount, itemTotal: amount };
}

export function directPurchaseFinancials(bill) {
  const rows = bill?.lines || [];
  const billAmount = rows.reduce((sum, line) => sum + Number(line.itemTotal || line.amount || 0), 0);
  const gstVat = rows.reduce((sum, line) => sum + Number(line.tax || 0), 0);
  const addition = Number(bill?.addition || 0);
  const discount = Number(bill?.discount || 0);
  const cess = Number(bill?.cess || 0) + rows.reduce((sum, line) => sum + Number(line.cessAmount || 0), 0);
  const subTotal = Math.max(0, billAmount + addition - discount + cess);
  const roundOff = Number(bill?.roundOff || 0);
  const invoiceTotal = subTotal + roundOff;
  const payment = Number(bill?.cashPayment || 0);
  const accountBalance = invoiceTotal - payment;
  return { billAmount, addition, discount, gstVat, cess, invoiceTotal, roundOff, payment, accountBalance };
}

// Exact decimal arithmetic for DMD purchase money, rounded half away from zero to paise.
export function dmdDecimal(value){
 const text=String(value??0).trim(),match=text.match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
 if(!match||(!match[2]&&!match[3]))throw Error('Invalid numeric amount.');
 const exponent=Number(match[4]||0);if(Math.abs(exponent)>30)throw Error('Numeric amount is outside the supported range.');
 const digits=(match[2]||'0')+(match[3]||''),scale=(match[3]||'').length-exponent;
 let n=BigInt(digits)*(match[1]==='-'?-1n:1n),d=1n;if(scale>=0)d=10n**BigInt(scale);else n*=10n**BigInt(-scale);
 return {n,d};
}
export function dmdDecimalAdd(a,b){const d=a.d>b.d?a.d:b.d;return {n:a.n*(d/a.d)+b.n*(d/b.d),d};}
export function dmdDecimalNumber(value){return Number(value.n)/Number(value.d);}
export function dmdMoneyTerms(terms){
 let total={n:0n,d:1n};for(const factors of terms){let term={n:1n,d:1n};for(const factor of factors){const part=dmdDecimal(factor);term={n:term.n*part.n,d:term.d*part.d};}total=dmdDecimalAdd(total,term);}
 const sign=total.n<0n?-1n:1n,absolute=total.n*sign*100n;
 const rounded=(absolute/total.d+(absolute%total.d*2n>=total.d?1n:0n))*sign;
 if(rounded>BigInt(Number.MAX_SAFE_INTEGER)||rounded<-BigInt(Number.MAX_SAFE_INTEGER))throw Error('Amount is too large to store accurately.');
 return Number(rounded)/100;
}
export function dmdMoneySum(values){return dmdMoneyTerms(values.map(value=>[value]));}

export function dmdDiamondWeightCents(stones) {
  const total=stones.reduce((sum,stone)=>{
    const weight=dmdDecimal(stone.caratCent||0);
    if(String(stone.ct||'Cnt').toLowerCase()==='ct')weight.n*=100n;
    return dmdDecimalAdd(sum,weight);
  },{n:0n,d:1n});
  return dmdDecimalNumber(total);
}


export function diamondPurchaseFinancials(bill, normalizeLegacy) {
  const ornamentAmount=dmdMoneySum((bill.ornamentLines||[]).map((line) => diamondPurchaseGoldAmount(line, normalizeLegacy)));
  const diamondAmount=dmdMoneySum((bill.diamondLines||[]).map(line=>dmdMoneyTerms([[line.caratCent, line.purchaseRate]])));
  const billAmount=dmdMoneySum([ornamentAmount,diamondAmount]);
  const addition=dmdMoneySum([bill.addition||0]),discount=dmdMoneySum([bill.discount||0]);
  const taxable=Math.max(0,dmdMoneySum([billAmount,addition,-discount]));
  const gst=dmdMoneyTerms([[taxable,bill.gstPct||0,.01]]),tcs=dmdMoneyTerms([[taxable,bill.tcsPct||0,.01]]),tds=dmdMoneyTerms([[taxable,bill.tdsPct||0,.01]]);
  const invoiceTotal=dmdMoneySum([taxable,gst,tcs,-tds]);
  const cashPayment=dmdMoneySum([bill.cashPayment||0]),balance=dmdMoneySum([invoiceTotal,-cashPayment]);
  return {ornamentAmount,billAmount,addition,discount,diamondAmount,taxable,gst,tcs,tds,invoiceTotal,cashPayment,balance};
}
export function diamondPurchaseGoldAmount(line, normalizeLegacy) {
  // Recalculate from entered values; cached amounts must never override changed weights/rates.
  if(line.gross!==undefined&&line.goldRate!==undefined){
    const net=dmdDecimalNumber(dmdDecimalAdd(dmdDecimal(line.gross),dmdDecimal(-Number(line.stone||0))));
    const basis=line.salesType==='Nos'?Number(line.nos??line.qty??1):Math.max(0,net);
    return dmdMoneyTerms([[basis,line.goldRate],[basis,line.goldRate,line.va||0,.01],[line.stone||0,line.stonePrice||0],[Math.max(0,net),line.purMc||0]]);
  }
  // Compatibility for imported rows that contain only monetary components.
  const calculated=line.goldAmount===undefined && normalizeLegacy ? normalizeLegacy(line) : line;
  return dmdMoneySum([calculated.goldAmount||0,calculated.vaAmount||0,calculated.stoneAmount||0,calculated.purchaseMaking||0]);
}

export function diamondPurchaseReturnFinancials(bill) {
  const ornamentAmount = (bill.ornamentLines || []).reduce((sum, line) => sum + Number(line.goldAmount || 0) + Number(line.stoneAmount || 0) + Number(line.purchaseMaking || 0), 0);
  const diamondAmount = (bill.diamondLines || []).reduce((sum, line) => sum + dmdMoneyTerms([[line.caratCent, line.purchaseRate]]), 0);
  const billAmount = ornamentAmount + diamondAmount;
  const taxable = Math.max(0, billAmount + Number(bill.addition || 0) - Number(bill.discount || 0));
  const gst = taxable * (Number(bill.gstPct || 0) / 100);
  const invoiceTotal = taxable + gst;
  const balance = invoiceTotal - Number(bill.cashPayment || 0);
  return { billAmount, addition: bill.addition, discount: bill.discount, diamondAmount, gst, invoiceTotal, cashPayment: bill.cashPayment, balance };
}

export function dmdStonePurchaseFinancials(bill) {
  const billAmount=dmdMoneySum((bill.lines||[]).map(line=>dmdMoneyTerms([[line.caratCent, line.purchaseRate]])));
  const addition=dmdMoneySum([bill.addition||0]),discount=dmdMoneySum([bill.discount||0]);
  const invoiceTotal=Math.max(0,dmdMoneySum([billAmount,addition,-discount]));
  const cashPayment=dmdMoneySum([bill.cashPayment||0]),balance=dmdMoneySum([invoiceTotal,-cashPayment]);
  return {billAmount,addition,discount,invoiceTotal,cashPayment,balance};
}

export function calculateDiamondPurchaseReturnLine(line = {}, diamondRate = 0) {
  const netWeight = Math.max(0, Number(line.gross || 0) - Number(line.stone || 0));
  const goldAmount = netWeight * Number(line.goldRate || 0);
  const stoneAmount = Number(line.stone || 0) * Number(line.stonePrice || 0);
  const diamondAmount = Number(line.dmdWgt || 0) * Number(line.stonePrice || diamondRate || 0);
  const purchaseMaking = netWeight * Number(line.purMc || 0);
  const total = Math.round(goldAmount + stoneAmount + diamondAmount + purchaseMaking);
  return { ...line, netWeight, goldAmount, stoneAmount, diamondAmount, purchaseMaking, total, amount: total, salesAmt: total };
}

export function calculateDmdReturnLine(line = {}) {
  const netWeight = Math.max(0, Number(line.gross || 0) - Number(line.previousWeight || 0) - Number(line.diamondWtCent || 0) - Number(line.colourStoneWt || 0));
  const pureWeight = netWeight * (Number(line.touch || 0) / 100);
  const goldAmount = pureWeight * Number(line.rateRtgs || 0);
  const diamondAmount = Number(line.diamondAmount || 0) || Number(line.diamondWtCent || 0) * Number(line.crtCentRate || 0);
  const makingCharge = netWeight * Number(line.mcGrm || 0);
  const amount = Math.round(goldAmount + diamondAmount + makingCharge);
  return { ...line, netWeight, pureWeight, goldAmount, diamondAmount, makingCharge, amount, itemTotal: amount };
}

export function dmdWholeSalesClassicFinancials(bill) {
  const salesTotal = (bill.lines || []).reduce((sum, line) => sum + Number(line.amount || 0), 0);
  const gstAmount = salesTotal * (Number(bill.gstPct ?? bill.taxPct ?? 3) / 100);
  const certification = Number(bill.certification || 0), huidCharge = Number(bill.huidCharge || 0);
  const subTotal = salesTotal + certification + huidCharge + Number(bill.addition || 0) - Number(bill.discount || 0);
  const billAmount = subTotal + gstAmount + Number(bill.tdsTcs || 0);
  const cash = Number(bill.cash ?? bill.cashPayment ?? 0);
  const balance = billAmount - cash;
  return { salesTotal, certification, huidCharge, gstAmount, addition: bill.addition, discount: bill.discount, subTotal, tdsTcs: bill.tdsTcs || 0, billAmount, cash, balance };
}

export const DMD_RETURN_TYPES = ["Sales Return", "Opening Stock", "Local Purchase"];

export function calculateDmdWholesaleLine(line = {}, options = {}) {
  const netWeight = Math.max(0, Number(line.gross || 0) - Number(line.stone || 0));
  const goldBasis = line.salesType === "Nos" ? Number(line.nos || 0) : netWeight;
  const goldAmount = goldBasis * Number(line.goldRate || 0);
  const vaAmount = goldAmount * (Number(line.va || 0) / 100);
  const stoneAmount = Number(line.stone || 0) * Number(line.stonePrice || 0);
  const diamondAmount = Number(line.dmdWgt || 0) * Number(line.stnSPrice || 0);
  const purchaseMaking = netWeight * Number(line.purMc || 0);
  const salesMaking = netWeight * Number(line.salesMc || 0);
  if (options.returnMode) {
    const returnType = DMD_RETURN_TYPES.includes(options.returnType || line.returnType) ? (options.returnType || line.returnType) : "Sales Return";
    const baseTotal = goldAmount + vaAmount + stoneAmount + diamondAmount;
    const returnMaking = returnType === "Sales Return" ? salesMaking : purchaseMaking;
    const total = returnType === "Local Purchase" ? dmdMoneySum([baseTotal, returnMaking]) : Math.round(baseTotal + returnMaking);
    return { ...line, returnType, netWeight, goldAmount, vaAmount, stoneAmount, diamondAmount, purchaseMaking, salesMaking, total, salesAmt: 0, amount: total };
  }
  const salesAmt = Math.round(goldAmount + vaAmount + stoneAmount + diamondAmount + salesMaking);
  return { ...line, netWeight, goldAmount, vaAmount, stoneAmount, diamondAmount, purchaseMaking, salesMaking, total: salesAmt, salesAmt, amount: salesAmt };
}

export function dmdSaleReturnFinancials(bill) {
  const ornamentAmount = (bill.ornamentLines || []).reduce((sum, line) => sum + Number(line.salesAmt || line.amount || 0), 0);
  const diamondAmount = (bill.diamondLines || []).reduce((sum, line) => sum + Number(line.amount || (line.caratCent * line.sellingRate) || 0), 0);
  const billAmount = ornamentAmount + diamondAmount;
  const taxable = billAmount + Number(bill.addition || 0) - Number(bill.discount || 0);
  const gst = taxable * (Number(bill.gstPct || bill.taxPct || 0) / 100);
  const invoiceTotal = taxable + gst;
  const cashPayment = Number(bill.cashPayment || bill.cash || 0);
  const balance = invoiceTotal - cashPayment;
  return { billAmount, addition: bill.addition, discount: bill.discount, diamondAmount, gst, invoiceTotal, cashPayment, balance };
}

export function workflowRound(value, digits=6) {
  const part=dmdDecimal(value),factor=10n**BigInt(digits),sign=part.n<0n?-1n:1n,n=part.n*sign*factor;
  return Number((n/part.d+(n%part.d*2n>=part.d?1n:0n))*sign)/Number(factor);
}

export function goldDepositAmountWeights(line) {
 const next={...line};
 if(Number(next.amount||0)>0&&Number(next.rate||0)>0){
   next.partyWeight=workflowRound(Number(next.amount)/Number(next.rate));
   next.net=workflowRound(Number(next.touch||0)>0?next.partyWeight*100/Number(next.touch):next.partyWeight);
   next.gross=workflowRound(next.net+Number(next.stone||0)+Number(next.mudless||0));
 }
 return next;
}

export function normalizeGoldDepositLineValues(line = {}) {
  const gross = Number(line.gross || 0);
  const stone = Number(line.stone || 0);
  const mudless = Number(line.mudless || line.mudLess || 0);
  const net = Math.max(0, Number(line.net ?? gross - stone - mudless));
  const touch = Number(line.touch || 0);
  const partyWeight = Number(line.partyWeight ?? line.prtyWgt ?? (touch ? net * touch / 100 : net));
  const rate = Number(line.rate ?? 0);
  const amount = line.amount === undefined ? dmdMoneyTerms([[partyWeight,rate]]) : dmdMoneySum([line.amount]);
  return {
    id: line.id,
    itemId: line.itemId || line.idCode || "OG",
    itemName: line.itemName || "OLD GOLD",
    gross,
    stone,
    mudless,
    net,
    touch,
    partyWeight,
    rate,
    amount,
    active: line.active !== false
  };
}

export function goldDepositFinancials(record = {}) {
  const lines = (record.lines || []).filter((line) => line.active !== false);
  const sum = (key) => lines.reduce((total, line) => line.inactive ? total : total + Number(line[key] || 0), 0);
  return {
    totalWeight: sum("partyWeight"),
    totalAmount: dmdMoneySum(lines.map(line=>line.amount||0)),
    gross: sum("gross"),
    stone: sum("stone"),
    net: sum("net")
  };
}

export function normalizeSampleLineValues(line = {}) {
  const qty = Number(line.qty ?? line.nos ?? 1);
  const gross = Number(line.gross ?? line.grossWeight ?? 0);
  const stone = Number(line.stone ?? line.stoneWeight ?? 0);
  const net = Math.max(0, workflowRound(gross - stone));
  const rate = Number(line.rate ?? 0);
  const hmc = Number(line.hmc ?? 0);
  const taxPct = Number(line.taxPct ?? line.taxPercent ?? 0);
  const base = dmdMoneyTerms([[net,rate],[hmc]]);
  const taxAmount = dmdMoneyTerms([[base,taxPct,.01]]);
  const total = dmdMoneySum([base,taxAmount]);
  return {
    id: line.id,
    itemId: line.itemId || line.idCode || "",
    barcode: line.barcode || "",
    itemName: line.itemName || "",
    qty,
    gross,
    stone,
    net,
    rate,
    hmc,
    taxPct,
    taxAmount,
    total,
    active: line.active !== false
  };
}

export function normalizePolishingLineValues(line = {}) {
  const qty = Number(line.qty ?? line.nos ?? 1);
  const gross = Number(line.gross ?? line.grossWeight ?? 0);
  const stone = Number(line.stone ?? line.stoneWeight ?? 0);
  const net = Math.max(0, workflowRound(gross - stone));
  return {
    id: line.id,
    itemId: line.itemId || line.idCode || line.itemCode || "",
    barcode: line.barcode || "",
    itemName: line.itemName || "",
    qty,
    gross,
    stone,
    net,
    active: line.active !== false
  };
}

export function normalizePolishingStoneLineValues(line = {}) {
  const caratCent = Number(line.caratCent ?? line.carat ?? 0);
  const pcs = Number(line.pcs ?? 0);
  const purchaseRate = Number(line.purchaseRate ?? line.pRate ?? 0);
  const sellingRate = Number(line.sellingRate ?? line.sRate ?? 0);
  const computedAmount = (caratCent > 0 ? caratCent : pcs) * sellingRate;
  return {
    id: line.id,
    code: line.code || line.iCode || "",
    barcode: line.barcode || "",
    colorType: line.colorType || "",
    colorScale: line.colorScale || "",
    shape: line.shape || "",
    cut: line.cut || "",
    clarity: line.clarity || "",
    sieveSize: line.sieveSize || line.seiveSize || "",
    caratCent,
    ct: line.ct || "Cnt",
    pcs,
    purchaseRate,
    sellingRate,
    amount: dmdMoneyTerms([[(caratCent > 0 ? caratCent : pcs),sellingRate]]),
    active: line.active !== false
  };
}

export function normalizeSmithWorkLineValues(item = {}) {
  const gross = Number(item.gross || 0);
  const stone = Number(item.stone || 0);
  const mudLess = Number(item.mudLess || 0);
  const smWeight = Number(item.smWeight ?? Math.max(0, gross - stone - mudLess));
  const mcGram = Number(item.mcGram || 0);
  const mc = dmdMoneyTerms([[smWeight,mcGram]]);
  const hmc = Number(item.hmc || 0);
  const stoneCharge = Number(item.stoneCharge || item.stnCharge || 0);
  const rate = Number(item.rate ?? 0);
  const total = dmdMoneyTerms([[smWeight,rate],[stoneCharge],[mc],[hmc]]);
  return {
    id: item.id,
    barcode: item.barcode || "",
    itemName: item.itemName || item.item || "",
    mode: item.mode || "IN",
    qty: Number(item.qty || item.nos || 0),
    gross,
    stone,
    touch: Number(item.touch || 0),
    wastage: Number(item.wastage || 0),
    smWeight,
    stoneCharge,
    mcGram,
    mc,
    hmc,
    rate,
    mudLess,
    total
  };
}

export function calculateSmithWorkFinancials(bill, opening) {
  const lines = (bill.lines || []).map(normalizeSmithWorkLineValues);
  const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);
  const totalIn = lines.filter((line) => line.mode === "IN");
  const totalOut = lines.filter((line) => line.mode === "OUT");
  const totalInQty = sum(totalIn, "qty");
  const totalOutQty = sum(totalOut, "qty");
  const totalInWeight = sum(totalIn, "smWeight");
  const totalOutWeight = sum(totalOut, "smWeight");
  const smWeight = totalInWeight - totalOutWeight;
  const closing = workflowRound(opening - smWeight);
  const stoneAmt = dmdMoneySum(lines.map(line=>line.stoneCharge||0));
  const smithMc = dmdMoneySum(lines.map(line=>line.mc||0));
  const lineTotal = dmdMoneySum(lines.map(line=>line.total||0));
  const totalAmt = bill.postOnlyMc ? dmdMoneySum([stoneAmt,smithMc,...lines.map(line=>line.hmc||0)]) : lineTotal;
  const taxableBase = dmdMoneySum([totalAmt,bill.addition||0,-Number(bill.discount||0)]);
  const gst = bill.taxable ? dmdMoneyTerms([[taxableBase,bill.gstPct||0,.01]]) : 0;
  const netTotal = dmdMoneySum([taxableBase,gst]);
  const balance = dmdMoneySum([netTotal,-Number(bill.cashPayment||0)]);
  return { totalInQty, totalOutQty, totalInWeight, totalOutWeight, smWeight, opening, closing, stoneAmt, totalAmt, smithMc, gst, netTotal, balance };
}

export function normalizeCashWeightSmithLineValues(item = {}) {
  const amount = Number(item.amount || 0);
  const rate = Number(item.rate ?? 0);
  const weight = Number(item.weight ?? (rate ? amount / rate : 0));
  const touch = Number(item.touch ?? 99.5);
  const convert = Number(item.convert ?? 100);
  const netWeight = workflowRound(convert ? weight * touch / convert : 0);
  return {
    id: item.id,
    amount,
    rate,
    weight,
    touch,
    convert,
    netWeight
  };
}

export function calculateCashWeightSmithFinancials(record, opening) {
  const lines = (record.lines || []).map(normalizeCashWeightSmithLineValues);
  const amount = dmdMoneySum(lines.map(line=>line.amount||0));
  const weight = lines.reduce((sum, line) => sum + line.weight, 0);
  const netWeight = lines.reduce((sum, line) => sum + line.netWeight, 0);
  const closing = workflowRound(opening + (record.mode === "Receipt" ? netWeight : -netWeight));
  return { amount, weight, netWeight, opening, closing };
}

export function normalizeJewellerWorkLineValues(item = {}) {
  const gross = Number(item.gross || 0);
  const stone = Number(item.stone || 0);
  const mudLess = Number(item.mudLess || 0);
  const jwWeight = Number(item.jwWeight ?? Math.max(0, gross - stone - mudLess));
  const mcGram = Number(item.mcGram || 0);
  const vaPercent = Number(item.vaPercent || item.va || 0);
  const rate = Number(item.rate ?? 0);
  const stoneCharge = Number(item.stoneCharge || item.stnCharge || 0);
  const mc = dmdMoneyTerms([[jwWeight,mcGram],[jwWeight,vaPercent,.01,rate]]);
  const hmc = Number(item.hmc || 0);
  const pureWeight = Number(item.pureWeight ?? (jwWeight * Number(item.touch || 0) / 100));
  const total = dmdMoneyTerms([[jwWeight,rate],[stoneCharge],[mc],[hmc]]);
  return {
    id: item.id,
    barcode: item.barcode || "",
    itemName: item.itemName || item.item || "",
    mode: item.mode || "OUT",
    qty: Number(item.qty || item.nos || 0),
    gross,
    stone,
    touch: Number(item.touch || 0),
    wastage: Number(item.wastage || 0),
    jwWeight,
    stoneCharge,
    mcGram,
    vaPercent,
    mc,
    hmc,
    rate,
    mudLess,
    pureWeight,
    total,
    net: Number(item.net ?? jwWeight),
    iCode: item.iCode || "",
    itemId: item.itemId || "",
    barSlno: item.barSlno || "",
    gType: item.gType || "",
    iType: item.iType || "",
    description: item.description || item.descri || ""
  };
}

export function calculateJewellerWorkFinancials(bill, opening) {
  const lines = (bill.lines || []).map(normalizeJewellerWorkLineValues);
  const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);
  const totalIn = lines.filter((line) => line.mode === "IN");
  const totalOut = lines.filter((line) => line.mode === "OUT");
  const totalInQty = sum(totalIn, "qty");
  const totalOutQty = sum(totalOut, "qty");
  const totalInWeight = sum(totalIn, "jwWeight");
  const totalOutWeight = sum(totalOut, "jwWeight");
  const jwWeight = totalInWeight - totalOutWeight;
  const closing = workflowRound(opening - jwWeight);
  const jewellerMc = dmdMoneySum(lines.map(line=>line.mc||0));
  const totalAmount = dmdMoneySum(lines.map(line=>line.total||0));
  const taxableBase = dmdMoneySum([totalAmount,bill.addition||0,-Number(bill.discount||0)]);
  const gst = dmdMoneyTerms([[taxableBase,bill.gstPct||0,.01]]);
  const netTotal = dmdMoneySum([taxableBase,gst]);
  const balance = dmdMoneySum([netTotal,-Number(bill.cashPayment||0)]);
  return { totalInQty, totalOutQty, totalInWeight, totalOutWeight, jwWeight, opening, closing, totalAmount, jewellerMc, gst, netTotal, balance };
}

export function normalizeRefineryIssueLineValues(line = {}) {
  const qty = Number(line.qty || line.nos || 0);
  const gross = Number(line.gross || 0);
  const stone = Number(line.stone || 0);
  const net = Math.max(0, workflowRound(gross - stone));
  const rate = Number(line.rate ?? 0);
  const amount = dmdMoneyTerms([[net,rate]]);
  return {
    id: line.id,
    barcode: line.barcode || "",
    itemId: line.itemId || line.idCode || "",
    itemName: line.itemName || "",
    qty,
    gross,
    stone,
    net,
    rate,
    amount,
    active: line.active !== false
  };
}

export function normalizeRefineryReturnLineValues(line = {}) {
  const issuedWeight = Number(line.issuedWeight || 0);
  const receivedWeight = Number(line.receivedWeight || 0);
  const bottleStockWeight = Number(line.bottleStockWeight || 0);
  const testWeight = Number(line.testWeight || 0);
  const reissueWeight = Number(line.reissueWeight || 0);
  const meltingLoss = Math.max(0, Number(line.meltingLoss ?? issuedWeight - receivedWeight - bottleStockWeight - reissueWeight));
  return {
    id: line.id,
    itemName: line.itemName || "",
    issuedWeight,
    meltingLoss,
    receivedWeight,
    bottleStockWeight,
    testWeight,
    reissueWeight,
    active: line.active !== false
  };
}

export function normalizeRefineryFinalLineValues(line = {}) {
  const receivedWeight = Number(line.receivedWeight || 0);
  const acidingLoss = Number(line.acidingLoss || 0);
  const testWeight = Math.max(0, Number(line.testWeight ?? receivedWeight - acidingLoss));
  const touch = Number(line.touch || 0);
  const bottleStockWeight = Number(line.bottleStockWeight || 0);
  const rate = Number(line.rate ?? 0);
  const amount = dmdMoneyTerms([[testWeight,rate]]);
  return {
    id: line.id,
    itemName: line.itemName || "",
    receivedWeight,
    acidingLoss,
    testWeight,
    touch,
    bottleStockWeight,
    rate,
    amount,
    active: line.active !== false
  };
}

export function refineryIssueFinancialsValues(record = {}) {
  const lines = (record.lines || []).map(normalizeRefineryIssueLineValues);
  const sumField = (rows, key) => rows.reduce((sum, row) => row.inactive ? sum : sum + Number(row[key] || 0), 0);
  return {
    qty: sumField(lines, "qty"),
    gross: sumField(lines, "gross"),
    stone: sumField(lines, "stone"),
    issueWeight: sumField(lines, "net"),
    issueAmount: dmdMoneySum(lines.map(line=>line.amount||0))
  };
}

export function refineryReturnFinancialsValues(record = {}) {
  const lines = (record.lines || []).map(normalizeRefineryReturnLineValues);
  const sumField = (rows, key) => rows.reduce((sum, row) => row.inactive ? sum : sum + Number(row[key] || 0), 0);
  return {
    issuedWeight: sumField(lines, "issuedWeight"),
    meltingLoss: sumField(lines, "meltingLoss"),
    receivedWeight: sumField(lines, "receivedWeight"),
    bottleStockWeight: sumField(lines, "bottleStockWeight"),
    testWeight: sumField(lines, "testWeight"),
    reissueWeight: sumField(lines, "reissueWeight")
  };
}

export function refineryFinalFinancialsValues(record = {}) {
  const lines = (record.lines || []).map(normalizeRefineryFinalLineValues);
  const refinedAmount = dmdMoneySum(lines.map(line=>line.amount||0));
  const total = dmdMoneySum([refinedAmount,record.refinerCharge||0,record.addition||0,-Number(record.discount||0)]);
  const cashPaid = Number(record.cashPaid || 0);
  const sumField = (rows, key) => rows.reduce((sum, row) => row.inactive ? sum : sum + Number(row[key] || 0), 0);
  return {
    receivedWeight: sumField(lines, "receivedWeight"),
    acidingLoss: sumField(lines, "acidingLoss"),
    testWeight: sumField(lines, "testWeight"),
    bottleStockWeight: sumField(lines, "bottleStockWeight"),
    refinedAmount,
    total,
    cashPaid,
    balance: dmdMoneySum([total,-cashPaid])
  };
}

export function normalizeMeltingIssueLineValues(line = {}) {
  const qty = Number(line.qty || line.nos || 0);
  const gross = Number(line.gross || 0);
  const stone = Number(line.stone || line.stoneWeight || 0);
  const net = Math.max(0, workflowRound(gross - stone));
  const rate = Number(line.rate ?? 0);
  const amount = dmdMoneyTerms([[net,rate]]);
  return {
    id: line.id,
    barcode: line.barcode || "",
    itemId: line.itemId || "",
    itemName: line.itemName || "",
    qty,
    gross,
    stone,
    net,
    rate,
    amount,
    active: line.active !== false
  };
}

export function normalizeMeltingReturnLineValues(line = {}) {
  const issuedWeight = Number(line.issuedWeight || 0);
  const meltingLoss = Number(line.meltingLoss || 0);
  const testWeight = Number(line.testWeight || 0);
  const receivedWeight = Math.max(0, Number(line.receivedWeight ?? issuedWeight - meltingLoss));
  const touch = Number(line.touch || 0);
  const rate = Number(line.rate ?? 0);
  const bottleStockWeight = Number(line.bottleStockWeight || 0);
  const amount = dmdMoneyTerms([[receivedWeight,rate]]);
  return {
    id: line.id,
    itemName: line.itemName || "",
    issuedWeight,
    meltingLoss,
    testWeight,
    receivedWeight,
    touch,
    rate,
    bottleStockWeight,
    amount,
    active: line.active !== false
  };
}

export function meltingReturnFinancialsValues(record = {}) {
  const lines = (record.lines || []).map(normalizeMeltingReturnLineValues);
  const amount = dmdMoneySum(lines.map(line=>line.amount||0));
  const total = dmdMoneySum([amount,record.refinerCharge||0,record.addition||0,-Number(record.discount||0)]);
  const cashPaid = Number(record.cashPaid || 0);
  const sumField = (rows, key) => rows.reduce((sum, row) => row.inactive ? sum : sum + Number(row[key] || 0), 0);
  return {
    issuedWeight: sumField(lines, "issuedWeight"),
    meltingLoss: sumField(lines, "meltingLoss"),
    testWeight: sumField(lines, "testWeight"),
    receivedWeight: sumField(lines, "receivedWeight"),
    bottleStockWeight: sumField(lines, "bottleStockWeight"),
    amount,
    total,
    cashPaid,
    balance: dmdMoneySum([total,-cashPaid])
  };
}

export function normalizeServiceLineValues(line = {}) {
  const nos = Number(line.nos ?? line.qty ?? 0);
  const gross = Number(line.gross ?? line.grossWeight ?? 0);
  const stone = Number(line.stone ?? line.stoneWeight ?? 0);
  const net = Math.max(0, workflowRound(gross - stone));
  return {
    id: line.id,
    itemName: line.itemName || "",
    description: line.description || "",
    nos,
    gross,
    stone,
    net,
    complaint: line.complaint || "",
    active: line.active !== false
  };
}

export function serviceFinancialsValues(record = {}) {
  const lines = (record.lines || []).map(normalizeServiceLineValues).filter((line) => line.active !== false);
  const approxAmount = Number(record.approxAmount || 0);
  const advance = Number(record.advance || 0),cashPayment=Number(record.cashPayment||0);
  const sumField = (rows, key) => rows.reduce((sum, row) => row.inactive ? sum : sum + Number(row[key] || 0), 0);
  return {
    nos: sumField(lines, "nos"),
    gross: sumField(lines, "gross"),
    stone: sumField(lines, "stone"),
    net: sumField(lines, "net"),
    approxAmount,
    advance,
    cashPayment,
    balance: dmdMoneySum([approxAmount,-advance,-cashPayment])
  };
}
export function complimentaryPurchaseLineTotal(quantity, foc, price) {
  return dmdMoneyTerms([[Math.max(quantity - foc, 0), price]]);
}

export function complimentaryPurchaseTotals({ lines, addition = 0, discount = 0 }) {
  const billAmount = dmdMoneySum(lines.map((line) => line.total || 0));
  return { billAmount, addition, discount, invoiceTotal: dmdMoneySum([billAmount, addition, -discount]) };
}
