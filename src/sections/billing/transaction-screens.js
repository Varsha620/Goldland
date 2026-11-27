function sales() {
  return `
    ${moduleSwitcher("Sales", SALES_ITEMS, salesView, "data-sales-section")}
    ${salesView === "Sales Return" ? salesReturn() : salesView === "DMD Return/DMD OP" ? dmdReturn() : salesView === "DMD Sales WholeSales" ? dmdWholesale() : salesView === "Sales Order" ? salesOrder() : salesView === "Additional Order Advance" ? additionalOrderAdvance() : salesView === "Order Advance Refund" ? orderAdvanceRefund() : billing()}
  `;
}

function purchase() {
  return `
    ${moduleSwitcher("Purchase", PURCHASE_ITEMS, purchaseView, "data-purchase-section")}
    ${purchaseView === "Purchase Return" ? purchaseReturn() : purchaseView === "Purchase Invoice" ? purchaseEntry() : purchaseView === "Diamond Purchase" ? diamondPurchase() : purchaseView === "Diamond Purchase Return" ? diamondPurchaseReturn() : purchaseView === "Direct Purchase" ? directPurchase() : purchaseView === "Direct Purchase Return" ? directPurchaseReturn() : purchaseView === "DMD Stone Purchase" ? dmdStonePurchase() : purchaseAddon(purchaseView)}
  `;
}

function moduleSwitcher(title, items, current, attr) {
  return `
    <section class="panel module-switcher">
      <div>
        <p class="eyebrow">${title}</p>
        <h2>${current}</h2>
      </div>
      <div class="module-tabs">
        ${items.map((item) => `<button class="module-tab ${current === item ? "active" : ""}" ${attr}="${item}">${item}</button>`).join("")}
      </div>
    </section>
  `;
}

function additionalOrderAdvance() {
  const order = findSalesOrderForAdvance(orderAdvanceDraft.pickOrder);
  const summary = orderAdvanceSummary(order, orderAdvanceDraft, "advance");
  return `
    <section class="classic-billing-shell clean-entry-shell order-advance-shell panel">
      ${orderAdvanceToolbar("advance")}
      <div class="order-advance-window">
        ${orderAdvanceEntryPanel("advance", orderAdvanceDraft, summary)}
        ${orderAdvanceDetailsPanel(order, summary, "advance")}
      </div>
    </section>
  `;
}

function orderAdvanceRefund() {
  const order = findSalesOrderForAdvance(orderAdvanceRefundDraft.pickOrder);
  const summary = orderAdvanceSummary(order, orderAdvanceRefundDraft, "refund");
  return `
    <section class="classic-billing-shell clean-entry-shell order-advance-shell panel">
      ${orderAdvanceToolbar("refund")}
      <div class="order-advance-window">
        ${orderAdvanceEntryPanel("refund", orderAdvanceRefundDraft, summary)}
        ${orderAdvanceDetailsPanel(order, summary, "refund")}
      </div>
    </section>
  `;
}

function orderAdvanceToolbar(type) {
  const isRefund = type === "refund";
  const buttons = isRefund
    ? [["New", "new-order-refund"], ["Save F9", "save-order-refund"], ["Refresh", "retrieve-order-refund"], ["Delete", "delete-order-refund"], ["Print", "print-order-advance"], ["Close", "close-order-advance"]]
    : [["New", "new-order-advance"], ["Save F9", "save-order-advance"], ["Find", "retrieve-order-advance"], ["Print", "print-order-advance"], ["Delete", "delete-order-advance"], ["Close", "close-order-advance"]];
  return `<div class="entry-actions body-toolbar order-advance-toolbar">${buttons.map(([label, action]) => toolbarButton(label, action)).join("")}${isRefund ? `<button class="toolbar-button muted-toolbar-button" disabled>Search</button>` : ""}</div>`;
}

function orderAdvanceEntryPanel(type, draft, summary) {
  const isRefund = type === "refund";
  return `
    <div class="order-advance-panel order-entry-panel">
      <div class="order-pick-row">
        <span>Pick Sales Order</span>
        <input data-order-${type}-field="pickOrder" value="${draft.pickOrder || ""}" />
        <button class="classic-red-button" data-action="retrieve-order-${isRefund ? "refund" : "advance"}">Retrieve</button>
      </div>
      <div class="order-advance-form-grid">
        ${orderAdvanceDualField(type, "Gold Rate", "goldRateGram", "goldRateEightGram", draft.goldRateGram, draft.goldRateEightGram)}
        ${orderAdvanceDualField(type, "Entry No, Ref No", "entryNo", "refNo", draft.entryNo, draft.refNo, "text")}
        ${orderAdvanceDateTimeField(type, draft)}
        ${orderAdvanceSelectField(type, "Prepared By", "preparedBy", draft.preparedBy, staffNameOptions())}
        ${isRefund ? "" : orderAdvanceSelectField(type, "Payment Mode", "paymentMode", draft.paymentMode, ["Cash", "Credit", "Bank", "Mixed"])}
        ${isRefund ? "" : orderAdvanceSelectField(type, "Cash/Bank", "cashBank", draft.cashBank, cashBankOptions())}
        ${isRefund ? orderAdvanceAmountField(type, "Refund Amount", "refundAmount", draft.refundAmount) : ""}
        ${isRefund ? "" : orderAdvanceAmountField(type, "Additional Advance", "advanceAmount", draft.advanceAmount)}
        ${isRefund ? "" : orderAdvanceReadonlyAmount("Entry Total", moneyValue(summary.draftTotalAmount), "draftTotal")}
        <label class="classic-field order-advance-remark"><span>Remark</span><textarea data-order-${type}-field="remark">${draft.remark || ""}</textarea></label>
      </div>
    </div>
  `;
}

