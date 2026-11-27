function normalizeBill(bill) {
  const line = bill.line || {};
  const amount = Number(bill.amount || line.amount || 0);
  const paid = Number(bill.paid || 0);
  const sectionName = sectionForBillType(bill.type);
  const normalizedLine = normalizeBillLine(line, amount, bill, sectionName);
  const sections = bill.sections || {
    sales: sectionName === "sales" ? [normalizedLine] : [],
    exchange: sectionName === "exchange" ? [normalizedLine] : [],
    return: sectionName === "return" ? [normalizedLine] : []
  };
  return {
    entryNo: bill.entryNo || bill.id,
    refNo: bill.refNo || bill.entryNo || bill.id,
    billNo: bill.billNo || "20260521_1",
    prepareEinvoice: Boolean(bill.prepareEinvoice),
    date: bill.date || "16-05-2026",
    time: bill.time || nowTime(),
    partyChecked: Boolean(bill.partyChecked),
    customerId: bill.customerId || "",
    customerCode: bill.customerCode || bill.customerId || "",
    customerCity: bill.customerCity || "",
    customerPlace: bill.customerPlace || "",
    customerState: bill.customerState || "KERALA",
    customerCountry: bill.customerCountry || "INDIA",
    customerPanGst: bill.customerPanGst || "",
    customerPinCode: bill.customerPinCode || "",
    customerMobile: bill.customerMobile || bill.phone || "",
    customerEmail: bill.customerEmail || "",
    customerAadhaar: bill.customerAadhaar || "",
    customerAgent: bill.customerAgent || "",
    customerOpeningBalance: Number(bill.customerOpeningBalance || 0),
    customerBalanceType: bill.customerBalanceType || "Dr",
    customerOpeningWeight: Number(bill.customerOpeningWeight || 0),
    customerWeightType: bill.customerWeightType || "Give",
    customerBirthDate: bill.customerBirthDate || "",
    customerJoinDate: bill.customerJoinDate || "",
    staffId: bill.staffId || "",
    staffName: bill.staffName || "",
    address: bill.address || "",
    phone: bill.phone || "",
    itemCategory: bill.itemCategory || "B2C",
    discount: Number(bill.discount || 0),
    taxAmount: Number(bill.taxAmount || line.tax || 0),
    balance: Number(bill.balance ?? amount - paid),
    paymentMode: bill.paymentMode || "Cash",
    paymentBreakup: normalizePaymentBreakup(bill.paymentBreakup),
    ...bill,
    adjustments: normalizeAdjustments(bill.adjustments),
    totals: normalizeBillTotals(bill.totals, amount, paid, bill.balance),
    line: normalizedLine,
    sections: {
      sales: (sections.sales || []).map((item) => normalizeBillLine(item, item.amount, bill, "sales")),
      exchange: (sections.exchange || []).map((item) => normalizeBillLine(item, item.amount, bill, "exchange")),
      return: (sections.return || []).map((item) => normalizeBillLine(item, item.amount, bill, "return"))
    }
  };
}

function normalizePaymentBreakup(paymentBreakup = {}) {
  return {
    cash: Number(paymentBreakup.cash || 0),
    gpay: Number(paymentBreakup.gpay || 0),
    card: Number(paymentBreakup.card || 0),
    bank: Number(paymentBreakup.bank || 0),
    other: Number(paymentBreakup.other || 0),
    reference: paymentBreakup.reference || ""
  };
}

function normalizeOrderAdvanceRecord(record = {}, type = "advance") {
  const isRefund = type === "refund" || record.type === "refund";
  const advanceAmount = Number(record.advanceAmount || record.totalAmount || 0);
  const refundAmount = Number(record.refundAmount || 0);
  return {
    id: record.id || crypto.randomUUID(),
    type: isRefund ? "refund" : "advance",
    orderId: record.orderId || "",
    orderEntryNo: record.orderEntryNo || record.pickOrder || "",
    orderRefNo: record.orderRefNo || "",
    goldRateGram: Number(record.goldRateGram || activeGoldRate() || 0),
    goldRateEightGram: Number(record.goldRateEightGram || (Number(record.goldRateGram || activeGoldRate() || 0) * 8)),
    entryNo: record.entryNo || "",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || seed.staffs?.[0]?.name || "",
    paymentMode: record.paymentMode || "Cash",
    cashBank: record.cashBank || "Cash in Hand",
    advanceAmount: isRefund ? 0 : advanceAmount,
    advanceWeight: 0,
    exchangeAmount: 0,
    exchangeWeight: 0,
    totalAmount: isRefund ? 0 : advanceAmount,
    totalWeight: 0,
    refundAmount,
    refundWeight: 0,
    remark: record.remark || ""
  };
}

