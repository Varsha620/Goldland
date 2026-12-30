function normalizeScheme(item) {
  const normalized = {
    memberId: item.memberId || "",
    member: item.member || item.memberName || "",
    address: item.address || "",
    place: item.place || "",
    city: item.city || "",
    area: item.area || "",
    mobile: item.mobile || "",
    nomineeName: item.nomineeName || "",
    relationMobile: item.relationMobile || "",
    relation: item.relation || "",
    idProof: item.idProof || "",
    collectionAgent: item.collectionAgent || "",
    active: item.active !== false,
    photo: item.photo || "",
    qty: Number(item.qty || 0),
    joinDate: item.joinDate || "",
    endDate: item.endDate || "",
    opAmount: Number(item.opAmount || 0),
    opWeight: Number(item.opWeight || 0),
    opDate: item.opDate || "",
    collection: Number(item.collection || item.due || 0),
    ...item
  };
  normalized.schemeLines = (item.schemeLines?.length ? item.schemeLines : [{
    scheme: normalized.scheme || "MT SUVARNA", book: normalized.book || "", qty: normalized.qty || 1,
    joinDate: normalized.joinDate || "", endDate: normalized.endDate || "", opAmount: normalized.opAmount || 0,
    opWeight: normalized.opWeight || 0, opDate: normalized.opDate || normalized.joinDate || "", agent: normalized.collectionAgent || ""
  }]).map((line) => ({ ...line, qty: Number(line.qty || 0), opAmount: Number(line.opAmount || 0), opWeight: Number(line.opWeight || 0) }));
  normalized.investedAmount = Number(item.investedAmount ?? item.balance ?? item.opAmount ?? 0);
  normalized.accumulatedWeight = Number(item.accumulatedWeight ?? item.opWeight ?? 0);
  normalized.averageRate = Number(item.averageRate ?? (normalized.accumulatedWeight > 0 ? normalized.investedAmount / normalized.accumulatedWeight : 0));
  normalized.ledgerOpeningAmount = Number(item.ledgerOpeningAmount ?? normalized.investedAmount);
  normalized.ledgerOpeningWeight = Number(item.ledgerOpeningWeight ?? normalized.accumulatedWeight);
  return normalized;
}

function normalizeAccount(item) {
  return {
    date: item.date || "16-05-2026",
    vouNo: item.vouNo || "",
    particular: item.particular || item.ledger,
    crdr: item.crdr || (Number(item.balance || 0) < 0 ? "Cr" : "Dr"),
    ...item
  };
}

function normalizeAccountMaster(item) {
  return {
    accountId: item.accountId || item.id || nextAccountMasterId(),
    accountName: item.accountName || item.name || "",
    aliasName: item.aliasName || "",
    subSchedule: item.subSchedule || "Agents",
    openingBalance: Number(item.openingBalance || 0),
    balanceType: item.balanceType || "Dr",
    opDate: item.opDate || new Date().toLocaleDateString("en-GB"),
    status: item.status || "ACTIVE",
    costCenter: item.costCenter || "Main shop",
    mobile: item.mobile || item.phone || "",
    adminOnly: Boolean(item.adminOnly)
  };
}

function saveState() {
  if (sharedWorkspace) return;
  localStorage.setItem("goldland-state", JSON.stringify(state));
}

