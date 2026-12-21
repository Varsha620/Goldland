function accountActionPage(view) {
  const billwiseType = billwiseTypeFromView(view);
  if (billwiseType) return billwiseTransactionScreen(billwiseType);
  if (view === "Cash Receipt") return cashVoucherScreen("receipt");
  if (view === "Cash Payment") return cashVoucherScreen("payment");
  if (view === "Bank Deposit") return bankTransactionScreen("deposit");
  if (view === "Bank Withdrawal") return bankTransactionScreen("withdrawal");
  if (view === "PDC Transactions") return pdcTransactionsScreen();
  if (view === "Journal Voucher") return journalVoucherScreen();
  if (view === "Direct Entry") return directEntryScreen();
  if (view === "Expense Entry") return expenseEntryScreen();
  if (view === "Custom Voucher") return customVoucherScreen();
  const configs = {
    "Cash Receipt": "Receive cash from customers or other ledgers.",
    "Cash Payment": "Record cash paid from the shop.",
    "Bank Deposit": "Move cash or receipts into bank.",
    "Bank Withdrawal": "Record bank withdrawal to cash or ledger.",
    "Journal Voucher": "Create accounting journal adjustments.",
    "PDC Transactions": "Track post-dated cheque transactions.",
    "Direct Entry": "Enter direct debit/credit ledger transactions.",
    "Expense Entry": "Post shop expenses.",
    "Bill Wise Collection": "Collect against pending bills.",
    "Bill Wise Payment": "Pay against pending purchase or ledger bills.",
    "Discount in Credit Note": "Apply discount against credit note balances.",
    "Discount in Debit Note": "Apply discount against debit note balances.",
    "Custom Voucher": "Create a custom voucher entry."
  };
  return transactionLauncherPage(view, configs[view] || "Open account transaction.", [["Open Entry Window", "open-account"], ["Back To Ledger", "Account Ledger", "data-account-section"]]);
}

function billwiseTypeFromView(view) {
  return {
    "Bill Wise Collection": "collection",
    "Bill Wise Payment": "payment",
    "Discount in Credit Note": "credit",
    "Discount in Debit Note": "debit"
  }[view] || "";
}

function billwiseViewFromType(type) {
  return {
    collection: "Bill Wise Collection",
    payment: "Bill Wise Payment",
    credit: "Discount in Credit Note",
    debit: "Discount in Debit Note"
  }[type] || "Bill Wise Collection";
}

function billwiseTitle(type) {
  return {
    collection: "Billwise Collection",
    payment: "Billwise Payment",
    credit: "CreditNote Discount",
    debit: "DebitNote Discount"
  }[type] || "Billwise Collection";
}

function billwiseDraft(type) {
  if (!billwiseDrafts[type]) {
    billwiseDrafts[type] = normalizeBillwiseTransaction(state[billwiseStorageKey(type)]?.[0] || defaultBillwiseTransaction(type), type);
  }
  return billwiseDrafts[type];
}

function billwiseTransactionScreen(type) {
  const record = billwiseDraft(type);
  const financials = billwiseFinancials(record, type);
  return `
    <section class="clean-entry-shell billwise-shell" data-billwise-type="${type}">
      ${billwiseToolbar(type)}
      ${billwiseHeader(type, record, financials)}
      <div class="billwise-table-panel">
        <div class="billwise-table-actions">
          <strong>${billwiseTitle(type)} allocation</strong>
          <button class="secondary" data-action="add-billwise-row-${type}">Add Invoice Row</button>
        </div>
        ${billwiseTable(type, record)}
      </div>
      ${billwiseBottomStrip(type, financials)}
    </section>
  `;
}

function billwiseToolbar(type) {
  const middle = type === "payment" ? toolbarButton("Discount", `open-billwise-credit`) : "";
  return `
    <div class="entry-actions body-toolbar billwise-toolbar">
      ${toolbarButton("New", `new-billwise-${type}`)}
      ${toolbarButton("Save F9", `save-billwise-${type}`)}
      ${toolbarButton("Refresh", `refresh-billwise-${type}`)}
      ${toolbarButton("Edit", `edit-billwise-${type}`)}
      ${toolbarButton("Delete", `delete-billwise-${type}`)}
      ${toolbarButton("Print", `print-billwise-${type}`)}
      ${middle}
      ${toolbarButton("Ledger", `ledger-billwise-${type}`)}
      ${toolbarButton("Close", "close-account-action")}
      <span class="toolbar-spacer"></span>
      <label class="rate-inline"><span>Gold Rate</span><input value="${activeGoldRate()}" readonly /></label>
    </div>
  `;
}

function billwiseHeader(type, record, financials) {
  const partyLabel = type === "collection" ? "Customer Name" : "Party Name";
  const amountLabel = type === "collection" ? "Collection Amount" : "Paid Amount";
  const partyValue = type === "collection" ? record.customerName : record.partyName;
  return `
    <div class="transaction-entry-header billwise-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair">${billwiseField(type, "entryNo", record.entryNo)}${billwiseField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${billwiseField(type, "date", toDateInputValue(record.date), "date")}${billwiseField(type, "time", record.time)}</span></label>
        ${billwiseLabeledField(type, type === "collection" ? "customerName" : "partyName", partyLabel, partyValue)}
        <label class="classic-field split-field amount-pair"><span>${amountLabel}</span><span class="field-pair">${billwiseAuto(type, type === "collection" ? "collectionAmount" : "paidAmount", moneyValue(type === "collection" ? financials.collectionAmount : financials.paidAmount))}${billwiseField(type, `${type === "collection" ? "collection" : "paid"}Reference`, moneyValue(record[`${type === "collection" ? "collection" : "paid"}Reference`] || 0), "number")}</span></label>
        ${type === "collection" ? `<label class="classic-field split-field"><span>Discount</span><span class="field-pair">${billwiseField(type, "discount", moneyValue(record.discount), "number")}${billwiseAuto(type, "discountAuto", moneyValue(financials.discount))}</span></label>` : ""}
      </div>
      <div class="classic-fields right">
        ${type === "collection" ? `<div class="radio-row billwise-mode"><label><input type="radio" name="billwiseMode" data-billwise-field="paymentMode" value="Cash" ${record.paymentMode === "Cash" ? "checked" : ""} />Cash</label><label><input type="radio" name="billwiseMode" data-billwise-field="paymentMode" value="Bank" ${record.paymentMode === "Bank" ? "checked" : ""} />Bank</label><button class="primary compact-action" data-action="auto-allocate-billwise-${type}">Auto Allocate</button></div>` : ""}
        ${type === "collection" || type === "payment" ? billwiseSelect(type, "costCenter", "Cost Center", miscOptions("costCenters", ["cost1"]), record.costCenter) : billwiseLabeledField(type, "discountAccount", "Discount Account", record.discountAccount)}
        ${type === "collection" ? `<label class="classic-field split-field"><span>Cash</span><span class="field-pair">${billwiseField(type, "cashCode", record.cashCode)}${billwiseSelectOnly(type, "cashAccount", ["Cash in Hand", "Scheme Cash", "Canara Bank Edak", "Federal Bank Edak", "Bank"], record.cashAccount)}</span></label>` : ""}
        ${type === "payment" ? billwiseSelect(type, "cashAccount", "Cash Account", ["Cash in Hand", "Scheme Cash", "Canara Bank Edak", "Federal Bank Edak", "Bank"], record.cashAccount) : ""}
        ${billwiseSelect(type, "preparedBy", "Prepared By", staffNameOptions(), record.preparedBy)}
        ${type !== "collection" ? billwiseSelect(type, "receivedBy", "Received By", staffNameOptions(), record.receivedBy) : ""}
      </div>
    </div>
  `;
}

function billwiseLabeledField(type, field, label, value, inputType = "text") {
  return `<label class="classic-field"><span>${label}</span>${billwiseField(type, field, value, inputType)}</label>`;
}

function billwiseField(type, field, value = "", inputType = "text") {
  return `<input data-billwise-type="${type}" data-billwise-field="${field}" type="${inputType}" value="${value ?? ""}" />`;
}

function billwiseAuto(type, field, value = "") {
  return `<input class="auto-field" data-billwise-type="${type}" data-billwise-field="${field}" value="${value ?? ""}" readonly />`;
}

function billwiseSelect(type, field, label, options, selected) {
  return `<label class="classic-field"><span>${label}</span>${billwiseSelectOnly(type, field, options, selected)}</label>`;
}