function billwiseStorageKey(type) {
  return {
    collection: "billwiseCollections",
    payment: "billwisePayments",
    credit: "billwiseCreditDiscounts",
    debit: "billwiseDebitDiscounts"
  }[type] || "billwiseCollections";
}

function defaultBillwiseLine(type = "collection") {
  return normalizeBillwiseLine({
    invoiceNo: "",
    invoiceType: "",
    invoiceDate: new Date().toLocaleDateString("en-GB"),
    billAmount: 0
  }, type);
}

function normalizeBillwiseLine(line = {}, type = "collection") {
  const billAmount = Number(line.billAmount || 0);
  const totalReceived = Number(line.totalReceived || line.totalRecieved || 0);
  const totalPaid = Number(line.totalPaid || 0);
  const oldCreditNote = Number(line.oldCreditNote || line.oldCNote || 0);
  const dnd = Number(line.dnd || 0);
  const received = Number(line.received || 0);
  const paid = Number(line.paid || 0);
  const discount = Number(line.discount || 0);
  const balance = type === "collection"
    ? billAmount - totalReceived - oldCreditNote - received - discount
    : type === "payment"
      ? billAmount - totalPaid - dnd - paid
      : type === "credit"
        ? billAmount - paid - received
        : billAmount - totalPaid - received;
  return {
    id: line.id || crypto.randomUUID(),
    invoiceNo: line.invoiceNo || "",
    invoiceType: line.invoiceType || "",
    invoiceDate: line.invoiceDate || new Date().toLocaleDateString("en-GB"),
    billAmount,
    totalReceived,
    oldCreditNote,
    totalPaid,
    dnd,
    paid,
    received,
    discount,
    balance: Number(balance.toFixed(3)),
    remark: line.remark || ""
  };
}

function defaultBillwiseTransaction(type = "collection") {
  const isCollection = type === "collection";
  const isPayment = type === "payment";
  const staffName = state?.staffs?.[0]?.name || seed.staffs?.[0]?.name || "";
  return normalizeBillwiseTransaction({
    type,
    entryNo: "",
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTimeWithSeconds(),
    partyName: "",
    customerName: "",
    paymentMode: "Cash",
    cashAccount: "Cash in Hand",
    costCenter: "cost1",
    preparedBy: staffName,
    receivedBy: staffName,
    discountAccount: "Discount",
    lines: [defaultBillwiseLine(type)],
    collectionAmount: isCollection ? 0 : undefined,
    paidAmount: isPayment ? 0 : undefined,
    discount: 0
  }, type);
}

function normalizeBillwiseTransaction(record = {}, type = "collection") {
  const recordType = record.type || type;
  const lines = (record.lines?.length ? record.lines : [defaultBillwiseLine(recordType)]).map((line) => normalizeBillwiseLine(line, recordType));
  const collectionAmount = Number(record.collectionAmount ?? sumBy(lines, "received"));
  const paidAmount = Number(record.paidAmount ?? (recordType === "payment" ? sumBy(lines, "paid") : sumBy(lines, "received")));
  const discount = Number(record.discount ?? sumBy(lines, "discount"));
  return {
    id: record.id || crypto.randomUUID(),
    type: recordType,
    entryNo: record.entryNo || "",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTimeWithSeconds(),
    partyName: record.partyName || record.customerName || "",
    customerName: record.customerName || record.partyName || "",
    paymentMode: record.paymentMode || "Cash",
    cashCode: record.cashCode || "12",
    cashAccount: record.cashAccount || "Cash in Hand",
    costCenter: record.costCenter || "cost1",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || seed.staffs?.[0]?.name || "",
    receivedBy: record.receivedBy || state?.staffs?.[0]?.name || seed.staffs?.[0]?.name || "",
    discountAccount: record.discountAccount || "Discount",
    collectionAmount,
    collectionReference: Number(record.collectionReference || 0),
    paidAmount,
    paidReference: Number(record.paidReference || 0),
    discount,
    discountReference: Number(record.discountReference || 0),
    lines,
    createdAt: record.createdAt || new Date().toISOString()
  };
}

