const sharedMasterKeys = ["parties", "staffs", "itemMasters", "accountMasters", "itemCategories", "miscellaneous"];
let sharedMasterSnapshot = null;
let sharedRecoveryConfigured = false;
let sharedDiagnostics = null;
let sharedAuditEvents = null;
let sharedReconciliation = null;

async function sharedUtilityAction(path, body) {
  if (sharedBusy) return;
  sharedBusy = true;
  try {
    const result = await sharedRequest(`/api/pilot/${path}`, "POST", body);
    if (result.lock) {
      state.utilities.dayLock = result.lock;
      if (result.lock.locked) dayLockDraft = { ...dayLockDraft, from: result.lock.from, to: result.lock.to, user: result.lock.user };
      sharedStatus = result.lock.locked ? "Accounting days locked." : "Accounting days unlocked.";
    } else {
      sharedStatus = body.command === "backup" ? `Encrypted backup created: ${result.file}` : `Verified restore copy created: ${result.file}`;
    }
  } catch (error) {
    sharedStatus = error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}
let sharedBusy = false;
let sharedStatus = "";
let sharedStock = [];
let sharedBarcodeQuery = "";
let sharedSalePending = null;
let sharedSalePendingView = null;
let sharedLastPrintedSale = null;
let sharedReturnSources = [];
let sharedPurchasePending = null;
let sharedPurchaseReversal = null;
let sharedPurchaseDraft = null;
let sharedPurchaseRecords = [];
let sharedLastPurchase = null;
let sharedReturnDraft = null;
let sharedStockDocumentPending = null;
let sharedBarcodeHistory = [];
let sharedJournalPending = null;
let sharedVoucherPending = null;

function sharedVoucherConfig() {
  if (accountView === "Direct Entry") return {
    path: "/api/pilot/vouchers/direct-entry", suffix: "direct-entry", shell: ".direct-entry-shell",
    draft: directEntryRecord, clear: () => { directEntryDraft = defaultDirectEntry(); },
    open: (record) => { directEntryDraft = { ...normalizeDirectEntry(record), sharedSaved: true, reversal: record.reversal }; }
  };
  if (accountView === "Custom Voucher") return {
    path: "/api/pilot/vouchers/custom-voucher", suffix: "custom-voucher", shell: ".custom-voucher-shell",
    draft: customVoucherDraftRecord,
    clear: () => { customVoucherDraft = defaultCustomVoucher(); customVoucherEntryDraft = defaultCustomVoucherEntryLine(); },
    open: (record) => { customVoucherDraft = { ...normalizeCustomVoucher(record), sharedSaved: true, reversal: record.reversal }; }
  };
  const billwiseType = { "Bill Wise Collection": "collection", "Bill Wise Payment": "payment",
    "Discount in Credit Note": "credit", "Discount in Debit Note": "debit" }[accountView];
  if (billwiseType) return {
    path: `/api/pilot/vouchers/billwise-${billwiseType}`, suffix: `billwise-${billwiseType}`, shell: ".billwise-shell",
    draft: () => billwiseDraft(billwiseType),
    clear: () => { billwiseDrafts[billwiseType] = defaultBillwiseTransaction(billwiseType); },
    open: (record) => { billwiseDrafts[billwiseType] = { ...normalizeBillwiseTransaction(record, billwiseType), sharedSaved: true, reversal: record.reversal }; }
  };
  if (accountView === "Expense Entry") return {
    path: "/api/pilot/vouchers/expense",
    suffix: "expense-entry",
    shell: ".expense-entry-shell",
    draft: expenseEntryRecord,
    clear: () => { expenseEntryDraft = null; },
    open: (record) => {
      expenseEntryDraft = { ...normalizeExpenseEntry(record), sharedSaved: true, reversal: record.reversal,
        workSourceId: record.workSourceId };
    }
  };
  const [family, type] = {
    "Cash Receipt": ["cash", "receipt"], "Cash Payment": ["cash", "payment"],
    "Bank Deposit": ["bank", "deposit"], "Bank Withdrawal": ["bank", "withdrawal"]
  }[accountView] || [];
  if (!family) return null;
  const cash = family === "cash";
  const drafts = cash ? cashVoucherDrafts : bankTransactionDrafts;
  return {
    path: `/api/pilot/vouchers/${family}-${type}`,
    suffix: `${cash ? "cash-voucher" : "bank-transaction"}-${type}`,
    shell: cash ? ".cash-voucher-shell" : ".bank-transaction-shell",
    draft: () => cash ? cashVoucherDraft(type) : bankTransactionDraft(type),
    clear: () => { delete drafts[type]; },
    open: (record) => {
      const normalize = cash ? normalizeCashVoucher : normalizeBankTransaction;
      drafts[type] = { ...normalize(record, type), sharedSaved: true, reversal: record.reversal };
    }
  };
}

async function sharedVoucherAction(action, value) {
  const config = sharedVoucherConfig();
  if (!config || sharedBusy || (sharedVoucherPending && sharedVoucherPending.action !== action)) return;
  const draft = config.draft();
  if (action === "refresh" && config.suffix === "direct-entry" && !draft.sharedSaved) {
    return sharedVoucherAction("edit");
  }
  if (["new", "refresh"].includes(action) || (action === "delete" && !draft.sharedSaved && !sharedVoucherPending)) {
    config.clear();
    sharedStatus = "";
    if (config.suffix === "expense-entry") return refreshSharedWorkspace("Accounts");
    return render();
  }
  if (action === "delete" && !value && !sharedVoucherPending) {
    return openModal("Reverse voucher", "Enter the reason for reversing this posting.",
      '<label><span>Reason</span><input name="reason" maxlength="500" required /></label>', "Reverse", "sharedVoucherReversal");
  }
  sharedBusy = true;
  try {
    if (action === "edit" && !value) {
      const { vouchers } = await sharedRequest(config.path);
      if (!vouchers.length) {
        sharedStatus = "No shared vouchers have been posted.";
        return render();
      }
      const options = vouchers.map((record) => `<option value="${escapeHtml(record.id)}">${escapeHtml(record.entryNo || record.voucherNo || record.refNo || record.id)} · ${escapeHtml(record.date)}${record.reversal ? " · Reversed" : ""}</option>`).join("");
      return openModal("Open voucher", "Choose a posted voucher.",
        `<label><span>Voucher</span><select name="id">${options}</select></label>`, "Open", "openSharedVoucher");
    }
    let result;
    if (action === "edit") {
      result = await sharedRequest(`${config.path}/${encodeURIComponent(value)}`);
    } else {
      if (action === "save" && draft.sharedSaved) throw new Error("Choose Refresh to start a new voucher.");
      if (!sharedVoucherPending) {
        const { id, lines, ...header } = draft;
        if (header.suggestedEntryNo === header.entryNo) header.entryNo = "";
        sharedVoucherPending = { action, view: accountView,
          url: action === "delete" ? `${config.path}/${encodeURIComponent(id)}/reverse` : config.path,
          body: action === "delete" ? { reason: value } : structuredClone({ id, header, lines }) };
      }
      result = await sharedRequest(sharedVoucherPending.url, "POST", sharedVoucherPending.body);
      sharedVoucherPending = null;
    }
    config.open(result.voucher);
    sharedStatus = result.voucher.reversal ? "Shared voucher reversed." : "Shared voucher saved.";
  } catch (error) {
    if ([400, 403, 404, 409, 413, 415].includes(error.status)) sharedVoucherPending = null;
    sharedStatus = sharedVoucherPending ? `${error.message} Retry the same action to confirm the voucher.` : error.message;
  } finally {
    sharedBusy = false;
  }
  render();
}
let sharedJournalSaved = false;
let sharedOpeningPending = null;
let sharedPurchaseVariantPending = null;
let sharedDiamondSalePending = null;
let sharedCashLedgerRows = [];
let sharedAccountLedgerRows = [];
let sharedAccountLedgerByName = new Map();

function sharedAccountLedgerView(view = active) {
  return (view === "Accounts" && accountView === "Account Ledger") ||
    (view === "Financial Reports" && selectedFinancialReport === "Ledger");
}
let sharedPendingWorkTags = [];
let loadedOpeningDate = "";

async function sharedRequest(path, method = "GET", body) {
  const response = await fetch(path, body === undefined ? undefined : {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  if (response.status === 401) {
    sharedStaff = null;
    render();
    throw new Error("Sign in again to continue.");
  }
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "Could not reach the shared database.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function sharedScreenConnected(view = active) {
  const isAdmin = sharedStaff?.role === "admin";
  return view === "Dashboard" || (view === "Sales" && ["Sales Invoice", "Sales Return", "DMD Sales WholeSales", "DMD Return/DMD OP"].includes(salesView)) ||
    (view === "Stock" && stockView === "Stock Register") ||
    (isAdmin && (sharedOrderScreen(view) || view === "Management" || view === "Schemes" || Boolean(sharedReportScope(view)) ||
      (view === "Utilities" && UTILITY_ITEMS.includes(utilityView)) ||
      (view === "Financial Reports" && !selectedFinancialReport) || (view === "Stock" && stockView === OPENING_STOCK_VIEW) ||
      (view === "Financial Reports" && selectedFinancialReport === "Cash Book") ||
      sharedAccountLedgerView(view) || (view === "Accounts" && (["Journal Voucher", "PDC Transactions"].includes(accountView) || sharedVoucherConfig())) ||
      (view === "Barcode" && BARCODE_ITEMS.includes(barcodeView)) ||
      (view === "Purchase" && (purchaseView === "Purchase Invoice" || sharedPurchaseVariantView())) || Boolean(sharedStockDocumentKind(view))));
}

function sharedOrderScreen(view = active) {
  return view === "Sales" && ["Sales Order", "Additional Order Advance", "Order Advance Refund"].includes(salesView);
}

let sharedOrderPending = null;
async function loadSharedOrders() {
  const draft = state.salesOrders?.[0];
  const { orders, movements } = await sharedRequest("/api/pilot/sales-orders");
  state.salesOrders = orders.map((order) => normalizeBill({ ...order, sharedOrder: true }));
  if (draft?.sharedOrder && !draft.saved) state.salesOrders.unshift(draft);
  state.orderAdvances = movements.filter(({ type }) => type === "advance");
  state.orderAdvanceRefunds = movements.filter(({ type }) => type === "refund");
}

async function writeSharedOrder(action) {
  if (sharedBusy) return;
  const refund = action.endsWith("refund");
  const movement = /^(save|delete)-order-(advance|refund)$/.test(action);
  const draft = refund ? orderAdvanceRefundDraft : orderAdvanceDraft;
  sharedBusy = true;
  try {
    if (sharedOrderPending && sharedOrderPending.action !== action) throw new Error("Retry the pending order action first.");
    if (!sharedOrderPending) {
      let body;
      if (movement) {
        const order = findSalesOrderForAdvance(draft.pickOrder);
        if (!order?.saved) throw new Error("Retrieve a saved sales order first.");
        if (action.startsWith("delete")) {
          const record = orderAdvanceRecords(order, refund ? "refund" : "advance")[0];
          if (!record) throw new Error("No saved record found for this order.");
          if (!window.confirm("Reverse the latest saved order advance entry?")) return;
          body = { action: "reverse", id: record.id };
        } else body = { action: "movement", id: crypto.randomUUID(), orderId: order.id, type: refund ? "refund" : "advance", draft };
      } else {
        const order = structuredClone(captureSalesHeaderFields());
        if (!order) throw new Error("Select an order first.");
        if (action === "finish-sales-order") Object.assign(order, { status: "Finished", finished: true, closedDate: new Date().toLocaleDateString("en-GB") });
        capturePendingStockEntry(order);
        body = { action: "save", requestId: crypto.randomUUID(), order };
      }
      sharedOrderPending = { action, body: structuredClone(body) };
    }
    const result = await sharedRequest("/api/pilot/sales-orders", "POST", sharedOrderPending.body);
    if (result.order) state.salesOrders = state.salesOrders.filter(({ id }) => id !== result.order.id);
    await loadSharedOrders();
    sharedOrderPending = null;
    if (result.order) {
      const index = state.salesOrders.findIndex(({ id }) => id === result.order.id);
      if (index >= 0) state.salesOrders.unshift(...state.salesOrders.splice(index, 1));
      if (action !== "finish-sales-order") newSalesRecord({ afterSave: true });
    }
    if (result.movement) {
      if (refund) orderAdvanceRefundDraft = defaultOrderAdvanceDraft("refund");
      else orderAdvanceDraft = defaultOrderAdvanceDraft("advance");
    }
    sharedStatus = action.startsWith("delete") ? "Order advance entry reversed." : "Shared order entry saved.";
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) sharedOrderPending = null;
    sharedStatus = sharedOrderPending ? `${error.message} Retry the same order action.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

const sharedDiamondPaths = { "Diamond Purchase": "diamond", "Diamond Purchase Return": "diamond-return", "DMD Stone Purchase": "stone" };
function sharedPurchaseVariantView() {
  return Boolean(sharedDiamondPaths[purchaseView]) || ["Direct Purchase", "Direct Purchase Return"].includes(purchaseView);
}

function sharedStockDocumentKind(view = active) {
  if (view === "Purchase" && purchaseView === "Purchase Return") return "purchase-return";
  if (view === "Stock" && stockView === "Stock Adjustments") return "stock-adjustment";
  if (view === "Stock" && stockView === "Item Transfer") return "item-transfer";
  if (view === "Stock" && stockView === "Gold Deposit") return "gold-deposit";
  if (view === "Stock" && stockView === "Gold Withdrawal") return "gold-withdrawal";
  if (view === "Work Orders" && workOrderView === "Refining") return ({ "Refinery Issue": "refinery-issue",
    "Refinery Return": "refinery-return", "Refinery Final Return": "refinery-final",
    "Melting Issue": "melting-issue", "Melting Return": "melting-return" })[refineryView] || "";
  if (view === "Work Orders" && workOrderView === "Complimentary Item") return complimentaryView === "Complimentary Item Issue" ? "complimentary-issue" : "complimentary-purchase";
  if (view === "Work Orders" && workOrderView === "Service / Job") return serviceWorkView === "Close Service / Job" ? "service-close" : "service-new";
  if (view === "Work Orders" && workOrderView === "Sample") return sampleWorkView === "Sample Return" ? "sample-return" : "sample-issue";
  if (view === "Work Orders" && workOrderView === "Jeweller" && smithWorkView === "Jeweller") return "jeweller-work";
  if (view === "Work Orders" && workOrderView === "Jeweller" && smithWorkView === "Cash for Weight Jeweller") return "cash-weight-jeweller";
  if (view === "Work Orders" && workOrderView === "Polishing") return "polishing-work";
  if (view === "Work Orders" && workOrderView === "Smith" && smithWorkView === "Smith") return "smith-work";
  if (view === "Work Orders" && workOrderView === "Smith" && smithWorkView === "Cash for Weight Smith") return "cash-weight-smith";
  return "";
}

function sharedGoldKind(kind) {
  return ["gold-deposit", "gold-withdrawal"].includes(kind);
}

function sharedWorkConfig(kind) {
  if (kind === "complimentary-purchase") return {
    get: () => complimentaryPurchaseDraft, set: (record) => { complimentaryPurchaseDraft = record; }, fresh: defaultComplimentaryPurchase
  };
  if (kind === "complimentary-issue") return {
    get: () => complimentaryIssueDraft, set: (record) => { complimentaryIssueDraft = record; }, fresh: defaultComplimentaryIssue
  };
  const name = { "sample-issue": "sampleIssue", "sample-return": "sampleReturn", "polishing-work": "polishing",
    "smith-work": "smith", "cash-weight-smith": "cashSmith", "jeweller-work": "jeweller", "cash-weight-jeweller": "cashJeweller",
    "refinery-issue": "refineryIssue", "refinery-return": "refineryReturn", "refinery-final": "refineryFinal", "melting-issue": "meltingIssue", "melting-return": "meltingReturn",
    "service-new": "serviceNew", "service-close": "serviceClose" }[kind];
  return name ? { name, ...operationalConfig(name) } : null;
}

function applySharedPartyWorkRecords({ smithRecords, smithCashRecords, jewellerRecords, jewellerCashRecords, refineryIssues, refineryReturns, refineryFinals, meltingIssues, meltingReturns, serviceJobs, serviceClosures, complimentaryStock }) {
  const asRecords = (documents) => documents.map(({ id, header, lines, postedAt }) => ({
    ...header, id, lines, createdAt: postedAt
  }));
  if (smithRecords) state.smithWorkOrders = asRecords(smithRecords);
  if (smithCashRecords) state.cashWeightSmiths = asRecords(smithCashRecords);
  if (jewellerRecords) state.jewellerWorkOrders = asRecords(jewellerRecords);
  if (jewellerCashRecords) state.cashWeightJewellers = asRecords(jewellerCashRecords);
  if (refineryIssues) state.refineryIssues = asRecords(refineryIssues);
  if (refineryReturns) state.refineryReturns = asRecords(refineryReturns);
  if (refineryFinals) state.refineryFinalReturns = asRecords(refineryFinals);
  if (meltingIssues) state.meltingIssues = asRecords(meltingIssues);
  if (meltingReturns) state.meltingReturns = asRecords(meltingReturns);
  if (serviceJobs) state.serviceJobs = serviceJobs.map(({ id, header, lines, postedAt, jobStatus, pending }) => ({
    ...header, id, lines, createdAt: postedAt, jobStatus, sharedPending: pending.jobs > 0
  }));
  if (serviceClosures) state.serviceClosures = asRecords(serviceClosures);
  if (complimentaryStock) state.complimentaryStock = complimentaryStock;
}

async function lockSharedWorkspace() {
  try {
    await sharedRequest("/api/staff/sign-out", "POST", {});
    window.location.replace("/");
  } catch (error) {
    sharedStatus = error.message;
    render();
  }
}

function applySharedMasters(snapshot) {
  sharedMasterSnapshot = snapshot;
  for (const key of sharedMasterKeys) state[key] = structuredClone(snapshot.data[key]);
}

async function refreshSharedWorkspace(view = active) {
  if (sharedDiamondSalePending && (view !== "Sales" || salesView !== sharedDiamondSalePending.view)) {
    active = "Sales";
    salesView = sharedDiamondSalePending.view;
    sharedStatus = "Retry the pending diamond sale action before leaving this document.";
    render();
    return;
  }
  if (sharedBusy || !sharedStaff) return;
  if (sharedSchemePending && (view !== "Schemes" || schemeView !== sharedSchemePending.view)) {
    active = "Schemes";
    schemeView = sharedSchemePending.view;
    sharedStatus = "Retry the pending scheme entry before leaving this screen.";
    render();
    return;
  }
  if (sharedPdcPending && (view !== "Accounts" || accountView !== "PDC Transactions" || pdcView !== sharedPdcPending.view)) {
    active = "Accounts";
    accountView = "PDC Transactions";
    pdcView = sharedPdcPending.view;
    sharedStatus = "Retry the pending cheque transaction before leaving this screen.";
    render();
    return;
  }
  if (sharedVoucherPending && (view !== "Accounts" || accountView !== sharedVoucherPending.view)) {
    active = "Accounts";
    accountView = sharedVoucherPending.view;
    sharedStatus = "Retry the pending voucher action before leaving this screen.";
    render();
    return;
  }
  if (sharedPurchaseVariantPending && (view !== "Purchase" || purchaseView !== sharedPurchaseVariantPending.view)) {
    active = "Purchase";
    purchaseView = sharedPurchaseVariantPending.view;
    sharedStatus = "Retry the pending action before leaving this purchase.";
    render();
    return;
  }
  if (sharedStockDocumentPending && sharedStockDocumentPending.kind !== sharedStockDocumentKind(view)) {
    if (sharedWorkConfig(sharedStockDocumentPending.kind)) {
      active = "Work Orders";
      workOrderView = { "polishing-work": "Polishing", "smith-work": "Smith", "cash-weight-smith": "Smith", "jeweller-work": "Jeweller", "cash-weight-jeweller": "Jeweller" }[sharedStockDocumentPending.kind] || "Sample";
      if (/^(refinery|melting)-/.test(sharedStockDocumentPending.kind)) {
        workOrderView = "Refining";
        refineryView = { "refinery-issue": "Refinery Issue", "refinery-return": "Refinery Return",
          "refinery-final": "Refinery Final Return", "melting-issue": "Melting Issue",
          "melting-return": "Melting Return" }[sharedStockDocumentPending.kind];
      }
      if (sharedStockDocumentPending.kind.startsWith("complimentary-")) {
        workOrderView = "Complimentary Item";
        complimentaryView = sharedStockDocumentPending.kind === "complimentary-issue" ? "Complimentary Item Issue" : "Complimentary Item Purchase";
      }
      if (sharedStockDocumentPending.kind.startsWith("service-")) {
        workOrderView = "Service / Job";
        serviceWorkView = sharedStockDocumentPending.kind === "service-close" ? "Close Service / Job" : "New Service / Job";
      }
      if (workOrderView === "Jeweller") smithWorkView = sharedStockDocumentPending.kind === "cash-weight-jeweller" ? "Cash for Weight Jeweller" : "Jeweller";
      if (workOrderView === "Smith") smithWorkView = sharedStockDocumentPending.kind === "cash-weight-smith" ? "Cash for Weight Smith" : "Smith";
      sampleWorkView = sharedStockDocumentPending.kind === "sample-return" ? "Sample Return" : "Sample Issue";
    } else if (sharedStockDocumentPending.kind === "purchase-return") {
      active = "Purchase";
      purchaseView = "Purchase Return";
      state.bills = [sharedReturnDraft];
    } else {
      active = "Stock";
      stockView = { "item-transfer": "Item Transfer", "gold-deposit": "Gold Deposit",
        "gold-withdrawal": "Gold Withdrawal" }[sharedStockDocumentPending.kind] || "Stock Adjustments";
    }
    sharedStatus = "Retry the pending action before leaving this document.";
    render();
    return;
  }
  if (sharedSalePending && (view !== "Sales" || salesView !== sharedSalePendingView)) {
    active = "Sales";
    salesView = sharedSalePendingView;
    sharedStatus = "Retry Save to confirm the pending invoice before leaving it.";
    render();
    return;
  }
  if ((sharedPurchasePending || sharedPurchaseReversal) && (view !== "Purchase" || purchaseView !== "Purchase Invoice")) {
    active = "Purchase";
    purchaseView = "Purchase Invoice";
    sharedStatus = "Retry Save to confirm the pending purchase before leaving it.";
    render();
    return;
  }
  sharedBusy = true;
  try {
    const reportScope = sharedReportScope(view);
    if (reportScope && sharedStaff.role === "admin") {
      active = view;
      await loadSharedReportSources(reportScope);
      sharedStatus = "";
      return;
    }
    if (sharedStaff.role === "admin") applySharedMasters(await sharedRequest("/api/pilot/masters"));
    if (["Dashboard", "Sales", "Purchase", "Barcode"].includes(view)) {
      const { rate } = await sharedRequest("/api/pilot/shared-rate");
      state.rates = rate ? [{ type: "Gold", grade: "22K", price: rate.ratePaise / 100 }] : [];
    }
    if (view === "Utilities" && sharedStaff.role === "admin") {
      if (utilityView === "Day Lock") {
        const { lock } = await sharedRequest("/api/pilot/day-lock");
        state.utilities.dayLock = lock;
        if (lock.locked) dayLockDraft = { ...dayLockDraft, from: lock.from, to: lock.to, user: lock.user };
      } else if (utilityView === "Backup & Restore") {
        ({ configured: sharedRecoveryConfigured } = await sharedRequest("/api/pilot/backup-restore"));
      } else if (utilityView === "System Diagnostics") {
        sharedDiagnostics = null;
        ({ diagnostics: sharedDiagnostics } = await sharedRequest("/api/pilot/diagnostics"));
      } else if (utilityView === "Audit & Event Logs") {
        sharedAuditEvents = null;
        ({ events: sharedAuditEvents } = await sharedRequest("/api/pilot/audit-events"));
      } else if (utilityView === "Data Integrity Check") {
        sharedReconciliation = null;
        ({ reconciliation: sharedReconciliation } = await sharedRequest("/api/pilot/reconciliation"));
      }
    }
    if (view === "Schemes" && sharedStaff.role === "admin") {
      active = view;
      await loadSharedSchemes();
      if (!sharedSchemePending) sharedStatus = "";
      return;
    }
    if (view === "Accounts" && accountView === "PDC Transactions" && sharedStaff.role === "admin") {
      active = view;
      await loadSharedPdcRecords();
      if (!sharedPdcPending) sharedStatus = "";
      return;
    }
    if (sharedStaff.role === "admin" && sharedAccountLedgerView(view)) {
      active = view;
      sharedAccountLedgerRows = [];
      sharedAccountLedgerByName = new Map();
      const { rows } = await sharedRequest("/api/pilot/account-ledger");
      for (const { account, date, reference, particular, debitPaise, creditPaise } of rows) {
        const key = account.trim().toLowerCase();
        const row = { account, date: formatDisplayDate(date), sortDate: date, vouNo: reference,
          particular, debit: debitPaise / 100, credit: creditPaise / 100 };
        sharedAccountLedgerRows.push(row);
        if (!sharedAccountLedgerByName.has(key)) sharedAccountLedgerByName.set(key, []);
        sharedAccountLedgerByName.get(key).push(row);
      }
      sharedStatus = "";
      return;
    }
    if (view === "Accounts" && accountView === "Expense Entry" && sharedStaff.role === "admin" && !expenseEntryDraft?.entryNo) {
      const { nextEntryNo } = await sharedRequest("/api/pilot/vouchers/expense");
      Object.assign(expenseEntryRecord(), { entryNo: nextEntryNo, suggestedEntryNo: nextEntryNo });
    }
    if (view === "Financial Reports" && selectedFinancialReport === "Cash Book" && sharedStaff.role === "admin") {
      active = view;
      sharedCashLedgerRows = [];
      ({ rows: sharedCashLedgerRows } = await sharedRequest("/api/pilot/cash-ledger"));
      sharedStatus = "";
      return;
    }
    if (view === "Sales" && sharedScreenConnected(view)) {
      state.parties = (await sharedRequest("/api/pilot/customers")).customers;
      if (sharedOrderScreen(view)) await loadSharedOrders();
      else if (!["DMD Sales WholeSales", "DMD Return/DMD OP"].includes(salesView)) await loadSharedSales();
    }
    if (view === "Purchase" && sharedScreenConnected(view)) {
      if (purchaseView === "Purchase Return") {
        if (!sharedReturnDraft) resetSharedStockDocument("purchase-return");
        state.bills = [sharedReturnDraft];
      } else if (!sharedPurchaseVariantView()) {
        if (!sharedPurchaseDraft) newSharedPurchase();
        await loadSharedPurchases();
      }
    }
    if (view === "Stock" && stockView === "Stock Adjustments" && !stockAdjustmentDraft) {
      resetSharedStockDocument("stock-adjustment");
    }
    const goldKind = sharedStockDocumentKind(view);
    const workConfig = sharedWorkConfig(goldKind);
    if (workConfig && sharedStaff.role === "admin") {
      const options = await sharedRequest(`/api/pilot/stock-documents/${goldKind}`);
      const { nextEntryNo, pendingTags } = options;
      sharedPendingWorkTags = pendingTags;
      applySharedPartyWorkRecords(options);
      if (!workConfig.get() || workConfig.get().sharedNew) {
        workConfig.set({ ...workConfig.fresh(), entryNo: nextEntryNo, suggestedEntryNo: nextEntryNo });
      }
    }
    if (sharedGoldKind(goldKind) && sharedStaff.role === "admin") {
      const config = operationalConfig(goldKind === "gold-deposit" ? "deposit" : "withdrawal");
      if (!config.get() || config.get().sharedNew) {
        const { nextEntryNo } = await sharedRequest(`/api/pilot/stock-documents/${goldKind}`);
        config.set({ ...config.fresh(), entryNo: nextEntryNo, suggestedEntryNo: nextEntryNo });
      }
    }
    const barcodeListView = view === "Barcode" && ["Barcode List", "Barcode Printing"].includes(barcodeView);
    const result = await sharedRequest(barcodeListView ? "/api/pilot/stock-register?barcodeDetails=1" : "/api/pilot/stock-register");
    sharedStock = result.stock;
    state.stock = sharedStock;
    active = view;
    sharedStatus = "";
    sharedBarcodeHistory = [];
    if (view === "Stock" && stockView === "Stock Register" && sharedBarcodeQuery.trim()) {
      const barcode = sharedBarcodeQuery.trim();
      if (sharedStock.some((row) => row.barcode === barcode.toUpperCase())) {
        ({ history: sharedBarcodeHistory } = await sharedRequest(`/api/pilot/stock-history?barcode=${encodeURIComponent(barcode)}`));
      }
    }
  } catch (error) {
    sharedStatus = error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

async function startSharedWorkspace() {
  try {
    const result = await sharedRequest("/api/staff/session");
    sharedStaff = result.staff;
    authenticated = true;
    state.barcodeEntries = [];
    state.itemTransfers = [];
    state.stockAdjustments = [];
    state.goldDeposits = [];
    state.goldWithdrawals = [];
    state.sampleIssues = [];
    state.sampleReturns = [];
    state.polishingEntries = [];
    state.smithWorkOrders = [];
    state.cashWeightSmiths = [];
    state.jewellerWorkOrders = [];
    state.cashWeightJewellers = [];
    state.refineryIssues = [];
    state.refineryReturns = [];
    state.refineryFinalReturns = [];
    state.meltingIssues = [];
    state.meltingReturns = [];
    state.serviceJobs = [];
    state.serviceClosures = [];
    state.complimentaryPurchases = [];
    state.complimentaryIssues = [];
    state.complimentaryStock = [];
    state.openingStockEntries = [];
    state.directPurchases = [];
    state.directPurchaseReturns = [];
    state.diamondPurchases = [];
    state.diamondPurchaseReturns = [];
    state.dmdStonePurchases = [];
    state.dmdWholesales = [];
    state.dmdReturns = [];
    state.journalVouchers = [];
    state.bills = [];
    await refreshSharedWorkspace("Dashboard");
  } catch (error) {
    sharedStatus = error.message;
    render();
  }
}

const sharedDiamondSalePath = "/api/pilot/diamond-purchases/sale";
const sharedDiamondReturnLookups = new WeakMap();

function showSharedDiamondSale(document) {
  if (salesView === "DMD Return/DMD OP") {
    state.dmdReturns = [{ ...document.header, id: document.id, ornamentLines: document.ornamentLines,
      diamondLines: document.diamondLines, saved: true, reversal: document.reversal, sharedFinancials: document.financials }];
    sharedStatus = document.reversal ? `Reversed diamond return ${document.id}. ${document.reversal.reason}` :
      `Shared diamond return ${document.id}.`;
    return;
  }
  state.dmdWholesales = [normalizeDmdWholesaleBill({
    ...document.header, id: document.id, lines: document.lines, diamondLines: document.diamondLines,
    saved: true, reversal: document.reversal, sharedFinancials: document.financials
  })];
  sharedStatus = document.reversal ? `Reversed diamond sale ${document.id}. ${document.reversal.reason}` :
    `Shared diamond sale ${document.id}.`;
}

async function sharedDiamondSaleAction(action, value = "") {
  if (sharedBusy || (sharedDiamondSalePending && sharedDiamondSalePending.action !== action)) return;
  const returning = salesView === "DMD Return/DMD OP";
  const route = returning ? `${sharedDiamondSalePath}-return` : sharedDiamondSalePath;
  const label = returning ? "diamond return" : "diamond sale";
  const draft = currentSalesRecord();
  if (action === "print-last-bill") {
    if (draft?.saved) openPrintModal(draft);
    return;
  }
  if (action === "close-billing") return refreshSharedWorkspace("Dashboard");
  if (action === "refresh") return refreshSharedWorkspace();
  if (action === "new-sales-bill") {
    if (returning) state.dmdReturns = [normalizeDmdReturnBill({ preparedBy: sharedStaff.username })];
    else state.dmdWholesales = [normalizeDmdWholesaleBill({ preparedBy: sharedStaff.username })];
    return refreshSharedWorkspace();
  }
  if (action === "void-bill") {
    if (sharedStaff.role !== "admin" || !draft?.saved || draft.reversal) return;
    if (!value && !sharedDiamondSalePending) {
      return openModal(`Reverse ${label}`, "Enter the reason for reversing this posting.",
        input("reason", "Reason", "", "text", 'required maxlength="500"'), "Reverse", "reverseSharedDiamondSale");
    }
  }
  sharedBusy = true;
  try {
    if (action === "open") {
      const { document } = await sharedRequest(`${route}/${encodeURIComponent(value)}`);
      showSharedDiamondSale(document);
      return;
    }
    if (["edit-current-bill", "previous-bill", "next-bill"].includes(action)) {
      const { documents } = await sharedRequest(route);
      if (["edit-current-bill", "edit-complimentary-purchase", "edit-complimentary-issue", "find-refinery-final", "find-melting-return", "find-service-job"].includes(action) && documents.length) {
        const options = documents.map(({ id, header, reversal }) =>
          `<option value="${escapeHtml(id)}">${escapeHtml([header.date, header.customer, id, reversal && "Reversed"].filter(Boolean).join(" · "))}</option>`).join("");
        return openModal(`Open ${label}`, "", `<label><span>Invoice</span><select name="documentId">${options}</select></label>`,
          "Open", "openSharedDiamondSale");
      }
      const index = documents.findIndex(({ id }) => id === draft?.id);
      const record = documents[index < 0 ? 0 : index + (action === "previous-bill" ? 1 : -1)];
      if (record) showSharedDiamondSale(record);
      else sharedStatus = `No further shared ${label} documents.`;
      return;
    }
    if (!sharedDiamondSalePending) {
      if (action === "void-bill") {
        sharedDiamondSalePending = { view: salesView, action, path: `${route}/${encodeURIComponent(draft.id)}/reverse`, body: { reason: value } };
      } else if (returning) {
        if (draft.saved) return;
        const barcode = document.querySelector('.dmd-return-ornament [data-line-field="itemId"]');
        if (barcode) await sharedDiamondReturnLookups.get(barcode);
        sharedDiamondSalePending = { view: salesView, action, path: route, body: sharedDiamondReturnPayload(draft) };
      } else {
        if (draft.saved) return;
        captureSalesHeaderFields();
        const header = Object.fromEntries(["entryNo", "date", "time", "customerId", "customer", "preparedBy",
          "customerAgent", "paymentMode", "gstin", "panCardNo", "certification", "huidCharge", "gstPct",
          "addition", "discount", "cash", "cashPayment", "tdsTcs"].map((key) => [key, draft[key]]));
        const entry = document.querySelector(".dmd-wholesale-entry .classic-entry-grid tbody tr");
        const ornaments = [...draft.lines];
        if (entry?.querySelector('[data-line-field="barcode"]')?.value.trim()) {
          const index = Number(entry.dataset.editLineIndex);
          if (Number.isInteger(index) && ornaments[index]) ornaments[index] = readDmdReturnEntryLine(entry);
          else ornaments.push(readDmdReturnEntryLine(entry));
        }
        if (!ornaments.length) throw new Error("Enter at least one diamond barcode.");
        const stones = [...draft.diamondLines];
        const detail = document.querySelector(".dmd-wholesale-stone .classic-entry-grid tbody tr");
        if (detail && parseEntryNumber(detail.querySelector('[data-line-field="caratCent"]')?.value) > 0) {
          const index = Number(detail.dataset.editLineIndex);
          if (Number.isInteger(index) && stones[index]) stones[index] = readDmdStoneEntryLine(detail);
          else stones.push(readDmdStoneEntryLine(detail));
        }
        sharedDiamondSalePending = { view: salesView, action, path: route,
          body: { id: draft.id, header, ornaments, stones } };
      }
    }
    const { path, body } = sharedDiamondSalePending;
    const result = await sharedRequest(path, "POST", body);
    sharedDiamondSalePending = null;
    showSharedDiamondSale(result.document);
    state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
  } catch (error) {
    if ([400, 403, 404, 409, 422].includes(error.status)) sharedDiamondSalePending = null;
    sharedStatus = sharedDiamondSalePending ? `${error.message} Retry the same action to confirm the posting.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

function sharedDiamondReturnPayload(draft) {
  if (draft.returnType !== "Sales Return") throw new Error("Select Sales Return for a shared diamond invoice.");
  const shell = document.querySelector(".dmd-return-shell");
  const invoiceNo = (shell?.querySelector("[data-shared-dmd-invoice]")?.value ?? draft.invoiceNo).trim();
  if (!invoiceNo) throw new Error("Enter the original shared diamond sale ID.");
  const header = { entryNo: draft.entryNo, date: draft.date, time: draft.time,
    preparedBy: draft.preparedBy, invoiceNo, returnType: draft.returnType, addToStock: draft.addToStock,
    addition: draft.addition, discount: draft.discount, gstPct: draft.gstPct, taxPct: draft.taxPct, cashPayment: draft.cashPayment };
  const ornaments = [...draft.ornamentLines];
  const stones = [...draft.diamondLines];
  const putPending = (lines, row, read) => {
    const index = Number(row.dataset.editLineIndex);
    if (Number.isInteger(index) && lines[index]) lines[index] = read(row);
    else lines.push(read(row));
  };
  const ornament = shell?.querySelector(".dmd-return-ornament .classic-entry-grid tbody tr");
  const barcode = ornament?.querySelector('[data-line-field="itemId"]');
  if (barcode?.value.trim()) {
    if (barcode.validity?.customError) throw new Error(barcode.validationMessage);
    putPending(ornaments, ornament, readDmdWholesaleEntryLine);
  }
  const stone = shell?.querySelector(".dmd-return-stone .classic-entry-grid tbody tr");
  if (stone && parseEntryNumber(stone.querySelector('[data-line-field="caratCent"]')?.value) > 0) {
    putPending(stones, stone, readDmdStoneEntryLine);
  }
  return { id: draft.id, header, ornaments, stones };
}

function setupSharedDiamondReturnFields() {
  const shell = document.querySelector(".dmd-return-shell");
  const draft = currentSalesRecord();
  if (!shell || !draft || draft.saved || sharedDiamondSalePending) return;
  const invoice = shell.querySelector("[data-shared-dmd-invoice]");
  invoice?.addEventListener("input", () => { draft.invoiceNo = invoice.value.trim(); });
  const addToStock = shell.querySelector("[data-dmd-add-to-stock]");
  addToStock?.addEventListener("change", () => { draft.addToStock = addToStock.checked; });
  const barcode = shell.querySelector('.dmd-return-ornament [data-line-field="itemId"]');
  if (!barcode) return;
  barcode.title = "Type a barcode from the original diamond invoice";
  const autofill = async () => {
    const code = barcode.value.trim().toUpperCase();
    const invoiceNo = invoice?.value.trim();
    barcode.setCustomValidity("");
    if (!code || !invoiceNo || draft.returnType !== "Sales Return") return;
    try {
      const { document: sale } = await sharedRequest(`${sharedDiamondSalePath}/${encodeURIComponent(invoiceNo)}`);
      if (barcode.value.trim().toUpperCase() !== code || invoice.value.trim() !== invoiceNo) return;
      const item = sale.stock.find((row) => row.barcode === code);
      const line = sale.lines.find((row) => row.barcode === code);
      if (!item || !line || sale.reversal) throw new Error("This barcode is unavailable on the original invoice.");
      const row = barcode.closest("tr");
      const values = { itemDescription: item.name, nos: item.balance.qty, gross: item.balance.gross,
        stone: item.balance.stone, goldRate: line.rateRtgs, dmdWgt: line.diamondWtCent,
        stnSPrice: line.crtCentRate, salesMc: line.mcGrm };
      for (const [key, value] of Object.entries(values)) {
        const field = row.querySelector(`[data-line-field="${key}"]`);
        if (field) field.value = value ?? 0;
      }
      row.dataset.linkedBarcode = code;
      updateDmdWholesalePreview(row, readDmdWholesaleEntryLine(row));
    } catch (error) {
      barcode.setCustomValidity(error.message);
      barcode.reportValidity?.();
    }
  };
  barcode.addEventListener("change", () => {
    const lookup = autofill();
    sharedDiamondReturnLookups.set(barcode, lookup);
    lookup.finally(() => {
      if (sharedDiamondReturnLookups.get(barcode) === lookup) sharedDiamondReturnLookups.delete(barcode);
    });
  });
}

function setupSharedPurchaseVariantFields() {
  const bill = currentPurchaseRecord();
  const shell = document.querySelector(".direct-purchase-shell, .diamond-purchase-shell, .dmd-stone-purchase-shell");
  if (!shell || !bill) return;
  if (bill.sharedSaved || sharedPurchaseVariantPending) {
    shell.querySelectorAll("input, select, textarea, .grid-delete, .grid-add-button").forEach((field) => { field.disabled = true; });
    shell.addEventListener("dblclick", (event) => event.stopImmediatePropagation(), true);
    return;
  }
  shell.querySelectorAll("[data-direct-purchase-field], [data-header-field]").forEach((field) => {
    const update = () => { bill[field.dataset.directPurchaseField || field.dataset.headerField] = field.value; };
    field.addEventListener("input", update);
    field.addEventListener("change", update);
  });
  shell.querySelectorAll('input[name="diamondSmithTransfer"], input[name="diamondReturnSmithTransfer"]').forEach((field, index) => {
    field.addEventListener("change", () => { if (field.checked) bill.postToSmith = index === 0; });
  });
  const barcodeField = shell.querySelector('.direct-purchase-return [data-line-field="itemName"]');
  barcodeField?.addEventListener("input", () => {
    const tag = sharedStock.find(({ barcode, qty }) => qty > 0 && barcode === barcodeField.value.trim().toUpperCase());
    const row = barcodeField.closest("tr");
    row.dataset.sharedDirectBarcode = tag?.barcode || "";
    if (!tag) return;
    for (const [key, value] of Object.entries({ qty: tag.qty, gross: tag.gross, stone: tag.stone })) {
      const field = row.querySelector(`[data-line-field="${key}"]`);
      if (field) field.value = value;
    }
  });
}

function diamondPurchaseDraftPayload(draft) {
  let bill = structuredClone(draft);
  if (purchaseView === "Diamond Purchase") bill = diamondPurchaseWithPending(bill, diamondPurchasePendingEntries());
  if (purchaseView === "DMD Stone Purchase") bill = dmdStonePurchaseWithPending(bill);
  if (purchaseView === "Diamond Purchase Return") {
    const ornamentRow = document.querySelector(".diamond-purchase-return-ornament .classic-entry-grid tbody tr");
    if (ornamentRow) {
      const line = readDiamondPurchaseReturnEntryLine(ornamentRow);
      if (line.barcode && line.gross > 0) {
        const index = Number(ornamentRow.dataset.editLineIndex);
        if (Number.isInteger(index) && bill.ornamentLines[index]) bill.ornamentLines[index] = line;
        else bill.ornamentLines.push(line);
      }
    }
    const stoneRow = document.querySelector(".diamond-purchase-return-stone .classic-entry-grid tbody tr");
    if (stoneRow) {
      const line = readDmdPurchaseStoneEntryLine(stoneRow);
      if (line.caratCent > 0) {
        const index = Number(stoneRow.dataset.editLineIndex);
        if (Number.isInteger(index) && bill.diamondLines[index]) bill.diamondLines[index] = line;
        else bill.diamondLines.push(line);
      }
    }
  }
  validateDmdPurchase(bill);
  const { ornamentLines, diamondLines, lines, ...header } = bill;
  return { id: bill.id, header: { ...header, diamondRate: bill.diamondRate ?? latestDiamondRate() },
    ornaments: ornamentLines || [], stones: diamondLines || lines || [] };
}

function pickDiamondReturnSource(record) {
  if (record.reversal) throw new Error("This purchase was reversed.");
  state.diamondPurchaseReturns = [normalizeDiamondPurchaseReturnBill({
    partyId: record.header.partyId, supplierSmith: record.header.supplierSmith,
    invoiceNo: record.header.invoiceNo, invoiceDate: record.header.invoiceDate,
    refNo: record.header.refNo || record.id,
    ornamentLines: record.ornamentLines, diamondLines: record.diamondLines
  })];
  sharedStatus = "Original diamond purchase loaded for return.";
}

function directPurchaseDraftPayload(bill, returning) {
  const row = document.querySelector(`.direct-purchase${returning ? "-return" : ""} .classic-entry-grid tbody tr`);
  const lines = [...bill.lines];
  if (row?.querySelector('[data-line-field="gross"]') && parseEntryNumber(row.querySelector('[data-line-field="gross"]').value) > 0) {
    const line = readDirectPurchaseEntryLine(row);
    const index = Number(row.dataset.editLineIndex);
    if (Number.isInteger(index) && lines[index]) lines[index] = line;
    else lines.push(line);
  }
  if (!lines.length) throw new Error("Add at least one item before saving.");
  const header = Object.fromEntries(["entryNo", "refNo", "date", "time", "paymentMode", "itemCategory", "bankAccount", "preparedBy"]
    .map((key) => [key, String(bill[key] || "")]));
  const amounts = Object.fromEntries(["addition", "discount", "cess", "roundOff", "cashPayment"].map((key) => [key, Number(bill[key] || 0)]));
  const supplierId = bill.partyId || bill.customerId || "";
  if (returning) {
    if (lines.some((line) => !line.barcode)) throw new Error("Enter the original purchase barcode in the Item field.");
    return { id: bill.id, header: { ...header, supplierId, amounts }, lines };
  }
  return { id: bill.id, kind: "direct", header, supplierId, reference: bill.refNo || bill.id, amounts, lines };
}

function showSharedPurchaseVariant(record) {
  const [key, normalize] = purchaseRecordDefinition();
  const header = record.header;
  if (sharedDiamondPaths[purchaseView]) {
    state[key] = [normalize({ ...header, id: record.id, sharedSaved: true, reversal: record.reversal,
      ornamentLines: record.ornamentLines, diamondLines: record.diamondLines, lines: record.diamondLines })];
    sharedStatus = record.reversal ? `Shared purchase reversed. ${record.reversal.reason}` : `Shared document ${record.id}.`;
    return;
  }
  state[key] = [normalize({ ...header, ...record.amounts, ...header.amounts,
    id: record.id, partyId: record.supplierId || header.supplierId, partyName: record.supplier,
    address: record.address, phone: record.phone, sharedSaved: true,
    lines: record.lines.map((line, index) => ({ ...line, id: `${record.id}-${index}` })) })];
  sharedStatus = record.reversal ? `Direct purchase reversed. ${record.reversal.reason}` : `Shared document ${record.id}.`;
}

async function sharedPurchaseVariantAction(action, value = "") {
  if (sharedBusy || (sharedPurchaseVariantPending &&
      (sharedPurchaseVariantPending.view !== purchaseView || sharedPurchaseVariantPending.action !== action))) return;
  const returning = purchaseView === "Direct Purchase Return";
  const diamondKind = sharedDiamondPaths[purchaseView];
  const path = diamondKind ? `/api/pilot/diamond-purchases/${diamondKind}` :
    returning ? "/api/pilot/stock-documents/direct-purchase-return" : "/api/pilot/purchases";
  const [key, normalize] = purchaseRecordDefinition();
  const draft = currentPurchaseRecord();
  if (action === "refresh") {
    state[key] = [normalize()];
    sharedStatus = "";
    render();
    return;
  }
  if (action === "close-billing") return refreshSharedWorkspace("Stock");
  if (action === "shared-direct-remove-row") {
    if (!draft.sharedSaved) draft.lines.pop();
    render();
    return;
  }
  if (action === "print-last-bill") {
    if (draft.sharedSaved && diamondKind) return window.print();
    if (draft.sharedSaved) {
      const totals = directPurchaseFinancials(draft);
      openPrintModal({ ...draft, customer: escapeHtml(draft.partyName), address: escapeHtml(draft.address),
        phone: escapeHtml(draft.phone), date: escapeHtml(draft.date), time: escapeHtml(draft.time),
        staffName: escapeHtml(draft.preparedBy), rateSnapshot: [...new Set(draft.lines.map(({ rate }) => rate))].join(", "),
        amount: totals.invoiceTotal, taxAmount: totals.gstVat, paid: totals.payment, balance: totals.accountBalance,
        lines: draft.lines.map((line) => ({ wastage: 0, va: 0, ...line, makingCharge: line.totalMc, itemName: escapeHtml(line.itemName) })) });
    }
    return;
  }
  if (action === "print-dmd-stone-purchase") return window.print();
  if (action === "barcode-dmd-stone-purchase" || (action === "open-stock" && diamondKind)) {
    const lines = [...(draft.ornamentLines || []), ...(draft.diamondLines || draft.lines || [])].filter((line) => line.barcode);
    if (!lines.length) { sharedStatus = "Save or reopen the purchase before printing labels."; render(); return; }
    barcodePrintingOpen(lines.map((line) => ({ ...line, qty: line.nos, gross: line.gross || 0, stone: line.stone || 0 })));
    render();
    return;
  }
  if (action === "void-bill" && draft.sharedSaved && !value && !sharedPurchaseVariantPending) {
    openModal("Reverse shared purchase", "Enter the reason for reversing this posting.",
      input("reason", "Reason", "", "text", 'required maxlength="500"'), "Reverse", "reverseSharedPurchaseVariant");
    return;
  }
  sharedBusy = true;
  try {
    if (["edit-current-bill", "previous-bill", "next-bill"].includes(action)) {
      if (!value) {
        const result = await sharedRequest(path);
        const records = result.documents || result.purchases;
        const index = records.findIndex(({ id }) => id === draft.id);
        const choices = records.map(({ id, header, reversal }) => [id, [header.entryNo, header.refNo, id, reversal ? "Reversed" : ""].filter(Boolean).join(" · ")]);
        if (action === "edit-current-bill" && diamondKind === "diamond-return") {
          for (const source of ["diamond", "stone"]) {
            const { documents } = await sharedRequest(`/api/pilot/diamond-purchases/${source}`);
            for (const record of documents.filter(({ reversal }) => !reversal)) {
              choices.push([`source:${source}:${record.id}`, `Return items from ${record.header.invoiceNo || record.id}`]);
            }
          }
        }
        if (action === "edit-current-bill" && choices.length) {
          const options = choices.map(([id, label]) => `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`).join("");
          openModal("Open shared purchase", "Choose a saved document.",
            `<label><span>Document</span><select name="id">${options}</select></label>`, "Open", "openSharedPurchaseVariant");
          return;
        }
        value = records[index < 0 ? 0 : index + (action === "previous-bill" ? 1 : -1)]?.id;
      }
      if (!value) { sharedStatus = "No more shared documents."; return; }
      if (diamondKind === "diamond-return" && value.startsWith("source:")) {
        const [, source, id] = value.split(":");
        const { document } = await sharedRequest(`/api/pilot/diamond-purchases/${encodeURIComponent(source)}/${encodeURIComponent(id)}`);
        pickDiamondReturnSource(document);
        return;
      }
      const result = await sharedRequest(`${path}/${encodeURIComponent(value)}`);
      showSharedPurchaseVariant(result.document || result.purchase);
      return;
    }
    if (!sharedPurchaseVariantPending) {
      if (action === "void-bill" && !draft.sharedSaved) { state[key] = [normalize()]; return; }
      if (action !== "void-bill" && draft.sharedSaved) throw new Error("Choose Refresh to start a new document.");
      sharedPurchaseVariantPending = action === "void-bill"
        ? { view: purchaseView, action, path: `${path}/${encodeURIComponent(draft.id)}/reverse`, body: { reason: value } }
        : { view: purchaseView, action, path, body: diamondKind ? diamondPurchaseDraftPayload(draft) : directPurchaseDraftPayload(draft, returning) };
    }
    const result = await sharedRequest(sharedPurchaseVariantPending.path, "POST", sharedPurchaseVariantPending.body);
    sharedPurchaseVariantPending = null;
    showSharedPurchaseVariant(result.document || result.purchase);
    state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) sharedPurchaseVariantPending = null;
    sharedStatus = sharedPurchaseVariantPending ? `${error.message} Retry the same action to confirm the posting.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

async function sharedOpeningStockAction(action) {
  if (sharedBusy) return;
  const path = "/api/pilot/opening-stock";
  const draft = openingStockDraft;
  const date = draft?.openingDate || financialYearOpeningDate();
  if (action === "show-opening-stock" && sharedOpeningPending) {
    sharedStatus = "Retry OK to confirm the pending opening balance.";
    render();
    return;
  }
  sharedBusy = true;
  try {
    if (action === "show-opening-stock") {
      const { opening } = await sharedRequest(`${path}?date=${encodeURIComponent(date)}`);
      openingStockDraft = normalizeOpeningStockEntry(opening || { openingDate: date });
      loadedOpeningDate = date;
      sharedStatus = opening ? "Shared opening balances loaded." : "";
    } else {
      if (!sharedOpeningPending) {
        if (loadedOpeningDate !== date) throw new Error("Use Show to load the opening balances for this date.");
        validateOperationalRecord("opening", draft);
        sharedOpeningPending = { id: crypto.randomUUID(), openingDate: date, revision: draft.revision ?? 0,
          lines: draft.lines.map(({ description, weight, stone, rate, percent }) => ({ description, weight, stone, rate, percent })) };
      }
      const { opening } = await sharedRequest(path, "POST", sharedOpeningPending);
      sharedOpeningPending = null;
      openingStockDraft = normalizeOpeningStockEntry(opening);
      loadedOpeningDate = opening.openingDate;
      sharedStatus = "Shared opening balances saved.";
    }
  } catch (error) {
    if ([400, 403, 409].includes(error.status)) sharedOpeningPending = null;
    sharedStatus = sharedOpeningPending ? `${error.message} Retry OK to confirm the posting.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

function sharedWorkspaceShell() {
  if (!sharedStaff) return `<main class="content"><p>${escapeHtml(sharedStatus || "Checking staff session…")}</p><a href="/">Staff sign-in</a></main>`;
  return appShell();
}

function sharedScreenContent() {
  const connected = sharedScreenConnected();
  const adminView = (active === "Management" || sharedStockDocumentKind() || (active === "Purchase" && (purchaseView === "Purchase Invoice" || sharedPurchaseVariantView())) ||
    (active === "Financial Reports" && selectedFinancialReport === "Cash Book") ||
    (active === "Barcode" && ["Barcode Entry", "Barcode Edit"].includes(barcodeView))) && sharedStaff.role !== "admin";
  const note = adminView ? "An administrator account is required for shared access to this screen."
    : "Preview only. This screen does not post to the shared database.";
  return `
    ${connected ? "" : `<p>${note}</p>`}
    ${sharedStatus ? `<p role="status">${escapeHtml(sharedStatus)}</p>` : ""}
    ${active === "Stock" && stockView === "Stock Register" ? `<label>Find by barcode <input type="search" data-shared-barcode value="${escapeHtml(sharedBarcodeQuery)}" autocomplete="off" /></label>` : ""}
    ${connected ? route() : `<div inert>${route()}</div>`}
    ${active === "Stock" && stockView === "Stock Register" ? sharedBarcodeHistoryPanel() : ""}
  `;
}

function sharedBarcodeHistoryPanel() {
  if (!sharedBarcodeHistory.length) return "";
  const balance = ({ qty, gross, stone, location, carats, pieces }) =>
    `${qty} / ${gross == null ? "—" : gross.toFixed(4)} / ${stone == null ? "—" : stone.toFixed(4)}${location ? ` · ${escapeHtml(location)}` : ""}${carats === undefined ? "" : ` · ${carats} ct / ${pieces} pcs`}`;
  const labels = { receipt: "Receipt", opening: "Opening stock", sale: "Sale", "sale-reversal": "Sale reversal",
    "gold-deposit": "Gold deposit", "gold-deposit-reversal": "Gold deposit reversal",
    "gold-withdrawal": "Gold withdrawal", "gold-withdrawal-reversal": "Gold withdrawal reversal",
    "receipt-reversal": "Receipt reversal",
    "exchange-receipt": "Exchange receipt", "customer-return": "Customer return", "customer-return-reversal": "Customer return reversal",
    "item-transfer": "Item transfer", "item-transfer-reversal": "Item transfer reversal",
    "barcode-edit": "Barcode edit", "barcode-edit-reversal": "Barcode edit reversal",
    "purchase-return": "Purchase return", "purchase-return-reversal": "Purchase return reversal",
    "direct-purchase-return": "Direct purchase return", "direct-purchase-return-reversal": "Direct purchase return reversal",
    "diamond-purchase-receipt": "Diamond purchase", "diamond-purchase-receipt-reversal": "Diamond purchase reversal",
    "diamond-purchase-return": "Diamond purchase return", "diamond-purchase-return-reversal": "Diamond purchase return reversal",
    "diamond-sale": "Diamond sale", "diamond-sale-reversal": "Diamond sale reversal",
    "diamond-sale-return": "Diamond sales return", "diamond-sale-return-reversal": "Diamond sales return reversal",
    "smith-transfer-out": "Transfer to Smith", "smith-transfer-in": "Return from Smith",
    "smith-transfer-out-reversal": "Transfer to Smith reversal", "smith-transfer-in-reversal": "Return from Smith reversal",
    "stock-adjustment": "Stock adjustment", "stock-adjustment-reversal": "Stock adjustment reversal",
    "refinery-issue": "Refinery issue", "refinery-issue-reversal": "Refinery issue reversal",
    "melting-issue": "Melting issue", "melting-issue-reversal": "Melting issue reversal",
    "melting-output": "Melting output", "melting-output-reversal": "Melting output reversal",
    "refinery-output": "Refinery output", "refinery-output-reversal": "Refinery output reversal",
    "work-issue": "Work order issue", "work-return": "Work order return",
    "work-issue-reversal": "Work order issue reversal", "work-return-reversal": "Work order return reversal",
    "weight-correction": "Weight correction", "weight-correction-reversal": "Weight correction reversal" };
  const reversed = new Set(sharedBarcodeHistory.filter(({ kind }) => kind === "barcode-edit-reversal").map(({ id }) => id));
  const latestEdit = sharedStaff?.role === "admin" && [...sharedBarcodeHistory].reverse()
    .find(({ kind, id }) => kind === "barcode-edit" && !reversed.has(id));
  const reverseEdit = latestEdit ? `<button class="secondary" data-action="reverse-shared-barcode-edit"
    data-edit-id="${escapeHtml(latestEdit.id)}">Reverse latest barcode edit</button>` : "";
  return `<section class="panel" aria-label="Barcode history"><h2>Barcode history</h2>${reverseEdit}<table>
    <thead><tr><th>Movement</th><th>Document</th><th>When</th><th>Staff</th><th>Before (Qty / Gross / Stone)</th>
    <th>After (Qty / Gross / Stone)</th><th>Reason</th></tr></thead>
    <tbody>${sharedBarcodeHistory.map((event) => `<tr><td>${event.kind.startsWith("diamond-purchase-receipt") && event.documentType === "DMD Stone Purchase"
      ? (event.kind.endsWith("-reversal") ? "DMD stone purchase reversal" : "DMD stone purchase")
      : labels[event.kind]}</td><td>${escapeHtml(event.id)}</td>
      <td>${escapeHtml(new Date(event.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }))}</td>
      <td>${escapeHtml(event.by || "")}</td><td>${balance(event.before)}</td><td>${balance(event.after)}</td>
      <td>${escapeHtml(event.reason || event.fields?.map((key) => barcodeEntryFields.find(([field]) => field === key)?.[1] || key).join(", ") || "")}</td></tr>`).join("")}</tbody></table></section>`;
}

function promptSharedBarcodeEditReversal(id) {
  if (sharedBusy || sharedStaff?.role !== "admin" || !id) return;
  openModal("Reverse barcode edit", "Enter a reason for restoring the previous barcode details.",
    input("id", "", id, "hidden") + input("reason", "Reason", "", "text", 'required maxlength="500"'),
    "Reverse", "reverseSharedBarcodeEdit");
}

async function reverseSharedBarcodeEdit(id, reason) {
  if (sharedBusy || sharedStaff?.role !== "admin") return;
  sharedBusy = true;
  try {
    await sharedRequest(`/api/pilot/stock-documents/barcode-edit/${encodeURIComponent(id)}/reverse`, "POST", { reason });
    barcodeItemEditDraft = null;
    barcodeItemEditSource = null;
  } catch (error) {
    sharedStatus = error.message;
    render();
    return;
  } finally {
    sharedBusy = false;
  }
  await refreshSharedWorkspace("Stock");
  if (!sharedStatus) sharedStatus = "Barcode edit reversed.";
  render();
}

function showSharedJournal(journal) {
  const { details, lines, reversal } = journal;
  journalVoucherDraft = normalizeJournalVoucher({
    voucherNo: journal.reference, ...details, id: journal.id, date: journal.date,
    lines: lines.map((line, index) => ({
      ...details?.rows[index], accountHead: line.account, debit: line.debitPaise / 100, credit: line.creditPaise / 100
    }))
  });
  sharedJournalSaved = true;
  sharedStatus = reversal ? `Journal voucher reversed. ${reversal.reason}` : "Shared journal voucher saved.";
}

async function sharedJournalAction(action, value = "") {
  if (sharedBusy || (sharedJournalPending && sharedJournalPending.action !== action)) return;
  const path = "/api/pilot/journal";
  if (action === "refresh-journal-voucher") {
    journalVoucherDraft = defaultJournalVoucher();
    sharedJournalSaved = false;
    sharedStatus = "";
    render();
    return;
  }
  if (action === "delete-journal-voucher" && sharedJournalSaved && !value && !sharedJournalPending) {
    openModal("Reverse journal voucher", "Enter the reason for reversing this posting.",
      input("reason", "Reason", "", "text", 'required maxlength="500"'), "Reverse", "sharedJournalReversal");
    return;
  }
  sharedBusy = true;
  try {
    if (action === "edit-journal-voucher" && !value) {
      const { journals } = await sharedRequest(path);
      if (!journals.length) {
        sharedStatus = "No shared journal vouchers have been posted.";
        return;
      }
      const options = journals.map(({ id, reference, date }) =>
        `<option value="${escapeHtml(id)}">${escapeHtml(`${date} · ${reference}`)}</option>`).join("");
      openModal("Open journal voucher", "Choose a posted voucher.",
        `<label><span>Voucher</span><select name="id">${options}</select></label>`, "Open", "openSharedJournal");
      return;
    }
    if (action === "edit-journal-voucher") {
      showSharedJournal((await sharedRequest(`${path}/${encodeURIComponent(value)}`)).journal);
      return;
    }
    const draft = journalVoucherDraftRecord();
    if (!sharedJournalPending && action === "delete-journal-voucher") {
      if (!sharedJournalSaved) {
        journalVoucherDraft = defaultJournalVoucher();
        sharedStatus = "";
        return;
      }
      sharedJournalPending = { action, url: `${path}/${encodeURIComponent(draft.id)}/reverse`, body: { reason: value } };
    }
    if (!sharedJournalPending) {
      if (sharedJournalSaved) throw new Error("Choose Refresh to start a new voucher.");
      if (Math.abs(draft.totalDebit - draft.totalCredit) > 0.005) throw new Error("Debit and credit totals must match before saving.");
      const { id, date, voucherNo, refNo, time, costCenter, preparedBy, narration, rateFixed, ignoreReverseAccount } = draft;
      const rows = draft.lines.map(({ accountId, remark }) => ({ accountId, remark }));
      const lines = draft.lines.map(({ accountId, accountHead, debit, credit }) => ({
        account: accountHead || accountId, debitPaise: Math.round(debit * 100), creditPaise: Math.round(credit * 100)
      }));
      sharedJournalPending = { action, url: path, body: {
        id, date, reference: voucherNo || refNo || `JV-${id}`, lines,
        details: { voucherNo, refNo, time, costCenter, preparedBy, narration, rateFixed, ignoreReverseAccount, rows }
      } };
    }
    const result = await sharedRequest(sharedJournalPending.url, "POST", sharedJournalPending.body);
    sharedJournalPending = null;
    showSharedJournal(result.journal);
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) sharedJournalPending = null;
    sharedStatus = sharedJournalPending ? `${error.message} Retry the same action to confirm the posting.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

function resetSharedStockDocument(kind) {
  const id = crypto.randomUUID();
  const work = sharedWorkConfig(kind);
  if (work) {
    const movement = work.get()?.movement;
    work.set({ ...work.fresh(), movement, sharedNew: true });
    return;
  }
  if (sharedGoldKind(kind)) {
    const config = operationalConfig(kind === "gold-deposit" ? "deposit" : "withdrawal");
    config.set({ ...config.fresh(), sharedNew: true });
    return;
  }
  if (kind === "item-transfer") {
    itemTransferDraft = freshOperationalRecord(operationalConfig("transfer"));
    return;
  }
  if (kind === "purchase-return") {
    sharedReturnDraft = normalizeBill({ id, type: "Purchase Return", returnEntryNo: id,
      date: new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
      sections: { sales: [], exchange: [], return: [] } });
    state.bills = [sharedReturnDraft];
  } else {
    stockAdjustmentDraft = normalizeStockAdjustment({ id, entryNo: id, preparedBy: sharedStaff.username });
  }
}

function showSharedStockDocument(document) {
  const { id, kind, header, lines, reversal } = document;
  const work = sharedWorkConfig(kind);
  if (work) {
    work.set({ ...header, id, type: kind.startsWith("service-") ? (kind === "service-close" ? "Close" : "New") : header.movement,
      ...(kind === "service-new" && !reversal && { jobStatus: document.jobStatus }), lines, stones: document.stones, saved: true,
      reversal, sharedFinancials: document.financials });
    if (kind.startsWith("complimentary-")) {
      const balances = (document.stockBalances || []).map(({ itemName, balance, unit }) => `${itemName}: ${numericValue(balance, 2)} ${unit}`);
      sharedStatus = `${header.entryNo} ${reversal ? "reversed" : "saved"}. Stock balance: ${balances.join(", ")}.`;
      return;
    }
    if (kind.startsWith("service-")) {
      sharedStatus = `${header.entryNo} ${reversal ? "reversed" : "saved"}. Job status: ${document.jobStatus}. Current balance: ${money(document.currentBalance)}.`;
      return;
    }
    if (/^(refinery|melting)-/.test(kind)) {
      const returned = document.returnedWeight === undefined ? "" : ` Returned gold: ${grams(document.returnedWeight)}.`;
      sharedStatus = `${header.entryNo} ${reversal ? "reversed" : "saved"}. Pending issue weight: ${grams(document.pendingWeight)}.${returned}`;
      return;
    }
    if (["cash-weight-smith", "cash-weight-jeweller"].includes(kind)) {
      sharedStatus = `${header.entryNo} ${reversal ? "reversed" : "saved"}. Current ${header.partyType || (kind === "cash-weight-jeweller" ? "Jeweller" : "Smith")} weight balance: ${grams(document.currentWeight)}.`;
      return;
    }
    const pending = (document.orders || []).reduce((sum, { reconciliation }) => ({
      count: sum.count + reconciliation.pending.count, net: sum.net + reconciliation.pending.netUnits
    }), { count: 0, net: 0 });
    sharedStatus = `${header.entryNo} ${reversal ? "reversed" : "saved"}. Pending across linked issues: ${pending.count} barcode(s), ${grams(pending.net / 10000)} net.`;
    return;
  }
  if (sharedGoldKind(kind)) {
    const config = operationalConfig(kind === "gold-deposit" ? "deposit" : "withdrawal");
    config.set({ ...header, id, type: kind === "gold-deposit" ? "Deposit" : "Withdrawal", lines, saved: true,
      reversal, balanceWeight: document.balance.partyWeight, balanceAmount: document.balance.amount });
  } else if (kind === "purchase-return") {
    sharedReturnDraft = normalizeBill({ id, type: "Purchase Return", billNo: id, date: header.date, returnEntryNo: id,
      returnRefNo: header.reference, customerId: header.supplierId, customer: document.supplier, address: document.address,
      location: header.location, paymentMode: header.paymentMode, preparedBy: document.postedBy,
      rateSnapshot: [...new Set(lines.map(({ rate }) => rate))].join(", "),
      amount: document.financials.invoiceTotal, balance: document.financials.accountBalance,
      sections: { sales: [], exchange: lines.map((line, index) => ({ ...line, id: `${id}-${index}` })), return: [] } });
    sharedReturnDraft.saved = true;
    state.bills = [sharedReturnDraft];
  } else if (kind === "item-transfer") {
    itemTransferDraft = { ...normalizeItemTransfer({ ...header, id, lines }), saved: true };
  } else {
    stockAdjustmentDraft = normalizeStockAdjustment({ ...header, id, refNo: header.reference, lines, saved: true });
  }
  sharedStatus = reversal ? `Reversed document ${id}. ${reversal.reason}` : `Shared document ${id}.`;
}

function sharedStockDocumentPayload(kind) {
  const work = sharedWorkConfig(kind);
  if (work && kind.startsWith("complimentary-")) {
    const record = work.get();
    const header = Object.fromEntries(["entryNo", "refNo", "date", "time", "mode", "partyId", "partyName", "address",
      "preparedBy", "issueType", "invoiceNo", "remarks", "addition", "discount"].map((key) => [key, record[key]]));
    if (record.suggestedEntryNo === header.entryNo) header.entryNo = "";
    const lines = record.lines.filter((line) => line.itemName || line.quantity).map(({ id, ...line }) => line);
    return { id: record.id, header, lines, stones: [] };
  }
  if (work) {
    const record = captureOperationalPending(work.name, structuredClone(work.get()));
    validateOperationalRecord(work.name, record);
    const header = Object.fromEntries(["entryNo", "refNo", "date", "time", "remarks", "jewellerName", "jewellerCode",
      "preparedBy", "sampleCode", "partyName", "movement", "hasParty", "selectJeweller", "showRate",
      "smithCode", "smithName", "transType", "paymentMode", "taxable", "skipStone", "itemTouch", "postOnlyMc",
      "gstPct", "addition", "discount", "cashPayment", "jewellerChecked", "exportEnabled", "autoBarcode", "ledgerPost", "mode", "partyCode", "cashBank", "cashBankCode", "onAccount",
      "refinerName", "pendingIssueId", "metalType", "issueType", "remark", "expectedTouch", "refinerCharge", "cashPaid", "sourceJobId", "dueDays", "dueDate", "salesMan",
      "jobStatus", "partyAccount", "place", "contactNo", "approxAmount", "advance"]
      .map((key) => [key, record[key]]));
    if (["cash-weight-smith", "cash-weight-jeweller"].includes(kind)) {
      const selector = kind === "cash-weight-jeweller" ? '[data-cash-jeweller-field="cashBank"]' : '[data-cash-smith-field="cashBank"]';
      const account = document.querySelector(selector);
      if (account) header.cashBank = account.value;
    }
    if (record.suggestedEntryNo === header.entryNo) header.entryNo = "";
    const activeRows = (rows = []) => rows.filter((line) => line.active !== false).map(({ id, ...line }) => line);
    return { id: record.id, header: { ...header, movement: header.movement || "Issue" },
      lines: activeRows(record.lines), stones: activeRows(record.stones) };
  }
  if (sharedGoldKind(kind)) {
    const workflow = kind === "gold-deposit" ? "deposit" : "withdrawal";
    const record = captureOperationalPending(workflow, structuredClone(operationalConfig(workflow).get()));
    validateOperationalRecord(workflow, record);
    const header = Object.fromEntries(["entryNo", "refNo", "date", "time", "partyName", "preparedBy", "remarks", "dueDate"]
      .map((key) => [key, String(record[key] || "")]));
    if (record.suggestedEntryNo === header.entryNo) header.entryNo = "";
    return { id: record.id, header: { ...header, byAmount: record.byAmount },
      lines: record.lines.filter((line) => line.active !== false).map(({ id, ...line }) => line) };
  }
  if (kind === "item-transfer") {
    const { id, entryNo, date, time, salesman, stockLocation, remark, lines } = itemTransferDraft;
    return { id, header: { entryNo, date, time, salesman, stockLocation, remark },
      lines: lines.map(({ barcode, mode, qty, gross, stone }) => ({ barcode, mode, qty, gross, stone })) };
  }
  if (kind === "purchase-return") {
    const draft = structuredClone(sharedReturnDraft);
    capturePendingStockEntry(draft);
    return { id: draft.id, header: {
      reference: draft.returnRefNo || "", date: draft.date, supplierId: draft.customerId || "",
      paymentMode: draft.paymentMode || "Cash", location: draft.location || "LK1"
    }, lines: draft.sections.exchange };
  }
  const draft = captureOperationalPending("adjustment", structuredClone(stockAdjustmentDraft));
  return { id: draft.id, header: {
    reference: draft.refNo, date: draft.date, entryNo: draft.entryNo, time: draft.time,
    preparedBy: draft.preparedBy, reason: draft.reason
  }, lines: draft.lines.filter((line) => line.active !== false) };
}

function setupSharedStockDocumentFields(kind) {
  const work = sharedWorkConfig(kind);
  if (work) {
    const shell = document.querySelector(kind.startsWith("complimentary-") ? ".complimentary-shell" : kind.startsWith("service-") ? ".service-job-shell" : /^(refinery|melting)-/.test(kind) ? ".refinery-work-shell" :
      ["smith-work", "cash-weight-smith", "jeweller-work", "cash-weight-jeweller"].includes(kind) ? ".smith-work-shell" : ".sample-work-shell");
    if (work.get()?.saved || sharedStockDocumentPending) {
      const source = kind === "service-close" && document.querySelector("[data-service-source]");
      if (source) source.disabled = true;
      shell?.querySelectorAll("input, select, textarea, .mini-danger, .line-delete, .row-remove, .grid-add-button").forEach((control) => { control.disabled = true; });
      shell?.addEventListener("dblclick", (event) => event.stopImmediatePropagation(), true);
      return;
    }
    if (kind.startsWith("complimentary-") || ["cash-weight-smith", "cash-weight-jeweller", "refinery-return", "refinery-final", "melting-return", "service-new", "service-close"].includes(kind)) return;
    const barcode = shell?.querySelector('.classic-entry-grid [data-line-field="barcode"]');
    const isReturning = () => kind === "sample-return" || work.get()?.movement === "Return" ||
      (["smith-work", "jeweller-work"].includes(kind) && barcode?.closest("tr")?.querySelector('[data-line-field="mode"]')?.value === "IN");
    const candidates = () => isReturning() ? sharedPendingWorkTags :
      sharedStock.filter((tag) => tag.qty === 1 && !tag.diamond && tag.status === "Available");
    const autofill = () => {
      const code = barcode.value.trim().toUpperCase();
      const row = barcode.closest("tr");
      const returning = isReturning();
      const item = candidates().find((tag) => tag.barcode === code);
      if (!item) return;
      const values = { qty: 1, itemId: item.itemId, itemName: item.itemName,
        gross: returning ? item.grossUnits / 10000 : item.gross,
        stone: returning ? item.stoneUnits / 10000 : item.stone };
      for (const [key, value] of Object.entries(values)) {
        const field = row.querySelector(`[data-line-field="${key}"]`);
        if (field) field.value = value ?? "";
      }
      if (kind === "refinery-issue") updateRefineryIssuePreview(row, readRefineryIssueEntryLine(row));
      else if (kind === "melting-issue") updateMeltingIssuePreview(row, readMeltingIssueEntryLine(row));
      else if (kind === "smith-work") updateSmithWorkPreview(row, readSmithWorkEntryLine(row));
      else if (kind === "jeweller-work") updateJewellerWorkPreview(row, readJewellerWorkEntryLine(row));
      else if (kind === "polishing-work") updatePolishingPreview(row, readPolishingEntryLine(row));
      else updateSamplePreview(row, readSampleEntryLine(row));
    };
    barcode?.addEventListener("input", autofill);
    barcode?.addEventListener("change", autofill);
    bindBarcodeSuggestions(barcode, candidates);
    if (["smith-work", "jeweller-work"].includes(kind)) shell?.querySelector('[data-line-field="mode"]')?.addEventListener("change", autofill);
    return;
  }
  if (sharedGoldKind(kind)) {
    const draft = operationalConfig(kind === "gold-deposit" ? "deposit" : "withdrawal").get();
    if (draft?.saved || sharedStockDocumentPending) {
      const shell = document.querySelector(".gold-deposit-shell");
      shell?.querySelectorAll("input, select, .line-delete, .grid-add-button").forEach((control) => { control.disabled = true; });
      shell?.addEventListener("dblclick", (event) => event.stopImmediatePropagation(), true);
    }
    return;
  }
  if (kind === "item-transfer") {
    if (itemTransferDraft?.saved || sharedStockDocumentPending) {
      document.querySelectorAll(".item-transfer-detail-window input, .item-transfer-detail-window select, [data-transfer-remove], [data-action='transfer-add']")
        .forEach((field) => { field.disabled = true; });
    }
    return;
  }
  const isReturn = kind === "purchase-return";
  const draft = isReturn ? sharedReturnDraft : stockAdjustmentDraft;
  const shell = document.querySelector(isReturn ? ".purchase-entry-shell" : ".stock-adjustment-shell");
  if (!draft || !shell) return;
  if (draft.saved || sharedStockDocumentPending) {
    shell.querySelectorAll("input, select, textarea, .grid-add-button, .grid-delete").forEach((field) => {
      field.disabled = true;
    });
    shell.addEventListener("dblclick", (event) => event.stopImmediatePropagation(), true);
    return;
  }
  if (isReturn) {
    shell.querySelectorAll("[data-shared-return-field], [data-header-field]").forEach((field) => {
      const update = () => {
        const key = field.dataset.sharedReturnField || field.dataset.headerField;
        draft[key] = key === "date" ? formatDisplayDate(field.value) : field.value;
      };
      field.addEventListener("input", update);
      field.addEventListener("change", update);
    });
  }
  const barcode = shell.querySelector('[data-line-field="barcode"]');
  const autofill = () => {
    const row = barcode.closest("tr");
    const code = barcode.value.trim().toUpperCase();
    const item = sharedStock.find((stock) => stock.barcode === code && stock.qty > 0);
    const values = { itemName: item?.itemName || "", gross: item?.gross || 0, stone: item?.stone || 0,
      [isReturn ? "qty" : "nos"]: item?.qty ?? (isReturn ? 1 : 0) };
    for (const [key, value] of Object.entries(values)) {
      const field = row.querySelector(`[data-line-field="${key}"]`);
      if (field) field.value = value;
    }
  };
  barcode?.addEventListener("input", autofill);
  barcode?.addEventListener("change", autofill);
  bindBarcodeSuggestions(barcode, () => sharedStock.filter(isAvailableGoldBarcode));
}

async function sharedStockDocumentAction(kind, action, reversalReason = "") {
  if (sharedBusy) return;
  const pending = sharedStockDocumentPending;
  if (pending && pending.action !== action) return;
  const isReturn = kind === "purchase-return";
  const path = `/api/pilot/stock-documents/${kind}`;
  const work = sharedWorkConfig(kind);
  const draft = work ? work.get() : sharedGoldKind(kind) ? operationalConfig(kind === "gold-deposit" ? "deposit" : "withdrawal").get() :
    isReturn ? sharedReturnDraft : kind === "item-transfer" ? itemTransferDraft : stockAdjustmentDraft;
  if (!draft) return;
  if (action === "close-work-orders" || action === "close-complimentary") return refreshSharedWorkspace("Dashboard");
  if (["close-billing", "close-stock-adjustment", "close-item-transfer-detail", "close-gold-deposit"].includes(action)) {
    stockView = "Stock Register";
    return refreshSharedWorkspace("Stock");
  }
  if (["refresh", "refresh-stock-adjustment", "transfer-new", "transfer-refresh", "refresh-gold-deposit", "refresh-gold-withdrawal",
    "refresh-sample-issue", "refresh-sample-return", "refresh-polishing", "refresh-smith-work", "refresh-cash-smith", "refresh-jeweller-work", "refresh-cash-jeweller", "refresh-refinery-issue", "refresh-refinery-return", "refresh-refinery-final", "refresh-melting-issue", "refresh-melting-return", "refresh-service-new", "refresh-service-close", "refresh-complimentary-purchase", "refresh-complimentary-issue"].includes(action)) {
    resetSharedStockDocument(kind);
    return refreshSharedWorkspace();
  }
  if (["print-last-bill", "print-stock-adjustment", "print-gold-deposit", "print-sample", "print-polishing", "print-smith-work", "print-cash-smith", "print-jeweller-work", "print-cash-jeweller", "print-service-job", "print-complimentary-purchase", "print-complimentary-issue"].includes(action)) {
    if (draft.saved && isReturn) openPrintModal();
    else if (draft.saved) window.print();
    return;
  }
  if (action === "shared-remove-return-row") {
    if (!draft.saved) {
      draft.sections.exchange.pop();
      render();
    }
    return;
  }
  const reversing = ["void-bill", "delete-stock-adjustment", "transfer-delete", "delete-gold-deposit", "delete-gold-withdrawal",
    "delete-sample-issue", "delete-sample-return", "delete-polishing", "delete-smith-work", "delete-cash-smith", "delete-jeweller-work", "delete-cash-jeweller", "delete-refinery-issue", "delete-refinery-return", "delete-refinery-final", "delete-melting-issue", "delete-melting-return", "delete-service-new", "delete-service-close", "delete-complimentary-purchase", "delete-complimentary-issue"].includes(action);
  if (reversing && work && draft.reversal) return;
  if (reversing && work && !draft.saved) {
    resetSharedStockDocument(kind);
    return refreshSharedWorkspace();
  }
  if (reversing && draft.saved && !pending && !reversalReason) {
    openModal("Reverse shared document", "Enter the reason for reversing this stock movement.",
      input("reason", "Reason", "", "text", 'required maxlength="500"'),
      "Reverse", "sharedStockDocumentReversal");
    return;
  }
  sharedBusy = true;
  try {
    if (["edit-current-bill", "edit-complimentary-purchase", "edit-complimentary-issue", "find-refinery-final", "find-melting-return", "find-service-job", "previous-bill", "next-bill", "transfer-previous", "transfer-next"].includes(action)) {
      const { documents } = await sharedRequest(path);
      const index = documents.findIndex(({ id }) => id === draft.id);
      if (["edit-current-bill", "edit-complimentary-purchase", "edit-complimentary-issue", "find-refinery-final", "find-melting-return", "find-service-job"].includes(action) && documents.length) {
        const options = documents.map(({ id, header, reversal }) => {
          const label = [header.entryNo !== id && header.entryNo, header.reference, id, reversal ? "Reversed" : ""].filter(Boolean).join(" · ");
          return `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`;
        }).join("");
        openModal("Open shared document", "Choose a saved stock document to view its original figures.",
          `<label><span>Document</span><select name="documentId">${options}</select></label>`, "Open", "openSharedStockDocument");
        return;
      }
      const candidate = documents[index < 0 ? 0 : index + (["previous-bill", "transfer-previous"].includes(action) ? 1 : -1)]?.id;
      if (candidate) {
        const result = await sharedRequest(`${path}/${encodeURIComponent(candidate)}`);
        showSharedStockDocument(result.document);
      } else {
        sharedStatus = "No further shared documents.";
      }
      return;
    }
    if (!pending && reversing) {
      if (!draft.saved) {
        resetSharedStockDocument(kind);
        return;
      }
      sharedStockDocumentPending = { kind, action, path: `${path}/${encodeURIComponent(draft.id)}/reverse`, body: { reason: reversalReason } };
    } else if (!pending) {
      if (draft.saved) throw new Error("Choose Refresh to start a new shared document.");
      sharedStockDocumentPending = { kind, action, path, body: sharedStockDocumentPayload(kind) };
    }
    const request = sharedStockDocumentPending;
    const result = await sharedRequest(request.path, "POST", request.body);
    sharedStockDocumentPending = null;
    showSharedStockDocument(result.document);
    state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
    if (work) {
      const options = await sharedRequest(path);
      sharedPendingWorkTags = options.pendingTags;
      applySharedPartyWorkRecords(options);
    }
  } catch (error) {
    if ([400, 403, 404, 409, 422].includes(error.status)) sharedStockDocumentPending = null;
    sharedStatus = sharedStockDocumentPending ? `${error.message} Retry the same action to confirm the result.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

function sharedBillFromSale(sale) {
  const paymentBreakup = Object.fromEntries(Object.entries(sale.payment?.breakup ?? {})
    .map(([key, value]) => [key, key === "reference" ? value : value / 100]));
  const date = new Date(sale.postedAt);
  const exchange = sale.exchangeLines ?? [];
  const returns = sale.returnLines ?? [];
  const { salesOrder = 0, ...adjustmentTotals } = sale.adjustmentsPaise ?? {};
  const lines = [...sale.lines, ...exchange, ...returns];
  const bill = normalizeBill({
    id: sale.id, entryNo: sale.id, billNo: sale.id, refNo: sale.originalSaleId || sale.id,
    type: sale.originalSaleId && !sale.lines.length ? "Return" : "Sale", date: date.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
    time: date.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" }), staffName: sale.postedBy,
    customerId: sale.customer?.id, customer: sale.customer?.name, phone: sale.customer?.phone, address: sale.customer?.address,
    rateSnapshot: [...new Set(lines.map((line) => line.rate))].join(", "),
    amount: sale.totalPaise / 100, paid: (sale.payment?.receivedPaise ?? 0) / 100, paymentBreakup,
    discount: (sale.discountPaise ?? 0) / 100, balance: (sale.payment?.balancePaise ?? sale.totalPaise) / 100,
    taxAmount: lines.reduce((sum, line) => sum + line.tax, 0),
    adjustments: { coupon: (sale.couponPaise ?? 0) / 100, salesOrder: salesOrder / 100 },
    totals: { ...Object.fromEntries(Object.entries(adjustmentTotals).map(([key, value]) => [key, value / 100])),
      flatDiscount: (sale.discountPaise ?? 0) / 100, billAmountRoundOff: (sale.roundOffPaise ?? 0) / 100 },
    ...sale.header,
    line: lines[0], sections: { sales: sale.lines, exchange, return: returns }
  });
  // Use the posted line snapshots, including their recorded rates and tax amounts.
  for (const [name, section] of Object.entries({ sales: sale.lines, exchange, return: returns })) {
    bill.sections[name] = section.map((line, index) => ({
      description: "", wastage: 0, dmdAmount: 0, discount: 0,
      ...line, id: `${sale.id}-${name}-${index}`
    }));
  }
  bill.line = bill.sections.sales[0] || bill.sections.return[0];
  bill.sharedOriginalSaleId = sale.originalSaleId;
  bill.sharedOrderAdvance = sale.orderAdvance;
  bill.sharedPostedBy = sale.postedBy;
  bill.notes = sale.notes ?? "";
  bill.paymentMode = sale.paymentMode ?? "Cash";
  bill.repostedAt = sale.repostedAt;
  bill.sharedReturnedBarcodes = sale.returnedBarcodes ?? [];
  bill.saved = true;
  bill.sharedReversal = sale.reversal;
  return bill;
}

async function loadSharedSales() {
  const type = salesView === "Sales Return" ? "Return" : "Sale";
  const inlineReturn = type === "Sale" && billingView === "Return" && state.bills[0]?.sharedOriginalSaleId;
  const current = state.bills[0]?.type === type || inlineReturn ? state.bills[0] : null;
  const { sales } = await sharedRequest("/api/pilot/sales");
  const records = sales.filter((sale) => !sale.supersededBy).map(sharedBillFromSale);
  sharedReturnSources = records.filter((bill) => bill.type === "Sale" && !bill.sharedReversal &&
    bill.sections.sales.some(({ barcode }) => !bill.sharedReturnedBarcodes.includes(barcode)));
  state.bills = records.filter((bill) => bill.type === type);
  if (inlineReturn && current.saved) state.bills.unshift(...records.filter(({ id }) => id === current.id));
  if (sharedSalePending) {
    const posted = records.find(({ id }) => id === sharedSalePending.id);
    if (posted) {
      sharedSalePending = null;
      if (type === "Sale") {
        sharedLastPrintedSale = posted.id;
        newSalesRecord({ afterSave: true });
        return;
      }
    }
  }
  if (type === "Sale" && !current) {
    newSalesRecord({ afterSave: true });
    return;
  }
  if (current && !current.saved && !state.bills.some((bill) => bill.id === current.id)) state.bills.unshift(current);
  else if (current?.saved) {
    const index = state.bills.findIndex((bill) => bill.id === current.id);
    if (index >= 0) state.bills.unshift(state.bills.splice(index, 1)[0]);
  }
  if (!state.bills.length) {
    const id = crypto.randomUUID();
    state.bills.push(normalizeBill({ id, type, billNo: id, date: new Date().toLocaleDateString("en-GB"),
      sections: { sales: [], exchange: [], return: [] } }));
  }
  if (!inlineReturn) billingView = "Sales";
}

function pickSharedReturnSource(id) {
  const original = sharedReturnSources.find((bill) => bill.id === id);
  if (!original) return;
  const idForReturn = crypto.randomUUID();
  const bill = normalizeBill({ id: idForReturn, refNo: id, type: "Return", sharedOriginalSaleId: id,
    date: new Date().toLocaleDateString("en-GB"), customerId: original.customerId, customer: original.customer,
    address: original.address, phone: original.phone, sections: { sales: [], exchange: [], return: [] } });
  bill.sections.return = original.sections.sales
    .filter(({ barcode }) => !original.sharedReturnedBarcodes.includes(barcode))
    .map((line) => ({ ...line, description: line.description || "From sales bill" }));
  if (salesView === "Sales Invoice") {
    if (!state.bills[0]?.saved) state.bills.shift();
    billingView = "Return";
  }
  state.bills.unshift(bill);
  closeModal();
  render();
}

function newSharedPurchase() {
  const id = crypto.randomUUID();
  sharedPurchaseDraft = normalizeBill({ id, type: "Purchase Invoice", billNo: "", entryNo: String(Date.now()).slice(-6),
    date: new Date().toLocaleDateString("en-GB"), sections: { sales: [], exchange: [], return: [] } });
  state.bills = [sharedPurchaseDraft, ...sharedPurchaseRecords];
}

function sharedBillFromPurchase(purchase) {
  const header = purchase.header ?? {};
  const { financials } = purchase;
  return normalizeBill({
    id: purchase.id, billNo: header.entryNo || purchase.id, entryNo: header.entryNo || purchase.id, refNo: header.refNo ?? purchase.reference,
    type: "Purchase Invoice", customer: purchase.supplier, customerId: purchase.supplierId,
    date: header.date || new Date(purchase.postedAt).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
    time: header.time, staffName: header.preparedBy || purchase.postedBy, paymentMode: header.paymentMode,
    itemCategory: header.itemCategory, address: purchase.address, phone: purchase.phone,
    line: purchase.lines[0], sections: { sales: [], exchange: purchase.lines.map((line, index) => ({ ...line, id: `${purchase.id}-${index}` })), return: [] },
    ...purchase.amounts, amount: financials?.invoiceTotal, paid: financials?.payment, balance: financials?.accountBalance,
    taxAmount: financials?.gstVat, sharedPurchaseFinancials: financials, saved: true, reversal: purchase.reversal
  });
}

function showSharedPurchase(purchase) {
  sharedPurchaseDraft = sharedBillFromPurchase(purchase);
  state.bills = [sharedPurchaseDraft, ...sharedPurchaseRecords.filter(({ id }) => id !== purchase.id)];
}

async function loadSharedPurchases() {
  const { purchases } = await sharedRequest("/api/pilot/purchases?kind=regular");
  const superseded = new Set(purchases.map(({ revisionOf }) => revisionOf).filter(Boolean));
  sharedPurchaseRecords = purchases.filter(({ id }) => !superseded.has(id)).map(sharedBillFromPurchase);
  const recovered = sharedPurchaseRecords.find(({ id }) => id === sharedPurchasePending?.id);
  if (recovered) {
    sharedLastPurchase = recovered;
    sharedPurchasePending = null;
    newSharedPurchase();
    return;
  }
  sharedPurchaseDraft = sharedPurchaseRecords.find(({ id }) => id === sharedPurchaseDraft?.id) ?? sharedPurchaseDraft;
  state.bills = [sharedPurchaseDraft, ...sharedPurchaseRecords.filter(({ id }) => id !== sharedPurchaseDraft.id)];
}

function captureSharedPurchaseHeader(draft) {
  document.querySelectorAll(".purchase-invoice-header [data-purchase-header], .purchase-invoice-header [data-header-field]")
    .forEach((field) => { draft[field.dataset.purchaseHeader || field.dataset.headerField] = field.value; });
  return { entryNo: String(draft.entryNo || ""), refNo: String(draft.refNo || ""),
    date: toDateInputValue(draft.date), time: String(draft.time || ""), paymentMode: draft.paymentMode || "Cash",
    itemCategory: draft.itemCategory || "B2C", bankAccount: "", preparedBy: draft.staffName || "" };
}

async function saveSharedPurchase() {
  if (sharedBusy || sharedPurchaseReversal) return;
  sharedBusy = true;
  try {
    const bill = sharedPurchaseDraft;
    if (bill.saved) throw new Error("Choose New to start a shared purchase.");
    if (!sharedPurchasePending) {
      const draft = structuredClone(bill);
      const header = captureSharedPurchaseHeader(draft);
      capturePendingStockEntry(draft);
      const supplierId = draft.customerId || draft.partyId;
      if (!supplierId) throw new Error("Select a shared supplier.");
      const reference = header.refNo.trim() || header.entryNo.trim() || draft.id;
      const keys = ["addition", "discount", "cess", "tdsTcs", "roundOff", "cashPayment"];
      const amounts = Object.fromEntries(keys.filter((key) => draft[key] !== undefined).map((key) => [key, Number(draft[key])]));
      const original = sharedPurchaseRecords.find(({ id }) => id === draft.sharedEditOf);
      const oldBarcodes = new Set((original?.sections.exchange || []).map(({ barcode }) => barcode.toUpperCase()));
      const lines = draft.sections.exchange.map((line) => {
        const barcode = (line.barcode || "").trim().toUpperCase();
        return { ...line, barcode: oldBarcodes.has(barcode) ? "" : barcode };
      });
      sharedPurchasePending = { id: draft.id, supplierId, reference, lines, amounts, header };
    }
    const path = bill.sharedEditOf ? `/api/pilot/purchases/${encodeURIComponent(bill.sharedEditOf)}/replace` : "/api/pilot/purchases";
    const { purchase } = await sharedRequest(path, "POST", sharedPurchasePending);
    sharedLastPurchase = sharedBillFromPurchase(purchase);
    if (bill.sharedEditOf) sharedPurchaseRecords = sharedPurchaseRecords.filter(({ id }) => id !== bill.sharedEditOf);
    sharedPurchaseRecords.unshift(sharedLastPurchase);
    sharedPurchasePending = null;
    newSharedPurchase();
    sharedStatus = `Purchase ${sharedLastPurchase.entryNo} saved. New entry ready.`;
    state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
  } catch (error) {
    if (error.status === 400 || error.status === 409) sharedPurchasePending = null;
    sharedStatus = sharedPurchasePending ? `${error.message} Retry Save with the same purchase.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

async function sharedPurchaseAction(action) {
  if (action === "save-current-bill") return saveSharedPurchase();
  if (sharedBusy || sharedPurchasePending) return;
  if (action === "void-shared-purchase" && sharedPurchaseDraft?.saved) {
    if (sharedPurchaseReversal) return reverseSharedRegularPurchase();
    if (sharedPurchaseDraft.reversal) return;
    return openModal("Reverse purchase invoice", "Enter the reason for reversing this posting.",
      '<label><span>Reason</span><input name="reason" maxlength="500" required /></label>', "Reverse", "reverseSharedRegularPurchase");
  }
  if (sharedPurchaseReversal) return;
  if (action === "print-last-bill") {
    const saved = sharedPurchaseDraft?.saved ? sharedPurchaseDraft :
      sharedPurchaseRecords.find(({ id }) => id === sharedPurchaseDraft?.sharedEditOf) || sharedLastPurchase || sharedPurchaseRecords[0];
    return saved ? openPrintModal(saved) : toast("No saved purchase invoice is available.");
  }
  if (action === "void-bill" && !sharedPurchaseDraft?.saved) {
    captureSharedPurchaseHeader(sharedPurchaseDraft);
    sharedPurchaseDraft.sections.exchange.pop();
    return render();
  }
  if (action === "close-billing") return refreshSharedWorkspace("Dashboard");
  if (action === "refresh") {
    if (sharedPurchaseDraft && !sharedPurchaseDraft.saved) captureSharedPurchaseHeader(sharedPurchaseDraft);
    else if (sharedPurchaseDraft?.saved) newSharedPurchase();
    return refreshSharedWorkspace("Purchase");
  }
  if (action === "quick-add-customer") return openPartyModal("Supplier");
  if (["edit-current-bill", "previous-bill", "next-bill"].includes(action)) {
    try {
      await loadSharedPurchases();
      if (action === "edit-current-bill") return openExistingRecordPicker();
      const index = sharedPurchaseRecords.findIndex(({ id }) => id === sharedPurchaseDraft.id);
      const record = sharedPurchaseRecords[index + (action === "previous-bill" ? 1 : -1)];
      if (!record) return toast("No other saved purchase invoice is available.");
      sharedPurchaseDraft = record;
      state.bills = [record, ...sharedPurchaseRecords.filter(({ id }) => id !== record.id)];
      sharedStatus = record.reversal ? `Shared purchase reversed. ${record.reversal.reason}` : "";
    } catch (error) { sharedStatus = error.message; }
    render();
    return;
  }
  toast("This action is available in the regular demo.");
}

async function reverseSharedRegularPurchase(reason) {
  if (sharedBusy || !sharedPurchaseDraft?.saved) return;
  sharedPurchaseReversal ||= { id: sharedPurchaseDraft.id, reason };
  sharedBusy = true;
  try {
    const { id, reason: pendingReason } = sharedPurchaseReversal;
    const { purchase } = await sharedRequest(`/api/pilot/purchases/${encodeURIComponent(id)}/reverse`, "POST", { reason: pendingReason });
    showSharedPurchase(purchase);
    sharedPurchaseReversal = null;
    sharedStatus = "Shared purchase reversed.";
    state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) sharedPurchaseReversal = null;
    sharedStatus = sharedPurchaseReversal ? `${error.message} Retry Delete to confirm the reversal.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

async function saveSharedSale() {
  if (sharedBusy) return;
  sharedBusy = true;
  try {
    const bill = captureSalesHeaderFields();
    if (!bill || bill.saved) throw new Error("Choose New to start a shared invoice.");
    if (!sharedSalePending) {
      const candidate = structuredClone(bill);
      if (salesView === "Sales Return" && !candidate.sharedOriginalSaleId) throw new Error("Use Pick From Sales to select the original invoice.");
      capturePendingStockEntry(candidate);
      const adjustments = candidate.adjustments ?? {};
      const totals = candidate.totals ?? {};
      const lines = candidate.sections.sales;
      if (lines.some((line) => !line.barcode)) {
        throw new Error("Enter a barcode for every sale row.");
      }
      const barcodes = lines.map((line) => line.barcode);
      const exchange = candidate.sections.exchange.filter((line) => !line.inactive);
      const returnBarcodes = candidate.sections.return.filter((line) => !line.inactive).map(({ barcode }) => barcode);
      const pricingKeys = ["qty", "rate", "va", "vaDiscountPct", "stoneCharge", "discount", "taxPct", "cessPct", "wastage", "dmdAmount"];
      const pricingEdits = Object.fromEntries(lines.map((line) => [line.barcode.trim().toUpperCase(),
        Object.fromEntries(pricingKeys.filter((key) => Number.isFinite(line[key])).map((key) => [key, line[key]]))]));
      const request = { barcodes, ...(barcodes.length && { pricingEdits }), ...(exchange.length && { exchange }), ...(returnBarcodes.length && { returnBarcodes }),
        ...(returnBarcodes.length && candidate.sharedOriginalSaleId && { originalSaleId: candidate.sharedOriginalSaleId }) };
      const preview = candidate.sharedEditOf ? null : (await sharedRequest("/api/pilot/sale-preview", "POST", request)).preview;
      if (preview?.lines?.some(({ barcode, qty }) =>
        Number(lines.find((line) => line.barcode.trim().toUpperCase() === barcode)?.qty) !== qty)) {
        throw new Error("Sell the full quantity recorded for the barcode.");
      }
      const quotedReturns = preview?.returnLines ?? (candidate.sharedEditOf ?
        state.bills.find(({ id }) => id === candidate.sharedEditOf)?.sections.return ?? [] : []);
      if (quotedReturns.some(({ barcode, qty }) => candidate.sections.return.some((line) => line.barcode?.trim().toUpperCase() === barcode) &&
        Number(candidate.sections.return.find((line) => line.barcode?.trim().toUpperCase() === barcode)?.qty) !== qty)) {
        throw new Error("Return the full quantity recorded for the barcode.");
      }
      const discountPaise = Math.round(Number(totals.flatDiscount || 0) * 100);
      const payment = Object.fromEntries(Object.entries(normalizePaymentBreakup(candidate.paymentBreakup))
        .map(([key, value]) => [key, key === "reference" ? value : Math.round(value * 100)]));
      if (!Object.keys(payment).some((key) => key !== "reference" && payment[key])) {
        payment.cash = Math.round(Number(totals.cashReceived || candidate.paid || 0) * 100);
      }
      const customerId = candidate.customerId || "";
      if (candidate.customer && !customerId) throw new Error("Select the customer from the shared customer list.");
      sharedSalePending = { ...request, id: candidate.id, ...(preview && { quote: preview.quote }), discountPaise, payment, customerId,
        couponPaise: Math.round(Number(adjustments.coupon || 0) * 100),
        roundOffPaise: Math.round(Number(totals.billAmountRoundOff || 0) * 100),
        ...(candidate.sharedOrderAdvance?.id && { orderAdvanceId: candidate.sharedOrderAdvance.id }),
        adjustmentsPaise: Object.fromEntries(Object.entries({ salesOrder: adjustments.salesOrder, addition: totals.addition,
          rateDifference: totals.rateDifference, dmdAmount: totals.dmdAmount, kfcGstAmount: totals.kfcGstAmount,
          ledgerBalance: totals.ledgerBalance }).map(([key, value]) => [key, Math.round(Number(value || 0) * 100)])),
        ...(salesView === "Sales Invoice" && { header: { ...Object.fromEntries(
          ["entryNo", "refNo", "billNo", "date", "time", "staffId", "staffName", "customerAgent", "itemCategory"].map((key) => [key, String(candidate[key] ?? "")])
        ), prepareEinvoice: Boolean(candidate.prepareEinvoice) } }),
        ...(candidate.notes && { notes: candidate.notes }), paymentMode: candidate.paymentMode || "Cash" };
      sharedSalePendingView = salesView;
    }
    const endpoint = bill.sharedEditOf ? `/api/pilot/sales/${encodeURIComponent(bill.sharedEditOf)}/replace` : "/api/pilot/sales";
    const { sale } = await sharedRequest(endpoint, "POST", sharedSalePending);
    state.bills[0] = sharedBillFromSale(sale);
    if (bill.sharedEditOf) state.bills = state.bills.filter(({ id }) => id !== bill.sharedEditOf);
    sharedSalePending = null;
    if (salesView === "Sales Invoice") {
      sharedLastPrintedSale = sale.id;
      newSalesRecord({ afterSave: true });
    }
    sharedStatus = `Shared invoice saved. Invoice ID ${sale.id}.`;
    sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
    state.stock = sharedStock;
  } catch (error) {
    if (error.status === 400 || error.status === 409) sharedSalePending = null;
    sharedStatus = sharedSalePending ? `${error.message} Retry Save with the same invoice.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

async function openSharedOrderAdvancePicker() {
  const bill = captureSalesHeaderFields();
  if (sharedBusy || sharedSalePending || !bill || bill.saved) return;
  if (!bill.customerId) return toast("Select the invoice customer first.");
  const customerId = bill.customerId;
  sharedBusy = true;
  try {
    const { advances } = await sharedRequest(`/api/pilot/order-advances?customerId=${encodeURIComponent(customerId)}`);
    if (currentSalesRecord() !== bill || bill.customerId !== customerId || active !== "Sales" || salesView !== "Sales Invoice") return;
    const current = bill.sharedOrderAdvance;
    const options = current && current.customerId === customerId && !advances.some(({ id }) => id === current.id) ?
      [current, ...advances] : advances;
    if (!options.length && !current && !bill.adjustments.salesOrder) return toast("No available order advances for this customer.");
    openModal("Sales Order Advance", "Select an available advance for this customer.",
      `<label>Order advance<select name="orderAdvance"><option value="">No order advance</option>${options.map((advance) =>
        `<option value="${escapeHtml(advance.id)}" data-amount="${advance.amountPaise}" ${advance.id === current?.id ? "selected" : ""}>${escapeHtml(advance.reference)} · ${money(advance.amountPaise / 100)}</option>`).join("")}</select></label>`,
      "OK", "pickSharedOrderAdvance");
  } catch (error) {
    toast(error.message);
  } finally {
    sharedBusy = false;
  }
}

function sharedSalesAction(action, source) {
  if (action === "save-current-bill") return saveSharedSale();
  if (sharedBusy) return;
  if (sharedSalePending && action !== "refresh") {
    sharedStatus = "Retry Save to confirm the pending invoice before leaving it.";
    render();
    return;
  }
  if (action === "new-sales-bill") {
    billingView = "Sales";
    return newSalesRecord();
  }
  if (action === "set-billing-return") {
    billingView = "Return";
    return render();
  }
  if (action === "pick-from-sales") return refreshSharedWorkspace("Sales").then(() => {
    if (sharedStaff && !sharedStatus) openExistingRecordPicker("sales-only");
  });
  if (action === "refresh") return refreshSharedWorkspace("Sales");
  if (action === "close-billing") {
    expandedNavGroups.delete("Sales");
    return refreshSharedWorkspace("Dashboard");
  }
  if (action === "print-last-bill") {
    const bill = currentSalesRecord();
    const id = bill?.saved ? bill.id : bill?.sharedEditOf || (salesView === "Sales Invoice" ? sharedLastPrintedSale : null);
    const posted = state.bills.find((record) => record.id === id && record.saved);
    if (posted) return openPrintModal(posted);
    else toast("Save or reopen an invoice before printing.");
    return;
  }
  if (action === "help") return window.alert("Sales billing: choose Staff and Agent, enter items, save the bill, and use Edit or Previous/Next to browse saved bills. Enter returned barcodes under Return (F6).");
  if (action === "quick-add-customer" || action === "open-customer") return openQuickCustomerModal(source);
  if (["billing-notes", "billing-settings", "repost-bill"].includes(action)) return sharedSalesToolbar(action);
  if (action === "void-bill" && sharedStaff?.role === "admin" && currentSalesRecord()?.saved) {
    openModal("Reverse shared invoice", "Enter a reason for reversing this posting.",
      input("reason", "Reason", "", "text", 'required maxlength="500"'), "Reverse", "reverseSharedSale");
    return;
  }
  if (action === "edit-current-bill" || action === "previous-bill" || action === "next-bill") {
    return refreshSharedWorkspace("Sales").then(() => {
      if (!sharedStaff || sharedStatus) return;
      if (action === "edit-current-bill") openExistingRecordPicker();
      else navigateSalesRecord(action === "previous-bill" ? "previous" : "next");
    });
  }
  if (action === "void-bill") toast("Reopen a saved invoice as office staff to reverse it.");
}

async function sharedSalesToolbar(action) {
  const bill = captureSalesHeaderFields();
  if (!bill) return toast("No bill is selected.");
  let details;
  if (action === "billing-notes") {
    const notes = window.prompt("Bill notes", bill.notes || "");
    if (notes === null) return;
    if (notes.length > 2000) return toast("Bill notes must be 2,000 characters or fewer.");
    details = { notes };
  } else if (action === "billing-settings") {
    const mode = window.prompt("Payment mode: Cash, Credit or Bank", bill.paymentMode || "Cash");
    if (mode === null) return;
    const paymentMode = ["Cash", "Credit", "Bank"].find((value) => value.toLowerCase() === mode.trim().toLowerCase());
    if (!paymentMode) return toast("Use Cash, Credit or Bank.");
    details = { paymentMode };
  } else {
    if (!bill.saved) return toast("Save or reopen an invoice before reposting.");
    details = { repost: true };
  }
  if (!bill.saved) Object.assign(bill, details);
  else {
    sharedBusy = true;
    try {
      const { sale } = await sharedRequest(`/api/pilot/sales/${encodeURIComponent(bill.id)}/toolbar`, "POST", details);
      state.bills[0] = sharedBillFromSale(sale);
    } catch (error) {
      sharedStatus = error.message;
      return;
    } finally {
      sharedBusy = false;
      render();
    }
  }
  render();
  toast(action === "repost-bill" ? "Bill reposted successfully." : "Bill details saved.");
}

async function reverseSharedSale(reason) {
  const bill = currentSalesRecord();
  if (sharedBusy || sharedStaff?.role !== "admin" || !bill?.saved) return;
  sharedBusy = true;
  try {
    const { sale } = await sharedRequest(`/api/pilot/sales/${encodeURIComponent(bill.id)}/reverse`, "POST", { reason });
    state.bills[0] = sharedBillFromSale(sale);
    state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
    sharedStatus = "Shared invoice reversed.";
  } catch (error) {
    sharedStatus = error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

async function commitSharedMasters(message) {
  if (sharedBusy || !sharedMasterSnapshot) return;
  sharedBusy = true;
  try {
    const data = Object.fromEntries(sharedMasterKeys.map((key) => [key, state[key]]));
    const saved = await sharedRequest("/api/pilot/masters", "PUT", { revision: sharedMasterSnapshot.revision, data });
    applySharedMasters(saved);
    sharedStatus = message;
  } catch (error) {
    applySharedMasters(sharedMasterSnapshot);
    sharedStatus = error.message;
  } finally {
    sharedBusy = false;
    closeModal();
    render();
  }
}

async function saveSharedBarcodeEntry() {
  if (sharedBusy || !sharedStaff) return;
  sharedBusy = true;
  try {
    if (barcodeEntryDraft?.sharedReceipt) throw new Error("Use Refresh to start a new receipt or Barcode Edit to correct a tag.");
    if (barcodeEntryLine.itemId) barcodeEntryAddLine();
    const draft = barcodeEntryDraft;
    if (!draft.lines.length || !draft.date) throw new Error("Add at least one tagged item and choose an entry date.");
    const tags = draft.lines.map((raw) => {
      const line = barcodeEntryCalculate(raw);
      if (![1, 2].includes(line.qty) || line.gross <= 0 || line.stone > line.gross) {
        throw new Error("Enter valid weights for one item or one pair per barcode.");
      }
      const item = state.itemMasters.find((entry) => entry.itemId === line.itemId);
      if (!item) throw new Error("Choose an existing shared item.");
      return {
        barcode: line.barcode, itemName: line.itemName, qty: line.qty, sharedRate: true,
        grossUnits: Math.round(line.gross * 10000), stoneUnits: Math.round(line.stone * 10000),
        vaBasisPoints: Math.round(line.va * 100), stoneChargePaise: Math.round(line.stoneCharge * 100),
        taxBasisPoints: 300,
        details: Object.fromEntries(Object.entries({ ...line, purity: item.typeWastage, entryDate: draft.date, entryNo: draft.entryNo,
          receiptReference: draft.refNo, receiptRemarks: draft.remarks })
          .filter(([, value]) => typeof value === "number" || typeof value === "string"))
      };
    });
    const result = await sharedRequest("/api/pilot/stock-intakes", "POST", {
      id: draft.id, kind: "receipt", reference: draft.refNo.trim() || draft.id, tags
    });
    barcodeEntryDraft = null;
    barcodeEntryLine = {};
    barcodeEntryEditIndex = -1;
    barcodeEntryMessage = `Shared receipt saved. ${result.intake.tags.length} barcode(s) available.`;
    sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
    state.stock = sharedStock;
  } catch (error) {
    barcodeEntryMessage = error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

function sharedReceiptRecord(receipt) {
  const details = receipt.tags[0]?.details ?? {};
  return { id: receipt.id, entryNo: details.entryNo || receipt.id.slice(0, 8).toUpperCase(),
    date: details.entryDate, refNo: details.receiptReference || "", remarks: details.receiptRemarks || "",
    time: new Date(receipt.postedAt).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" }),
    sharedReceipt: true, reversal: receipt.reversal,
    lines: receipt.tags.map((tag) => barcodeEntryCalculate({ ...tag.details, barcode: tag.barcode,
      itemName: tag.itemName, qty: tag.qty ?? 1, gross: tag.grossUnits / 10000, stone: tag.stoneUnits / 10000 })) };
}

async function sharedBarcodeReceiptCommand(action, reason = "") {
  if (sharedBusy || sharedStaff?.role !== "admin") return;
  const path = "/api/pilot/stock-intakes";
  const current = barcodeEntryDraft;
  if (action === "delete" && !reason) {
    if (!current?.sharedReceipt || current.reversal) {
      barcodeEntryMessage = current?.reversal ? "This receipt has already been reversed." : "Use Edit to open a saved receipt first.";
      render();
      return;
    }
    openModal("Reverse barcode receipt", "Enter the reason for reversing this receipt.",
      input("reason", "Reason", "", "text", 'required maxlength="500"'), "Reverse", "reverseSharedBarcodeReceipt");
    return;
  }
  sharedBusy = true;
  try {
    if (action === "delete") {
      const { intake } = await sharedRequest(`${path}/${encodeURIComponent(current.id)}/reverse`, "POST", { reason });
      barcodeEntryDraft = sharedReceiptRecord(intake);
      state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
      barcodeEntryMessage = "Shared receipt reversed.";
    } else {
      const { receipts } = await sharedRequest(path);
      state.barcodeEntries = receipts.map(sharedReceiptRecord);
      if (action === "edit") {
        barcodeEntryPicker = true;
        barcodeEditQuery = "";
        barcodeEditSelected = 0;
      } else {
        const index = state.barcodeEntries.findIndex(({ id }) => id === current?.id);
        const row = state.barcodeEntries[index < 0 ? 0 : index + (action === "previous" ? -1 : 1)];
        if (!row) throw new Error("No more saved receipts.");
        barcodeEntryDraft = structuredClone(row);
        barcodeEntryLine = {};
        barcodeEntryEditIndex = -1;
      }
      barcodeEntryMessage = "";
    }
  } catch (error) {
    barcodeEntryMessage = error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}
