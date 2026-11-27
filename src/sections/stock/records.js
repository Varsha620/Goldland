function normalizeStock(item) {
  const gross = Number(item.gross || 0);
  return {
    opening: Number(item.opening ?? gross),
    addition: Number(item.addition || 0),
    deduction: Number(item.deduction || 0),
    closing: Number(item.closing ?? gross),
    ...item
  };
}

const OPENING_STOCK_DESCRIPTIONS = [
  "Gold Ornaments",
  "Pure Gold",
  "Old Gold",
  "Diamond 18Ct",
  "Diamond Nos Item",
  "Diamond Ct",
  "Silver",
  "Old Silver",
  "Other",
  "Watch",
  "Stone",
  "Jeweller",
  "Smith",
  "Refiner"
];

function financialYearOpeningDate() {
  const now = new Date();
  const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${year}-04-01`;
}

function financialYear(dateValue = financialYearOpeningDate()) {
  const date = new Date(dateValue);
  const fallback = new Date(financialYearOpeningDate());
  const safeDate = Number.isNaN(date.getTime()) ? fallback : date;
  const startYear = safeDate.getMonth() >= 3 ? safeDate.getFullYear() : safeDate.getFullYear() - 1;
  return `${startYear}-${startYear + 1}`;
}

function normalizeOpeningStockLine(line = {}) {
  const weight = Number(line.weight || 0);
  const stone = Number(line.stone || 0);
  const netWeight = Number(line.netWeight ?? Math.max(0, weight - stone));
  const rate = Number(line.rate || 0);
  const percent = Number(line.percent ?? line.purityPercent ?? 0);
  const amount = Number(line.amount ?? netWeight * rate);
  const pureWeight = Number(line.pureWeight ?? (netWeight * percent) / 100);
  return {
    id: line.id || crypto.randomUUID(),
    description: line.description || "",
    weight,
    stone,
    netWeight,
    rate,
    amount,
    percent,
    pureWeight,
    active: line.active !== false
  };
}

function normalizeOpeningStockEntry(record = {}) {
  const openingDate = record.openingDate || financialYearOpeningDate();
  const existing = new Map((record.lines || []).map((line) => [line.description, line]));
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    openingDate,
    financialYear: record.financialYear || financialYear(openingDate),
    lines: OPENING_STOCK_DESCRIPTIONS.map((description) => normalizeOpeningStockLine({ description, ...(existing.get(description) || {}) }))
  };
}

function defaultOpeningStockEntry(date = financialYearOpeningDate()) {
  return normalizeOpeningStockEntry({ openingDate: date });
}

function openingStockTotals(record = {}) {
  const lines = (record.lines || []).map(normalizeOpeningStockLine);
  return {
    weight: sumField(lines, "weight"),
    stone: sumField(lines, "stone"),
    netWeight: sumField(lines, "netWeight"),
    amount: sumField(lines, "amount"),
    pureWeight: sumField(lines, "pureWeight")
  };
}

function recalculateOpeningStockLine(line = {}) {
  const next = { ...line };
  next.weight = Number(next.weight || 0);
  next.stone = Number(next.stone || 0);
  next.netWeight = Math.max(0, next.weight - next.stone);
  next.rate = Number(next.rate || 0);
  next.percent = Number(next.percent || 0);
  next.amount = next.netWeight * next.rate;
  next.pureWeight = (next.netWeight * next.percent) / 100;
  return normalizeOpeningStockLine(next);
}

function defaultStockAdjustmentLine() {
  return normalizeStockAdjustmentLine({
    type: "Barcode Only",
    nos: 0,
    gross: 0,
    stone: 0
  });
}

function normalizeStockAdjustmentLine(line = {}) {
  const rows=state?.stock||seed.stock||[];
  const stockItem = line.barcode ? rows.find(item=>workflowKey(item.barcode||item.huid)===workflowKey(line.barcode)||workflowKey(item.huid)===workflowKey(line.barcode)) : rows.find(item=>workflowKey(item.item)===workflowKey(line.itemName));
  const nos = Number(line.nos || line.qty || 0);
  const gross = Number(line.gross || 0);
  const stone = Number(line.stone || 0);
  const net = Math.max(0, Number(line.net ?? gross - stone));
  const nosAdd = Number(line.nosAdd || line.addNos || 0);
  const grossAdd = Number(line.grossAdd || line.addGross || 0);
  const stoneAdd = Number(line.stoneAdd || line.addStone || 0);
  const nosLess = Number(line.nosLess || line.lessNos || 0);
  const grossLess = Number(line.grossLess || line.lessGross || 0);
  const stoneLess = Number(line.stoneLess || line.lessStone || 0);
  const openingNos = Number(line.openingNos ?? stockItem?.qty ?? nos);
  const openingGross = Number(line.openingGross ?? stockItem?.gross ?? gross);
  const openingStone = Number(line.openingStone ?? stockItem?.stone ?? stone);
  const closingNos = Number(line.closingNos ?? openingNos + nosAdd - nosLess);
  const closingGross = Number(line.closingGross ?? openingGross + grossAdd - grossLess);
  const closingStone = Number(line.closingStone ?? openingStone + stoneAdd - stoneLess);
  const closingNet = Math.max(0, Number(line.closingNet ?? closingGross - closingStone));
  return {
    id: line.id || crypto.randomUUID(),
    type: line.type || "Barcode Only",
    barcode: line.barcode || "",
    itemName: line.itemName || "",
    nos,
    gross,
    stone,
    net,
    nosAdd,
    grossAdd,
    stoneAdd,
    nosLess,
    grossLess,
    stoneLess,
    closingNos,
    closingGross,
    closingStone,
    closingNet,
    active: line.active !== false
  };
}

function defaultStockAdjustment() {
  return normalizeStockAdjustment({
    entryNo: `SA${String(((state?.stockAdjustments || []).length || 0) + 1).padStart(5, "0")}`,
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    preparedBy: state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    reason: "",
    lines: []
  });
}

function normalizeStockAdjustment(record = {}) {
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "SA00001",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    reason: record.reason || "",
    lines: (record.lines || []).map(normalizeStockAdjustmentLine)
  };
}

function defaultGoldDepositLine() {
  return normalizeGoldDepositLine({
    itemId: "OG",
    itemName: "OLD GOLD",
    rate: activeGoldRate()
  });
}

function normalizeGoldDepositLine(line = {}) {
  const gross = Number(line.gross || 0);
  const stone = Number(line.stone || 0);
  const mudless = Number(line.mudless || line.mudLess || 0);
  const net = Math.max(0, Number(line.net ?? gross - stone - mudless));
  const touch = Number(line.touch || 0);
  const partyWeight = Number(line.partyWeight ?? line.prtyWgt ?? (touch ? net * touch / 100 : net));
  const rate = Number(line.rate ?? activeGoldRate());
  const amount = line.amount === undefined ? dmdMoneyTerms([[partyWeight,rate]]) : dmdMoneySum([line.amount]);
  return {
    id: line.id || crypto.randomUUID(),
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

function defaultGoldDeposit(type = "Deposit") {
  const source = type === "Withdrawal" ? state?.goldWithdrawals : state?.goldDeposits;
  return normalizeGoldDeposit({
    type,
    entryNo: `${type === "Withdrawal" ? "GW" : "GD"}${String(((source || []).length || 0) + 1).padStart(5, "0")}`,
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    dueDate: new Date().toLocaleDateString("en-GB"),
    preparedBy: state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    lines: []
  }, type);
}

function normalizeGoldDeposit(record = {}, fallbackType = "Deposit") {
  const type = record.type || fallbackType;
  const lines = (record.lines || []).map(line=>normalizeGoldDepositLine(record.byAmount?goldDepositAmountWeights(line):line));
  const totals = goldDepositFinancials({ ...record, lines });
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    type,
    entryNo: record.entryNo || (type === "Withdrawal" ? "GW00001" : "GD00001"),
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    byAmount: Boolean(record.byAmount),
    partyName: record.partyName || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || seed.staffs[0]?.name || "",
    remarks: record.remarks || "",
    dueDate: record.dueDate || new Date().toLocaleDateString("en-GB"),
    balanceWeight: Number(record.balanceWeight ?? totals.totalWeight),
    balanceAmount: Number(record.balanceAmount ?? totals.totalAmount),
    totalWeight: totals.totalWeight,
    totalAmount: totals.totalAmount,
    lines
  };
}

function goldDepositFinancials(record = {}) {
  const lines = (record.lines || []).filter((line) => line.active !== false);
  return {
    totalWeight: sumField(lines, "partyWeight"),
    totalAmount: dmdMoneySum(lines.map(line=>line.amount||0)),
    gross: sumField(lines, "gross"),
    stone: sumField(lines, "stone"),
    net: sumField(lines, "net")
  };
}