function sumBy(rows, key) {
  return (rows || []).reduce((sum, row) => sum + Number(row?.[key] || 0), 0);
}

function billwiseFinancials(record, type = "collection") {
  const lines = (record?.lines || []).map((line) => normalizeBillwiseLine(line, type));
  const collectionAmount = sumBy(lines, "received");
  const paidAmount = type === "payment" ? sumBy(lines, "paid") : sumBy(lines, "received");
  const discount = sumBy(lines, "discount");
  const totalAmount = type === "collection" ? collectionAmount + discount : paidAmount;
  return {
    collectionAmount,
    paidAmount,
    discount,
    totalAmount,
    balance: sumBy(lines, "balance")
  };
}

function normalizeBillLine(line, fallbackAmount = 0, bill = {}, sectionKey = "sales") {
  const snapshotNumbers = String(bill.rateSnapshot || "").match(/\d+(?:\.\d+)?/g) || [];
  const snapshotRate = snapshotNumbers.length ? Number(snapshotNumbers[snapshotNumbers.length - 1]) : 0;
  const normalized = {
    id: line.id || line.barcode || crypto.randomUUID(),
    barcode: line.barcode || "",
    item: line.item || line.itemName || "OG",
    itemName: line.itemName || line.item || "Ornament",
    description: line.description || bill.type || "",
    qty: Number(line.qty || 1),
    gross: Number(line.gross || line.grossWeight || 0),
    stone: Number(line.stone || line.stoneWeight || line.stnWght || 0),
    mudLess: Number(line.mudLess || 0),
    lessPct: Number(line.lessPct || 0),
    lessWeight: Number(line.lessWeight || 0),
    touchPct: Number(line.touchPct || 0),
    touchLess: Number(line.touchLess || 0),
    wastage: Number(line.wastage || 0),
    net: Number(line.net || line.netWeight || 0),
    stoneCharge: Number(line.stoneCharge || line.stnCharge || 0),
    rateLessPct: Number(line.rateLessPct || 0),
    ratePct: Number(line.ratePct || 0),
    rate: Number(line.rate || snapshotRate || activeGoldRate()),
    va: Number(line.va || 0),
    mcPerGm: Number(line.mcPerGm || 0),
    totalMc: Number(line.totalMc || line.makingCharge || 0),
    makingCharge: Number(line.makingCharge || line.totalMc || 0),
    vaDiscountPct: Number(line.vaDiscountPct || line.vaDisPct || 0),
    vaAfterDiscount: Number(line.vaAfterDiscount || 0),
    dmdAmount: Number(line.dmdAmount || 0),
    dmdWgt: Number(line.dmdWgt || line.diamondWeight || line.dmdCarat || 0),
    dmdCaratType: line.dmdCaratType || line.diamondType || line.ct || "Cnt",
    dmdPcs: Number(line.dmdPcs || line.diamondPieces || line.pcs || 0),
    discount: Number(line.discount || 0),
    taxPct: Number(line.taxPct ?? (["order", "exchange", "purchase"].includes(sectionKey) ? 0 : 3)),
    tax: Number(line.tax || 0),
    cessPct: Number(line.cessPct || 0),
    cessAmount: Number(line.cessAmount || 0),
    huid: line.huid || "",
    itemDescription: line.itemDescription || line.description || "",
    itemCode: line.itemCode || line.itemId || line.barcode || "",
    itemId: line.itemId || "",
    length: line.length || "",
    breadth: line.breadth || "",
    model: line.model || "",
    amount: Number(line.amount || line.itemTotal || fallbackAmount || 0),
    itemTotal: Number(line.itemTotal || line.amount || fallbackAmount || 0)
  };
  return calculateBillLine(normalized, sectionKey, fallbackAmount);
}