function orderAdvanceDetailsPanel(order, summary, type) {
  const isRefund = type === "refund";
  return `
    <div class="order-advance-panel order-details-panel">
      <h3>Sales Order Details</h3>
      <div class="order-advance-form-grid">
        ${orderAdvanceReadonlyDual("Order No, Ref No", order?.entryNo || "", order?.refNo || "")}
        ${orderAdvanceReadonlyDual("Ord Date, Delvry Date", order?.date || "", order?.dueDate || "")}
        <label class="classic-field order-advance-remark"><span>Party Details</span><textarea readonly>${orderPartyDetails(order)}</textarea></label>
        ${orderAdvanceReadonlyStaff("Prepared By", order?.staffName || order?.preparedBy || "")}
        ${orderAdvanceReadonlyAmount("Quotation Amount", moneyValue(summary.approximate))}
        ${orderAdvanceReadonlyAmount("Original Advance", moneyValue(summary.baseAdvance))}
        ${orderAdvanceReadonlyAmount("Additional Advance", moneyValue(summary.additionalAdvance))}
        ${orderAdvanceReadonlyAmount("Advance Refund", moneyValue(summary.advanceRefund))}
        ${orderAdvanceReadonlyAmount("Available Advance", moneyValue(summary.netAdvance), "emphasis")}
        ${orderAdvanceReadonlyAmount("Quotation Less Advance", moneyValue(summary.quoteBalance))}
        <label class="classic-field order-advance-remark"><span>Remark</span><textarea readonly>${latestOrderRemark(order, type)}</textarea></label>
      </div>
    </div>
  `;
}

function orderAdvanceDualField(type, label, leftField, rightField, leftValue, rightValue, inputMode = "decimal") {
  return `
    <label class="classic-field split-field"><span>${label}</span><span class="field-pair">
      <input data-order-${type}-field="${leftField}" inputmode="${inputMode}" value="${inputMode === "decimal" ? numericValue(leftValue, 3) : leftValue || ""}" />
      <input data-order-${type}-field="${rightField}" inputmode="${inputMode}" value="${inputMode === "decimal" ? numericValue(rightValue, 3) : rightValue || ""}" />
    </span></label>
  `;
}

function orderAdvanceAmountField(type, label, field, value, inputMode = "decimal") {
  return `
    <label class="classic-field"><span>${label}</span>
      <input data-order-${type}-field="${field}" inputmode="${inputMode}" value="${inputMode === "decimal" ? moneyValue(value) : value || ""}" />
    </label>
  `;
}

function orderAdvanceDateTimeField(type, draft) {
  return `
    <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">
      <input type="date" data-order-${type}-field="date" value="${toDateInputValue(draft.date)}" />
      <input data-order-${type}-field="time" value="${draft.time || nowTimeWithSeconds()}" />
    </span></label>
  `;
}

function orderAdvanceSelectField(type, label, field, value, options) {
  return `<label class="classic-field"><span>${label}</span><select data-order-${type}-field="${field}">${options.map((option) => `<option ${String(option) === String(value) ? "selected" : ""}>${option}</option>`).join("")}</select></label>`;
}

function orderAdvanceReadonlyDual(label, leftValue, rightValue, variant = "") {
  const leftLive = variant === "draftTotal" ? ` data-order-live="draftTotalAmount"` : "";
  const rightLive = variant === "draftTotal" ? ` data-order-live="draftTotalWeight"` : "";
  return `
    <label class="classic-field split-field readonly-dual ${variant}"><span>${label}</span><span class="field-pair">
      <input${leftLive} value="${leftValue ?? ""}" readonly />
      <input${rightLive} value="${rightValue ?? ""}" readonly />
    </span></label>
  `;
}

function orderAdvanceReadonlyAmount(label, value, variant = "") {
  const live = variant === "draftTotal" ? ` data-order-live="draftTotalAmount"` : "";
  return `
    <label class="classic-field readonly-dual ${variant}"><span>${label}</span>
      <input${live} value="${value ?? ""}" readonly />
    </label>
  `;
}