function money(value) {
  return `Rs.${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function signedMoney(value) {
  const number = Number(value || 0);
  return number < 0 ? `-${money(Math.abs(number))}` : money(number);
}

function grams(value) {
  return `${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 3 })} g`;
}

function numericValue(value, decimals = 3) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return "0";
  return number.toFixed(decimals).replace(/\.?0+$/, "");
}

function moneyValue(value) {
  return numericValue(value, 2);
}

function parseEntryNumber(value) {
  const normalized = String(value ?? "").replace(/[^0-9.-]/g, "");
  return Number(normalized) || 0;
}

function activeGoldRate() {
  const source = state?.rates || seed.rates;
  const map = new Map();
  for (const item of source || []) map.set(`${item.type}-${item.grade}`, item);
  return map.get("Gold-22K")?.price || 0;
}

function latestDiamondRate() {
  const source = state?.rates || seed.rates;
  const diamond = [...(source || [])].reverse().find((item) => item.type === "Diamond");
  return Number(diamond?.price || 0);
}

function defaultEntryLine(section = "sales") {
  const rate = activeGoldRate();
  const defaults = {
    sales: { item: "GLD", itemName: "", description: "", qty: 1, gross: 0, stone: 0, wastage: 0, stoneCharge: 0, rate, va: 0, makingCharge: 0, taxPct: 3 },
    order: { item: "GLD", itemCode: "", itemName: "", qty: 1, gross: 0, stone: 0, wastage: 0, stoneCharge: 0, rate, va: 0, makingCharge: 0, taxPct: 0, length: "", breadth: "", model: "" },
    exchange: { item: "OG", itemName: "OLD GOLD", qty: 1, gross: 0, stone: 0, mudLess: 0, lessPct: 0, lessWeight: 0, touchPct: 0, touchLess: 0, stoneCharge: 0, rateLessPct: 0, rate, taxPct: 0 },
    return: { item: "GLD", itemName: "", qty: 1, gross: 0, stone: 0, wastage: 0, stoneCharge: 0, va: 0, makingCharge: 0, rate, taxPct: 3 },
    purchase: { item: "OG", itemName: "OLD GOLD", qty: 1, gross: 0, stone: 0, mudLess: 0, lessPct: 0, lessWeight: 0, touchPct: 0, touchLess: 0, stoneCharge: 0, rateLessPct: 0, rate, taxPct: 0 }
  };
  const key = section === "purchase" ? "purchase" : section;
  return normalizeBillLine(defaults[key] || defaults.sales, 0, state.bills[0] || {}, key);
}

function nowTime() {
  return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function nowTimeWithSeconds() {
  return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
}

function complimentaryDateValue(date = new Date()) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(date.getDate()).padStart(2, "0");
  const year = String(date.getFullYear()).slice(-2);
  return `${day}-${months[date.getMonth()]}-${year}`;
}

function defaultOrderAdvanceDraft(type = "advance") {
  const order = state?.salesOrders?.[0] || (!sharedWorkspace && seed.salesOrders?.[0]) || {};
  const base = {
    pickOrder: order.entryNo || order.refNo || "",
    goldRateGram: activeGoldRate(),
    goldRateEightGram: activeGoldRate() * 8,
    entryNo: "",
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTimeWithSeconds(),
    preparedBy: state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs?.[0]?.name) || "",
    paymentMode: "Cash",
    cashBank: "Cash in Hand",
    advanceAmount: 0,
    advanceWeight: 0,
    exchangeAmount: 0,
    exchangeWeight: 0,
    refundAmount: 0,
    refundWeight: 0,
    remark: ""
  };
  return type === "refund" ? { ...base, preparedBy: state?.staffs?.[0]?.name || "ABDUL SALAM AP" } : base;
}

function latestRates() {
  const map = new Map();
  for (const item of state.rates) map.set(`${item.type}-${item.grade}`, item);
  return [...map.values()];
}

function latestRateValue(type, grade, fallback = 0) {
  return latestRates().find((item) => item.type === type && item.grade === grade)?.price ?? fallback;
}

function totals() {
  const sales = state.bills.filter((bill) => bill.type.includes("Sale")).reduce((sum, bill) => sum + bill.amount, 0);
  const purchases = state.bills.filter((bill) => bill.type.toLowerCase().includes("purchase")).reduce((sum, bill) => sum + bill.amount, 0);
  const cash = state.accounts.find((row) => row.ledger === "Cash in Hand")?.balance || 0;
  const stockWeight = state.stock.reduce((sum, item) => sum + Number(item.gross), 0);
  const schemeDue = state.schemes.reduce((sum, item) => sum + Number(item.due), 0);
  return { sales, purchases, cash, stockWeight, schemeDue };
}

