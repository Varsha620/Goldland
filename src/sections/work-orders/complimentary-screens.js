function complimentaryPurchaseScreen() {
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft || defaultComplimentaryPurchase());
  const record = complimentaryPurchaseDraft;
  const financials = complimentaryPurchaseFinancials(record);
  return `
    <section class="classic-billing-shell clean-entry-shell complimentary-shell">
      <div class="complimentary-window-title">Complimentary Item Purchase</div>
      ${complimentaryToolbar("purchase")}
      <div class="complimentary-header">
        <div class="classic-fields left">
          <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-complimentary-purchase-field="entryNo" value="${escapeHtml(record.entryNo)}" /><input data-complimentary-purchase-field="refNo" value="${escapeHtml(record.refNo)}" /></span></label>
          <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input data-complimentary-purchase-field="date" value="${escapeHtml(record.date)}" /><input data-complimentary-purchase-field="time" value="${escapeHtml(record.time)}" /></span></label>
          <label class="classic-field"><span>Mode</span>${plainSelect("mode", record.mode, ["Credit", "Cash", "Bank"], "data-complimentary-purchase-field")}</label>
        </div>
        <div class="classic-fields right">
          <label class="classic-field split-field"><span>Party Name</span><span class="field-pair staff-pair"><input class="classic-code" data-complimentary-purchase-field="partyId" value="${escapeHtml(record.partyId)}" />${complimentaryPartyDropdown("partyName", record.partyName, "data-complimentary-purchase-field", "Supplier")}</span></label>
          <label class="classic-field"><span>Address</span><input data-complimentary-purchase-field="address" value="${escapeHtml(record.address)}" /></label>
          <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair staff-pair"><input class="classic-code" value="${staffCodeForName(record.preparedBy)}" readonly />${employeeDropdown("preparedBy", record.preparedBy, "data-complimentary-purchase-field")}</span></label>
        </div>
      </div>
      ${complimentaryPurchaseTable(record)}
      <div class="complimentary-bottom">
        <div></div>
        <div class="classic-totals compact">
          <label><span>Bill Amount</span><output data-comp-purchase-output="billAmount">${moneyValue(financials.billAmount)}</output></label>
          <label><span>Addition</span><input data-complimentary-purchase-field="addition" inputmode="decimal" value="${moneyValue(financials.addition)}" /></label>
          <label><span>Discount</span><input data-complimentary-purchase-field="discount" inputmode="decimal" value="${moneyValue(financials.discount)}" /></label>
          <label><span>Invoice Total</span><output class="highlight-total" data-comp-purchase-output="invoiceTotal">${moneyValue(financials.invoiceTotal)}</output></label>
        </div>
      </div>
    </section>
  `;
}

function complimentaryIssueScreen() {
  complimentaryIssueDraft = normalizeComplimentaryIssue(complimentaryIssueDraft || defaultComplimentaryIssue());
  const record = complimentaryIssueDraft;
  return `
    <section class="classic-billing-shell clean-entry-shell complimentary-shell">
      <div class="complimentary-window-title">Complimentary Item Issue</div>
      ${complimentaryToolbar("issue")}
      <div class="complimentary-header">
        <div class="classic-fields left">
          <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-complimentary-issue-field="entryNo" value="${escapeHtml(record.entryNo)}" /><input data-complimentary-issue-field="refNo" value="${escapeHtml(record.refNo)}" /></span></label>
          <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input data-complimentary-issue-field="date" value="${escapeHtml(record.date)}" /><input data-complimentary-issue-field="time" value="${escapeHtml(record.time)}" /></span></label>
          <label class="classic-field"><span>Issue Type</span>${plainSelect("issueType", record.issueType, ["Sales / Issue", "Gift Issue", "Customer Scheme", "Promotion", "Damaged Replacement"], "data-complimentary-issue-field")}</label>
          <label class="classic-field"><span>Invoice No</span><input data-complimentary-issue-field="invoiceNo" value="${escapeHtml(record.invoiceNo)}" /></label>
        </div>
        <div class="classic-fields right">
          <label class="classic-field split-field"><span>Prepared</span><span class="field-pair staff-pair"><input class="classic-code" value="${staffCodeForName(record.preparedBy)}" readonly />${employeeDropdown("preparedBy", record.preparedBy, "data-complimentary-issue-field")}</span></label>
          <label class="classic-field tall-field"><span>Remarks</span><textarea data-complimentary-issue-field="remarks">${escapeHtml(record.remarks)}</textarea></label>
        </div>
      </div>
      ${complimentaryIssueTable(record)}
    </section>
  `;
}