function orderAdvanceReadonlyStaff(label, value) {
  return `<label class="classic-field"><span>${label}</span>${readonlyEmployeeDropdown(value)}</label>`;
}

function staffNameOptions() {
  const names = (state.staffs || []).map((staff) => staff.name).filter(Boolean);
  return names.length ? names : ["Goldland Staff"];
}

function agentNameOptions(includeBlank = true) {
  const agents = (state.miscellaneous?.agents || seed.miscellaneous?.agents || []).map((agent) => agent.name).filter(Boolean);
  const staff = staffNameOptions();
  return [...new Set([...(includeBlank ? [""] : []), ...agents, ...staff])];
}

function currentSalesRecordCollection() {
  if (active === "Purchase") { const definition = purchaseRecordDefinition(); if (definition) { state[definition[0]] ||= []; return state[definition[0]]; } return state.bills; }
  if (salesView === "Sales Order") { state.salesOrders ||= []; return state.salesOrders; }
  if (salesView === "DMD Return/DMD OP") { state.dmdReturns ||= []; return state.dmdReturns; }
  if (salesView === "DMD Sales WholeSales") { state.dmdWholesales ||= []; return state.dmdWholesales; }
  return state.bills;
}

function currentSalesRecord() {
  return currentSalesRecordCollection()?.[0] || null;
}

function captureSalesHeaderFields() {
  const record = currentSalesRecord();
  if (!record) return null;
  document.querySelectorAll("[data-header-field]").forEach((field) => { record[field.dataset.headerField] = field.value; });
  if (record.staffName) {
    const staff = (state.staffs || []).find((item) => item.name === record.staffName);
    record.staffId = staff?.staffId || staff?.employeeId || record.staffId || "";
  }
  if (record.preparedBy && !record.staffName) {
    const staff = (state.staffs || []).find((item) => item.name === record.preparedBy);
    record.staffName = record.preparedBy;
    record.staffId = staff?.staffId || staff?.employeeId || record.staffId || "";
  }
  return record;
}

function newSalesRecord() {
  captureSalesHeaderFields();
  const staff = staffNameOptions()[0] || "";
  const today = new Date().toLocaleDateString("en-GB");
  if (salesView === "Sales Order") state.salesOrders.unshift(normalizeBill({ id: crypto.randomUUID(), entryNo: String(Date.now()).slice(-6), billNo: "", date: today, type: "Sales Order", staffName: staff, sections: { sales: [], exchange: [], return: [] } }));
  else if (salesView === "DMD Return/DMD OP") state.dmdReturns.unshift(normalizeDmdReturnBill({ entryNo: String((state.dmdReturns?.length || 0) + 1), date: today, preparedBy: staff }));
  else if (salesView === "DMD Sales WholeSales") state.dmdWholesales.unshift(normalizeDmdWholesaleBill({ entryNo: String((state.dmdWholesales?.length || 0) + 1), date: today, preparedBy: staff }));
  else state.bills.unshift(normalizeBill({ id: crypto.randomUUID(), entryNo: String(Date.now()).slice(-6), billNo: "", date: today, type: salesView === "Sales Return" ? "Return" : "Sale", staffName: staff, sections: { sales: [], exchange: [], return: [] } }));
  const fresh=currentSalesRecord();if(fresh)fresh.saved=false;
  render();
  toast("New sales bill ready for entry.");
}

function navigateSalesRecord(direction) {
  captureSalesHeaderFields();
  const records = currentSalesRecordCollection();
  if (!records || records.length < 2) return toast("No other saved bill is available.");
  if (direction === "previous") records.push(records.shift());
  else records.unshift(records.pop());
  render();
  toast(`${direction === "previous" ? "Previous" : "Next"} bill loaded.`);
}

function cashBankOptions() {
  const cardMasters = state.miscellaneous?.cardMasters || [];
  const cardBanks = cardMasters.map((item) => item.bank || item.name).filter(Boolean);
  return [...new Set(["Cash in Hand", "Scheme Cash", "Canara Bank Edak", "Federal Bank Edak", "UPI Payment", "Bank", ...cardBanks])];
}

function findSalesOrderForAdvance(value) {
  const pick = String(value || "").trim();
  const orders = state.salesOrders || [];
  if (!pick) return salesOrderBill();
  return orders.find((order) => [order.id, order.entryNo, order.refNo, order.billNo].filter(Boolean).some((field) => String(field).toLowerCase() === pick.toLowerCase())) || null;
}

