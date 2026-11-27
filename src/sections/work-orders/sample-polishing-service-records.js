function defaultSampleLine() {
  return normalizeSampleLine({
    qty: 1,
    gross: 0,
    stone: 0,
    rate: activeGoldRate(),
    hmc: 0,
    taxPct: 0
  });
}

function normalizeSampleLine(line = {}) {
  const qty = Number(line.qty ?? line.nos ?? 1);
  const gross = Number(line.gross ?? line.grossWeight ?? 0);
  const stone = Number(line.stone ?? line.stoneWeight ?? 0);
  const net = Math.max(0, workflowRound(gross - stone));
  const rate = Number(line.rate ?? activeGoldRate() ?? 0);
  const hmc = Number(line.hmc ?? 0);
  const taxPct = Number(line.taxPct ?? line.taxPercent ?? 0);
  const base = dmdMoneyTerms([[net,rate],[hmc]]);
  const taxAmount = dmdMoneyTerms([[base,taxPct,.01]]);
  const total = dmdMoneySum([base,taxAmount]);
  return {
    id: line.id || crypto.randomUUID(),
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

function defaultSample(type = "Issue") {
  const isReturn = type === "Return";
  const source = isReturn ? state?.sampleReturns : state?.sampleIssues;
  const jeweller = (state?.parties || seed.parties || []).find((party) => party.type === "Jeweller");
  return normalizeSample({
    type,
    entryNo: `${isReturn ? "SR" : "SI"}${String(((source || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    sampleCode: "",
    sampleLabel: isReturn ? "Sample Return" : "Sample Issue",
    selectJeweller: false,
    jewellerCode: jeweller?.customerCode || jeweller?.code || "",
    jewellerName: jeweller?.name || "",
    preparedBy: state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    remarks: "",
    showRate: false,
    lines: []
  }, type);
}

function normalizeSample(record = {}, fallbackType = "Issue") {
  const type = record.type || fallbackType;
  const lines = (record.lines || []).map(normalizeSampleLine);
  const totals = sampleFinancials({ lines });
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    type,
    entryNo: record.entryNo || (type === "Return" ? "SR00001" : "SI00001"),
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    sampleCode: record.sampleCode || "",
    sampleLabel: record.sampleLabel || (type === "Return" ? "Sample Return" : "Sample Issue"),
    selectJeweller: Boolean(record.selectJeweller),
    jewellerCode: record.jewellerCode || "",
    jewellerName: record.jewellerName || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    remarks: record.remarks || "",
    showRate: Boolean(record.showRate),
    totalAmount: totals.totalAmount,
    lines
  };
}

function sampleFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizeSampleLine).filter((line) => line.active !== false);
  return {
    qty: sumField(lines, "qty"),
    gross: sumField(lines, "gross"),
    stone: sumField(lines, "stone"),
    net: sumField(lines, "net"),
    taxAmount: dmdMoneySum(lines.map(line=>line.taxAmount||0)),
    totalAmount: dmdMoneySum(lines.map(line=>line.total||0))
  };
}

function normalizeItemTransferLine(line = {}) {
  const gross = Number(line.gross || line.weight || 0), stone = Number(line.stone || 0);
  return { id: line.id || crypto.randomUUID(), barcode: line.barcode || "", itemId: line.itemId || line.itemID || "", itemName: line.itemName || line.item || "", mode: line.mode === "IN" ? "IN" : "OUT", qty: Number(line.qty || line.nos || 0), gross, stone, net: Number(line.net ?? Math.max(0, gross - stone)), barcodeWeight: Number(line.barcodeWeight || line.bcodeWeight || 0) };
}

function normalizeItemTransfer(record = {}) {
  const salesman = record.salesman || record.staffName || "";
  return {
    ...record, id: record.id || crypto.randomUUID(), entryNo: String(record.entryNo || "1"), date: record.date || new Date().toLocaleDateString("en-GB"), refNo: record.refNo || record.remark || "", remark: record.remark || record.refNo || "", salesman, smCode: record.smCode || record.salesmanCode || staffCodeForName(salesman) || "", time: record.time || nowTime(), stockLocation: record.stockLocation || "Main Stock", lines: (record.lines || []).map(normalizeItemTransferLine) };
}

function itemTransferTotals(record = {}) {
  const lines = (record.lines || []).map(normalizeItemTransferLine), incoming = lines.filter((line) => line.mode === "IN"), outgoing = lines.filter((line) => line.mode === "OUT");
  return { inQty: sumField(incoming, "qty"), inGross: sumField(incoming, "gross"), inStone: sumField(incoming, "stone"), outQty: sumField(outgoing, "qty"), outGross: sumField(outgoing, "gross"), outStone: sumField(outgoing, "stone") };
}

function defaultPolishingLine() {
  return normalizePolishingLine({
    qty: 1,
    gross: 0,
    stone: 0
  });
}

function normalizePolishingLine(line = {}) {
  const qty = Number(line.qty ?? line.nos ?? 1);
  const gross = Number(line.gross ?? line.grossWeight ?? 0);
  const stone = Number(line.stone ?? line.stoneWeight ?? 0);
  const net = Math.max(0, workflowRound(gross - stone));
  return {
    id: line.id || crypto.randomUUID(),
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

function defaultPolishingStoneLine() {
  return normalizePolishingStoneLine({
    ct: "Cnt",
    pcs: 0,
    purchaseRate: 0,
    sellingRate: 0
  });
}

function normalizePolishingStoneLine(line = {}) {
  const caratCent = Number(line.caratCent ?? line.carat ?? 0);
  const pcs = Number(line.pcs ?? 0);
  const purchaseRate = Number(line.purchaseRate ?? line.pRate ?? 0);
  const sellingRate = Number(line.sellingRate ?? line.sRate ?? 0);
  const computedAmount = (caratCent > 0 ? caratCent : pcs) * sellingRate;
  return {
    id: line.id || crypto.randomUUID(),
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

function defaultPolishingEntry() {
  const source = state?.polishingEntries || [];
  return normalizePolishingEntry({
    entryNo: `PL${String((source.length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    hasParty: false,
    partyName: "",
    preparedBy: state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    remarks: "",
    lines: [],
    stones: []
  });
}

function normalizePolishingEntry(record = {}) {
  const lines = (record.lines || []).map(normalizePolishingLine);
  const stones = (record.stones || record.stoneLines || []).map(normalizePolishingStoneLine);
  const totals = polishingFinancials({ lines, stones });
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "PL00001",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    hasParty: Boolean(record.hasParty),
    partyName: record.partyName || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    remarks: record.remarks || "",
    totalQty: totals.qty,
    totalGross: totals.gross,
    totalStone: totals.stone,
    totalNet: totals.net,
    stoneAmount: totals.stoneAmount,
    totalAmount: totals.totalAmount,
    lines,
    stones
  };
}

function polishingFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizePolishingLine).filter((line) => line.active !== false);
  const stones = (record.stones || []).map(normalizePolishingStoneLine).filter((line) => line.active !== false);
  return {
    qty: sumField(lines, "qty"),
    gross: sumField(lines, "gross"),
    stone: sumField(lines, "stone"),
    net: sumField(lines, "net"),
    stoneAmount: dmdMoneySum(stones.map(line=>line.amount||0)),
    totalAmount: dmdMoneySum(stones.map(line=>line.amount||0))
  };
}

function defaultServiceLine() {
  return normalizeServiceLine({
    nos: 0,
    gross: 0,
    stone: 0
  });
}

function normalizeServiceLine(line = {}) {
  const nos = Number(line.nos ?? line.qty ?? 0);
  const gross = Number(line.gross ?? line.grossWeight ?? 0);
  const stone = Number(line.stone ?? line.stoneWeight ?? 0);
  const net = Math.max(0, workflowRound(gross - stone));
  return {
    id: line.id || crypto.randomUUID(),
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

function defaultServiceJob(type = "New") {
  const isClose = type === "Close";
  const source = isClose ? state?.serviceClosures : state?.serviceJobs;
  const staff = state?.staffs?.[0] || seed.staffs[0] || {};
  return normalizeServiceJob({
    type,
    entryNo: `${isClose ? "JBC" : "JB"}${String(((source || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    dueDays: 0,
    dueDate: new Date().toLocaleDateString("en-GB"),
    salesMan: staff.name || "",
    jobStatus: isClose ? "Closed" : "Pending",
    partyAccount: "",
    partyName: "",
    place: "",
    contactNo: "",
    remarks: "",
    approxAmount: 0,
    advance: 0,
    lines: []
  }, type);
}

function normalizeServiceJob(record = {}, fallbackType = "New") {
  const type = record.type || fallbackType;
  const lines = (record.lines || []).map(normalizeServiceLine);
  const totals = serviceFinancials({ ...record, lines });
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    type,
    entryNo: record.entryNo || (type === "Close" ? "JBC00001" : "JB00001"),
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    dueDays: Number(record.dueDays || 0),
    dueDate: record.dueDate || new Date().toLocaleDateString("en-GB"),
    salesMan: record.salesMan || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    jobStatus: record.jobStatus || (type === "Close" ? "Closed" : "Pending"),
    partyAccount: record.partyAccount || "",
    partyName: record.partyName || "",
    place: record.place || "",
    contactNo: record.contactNo || "",
    remarks: record.remarks || "",
    approxAmount: Number(record.approxAmount || 0),
    advance: Number(record.advance || 0),
    balance: totals.balance,
    lines
  };
}

function serviceFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizeServiceLine).filter((line) => line.active !== false);
  const approxAmount = Number(record.approxAmount || 0);
  const advance = Number(record.advance || 0),cashPayment=Number(record.cashPayment||0);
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

function refinerOptions() {
  const options = (state?.parties || seed.parties || [])
    .filter((party) => party.type === "Refiner")
    .map((party) => party.name)
    .filter(Boolean);
  return options.length ? options : ["Metro Refiner", "SPJN ACID"];
}

