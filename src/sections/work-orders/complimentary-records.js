function normalizeComplimentaryStock(record = {}) {
  const purchased = Number(record.purchased || 0);
  const issued = Number(record.issued || 0);
  return {
    id: record.id || record.itemId || crypto.randomUUID(),
    itemId: record.itemId || record.id || "",
    itemName: record.itemName || record.name || "",
    unit: record.unit || "Nos",
    purchased,
    issued,
    balance: Number(record.balance ?? (purchased - issued))
  };
}

function complimentaryItemCatalog() {
  const fromStock = (state?.complimentaryStock || seed.complimentaryStock || []).map((item) => ({
    itemId: item.itemId,
    itemName: item.itemName,
    unit: item.unit || "Nos"
  }));
  const fromMasters = (state?.itemMasters || seed.itemMasters || []).map((item) => ({
    itemId: item.itemId,
    itemName: item.itemName,
    unit: "Nos"
  }));
  const map = new Map();
  const sources = sharedWorkspace ? [...fromMasters, ...fromStock] : [...fromStock, ...fromMasters];
  sources.filter((item) => item.itemName).forEach((item) => {
    map.set(item.itemName, item);
  });
  return [...map.values()];
}

function complimentaryUnitOptions() {
  const units = (state?.itemCategories?.units || seed.itemCategories.units || []).map((unit) => unit.name).filter(Boolean);
  return [...new Set(["Nos", ...units])];
}