function orderAdvanceSummary(order, draft = {}, draftType = "advance") {
  if (!order) return emptyOrderAdvanceSummary(draft, draftType);
  const financials = billFinancials(order);
  const baseAdvance = Number(order.paymentBreakup?.cash || 0) + Number(order.adjustments?.card || 0);
  const advances = orderAdvanceRecords(order, "advance");
  const refunds = orderAdvanceRecords(order, "refund");
  const savedAdditional = advances.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);
  const savedRefund = refunds.reduce((sum, item) => sum + Number(item.refundAmount || 0), 0);
  const draftAdvance = draftType === "advance" ? Number(draft.advanceAmount || 0) : 0;
  const draftRefund = draftType === "refund" ? Number(draft.refundAmount || 0) : 0;
  const approximateWeight = sumField(order.sections?.sales || [], "net");
  const additionalAdvance = savedAdditional + draftAdvance;
  const advanceRefund = savedRefund + draftRefund;
  const netAdvance = baseAdvance + additionalAdvance - advanceRefund;
  const quoteBalance = financials.invoiceTotal - netAdvance;
  return {
    approximate: financials.invoiceTotal,
    approximateWeight,
    baseAdvance,
    baseAdvanceWeight: 0,
    exchangeTotal: financials.exchangeTotal,
    exchangeWeight: 0,
    returnTotal: financials.returnTotal,
    returnWeight: 0,
    additionalAdvance,
    additionalAdvanceWeight: 0,
    advanceRefund,
    advanceRefundWeight: 0,
    netAdvance,
    netAdvanceWeight: 0,
    balance: netAdvance,
    quoteBalance,
    balanceWeight: 0,
    draftTotalAmount: draftAdvance,
    draftTotalWeight: 0
  };
}

function emptyOrderAdvanceSummary(draft = {}, draftType = "advance") {
  const draftTotalAmount = draftType === "advance" ? Number(draft.advanceAmount || 0) : 0;
  return { approximate: 0, approximateWeight: 0, baseAdvance: 0, baseAdvanceWeight: 0, exchangeTotal: 0, exchangeWeight: 0, returnTotal: 0, returnWeight: 0, additionalAdvance: draftTotalAmount, additionalAdvanceWeight: 0, advanceRefund: Number(draft.refundAmount || 0), advanceRefundWeight: 0, netAdvance: 0, netAdvanceWeight: 0, balance: 0, quoteBalance: 0, balanceWeight: 0, draftTotalAmount, draftTotalWeight: 0 };
}

function orderAdvanceRecords(order, type) {
  const source = type === "refund" ? state.orderAdvanceRefunds || [] : state.orderAdvances || [];
  return source.filter((item) => orderAdvanceRecordMatchesOrder(item, order));
}

function orderAdvanceRecordMatchesOrder(item, order) {
  if (!order) return false;
  const orderKeys = [order.id, order.entryNo, order.refNo, order.billNo].filter(Boolean).map(String);
  return [item.orderId, item.orderEntryNo, item.orderRefNo].filter(Boolean).some((field) => orderKeys.includes(String(field)));
}

function orderPartyDetails(order) {
  if (!order) return "";
  return [order.customer || order.partyName || "", order.address || "", order.phone ? `Phone: ${order.phone}` : ""].filter(Boolean).join("\n");
}

function latestOrderRemark(order, type) {
  const records = orderAdvanceRecords(order, type === "refund" ? "refund" : "advance");
  return records[0]?.remark || "";
}

function billing() {
  const latestBill = state.bills[0];
  const billsToday = todayBills();
  const sections = billingSections(latestBill);
  const current = sections[billingView] || sections.Sales;
  return `
    <section class="classic-billing-shell clean-entry-shell panel">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("New", "new-sales-bill")}
        ${toolbarButton("Save (F9)", "save-current-bill")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Repost", "repost-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Settings", "billing-settings")}
        ${toolbarButton("Notes", "billing-notes")}
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Rate: ${latestBill?.rateSnapshot || "No active rate"}</strong>
        <button class="toolbar-button help-button" data-action="help">Help</button>
      </div>
      ${classicBillHeader(latestBill)}
      <div class="classic-tabs">
        ${["Sales", "Exchange", "Return"].map((item) => `<button class="bill-tab ${billingView === item ? "active" : ""}" data-billing-view="${item}">${item} ${item === "Sales" ? "(F4)" : item === "Exchange" ? "(F7)" : "(F6)"}</button>`).join("")}
      </div>
      ${classicBillingSection(billingView, current.rows, current.entryColumns, current.entryMapper, current.columns, current.mapper)}
      ${classicTotalStrip(latestBill, billingView)}
      ${billingTotals(latestBill)}
    </section>
    <details class="panel billing-register-drawer">
      <summary>Today's Bill Register and Customer Copy</summary>
      <div class="split">
        <div class="invoice-preview-panel">
          <div class="panel-head">
            <h2>Customer Bill Preview</h2>
            <button class="secondary" data-action="print-last-bill">Print</button>
          </div>
          ${invoicePreview(latestBill)}
        </div>
        <div>
          <div class="panel-head">
            <h2>Today's Bill Register</h2>
            <span class="soft-note">${billsToday.length} bills today</span>
          </div>
          ${billsToday.length ? table(["Entry No", "Bill No", "Date", "Staff ID", "Staff", "Customer ID", "Customer", "Sales", "Exchange", "Return", "Invoice Total", "Cash Received", "Balance"], billsToday.map(billRow)) : `<p class="soft-note">No bills posted today yet.</p>`}
        </div>
      </div>
    </details>
  `;
}

