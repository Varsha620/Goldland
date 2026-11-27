function billRow(bill) {
  const financials = billFinancials(bill);
  return [
    bill.entryNo,
    bill.billNo,
    bill.date,
    bill.staffId || "-",
    bill.staffName || "-",
    bill.customerId,
    bill.customer,
    money(financials.salesTotal),
    money(financials.exchangeTotal),
    money(financials.returnTotal),
    signedMoney(financials.invoiceTotal),
    money(financials.cashReceived),
    money(financials.balance)
  ];
}

function sumLines(rows = []) {
  return rows.reduce((sum, row) => row.inactive ? sum : sum + Number(row.amount || row.itemTotal || 0), 0);
}

function sumField(rows = [], field) {
  return rows.reduce((sum, row) => row.inactive ? sum : sum + Number(row[field] || 0), 0);
}

function invoicePreview(bill) {
  if (!bill) return `<p class="soft-note">No bill available yet.</p>`;
  const line = bill.line;
  return `
    <article class="invoice-copy" id="printableInvoice">
      <header>
        <div>
          <h2>MT GOLD LAND</h2>
          <p>M.T Plaza, Ooty Road</p>
          <p>Customer Copy</p>
        </div>
        <div>
          <strong>${bill.id}</strong>
          <span>${bill.date} ${bill.time}</span>
        </div>
      </header>
      <section class="invoice-meta">
        <span><strong>Customer</strong>${bill.customer}</span>
        <span><strong>Handled By</strong>${bill.staffName || "-"} (${bill.staffId || "-"})</span>
        <span><strong>Phone</strong>${bill.phone || "-"}</span>
        <span><strong>Address</strong>${bill.address || "-"}</span>
        <span><strong>Rate Used</strong>${bill.rateSnapshot}</span>
        <span><strong>Payment</strong>${bill.paymentMode || "Cash"}</span>
      </section>
      ${table(["Item", "Qty", "Gross", "Stone", "Wastage", "Net", "Rate", "VA%", "Making Charge", "Tax", "Amount"], [[line.itemName, line.qty, grams(line.gross), grams(line.stone), grams(line.wastage), grams(line.net), money(line.rate), line.va, money(line.makingCharge), money(line.tax), money(line.amount)]])}
      <footer>
        <div>
          <span>Discount</span>
          <strong>${money(bill.discount)}</strong>
        </div>
        <div>
          <span>Tax</span>
          <strong>${money(bill.taxAmount)}</strong>
        </div>
        <div>
          <span>Bill Amount</span>
          <strong>${money(bill.amount)}</strong>
        </div>
        <div>
          <span>Cash Received</span>
          <strong>${money(bill.paid)}</strong>
        </div>
        <div>
          <span>Balance</span>
          <strong>${money(bill.balance)}</strong>
        </div>
      </footer>
      <p class="invoice-note">Thank you. Please keep this bill for exchange, return, and service reference.</p>
    </article>
  `;
}

function metric(label, value, hint) {
  return `<article class="metric"><span>${label}</span><strong>${value}</strong><small>${hint}</small></article>`;
}

function workflow(title, body, action) {
  return `<button class="workflow" data-action="${action}"><strong>${title}</strong><span>${body}</span></button>`;
}