function complimentaryItemDropdown(index, value, type) {
  const options = complimentaryItemCatalog().map((item) => item.itemName);
  const list = [...new Set(["", ...options, value].filter((item) => item !== undefined))];
  return `<select class="grid-input" data-complimentary-${type}-line-field="itemName" data-index="${index}">${list.map((option) => `<option ${option === value ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`;
}

function complimentaryLineSelect(field, value, options, type, index) {
  const list = [...new Set(["", ...(options || []), value].filter((item) => item !== undefined))];
  return `<select class="grid-input" data-complimentary-${type}-line-field="${field}" data-index="${index}">${list.map((option) => `<option ${option === value ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`;
}

function complimentaryPartyDropdown(field, value, attr, type = "Supplier") {
  const options = (state?.parties || []).filter((party) => party.type === type).map((party) => party.name).filter(Boolean);
  const list = [...new Set(["", ...options, value].filter((item) => item !== undefined))];
  return `<select class="classic-input" ${attr}="${field}">${list.map((option) => `<option ${option === value ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`;
}

function defaultComplimentaryPurchaseLine() {
  return {
    id: crypto.randomUUID(),
    itemId: "",
    itemName: "",
    quantity: 0,
    unit: "Nos",
    foc: 0,
    price: 0,
    total: 0
  };
}

function normalizeComplimentaryPurchaseLine(line = {}) {
  const catalogItem = complimentaryItemCatalog().find((item) => item.itemName === line.itemName || item.itemId === line.itemId);
  const quantity = Number(line.quantity || 0);
  const foc = Number(line.foc || 0);
  const price = Number(line.price || 0);
  return {
    id: line.id || crypto.randomUUID(),
    itemId: line.itemId || catalogItem?.itemId || "",
    itemName: line.itemName || catalogItem?.itemName || "",
    quantity,
    unit: line.unit || catalogItem?.unit || "Nos",
    foc,
    price,
    total: complimentaryPurchaseLineTotal(quantity, foc, price)
  };
}

function defaultComplimentaryIssueLine() {
  return {
    id: crypto.randomUUID(),
    itemId: "",
    itemName: "",
    quantity: 0,
    unit: "Nos"
  };
}

function normalizeComplimentaryIssueLine(line = {}) {
  const catalogItem = complimentaryItemCatalog().find((item) => item.itemName === line.itemName || item.itemId === line.itemId);
  return {
    id: line.id || crypto.randomUUID(),
    itemId: line.itemId || catalogItem?.itemId || "",
    itemName: line.itemName || catalogItem?.itemName || "",
    quantity: Number(line.quantity || 0),
    unit: line.unit || catalogItem?.unit || "Nos"
  };
}

function defaultComplimentaryPurchase() {
  const supplier = supplierPartyByCode("S0014") || (state?.parties || []).find((party) => party.type === "Supplier");
  const staff = (state?.staffs || []).find((item) => item.name === "ABDUL SALAM AP") || state?.staffs?.[0] || (sharedWorkspace ? { name: sharedStaff?.username } : seed.staffs[0]);
  return {
    id: crypto.randomUUID(),
    entryNo: `CP${String((state?.complimentaryPurchases || []).length + 1).padStart(5, "0")}`,
    refNo: "",
    date: complimentaryDateValue(),
    time: nowTimeWithSeconds(),
    mode: "Credit",
    partyId: supplier?.customerCode || "",
    partyName: supplier?.name || "",
    address: supplier?.address || "",
    preparedBy: staff?.name || "",
    addition: 0,
    discount: 0,
    lines: [defaultComplimentaryPurchaseLine()]
  };
}

function complimentaryPurchaseFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizeComplimentaryPurchaseLine);
  const addition = Number(record.addition || 0);
  const discount = Number(record.discount || 0);
  return complimentaryPurchaseTotals({ lines, addition, discount });
}

function normalizeComplimentaryPurchase(record = {}) {
  if (sharedWorkspace && record.saved) return record;
  const lines = (record.lines?.length ? record.lines : [defaultComplimentaryPurchaseLine()]).map(normalizeComplimentaryPurchaseLine);
  const financials = complimentaryPurchaseFinancials({ ...record, lines });
  return {
    ...(sharedWorkspace && { suggestedEntryNo: record.suggestedEntryNo, sharedNew: record.sharedNew }),
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "",
    refNo: record.refNo || "",
    date: record.date || complimentaryDateValue(),
    time: record.time || nowTimeWithSeconds(),
    mode: record.mode || "Credit",
    partyId: record.partyId || "",
    partyName: record.partyName || "",
    address: record.address || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    addition: financials.addition,
    discount: financials.discount,
    billAmount: financials.billAmount,
    invoiceTotal: financials.invoiceTotal,
    lines
  };
}

function defaultComplimentaryIssue() {
  const staff = (state?.staffs || []).find((item) => item.name === "ABDUL SALAM AP") || state?.staffs?.[0] || (sharedWorkspace ? { name: sharedStaff?.username } : seed.staffs[0]);
  return {
    id: crypto.randomUUID(),
    entryNo: `CI${String((state?.complimentaryIssues || []).length + 1).padStart(5, "0")}`,
    refNo: "",
    date: complimentaryDateValue(),
    time: nowTimeWithSeconds(),
    issueType: "Sales / Issue",
    invoiceNo: "",
    preparedBy: staff?.name || "",
    remarks: "",
    lines: [defaultComplimentaryIssueLine()]
  };
}

function normalizeComplimentaryIssue(record = {}) {
  if (sharedWorkspace && record.saved) return record;
  return {
    ...(sharedWorkspace && { suggestedEntryNo: record.suggestedEntryNo, sharedNew: record.sharedNew }),
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "",
    refNo: record.refNo || "",
    date: record.date || complimentaryDateValue(),
    time: record.time || nowTimeWithSeconds(),
    issueType: record.issueType || "Sales / Issue",
    invoiceNo: record.invoiceNo || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remarks: record.remarks || "",
    lines: (record.lines?.length ? record.lines : [defaultComplimentaryIssueLine()]).map(normalizeComplimentaryIssueLine)
  };
}

function rebuildComplimentaryStock() {
  if (sharedWorkspace) return;
  const map = new Map();
  (seed.complimentaryStock || []).forEach((item) => {
    const normalized = normalizeComplimentaryStock(item);
    map.set(normalized.itemName, normalized);
  });
  (state.complimentaryPurchases || []).forEach((purchase) => {
    (purchase.lines || []).forEach((line) => {
      const normalized = normalizeComplimentaryPurchaseLine(line);
      if (!normalized.itemName) return;
      const current = map.get(normalized.itemName) || normalizeComplimentaryStock(normalized);
      current.itemId = normalized.itemId || current.itemId;
      current.unit = normalized.unit || current.unit;
      current.purchased += Number(normalized.quantity || 0);
      map.set(normalized.itemName, current);
    });
  });
  (state.complimentaryIssues || []).forEach((issue) => {
    (issue.lines || []).forEach((line) => {
      const normalized = normalizeComplimentaryIssueLine(line);
      if (!normalized.itemName) return;
      const current = map.get(normalized.itemName) || normalizeComplimentaryStock(normalized);
      current.itemId = normalized.itemId || current.itemId;
      current.unit = normalized.unit || current.unit;
      current.issued += Number(normalized.quantity || 0);
      map.set(normalized.itemName, current);
    });
  });
  state.complimentaryStock = [...map.values()].map((item) => normalizeComplimentaryStock({
    ...item,
    balance: Number(item.purchased || 0) - Number(item.issued || 0)
  }));
}

function complimentaryStockAvailable(itemName, excludeIssueId = "") {
  rebuildComplimentaryStock();
  const stock = (state.complimentaryStock || []).find((item) => item.itemName === itemName);
  let available = Number(stock?.balance || 0);
  if (excludeIssueId) {
    const existing = (state.complimentaryIssues || []).find((issue) => issue.id === excludeIssueId);
    (existing?.lines || []).forEach((line) => {
      if (line.itemName === itemName) available += Number(line.quantity || 0);
    });
  }
  return available;
}

function validateComplimentaryIssueStock(record = {}) {
  for (const line of record.lines || []) {
    const normalized = normalizeComplimentaryIssueLine(line);
    if (!normalized.itemName || Number(normalized.quantity || 0) <= 0) continue;
    const available = complimentaryStockAvailable(normalized.itemName, record.id);
    if (Number(normalized.quantity) > available) {
      return {
        ok: false,
        message: `Insufficient stock for ${normalized.itemName}. Available ${numericValue(available, 2)} ${normalized.unit}.`
      };
    }
  }
  return { ok: true };
}

function supplierPartyByCode(code = "") {
  const normalized = String(code || "").trim().toUpperCase();
  if (!normalized) return null;
  return (state.parties || []).find((party) => party.type === "Supplier" && String(party.customerCode || "").toUpperCase() === normalized) || null;
}

function supplierPartyByName(name = "") {
  return (state.parties || []).find((party) => party.type === "Supplier" && party.name === name) || null;
}