function salesOrder() {
  const order = salesOrderBill();
  const sections = {
    "Sales Order": {
      rows: order?.sections.sales || [],
      entryColumns: salesOrderEntryColumns(),
      entryRow: salesOrderEntryRow(defaultEntryLine("order")),
      columns: salesOrderColumns(),
      rowsMapped: (order?.sections.sales || []).map(salesOrderRow)
    },
    Exchange: {
      rows: order?.sections.exchange || [],
      entryColumns: salesOrderExchangeEntryColumns(),
      entryRow: salesOrderExchangeEntryRow(defaultEntryLine("exchange")),
      columns: salesOrderExchangeColumns(),
      rowsMapped: (order?.sections.exchange || []).map(salesOrderExchangeRow)
    },
    Return: {
      rows: order?.sections.return || [],
      entryColumns: salesOrderReturnEntryColumns(),
      entryRow: salesOrderReturnEntryRow(defaultEntryLine("return")),
      columns: salesOrderReturnColumns(),
      rowsMapped: (order?.sections.return || []).map(salesOrderReturnRow)
    }
  };
  const current = sections[salesOrderView] || sections["Sales Order"];
  return `
    <section class="classic-billing-shell clean-entry-shell panel sales-order-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("New", "new-sales-bill")}
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Save", "save-current-bill")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Close Order", "finish-sales-order")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Settings", "billing-settings")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Rate: ${order?.rateSnapshot || "No active rate"}</strong>
        <strong class="classic-rate small-rate">Counter: C1</strong>
      </div>
      ${salesOrderHeader(order)}
      <div class="classic-tabs">
        ${["Sales Order", "Exchange", "Return"].map((item) => `<button class="bill-tab ${salesOrderView === item ? "active" : ""}" data-order-view="${item}">${item} ${item === "Sales Order" ? "(F4)" : item === "Exchange" ? "(F7)" : "(F6)"}</button>`).join("")}
      </div>
      ${classicTransactionTable(`sales-order ${salesOrderView === "Sales Order" ? "sales-order-main" : ""}`, current.entryColumns, current.entryRow, current.columns, current.rowsMapped)}
      ${classicTotalStrip(order, salesOrderView)}
      ${salesOrderTotals(order)}
    </section>
  `;
}

function transactionLauncherPage(title, note, actions = []) {
  return `
    <section class="panel transaction-hero">
      <div>
        <p class="eyebrow">Simple transaction shortcut</p>
        <h2>${title}</h2>
        <p>${note}</p>
      </div>
    </section>
    <section class="grid transaction-grid compact-transaction-grid">
      <article class="transaction-card">
        <div class="transaction-card-head">
          <div>
            <h3>${title}</h3>
            <p>Kept from the old transaction menu, but placed in the right work area.</p>
          </div>
        </div>
        <div class="transaction-list">
          ${actions.map(([label, value, attr]) => attr ? `<button class="transaction-row" ${attr}="${value}"><span>${label}</span></button>` : `<button class="transaction-row" data-action="${value}"><span>${label}</span></button>`).join("")}
        </div>
      </article>
    </section>
  `;
}

function purchaseAddon(view) {
  const configs = {
    "Diamond Purchase": ["Purchase diamond stock with carat, color, clarity and selling-rate details.", "open-transaction-diamond-purchase"],
    "Diamond Purchase Return": ["Return diamond purchase stock to supplier.", "open-transaction-diamond-purchase-return"],
    "Direct Purchase": ["Record direct purchase without the regular supplier invoice flow.", "open-transaction-direct-purchase"],
    "Direct Purchase Return": ["Reverse a direct purchase entry.", "open-transaction-direct-purchase-return"],
    "DMD Stone Purchase": ["Purchase loose DMD stones using the diamond stock structure.", "open-transaction-dmd-stone-purchase"]
  };
  const [note, action] = configs[view] || ["Open purchase-related transaction.", "open-transaction-purchase"];
  return transactionLauncherPage(view, note, [["Open Related Entry", action], ["Go To Purchase Invoice", "Purchase Invoice", "data-purchase-section"]]);
}