function complimentaryToolbar(type) {
  const prefix = type === "purchase" ? "complimentary-purchase" : "complimentary-issue";
  const labels = type === "purchase"
    ? ["Refresh", "Save", "Edit", "Delete", "Print", "Add Row", "Insert Row", "Delete Row", "Del All Rows", "Close"]
    : ["Save", "Edit", "Delete", "Refresh", "Print", "Add Row", "Insert Row", "Delete Row", "Del All Rows", "Close"];
  const actionByLabel = {
    Refresh: `refresh-${prefix}`,
    Save: `save-${prefix}`,
    Edit: `edit-${prefix}`,
    Delete: `delete-${prefix}`,
    Print: `print-${prefix}`,
    "Add Row": `add-${prefix}-row`,
    "Insert Row": `insert-${prefix}-row`,
    "Delete Row": `delete-selected-${prefix}-row`,
    "Del All Rows": `delete-all-${prefix}-rows`,
    Close: "close-complimentary"
  };
  return `<div class="classic-toolbar complimentary-toolbar">${labels.map((label) => toolbarButton(label, actionByLabel[label])).join("")}</div>`;
}

function complimentaryPurchaseTable(record) {
  const lines = record.lines?.length ? record.lines : [defaultComplimentaryPurchaseLine()];
  return `
    <section class="complimentary-table-panel">
      <div class="complimentary-table-wrap">
        <table class="complimentary-table">
          <thead><tr><th>Sl</th><th>ID</th><th>Item Name</th><th>Quantity</th><th>Unit</th><th>FOC</th><th>Price</th><th>Total</th></tr></thead>
          <tbody>${lines.map((line, index) => complimentaryPurchaseRow(line, index)).join("")}</tbody>
        </table>
      </div>
    </section>
  `;
}

function complimentaryPurchaseRow(line, index) {
  const item = normalizeComplimentaryPurchaseLine(line);
  const selected = index === complimentaryPurchaseSelectedRow ? " selected" : "";
  return `
    <tr class="complimentary-row${selected}" data-complimentary-purchase-row="${index}">
      <td>${index + 1}</td>
      <td><input class="grid-input" data-complimentary-purchase-line-field="itemId" data-index="${index}" value="${escapeHtml(item.itemId)}" /></td>
      <td>${complimentaryItemDropdown(index, item.itemName, "purchase")}</td>
      <td><input class="grid-input numeric" inputmode="decimal" data-complimentary-purchase-line-field="quantity" data-index="${index}" value="${moneyValue(item.quantity)}" /></td>
      <td>${complimentaryLineSelect("unit", item.unit, complimentaryUnitOptions(), "purchase", index)}</td>
      <td><input class="grid-input numeric" inputmode="decimal" data-complimentary-purchase-line-field="foc" data-index="${index}" value="${moneyValue(item.foc)}" /></td>
      <td><input class="grid-input numeric" inputmode="decimal" data-complimentary-purchase-line-field="price" data-index="${index}" value="${moneyValue(item.price)}" /></td>
      <td><output class="grid-output auto-field" data-comp-purchase-row-total="${index}">${moneyValue(item.total)}</output></td>
    </tr>
  `;
}

function complimentaryIssueTable(record) {
  const lines = record.lines?.length ? record.lines : [defaultComplimentaryIssueLine()];
  return `
    <section class="complimentary-table-panel">
      <div class="complimentary-table-wrap">
        <table class="complimentary-table issue">
          <thead><tr><th>Sl</th><th>Item ID</th><th>Item Name</th><th>Quantity</th><th>Unit</th></tr></thead>
          <tbody>${lines.map((line, index) => complimentaryIssueRow(line, index)).join("")}</tbody>
        </table>
      </div>
    </section>
  `;
}

function complimentaryIssueRow(line, index) {
  const item = normalizeComplimentaryIssueLine(line);
  const selected = index === complimentaryIssueSelectedRow ? " selected" : "";
  return `
    <tr class="complimentary-row${selected}" data-complimentary-issue-row="${index}">
      <td>${index + 1}</td>
      <td><input class="grid-input" data-complimentary-issue-line-field="itemId" data-index="${index}" value="${escapeHtml(item.itemId)}" /></td>
      <td>${complimentaryItemDropdown(index, item.itemName, "issue")}</td>
      <td><input class="grid-input numeric" inputmode="decimal" data-complimentary-issue-line-field="quantity" data-index="${index}" value="${moneyValue(item.quantity)}" /></td>
      <td>${complimentaryLineSelect("unit", item.unit, complimentaryUnitOptions(), "issue", index)}</td>
    </tr>
  `;
}

