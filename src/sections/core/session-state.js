
let state = null;
let sharedStaff = null;
const sharedWorkspace = Boolean(document.getElementById("shared-workspace"));
function emptySharedState(shape) {
  return Object.fromEntries(Object.entries(shape).map(([key, value]) => [
    key, Array.isArray(value) ? [] : value && typeof value === "object" ? emptySharedState(value) : ""
  ]));
}
state = sharedWorkspace ? emptySharedState(seed) : loadState();
if (!sharedWorkspace) state = ensureDemoData(state);
let active = "Dashboard";
let expandedNavGroups = new Set();
let managementView = "Customers";
let itemCategoryView = "Product";
let miscellaneousView = "Agent";
let managementSelection = { parties: {}, employee: "", itemMaster: "", accountMaster: "", categories: {}, miscellaneous: {} };
let salesView = "Sales Invoice";
let salesOrderView = "Sales Order";
let purchaseView = "Purchase Invoice";
let stockView = "Stock Register";
let barcodeView = "Barcode Entry";
let selectedBarcodeListItem = "";
let barcodeListFilter = { type: "Code", value: "" };
let workOrderView = "Smith";
let smithWorkView = "Smith";
let accountView = "Account Ledger";
let schemeView = "Scheme Members";
let utilityView = "Day Lock";
let utilityAdminAuthenticated = false;
let dayLockDraft = { from: new Date().toISOString().slice(0, 10), to: new Date().toISOString().slice(0, 10), user: "" };
let barcodeCheckingQuery = "";
let barcodeVerification = { input: "", location: "", tagWeight: 0, autoVerify: false, appendBarcodes: false, appendExpected: false, entered: [], expected: [], verified: [] };
let selectedSchemeMasterId = "MT";
let schemeMasterSearch = "";
let selectedSchemeMemberId = "H1910";
let schemeMemberSearch = "";
let schemeCollectionDraft = null;
let schemeClosureDraft = null;
let schemeCollectionReportView = "Scheme Members List";
let schemeReportOptions = { page: 0, pageSize: 50, zoom: 1, dateOpen: false, from: "2025-01-01", to: "2026-08-06", scheme: "", agent: "", paidStatus: "" };
let schemeLedgerOptions = { from: new Date().toISOString().slice(0, 10), to: new Date().toISOString().slice(0, 10), costCenter: "cost1", accountHead: "", schemeId: "" };
let selectedSchemeLedgerMemberId = "";
let billingView = "Sales";
let orderAdvanceDraft = defaultOrderAdvanceDraft("advance");
let orderAdvanceRefundDraft = defaultOrderAdvanceDraft("refund");
let smithWorkDraft = null;
let cashWeightSmithDraft = null;
let jewellerWorkDraft = null;
let cashWeightJewellerDraft = null;
let stockAdjustmentDraft = null;
let itemTransferDraft = null;
let openingStockDraft = null;
let goldDepositDraft = null;
let goldWithdrawalDraft = null;
let sampleWorkView = "Sample Issue";
let sampleIssueDraft = null;
let sampleReturnDraft = null;
let polishingDraft = null;
let serviceWorkView = "New Service / Job";
let serviceNewDraft = null;
let serviceCloseDraft = null;
let refineryView = "Refinery Issue";
let refineryReturnView = "Test Return";
let refineryFinalView = "Final Return";
let refineryIssueDraft = null;
let refineryReturnDraft = null;
let refineryFinalDraft = null;
let meltingIssueDraft = null;
let meltingReturnDraft = null;
let meltingReturnView = "Final Return";
let billwiseDrafts = {};
let bankTransactionDrafts = {};
let pdcView = "Bank Submission";
let pdcDrafts = {};
let cashVoucherDrafts = {};
let journalVoucherDraft = null;
let directEntryDraft = null;
let expenseEntryDraft = null;
let complimentaryView = "Complimentary Item Purchase";
let complimentaryPurchaseDraft = null;
let complimentaryIssueDraft = null;
let complimentaryPurchaseSelectedRow = 0;
let complimentaryIssueSelectedRow = 0;
let existingRecordPickerItems = [];
let pendingDiamondHandoff = null;
let customVoucherDraft = null;
let customVoucherEntryDraft = null;
let customVoucherConfirmDelete = true;
let selectedReport = "";
let selectedSmithLedgerParty = "";
let smithLedgerOptions = { from: "06/08/2026", to: "06/08/2026", costCenter: "cost1", search: "", detailed: false };
let selectedJewellerLedgerParty = "";
let jewellerLedgerOptions = { from: "06/08/2026", to: "06/08/2026", costCenter: "cost1", search: "", detailed: false };
let selectedJewellerDetailedLedgerParty = "";
let jewellerDetailedLedgerOptions = { from: "06/08/2026", to: "06/08/2026", costCenter: "cost1", search: "", detailed: false };
let selectedSmithDetailedLedgerParty = "";
let selectedGoldDepositLedgerParty = "";
let goldDepositLedgerPickerSelection = "";
let goldDepositLedgerOptions = { from: "06/08/2026", to: "06/08/2026", costCenter: "cost1", search: "", dateOpen: false };
let goldDepositTransactionFilter = "All";
let orderDueOptions = { date: "06/08/2026", showAtStartup: true, dateOpen: false };
let collectionDueOptions = { date: "06/08/2026", showAtStartup: true, withZero: false, dateOpen: false };
let paymentDueOptions = { date: "06/08/2026", showAtStartup: true, dateOpen: false };
let dayEndSummaryOptions = { from: "07/08/2026", to: "07/08/2026", salesOnly: false, categories: ["Diamond", "Gold", "Other", "Pure Gold", "Silver"], ready: false };
let dayEndBookOptions = { from: "01/04/2026", to: "31/03/2027", costCenter: "cost1", cashAccount: "Cash in Hand", ready: false };
let taxReportType = "Sales With HSN Summary";
let billReportType = "Customer Receivable";
let billReportFilters = { agent: "", salesman: "" };
let complimentaryReportType = "Item List";
let complimentaryMovementOptions = { item: "", from: "", to: "", ready: false };
let discountVoucherReportFilter = "All";
let smithDetailedLedgerOptions = { from: "06/08/2026", to: "06/08/2026", costCenter: "cost1", search: "", detailed: false };
let selectedFinancialReport = "";
let financialReportOptions = { from: "04/08/2026", to: "04/08/2026", shown: true, dateOpen: false, page: 0, pageSize: 18, zoom: 1, a4: true };
let selectedLedgerAccount = "";
let ledgerPickerSelection = "";
let ledgerAccountSearch = "";
let selectedVoucherReport = "";
let trialBalanceView = "General";
let trialBalanceMeasure = "Both";
let trialBalance22Ct = false;
let dayAccountView = "Voucher Summary";
let accountListOptions = { search: "", group: "All Groups", hideZero: false };
let receiptPaymentView = "Receipt";
let chartAccountOptions = { finalAccount: "All", search: "", hideZero: false };
let sundryDebtorsView = "General";
let reportSearch = "";
let globalMenuSearch = "";
let recentReportItems = [];
let stockReportOptions = { includeZero: false, groupByType: false, groupByItem: false, noFirmName: false, pageSize: "A4", barcodeType: "", categoryType: "", diamondType: "", typeType: "", summary: false, reportDateOpen: false, reportFrom: "13/07/2026", reportTo: "13/07/2026", reconciliationType: "All", reconciliationOption: "", reconciliationIgnoreZero: true, crosstabMode: "Summary", crosstabItem: "All", crosstabPrintSummarized: false, stockLedgerFrom: "13/07/2026", stockLedgerTo: "13/07/2026", stockLedgerItem: "ANKLET", stockLedgerBarcodeWise: false };
let salesReportOptions = {
  option: "Item Wise",
  shown: false,
  dateOpen: false,
  from: "01/01/2025",
  to: "16/07/2026",
  profitGroup: "item",
  profitTransaction: "all",
  profitZoom: 1,
  profitCompact: false,
  returnReportOption: "Sales Return Report",
  exchangeReportOption: "Register",
  purchaseReportOption: "Purchase Register",
  purchaseReturnReportOption: "Purchase Return Register",
  directGoldPurchaseReportOption: "Purchase Register",
  directGoldPurchaseReturnReportOption: "Purchase Return Register"
  ,diamondPurchaseReportOption: "Purchase Register"
  ,diamondSalesMode: "detailed"
  ,smithTransferParty: ""
  ,smithReconciliationOption: "Reconciliation"
  ,jewellerReconciliationOption: "Reconciliation"
  ,jewellerTransferFilter: "All"
  ,salesOrderStatus: "All"
  ,salesOrderFormat: "Register"
  ,itemTransferFormat: "1"
};
let classicColumnMenu = null;
let classicColumnFilters = {};
let classicColumnSorts = {};
let authenticated = !sharedWorkspace && sessionStorage.getItem("goldland-authenticated") === "true";