function normalizeDmdReturnBill(bill = {}) {
  const legacyLines = (bill.lines || []).map(normalizeDmdReturnLine);
  const ornamentSource = bill.ornamentLines?.length ? bill.ornamentLines : legacyLines.map((line) => ({
    itemId: line.barcode || line.itemName || "",
    itemName: line.itemName || line.itemDescription || "DMD Return",
    itemDescription: line.itemDescription || "",
    barcode: line.barcode || "",
    nos: line.qty || 1,
    gross: line.gross || 0,
    stone: line.diamondWtCent || 0,
    stonePrice: line.crtCentRate || 0,
    va: 0,
    goldType: "22K",
    salesType: "Weight",
    goldRate: line.rateRtgs || activeGoldRate(),
    dmdWgt: line.diamondWtCent || 0,
    stnSPrice: 0,
    purMc: line.mcGrm || 0,
    salesMc: line.mcGrm || 0
  }));
  return {
    id: bill.id || crypto.randomUUID(),
    entryNo: bill.entryNo || "1",
    date: bill.date || new Date().toLocaleDateString("en-GB"),
    time: bill.time || nowTime(),
    preparedBy: bill.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    customerAgent: bill.customerAgent || "",
    customerId: bill.customerId || "",
    customer: bill.customer || "",
    gstin: bill.gstin || "",
    panCardNo: bill.panCardNo || "",
    paymentMode: bill.paymentMode || "Cash",
    returnType: DMD_RETURN_TYPES.includes(bill.returnType) ? bill.returnType : "Sales Return",
    addition: Number(bill.addition || 0),
    discount: Number(bill.discount || 0),
    tdsTcs: Number(bill.tdsTcs || 0),
    taxPct: Number(bill.taxPct || 3),
    cash: Number(bill.cash || 0),
    invoiceNo: bill.invoiceNo || "",
    invoiceDate: bill.invoiceDate || new Date().toLocaleDateString("en-GB"),
    partyName: bill.partyName || "",
    addToStock: bill.addToStock !== false,
    lines: legacyLines,
    ornamentLines: ornamentSource.map((line) => normalizeDmdWholesaleLine(line, { returnMode: true, returnType: bill.returnType || "Sales Return" })),
    diamondLines: (bill.diamondLines || []).map(normalizeDmdStoneLine)
  };
}

function normalizeDmdReturnLine(line = {}) {
  const normalized = {
    id: line.id || crypto.randomUUID(),
    barcode: line.barcode || "",
    itemDescription: line.itemDescription || line.description || "",
    itemName: line.itemName || line.itemDescription || "DMD Item",
    qty: Number(line.qty || 1),
    gross: Number(line.gross || 0),
    previousWeight: Number(line.previousWeight || 0),
    diamondWtCent: Number(line.diamondWtCent || 0),
    colourStoneWt: Number(line.colourStoneWt || 0),
    touch: Number(line.touch || 75.5),
    rateRtgs: Number(line.rateRtgs || activeGoldRate()),
    crtCentRate: Number(line.crtCentRate || latestDiamondRate()),
    diamondAmount: Number(line.diamondAmount || 0),
    mcGrm: Number(line.mcGrm || 0)
  };
  return calculateDmdReturnLine(normalized);
}

function calculateDmdReturnLine(line = {}) {
  const netWeight = Math.max(0, Number(line.gross || 0) - Number(line.previousWeight || 0) - Number(line.diamondWtCent || 0) - Number(line.colourStoneWt || 0));
  const pureWeight = netWeight * (Number(line.touch || 0) / 100);
  const goldAmount = pureWeight * Number(line.rateRtgs || 0);
  const diamondAmount = Number(line.diamondAmount || 0) || Number(line.diamondWtCent || 0) * Number(line.crtCentRate || 0);
  const makingCharge = netWeight * Number(line.mcGrm || 0);
  const amount = Math.round(goldAmount + diamondAmount + makingCharge);
  return { ...line, netWeight, pureWeight, goldAmount, diamondAmount, makingCharge, amount, itemTotal: amount };
}