function salesReturn() {
  const bill = state.bills[0];
  const rows = bill?.sections.return?.length ? bill.sections.return : [normalizeBillLine({ itemName: "Returned Item", description: "From sales bill", qty: 1, gross: 4.82, stone: 0, wastage: 0, stoneCharge: 0, rate: 9020, va: 3, makingCharge: 1200, taxPct: 3 }, 0, {}, "return")];
  const totals = rows.reduce((sum, row) => sum + Number(row.amount || row.itemTotal || 0), 0);
  return `
    <section class="classic-billing-shell clean-entry-shell panel">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("New", "new-sales-bill")}
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Save", "save-current-bill")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Pick From Sales", "pick-from-sales")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Gold Rate ${money(latestRates().find((rateItem) => rateItem.type === "Gold" && rateItem.grade === "22K")?.price || 0)}</strong>
        <strong class="classic-rate small-rate">Silver Rate ${money(latestRates().find((rateItem) => rateItem.type === "Silver")?.price || 0)}</strong>
      </div>
      ${transactionHeader("Return", bill, { headerClass: "sales-return-header", partyLabel: "Customer", nameLabel: "Customer Name", preparedLabel: "Prepared By", staffSelect: true })}
      ${classicTransactionTable("sales-return", returnEntryColumns(), returnEntryRow(defaultEntryLine("return")), returnColumns(), rows.map(returnRow))}
      ${returnTotals(totals)}
    </section>
  `;
}

function purchaseEntry() {
  const bill = purchaseBill();
  const rows = purchaseRows();
  const totals = purchaseFinancials(rows);
  return `
    <section class="classic-billing-shell clean-entry-shell panel purchase-entry-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Save F9", "save-current-bill")}
        ${toolbarButton("Delete Row", "void-bill")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Gold Rate ${money(latestRates().find((rateItem) => rateItem.type === "Gold" && rateItem.grade === "22K")?.price || 0)}</strong>
        <strong class="classic-rate small-rate">Silver Rate ${money(latestRates().find((rateItem) => rateItem.type === "Silver")?.price || 0)}</strong>
      </div>
      ${purchaseInvoiceHeader(bill)}
      ${classicTransactionTable("purchase-entry", purchaseEntryColumns(), purchaseEntryRow(defaultEntryLine("purchase")), purchaseColumns(), rows.map(purchaseRow))}
      ${classicTotalStrip(bill, "Purchase")}
      ${purchaseTotals(totals, true)}
    </section>
  `;
}

function purchaseReturn() {
  const bill = purchaseBill();
  const rows = purchaseRows();
  const totals = purchaseFinancials(rows);
  return `
    <section class="classic-billing-shell clean-entry-shell panel purchase-entry-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save F9", "save-current-bill")}
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Delete Row", "void-bill")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Gold Rate ${money(latestRates().find((rateItem) => rateItem.type === "Gold" && rateItem.grade === "22K")?.price || 0)}</strong>
      </div>
      ${purchaseReturnHeader(bill)}
      ${classicTransactionTable("purchase-return", purchaseReturnEntryColumns(), purchaseReturnEntryRow(defaultEntryLine("purchase")), purchaseReturnColumns(), rows.map(purchaseReturnRow))}
      ${purchaseReturnTotals(totals)}
    </section>
  `;
}

function diamondPurchase() {
  state.diamondPurchases ||= [normalizeDiamondPurchaseBill()];
  state.diamondPurchases[0] = normalizeDiamondPurchaseBill(state.diamondPurchases[0]);
  const bill = state.diamondPurchases[0];
  const totals = diamondPurchaseFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel purchase-entry-shell diamond-purchase-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save F9", "save-current-bill")}
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Barcode", "open-stock")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Gold Rate ${money(activeGoldRate())}</strong>
      </div>
      ${diamondPurchaseHeader(bill)}
      <div class="dmd-detail-tabs" role="tablist"><button type="button" role="tab" data-dmd-tab="gold" aria-selected="true">Gold details</button><button type="button" role="tab" data-dmd-tab="diamond" aria-selected="false">Diamond details</button></div>
      ${classicTransactionTable("diamond-purchase-ornament", dmdWholesaleEntryColumns(), dmdWholesaleEntryRow(defaultDmdWholesaleLine()), dmdReturnOpColumns(), bill.ornamentLines.map(diamondPurchaseOrnamentRow))}
      ${classicTransactionTable("diamond-purchase-stone", dmdStoneEntryColumns(), dmdStoneEntryRow(defaultDmdStoneLine()), dmdStoneColumns(), bill.diamondLines.map(diamondPurchaseStoneRow))}
      ${diamondPurchaseTotals(totals)}
    </section>
  `;
}

function diamondPurchaseReturn() {
  state.diamondPurchaseReturns ||= [normalizeDiamondPurchaseReturnBill()];
  state.diamondPurchaseReturns[0] = normalizeDiamondPurchaseReturnBill(state.diamondPurchaseReturns[0]);
  const bill = state.diamondPurchaseReturns[0];
  const totals = diamondPurchaseReturnFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel purchase-entry-shell diamond-purchase-shell diamond-purchase-return-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save F9", "save-current-bill")}
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Gold Rate ${money(activeGoldRate())}</strong>
      </div>
      ${diamondPurchaseReturnHeader(bill)}
      <div class="dmd-detail-tabs" role="tablist"><button type="button" role="tab" data-dmd-tab="gold" aria-selected="true">Gold details</button><button type="button" role="tab" data-dmd-tab="diamond" aria-selected="false">Diamond details</button></div>
      ${classicTransactionTable("diamond-purchase-return-ornament", diamondPurchaseReturnEntryColumns(), diamondPurchaseReturnEntryRow(defaultDiamondPurchaseReturnLine()), diamondPurchaseReturnColumns(), bill.ornamentLines.map(diamondPurchaseReturnOrnamentRow))}
      ${classicTransactionTable("diamond-purchase-return-stone", dmdStoneEntryColumns(), dmdStoneEntryRow(defaultDmdStoneLine()), dmdStoneColumns(), bill.diamondLines.map(diamondPurchaseReturnStoneRow))}
      ${diamondPurchaseReturnTotals(totals)}
    </section>
  `;
}

