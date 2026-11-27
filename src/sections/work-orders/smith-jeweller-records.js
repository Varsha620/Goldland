function defaultSmithWorkLine() {
  return normalizeSmithWorkLine({
    id: "",
    barcode: "",
    itemName: "",
    mode: "IN",
    qty: 0,
    gross: 0,
    stone: 0,
    touch: 0,
    wastage: 0,
    smWeight: 0,
    stoneCharge: 0,
    mcGram: 0,
    hmc: 0,
    rate: activeGoldRate()
  });
}

function normalizeSmithWorkLine(item = {}) {
  const gross = Number(item.gross || 0);
  const stone = Number(item.stone || 0);
  const mudLess = Number(item.mudLess || 0);
  const smWeight = Number(item.smWeight ?? Math.max(0, gross - stone - mudLess));
  const mcGram = Number(item.mcGram || 0);
  const mc = dmdMoneyTerms([[smWeight,mcGram]]);
  const hmc = Number(item.hmc || 0);
  const stoneCharge = Number(item.stoneCharge || item.stnCharge || 0);
  const rate = Number(item.rate ?? activeGoldRate() ?? 0);
  const total = dmdMoneyTerms([[smWeight,rate],[stoneCharge],[mc],[hmc]]);
  return {
    id: item.id || crypto.randomUUID(),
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

function defaultSmithWorkOrder() {
  const smith = (state?.parties || seed.parties || []).find((party) => party.type === "Smith") || {};
  const staff = (state?.staffs || seed.staffs || [])[0] || {};
  return normalizeSmithWorkOrder({
    entryNo: `NR${String(((state?.smithWorkOrders || []).length || 0) + 6).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    paymentMode: "Credit",
    transType: "Normal",
    taxable: false,
    skipStone: true,
    itemTouch: false,
    smithCode: smith.customerCode || "",
    smithName: smith.name || "",
    preparedBy: staff.name || "",
    postOnlyMc: true,
    showRate: false,
    gstPct: 0,
    addition: 0,
    discount: 0,
    cashPayment: 0,
    remarks: "",
    lines: []
  });
}

function normalizeSmithWorkOrder(item = {}) {
  return {
    ...item,
    id: item.id || crypto.randomUUID(),
    entryNo: item.entryNo || "NR00006",
    refNo: item.refNo || "",
    date: item.date || new Date().toLocaleDateString("en-GB"),
    time: item.time || nowTime(),
    paymentMode: item.paymentMode || "Credit",
    transType: item.transType || "Normal",
    taxable: Boolean(item.taxable),
    skipStone: item.skipStone !== false,
    itemTouch: Boolean(item.itemTouch),
    smithCode: item.smithCode || "",
    smithName: item.smithName || "",
    preparedBy: item.preparedBy || "",
    postOnlyMc: item.postOnlyMc !== false,
    showRate: Boolean(item.showRate),
    gstPct: Number(item.gstPct || 0),
    addition: Number(item.addition || 0),
    discount: Number(item.discount || 0),
    cashPayment: Number(item.cashPayment || 0),
    remarks: item.remarks || "",
    lines: (item.lines || []).map(normalizeSmithWorkLine)
  };
}

function defaultCashWeightSmithLine() {
  return normalizeCashWeightSmithLine({
    amount: 0,
    rate: activeGoldRate(),
    weight: 0,
    touch: 99.5,
    convert: 100
  });
}

function normalizeCashWeightSmithLine(item = {}) {
  const amount = Number(item.amount || 0);
  const rate = Number(item.rate ?? activeGoldRate() ?? 0);
  const weight = Number(item.weight ?? (rate ? amount / rate : 0));
  const touch = Number(item.touch ?? 99.5);
  const convert = Number(item.convert ?? 100);
  const netWeight = workflowRound(convert ? weight * touch / convert : 0);
  return {
    id: item.id || crypto.randomUUID(),
    amount,
    rate,
    weight,
    touch,
    convert,
    netWeight
  };
}

function defaultCashWeightSmith() {
  const smith = (state?.parties || seed.parties || []).find((party) => party.type === "Smith") || {};
  const staff = (state?.staffs || seed.staffs || [])[0] || {};
  return normalizeCashWeightSmith({
    entryNo: `CF${String(((state?.cashWeightSmiths || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    mode: "Payment",
    partyType: "Smith",
    onAccount: false,
    partyCode: smith.customerCode || "",
    partyName: smith.name || "",
    preparedBy: staff.name || "",
    cashBankCode: "322",
    cashBank: "Canara Bank Edakkara",
    remarks: "",
    lines: []
  });
}

function normalizeCashWeightSmith(item = {}) {
  return {
    ...item,
    id: item.id || crypto.randomUUID(),
    entryNo: item.entryNo || "CF00001",
    refNo: item.refNo || "",
    date: item.date || new Date().toLocaleDateString("en-GB"),
    time: item.time || nowTime(),
    mode: item.mode || "Payment",
    partyType: item.partyType || "Smith",
    onAccount: Boolean(item.onAccount),
    partyCode: item.partyCode || "",
    partyName: item.partyName || "",
    preparedBy: item.preparedBy || "",
    cashBankCode: item.cashBankCode || "322",
    cashBank: item.cashBank || "Canara Bank Edakkara",
    remarks: item.remarks || "",
    lines: (item.lines || []).map(normalizeCashWeightSmithLine)
  };
}

function defaultJewellerWorkLine() {
  return normalizeJewellerWorkLine({
    id: "",
    barcode: "",
    itemName: "",
    mode: "OUT",
    qty: 0,
    gross: 0,
    stone: 0,
    touch: 0,
    wastage: 0,
    jwWeight: 0,
    stoneCharge: 0,
    mcGram: 0,
    vaPercent: 0,
    hmc: 0,
    rate: activeGoldRate()
  });
}

function normalizeJewellerWorkLine(item = {}) {
  const gross = Number(item.gross || 0);
  const stone = Number(item.stone || 0);
  const mudLess = Number(item.mudLess || 0);
  const jwWeight = Number(item.jwWeight ?? Math.max(0, gross - stone - mudLess));
  const mcGram = Number(item.mcGram || 0);
  const vaPercent = Number(item.vaPercent || item.va || 0);
  const rate = Number(item.rate ?? activeGoldRate() ?? 0);
  const stoneCharge = Number(item.stoneCharge || item.stnCharge || 0);
  const mc = dmdMoneyTerms([[jwWeight,mcGram],[jwWeight,vaPercent,.01,rate]]);
  const hmc = Number(item.hmc || 0);
  const pureWeight = Number(item.pureWeight ?? (jwWeight * Number(item.touch || 0) / 100));
  const total = dmdMoneyTerms([[jwWeight,rate],[stoneCharge],[mc],[hmc]]);
  return {
    id: item.id || crypto.randomUUID(),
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

function defaultJewellerWorkOrder() {
  const jeweller = (state?.parties || seed.parties || []).find((party) => party.type === "Jeweller") || {};
  const staff = (state?.staffs || seed.staffs || [])[0] || {};
  return normalizeJewellerWorkOrder({
    entryNo: `AR${String(((state?.jewellerWorkOrders || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    paymentMode: "Credit",
    transType: "Normal Work",
    jewellerChecked: false,
    skipStone: true,
    itemTouch: false,
    jewellerCode: jeweller.customerCode || "",
    jewellerName: jeweller.name || "",
    preparedBy: staff.name || "",
    exportEnabled: false,
    autoBarcode: false,
    showRate: false,
    ledgerPost: false,
    gstPct: 0,
    addition: 0,
    discount: 0,
    cashPayment: 0,
    remarks: "",
    lines: []
  });
}

function normalizeJewellerWorkOrder(item = {}) {
  return {
    ...item,
    id: item.id || crypto.randomUUID(),
    entryNo: item.entryNo || "AR00001",
    refNo: item.refNo || "",
    date: item.date || new Date().toLocaleDateString("en-GB"),
    time: item.time || nowTime(),
    paymentMode: item.paymentMode || "Credit",
    transType: item.transType || "Normal Work",
    jewellerChecked: Boolean(item.jewellerChecked),
    skipStone: item.skipStone !== false,
    itemTouch: Boolean(item.itemTouch),
    jewellerCode: item.jewellerCode || "",
    jewellerName: item.jewellerName || "",
    preparedBy: item.preparedBy || "",
    exportEnabled: Boolean(item.exportEnabled),
    autoBarcode: Boolean(item.autoBarcode),
    showRate: Boolean(item.showRate),
    ledgerPost: Boolean(item.ledgerPost),
    gstPct: Number(item.gstPct || 0),
    addition: Number(item.addition || 0),
    discount: Number(item.discount || 0),
    cashPayment: Number(item.cashPayment || 0),
    remarks: item.remarks || "",
    lines: (item.lines || []).map(normalizeJewellerWorkLine)
  };
}

function defaultCashWeightJeweller() {
  const jeweller = (state?.parties || seed.parties || []).find((party) => party.type === "Jeweller") || {};
  const staff = (state?.staffs || seed.staffs || [])[0] || {};
  return normalizeCashWeightJeweller({
    entryNo: `CF${String(((state?.cashWeightJewellers || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    mode: "Payment",
    partyType: "Jeweller",
    onAccount: false,
    partyCode: jeweller.customerCode || "",
    partyName: jeweller.name || "",
    preparedBy: staff.name || "",
    cashBankCode: "322",
    cashBank: "Canara Bank Edakkara",
    remarks: "",
    lines: []
  });
}

function normalizeCashWeightJeweller(item = {}) {
  return {
    ...normalizeCashWeightSmith(item),
    partyType: "Jeweller",
    lines: (item.lines || []).map(normalizeCashWeightSmithLine)
  };
}