function normalizeDmdWholesaleBill(bill = {}) {
  const convertedLines = (bill.ornamentLines || []).map((line) => normalizeDmdReturnLine({
    id: line.id,
    barcode: line.barcode || line.itemId || "",
    itemDescription: line.itemDescription || line.itemName || "",
    itemName: line.itemName || line.itemDescription || "DMD WholeSales",
    qty: line.nos || 1,
    gross: line.gross || 0,
    previousWeight: line.previousWeight || 0,
    diamondWtCent: line.dmdWgt || line.stone || 0,
    colourStoneWt: line.colourStoneWt || 0,
    touch: line.touch || 75.5,
    rateRtgs: line.goldRate || activeGoldRate(),
    crtCentRate: line.stnSPrice || line.stonePrice || latestDiamondRate(),
    diamondAmount: line.diamondAmount || 0,
    mcGrm: line.salesMc || line.mcGrm || 0
  }));
  return {
    id: bill.id || crypto.randomUUID(),
    entryNo: bill.entryNo || "1",
    date: bill.date || new Date().toLocaleDateString("en-GB"),
    time: bill.time || nowTime(),
    invoiceNo: bill.invoiceNo || "",
    invoiceDate: bill.invoiceDate || new Date().toLocaleDateString("en-GB"),
    customer: bill.customer || "",
    partyName: bill.partyName || "",
    preparedBy: bill.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    customerAgent: bill.customerAgent || "",
    addToStock: bill.addToStock !== false,
    certification: Number(bill.certification || 0),
    huidCharge: Number(bill.huidCharge || 0),
    addition: Number(bill.addition || 0),
    discount: Number(bill.discount || 0),
    gstPct: Number(bill.gstPct ?? 3),
    cashPayment: Number(bill.cashPayment || 0),
    paymentMode: bill.paymentMode || "Cash",
    gstin: bill.gstin || "",
    panCardNo: bill.panCardNo || "",
    tdsTcs: Number(bill.tdsTcs || 0),
    cash: Number(bill.cash ?? bill.cashPayment ?? 0),
    lines: (bill.lines?.length ? bill.lines : convertedLines).map(normalizeDmdReturnLine),
    ornamentLines: (bill.ornamentLines || []).map(normalizeDmdWholesaleLine),
    diamondLines: (bill.diamondLines || []).map(normalizeDmdStoneLine)
  };
}

function normalizeDiamondPurchaseBill(bill = {}) {
  return {
    ...bill,
    id: bill.id || crypto.randomUUID(),
    entryNo: bill.entryNo || "3",
    refNo: bill.refNo || "",
    date: bill.date || new Date().toLocaleDateString("en-GB"),
    time: bill.time || nowTime(),
    invoiceNo: bill.invoiceNo || "",
    invoiceDate: bill.invoiceDate || new Date().toLocaleDateString("en-GB"),
    paymentMode: bill.paymentMode || "Credit",
    itemCategory: bill.itemCategory || "B2C",
    partyChecked: Boolean(bill.partyChecked),
    partyId: bill.partyId || "",
    supplierSmith: bill.supplierSmith || "",
    partyName: bill.partyName || "",
    preparedBy: bill.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    postToSmith: Boolean(bill.postToSmith),
    addition: Number(bill.addition || 0),
    discount: Number(bill.discount || 0),
    gstPct: Number(bill.gstPct ?? 3),
    tcsPct: Number(bill.tcsPct || 0),
    tdsPct: Number(bill.tdsPct || 0),
    cashPayment: Number(bill.cashPayment || 0),
    ornamentLines: (bill.ornamentLines || []).map(normalizeDmdWholesaleLine),
    diamondLines: (bill.diamondLines || []).map(normalizeDmdPurchaseStoneLine)
  };
}

function normalizeDiamondPurchaseReturnBill(bill = {}) {
  return {
    id: bill.id || crypto.randomUUID(),
    entryNo: bill.entryNo || "",
    refNo: bill.refNo || "",
    date: bill.date || new Date().toLocaleDateString("en-GB"),
    time: bill.time || nowTime(),
    invoiceNo: bill.invoiceNo || "",
    invoiceDate: bill.invoiceDate || new Date().toLocaleDateString("en-GB"),
    partyChecked: Boolean(bill.partyChecked),
    partyId: bill.partyId || "",
    supplierSmith: bill.supplierSmith || "",
    preparedBy: bill.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    postToSmith: Boolean(bill.postToSmith),
    addition: Number(bill.addition || 0),
    discount: Number(bill.discount || 0),
    gstPct: Number(bill.gstPct ?? 3),
    cashPayment: Number(bill.cashPayment || 0),
    ornamentLines: (bill.ornamentLines || []).map(normalizeDiamondPurchaseReturnLine),
    diamondLines: (bill.diamondLines || []).map(normalizeDmdPurchaseStoneLine)
  };
}