function dmdStonePurchase() {
  state.dmdStonePurchases ||= [normalizeDmdStonePurchaseBill()];
  state.dmdStonePurchases[0] = normalizeDmdStonePurchaseBill(state.dmdStonePurchases[0]);
  const bill = state.dmdStonePurchases[0];
  const totals = dmdStonePurchaseFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel dmd-stone-purchase-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Save F9", "save-dmd-stone-purchase")}
        ${toolbarButton("Edit", "edit-dmd-stone-purchase")}
        ${toolbarButton("Print", "print-dmd-stone-purchase")}
        ${toolbarButton("Barcode", "barcode-dmd-stone-purchase")}
        ${toolbarButton("Delete", "delete-dmd-stone-purchase")}
        ${toolbarButton("Close", "close-purchase")}
        <span class="toolbar-spacer"></span>
        <label class="rate-chip"><span>Gold Rate</span><input value="${moneyValue(activeGoldRate())}" readonly /></label>
      </div>
      ${dmdStonePurchaseHeader(bill)}
      ${classicTransactionTable("dmd-stone-purchase", dmdStonePurchaseEntryColumns(), dmdStonePurchaseEntryRow(defaultDmdStoneLine()), dmdStonePurchaseColumns(), bill.lines.map(dmdStonePurchaseRow))}
      ${dmdStonePurchaseTotals(totals)}
    </section>
  `;
}

function directPurchase() {
  state.directPurchases ||= [normalizeDirectPurchaseBill()];
  state.directPurchases[0] = normalizeDirectPurchaseBill(state.directPurchases[0]);
  const bill = state.directPurchases[0];
  const totals = directPurchaseFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel purchase-entry-shell direct-purchase-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Save F9", "save-current-bill")}
        ${toolbarButton("Delete Row", "void-bill")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Gold Rate ${money(activeGoldRate())}</strong>
        <strong class="classic-rate small-rate">Silver Rate ${money(latestRates().find((rateItem) => rateItem.type === "Silver")?.price || 0)}</strong>
      </div>
      ${directPurchaseHeader(bill)}
      ${classicTransactionTable("direct-purchase", directPurchaseEntryColumns(), directPurchaseEntryRow(defaultDirectPurchaseLine()), directPurchaseColumns(), bill.lines.map(directPurchaseRow))}
      ${directPurchaseTotals(totals)}
    </section>
  `;
}