function billwiseSelectOnly(type, field, options, selected) {
  const unique = [...new Set((options || []).filter(Boolean))];
  return `<select data-billwise-type="${type}" data-billwise-field="${field}">${unique.map((option) => `<option ${option === selected ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function billwiseColumns(type) {
  if (type === "collection") return ["Sl#", "", "Invoice No", "InvoiceType", "Invoice Date", "Bill Amount", "TotalReceived", "Old/CNote", "Received", "Discount", "Balance", "Remark"];
  if (type === "payment") return ["Sl#", "", "Invoice No", "InvoiceType", "Invoice Date", "Bill Amount", "Total Paid", "DND", "Paid", "Balance", "Remark"];
  if (type === "credit") return ["Sl#", "", "Invoice No", "InvoiceType", "Invoice Date", "Bill Amount", "Paid", "Received", "Balance", "Remark"];
  return ["Sl#", "", "Invoice No", "InvoiceType", "Invoice Date", "Bill Amount", "Total Paid", "Received", "Balance", "Remark"];
}

function billwiseTable(type, record) {
  const rows = (record.lines || []).map((line, index) => normalizeBillwiseLine(line, type));
  const cells = rows.map((line, index) => `<tr>${billwiseRow(type, line, index).map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("");
  return `
    <div class="table-wrap billwise-table-wrap">
      <table class="billwise-table">
        <thead><tr>${billwiseColumns(type).map((column) => `<th>${column}</th>`).join("")}</tr></thead>
        <tbody>${cells}</tbody>
      </table>
    </div>
  `;
}

function billwiseRow(type, line, index) {
  const common = [
    String(index + 1),
    `<button class="line-delete" title="Remove row" data-action="delete-billwise-row-${type}" data-index="${index}">x</button>`,
    billwiseLineField(type, index, "invoiceNo", line.invoiceNo),
    billwiseLineField(type, index, "invoiceType", line.invoiceType),
    billwiseLineField(type, index, "invoiceDate", toDateInputValue(line.invoiceDate), "date"),
    billwiseLineField(type, index, "billAmount", moneyValue(line.billAmount), "number")
  ];
  if (type === "collection") {
    return [...common, billwiseLineField(type, index, "totalReceived", moneyValue(line.totalReceived), "number"), billwiseLineField(type, index, "oldCreditNote", moneyValue(line.oldCreditNote), "number"), billwiseLineField(type, index, "received", moneyValue(line.received), "number"), billwiseLineField(type, index, "discount", moneyValue(line.discount), "number"), billwiseLineAuto(line.balance), billwiseLineField(type, index, "remark", line.remark)];
  }
  if (type === "payment") {
    return [...common, billwiseLineField(type, index, "totalPaid", moneyValue(line.totalPaid), "number"), billwiseLineField(type, index, "dnd", moneyValue(line.dnd), "number"), billwiseLineField(type, index, "paid", moneyValue(line.paid), "number"), billwiseLineAuto(line.balance), billwiseLineField(type, index, "remark", line.remark)];
  }
  if (type === "credit") {
    return [...common, billwiseLineField(type, index, "paid", moneyValue(line.paid), "number"), billwiseLineField(type, index, "received", moneyValue(line.received), "number"), billwiseLineAuto(line.balance), billwiseLineField(type, index, "remark", line.remark)];
  }
  return [...common, billwiseLineField(type, index, "totalPaid", moneyValue(line.totalPaid), "number"), billwiseLineField(type, index, "received", moneyValue(line.received), "number"), billwiseLineAuto(line.balance), billwiseLineField(type, index, "remark", line.remark)];
}

function billwiseLineField(type, index, field, value = "", inputType = "text") {
  return `<input class="grid-input" data-billwise-type="${type}" data-billwise-line="${index}" data-billwise-line-field="${field}" type="${inputType}" value="${value ?? ""}" />`;
}

function billwiseLineAuto(value) {
  return `<input class="grid-input auto-field" value="${moneyValue(value)}" readonly />`;
}

function billwiseBottomStrip(type, financials) {
  if (type === "collection") return "";
  return `<div class="billwise-total-strip"><strong>Total Amount</strong><span>Only</span><output>${moneyValue(financials.totalAmount)}</output></div>`;
}

function bankTransactionStorageKey(type) {
  return type === "withdrawal" ? "bankWithdrawals" : "bankDeposits";
}

function bankTransactionTitle(type) {
  return type === "withdrawal" ? "Bank Payment" : "Bank Deposit";
}

function bankTransactionView(type) {
  return type === "withdrawal" ? "Bank Withdrawal" : "Bank Deposit";
}

function bankCostCenters() {
  const centers = (state?.miscellaneous?.costCenters || seed.miscellaneous?.costCenters || []).map((item) => item.name).filter(Boolean);
  return [...new Set(["cost1", ...centers])];
}

function bankStaffOptions() {
  return [...new Set([...(state?.staffs || seed.staffs || []).map((staff) => staff.name).filter(Boolean), "ABDUL SALAM AP"])];
}

function bankAccountOptions() {
  const masters = state?.accountMasters || seed.accountMasters || [];
  const bankMasters = masters
    .filter((account) => /bank/i.test(`${account.subSchedule || ""} ${account.accountName || ""}`))
    .map((account) => account.accountName)
    .filter(Boolean);
  return [...new Set(["Canara Bank Edakkara", "Federal Bank Edakkara", "NILAMBUR CO-OPERATIVE URBAN BANK", ...bankMasters])];
}

function bankAccountHeadOptions() {
  const masters = (state?.accountMasters || seed.accountMasters || []).map((account) => ({
    id: account.accountId || "",
    name: account.accountName || ""
  }));
  const ledgers = (state?.accounts || seed.accounts || []).map((account) => ({
    id: account.accountId || "",
    name: account.ledger || account.particular || ""
  }));
  return [...masters, ...ledgers]
    .filter((account) => account.name)
    .filter((account, index, list) => list.findIndex((item) => item.name === account.name) === index);
}

function defaultBankTransactionLine() {
  return {
    id: crypto.randomUUID(),
    headId: "",
    accountHead: "",
    amount: 0,
    remarks: "",
    voucherNo: "",
    voucherDate: toDateInputValue(new Date())
  };
}

function normalizeBankTransactionLine(line = {}) {
  return {
    id: line.id || crypto.randomUUID(),
    headId: line.headId || "",
    accountHead: line.accountHead || "",
    amount: Number(line.amount || 0),
    remarks: line.remarks || "",
    voucherNo: line.voucherNo || "",
    voucherDate: toDateInputValue(line.voucherDate || new Date())
  };
}

function defaultBankTransaction(type = "deposit") {
  const today = toDateInputValue(new Date());
  const staff = bankStaffOptions()[0] || "";
  return normalizeBankTransaction({
    id: crypto.randomUUID(),
    type,
    voucherNo: "",
    refNo: "",
    date: today,
    time: nowTimeWithSeconds(),
    preparedBy: staff,
    costCenter: bankCostCenters()[0] || "cost1",
    bankAccount: bankAccountOptions()[0] || "Canara Bank Edakkara",
    handledBy: staff,
    entry: defaultBankTransactionLine(),
    lines: [],
    showAllAccount: false,
    noPrint: false,
    rateFixed: false,
    narration: ""
  }, type);
}

function normalizeBankTransaction(record = {}, type = "deposit") {
  const today = toDateInputValue(new Date());
  const staff = bankStaffOptions()[0] || "";
  const lines = (record.lines || []).map(normalizeBankTransactionLine);
  const clean = {
    id: record.id || crypto.randomUUID(),
    type: record.type || type,
    voucherNo: record.voucherNo || "",
    refNo: record.refNo || "",
    date: toDateInputValue(record.date || today),
    time: record.time || nowTimeWithSeconds(),
    preparedBy: record.preparedBy || staff,
    costCenter: record.costCenter || bankCostCenters()[0] || "cost1",
    bankAccount: record.bankAccount || bankAccountOptions()[0] || "Canara Bank Edakkara",
    handledBy: record.handledBy || staff,
    entry: normalizeBankTransactionLine(record.entry || defaultBankTransactionLine()),
    lines,
    showAllAccount: Boolean(record.showAllAccount),
    noPrint: Boolean(record.noPrint),
    rateFixed: Boolean(record.rateFixed),
    narration: record.narration || ""
  };
  clean.totalAmount = bankTransactionFinancials(clean).totalAmount;
  return clean;
}

function bankTransactionFinancials(record) {
  return {
    totalAmount: sumBy(record.lines || [], "amount")
  };
}

function bankTransactionDraft(type) {
  if (!bankTransactionDrafts[type]) {
    bankTransactionDrafts[type] = normalizeBankTransaction(state[bankTransactionStorageKey(type)]?.[0] || defaultBankTransaction(type), type);
  }
  return bankTransactionDrafts[type];
}

function bankTransactionScreen(type) {
  const record = bankTransactionDraft(type);
  const financials = bankTransactionFinancials(record);
  return `
    <section class="clean-entry-shell bank-transaction-shell" data-bank-type="${type}">
      ${bankTransactionToolbar(type)}
      ${bankTransactionHeader(type, record)}
      <div class="bank-transaction-table-panel">
        ${bankTransactionEntryRow(type, record)}
        ${bankTransactionTable(type, record)}
      </div>
      ${bankTransactionTotalStrip(financials)}
      ${bankTransactionFooter(type, record)}
    </section>
  `;
}

function bankTransactionToolbar(type) {
  return `
    <div class="entry-actions body-toolbar bank-transaction-toolbar">
      ${toolbarButton("Save", `save-bank-transaction-${type}`)}
      ${toolbarButton("Refresh", `refresh-bank-transaction-${type}`)}
      ${toolbarButton("Edit", `edit-bank-transaction-${type}`)}
      ${toolbarButton("Delete", `delete-bank-transaction-${type}`)}
      ${toolbarButton("Print", `print-bank-transaction-${type}`)}
      ${toolbarButton("Close", "close-account-action")}
      <span class="toolbar-spacer"></span>
      <label class="rate-inline"><span>Gold Rate</span><input value="${activeGoldRate()}" readonly /></label>
    </div>
  `;
}

function bankTransactionHeader(type, record) {
  const handledLabel = type === "withdrawal" ? "Paid By" : "Received By";
  return `
    <div class="transaction-entry-header bank-transaction-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Voucher No, Ref No</span><span class="field-pair">${bankField(type, "voucherNo", record.voucherNo)}${bankField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${bankField(type, "date", toDateInputValue(record.date), "date")}${bankField(type, "time", record.time)}</span></label>
        ${bankSelect(type, "preparedBy", "Prepared By", bankStaffOptions(), record.preparedBy)}
      </div>
      <div class="classic-fields right">
        ${bankSelect(type, "costCenter", "Cost Center", bankCostCenters(), record.costCenter)}
        ${bankSelect(type, "bankAccount", "Bank Account", bankAccountOptions(), record.bankAccount)}
        ${bankSelect(type, "handledBy", handledLabel, bankStaffOptions(), record.handledBy)}
      </div>
    </div>
  `;
}

function bankField(type, field, value = "", inputType = "text") {
  return `<input data-bank-type="${type}" data-bank-field="${field}" type="${inputType}" value="${value ?? ""}" />`;
}

function bankSelect(type, field, label, options, selected) {
  return `<label class="classic-field"><span>${label}</span>${bankSelectOnly(type, field, options, selected)}</label>`;
}

function bankSelectOnly(type, field, options, selected) {
  const unique = [...new Set((options || []).filter(Boolean))];
  return `<select data-bank-type="${type}" data-bank-field="${field}">${unique.map((option) => `<option ${option === selected ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function bankTransactionEntryRow(type, record) {
  const entry = normalizeBankTransactionLine(record.entry || {});
  const heads = bankAccountHeadOptions();
  const listId = `bank-head-options-${type}`;
  return `
    <datalist id="${listId}">${heads.map((account) => `<option value="${account.name}" data-id="${account.id}"></option>`).join("")}</datalist>
    <div class="bank-transaction-entry-wrap">
      <table class="bank-transaction-entry-grid">
        <colgroup>
          <col style="width: 130px" /><col style="width: 320px" /><col style="width: 150px" /><col style="width: 220px" /><col style="width: 130px" /><col style="width: 140px" /><col style="width: 82px" />
        </colgroup>
        <thead><tr><th>Head ID</th><th>Account Head</th><th>Amount</th><th>Remarks</th><th>Voucher No</th><th>Voucher Date</th><th></th></tr></thead>
        <tbody>
          <tr>
            <td><input data-bank-type="${type}" data-bank-entry-field="headId" value="${entry.headId}" /></td>
            <td><input list="${listId}" data-bank-type="${type}" data-bank-entry-field="accountHead" value="${entry.accountHead}" /></td>
            <td><input class="numeric" data-bank-type="${type}" data-bank-entry-field="amount" type="number" value="${moneyValue(entry.amount)}" /></td>
            <td><input data-bank-type="${type}" data-bank-entry-field="remarks" value="${entry.remarks}" /></td>
            <td><input data-bank-type="${type}" data-bank-entry-field="voucherNo" value="${entry.voucherNo}" /></td>
            <td><input data-bank-type="${type}" data-bank-entry-field="voucherDate" type="date" value="${toDateInputValue(entry.voucherDate)}" /></td>
            <td><button class="compact-action" data-action="add-bank-transaction-line-${type}">Add</button></td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function bankTransactionTable(type, record) {
  const rows = (record.lines || []).map((line, index) => normalizeBankTransactionLine(line));
  return `
    <div class="table-wrap bank-transaction-table-wrap">
      <table class="bank-transaction-table">
        <colgroup>
          <col style="width: 52px" /><col style="width: 44px" /><col style="width: 130px" /><col style="width: 320px" /><col style="width: 150px" /><col style="width: 220px" /><col style="width: 130px" /><col style="width: 140px" />
        </colgroup>
        <thead><tr><th>Sl#</th><th></th><th>Head ID</th><th>Account Head</th><th>Amount</th><th>Remarks</th><th>Voucher No</th><th>Voucher Date</th></tr></thead>
        <tbody>
          ${rows.map((line, index) => `
            <tr>
              <td>${index + 1}</td>
              <td><button class="line-delete" data-action="delete-bank-transaction-line-${type}" data-index="${index}" title="Remove row">x</button></td>
              <td><input data-bank-type="${type}" data-bank-line="${index}" data-bank-line-field="headId" value="${line.headId}" /></td>
              <td><input data-bank-type="${type}" data-bank-line="${index}" data-bank-line-field="accountHead" value="${line.accountHead}" /></td>
              <td><input class="numeric" data-bank-type="${type}" data-bank-line="${index}" data-bank-line-field="amount" type="number" value="${moneyValue(line.amount)}" /></td>
              <td><input data-bank-type="${type}" data-bank-line="${index}" data-bank-line-field="remarks" value="${line.remarks}" /></td>
              <td><input data-bank-type="${type}" data-bank-line="${index}" data-bank-line-field="voucherNo" value="${line.voucherNo}" /></td>
              <td><input data-bank-type="${type}" data-bank-line="${index}" data-bank-line-field="voucherDate" type="date" value="${toDateInputValue(line.voucherDate)}" /></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function bankTransactionTotalStrip(financials) {
  return `<div class="bank-transaction-total-strip"><strong>Total Amount</strong><output>${moneyValue(financials.totalAmount)}</output><span>-</span></div>`;
}

function bankTransactionFooter(type, record) {
  return `
    <div class="bank-transaction-footer">
      <div class="bank-transaction-checks">
        <label><input type="checkbox" data-bank-type="${type}" data-bank-field="showAllAccount" ${record.showAllAccount ? "checked" : ""} /> Show All Account</label>
        <label><input type="checkbox" data-bank-type="${type}" data-bank-field="noPrint" ${record.noPrint ? "checked" : ""} /> <strong>No Print</strong></label>
        <label><input type="checkbox" data-bank-type="${type}" data-bank-field="rateFixed" ${record.rateFixed ? "checked" : ""} /> Rate Fixed</label>
      </div>
      <label class="bank-transaction-narration"><span>Narration</span><textarea data-bank-type="${type}" data-bank-field="narration">${record.narration || ""}</textarea></label>
    </div>
  `;
}

function pdcTypeFromView(view) {
  return {
    "PDC Issue": "issue",
    "PDC Request": "pdcRequest",
    "Bank Submission": "submission",
    "PDC Receipt": "receipt",
    "Cheque Bounce": "bounce",
    "Cheque Represent": "request",
    "Cheque Request": "request"
  }[view] || "submission";
}

function pdcViewFromType(type) {
  return {
    issue: "PDC Issue",
    pdcRequest: "PDC Request",
    submission: "Bank Submission",
    receipt: "PDC Receipt",
    bounce: "Cheque Bounce",
    request: "Cheque Represent"
  }[type] || "Bank Submission";
}

function pdcStorageKey(type) {
  return {
    issue: "pdcIssues",
    pdcRequest: "pdcRequests",
    submission: "pdcBankSubmissions",
    receipt: "pdcReceipts",
    bounce: "pdcChequeBounces",
    request: "pdcChequeRequests"
  }[type] || "pdcBankSubmissions";
}

function pdcTitle(type) {
  return {
    issue: "PDC Issue",
    pdcRequest: "PDC Request",
    submission: "PDC Bank Submission",
    receipt: "PDC Receipt",
    bounce: "Cheque Bounce",
    request: "Represent Bounced Cheque"
  }[type] || "PDC Bank Submission";
}

function pdcAttr(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function defaultPdcSubmissionLine() {
  return {
    id: crypto.randomUUID(),
    chequeNo: "",
    chequeDate: toDateInputValue(new Date()),
    amount: 0,
    entryDate: toDateInputValue(new Date()),
    partyName: ""
  };
}

function normalizePdcSubmissionLine(line = {}) {
  return {
    id: line.id || crypto.randomUUID(),
    chequeNo: line.chequeNo || "",
    chequeDate: toDateInputValue(line.chequeDate || new Date()),
    amount: Number(line.amount || 0),
    entryDate: toDateInputValue(line.entryDate || new Date()),
    partyName: line.partyName || ""
  };
}

function defaultPdcBounceLine() {
  return {
    id: crypto.randomUUID(),
    entryNo: "",
    chequeNo: "",
    type: "PDC",
    amount: 0,
    chequeDate: toDateInputValue(new Date()),
    serviceChargeBank: 0,
    serviceChargeParty: 0,
    partyName: ""
  };
}

function normalizePdcBounceLine(line = {}) {
  return {
    id: line.id || crypto.randomUUID(),
    entryNo: line.entryNo || "",
    chequeNo: line.chequeNo || "",
    type: line.type || "PDC",
    amount: Number(line.amount || 0),
    chequeDate: toDateInputValue(line.chequeDate || new Date()),
    serviceChargeBank: Number(line.serviceChargeBank || 0),
    serviceChargeParty: Number(line.serviceChargeParty || 0),
    partyName: line.partyName || ""
  };
}

function defaultPdcReceiptLine() {
  return {
    id: crypto.randomUUID(),
    invoiceNo: "",
    invoiceType: "Sales",
    invoiceDate: toDateInputValue(new Date()),
    billAmount: 0,
    paid: 0,
    received: 0,
    balance: 0,
    remark: "",
    cvRid: ""
  };
}

function normalizePdcReceiptLine(line = {}) {
  const billAmount = Number(line.billAmount || 0);
  const paid = Number(line.paid || 0);
  const received = Number(line.received || 0);
  return {
    id: line.id || crypto.randomUUID(),
    invoiceNo: line.invoiceNo || "",
    invoiceType: line.invoiceType || "Sales",
    invoiceDate: toDateInputValue(line.invoiceDate || new Date()),
    billAmount,
    paid,
    received,
    balance: billAmount - paid - received,
    remark: line.remark || "",
    cvRid: line.cvRid || ""
  };
}

function defaultPdcRecord(type = "submission") {
  const today = toDateInputValue(new Date());
  const staff = bankStaffOptions()[0] || "";
  return normalizePdcRecord({
    id: crypto.randomUUID(),
    type,
    entryNo: "",
    refNo: "",
    date: today,
    time: nowTimeWithSeconds(),
    preparedBy: staff,
    preparedByCode: "",
    receivedBy: staff,
    receivedByCode: "",
    partyCode: "",
    partyName: "",
    chequeNo: "",
    chequeDate: today,
    chequeAmount: 0,
    bankAccount: bankAccountOptions()[0] || "Canara Bank Edakkara",
    bankName: bankAccountOptions()[0] || "Canara Bank Edakkara",
    entry: type === "bounce" ? defaultPdcBounceLine() : ["receipt", "issue", "pdcRequest"].includes(type) ? defaultPdcReceiptLine() : defaultPdcSubmissionLine(),
    lines: [],
    bouncedChequeId: "",
    reasonForRepresent: "As Per Party Request",
    remark: ""
  }, type);
}

function normalizePdcRecord(record = {}, type = "submission") {
  const today = toDateInputValue(new Date());
  const staff = bankStaffOptions()[0] || "";
  const cleanType = record.type || type;
  const lines = cleanType === "bounce"
    ? (record.lines || []).map(normalizePdcBounceLine)
    : ["receipt", "issue", "pdcRequest"].includes(cleanType)
      ? (record.lines || []).map(normalizePdcReceiptLine)
      : cleanType === "submission"
      ? (record.lines || []).map(normalizePdcSubmissionLine)
      : [];
  const clean = {
    id: record.id || crypto.randomUUID(),
    type: cleanType,
    entryNo: record.entryNo || "",
    refNo: record.refNo || "",
    date: toDateInputValue(record.date || today),
    time: record.time || nowTimeWithSeconds(),
    preparedBy: record.preparedBy || staff,
    preparedByCode: record.preparedByCode || "",
    receivedBy: record.receivedBy || staff,
    receivedByCode: record.receivedByCode || "",
    partyCode: record.partyCode || "",
    partyName: record.partyName || record.party || "",
    chequeNo: record.chequeNo || "",
    bankAccount: record.bankAccount || record.bankName || bankAccountOptions()[0] || "Canara Bank Edakkara",
    bankName: record.bankName || record.bankAccount || bankAccountOptions()[0] || "Canara Bank Edakkara",
    entry: cleanType === "bounce" ? normalizePdcBounceLine(record.entry || {}) : ["receipt", "issue", "pdcRequest"].includes(cleanType) ? normalizePdcReceiptLine(record.entry || {}) : normalizePdcSubmissionLine(record.entry || {}),
    lines,
    bouncedChequeId: record.bouncedChequeId || "",
    requestEntryNo: record.requestEntryNo || record.entryNo || "",
    requestEntryDate: toDateInputValue(record.requestEntryDate || record.date || today),
    chequeDate: toDateInputValue(record.chequeDate || today),
    chequeAmount: Number(record.chequeAmount || 0),
    party: record.party || record.partyName || "",
    reason: record.reason || "",
    reasonForRepresent: record.reasonForRepresent || "As Per Party Request",
    remark: record.remark || ""
  };
  if (cleanType === "request" && clean.bouncedChequeId) applyPdcBounceToRequest(clean);
  clean.totalAmount = pdcFinancials(clean, cleanType).totalAmount;
  return clean;
}

function pdcFinancials(record = {}, type = record.type || "submission") {
  if (type === "submission") return { totalAmount: sumBy(record.lines || [], "amount") };
  if (["issue", "pdcRequest"].includes(type)) {
    return {
      totalAmount: sumBy(record.lines || [], "received"),
      chequeAmount: Number(record.chequeAmount || 0),
      balanceAmount: Number(record.chequeAmount || 0) - sumBy(record.lines || [], "received")
    };
  }
  if (type === "receipt") {
    return {
      totalAmount: sumBy(record.lines || [], "received"),
      chequeAmount: Number(record.chequeAmount || 0),
      balanceAmount: Number(record.chequeAmount || 0) - sumBy(record.lines || [], "received")
    };
  }
  if (type === "bounce") {
    return {
      totalAmount: sumBy(record.lines || [], "amount"),
      totalServiceChargeBank: sumBy(record.lines || [], "serviceChargeBank"),
      totalServiceChargeParty: sumBy(record.lines || [], "serviceChargeParty")
    };
  }
  return { totalAmount: Number(record.chequeAmount || 0) };
}

function pdcDraft(type) {
  if (!pdcDrafts[type]) {
    pdcDrafts[type] = normalizePdcRecord(state[pdcStorageKey(type)]?.[0] || defaultPdcRecord(type), type);
  }
  return pdcDrafts[type];
}

function pdcBounceOptions() {
  const rows = (state.pdcChequeBounces || []).flatMap((record) => (record.lines || []).map((line) => ({
    id: `${record.id}:${line.id}`,
    record,
    line: normalizePdcBounceLine(line)
  })));
  return rows;
}

function findPdcBounceOption(id) {
  return pdcBounceOptions().find((option) => option.id === id);
}

function applyPdcBounceToRequest(record) {
  const match = findPdcBounceOption(record.bouncedChequeId);
  if (!match) return record;
  record.requestEntryNo = match.line.entryNo || match.record.entryNo || "";
  record.requestEntryDate = toDateInputValue(match.record.date || new Date());
  record.chequeDate = toDateInputValue(match.line.chequeDate || new Date());
  record.chequeAmount = Number(match.line.amount || 0);
  record.party = match.line.partyName || "";
  record.reason = `Bounced cheque ${match.line.chequeNo || ""}`.trim();
  return record;
}

function pdcTransactionsScreen() {
  const views = ["PDC Issue", "PDC Request", "PDC Receipt", "Bank Submission", "Cheque Bounce", "Cheque Represent"];
  const type = pdcTypeFromView(pdcView);
  return `
    ${moduleSwitcher("PDC Transactions", views, pdcView, "data-pdc-section")}
    <section class="clean-entry-shell bank-transaction-shell pdc-shell" data-pdc-type="${type}">
      ${pdcToolbar(type)}
      ${type === "request" ? pdcChequeRepresentScreen() : type === "bounce" ? pdcChequeBounceScreen() : type === "receipt" ? pdcReceiptScreen() : type === "issue" ? pdcIssueScreen() : type === "pdcRequest" ? pdcRequestScreen() : pdcBankSubmissionScreen()}
    </section>
  `;
}

function pdcToolbar(type) {
  if (type === "request") {
    return `
      <div class="entry-actions body-toolbar bank-transaction-toolbar">
        ${toolbarButton("New", `new-pdc-${type}`)}
        ${toolbarButton("Save F9", `save-pdc-${type}`)}
        ${toolbarButton("Refresh", `refresh-pdc-${type}`)}
        <button class="toolbar-button muted" disabled>Search</button>
        ${toolbarButton("Close", "close-account-action")}
        <span class="toolbar-spacer"></span>
        <label class="rate-inline"><span>Gold Rate</span><input value="${activeGoldRate()}" readonly /></label>
      </div>
    `;
  }
  return `
    <div class="entry-actions body-toolbar bank-transaction-toolbar">
      ${toolbarButton("New", `new-pdc-${type}`)}
      ${toolbarButton(type === "submission" ? "Save" : "Save F9", `save-pdc-${type}`)}
      ${toolbarButton("Refresh", `refresh-pdc-${type}`)}
      ${type !== "submission" ? toolbarButton("Print", `print-pdc-${type}`) : ""}
      ${type !== "submission" ? toolbarButton("Delete", `delete-pdc-${type}`) : ""}
      ${toolbarButton("Close", "close-account-action")}
      ${type === "receipt" ? toolbarButton("Search", "search-pdc-receipt") : `<button class="toolbar-button muted" disabled>Search</button>`}
      <span class="toolbar-spacer"></span>
      ${type === "submission" ? "" : `<label class="rate-inline"><span>Gold Rate</span><input value="${activeGoldRate()}" readonly /></label>`}
    </div>
  `;
}

function pdcField(type, field, value = "", inputType = "text", readonly = false) {
  return `<input data-pdc-type="${type}" data-pdc-field="${field}" type="${inputType}" value="${pdcAttr(value)}" ${readonly ? "readonly" : ""} />`;
}

function pdcEntryField(type, field, value = "", inputType = "text") {
  return `<input class="grid-input" data-pdc-type="${type}" data-pdc-entry-field="${field}" type="${inputType}" value="${pdcAttr(value)}" />`;
}

function pdcLineField(type, index, field, value = "", inputType = "text") {
  return `<input class="grid-input" data-pdc-type="${type}" data-pdc-line="${index}" data-pdc-line-field="${field}" type="${inputType}" value="${pdcAttr(value)}" />`;
}

function pdcSelectOnly(type, field, options, selected, entry = false) {
  const attr = entry ? "data-pdc-entry-field" : "data-pdc-field";
  return `<select data-pdc-type="${type}" ${attr}="${field}">${[...new Set(options.filter(Boolean))].map((option) => `<option ${option === selected ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function pdcSelect(type, field, label, options, selected) {
  return `<label class="classic-field"><span>${label}</span>${pdcSelectOnly(type, field, options, selected)}</label>`;
}

function pdcPartyOptions() {
  return [...new Set((state.parties || []).map((party) => party.name).filter(Boolean))];
}

function pdcStaffCode(name) {
  const match = (state.staffs || []).find((staff) => staff.name === name || staff.staffId === name || staff.employeeId === name);
  return match?.staffId || match?.employeeId || "";
}

function pdcReceiptScreen() {
  const type = "receipt";
  const record = pdcDraft(type);
  const financials = pdcFinancials(record, type);
  return `
    <div class="transaction-entry-header pdc-receipt-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair">${pdcField(type, "entryNo", record.entryNo)}${pdcField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${pdcField(type, "date", toDateInputValue(record.date), "date")}${pdcField(type, "time", record.time)}</span></label>
        <label class="classic-field split-field"><span>Cheque No, Date</span><span class="field-pair">${pdcField(type, "chequeNo", record.chequeNo)}${pdcField(type, "chequeDate", toDateInputValue(record.chequeDate), "date")}</span></label>
        <label class="classic-field split-field amount-pair"><span>Cheque Amount</span><span class="field-pair">${pdcField(type, "receivedTotal", moneyValue(financials.totalAmount), "number", true)}${pdcField(type, "chequeAmount", moneyValue(record.chequeAmount), "number")}</span></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field split-field"><span>Party Name</span><span class="field-pair">${pdcField(type, "partyCode", record.partyCode)}${pdcSelectOnly(type, "partyName", pdcPartyOptions(), record.partyName)}</span></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair">${pdcField(type, "preparedByCode", record.preparedByCode || pdcStaffCode(record.preparedBy))}${pdcSelectOnly(type, "preparedBy", bankStaffOptions(), record.preparedBy)}</span></label>
        <label class="classic-field split-field"><span>Received By</span><span class="field-pair">${pdcField(type, "receivedByCode", record.receivedByCode || pdcStaffCode(record.receivedBy))}${pdcSelectOnly(type, "receivedBy", bankStaffOptions(), record.receivedBy)}</span></label>
      </div>
    </div>
    <div class="bank-transaction-table-panel pdc-receipt-table-panel">
      <div class="table-wrap bank-transaction-table-wrap pdc-receipt-table-wrap">
        <table class="bank-transaction-table pdc-receipt-table">
          <colgroup><col style="width:52px" /><col style="width:150px" /><col style="width:130px" /><col style="width:145px" /><col style="width:140px" /><col style="width:120px" /><col style="width:120px" /><col style="width:120px" /><col style="width:220px" /><col style="width:100px" /><col style="width:64px" /></colgroup>
          <thead><tr><th>Sl#</th><th>Invoice No</th><th>InvoiceType</th><th>Invoice Date</th><th>Bill Amount</th><th>Paid</th><th>Received</th><th>Balance</th><th>Remark</th><th>CVrid</th><th></th></tr></thead>
          <tbody>
            <tr>
              <td></td>
              <td>${pdcEntryField(type, "invoiceNo", record.entry.invoiceNo)}</td>
              <td>${pdcEntryField(type, "invoiceType", record.entry.invoiceType)}</td>
              <td>${pdcEntryField(type, "invoiceDate", toDateInputValue(record.entry.invoiceDate), "date")}</td>
              <td>${pdcEntryField(type, "billAmount", moneyValue(record.entry.billAmount), "number")}</td>
              <td>${pdcEntryField(type, "paid", moneyValue(record.entry.paid), "number")}</td>
              <td>${pdcEntryField(type, "received", moneyValue(record.entry.received), "number")}</td>
              <td><input class="grid-input auto-field numeric" value="${moneyValue(record.entry.balance)}" readonly /></td>
              <td>${pdcEntryField(type, "remark", record.entry.remark)}</td>
              <td>${pdcEntryField(type, "cvRid", record.entry.cvRid)}</td>
              <td><button class="compact-action" data-action="add-pdc-line-${type}">Add</button></td>
            </tr>
            ${(record.lines || []).map((line, index) => {
              const row = normalizePdcReceiptLine(line);
              return `<tr>
                <td>${index + 1}<button class="line-delete" data-action="delete-pdc-line-${type}" data-index="${index}" title="Remove row">x</button></td>
                <td>${pdcLineField(type, index, "invoiceNo", row.invoiceNo)}</td>
                <td>${pdcLineField(type, index, "invoiceType", row.invoiceType)}</td>
                <td>${pdcLineField(type, index, "invoiceDate", toDateInputValue(row.invoiceDate), "date")}</td>
                <td>${pdcLineField(type, index, "billAmount", moneyValue(row.billAmount), "number")}</td>
                <td>${pdcLineField(type, index, "paid", moneyValue(row.paid), "number")}</td>
                <td>${pdcLineField(type, index, "received", moneyValue(row.received), "number")}</td>
                <td><input class="grid-input auto-field numeric" value="${moneyValue(row.balance)}" readonly /></td>
                <td>${pdcLineField(type, index, "remark", row.remark)}</td>
                <td>${pdcLineField(type, index, "cvRid", row.cvRid)}</td>
                <td></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
    ${pdcReceiptTotalStrip(financials)}
    ${pdcReceiptRegister()}
  `;
}

function pdcReceiptTotalStrip(financials) {
  return `<div class="bank-transaction-total-strip pdc-receipt-total-strip"><strong>Total Amount :</strong><span>-</span><output>${moneyValue(financials.totalAmount)}</output></div>`;
}

function pdcReceiptRegister() {
  const rows = (state.pdcReceipts || []).slice(0, 8).map((record) => {
    const clean = normalizePdcRecord(record, "receipt");
    return `<tr>
      <td>${clean.entryNo || "-"}</td>
      <td>${formatDisplayDate(clean.date)}</td>
      <td>${clean.partyName || "-"}</td>
      <td>${clean.chequeNo || "-"}</td>
      <td>${moneyValue(clean.totalAmount)}</td>
      <td><button class="compact-action" data-action="load-pdc-receipt" data-record-id="${pdcAttr(clean.id)}">Load</button></td>
    </tr>`;
  }).join("");
  return `
    <div class="panel pdc-receipt-register">
      <div class="panel-head"><h2>Saved PDC Receipts</h2><small>Use Search or Load to reopen a saved entry.</small></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Entry No</th><th>Date</th><th>Party</th><th>Cheque No</th><th>Total</th><th>Open</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="6">No PDC receipts saved yet.</td></tr>`}</tbody>
        </table>
      </div>
    </div>
  `;
}

function pdcIssueScreen() {
  const type = "issue";
  const record = pdcDraft(type);
  const financials = pdcFinancials(record, type);
  return `
    <div class="transaction-entry-header pdc-receipt-header pdc-issue-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair">${pdcField(type, "entryNo", record.entryNo)}${pdcField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${pdcField(type, "date", toDateInputValue(record.date), "date")}${pdcField(type, "time", record.time)}</span></label>
        <label class="classic-field split-field"><span>Cheque No, Date</span><span class="field-pair">${pdcField(type, "chequeNo", record.chequeNo)}${pdcField(type, "chequeDate", toDateInputValue(record.chequeDate), "date")}</span></label>
        <label class="classic-field split-field amount-pair"><span>Cheque Amount</span><span class="field-pair">${pdcField(type, "receivedTotal", moneyValue(financials.totalAmount), "number", true)}${pdcField(type, "chequeAmount", moneyValue(record.chequeAmount), "number")}</span></label>
      </div>
      <div class="classic-fields right">
        ${pdcSelect(type, "bankName", "Bank Name", bankAccountOptions(), record.bankName)}
        <label class="classic-field split-field"><span>Party Name</span><span class="field-pair">${pdcField(type, "partyCode", record.partyCode)}${pdcSelectOnly(type, "partyName", pdcPartyOptions(), record.partyName)}</span></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair">${pdcField(type, "preparedByCode", record.preparedByCode || pdcStaffCode(record.preparedBy))}${pdcSelectOnly(type, "preparedBy", bankStaffOptions(), record.preparedBy)}</span></label>
        <label class="classic-field split-field"><span>Received By</span><span class="field-pair">${pdcField(type, "receivedByCode", record.receivedByCode || pdcStaffCode(record.receivedBy))}${pdcSelectOnly(type, "receivedBy", bankStaffOptions(), record.receivedBy)}</span></label>
      </div>
    </div>
    <div class="bank-transaction-table-panel pdc-receipt-table-panel">
      <div class="table-wrap bank-transaction-table-wrap pdc-receipt-table-wrap">
        <table class="bank-transaction-table pdc-receipt-table pdc-issue-table">
          <colgroup><col style="width:52px" /><col style="width:150px" /><col style="width:130px" /><col style="width:145px" /><col style="width:140px" /><col style="width:120px" /><col style="width:120px" /><col style="width:120px" /><col style="width:220px" /><col style="width:100px" /><col style="width:64px" /></colgroup>
          <thead><tr><th>Sl#</th><th>Invoice No</th><th>InvoiceType</th><th>Invoice Date</th><th>Bill Amount</th><th>Paid</th><th>Received</th><th>Balance</th><th>Remark</th><th>CVrid</th><th></th></tr></thead>
          <tbody>
            <tr>
              <td></td>
              <td>${pdcEntryField(type, "invoiceNo", record.entry.invoiceNo)}</td>
              <td>${pdcEntryField(type, "invoiceType", record.entry.invoiceType)}</td>
              <td>${pdcEntryField(type, "invoiceDate", toDateInputValue(record.entry.invoiceDate), "date")}</td>
              <td>${pdcEntryField(type, "billAmount", moneyValue(record.entry.billAmount), "number")}</td>
              <td>${pdcEntryField(type, "paid", moneyValue(record.entry.paid), "number")}</td>
              <td>${pdcEntryField(type, "received", moneyValue(record.entry.received), "number")}</td>
              <td><input class="grid-input auto-field numeric" value="${moneyValue(record.entry.balance)}" readonly /></td>
              <td>${pdcEntryField(type, "remark", record.entry.remark)}</td>
              <td>${pdcEntryField(type, "cvRid", record.entry.cvRid)}</td>
              <td><button class="compact-action" data-action="add-pdc-line-${type}">Add</button></td>
            </tr>
            ${(record.lines || []).map((line, index) => {
              const row = normalizePdcReceiptLine(line);
              return `<tr>
                <td>${index + 1}<button class="line-delete" data-action="delete-pdc-line-${type}" data-index="${index}" title="Remove row">x</button></td>
                <td>${pdcLineField(type, index, "invoiceNo", row.invoiceNo)}</td>
                <td>${pdcLineField(type, index, "invoiceType", row.invoiceType)}</td>
                <td>${pdcLineField(type, index, "invoiceDate", toDateInputValue(row.invoiceDate), "date")}</td>
                <td>${pdcLineField(type, index, "billAmount", moneyValue(row.billAmount), "number")}</td>
                <td>${pdcLineField(type, index, "paid", moneyValue(row.paid), "number")}</td>
                <td>${pdcLineField(type, index, "received", moneyValue(row.received), "number")}</td>
                <td><input class="grid-input auto-field numeric" value="${moneyValue(row.balance)}" readonly /></td>
                <td>${pdcLineField(type, index, "remark", row.remark)}</td>
                <td>${pdcLineField(type, index, "cvRid", row.cvRid)}</td>
                <td></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
    ${pdcIssueTotalStrip(financials)}
  `;
}

function pdcIssueTotalStrip(financials) {
  return `<div class="bank-transaction-total-strip pdc-receipt-total-strip"><strong>Total Amount:</strong><span>-</span><output>${moneyValue(financials.totalAmount)}</output></div>`;
}

function pdcRequestScreen() {
  const type = "pdcRequest";
  const record = pdcDraft(type);
  const financials = pdcFinancials(record, type);
  return `
    <div class="transaction-entry-header pdc-receipt-header pdc-request-allocation-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair">${pdcField(type, "entryNo", record.entryNo)}${pdcField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${pdcField(type, "date", toDateInputValue(record.date), "date")}${pdcField(type, "time", record.time)}</span></label>
        <label class="classic-field split-field"><span>Cheque No, Date</span><span class="field-pair">${pdcField(type, "chequeNo", record.chequeNo)}${pdcField(type, "chequeDate", toDateInputValue(record.chequeDate), "date")}</span></label>
        <label class="classic-field split-field amount-pair"><span>Cheque Amount</span><span class="field-pair">${pdcField(type, "receivedTotal", moneyValue(financials.totalAmount), "number", true)}${pdcField(type, "chequeAmount", moneyValue(record.chequeAmount), "number")}</span></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field split-field"><span>Party Name</span><span class="field-pair">${pdcField(type, "partyCode", record.partyCode)}${pdcSelectOnly(type, "partyName", pdcPartyOptions(), record.partyName)}</span></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair">${pdcField(type, "preparedByCode", record.preparedByCode || pdcStaffCode(record.preparedBy))}${pdcSelectOnly(type, "preparedBy", bankStaffOptions(), record.preparedBy)}</span></label>
        <label class="classic-field split-field"><span>Received By</span><span class="field-pair">${pdcField(type, "receivedByCode", record.receivedByCode || pdcStaffCode(record.receivedBy))}${pdcSelectOnly(type, "receivedBy", bankStaffOptions(), record.receivedBy)}</span></label>
      </div>
    </div>
    <div class="bank-transaction-table-panel pdc-receipt-table-panel">
      <div class="table-wrap bank-transaction-table-wrap pdc-receipt-table-wrap">
        <table class="bank-transaction-table pdc-receipt-table pdc-request-allocation-table">
          <colgroup><col style="width:52px" /><col style="width:150px" /><col style="width:130px" /><col style="width:145px" /><col style="width:140px" /><col style="width:120px" /><col style="width:120px" /><col style="width:120px" /><col style="width:220px" /><col style="width:100px" /><col style="width:64px" /></colgroup>
          <thead><tr><th>Sl#</th><th>Invoice No</th><th>InvoiceType</th><th>Invoice Date</th><th>Bill Amount</th><th>Paid</th><th>Received</th><th>Balance</th><th>Remark</th><th>CVrid</th><th></th></tr></thead>
          <tbody>
            <tr>
              <td></td>
              <td>${pdcEntryField(type, "invoiceNo", record.entry.invoiceNo)}</td>
              <td>${pdcEntryField(type, "invoiceType", record.entry.invoiceType)}</td>
              <td>${pdcEntryField(type, "invoiceDate", toDateInputValue(record.entry.invoiceDate), "date")}</td>
              <td>${pdcEntryField(type, "billAmount", moneyValue(record.entry.billAmount), "number")}</td>
              <td>${pdcEntryField(type, "paid", moneyValue(record.entry.paid), "number")}</td>
              <td>${pdcEntryField(type, "received", moneyValue(record.entry.received), "number")}</td>
              <td><input class="grid-input auto-field numeric" value="${moneyValue(record.entry.balance)}" readonly /></td>
              <td>${pdcEntryField(type, "remark", record.entry.remark)}</td>
              <td>${pdcEntryField(type, "cvRid", record.entry.cvRid)}</td>
              <td><button class="compact-action" data-action="add-pdc-line-${type}">Add</button></td>
            </tr>
            ${(record.lines || []).map((line, index) => {
              const row = normalizePdcReceiptLine(line);
              return `<tr>
                <td>${index + 1}<button class="line-delete" data-action="delete-pdc-line-${type}" data-index="${index}" title="Remove row">x</button></td>
                <td>${pdcLineField(type, index, "invoiceNo", row.invoiceNo)}</td>
                <td>${pdcLineField(type, index, "invoiceType", row.invoiceType)}</td>
                <td>${pdcLineField(type, index, "invoiceDate", toDateInputValue(row.invoiceDate), "date")}</td>
                <td>${pdcLineField(type, index, "billAmount", moneyValue(row.billAmount), "number")}</td>
                <td>${pdcLineField(type, index, "paid", moneyValue(row.paid), "number")}</td>
                <td>${pdcLineField(type, index, "received", moneyValue(row.received), "number")}</td>
                <td><input class="grid-input auto-field numeric" value="${moneyValue(row.balance)}" readonly /></td>
                <td>${pdcLineField(type, index, "remark", row.remark)}</td>
                <td>${pdcLineField(type, index, "cvRid", row.cvRid)}</td>
                <td></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
    ${pdcRequestTotalStrip(financials)}
  `;
}

function pdcRequestTotalStrip(financials) {
  return `<div class="bank-transaction-total-strip pdc-receipt-total-strip"><strong>Total Amount :</strong><span>-</span><output>${moneyValue(financials.totalAmount)}</output></div>`;
}

function pdcIssueRequestScreen(type) {
  const record = pdcDraft(type);
  const title = pdcTitle(type);
  return `
    <div class="transaction-entry-header bank-transaction-header pdc-issue-request-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair">${pdcField(type, "entryNo", record.entryNo)}${pdcField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${pdcField(type, "date", toDateInputValue(record.date), "date")}${pdcField(type, "time", record.time)}</span></label>
        ${pdcSelect(type, "bankAccount", type === "issue" ? "Issue Bank" : "Request Bank", bankAccountOptions(), record.bankAccount)}
      </div>
      <div class="classic-fields right">
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair">${pdcField(type, "preparedByCode", record.preparedByCode || pdcStaffCode(record.preparedBy))}${pdcSelectOnly(type, "preparedBy", bankStaffOptions(), record.preparedBy)}</span></label>
        <label class="classic-field textarea-field"><span>Remark</span><textarea data-pdc-type="${type}" data-pdc-field="remark">${pdcAttr(record.remark)}</textarea></label>
      </div>
    </div>
    <div class="bank-transaction-table-panel">
      <div class="panel-head pdc-inline-heading"><h2>${title}</h2><button class="secondary" data-action="add-pdc-line-${type}">Add Cheque Row</button></div>
      <div class="table-wrap bank-transaction-table-wrap">
        <table class="bank-transaction-table">
          <colgroup><col style="width:52px" /><col style="width:170px" /><col style="width:150px" /><col style="width:150px" /><col style="width:150px" /><col style="width:320px" /><col style="width:72px" /></colgroup>
          <thead><tr><th>Sl</th><th>Cheque No</th><th>Cheque Date</th><th>Amount</th><th>Entry Date</th><th>Party Name</th><th></th></tr></thead>
          <tbody>
            <tr>
              <td></td>
              <td>${pdcEntryField(type, "chequeNo", record.entry.chequeNo)}</td>
              <td>${pdcEntryField(type, "chequeDate", toDateInputValue(record.entry.chequeDate), "date")}</td>
              <td>${pdcEntryField(type, "amount", moneyValue(record.entry.amount), "number")}</td>
              <td>${pdcEntryField(type, "entryDate", toDateInputValue(record.entry.entryDate), "date")}</td>
              <td>${pdcEntryField(type, "partyName", record.entry.partyName)}</td>
              <td><button class="compact-action" data-action="add-pdc-line-${type}">Add</button></td>
            </tr>
            ${(record.lines || []).map((line, index) => {
              const row = normalizePdcSubmissionLine(line);
              return `<tr>
                <td>${index + 1}</td>
                <td>${pdcLineField(type, index, "chequeNo", row.chequeNo)}</td>
                <td>${pdcLineField(type, index, "chequeDate", toDateInputValue(row.chequeDate), "date")}</td>
                <td>${pdcLineField(type, index, "amount", moneyValue(row.amount), "number")}</td>
                <td>${pdcLineField(type, index, "entryDate", toDateInputValue(row.entryDate), "date")}</td>
                <td>${pdcLineField(type, index, "partyName", row.partyName)}</td>
                <td><button class="line-delete" data-action="delete-pdc-line-${type}" data-index="${index}" title="Remove row">x</button></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
    ${bankTransactionTotalStrip(pdcFinancials(record, type))}
  `;
}

function pdcBankSubmissionScreen() {
  const type = "submission";
  const record = pdcDraft(type);
  return `
    ${pdcSplitHeader(type, record, "Entry Date, Time", "Bank Account")}
    <div class="bank-transaction-table-panel">
      <div class="table-wrap bank-transaction-table-wrap">
        <table class="bank-transaction-table">
          <colgroup><col style="width:52px" /><col style="width:170px" /><col style="width:150px" /><col style="width:150px" /><col style="width:150px" /><col style="width:320px" /><col style="width:72px" /></colgroup>
          <thead><tr><th>Sl</th><th>Cheque No</th><th>Cheque Date</th><th>Amount</th><th>Entry Date</th><th>Party Name</th><th></th></tr></thead>
          <tbody>
            <tr>
              <td></td>
              <td>${pdcEntryField(type, "chequeNo", record.entry.chequeNo)}</td>
              <td>${pdcEntryField(type, "chequeDate", toDateInputValue(record.entry.chequeDate), "date")}</td>
              <td>${pdcEntryField(type, "amount", moneyValue(record.entry.amount), "number")}</td>
              <td>${pdcEntryField(type, "entryDate", toDateInputValue(record.entry.entryDate), "date")}</td>
              <td>${pdcEntryField(type, "partyName", record.entry.partyName)}</td>
              <td><button class="compact-action" data-action="add-pdc-line-${type}">Add</button></td>
            </tr>
            ${(record.lines || []).map((line, index) => {
              const row = normalizePdcSubmissionLine(line);
              return `<tr>
                <td>${index + 1}</td>
                <td>${pdcLineField(type, index, "chequeNo", row.chequeNo)}</td>
                <td>${pdcLineField(type, index, "chequeDate", toDateInputValue(row.chequeDate), "date")}</td>
                <td>${pdcLineField(type, index, "amount", moneyValue(row.amount), "number")}</td>
                <td>${pdcLineField(type, index, "entryDate", toDateInputValue(row.entryDate), "date")}</td>
                <td>${pdcLineField(type, index, "partyName", row.partyName)}</td>
                <td><button class="line-delete" data-action="delete-pdc-line-${type}" data-index="${index}" title="Remove row">x</button></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
    ${bankTransactionTotalStrip(pdcFinancials(record, type))}
  `;
}

function pdcChequeBounceScreen() {
  const type = "bounce";
  const record = pdcDraft(type);
  return `
    ${pdcSplitHeader(type, record, "Date, Time", "Bank Name")}
    <div class="bank-transaction-table-panel">
      <div class="table-wrap bank-transaction-table-wrap">
        <table class="bank-transaction-table">
          <colgroup><col style="width:48px" /><col style="width:100px" /><col style="width:160px" /><col style="width:100px" /><col style="width:130px" /><col style="width:130px" /><col style="width:170px" /><col style="width:170px" /><col style="width:250px" /><col style="width:66px" /></colgroup>
          <thead><tr><th>Sl</th><th>Entry No</th><th>Cheque No</th><th>Type</th><th>Amount</th><th>Cheque Date</th><th>Service Charge [Bank]</th><th>Service Charge [Party]</th><th>Party Name</th><th></th></tr></thead>
          <tbody>
            <tr>
              <td></td>
              <td>${pdcEntryField(type, "entryNo", record.entry.entryNo)}</td>
              <td>${pdcEntryField(type, "chequeNo", record.entry.chequeNo)}</td>
              <td>${pdcSelectOnly(type, "type", ["PDC", "Normal"], record.entry.type, true)}</td>
              <td>${pdcEntryField(type, "amount", moneyValue(record.entry.amount), "number")}</td>
              <td>${pdcEntryField(type, "chequeDate", toDateInputValue(record.entry.chequeDate), "date")}</td>
              <td>${pdcEntryField(type, "serviceChargeBank", moneyValue(record.entry.serviceChargeBank), "number")}</td>
              <td>${pdcEntryField(type, "serviceChargeParty", moneyValue(record.entry.serviceChargeParty), "number")}</td>
              <td>${pdcEntryField(type, "partyName", record.entry.partyName)}</td>
              <td><button class="compact-action" data-action="add-pdc-line-${type}">Add</button></td>
            </tr>
            ${(record.lines || []).map((line, index) => {
              const row = normalizePdcBounceLine(line);
              return `<tr>
                <td>${index + 1}</td>
                <td>${pdcLineField(type, index, "entryNo", row.entryNo)}</td>
                <td>${pdcLineField(type, index, "chequeNo", row.chequeNo)}</td>
                <td><select class="grid-input" data-pdc-type="${type}" data-pdc-line="${index}" data-pdc-line-field="type">${["PDC", "Normal"].map((option) => `<option ${option === row.type ? "selected" : ""}>${option}</option>`).join("")}</select></td>
                <td>${pdcLineField(type, index, "amount", moneyValue(row.amount), "number")}</td>
                <td>${pdcLineField(type, index, "chequeDate", toDateInputValue(row.chequeDate), "date")}</td>
                <td>${pdcLineField(type, index, "serviceChargeBank", moneyValue(row.serviceChargeBank), "number")}</td>
                <td>${pdcLineField(type, index, "serviceChargeParty", moneyValue(row.serviceChargeParty), "number")}</td>
                <td>${pdcLineField(type, index, "partyName", row.partyName)}</td>
                <td><button class="line-delete" data-action="delete-pdc-line-${type}" data-index="${index}" title="Remove row">x</button></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
    ${bankTransactionTotalStrip(pdcFinancials(record, type))}
  `;
}

function pdcSplitHeader(type, record, dateLabel, bankLabel) {
  return `
    <div class="transaction-entry-header bank-transaction-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair">${pdcField(type, "entryNo", record.entryNo)}${pdcField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>${dateLabel}</span><span class="field-pair">${pdcField(type, "date", toDateInputValue(record.date), "date")}${pdcField(type, "time", record.time)}</span></label>
      </div>
      <div class="classic-fields right">
        ${pdcSelect(type, type === "bounce" ? "bankName" : "bankAccount", bankLabel, bankAccountOptions(), type === "bounce" ? record.bankName : record.bankAccount)}
        ${pdcSelect(type, "preparedBy", "Prepared By", bankStaffOptions(), record.preparedBy)}
      </div>
    </div>
  `;
}

function pdcChequeRepresentScreen() {
  const type = "request";
  const record = pdcDraft(type);
  const bounced = pdcBounceOptions();
  const options = [`<option value="">Select bounced cheque</option>`, ...bounced.map((option) => `<option value="${pdcAttr(option.id)}" ${option.id === record.bouncedChequeId ? "selected" : ""}>${pdcAttr(`${option.line.chequeNo || "Cheque"} - ${option.line.partyName || "Party"} - ${moneyValue(option.line.amount)}`)}</option>`)].join("");
  return `
    <div class="transaction-entry-header pdc-request-header pdc-represent-header">
      <div class="classic-fields left pdc-represent-panel">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair">${pdcField(type, "entryNo", record.entryNo)}${pdcField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${pdcField(type, "date", toDateInputValue(record.date), "date")}${pdcField(type, "time", record.time)}</span></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair">${pdcField(type, "preparedByCode", record.preparedByCode || pdcStaffCode(record.preparedBy))}${pdcSelectOnly(type, "preparedBy", bankStaffOptions(), record.preparedBy)}</span></label>
        <label class="classic-field"><span>Bounced Cheques</span><select data-pdc-type="${type}" data-pdc-field="bouncedChequeId">${options}</select></label>
        ${pdcSelect(type, "bankAccount", "Bank Account", bankAccountOptions(), record.bankAccount)}
        ${pdcSelect(type, "reasonForRepresent", "Reason for Represent", ["As Per Party Request", "Bank Advice", "Wrong Date", "Insufficient Funds Cleared"], record.reasonForRepresent)}
        <label class="classic-field textarea-field"><span>Remark</span><textarea data-pdc-type="${type}" data-pdc-field="remark">${pdcAttr(record.remark)}</textarea></label>
      </div>
      <div class="classic-fields right pdc-represent-panel">
        <label class="classic-field"><span>Entry No</span>${pdcField(type, "requestEntryNo", record.requestEntryNo, "text", true)}</label>
        <label class="classic-field"><span>Entry Date</span>${pdcField(type, "requestEntryDate", toDateInputValue(record.requestEntryDate), "date", true)}</label>
        <label class="classic-field"><span>Cheque Date</span>${pdcField(type, "chequeDate", toDateInputValue(record.chequeDate), "date", true)}</label>
        <label class="classic-field"><span>Cheque Amount</span>${pdcField(type, "chequeAmount", moneyValue(record.chequeAmount), "number", true)}</label>
        <label class="classic-field"><span>Party</span>${pdcField(type, "party", record.party, "text", true)}</label>
        <label class="classic-field"><span>Reason</span>${pdcField(type, "reason", record.reason, "text", true)}</label>
      </div>
    </div>
  `;
}

function defaultJournalVoucherLine() {
  return {
    id: crypto.randomUUID(),
    accountId: "",
    accountHead: "",
    debit: 0,
    credit: 0,
    remark: ""
  };
}

function normalizeJournalVoucherLine(line = {}) {
  return {
    id: line.id || crypto.randomUUID(),
    accountId: line.accountId || line.headId || "",
    accountHead: line.accountHead || line.head || line.ledger || "",
    debit: Number(line.debit || 0),
    credit: Number(line.credit || 0),
    remark: line.remark || line.remarks || ""
  };
}

function journalVoucherFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizeJournalVoucherLine);
  const totalDebit = sumBy(lines, "debit");
  const totalCredit = sumBy(lines, "credit");
  return {
    totalDebit,
    totalCredit,
    difference: totalDebit - totalCredit
  };
}

function defaultJournalVoucher() {
  const today = toDateInputValue(new Date());
  return normalizeJournalVoucher({
    id: crypto.randomUUID(),
    voucherNo: "",
    refNo: "",
    date: today,
    time: nowTimeWithSeconds(),
    costCenter: bankCostCenters()[0] || "cost1",
    preparedBy: bankStaffOptions()[0] || "",
    entry: defaultJournalVoucherLine(),
    lines: [],
    rateFixed: false,
    ignoreReverseAccount: false,
    narration: ""
  });
}

function normalizeJournalVoucher(record = {}) {
  const today = toDateInputValue(new Date());
  const clean = {
    id: record.id || crypto.randomUUID(),
    voucherNo: record.voucherNo || record.voucher || "",
    refNo: record.refNo || "",
    date: toDateInputValue(record.date || today),
    time: record.time || nowTimeWithSeconds(),
    costCenter: record.costCenter || bankCostCenters()[0] || "cost1",
    preparedBy: record.preparedBy || bankStaffOptions()[0] || "",
    entry: normalizeJournalVoucherLine(record.entry || defaultJournalVoucherLine()),
    lines: (record.lines || []).map(normalizeJournalVoucherLine),
    rateFixed: Boolean(record.rateFixed),
    ignoreReverseAccount: Boolean(record.ignoreReverseAccount),
    narration: record.narration || ""
  };
  return {
    ...clean,
    ...journalVoucherFinancials(clean)
  };
}

function journalVoucherDraftRecord() {
  if (!journalVoucherDraft) journalVoucherDraft = normalizeJournalVoucher(state.journalVouchers?.[0] || defaultJournalVoucher());
  return journalVoucherDraft;
}

function resolveJournalAccount(value) {
  return bankAccountHeadOptions().find((account) => account.name === value || account.id === value);
}

function journalVoucherScreen() {
  const record = journalVoucherDraftRecord();
  const financials = journalVoucherFinancials(record);
  return `
    <section class="clean-entry-shell bank-transaction-shell journal-voucher-shell">
      ${journalVoucherToolbar()}
      ${journalVoucherHeader(record)}
      <div class="bank-transaction-table-panel">
        ${journalVoucherEntryRow(record)}
        ${journalVoucherTable(record)}
      </div>
      ${journalVoucherTotalStrip(financials)}
      ${journalVoucherFooter(record)}
    </section>
  `;
}

function journalVoucherToolbar() {
  return `
    <div class="entry-actions body-toolbar bank-transaction-toolbar">
      ${toolbarButton("Save", "save-journal-voucher")}
      ${toolbarButton("Refresh", "refresh-journal-voucher")}
      ${toolbarButton("Edit", "edit-journal-voucher")}
      ${toolbarButton("Delete", "delete-journal-voucher")}
      ${toolbarButton("Print", "print-journal-voucher")}
      ${toolbarButton("Close", "close-account-action")}
      <span class="toolbar-spacer"></span>
      <label class="rate-inline"><span>Gold Rate</span><input value="${activeGoldRate()}" readonly /></label>
    </div>
  `;
}

function journalVoucherHeader(record) {
  return `
    <div class="transaction-entry-header bank-transaction-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Voucher No, Ref No</span><span class="field-pair">${journalField("voucherNo", record.voucherNo)}${journalField("refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${journalField("date", toDateInputValue(record.date), "date")}${journalField("time", record.time)}</span></label>
      </div>
      <div class="classic-fields right">
        ${journalSelect("costCenter", "Cost Center", bankCostCenters(), record.costCenter)}
        ${journalSelect("preparedBy", "Prepared By", bankStaffOptions(), record.preparedBy)}
      </div>
    </div>
  `;
}

function journalField(field, value = "", inputType = "text") {
  return `<input data-journal-field="${field}" type="${inputType}" value="${escapeHtml(value ?? "")}" />`;
}

function journalSelect(field, label, options, selected) {
  const unique = [...new Set([...(options || []), selected].filter(Boolean))];
  return `<label class="classic-field"><span>${label}</span><select data-journal-field="${field}">${unique.map((option) => `<option ${option === selected ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select></label>`;
}

function journalVoucherEntryRow(record) {
  const entry = normalizeJournalVoucherLine(record.entry || {});
  const heads = bankAccountHeadOptions();
  return `
    <datalist id="journal-account-options">${heads.map((account) => `<option value="${account.name}" data-id="${account.id}"></option>`).join("")}</datalist>
    <div class="bank-transaction-entry-wrap">
      <table class="bank-transaction-entry-grid">
        <colgroup>
          <col style="width: 140px" /><col style="width: 340px" /><col style="width: 150px" /><col style="width: 150px" /><col style="width: 260px" /><col style="width: 82px" />
        </colgroup>
        <thead><tr><th>ID</th><th>Account Head</th><th>Debit</th><th>Credit</th><th>Remark</th><th></th></tr></thead>
        <tbody>
          <tr>
            <td><input data-journal-entry-field="accountId" value="${entry.accountId}" /></td>
            <td><input list="journal-account-options" data-journal-entry-field="accountHead" value="${entry.accountHead}" /></td>
            <td><input class="numeric" data-journal-entry-field="debit" type="number" value="${moneyValue(entry.debit)}" /></td>
            <td><input class="numeric" data-journal-entry-field="credit" type="number" value="${moneyValue(entry.credit)}" /></td>
            <td><input data-journal-entry-field="remark" value="${entry.remark}" /></td>
            <td><button class="compact-action" data-action="add-journal-voucher-line">Add</button></td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function journalVoucherTable(record) {
  const rows = (record.lines || []).map((line) => normalizeJournalVoucherLine(line));
  return `
    <div class="table-wrap bank-transaction-table-wrap">
      <table class="bank-transaction-table">
        <colgroup>
          <col style="width: 52px" /><col style="width: 44px" /><col style="width: 140px" /><col style="width: 340px" /><col style="width: 150px" /><col style="width: 150px" /><col style="width: 260px" />
        </colgroup>
        <thead><tr><th>Sl</th><th>X</th><th>ID</th><th>Account Head</th><th>Debit</th><th>Credit</th><th>Remark</th></tr></thead>
        <tbody>
          ${rows.map((line, index) => `
            <tr>
              <td>${index + 1}</td>
              <td><button class="line-delete" data-action="delete-journal-voucher-line" data-index="${index}" title="Remove row">x</button></td>
              <td><input data-journal-line="${index}" data-journal-line-field="accountId" value="${escapeHtml(line.accountId)}" /></td>
              <td><input list="journal-account-options" data-journal-line="${index}" data-journal-line-field="accountHead" value="${escapeHtml(line.accountHead)}" /></td>
              <td><input class="numeric" data-journal-line="${index}" data-journal-line-field="debit" type="number" value="${moneyValue(line.debit)}" /></td>
              <td><input class="numeric" data-journal-line="${index}" data-journal-line-field="credit" type="number" value="${moneyValue(line.credit)}" /></td>
              <td><input data-journal-line="${index}" data-journal-line-field="remark" value="${escapeHtml(line.remark)}" /></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function journalVoucherTotalStrip(financials) {
  return `<div class="bank-transaction-total-strip"><strong>Total Amount</strong><output>${moneyValue(financials.totalDebit)}</output><output>${moneyValue(financials.totalCredit)}</output></div>`;
}

function journalVoucherFooter(record) {
  return `
    <div class="bank-transaction-footer">
      <div class="bank-transaction-checks">
        <label><input type="checkbox" data-journal-field="rateFixed" ${record.rateFixed ? "checked" : ""} /> Rate Fixed</label>
        <label><input type="checkbox" data-journal-field="ignoreReverseAccount" ${record.ignoreReverseAccount ? "checked" : ""} /> Ignore Rev.Acc</label>
      </div>
      <label class="bank-transaction-narration"><span>Narration</span><textarea data-journal-field="narration">${escapeHtml(record.narration || "")}</textarea></label>
    </div>
  `;
}

function cashVoucherStorageKey(type) {
  return type === "payment" ? "cashPayments" : "cashReceipts";
}

function cashVoucherTitle(type) {
  return type === "payment" ? "Cash Payment (Normal)" : "Cash Receipt (Normal)";
}

function cashVoucherView(type) {
  return type === "payment" ? "Cash Payment" : "Cash Receipt";
}

function defaultCashVoucherLine(type = "receipt") {
  return {
    id: crypto.randomUUID(),
    headId: "",
    accountHead: "",
    amount: 0,
    discount: type === "receipt" ? 0 : 0,
    remarks: "",
    voucherNo: "",
    voucherDate: toDateInputValue(new Date())
  };
}

function normalizeCashVoucherLine(line = {}, type = "receipt") {
  return {
    id: line.id || crypto.randomUUID(),
    headId: line.headId || "",
    accountHead: line.accountHead || "",
    amount: Number(line.amount || 0),
    discount: type === "receipt" ? Number(line.discount || 0) : 0,
    remarks: line.remarks || "",
    voucherNo: line.voucherNo || "",
    voucherDate: toDateInputValue(line.voucherDate || new Date())
  };
}

function defaultCashVoucher(type = "receipt") {
  const today = toDateInputValue(new Date());
  const staff = bankStaffOptions()[0] || "";
  return normalizeCashVoucher({
    id: crypto.randomUUID(),
    type,
    voucherNo: "",
    refNo: "",
    date: today,
    time: nowTimeWithSeconds(),
    preparedBy: staff,
    costCenter: bankCostCenters()[0] || "cost1",
    cashAccount: "Cash in Hand",
    handledBy: staff,
    openingBalance: 0,
    entry: defaultCashVoucherLine(type),
    lines: [],
    showAllAccount: true,
    enableCashAccount: false,
    noPrint: false,
    rateFixed: false,
    narration: ""
  }, type);
}

function normalizeCashVoucher(record = {}, type = "receipt") {
  const today = toDateInputValue(new Date());
  const staff = bankStaffOptions()[0] || "";
  const lines = (record.lines || []).map((line) => normalizeCashVoucherLine(line, type));
  const clean = {
    id: record.id || crypto.randomUUID(),
    type: record.type || type,
    voucherNo: record.voucherNo || "",
    refNo: record.refNo || "",
    date: toDateInputValue(record.date || today),
    time: record.time || nowTimeWithSeconds(),
    preparedBy: record.preparedBy || staff,
    costCenter: record.costCenter || bankCostCenters()[0] || "cost1",
    cashAccount: record.cashAccount || "Cash in Hand",
    handledBy: record.handledBy || staff,
    openingBalance: Number(record.openingBalance || 0),
    entry: normalizeCashVoucherLine(record.entry || defaultCashVoucherLine(type), type),
    lines,
    showAllAccount: record.showAllAccount !== undefined ? Boolean(record.showAllAccount) : true,
    enableCashAccount: Boolean(record.enableCashAccount),
    noPrint: Boolean(record.noPrint),
    rateFixed: Boolean(record.rateFixed),
    narration: record.narration || ""
  };
  return { ...clean, ...cashVoucherFinancials(clean, type) };
}

function cashVoucherFinancials(record = {}, type = "receipt") {
  const lines = (record.lines || []).map((line) => normalizeCashVoucherLine(line, type));
  const grossAmount = sumBy(lines, "amount");
  const discountAmount = type === "receipt" ? sumBy(lines, "discount") : 0;
  const totalAmount = Math.max(0, grossAmount - discountAmount);
  const openingBalance = Number(record.openingBalance || 0);
  const closingBalance = type === "payment" ? openingBalance - totalAmount : openingBalance + totalAmount;
  return { grossAmount, discountAmount, totalAmount, openingBalance, closingBalance };
}

function cashVoucherDraft(type) {
  if (!cashVoucherDrafts[type]) {
    cashVoucherDrafts[type] = normalizeCashVoucher(state[cashVoucherStorageKey(type)]?.[0] || defaultCashVoucher(type), type);
  }
  return cashVoucherDrafts[type];
}

function cashVoucherScreen(type) {
  const record = cashVoucherDraft(type);
  const financials = cashVoucherFinancials(record, type);
  return `
    <section class="clean-entry-shell bank-transaction-shell cash-voucher-shell" data-cash-voucher-type="${type}">
      ${cashVoucherToolbar(type)}
      ${cashVoucherHeader(type, record)}
      <div class="bank-transaction-table-panel">
        ${cashVoucherEntryRow(type, record)}
        ${cashVoucherTable(type, record)}
      </div>
      ${cashVoucherTotalStrip(type, financials)}
      ${cashVoucherFooter(type, record)}
    </section>
  `;
}

function cashVoucherToolbar(type) {
  return `
    <div class="entry-actions body-toolbar bank-transaction-toolbar">
      ${toolbarButton("Save", `save-cash-voucher-${type}`)}
      ${toolbarButton("Refresh", `refresh-cash-voucher-${type}`)}
      ${toolbarButton("Edit", `edit-cash-voucher-${type}`)}
      ${toolbarButton("Delete", `delete-cash-voucher-${type}`)}
      ${toolbarButton("Print", `print-cash-voucher-${type}`)}
      ${toolbarButton("Close", "close-account-action")}
      <span class="toolbar-spacer"></span>
      <label class="rate-inline"><span>Gold Rate</span><input value="${activeGoldRate()}" readonly /></label>
    </div>
  `;
}

function cashVoucherHeader(type, record) {
  const handledLabel = type === "payment" ? "Paid By" : "Received By";
  return `
    <div class="transaction-entry-header bank-transaction-header cash-voucher-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Voucher No, Ref No</span><span class="field-pair">${cashVoucherField(type, "voucherNo", record.voucherNo)}${cashVoucherField(type, "refNo", record.refNo)}</span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair">${cashVoucherField(type, "date", toDateInputValue(record.date), "date")}${cashVoucherField(type, "time", record.time)}</span></label>
        ${cashVoucherSelect(type, "preparedBy", "Prepared By", bankStaffOptions(), record.preparedBy)}
      </div>
      <div class="classic-fields right">
        ${cashVoucherSelect(type, "costCenter", "Cost Center", bankCostCenters(), record.costCenter)}
        ${cashVoucherSelect(type, "cashAccount", "Cash Account", ["Cash in Hand", "Scheme Cash"], record.cashAccount, !record.enableCashAccount)}
        ${cashVoucherSelect(type, "handledBy", handledLabel, bankStaffOptions(), record.handledBy)}
      </div>
    </div>
  `;
}

function cashVoucherField(type, field, value = "", inputType = "text") {
  return `<input data-cash-voucher-type="${type}" data-cash-voucher-field="${field}" type="${inputType}" value="${value ?? ""}" />`;
}

function cashVoucherSelect(type, field, label, options, selected, disabled = false) {
  return `<label class="classic-field"><span>${label}</span>${cashVoucherSelectOnly(type, field, options, selected, disabled)}</label>`;
}

function cashVoucherSelectOnly(type, field, options, selected, disabled = false) {
  const unique = [...new Set((options || []).filter(Boolean))];
  return `<select data-cash-voucher-type="${type}" data-cash-voucher-field="${field}" ${disabled ? "disabled" : ""}>${unique.map((option) => `<option ${option === selected ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function cashVoucherEntryRow(type, record) {
  const entry = normalizeCashVoucherLine(record.entry || {}, type);
  const heads = bankAccountHeadOptions();
  const listId = `cash-voucher-head-options-${type}`;
  const discountHead = type === "receipt" ? `<th>Discount</th>` : "";
  const discountCell = type === "receipt" ? `<td><input class="numeric" data-cash-voucher-type="${type}" data-cash-voucher-entry-field="discount" type="number" value="${moneyValue(entry.discount)}" /></td>` : "";
  return `
    <datalist id="${listId}">${heads.map((account) => `<option value="${account.name}" data-id="${account.id}"></option>`).join("")}</datalist>
    <div class="bank-transaction-entry-wrap">
      <table class="bank-transaction-entry-grid cash-voucher-entry-grid ${type}">
        <colgroup>
          <col style="width: 130px" /><col style="width: 330px" /><col style="width: 140px" />${type === "receipt" ? '<col style="width: 120px" />' : ""}<col style="width: 220px" /><col style="width: 130px" /><col style="width: 140px" /><col style="width: 82px" />
        </colgroup>
        <thead><tr><th>Head ID</th><th>Account Head</th><th>Amount</th>${discountHead}<th>Remarks</th><th>Voucher No</th><th>Voucher Date</th><th></th></tr></thead>
        <tbody>
          <tr>
            <td><input data-cash-voucher-type="${type}" data-cash-voucher-entry-field="headId" value="${entry.headId}" /></td>
            <td><input list="${listId}" data-cash-voucher-type="${type}" data-cash-voucher-entry-field="accountHead" value="${entry.accountHead}" /></td>
            <td><input class="numeric" data-cash-voucher-type="${type}" data-cash-voucher-entry-field="amount" type="number" value="${moneyValue(entry.amount)}" /></td>
            ${discountCell}
            <td><input data-cash-voucher-type="${type}" data-cash-voucher-entry-field="remarks" value="${entry.remarks}" /></td>
            <td><input data-cash-voucher-type="${type}" data-cash-voucher-entry-field="voucherNo" value="${entry.voucherNo}" /></td>
            <td><input data-cash-voucher-type="${type}" data-cash-voucher-entry-field="voucherDate" type="date" value="${toDateInputValue(entry.voucherDate)}" /></td>
            <td><button class="compact-action" data-action="add-cash-voucher-line-${type}">Add</button></td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function cashVoucherTable(type, record) {
  const rows = (record.lines || []).map((line) => normalizeCashVoucherLine(line, type));
  const discountHead = type === "receipt" ? "<th>Discount</th>" : "";
  return `
    <div class="table-wrap bank-transaction-table-wrap">
      <table class="bank-transaction-table cash-voucher-table ${type}">
        <colgroup>
          <col style="width: 52px" /><col style="width: 44px" /><col style="width: 130px" /><col style="width: 330px" /><col style="width: 140px" />${type === "receipt" ? '<col style="width: 120px" />' : ""}<col style="width: 220px" /><col style="width: 130px" /><col style="width: 140px" />
        </colgroup>
        <thead><tr><th>Sl#</th><th></th><th>Head ID</th><th>Account Head</th><th>Amount</th>${discountHead}<th>Remarks</th><th>Voucher No</th><th>Voucher Date</th></tr></thead>
        <tbody>
          ${rows.map((line, index) => `
            <tr>
              <td>${index + 1}</td>
              <td><button class="line-delete" data-action="delete-cash-voucher-line-${type}" data-index="${index}" title="Remove row">x</button></td>
              <td><input data-cash-voucher-type="${type}" data-cash-voucher-line="${index}" data-cash-voucher-line-field="headId" value="${line.headId}" /></td>
              <td><input data-cash-voucher-type="${type}" data-cash-voucher-line="${index}" data-cash-voucher-line-field="accountHead" value="${line.accountHead}" /></td>
              <td><input class="numeric" data-cash-voucher-type="${type}" data-cash-voucher-line="${index}" data-cash-voucher-line-field="amount" type="number" value="${moneyValue(line.amount)}" /></td>
              ${type === "receipt" ? `<td><input class="numeric" data-cash-voucher-type="${type}" data-cash-voucher-line="${index}" data-cash-voucher-line-field="discount" type="number" value="${moneyValue(line.discount)}" /></td>` : ""}
              <td><input data-cash-voucher-type="${type}" data-cash-voucher-line="${index}" data-cash-voucher-line-field="remarks" value="${line.remarks}" /></td>
              <td><input data-cash-voucher-type="${type}" data-cash-voucher-line="${index}" data-cash-voucher-line-field="voucherNo" value="${line.voucherNo}" /></td>
              <td><input data-cash-voucher-type="${type}" data-cash-voucher-line="${index}" data-cash-voucher-line-field="voucherDate" type="date" value="${toDateInputValue(line.voucherDate)}" /></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function cashVoucherTotalStrip(type, financials) {
  if (type === "payment") {
    return `<div class="bank-transaction-total-strip cash-voucher-total-strip payment"><strong>Total Amount</strong><output>${moneyValue(financials.totalAmount)}</output><span>-</span></div>`;
  }
  return `
    <div class="bank-transaction-total-strip cash-voucher-total-strip receipt">
      <strong>Total Amount</strong><output>${moneyValue(financials.totalAmount)}</output>
      <span>Opening</span><output class="cash-voucher-numeric-danger">${moneyValue(financials.openingBalance)}</output>
      <span>Closing</span><output class="cash-voucher-numeric-danger">${moneyValue(financials.closingBalance)}</output>
    </div>
  `;
}

function cashVoucherFooter(type, record) {
  return `
    <div class="bank-transaction-footer cash-voucher-footer">
      <div class="bank-transaction-checks">
        <label><input type="checkbox" data-cash-voucher-type="${type}" data-cash-voucher-field="showAllAccount" ${record.showAllAccount ? "checked" : ""} /> Show All Account</label>
        <label><input type="checkbox" data-cash-voucher-type="${type}" data-cash-voucher-field="noPrint" ${record.noPrint ? "checked" : ""} /> <strong>No Print</strong></label>
        <label><input type="checkbox" data-cash-voucher-type="${type}" data-cash-voucher-field="enableCashAccount" ${record.enableCashAccount ? "checked" : ""} /> Enable Cash A/c</label>
        <label><input type="checkbox" data-cash-voucher-type="${type}" data-cash-voucher-field="rateFixed" ${record.rateFixed ? "checked" : ""} /> Rate Fixed</label>
      </div>
      <label class="bank-transaction-narration"><span>Narration</span><textarea data-cash-voucher-type="${type}" data-cash-voucher-field="narration">${record.narration || ""}</textarea></label>
    </div>
  `;
}

function defaultDirectEntryLine() {
  return {
    id: crypto.randomUUID(),
    date: toDateInputValue(new Date()),
    accountHead: "",
    receipt: 0,
    payment: 0,
    remark: ""
  };
}

function normalizeDirectEntryLine(line = {}) {
  return {
    id: line.id || crypto.randomUUID(),
    date: toDateInputValue(line.date || new Date()),
    accountHead: line.accountHead || "",
    receipt: Number(line.receipt || 0),
    payment: Number(line.payment || 0),
    remark: line.remark || ""
  };
}

function defaultDirectEntry() {
  const today = toDateInputValue(new Date());
  return normalizeDirectEntry({
    id: crypto.randomUUID(),
    entryNo: `DE${String((state?.directEntries || []).length + 1).padStart(5, "0")}`,
    mode: "Cash",
    costCenter: bankCostCenters()[0] || "cost1",
    cashBank: "Cash in Hand",
    preparedBy: bankStaffOptions()[0] || "",
    repeatLastHead: false,
    repeatLastNarration: false,
    entry: { ...defaultDirectEntryLine(), date: today },
    lines: []
  });
}

function normalizeDirectEntry(record = {}) {
  const lines = (record.lines || []).map(normalizeDirectEntryLine);
  const clean = {
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "",
    mode: record.mode || "Cash",
    costCenter: record.costCenter || bankCostCenters()[0] || "cost1",
    cashBank: record.cashBank || "Cash in Hand",
    preparedBy: record.preparedBy || bankStaffOptions()[0] || "",
    repeatLastHead: Boolean(record.repeatLastHead),
    repeatLastNarration: Boolean(record.repeatLastNarration),
    entry: normalizeDirectEntryLine(record.entry || defaultDirectEntryLine()),
    lines
  };
  return { ...clean, ...directEntryFinancials(clean) };
}

function directEntryFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizeDirectEntryLine);
  const totalReceipt = sumField(lines, "receipt");
  const totalPayment = sumField(lines, "payment");
  return {
    totalReceipt,
    totalPayment,
    balance: totalReceipt - totalPayment
  };
}

function directEntryRecord() {
  directEntryDraft = normalizeDirectEntry(directEntryDraft || state.directEntries?.[0] || defaultDirectEntry());
  return directEntryDraft;
}

function directEntryScreen() {
  const record = directEntryRecord();
  const financials = directEntryFinancials(record);
  return `
    <section class="clean-entry-shell account-entry-shell direct-entry-shell">
      <div class="entry-actions body-toolbar account-entry-toolbar">
        ${toolbarButton("Save F9", "save-direct-entry")}
        ${toolbarButton("Refresh", "refresh-direct-entry")}
        ${toolbarButton("Close", "close-account-action")}
      </div>
      ${directEntryHeader(record)}
      <div class="account-entry-table-panel">
        ${directEntryEntryRow(record)}
        ${directEntryTable(record)}
      </div>
      <div class="account-entry-total-strip three">
        <span>Receipt Total</span><output>${moneyValue(financials.totalReceipt)}</output>
        <span>Payment Total</span><output>${moneyValue(financials.totalPayment)}</output>
        <strong>Balance</strong><output>${moneyValue(financials.balance)}</output>
      </div>
    </section>
  `;
}

function directEntryHeader(record) {
  const bankAccounts = ["Cash in Hand", ...bankAccountOptions(), "Scheme Cash"];
  return `
    <div class="account-entry-header direct-entry-header">
      <div class="direct-entry-mode">
        ${["Cash", "Bank", "Cash & Bank"].map((mode) => `<label><input type="radio" name="direct-entry-mode" data-direct-entry-field="mode" value="${mode}" ${record.mode === mode ? "checked" : ""} /> ${mode}</label>`).join("")}
      </div>
      <div class="classic-fields">
        ${directSelect("costCenter", "Cost Center", bankCostCenters(), record.costCenter)}
        ${directSelect("cashBank", "Cash/Bank", bankAccounts, record.cashBank)}
      </div>
      <div class="classic-fields">
        ${directSelect("preparedBy", "Prepared By", bankStaffOptions(), record.preparedBy)}
        <label class="plain-check"><input type="checkbox" data-direct-entry-field="repeatLastHead" ${record.repeatLastHead ? "checked" : ""} /> Repeat Last Head</label>
        <label class="plain-check"><input type="checkbox" data-direct-entry-field="repeatLastNarration" ${record.repeatLastNarration ? "checked" : ""} /> Repeat Last Narration</label>
      </div>
    </div>
  `;
}

function directEntryEntryRow(record) {
  const entry = normalizeDirectEntryLine(record.entry || {});
  const listId = "direct-entry-account-heads";
  const heads = bankAccountHeadOptions();
  return `
    <datalist id="${listId}">${heads.map((account) => `<option value="${account.name}"></option>`).join("")}</datalist>
    <div class="account-entry-entry-wrap">
      <table class="account-entry-grid direct-entry-grid">
        <colgroup>
          <col style="width: 150px" /><col style="width: 340px" /><col style="width: 120px" /><col style="width: 120px" /><col style="width: 360px" /><col style="width: 86px" />
        </colgroup>
        <thead><tr><th>Date</th><th>Account Head</th><th>Receipt</th><th>Payment</th><th>Remark</th><th></th></tr></thead>
        <tbody><tr>
          <td><input type="date" data-direct-entry-entry-field="date" value="${entry.date}" /></td>
          <td><input list="${listId}" data-direct-entry-entry-field="accountHead" value="${entry.accountHead}" /></td>
          <td><input class="numeric" type="number" data-direct-entry-entry-field="receipt" value="${moneyValue(entry.receipt)}" /></td>
          <td><input class="numeric" type="number" data-direct-entry-entry-field="payment" value="${moneyValue(entry.payment)}" /></td>
          <td><input data-direct-entry-entry-field="remark" value="${entry.remark}" /></td>
          <td><button class="compact-action" data-action="add-direct-entry-line">Add</button></td>
        </tr></tbody>
      </table>
    </div>
  `;
}

function directEntryTable(record) {
  const rows = (record.lines || []).map(normalizeDirectEntryLine);
  return `
    <div class="table-wrap account-entry-table-wrap">
      <table class="account-entry-table direct-entry-table">
        <colgroup>
          <col style="width: 52px" /><col style="width: 44px" /><col style="width: 150px" /><col style="width: 340px" /><col style="width: 120px" /><col style="width: 120px" /><col style="width: 360px" />
        </colgroup>
        <thead><tr><th>SL</th><th>X</th><th>Date</th><th>Account Head</th><th>Receipt</th><th>Payment</th><th>Remark</th></tr></thead>
        <tbody>
          ${rows.map((line, index) => `
            <tr>
              <td>${index + 1}</td>
              <td><button class="line-delete" data-action="delete-direct-entry-line" data-index="${index}" title="Remove row">x</button></td>
              <td><input type="date" data-direct-entry-line="${index}" data-direct-entry-line-field="date" value="${line.date}" /></td>
              <td><input data-direct-entry-line="${index}" data-direct-entry-line-field="accountHead" value="${line.accountHead}" /></td>
              <td><input class="numeric" type="number" data-direct-entry-line="${index}" data-direct-entry-line-field="receipt" value="${moneyValue(line.receipt)}" /></td>
              <td><input class="numeric" type="number" data-direct-entry-line="${index}" data-direct-entry-line-field="payment" value="${moneyValue(line.payment)}" /></td>
              <td><input data-direct-entry-line="${index}" data-direct-entry-line-field="remark" value="${line.remark}" /></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function directSelect(field, label, options, selected) {
  const unique = [...new Set((options || []).filter(Boolean))];
  return `<label class="classic-field"><span>${label}</span><select data-direct-entry-field="${field}">${unique.map((option) => `<option ${option === selected ? "selected" : ""}>${option}</option>`).join("")}</select></label>`;
}

function expenseSupplierOptions() {
  return [...new Set([
    ...(state?.parties || []).filter((party) => party.type === "Supplier").map((party) => party.name).filter(Boolean),
    "AJAYA KUMAR",
    "NALUKANDATHIL JEWELLERS"
  ])];
}

function defaultExpenseEntryLine() {
  return {
    id: crypto.randomUUID(),
    ledgerHead: "",
    billNo: "",
    billDate: toDateInputValue(new Date()),
    hsnCode: "",
    taxable: 0,
    gst: 0,
    tdsPercent: 0,
    tds: 0,
    total: 0,
    remarks: ""
  };
}

function normalizeExpenseEntryLine(line = {}) {
  const taxable = Number(line.taxable || 0);
  const gst = Number(line.gst || 0);
  const tdsPercent = Number(line.tdsPercent || 0);
  const tds = Number(line.tds || (taxable * tdsPercent / 100) || 0);
  return {
    id: line.id || crypto.randomUUID(),
    ledgerHead: line.ledgerHead || "",
    billNo: line.billNo || "",
    billDate: toDateInputValue(line.billDate || new Date()),
    hsnCode: line.hsnCode || "",
    taxable,
    gst,
    tdsPercent,
    tds,
    total: Number(line.total || (taxable + gst - tds) || 0),
    remarks: line.remarks || ""
  };
}

function defaultExpenseEntry() {
  const today = toDateInputValue(new Date());
  return normalizeExpenseEntry({
    id: crypto.randomUUID(),
    entryNo: `EX${String((state?.expenseEntries || []).length + 1).padStart(5, "0")}`,
    refNo: "",
    date: today,
    time: nowTimeWithSeconds(),
    costCenter: bankCostCenters()[0] || "cost1",
    cashAccount: "Cash in Hand",
    remarks: "",
    supplier: "",
    gstin: "",
    preparedBy: bankStaffOptions()[0] || "",
    supplierType: "Local",
    paymentMode: "Cash",
    entry: defaultExpenseEntryLine(),
    lines: []
  });
}

function normalizeExpenseEntry(record = {}) {
  const lines = (record.lines || []).map(normalizeExpenseEntryLine);
  const clean = {
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "",
    refNo: record.refNo || "",
    date: toDateInputValue(record.date || new Date()),
    time: record.time || nowTimeWithSeconds(),
    costCenter: record.costCenter || bankCostCenters()[0] || "cost1",
    cashAccount: record.cashAccount || "Cash in Hand",
    remarks: record.remarks || "",
    supplier: record.supplier || "",
    gstin: record.gstin || "",
    preparedBy: record.preparedBy || bankStaffOptions()[0] || "",
    supplierType: record.supplierType || "Local",
    paymentMode: record.paymentMode || "Cash",
    entry: normalizeExpenseEntryLine(record.entry || defaultExpenseEntryLine()),
    lines
  };
  return { ...clean, ...expenseEntryFinancials(clean) };
}

function expenseEntryFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizeExpenseEntryLine);
  const billAmount = sumField(lines, "taxable");
  const gstAmount = sumField(lines, "gst");
  const tdsAmount = sumField(lines, "tds");
  const invoiceTotal = sumField(lines, "total");
  return { billAmount, gstAmount, tdsAmount, invoiceTotal };
}

function expenseEntryRecord() {
  expenseEntryDraft = normalizeExpenseEntry(expenseEntryDraft || state.expenseEntries?.[0] || defaultExpenseEntry());
  return expenseEntryDraft;
}

function expenseEntryScreen() {
  const record = expenseEntryRecord();
  const financials = expenseEntryFinancials(record);
  return `
    <section class="clean-entry-shell account-entry-shell expense-entry-shell">
      <div class="entry-actions body-toolbar account-entry-toolbar">
        ${toolbarButton("Refresh", "refresh-expense-entry")}
        ${toolbarButton("Save F9", "save-expense-entry")}
        ${toolbarButton("Edit", "edit-expense-entry")}
        ${toolbarButton("Delete", "delete-expense-entry")}
        ${toolbarButton("Close", "close-account-action")}
      </div>
      ${expenseEntryHeader(record)}
      <div class="account-entry-table-panel">
        ${expenseEntryEntryRow(record)}
        ${expenseEntryTable(record)}
      </div>
      <div class="expense-entry-summary">
        <span>Bill Amount</span><output>${moneyValue(financials.billAmount)}</output>
        <span>GST</span><output>${moneyValue(financials.gstAmount)}</output>
        <span>TDS</span><output>${moneyValue(financials.tdsAmount)}</output>
        <strong>Invoice Total</strong><output>${moneyValue(financials.invoiceTotal)}</output>
      </div>
    </section>
  `;
}

function expenseEntryHeader(record) {
  return `
    <div class="account-entry-header expense-entry-header">
      <fieldset>
        <legend>Entry Details</legend>
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-expense-entry-field="entryNo" value="${record.entryNo}" /><input data-expense-entry-field="refNo" value="${record.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Entry Date, Time</span><span class="field-pair"><input type="date" data-expense-entry-field="date" value="${record.date}" /><input data-expense-entry-field="time" value="${record.time}" /></span></label>
        ${expenseSelect("costCenter", "Cost Center", bankCostCenters(), record.costCenter)}
        ${expenseSelect("cashAccount", "Cash Account", ["Cash in Hand", ...bankAccountOptions()], record.cashAccount)}
      </fieldset>
      <fieldset>
        <legend>Remarks</legend>
        <textarea data-expense-entry-field="remarks">${record.remarks || ""}</textarea>
      </fieldset>
      <fieldset>
        <legend>Supplier Details</legend>
        ${expenseInputWithList("supplier", "Supplier", expenseSupplierOptions(), record.supplier)}
        <label class="classic-field"><span>GSTIN</span><input data-expense-entry-field="gstin" value="${record.gstin}" /></label>
        ${expenseSelect("preparedBy", "Prepared By", bankStaffOptions(), record.preparedBy)}
        <div class="expense-type-row">
          ${expenseSelect("supplierType", "Type", ["Local", "Interstate", "Unregistered"], record.supplierType)}
          ${["Cash", "Credit"].map((mode) => `<label><input type="radio" name="expense-payment-mode" data-expense-entry-field="paymentMode" value="${mode}" ${record.paymentMode === mode ? "checked" : ""} /> ${mode}</label>`).join("")}
        </div>
      </fieldset>
    </div>
  `;
}

function expenseEntryEntryRow(record) {
  const entry = normalizeExpenseEntryLine(record.entry || {});
  const listId = "expense-ledger-heads";
  const heads = bankAccountHeadOptions();
  return `
    <datalist id="${listId}">${heads.map((account) => `<option value="${account.name}"></option>`).join("")}</datalist>
    <div class="account-entry-entry-wrap">
      <table class="account-entry-grid expense-entry-grid">
        <colgroup>
          <col style="width: 300px" /><col style="width: 110px" /><col style="width: 120px" /><col style="width: 120px" /><col style="width: 100px" /><col style="width: 90px" /><col style="width: 90px" /><col style="width: 90px" /><col style="width: 110px" /><col style="width: 260px" /><col style="width: 86px" />
        </colgroup>
        <thead><tr><th>Ledger Head</th><th>Bill No</th><th>Bill Date</th><th>HSN Code</th><th>Taxable</th><th>GST</th><th>TDS%</th><th>TDS</th><th>Total</th><th>Remarks</th><th></th></tr></thead>
        <tbody><tr>
          <td><input list="${listId}" data-expense-entry-entry-field="ledgerHead" value="${entry.ledgerHead}" /></td>
          <td><input data-expense-entry-entry-field="billNo" value="${entry.billNo}" /></td>
          <td><input type="date" data-expense-entry-entry-field="billDate" value="${entry.billDate}" /></td>
          <td><input data-expense-entry-entry-field="hsnCode" value="${entry.hsnCode}" /></td>
          <td><input class="numeric" type="number" data-expense-entry-entry-field="taxable" value="${moneyValue(entry.taxable)}" /></td>
          <td><input class="numeric" type="number" data-expense-entry-entry-field="gst" value="${moneyValue(entry.gst)}" /></td>
          <td><input class="numeric" type="number" data-expense-entry-entry-field="tdsPercent" value="${moneyValue(entry.tdsPercent)}" /></td>
          <td><input class="numeric" type="number" data-expense-entry-entry-field="tds" value="${moneyValue(entry.tds)}" /></td>
          <td><input class="numeric auto-field" value="${moneyValue(entry.total)}" readonly /></td>
          <td><input data-expense-entry-entry-field="remarks" value="${entry.remarks}" /></td>
          <td><button class="compact-action" data-action="add-expense-entry-line">Add</button></td>
        </tr></tbody>
      </table>
    </div>
  `;
}

function expenseEntryTable(record) {
  const rows = (record.lines || []).map(normalizeExpenseEntryLine);
  return `
    <div class="table-wrap account-entry-table-wrap">
      <table class="account-entry-table expense-entry-table">
        <colgroup>
          <col style="width: 52px" /><col style="width: 44px" /><col style="width: 300px" /><col style="width: 110px" /><col style="width: 120px" /><col style="width: 120px" /><col style="width: 100px" /><col style="width: 90px" /><col style="width: 90px" /><col style="width: 90px" /><col style="width: 110px" /><col style="width: 260px" />
        </colgroup>
        <thead><tr><th>SL</th><th>X</th><th>Ledger Head</th><th>Bill No</th><th>Bill Date</th><th>HSN Code</th><th>Taxable</th><th>GST</th><th>TDS%</th><th>TDS</th><th>Total</th><th>Remarks</th></tr></thead>
        <tbody>
          ${rows.map((line, index) => `
            <tr>
              <td>${index + 1}</td>
              <td><button class="line-delete" data-action="delete-expense-entry-line" data-index="${index}" title="Remove row">x</button></td>
              <td><input data-expense-entry-line="${index}" data-expense-entry-line-field="ledgerHead" value="${line.ledgerHead}" /></td>
              <td><input data-expense-entry-line="${index}" data-expense-entry-line-field="billNo" value="${line.billNo}" /></td>
              <td><input type="date" data-expense-entry-line="${index}" data-expense-entry-line-field="billDate" value="${line.billDate}" /></td>
              <td><input data-expense-entry-line="${index}" data-expense-entry-line-field="hsnCode" value="${line.hsnCode}" /></td>
              <td><input class="numeric" type="number" data-expense-entry-line="${index}" data-expense-entry-line-field="taxable" value="${moneyValue(line.taxable)}" /></td>
              <td><input class="numeric" type="number" data-expense-entry-line="${index}" data-expense-entry-line-field="gst" value="${moneyValue(line.gst)}" /></td>
              <td><input class="numeric" type="number" data-expense-entry-line="${index}" data-expense-entry-line-field="tdsPercent" value="${moneyValue(line.tdsPercent)}" /></td>
              <td><input class="numeric" type="number" data-expense-entry-line="${index}" data-expense-entry-line-field="tds" value="${moneyValue(line.tds)}" /></td>
              <td><input class="numeric auto-field" value="${moneyValue(line.total)}" readonly /></td>
              <td><input data-expense-entry-line="${index}" data-expense-entry-line-field="remarks" value="${line.remarks}" /></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function expenseSelect(field, label, options, selected) {
  const unique = [...new Set((options || []).filter(Boolean))];
  return `<label class="classic-field"><span>${label}</span><select data-expense-entry-field="${field}">${unique.map((option) => `<option ${option === selected ? "selected" : ""}>${option}</option>`).join("")}</select></label>`;
}

function expenseInputWithList(field, label, options, value) {
  const listId = `expense-${field}-options`;
  return `<label class="classic-field"><span>${label}</span><input list="${listId}" data-expense-entry-field="${field}" value="${value || ""}" /><datalist id="${listId}">${options.map((option) => `<option value="${option}"></option>`).join("")}</datalist></label>`;
}

const CUSTOM_VOUCHER_ACCOUNT_TYPES = ["Receivable", "Payable"];
const CUSTOM_VOUCHER_SETTLEMENT_TYPES = ["One Time", "Monthly", "Quarterly", "Yearly"];

function customVoucherDescriptions() {
  const fromMasters = (state?.accountMasters || seed.accountMasters || []).map((item) => item.accountName).filter(Boolean);
  return [...new Set(["", "Rent", "Salary", "Insurance", "Electricity", "Shop Expense", "Interest", "Commission", ...fromMasters])];
}

function customVoucherParties(accountType = "Receivable") {
  const partyType = accountType === "Payable" ? "Supplier" : "Customer";
  return (state?.parties || []).filter((party) => party.type === partyType).map((party) => party.name).filter(Boolean);
}

function defaultCustomVoucherEntryLine() {
  const today = toDateInputValue(new Date());
  return {
    description: "",
    settlementType: "One Time",
    amount: 0,
    nos: 1,
    paymentDate: today,
    remarks: ""
  };
}

function defaultCustomVoucher() {
  const today = toDateInputValue(new Date());
  const staff = (state?.staffs || []).find((item) => item.name === "ABDUL SALAM AP") || state?.staffs?.[0] || seed.staffs[0];
  const partyName = customVoucherParties("Receivable")[0] || "";
  return {
    id: crypto.randomUUID(),
    entryNo: `CV${String((state?.customVouchers || []).length + 1).padStart(5, "0")}`,
    refNo: "",
    date: today,
    time: nowTimeWithSeconds(),
    periodFrom: today,
    periodTo: today,
    accountType: "Receivable",
    partyName,
    preparedBy: staff?.name || "",
    confirmBeforeDelete: true,
    lines: []
  };
}

function normalizeCustomVoucherLine(line = {}) {
  return {
    id: line.id || crypto.randomUUID(),
    description: line.description || "",
    mode: line.mode || line.settlementType || "One Time",
    amount: Number(line.amount || 0),
    paymentDate: toDateInputValue(line.paymentDate),
    remarks: line.remarks || ""
  };
}

function normalizeCustomVoucher(record = {}) {
  const today = toDateInputValue(new Date());
  return {
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "",
    refNo: record.refNo || "",
    date: toDateInputValue(record.date || today),
    time: record.time || nowTimeWithSeconds(),
    periodFrom: toDateInputValue(record.periodFrom || record.date || today),
    periodTo: toDateInputValue(record.periodTo || record.periodFrom || record.date || today),
    accountType: record.accountType || "Receivable",
    partyName: record.partyName || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || "",
    confirmBeforeDelete: record.confirmBeforeDelete !== false,
    totalAmount: sumField((record.lines || []).map(normalizeCustomVoucherLine), "amount"),
    lines: (record.lines || []).map(normalizeCustomVoucherLine)
  };
}

function customVoucherFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizeCustomVoucherLine);
  return { lineCount: lines.length, totalAmount: sumField(lines, "amount") };
}

function addMonthsToDate(dateInput, months) {
  const date = new Date(toDateInputValue(dateInput));
  date.setMonth(date.getMonth() + Number(months || 0));
  return date.toISOString().slice(0, 10);
}

function formatDisplayDate(value) {
  const iso = toDateInputValue(value);
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

function isDateWithinPeriod(dateValue, periodFrom, periodTo) {
  const date = toDateInputValue(dateValue);
  const from = toDateInputValue(periodFrom);
  const to = toDateInputValue(periodTo);
  return date >= from && date <= to;
}

function buildCustomVoucherLinesFromEntry(entry = {}, periodFrom, periodTo) {
  const amount = Number(entry.amount || 0);
  const nos = Math.max(1, Math.floor(Number(entry.nos || 1)));
  const settlementType = entry.settlementType || "One Time";
  const installment = amount / nos;
  const lines = [];
  let paymentDate = toDateInputValue(entry.paymentDate || periodFrom);

  for (let index = 0; index < nos; index += 1) {
    if (index > 0) {
      if (settlementType === "Monthly") paymentDate = addMonthsToDate(paymentDate, 1);
      else if (settlementType === "Quarterly") paymentDate = addMonthsToDate(paymentDate, 3);
      else if (settlementType === "Yearly") paymentDate = addMonthsToDate(paymentDate, 12);
    }
    if (!isDateWithinPeriod(paymentDate, periodFrom, periodTo)) {
      throw new Error(`Payment date ${formatDisplayDate(paymentDate)} falls outside the selected period.`);
    }
    lines.push(normalizeCustomVoucherLine({
      description: entry.description,
      mode: settlementType,
      amount: installment,
      paymentDate,
      remarks: entry.remarks
    }));
  }
  return lines;
}

function customVoucherDraftRecord() {
  customVoucherDraft = normalizeCustomVoucher(customVoucherDraft || defaultCustomVoucher());
  return customVoucherDraft;
}

function customVoucherEntryRecord() {
  customVoucherEntryDraft = { ...defaultCustomVoucherEntryLine(), ...(customVoucherEntryDraft || {}) };
  return customVoucherEntryDraft;
}

function customVoucherScreen() {
  const record = customVoucherDraftRecord();
  const entry = customVoucherEntryRecord();
  const financials = customVoucherFinancials(record);
  customVoucherConfirmDelete = record.confirmBeforeDelete !== false;
  return `
    <section class="clean-entry-shell custom-voucher-shell">
      <div class="custom-voucher-window-title">ScheduledVoucher</div>
      ${customVoucherToolbar()}
      ${customVoucherHeader(record)}
      ${customVoucherEntryRow(entry)}
      ${customVoucherTable(record)}
      ${customVoucherFooter(record, financials)}
    </section>
    ${customVoucherRegisterPanel()}
  `;
}

function customVoucherToolbar() {
  return `
    <div class="entry-actions body-toolbar custom-voucher-toolbar">
      ${toolbarButton("New", "new-custom-voucher")}
      ${toolbarButton("Save", "save-custom-voucher")}
      ${toolbarButton("Refresh", "refresh-custom-voucher")}
      ${toolbarButton("Search", "search-custom-voucher")}
      ${toolbarButton("Close", "close-account-action")}
    </div>
  `;
}

function customVoucherHeader(record) {
  return `
    <div class="transaction-entry-header custom-voucher-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-custom-voucher-field="entryNo" value="${record.entryNo}" /><input data-custom-voucher-field="refNo" value="${record.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" data-custom-voucher-field="date" value="${record.date}" /><input data-custom-voucher-field="time" value="${record.time}" /></span></label>
        <label class="classic-field split-field"><span>Period</span><span class="field-pair"><input type="date" data-custom-voucher-field="periodFrom" value="${record.periodFrom}" /><input type="date" data-custom-voucher-field="periodTo" value="${record.periodTo}" /></span></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field"><span>Account Type</span>${plainSelect("accountType", record.accountType, CUSTOM_VOUCHER_ACCOUNT_TYPES, "data-custom-voucher-field")}</label>
        <label class="classic-field"><span>Party Name</span>${customVoucherPartySelect(record.accountType, record.partyName)}</label>
        <label class="classic-field"><span>Prepared By</span>${employeeDropdown("preparedBy", record.preparedBy, "data-custom-voucher-field")}</label>
      </div>
    </div>
  `;
}

function customVoucherPartySelect(accountType, selected) {
  const options = customVoucherParties(accountType);
  const list = [...new Set(["", ...options, selected].filter((item) => item !== undefined))];
  return `<select class="classic-input" data-custom-voucher-field="partyName">${list.map((option) => `<option ${option === selected ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function customVoucherEntryRow(entry) {
  return `
    <div class="custom-voucher-entry-wrap">
      <table class="custom-voucher-entry-grid">
        <thead>
          <tr>
            <th>Description</th>
            <th>Settlement Type</th>
            <th>Amount</th>
            <th>Nos</th>
            <th>Payment Date</th>
            <th>Remarks</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${plainSelect("description", entry.description, customVoucherDescriptions(), "data-custom-voucher-entry-field")}</td>
            <td>${plainSelect("settlementType", entry.settlementType, CUSTOM_VOUCHER_SETTLEMENT_TYPES, "data-custom-voucher-entry-field")}</td>
            <td><input class="numeric" inputmode="decimal" data-custom-voucher-entry-field="amount" value="${moneyValue(entry.amount)}" /></td>
            <td><input class="numeric" inputmode="numeric" data-custom-voucher-entry-field="nos" value="${numericValue(entry.nos, 0)}" /></td>
            <td><input type="date" data-custom-voucher-entry-field="paymentDate" value="${entry.paymentDate}" /></td>
            <td><input data-custom-voucher-entry-field="remarks" value="${entry.remarks}" /></td>
            <td><button class="classic-add-button" data-action="add-custom-voucher-line">Add</button></td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function customVoucherTable(record) {
  const lines = record.lines || [];
  return `
    <div class="custom-voucher-table-panel">
      <div class="table-wrap custom-voucher-table-wrap">
        <table class="custom-voucher-table">
          <thead><tr><th>Description</th><th>Mode</th><th>Amount</th><th>Payment Date</th><th>Remarks</th></tr></thead>
          <tbody>${lines.length ? lines.map((line, index) => customVoucherGridRow(line, index)).join("") : `<tr><td colspan="5" class="soft-note">Add scheduled rows using the entry strip above.</td></tr>`}</tbody>
        </table>
      </div>
    </div>
  `;
}

function customVoucherGridRow(line, index) {
  const item = normalizeCustomVoucherLine(line);
  return `
    <tr class="custom-voucher-grid-row" data-custom-voucher-line="${index}">
      <td>${item.description || "-"}</td>
      <td>${item.mode}</td>
      <td class="numeric">${moneyValue(item.amount)}</td>
      <td>${formatDisplayDate(item.paymentDate)}</td>
      <td>${item.remarks || "-"}</td>
    </tr>
  `;
}

function customVoucherFooter(record, financials) {
  return `
    <div class="custom-voucher-footer">
      <label class="confirm-delete"><input type="checkbox" data-custom-voucher-field="confirmBeforeDelete" ${record.confirmBeforeDelete !== false ? "checked" : ""} />Confirm Before delete a Row</label>
      <span class="footer-hint">Double_Click on Row to Delete</span>
      <div class="custom-voucher-total"><span>Total Amount</span><span>Only</span><output>${moneyValue(financials.totalAmount)}</output></div>
    </div>
  `;
}

function customVoucherRegisterPanel() {
  const rows = (state.customVouchers || []).map((record) => {
    const financials = customVoucherFinancials(record);
    return [
      record.entryNo,
      record.date,
      record.accountType,
      record.partyName || "-",
      moneyValue(financials.totalAmount),
      String(financials.lineCount),
      `<button class="text-button" data-action="load-custom-voucher" data-record-id="${record.id}">Load</button>`
    ];
  });
  return `
    <section class="panel custom-voucher-register-panel">
      <div class="panel-head"><h2>Saved Custom Vouchers</h2></div>
      ${table(["Entry No", "Date", "Account Type", "Party", "Total", "Rows", "Load"], rows.length ? rows : [["No custom vouchers saved yet", "-", "-", "-", "-", "-", "-"]])}
    </section>
  `;
}