function normalizeDmdStonePurchaseBill(bill = {}) {
  return {
    ...bill,
    id: bill.id || crypto.randomUUID(),
    entryNo: bill.entryNo || "",
    refNo: bill.refNo || "",
    date: bill.date || new Date().toLocaleDateString("en-GB"),
    time: bill.time || nowTime(),
    invoiceNo: bill.invoiceNo || "",
    invoiceDate: bill.invoiceDate || new Date().toLocaleDateString("en-GB"),
    paymentMode: bill.paymentMode || bill.invoiceMode || "Credit",
    itemCategory: bill.itemCategory || bill.type || "B2C",
    partyChecked: Boolean(bill.partyChecked),
    partyId: bill.partyId || "",
    supplierSmith: bill.supplierSmith || "",
    partyName: bill.partyName || "",
    preparedBy: bill.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    addition: Number(bill.addition || 0),
    discount: Number(bill.discount || 0),
    cashPayment: Number(bill.cashPayment || 0),
    lines: (bill.lines || bill.diamondLines || []).map(normalizeDmdPurchaseStoneLine)
  };
}

function normalizeDirectPurchaseBill(bill = {}) {
  const normalized = {
    id: bill.id || crypto.randomUUID(),
    entryNo: bill.entryNo || "10",
    refNo: bill.refNo || "",
    date: bill.date || new Date().toLocaleDateString("en-GB"),
    time: bill.time || nowTime(),
    paymentMode: bill.paymentMode || bill.mode || "Cash",
    itemCategory: bill.itemCategory || bill.type || "B2B",
    bankAccount: bill.bankAccount || "Cash in Hand",
    preparedBy: bill.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    partyChecked: Boolean(bill.partyChecked),
    partyId: bill.partyId || "",
    partyName: bill.partyName || bill.customer || "",
    address: bill.address || "",
    phone: bill.phone || "",
    addition: Number(bill.addition || 0),
    discount: Number(bill.discount || 0),
    cess: Number(bill.cess || 0),
    roundOff: Number(bill.roundOff || 0),
    cashPayment: Number(bill.cashPayment || bill.payment || 0),
    accountBalance: Number(bill.accountBalance || 0),
    lines: (bill.lines || []).map(normalizeDirectPurchaseLine)
  };
  return normalized;
}

function normalizeDirectPurchaseReturnBill(bill = {}) {
  return {
    ...normalizeDirectPurchaseBill({
      entryNo: "30",
      itemCategory: "B2B",
      ...bill
    }),
    returnRefNo: bill.returnRefNo || bill.refNo || ""
  };
}

function normalizeDirectPurchaseLine(line = {}) {
  const normalized = {
    id: line.id || crypto.randomUUID(),
    itemId: line.itemId || line.item || "",
    itemName: line.itemName || line.item || "",
    qty: Number(line.qty || line.nos || 1),
    gross: Number(line.gross || line.grossWeight || 0),
    stone: Number(line.stone || line.stoneWeight || 0),
    rate: Number(line.rate || activeGoldRate()),
    stoneCharge: Number(line.stoneCharge || line.stnCharge || 0),
    mcPerGm: Number(line.mcPerGm || line.mcGrm || 0),
    totalMc: Number(line.totalMc || line.makingCharge || 0),
    _editedField: line._editedField || "",
    taxPct: Number(line.taxPct || 0),
    cessPct: Number(line.cessPct || line.cessPerc || 0)
  };
  return calculateDirectPurchaseLine(normalized);
}