function directPurchaseReturn() {
  state.directPurchaseReturns ||= [normalizeDirectPurchaseReturnBill()];
  state.directPurchaseReturns[0] = normalizeDirectPurchaseReturnBill(state.directPurchaseReturns[0]);
  const bill = state.directPurchaseReturns[0];
  const totals = directPurchaseFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel purchase-entry-shell direct-purchase-shell direct-purchase-return-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Save F9", "save-current-bill")}
        ${toolbarButton("Delete Row", "void-bill")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Gold Rate ${money(activeGoldRate())}</strong>
        <strong class="classic-rate small-rate">Silver Rate ${money(latestRates().find((rateItem) => rateItem.type === "Silver")?.price || 0)}</strong>
      </div>
      ${directPurchaseHeader(bill, { isReturn: true })}
      ${classicTransactionTable("direct-purchase-return", directPurchaseEntryColumns(), directPurchaseEntryRow(defaultDirectPurchaseLine()), directPurchaseReturnColumns(), bill.lines.map(directPurchaseReturnRow))}
      ${directPurchaseTotals(totals)}
    </section>
  `;
}

function todayBills() {
  const today = new Date().toLocaleDateString("en-GB");
  return state.bills.filter((bill) => sameDate(bill.date, today));
}

function sameDate(left, right) {
  return String(left || "").replaceAll("-", "/") === String(right || "").replaceAll("-", "/");
}

function billingSections(bill) {
  return {
    Sales: {
      rows: bill?.sections.sales || [],
      entryColumns: salesEntryColumns(),
      entryMapper: salesEntryRow,
      columns: salesColumns(),
      mapper: salesRow,
      note: "New ornaments, diamond sales and normal invoice items."
    },
    Exchange: {
      rows: bill?.sections.exchange || [],
      entryColumns: exchangeEntryColumns(),
      entryMapper: exchangeEntryRow,
      columns: exchangeColumns(),
      mapper: exchangeRow,
      note: "Old gold, purchase weight and exchange value entries."
    },
    Return: {
      rows: bill?.sections.return || [],
      entryColumns: returnEntryColumns(),
      entryMapper: returnEntryRow,
      columns: returnColumns(),
      mapper: returnRow,
      note: "Sales return items and refund or adjustment value."
    }
  };
}

function billFinancials(bill) {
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

function applyBillFinancials(bill) {
  if (!bill) return billFinancials();
  const financials = billFinancials(bill);
  bill.adjustments = {
    ...bill.adjustments,
    salesReturn: financials.returnTotal,
    exchange: financials.exchangeTotal,
    totalAdjustments: financials.totalAdjustments
  };
  bill.totals = {
    ...bill.totals,
    salesTotal: financials.salesTotal,
    discountTotal: financials.discountTotal,
    taxTotal: financials.taxTotal,
    invoiceTotal: financials.invoiceTotal,
    cashReceived: financials.cashReceived,
    balance: financials.balance,
    refundAmount: financials.refundAmount
  };
  bill.amount = financials.invoiceTotal;
  bill.balance = financials.balance;
  bill.taxAmount = financials.taxTotal;
  return financials;
}

function complimentaryModule() {
  const items = ["Complimentary Item Purchase", "Complimentary Item Issue"];
  if (!items.includes(complimentaryView)) complimentaryView = items[0];
  return `
    ${moduleSwitcher("Work Orders", WORK_ORDER_ITEMS, "Complimentary Item", "data-work-section")}
    ${moduleSwitcher("Complimentary Item", items, complimentaryView, "data-complimentary-section")}
    ${complimentaryView === "Complimentary Item Issue" ? complimentaryIssueScreen() : complimentaryPurchaseScreen()}
    ${complimentaryStockPanel()}
    ${complimentaryRegisterPanel()}
  `;
}

function complimentaryStockPanel() {
  rebuildComplimentaryStock();
  const rows = (state.complimentaryStock || []).map((item) => [
    item.itemId || "-",
    item.itemName,
    item.unit,
    numericValue(item.purchased, 2),
    numericValue(item.issued, 2),
    numericValue(item.balance, 2)
  ]);
  return `
    <section class="panel complimentary-register-panel">
      <div class="panel-head"><h2>Complimentary Stock Balance</h2></div>
      ${table(["Item ID", "Item Name", "Unit", "Purchased", "Issued", "Balance"], rows.length ? rows : [["-", "No complimentary stock yet", "-", "0", "0", "0"]])}
    </section>
  `;
}

function complimentaryRegisterPanel() {
  const isPurchase = complimentaryView === "Complimentary Item Purchase";
  const records = isPurchase ? (state.complimentaryPurchases || []) : (state.complimentaryIssues || []);
  const columns = isPurchase
    ? ["Entry No", "Date", "Party", "Bill Amount", "Invoice Total", "Prepared By", "Load"]
    : ["Entry No", "Date", "Issue Type", "Invoice No", "Prepared By", "Load"];
  const rows = records.map((record) => {
    if (isPurchase) {
      const financials = complimentaryPurchaseFinancials(record);
      return [
        record.entryNo,
        record.date,
        record.partyName || "-",
        moneyValue(financials.billAmount),
        moneyValue(financials.invoiceTotal),
        record.preparedBy || "-",
        `<button class="text-button" data-action="load-complimentary-purchase" data-record-id="${record.id}">Load</button>`
      ];
    }
    return [
      record.entryNo,
      record.date,
      record.issueType || "-",
      record.invoiceNo || "-",
      record.preparedBy || "-",
      `<button class="text-button" data-action="load-complimentary-issue" data-record-id="${record.id}">Load</button>`
    ];
  });
  return `
    <section class="panel complimentary-register-panel">
      <div class="panel-head"><h2>${isPurchase ? "Saved Purchases" : "Saved Issues"}</h2></div>
      ${table(columns, rows.length ? rows : (isPurchase ? [["No purchase entries saved yet", "-", "-", "-", "-", "-", "-"]] : [["No issue entries saved yet", "-", "-", "-", "-", "-"]]))}
    </section>
  `;
}