function reportCard(title, body, action = "export-report") {
  return `<article class="report-card"><strong>${title}</strong><span>${body}</span><button class="text-button" data-action="${action}">Open</button></article>`;
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function menuSearchItems() {
  const items = [
    { label: "Dashboard", module: "Dashboard", group: "Main Menu", target: "nav:Dashboard" },
    { label: "Schemes", module: "Schemes", group: "Main Menu", target: "nav:Schemes" },
    { label: "Reports", module: "Reports", group: "Main Menu", target: "nav:Reports" },
    ...SALES_ITEMS.map((label) => ({ label, module: "Sales", group: "Sales", target: `sales:${label}` })),
    ...PURCHASE_ITEMS.map((label) => ({ label, module: "Purchase", group: "Purchase", target: `purchase:${label}` })),
    ...STOCK_ITEMS.map((label) => ({ label, module: "Stock", group: "Stock", target: `stock:${label}` })),
    ...BARCODE_ITEMS.map((label) => ({ label, module: "Barcode", group: "Barcode", target: `barcode:${label}` })),
    ...WORK_ORDER_ITEMS.map((label) => ({ label, module: "Work Orders", group: "Work Orders", target: `work:${label}` })),
    ...ACCOUNT_ITEMS.map((label) => ({ label, module: "Accounts", group: "Accounts", target: `account:${label}` })),
    ...MANAGEMENT_ITEMS.map((label) => ({ label, module: "Management", group: "Management", target: `management:${label}` }))
  ];
  REPORT_MENU_GROUPS.forEach((group) => {
    group.items.forEach((label) => {
      items.push({ label, module: "Reports", group: group.title, target: `report:${label}` });
    });
  });
  return items;
}

function filteredMenuItems(query, limit = 8) {
  const clean = String(query || "").trim().toLowerCase();
  if (!clean) return [];
  return menuSearchItems()
    .filter((item) => `${item.label} ${item.module} ${item.group}`.toLowerCase().includes(clean))
    .slice(0, limit);
}

function globalSearchResults() {
  const matches = filteredMenuItems(globalMenuSearch, 6);
  if (globalMenuSearch.trim().length < 2 || !matches.length) return "";
  return `
    <div class="command-results">
      ${matches.map((item, index) => `
        <button type="button" class="command-result" data-menu-target="${escapeHtml(item.target)}">
          <span>${escapeHtml(item.label)}</span>
          <small>${escapeHtml(item.module)} / ${escapeHtml(item.group)}</small>
        </button>
      `).join("")}
    </div>
  `;
}

function openMenuTarget(target) {
  const [kind, ...rest] = String(target || "").split(":");
  const value = rest.join(":");
  if (!kind || !value) return;
  globalMenuSearch = "";
  if (kind === "nav") {
    active = value;
  }
  if (kind === "sales") {
    active = "Sales";
    expandedNavGroups.add("Sales");
    salesView = value;
  }
  if (kind === "purchase") {
    active = "Purchase";
    expandedNavGroups.add("Purchase");
    purchaseView = value;
  }
  if (kind === "stock") {
    active = "Stock";
    expandedNavGroups.add("Stock");
    stockView = value;
  }
  if (kind === "barcode") {
    active = "Barcode";
    expandedNavGroups.add("Barcode");
    barcodeView = value;
  }
  if (kind === "work") {
    active = "Work Orders";
    expandedNavGroups.add("Work Orders");
    workOrderView = value;
  }
  if (kind === "account") {
    active = "Accounts";
    expandedNavGroups.add("Accounts");
    accountView = value;
  }
  if (kind === "management") {
    active = "Management";
    expandedNavGroups.add("Management");
    managementView = value;
  }
  if (kind === "report") {
    selectReport(value);
  }
  render();
}

function selectReport(name) {
  if (name === "Barcode Entry") { barcodeReportUi.shown=false; barcodeReportUi.page=0; }
  active = "Reports";
  // Diamond is a navigation parent, not a standalone report. Land on its
  // first implemented child instead of falling through to the placeholder.
  selectedReport = name === "Diamond" ? "Diamond Purchase" : (name || "Day Summary");
  if (selectedReport === "Sales Profit") salesReportOptions = { ...salesReportOptions, shown: true, profitGroup: salesReportOptions.profitGroup || "item" };
  if (selectedReport === "Sales Return") salesReportOptions = { ...salesReportOptions, shown: true, returnReportOption: salesReportOptions.returnReportOption || "Sales Return Report" };
  if (selectedReport === "Exchange") salesReportOptions = { ...salesReportOptions, shown: true, exchangeReportOption: salesReportOptions.exchangeReportOption || "Register" };
  if (selectedReport === "Purchase") salesReportOptions = { ...salesReportOptions, shown: true, purchaseReportOption: salesReportOptions.purchaseReportOption || "Purchase Register" };
  if (selectedReport === "Purchase Return") salesReportOptions = { ...salesReportOptions, shown: true, purchaseReturnReportOption: salesReportOptions.purchaseReturnReportOption || "Purchase Return Register" };
  if (selectedReport === "Direct Gold Purchase") salesReportOptions = { ...salesReportOptions, shown: true, directGoldPurchaseReportOption: salesReportOptions.directGoldPurchaseReportOption || "Purchase Register" };
  if (selectedReport === "Direct Gold Purchase Return") salesReportOptions = { ...salesReportOptions, shown: true, directGoldPurchaseReturnReportOption: salesReportOptions.directGoldPurchaseReturnReportOption || "Purchase Return Register" };
  if (selectedReport === "Diamond Purchase") salesReportOptions = { ...salesReportOptions, shown: true, diamondPurchaseReportOption: salesReportOptions.diamondPurchaseReportOption || "Purchase Register" };
  if (selectedReport === "Diamond Sales") salesReportOptions = { ...salesReportOptions, shown: true, diamondSalesMode: salesReportOptions.diamondSalesMode || "detailed" };
  if (selectedReport === "Stock Adjustment") salesReportOptions = { ...salesReportOptions, shown: true };
  if (selectedReport === "Smith Transfer") salesReportOptions = { ...salesReportOptions, shown: true };
  recentReportItems = [selectedReport, ...recentReportItems.filter((item) => item !== selectedReport)].slice(0, 5);
}

function openReportBillDetail(row) {
  const billId = row.dataset.reportBillId || "";
  const entryNo = row.dataset.reportEntryNo || "";
  const billNo = row.dataset.reportBillNo || "";
  const section = row.dataset.reportSection || "";
  const target = row.dataset.reportTarget || "";
  const storage = row.dataset.reportStorage || "bills";
  const view = row.dataset.reportView || "Purchase Invoice";
  if (target === "discount-coupon-master") {
    const coupon = (state.miscellaneous?.discountCoupons || []).find((item) => item.id === billId || item.couponNo === entryNo || item.couponNo === billId);
    if (!coupon) { toast("Discount voucher record not found."); return; }
    active = "Management";
    expandedNavGroups.add("Management");
    managementView = "Miscellaneous";
    miscellaneousView = "Discount Coupon Master";
    managementSelection.miscellaneous.discountCoupons = miscRecordId(coupon);
    render();
    toast(`Opened Discount Voucher ${coupon.couponNo || coupon.id}.`);
    return;
  }
  const collection = state[storage] || state.bills || [];
  const bill = collection.find((item) => {
    return (billId && item.id === billId)
      || (entryNo && item.entryNo === entryNo)
      || (billNo && item.billNo === billNo)
      || (entryNo && item.id === entryNo);
  });
  if (!bill) {
    toast("Detailed bill not found for this report row.");
    return;
  }
  if (target === "stock-adjustment") {
    active = "Stock";
    expandedNavGroups.add("Stock");
    stockView = "Stock Adjustments";
    stockAdjustmentDraft = normalizeStockAdjustment(bill);
    render();
    toast(`Opened Stock Adjustment ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "smith-transfer") {
    active = "Work Orders";
    expandedNavGroups.add("Work Orders");
    workOrderView = "Smith";
    smithWorkView = "Smith";
    smithWorkDraft = normalizeSmithWorkOrder(bill);
    render();
    toast(`Opened Smith Transfer ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "jeweller-transfer") {
    active = "Work Orders";
    expandedNavGroups.add("Work Orders");
    workOrderView = "Jeweller";
    jewellerWorkDraft = normalizeJewellerWorkOrder(bill);
    render();
    toast(`Opened Jeweller Transfer ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "item-transfer") {
    active = "Stock";
    expandedNavGroups.add("Stock");
    stockView = "Item Transfer";
    itemTransferDraft = normalizeItemTransfer(bill);
    render();
    toast(`Opened Item Transfer ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "sales-order") {
    state.salesOrders = [bill, ...(state.salesOrders || []).filter((item) => item !== bill)];
    active = "Sales";
    expandedNavGroups.add("Sales");
    salesView = "Sales Order";
    render();
    toast(`Opened Order Entry ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "order-advance") {
    state.orderAdvances = [bill, ...(state.orderAdvances || []).filter((item) => item !== bill)];
    orderAdvanceDraft = { ...normalizeOrderAdvanceRecord(bill, "advance"), pickOrder: bill.orderEntryNo || bill.orderRefNo || "" };
    active = "Sales";
    expandedNavGroups.add("Sales");
    salesView = "Additional Order Advance";
    render();
    toast(`Opened Additional Order Advance ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "order-advance-refund") {
    state.orderAdvanceRefunds = [bill, ...(state.orderAdvanceRefunds || []).filter((item) => item !== bill)];
    orderAdvanceRefundDraft = { ...normalizeOrderAdvanceRecord(bill, "refund"), pickOrder: bill.orderEntryNo || bill.orderRefNo || "" };
    active = "Sales";
    expandedNavGroups.add("Sales");
    salesView = "Order Advance Refund";
    render();
    toast(`Opened Order Advance Refund ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "complimentary-purchase") {
    active = "Work Orders";
    expandedNavGroups.add("Work Orders");
    workOrderView = "Complimentary Item";
    complimentaryView = "Complimentary Item Purchase";
    complimentaryPurchaseDraft = normalizeComplimentaryPurchase(structuredClone(bill));
    complimentaryPurchaseSelectedRow = 0;
    render();
    toast(`Opened Complimentary Item Purchase ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "complimentary-issue") {
    active = "Work Orders";
    expandedNavGroups.add("Work Orders");
    workOrderView = "Complimentary Item";
    complimentaryView = "Complimentary Item Issue";
    complimentaryIssueDraft = normalizeComplimentaryIssue(structuredClone(bill));
    complimentaryIssueSelectedRow = 0;
    render();
    toast(`Opened Complimentary Gift Issue ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "gold-deposit-entry") {
    active = "Stock";
    expandedNavGroups.add("Stock");
    if (storage === "goldWithdrawals") { stockView = "Gold Withdrawal"; goldWithdrawalDraft = normalizeGoldDeposit(bill, "Withdrawal"); }
    else { stockView = "Gold Deposit"; goldDepositDraft = normalizeGoldDeposit(bill, "Deposit"); }
    render();
    toast(`Opened ${view} ${bill.entryNo || bill.id}.`);
    return;
  }
  if (target === "refinery") {
    active = "Work Orders";
    expandedNavGroups.add("Work Orders");
    workOrderView = "Refining";
    refineryView = view;
    if (storage === "refineryIssues") refineryIssueDraft = normalizeRefineryIssue(bill);
    if (storage === "refineryReturns") refineryReturnDraft = normalizeRefineryReturn(bill);
    if (storage === "refineryFinalReturns") refineryFinalDraft = normalizeRefineryFinalReturn(bill);
    if (storage === "meltingIssues") meltingIssueDraft = normalizeMeltingIssue(bill);
    if (storage === "meltingReturns") meltingReturnDraft = normalizeMeltingReturn(bill);
    render();
    toast(`Opened ${view} ${bill.entryNo || bill.id}.`);
    return;
  }
  if (storage === "bills") state.bills = [bill, ...(state.bills || []).filter((item) => item !== bill)];
  else state[storage] = [bill, ...collection.filter((item) => item !== bill)];
  if (target === "purchase") {
    active = "Purchase";
    expandedNavGroups.add("Purchase");
    purchaseView = view;
    render();
    toast(`Opened Purchase Invoice ${bill.entryNo || bill.billNo || bill.id}.`);
    return;
  }
  active = "Sales";
  expandedNavGroups.add("Sales");
  salesView = view && view !== "Purchase Invoice" ? view : section === "return" || ((bill.sections?.return || []).length && !(bill.sections?.sales || []).length) ? "Sales Return" : "Sales Invoice";
  render();
  toast(`Opened ${salesView} ${bill.entryNo || bill.billNo || bill.id}.`);
}

function field(label, value) {
  return `<label><span>${label}</span><input value="${value}" /></label>`;
}

function table(headers, rows) {
  return `
    <div class="table-wrap">
      <table>
        <thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>
  `;
}

function tableWithRowAttrs(headers, rowSpecs) {
  return `
    <div class="table-wrap">
      <table>
        <thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
        <tbody>${rowSpecs.map((row) => `<tr ${row.attrs || ""}>${row.cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>
  `;
}

function rateTimeline() {
  return `<div class="timeline">${state.rates.slice().reverse().map((r) => `<article><time>${r.time}</time><div><strong>${r.type} ${r.grade} ${money(r.price)}</strong><span>${r.reason} by ${r.user}</span></div></article>`).join("")}</div>`;
}

function openModal(title, description, body, submitText, handlerName) {
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop">
      <form class="modal" data-form="${handlerName}">
        <div class="modal-titlebar">
          <div>
            <p class="eyebrow">Goldland master window</p>
            <h2>${title}</h2>
            <p>${description}</p>
          </div>
          <button type="button" class="icon-close" data-action="close-modal">x</button>
        </div>
        <div class="form-grid">${body}</div>
        <footer>
          <button type="button" class="secondary" data-action="close-modal">Cancel</button>
          <button class="primary">${submitText}</button>
        </footer>
      </form>
    </div>
  `);
  document.querySelector(`[data-form="${handlerName}"]`).addEventListener("submit", formHandlers[handlerName]);
  document.querySelectorAll("[data-action='close-modal']").forEach((button) => button.addEventListener("click", closeModal));
  if (handlerName === "bill") setupBillModal();
}

function input(name, label, value = "", type = "text", extra = "") {
  return `<label><span>${label}</span><input name="${name}" type="${type}" value="${value}" ${extra} /></label>`;
}

function select(name, label, options, selectedValue = "") {
  return `<label><span>${label}</span><select name="${name}">${options.map((option) => `<option ${String(option) === String(selectedValue) ? "selected" : ""}>${option}</option>`).join("")}</select></label>`;
}