function calculateDirectPurchaseLine(line = {}) {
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

function normalizeDiamondPurchaseReturnLine(line = {}) {
  const normalized = {
    id: line.id || crypto.randomUUID(),
    itemId: line.itemId || line.item || "",
    itemName: line.itemName || line.item || "",
    barcode: line.barcode || "",
    nos: Number(line.nos ?? line.qty ?? 1),
    gross: Number(line.gross || 0),
    stone: Number(line.stone || 0),
    type: line.type || "",
    stonePrice: Number(line.stonePrice || 0),
    goldType: line.goldType || "22K",
    goldRate: Number(line.goldRate ?? activeGoldRate()),
    dmdWgt: Number(line.dmdWgt || line.diamondWeight || 0),
    purMc: Number(line.purMc || line.purchaseMc || 0),
    salesType: line.salesType || "Weight"
  };
  return calculateDiamondPurchaseReturnLine(normalized);
}

function calculateDiamondPurchaseReturnLine(line = {}) {
  const netWeight = Math.max(0, Number(line.gross || 0) - Number(line.stone || 0));
  const goldAmount = netWeight * Number(line.goldRate || 0);
  const stoneAmount = Number(line.stone || 0) * Number(line.stonePrice || 0);
  const diamondAmount = Number(line.dmdWgt || 0) * Number(line.stonePrice || latestDiamondRate() || 0);
  const purchaseMaking = netWeight * Number(line.purMc || 0);
  const total = Math.round(goldAmount + stoneAmount + diamondAmount + purchaseMaking);
  return { ...line, netWeight, goldAmount, stoneAmount, diamondAmount, purchaseMaking, total, amount: total, salesAmt: total };
}

function normalizeDmdWholesaleLine(line = {}, options = {}) {
  const normalized = {
    id: line.id || crypto.randomUUID(),
    itemId: line.itemId || line.item || "",
    itemName: line.itemName || "",
    itemDescription: line.itemDescription || line.description || "",
    barcode: line.barcode || "",
    nos: Number(line.nos ?? line.qty ?? 1),
    gross: Number(line.gross || 0),
    stone: Number(line.stone || 0),
    stonePrice: Number(line.stonePrice || 0),
    va: Number(line.va || 0),
    goldType: line.goldType || "22K",
    salesType: line.salesType || "Weight",
    goldRate: Number(line.goldRate ?? activeGoldRate()),
    dmdWgt: Number(line.dmdWgt || 0),
    stnSPrice: Number(line.stnSPrice || 0),
    purMc: Number(line.purMc || 0),
    salesMc: Number(line.salesMc || 0)
    ,dmdType: line.dmdType || line.diamondType || line.ct || "Cnt"
    ,dmdPcs: Number(line.dmdPcs || line.diamondPieces || line.pcs || 0)
    ,dmdSalesRate: Number(line.dmdSalesRate || line.salesDiamondRate || 0)
    ,dmdSalesAmount: Number(line.dmdSalesAmount || line.diamondSalesAmount || 0)
    ,colorType: line.colorType || ""
    ,colorScale: line.colorScale || ""
    ,dmdShape: line.dmdShape || line.shape || ""
    ,dmdCut: line.dmdCut || line.cut || ""
    ,dmdClarity: line.dmdClarity || line.clarity || ""
    ,dmdSieve: line.dmdSieve || line.sieveSize || ""
  };
  return calculateDmdWholesaleLine(normalized, options);
}

function calculateDmdWholesaleLine(line = {}, options = {}) {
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

function normalizeDmdStoneLine(line = {}) {
  return {
    id: line.id || crypto.randomUUID(),
    itemId: line.itemId || line.idCode || "",
    itemName: line.itemName || line.item || line.name || "",
    barcode: line.barcode || "",
    nos: Number(line.nos ?? line.qty ?? 1),
    colorType: line.colorType || "",
    colorScale: line.colorScale || "",
    shape: line.shape || "",
    cut: line.cut || "",
    clarity: line.clarity || "",
    sieveSize: line.sieveSize || "",
    caratCent: Number(line.caratCent || 0),
    ct: line.ct || "Cnt",
    pcs: Number(line.pcs || 0),
    purchaseRate: Number(line.purchaseRate || 0),
    sellingRate: Number(line.sellingRate ?? latestDiamondRate()),
    amount: Number(line.amount || 0)
  };
}

function normalizeDmdPurchaseStoneLine(line = {}) {
  const normalized = normalizeDmdStoneLine(line);
  const amount = dmdMoneyTerms([[normalized.caratCent,normalized.purchaseRate]]);
  return { ...normalized, amount };
}

function calculateBillLine(line, sectionKey = "sales", fallbackAmount = 0) {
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

function calculateMakingChargeWeight(netWeight, vaPercent, sectionKey = "sales") {
  if (sectionKey === "exchange") return 0;
  return Number(netWeight || 0) * (Number(vaPercent || 0) / 100);
}

function calculateMakingChargeAmount(makingChargeWeight, rate) {
  return Number((Number(makingChargeWeight || 0) * Number(rate || 0)).toFixed(2));
}

function resolveMakingChargePair(line, netWeight, rate, makingChargeWeight, sectionKey = "sales") {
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


function normalizeAdjustments(adjustments = {}) {
  return {
    salesReturn: Number(adjustments.salesReturn || 0),
    exchange: Number(adjustments.exchange || 0),
    salesOrder: Number(adjustments.salesOrder || 0),
    coupon: Number(adjustments.coupon || 0),
    card: Number(adjustments.card || 0),
    totalAdjustments: Number(adjustments.totalAdjustments || 0)
  };
}

function normalizeBillTotals(totals = {}, amount = 0, paid = 0, balance = amount - paid) {
  return {
    salesTotal: Number(totals.salesTotal || 0),
    dmdAmount: Number(totals.dmdAmount || 0),
    kfcGstAmount: Number(totals.kfcGstAmount || 0),
    addition: Number(totals.addition || 0),
    vaDiscount: Number(totals.vaDiscount || 0),
    flatDiscount: Number(totals.flatDiscount || 0),
    rateDifference: Number(totals.rateDifference || 0),
    invoiceTotal: Number(totals.invoiceTotal || amount),
    ledgerBalance: Number(totals.ledgerBalance || 0),
    billAmountRoundOff: Number(totals.billAmountRoundOff || 0),
    cashReceived: Number(totals.cashReceived || paid),
    balance: Number(totals.balance ?? balance)
  };
}

function sectionForBillType(type = "") {
  const lower = type.toLowerCase();
  if (lower.includes("return")) return "return";
  if (lower.includes("exchange") || lower.includes("old gold") || lower.includes("purchase")) return "exchange";
  return "sales";
}

function normalizeStaff(item) {
  return {
    staffId: item.staffId || item.employeeId || `STF${String(Math.floor(Math.random() * 999)).padStart(3, "0")}`,
    employeeId: item.employeeId || item.staffId || "",
    name: item.name || "",
    designation: item.designation || "Sales Staff",
    openingBalance: Number(item.openingBalance || 0),
    balanceType: item.balanceType || "Dr",
    opDate: item.opDate || new Date().toLocaleDateString("en-GB"),
    address: item.address || "",
    city: item.city || "",
    place: item.place || "",
    state: item.state || item.stateProvince || "KERALA",
    country: item.country || "INDIA",
    phone: item.phone || "",
    mobile: item.mobile || item.phone || "",
    pointCardNo: item.pointCardNo || "",
    basicSalary: Number(item.basicSalary || 0),
    ta: Number(item.ta || 0),
    da: Number(item.da || 0),
    hra: Number(item.hra || 0),
    status: item.status || "Active",
    birthDate: item.birthDate || "26/12/2000",
    joinDate: item.joinDate || new Date().toLocaleDateString("en-GB"),
    handled: Number(item.handled || 0),
    sales: Number(item.sales || 0)
  };
}

function normalizeWorkLog(item) {
  return {
    ...item,
    refNo: item.refNo || `WL-${Date.now()}`,
    date: item.date || new Date().toLocaleDateString("en-GB"),
    workflow: item.workflow || "Stock",
    action: item.action || "Issue",
    party: item.party || "",
    item: item.item || "",
    qty: Number(item.qty || 0),
    gross: Number(item.gross || 0),
    issue: Number(item.issue || 0),
    receive: Number(item.receive || 0),
    balance: Number(item.balance ?? Number(item.issue || 0) - Number(item.receive || 0)),
    status: item.status || "Pending"
  };
}