function rate(type, grade, price, time, reason) {
  return { id: crypto.randomUUID(), type, grade, price, time, reason, user: "Goldland", date: "2026-05-16" };
}

function audit(action, time = nowTime()) {
  return { id: crypto.randomUUID(), user: "Goldland", action, time, date: "2026-05-16" };
}

function stockCompareRow(category, itemId, name, itemNos, itemGross, itemStone, itemNet, barNos, barGross, barStone, barNet) {
  return {
    category,
    itemId,
    name,
    itemNos,
    itemGross,
    itemStone,
    itemNet,
    separatorA: "...",
    barNos,
    barGross,
    barStone,
    barNet,
    separatorB: "...",
    diffNos: itemNos - barNos,
    diffGross: itemGross - barGross,
    diffStone: itemStone - barStone,
    diffNet: itemNet - barNet
  };
}

function nextCustomerId() {
  const source = typeof state === "undefined" ? seed.parties : state.parties;
  const count = (source || []).filter((party) => party.type === "Customer").length + 1;
  return `C${String(count).padStart(4, "0")}`;
}

function nextPartyCode(type) {
  const prefixes = { Customer: "C", Supplier: "S", Smith: "M", Refiner: "R" };
  const source = typeof state === "undefined" ? seed.parties : state.parties;
  const count = (source || []).filter((party) => party.type === type).length + 1;
  return `${prefixes[type] || "P"}${String(count).padStart(4, "0")}`;
}

function nextEmployeeId() {
  const source = typeof state === "undefined" ? seed.staffs : state.staffs;
  return `E${String((source || []).length + 1).padStart(4, "0")}`;
}

function nextAccountMasterId() {
  const source = typeof state === "undefined" ? seed.accountMasters : state.accountMasters;
  return `G${String((source || []).length + 106).padStart(4, "0")}`;
}

function nextItemMasterId() {
  const source = typeof state === "undefined" ? seed.itemMasters : state.itemMasters;
  return `IT${String((source || []).length + 1).padStart(3, "0")}`;
}