function transactions() {
  const groups = [
    {
      title: "Sales",
      note: "Customer-facing billing actions.",
      primary: "Sales Invoice",
      actions: [
        ["Sales Invoice", "Ctrl+F2", "open-bill"],
        ["Sales Return", "Ctrl+F3", "set-billing-return"],
        ["DMD Return/DMD OP", "", "open-transaction-dmd-return"],
        ["DMD Sales WholeSales", "", "open-transaction-dmd-wholesale"]
      ]
    },
    {
      title: "Purchase",
      note: "Supplier and old-gold purchase flows.",
      primary: "Purchase Invoice",
      actions: [
        ["Purchase Invoice", "Ctrl+F5", "set-billing-exchange"],
        ["Purchase Return", "Ctrl+F6", "open-transaction-purchase-return"],
        ["Diamond Purchase", "Ctrl+D", "open-transaction-diamond-purchase"],
        ["Diamond Purchase Return", "", "open-transaction-diamond-purchase-return"],
        ["Direct Purchase", "", "open-transaction-direct-purchase"],
        ["Direct Purchase Return", "", "open-transaction-direct-purchase-return"],
        ["DMD Stone Purchase", "", "open-transaction-dmd-stone-purchase"]
      ]
    },
    {
      title: "Sales Order",
      note: "Advance and order tracking.",
      primary: "New Order",
      actions: [
        ["New Order", "", "open-transaction-new-order"],
        ["Additional Order Advance", "", "open-transaction-order-advance"],
        ["Order Advance Cash Refund", "", "open-transaction-order-refund"]
      ]
    },
    {
      title: "Stock Entry",
      note: "Barcode, opening stock and manual adjustment.",
      primary: "Barcode Entry",
      actions: [
        ["Barcode Entry", "Ctrl+F4", "open-stock"],
        ["Stock Adjustments", "", "open-stock-adjustment"],
        ["Opening Stock Account Entry", "", "open-opening-stock"]
      ]
    },
    {
      title: "Smith Transfers",
      note: "Smith issue, return and cash-for-weight entries.",
      primary: "Smith",
      actions: [
        ["Smith", "Ctrl+S", "open-work-smith"],
        ["Cash for Weight Smith", "", "open-work-cash-smith"]
      ]
    },
    {
      title: "Jeweller Transfers",
      note: "Jeweller transfer and cash-for-weight entries.",
      primary: "Jeweller",
      actions: [
        ["Jeweller", "Alt+J", "open-work-jeweller"],
        ["Cash for Weight Jeweller", "", "open-work-cash-jeweller"]
      ]
    },
    {
      title: "Stock Transfers",
      note: "Internal item movement.",
      primary: "Item Transfer",
      actions: [
        ["Item Transfer", "", "open-work-transfer"]
      ]
    },
    {
      title: "Work / Refining",
      note: "Issue, return and close job-work items.",
      primary: "Refining Issue",
      actions: [
        ["Refining Issue", "", "open-work-refiner"],
        ["Refining Return", "", "open-work-refiner"],
        ["Sample Issue", "", "open-work-sample"],
        ["Sample Return", "", "open-work-sample"],
        ["Polishing", "", "open-work-polishing"],
        ["New Service / Job", "", "open-service-new"],
        ["Close Service / Job", "", "open-service-close"]
      ]
    },
    {
      title: "Gold & Complimentary",
      note: "Non-sale movement that still affects stock/accounts.",
      primary: "Gold Deposit / Withdrawal",
      actions: [
        ["Gold Deposit / Withdrawal", "", "open-transaction-gold-deposit"],
        ["Complimentary Item Purchase", "", "open-transaction-complimentary-purchase"],
        ["Complimentary Item Sales / Issue", "", "open-transaction-complimentary-sales"]
      ]
    },
    {
      title: "Accounts & Vouchers",
      note: "Cash, bank, bill-wise collection and custom vouchers.",
      primary: "Cash Receipt",
      actions: [
        ["Bill Wise Collection", "Alt+C", "open-billwise-collection"],
        ["Bill Wise Payment", "Alt+P", "open-billwise-payment"],
        ["Discount in Debit Note", "", "open-billwise-debit"],
        ["Discount in Credit Note", "", "open-billwise-credit"],
        ["Custom Voucher", "", "open-custom-voucher"],
        ["Cash Receipt", "Ctrl+R", "open-account"],
        ["Cash Payment", "Ctrl+P", "open-account"],
        ["Bank Deposit", "", "open-account"],
        ["Bank Withdrawals", "", "open-account"],
        ["Journal Voucher", "Ctrl+J", "open-account"],
        ["Direct Entry", "", "open-account"]
      ]
    }
  ];

  return `
    <section class="panel transaction-hero">
      <div>
        <p class="eyebrow">Transactions</p>
        <h2>Clean transaction launcher</h2>
        <p>All old transaction menu items are kept, but grouped by the work staff actually do.</p>
      </div>
      <div class="transaction-quick">
        <button class="primary" data-action="open-bill">Sales Invoice</button>
        <button class="secondary" data-action="set-billing-exchange">Purchase / Exchange</button>
        <button class="secondary" data-action="open-stock">Barcode Entry</button>
      </div>
    </section>
    <section class="transaction-grid">
      ${groups.map(transactionGroup).join("")}
    </section>
  `;
}

function transactionGroup(group) {
  return `
    <article class="transaction-card">
      <div class="transaction-card-head">
        <div>
          <h3>${group.title}</h3>
          <p>${group.note}</p>
        </div>
        <button class="text-button" data-action="${group.actions[0][2]}">${group.primary}</button>
      </div>
      <div class="transaction-list">
        ${group.actions.map(([label, shortcut, action]) => `
          <button class="transaction-row" data-action="${action}">
            <span>${label}</span>
            ${shortcut ? `<kbd>${shortcut}</kbd>` : ""}
          </button>
        `).join("")}
      </div>
    </article>
  `;
}

