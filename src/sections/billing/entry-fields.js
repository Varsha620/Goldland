function billHeader(bill) {
  if (!bill) return `<p class="soft-note">No bill selected.</p>`;
  return `
    <div class="bill-header-card">
      <div class="billing-rate-line">
        <span class="rate-pill">Rate: ${bill.rateSnapshot}</span>
      </div>
      <div class="bill-header-groups">
        <section>
          <h3>Bill</h3>
          <div class="bill-header-grid compact">
            ${billField("Entry No, Ref No", bill.entryNo)}
            ${billField("Bill No", bill.billNo)}
            ${billField("Date, Time", `${bill.date} ${bill.time}`)}
            ${billSelectField("Item Category", bill.itemCategory, ["B2C", "B2B"])}
            ${billField("Prepare eINVOICE", bill.prepareEinvoice ? "Yes" : "No")}
          </div>
        </section>
        <section>
          <h3>Customer & Staff</h3>
          <div class="bill-header-grid compact">
            ${billField("Cust ID", bill.customerId || "-")}
            ${billField("Customer Name", bill.customer)}
            ${billField("Address", bill.address || "-")}
            ${billField("Phone", bill.phone || "-")}
            ${billSelectField("Staff, Agent", bill.staffName || "-", staffNameOptions())}
          </div>
        </section>
      </div>
    </div>
  `;
}

function billField(label, value) {
  return `<label class="bill-field"><span>${label}</span><input value="${value ?? ""}" /></label>`;
}

function billSelectField(label, value, options) {
  return `<label class="bill-field"><span>${label}</span><select>${options.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select></label>`;
}

function classicBillHeader(bill) {
  if (!bill) return `<div class="classic-bill-header"><p class="soft-note">No bill selected.</p></div>`;
  return `
    <div class="classic-bill-header">
      <div class="classic-fields left">
        ${classicField("Entry No, Ref No", bill.entryNo, "text", 'data-header-field="entryNo"')}
        ${classicField("Date, Time", bill.date, "text", 'data-header-field="date"')}
        <label class="classic-field split-field"><span>Staff, Agent</span><span class="field-pair">${staffDropdownCell("staffName", bill.staffName || "")}${staffDropdownCell("customerAgent", bill.customerAgent || "")}</span></label>
        ${classicField("Item Category", bill.itemCategory || "B2C", "select", 'data-header-field="itemCategory"')}
      </div>
      <div class="classic-center-fields">
        <input class="classic-bill-no" data-header-field="billNo" value="${escapeHtml(bill.billNo || "")}" />
        <label class="classic-checkbox"><input type="checkbox" data-header-field="prepareEinvoice" ${bill.prepareEinvoice ? "checked" : ""} /> <span>Prepare eINVOICE</span></label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Cust ID", bill, bill.customerId || "")}
        ${customerLookupField("Customer Name", "customer", bill.customer || "")}
        ${customerLookupField("Address", "address", bill.address || "")}
        ${customerLookupField("Phone", "phone", bill.phone || "")}
        ${customerQuickAddButton()}
      </div>
    </div>
  `;
}

function salesOrderHeader(order) {
  if (!order) return `<div class="classic-bill-header order-header"><p class="soft-note">No sales order selected.</p></div>`;
  const dateValue = toDateInputValue(order.date);
  const dueDateValue = toDateInputValue(order.dueDate);
  const paymentMode = order.paymentMode || "Cash";
  return `
    <div class="transaction-entry-header sales-order-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Order No, Ref No</span><span class="field-pair"><input data-header-field="entryNo" value="${escapeHtml(order.entryNo || "2221")}" /><input data-header-field="refNo" value="${escapeHtml(order.refNo || "")}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input data-header-field="date" type="date" value="${dateValue}" title="${escapeHtml(order.date || "")}" /><input value="${escapeHtml(order.time || nowTime())}" readonly /></span></label>
        <label class="classic-field split-field"><span>Staff, Agent</span><span class="field-pair">${staffDropdownCell("staffName", order.staffName || "")}${staffDropdownCell("customerAgent", order.customerAgent || "")}</span></label>
        <label class="classic-field"><span>Payment Type</span><select data-header-field="paymentMode"><option ${paymentMode === "Cash" ? "selected" : ""}>Cash</option><option ${paymentMode === "Credit" ? "selected" : ""}>Credit</option><option ${paymentMode === "Bank" ? "selected" : ""}>Bank</option></select></label>
        ${classicField("Introducer", order.introducer || "", "text", 'data-header-field="introducer"')}
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Cust ID", order, escapeHtml(order.customerId || ""))}
        ${customerLookupField("Customer Name", "customer", escapeHtml(order.customer || ""))}
        ${customerLookupField("Address", "address", escapeHtml(order.address || ""))}
        ${customerLookupField("Phone", "phone", escapeHtml(order.phone || ""))}
        ${customerQuickAddButton()}
      </div>
    </div>
    <input type="hidden" class="order-due-date-value" value="${dueDateValue}" />
  `;
}

function classicField(label, value, type = "text", attrs = "") {
  if (type === "select") {
    return `<label class="classic-field"><span>${label}</span><select${attrs ? ` ${attrs}` : ""}><option ${value === "B2C" ? "selected" : ""}>B2C</option><option ${value === "B2B" ? "selected" : ""}>B2B</option></select></label>`;
  }
  return `<label class="classic-field"><span>${label}</span><input${attrs ? ` ${attrs}` : ""} value="${escapeHtml(value ?? "")}" /></label>`;
}

function customerLookupField(label, field, value = "") {
  const lookup = ["customerId", "customer", "phone"].includes(field) ? " data-customer-lookup list=\"customer-lookup-options\"" : "";
  return `<label class="classic-field"><span>${label}</span><input data-customer-field="${field}"${lookup} value="${value ?? ""}" /></label>`;
}

function partyIdLookupField(label, bill = {}, value = "") {
  return `<label class="classic-field party-check-field"><span>${label}</span><span class="field-pair party-pair"><input type="checkbox" data-party-lookup-toggle ${bill.partyChecked ? "checked" : ""} title="Show every party type" /><input data-customer-field="customerId" data-customer-lookup value="${value ?? ""}" list="customer-lookup-options" /></span></label>`;
}

function customerQuickAddButton() {
  return `<button type="button" class="text-button customer-quick-add" data-action="quick-add-customer">New Customer</button>${customerLookupDatalist()}`;
}

function customerLookupDatalist() {
  const options = customerLookupOptions().map((value) => `<option value="${pdcAttr(value)}"></option>`).join("");
  return `<datalist id="customer-lookup-options">${options}</datalist>`;
}

function customerLookupOptions() {
  const values = [];
  const scope = document.querySelector(".classic-billing-shell, .transaction-entry-header");
  const bill = currentCustomerBill(scope);
  const includeAll = Boolean(bill?.partyChecked);
  const types = partyLookupTypes(scope);
  (state.parties || []).filter((party) => includeAll || types.includes(party.type)).forEach((party) => {
    [party.customerCode, party.id, party.name, party.phone, party.mobile].filter(Boolean).forEach((value) => values.push(String(value)));
  });
  return [...new Set(values)];
}

function stockAdjustmentSummary(record) {
  const totals = (record.lines || []).reduce((sum, line) => ({
    nos: sum.nos + Number(line.closingNos || 0),
    gross: sum.gross + Number(line.closingGross || 0),
    stone: sum.stone + Number(line.closingStone || 0),
    net: sum.net + Number(line.closingNet || 0)
  }), { nos: 0, gross: 0, stone: 0, net: 0 });
  return `<div class="stock-adjustment-summary"><strong>Closing totals</strong><span>Nos ${numericValue(totals.nos, 0)}</span><span>Gross ${grams(totals.gross)}</span><span>Stone ${grams(totals.stone)}</span><span>Net ${grams(totals.net)}</span><small>Scroll each table sideways to view every field →</small></div>`;
}

function partyLookupTypes(scope) {
  if (scope?.closest?.(".diamond-purchase-shell, .dmd-stone-purchase-shell") || (active === "Purchase" && ["Diamond Purchase", "Diamond Purchase Return", "DMD Stone Purchase"].includes(purchaseView))) return ["Supplier", "Smith"];
  if (scope?.closest?.(".purchase-entry-shell") || active === "Purchase") return ["Supplier"];
  if (scope?.closest?.(".jeweller-work-shell") || (active === "Work Orders" && workOrderView === "Jeweller")) return ["Jeweller"];
  if (scope?.closest?.(".refinery-work-shell") || (active === "Work Orders" && workOrderView === "Refining")) return ["Refiner"];
  if (scope?.closest?.(".smith-work-shell") || (active === "Work Orders" && workOrderView === "Smith")) return ["Smith"];
  if (scope?.closest?.(".gold-deposit-shell") || (active === "Stock" && ["Gold Deposit", "Gold Withdrawal"].includes(stockView))) return ["Customer", "Supplier", "Smith", "Jeweller", "Refiner"];
  return ["Customer"];
}

function classicSelectField(label, field, value, options) {
  return `<label class="classic-field"><span>${label}</span><select data-header-field="${field}">${options.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select></label>`;
}

function purchaseInvoiceHeader(bill) {
  const entryNo = bill?.entryNo || "308";
  const dateValue = toDateInputValue(bill?.date);
  const displayDate = bill?.date || new Date().toLocaleDateString("en-GB");
  const mode = bill?.mode || bill?.paymentMode || "Cash";
  const type = bill?.itemCategory || bill?.category || "B2C";
  return `
    <div class="transaction-entry-header purchase-invoice-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-purchase-header="entryNo" value="${escapeHtml(entryNo)}" /><input data-purchase-header="refNo" value="${escapeHtml(bill?.refNo || "")}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input data-purchase-header="date" type="date" value="${dateValue}" title="${escapeHtml(displayDate)}" /><input data-purchase-header="time" value="${escapeHtml(bill?.time || new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }))}" readonly /></span></label>
        <label class="classic-field split-field"><span>Mode, Type</span><span class="field-pair"><select data-header-field="paymentMode"><option ${mode === "Cash" ? "selected" : ""}>Cash</option><option ${mode === "Credit" ? "selected" : ""}>Credit</option></select><select data-header-field="itemCategory"><option ${type === "B2C" ? "selected" : ""}>B2C</option><option ${type === "B2B" ? "selected" : ""}>B2B</option></select></span></label>
        <label class="classic-field"><span>Prepared By</span>${staffDropdownCell("staffName", bill?.staffName || bill?.preparedBy || "")}</label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Party ID", bill, bill?.customerId || bill?.partyId || "")}
        ${customerLookupField("Name", "customer", bill?.customer || bill?.partyName || "")}
        ${customerLookupField("Address", "address", bill?.address || "")}
        ${customerLookupField("Phone", "phone", bill?.phone || "")}
        ${customerQuickAddButton()}
      </div>
    </div>
  `;
}

function purchaseReturnHeader(bill) {
  const entryNo = bill?.returnEntryNo || "2";
  const dateValue = toDateInputValue(bill?.date);
  const displayDate = bill?.date || new Date().toLocaleDateString("en-GB");
  const mode = bill?.mode || bill?.paymentMode || "Cash";
  const location = bill?.location || "LK1";
  const locationOptions = stockLocationOptions();
  return `
    <div class="transaction-entry-header purchase-return-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input value="${escapeHtml(entryNo)}" ${sharedWorkspace ? "readonly" : ""} /><input value="${escapeHtml(bill?.returnRefNo || "")}" ${sharedWorkspace ? 'data-shared-return-field="returnRefNo"' : ""} /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" value="${dateValue}" title="${escapeHtml(displayDate)}" ${sharedWorkspace ? 'data-shared-return-field="date"' : ""} /><input value="${bill?.time || new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}" readonly /></span></label>
        <label class="classic-field split-field"><span>Mode, Location</span><span class="field-pair"><select data-header-field="paymentMode"><option ${mode === "Cash" ? "selected" : ""}>Cash</option><option ${mode === "Credit" ? "selected" : ""}>Credit</option></select><select data-header-field="location">${locationOptions.map((option) => `<option ${option === location ? "selected" : ""}>${option}</option>`).join("")}</select></span></label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Party ID", bill, escapeHtml(bill?.customerId || bill?.partyId || ""))}
        ${customerLookupField("Party Name", "customer", escapeHtml(bill?.partyName || bill?.customer || ""))}
        ${customerLookupField("Address", "address", escapeHtml(bill?.address || ""))}
        <label class="classic-field"><span>Prepared By</span>${staffDropdownCell("preparedBy", bill?.preparedBy || bill?.staffName || "")}</label>
      </div>
    </div>
  `;
}

function directPurchaseHeader(bill, options = {}) {
  const dateValue = toDateInputValue(bill?.date);
  const displayDate = bill?.date || new Date().toLocaleDateString("en-GB");
  const bankOptions = ["Cash in Hand", "Scheme Cash", "Canara Bank Edak", "Federal Bank Edak", "Bank"];
  const entryNo = options.isReturn ? (bill.entryNo || "30") : (bill.entryNo || "10");
  return `
    <div class="transaction-entry-header purchase-invoice-header direct-purchase-header ${options.isReturn ? "direct-purchase-return-header" : ""}">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-direct-purchase-field="entryNo" value="${escapeHtml(entryNo)}" /><input data-direct-purchase-field="refNo" value="${escapeHtml(bill.refNo || bill.returnRefNo || "")}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input data-direct-purchase-field="date" type="date" value="${dateValue}" title="${escapeHtml(displayDate)}" /><input value="${escapeHtml(bill.time || nowTime())}" readonly /></span></label>
        <label class="classic-field split-field"><span>Mode, Type</span><span class="field-pair"><select data-direct-purchase-field="paymentMode"><option ${bill.paymentMode === "Cash" ? "selected" : ""}>Cash</option><option ${bill.paymentMode === "Credit" ? "selected" : ""}>Credit</option><option ${bill.paymentMode === "Bank" ? "selected" : ""}>Bank</option></select><select data-direct-purchase-field="itemCategory"><option ${bill.itemCategory === "B2B" ? "selected" : ""}>B2B</option><option ${bill.itemCategory === "B2C" ? "selected" : ""}>B2C</option></select></span></label>
        <label class="classic-field"><span>Bank Account</span><select data-direct-purchase-field="bankAccount">${bankOptions.map((option) => `<option ${option === bill.bankAccount ? "selected" : ""}>${option}</option>`).join("")}</select></label>
        <label class="classic-field"><span>Prepared By</span>${staffDropdownCell("preparedBy", bill.preparedBy || "")}</label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Party ID", bill, bill.partyId || bill.customerId || "")}
        ${customerLookupField("Name", "customer", bill.partyName || "")}
        ${customerLookupField("Address", "address", bill.address || "")}
        ${customerLookupField("Phone", "phone", bill.phone || "")}
        ${customerQuickAddButton()}
      </div>
    </div>
  `;
}

function diamondPurchaseHeader(bill) {
  const dateValue = toDateInputValue(bill.date);
  const invoiceDate = toDateInputValue(bill.invoiceDate);
  const partyOptions = diamondPartyOptions();
  return `
    <div class="transaction-entry-header dmd-header diamond-purchase-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No.</span><span class="field-pair"><input readonly data-header-field="entryNo" value="${bill.entryNo || "3"}" /><input data-header-field="refNo" value="${bill.refNo || ""}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input data-header-field="date" type="date" value="${dateValue}" /><input value="${bill.time || nowTime()}" readonly /></span></label>
        <label class="classic-field split-field"><span>Invoice No, Date</span><span class="field-pair"><input data-header-field="invoiceNo" value="${bill.invoiceNo || ""}" /><input data-header-field="invoiceDate" type="date" value="${invoiceDate}" /></span></label>
        <label class="classic-field split-field"><span>Invoice Mode, Type</span><span class="field-pair"><select data-header-field="paymentMode"><option ${bill.paymentMode === "Credit" ? "selected" : ""}>Credit</option><option ${bill.paymentMode === "Cash" ? "selected" : ""}>Cash</option><option ${bill.paymentMode === "Bank" ? "selected" : ""}>Bank</option></select><select data-header-field="itemCategory"><option ${bill.itemCategory === "B2C" ? "selected" : ""}>B2C</option><option ${bill.itemCategory === "B2B" ? "selected" : ""}>B2B</option></select></span></label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Party ID", bill, bill.partyId || "")}
        ${customerLookupField("Supplier / Smith", "customer", bill.supplierSmith || bill.partyName || "")}
        <label class="classic-field"><span>Prepared By</span>${staffDropdownCell("preparedBy", bill.preparedBy || "")}</label>
        <div class="radio-row smith-transfer-row"><span>Post To Smith transfer?</span><label><input type="radio" name="diamondSmithTransfer" ${bill.postToSmith ? "checked" : ""} />Yes</label><label><input type="radio" name="diamondSmithTransfer" ${!bill.postToSmith ? "checked" : ""} />No</label></div>
      </div>
    </div>
  `;
}

function diamondPurchaseReturnHeader(bill) {
  const dateValue = toDateInputValue(bill.date);
  const invoiceDate = toDateInputValue(bill.invoiceDate);
  const partyOptions = diamondPartyOptions();
  return `
    <div class="transaction-entry-header dmd-header diamond-purchase-header diamond-purchase-return-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No.</span><span class="field-pair"><input data-header-field="entryNo" value="${escapeHtml(bill.entryNo || "")}" /><input data-header-field="refNo" value="${escapeHtml(bill.refNo || "")}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input data-header-field="date" type="date" value="${dateValue}" /><input value="${escapeHtml(bill.time || nowTime())}" readonly /></span></label>
        <label class="classic-field split-field"><span>Invoice No, Date</span><span class="field-pair"><input data-header-field="invoiceNo" value="${escapeHtml(bill.invoiceNo || "")}" /><input data-header-field="invoiceDate" type="date" value="${invoiceDate}" /></span></label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Party ID", bill, bill.partyId || "")}
        ${customerLookupField("Supplier / Smith", "customer", bill.supplierSmith || "")}
        <label class="classic-field"><span>Prepared By</span>${staffDropdownCell("preparedBy", bill.preparedBy || "")}</label>
        <div class="radio-row smith-transfer-row"><span>Post To Smith transfer?</span><label><input type="radio" name="diamondReturnSmithTransfer" ${bill.postToSmith ? "checked" : ""} />Yes</label><label><input type="radio" name="diamondReturnSmithTransfer" ${!bill.postToSmith ? "checked" : ""} />No</label></div>
      </div>
    </div>
  `;
}

function dmdStonePurchaseHeader(bill) {
  const dateValue = toDateInputValue(bill.date);
  const invoiceDate = toDateInputValue(bill.invoiceDate);
  const partyOptions = diamondPartyOptions();
  return `
    <div class="transaction-entry-header dmd-header dmd-stone-purchase-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No.</span><span class="field-pair"><input data-header-field="entryNo" value="${bill.entryNo || ""}" /><input data-header-field="refNo" value="${bill.refNo || ""}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input data-header-field="date" type="date" value="${dateValue}" /><input value="${bill.time || nowTime()}" readonly /></span></label>
        <label class="classic-field split-field"><span>Invoice No, Date</span><span class="field-pair"><input data-header-field="invoiceNo" value="${bill.invoiceNo || ""}" /><input data-header-field="invoiceDate" type="date" value="${invoiceDate}" /></span></label>
        <label class="classic-field split-field"><span>Invoice Mode, Type</span><span class="field-pair"><select data-header-field="paymentMode"><option ${bill.paymentMode === "Credit" ? "selected" : ""}>Credit</option><option ${bill.paymentMode === "Cash" ? "selected" : ""}>Cash</option><option ${bill.paymentMode === "Bank" ? "selected" : ""}>Bank</option></select><select data-header-field="itemCategory"><option ${bill.itemCategory === "B2C" ? "selected" : ""}>B2C</option><option ${bill.itemCategory === "B2B" ? "selected" : ""}>B2B</option></select></span></label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Party ID", bill, bill.partyId || "")}
        ${customerLookupField("Supplier / Smith", "customer", bill.supplierSmith || bill.partyName || "")}
        <label class="classic-field"><span>Prepared By</span>${staffDropdownCell("preparedBy", bill.preparedBy || "")}</label>
      </div>
    </div>
  `;
}

function diamondPartyOptions() {
  const parties = (state.parties || []).filter((party) => ["Supplier", "Smith"].includes(party.type)).map((party) => party.name || party.customerName).filter(Boolean);
  return parties.length ? ["", ...parties] : ["", "Supplier", "Smith"];
}

function stockLocationOptions() {
  const records = state.miscellaneous?.stockLocations || state.miscellaneous?.stockPlaces || state.miscellaneous?.locations || [];
  const names = records.map((record) => record.name || record.locationName || record.id).filter(Boolean);
  return names.length ? names : ["LK1", "Main Stock"];
}

function toDateInputValue(value) {
  const text = String(value || "");
  const match = text.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  const parsed = Date.parse(text);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function readout(label, value) {
  return `<div class="readout"><span>${label}</span><strong>${value}</strong></div>`;
}

function removableReadout(label, value, action, field) {
  return `<div class="readout removable-readout"><span>${label}</span><strong>${value}</strong><button class="line-delete" title="Remove ${label}" data-action="${action}" data-discount-field="${field}">x</button></div>`;
}

function cardReadout(value, scope = "sales") {
  return `<div class="readout card-readout" data-card-transactions data-card-scope="${scope}" title="Double-click to split card or UPI payment"><span>Card (F8)</span><strong>${value}</strong></div>`;
}

function toolbarButton(label, action) {
  return `<button class="toolbar-button" data-action="${action}">${label}</button>`;
}

function editCell(field, value = "", inputMode = "text") {
  return `<input class="grid-input" data-line-field="${field}" inputmode="${inputMode}" value="${value ?? ""}"${itemFieldListAttribute(field)} />${itemFieldListAttribute(field) ? itemDatalist(field) : ""}`;
}

function autoCell(field, value = "", inputMode = "text") {
  const editable = ["makingCharge", "totalMc"].includes(field);
  return `<input class="grid-input auto-field" data-line-field="${field}" inputmode="${inputMode}" value="${value ?? ""}" ${editable ? `title="Editable: MC/gm and total MC recalculate each other"` : `readonly title="Auto calculated"`} />`;
}

function selectCell(field, value, options) {
  return `<select class="grid-input" data-line-field="${field}">${options.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function calcCell(field, value) {
  return `<output class="grid-output" data-line-output="${field}">${value ?? ""}</output>`;
}

function addMarkerCell() {
  return `<span class="grid-add-marker" title="Press Enter to add this line">▼</span>`;
}

function billingSection(title, rows, entryColumns, entryMapper, columns, mapper) {
  return `
    <section class="billing-section">
      <div class="billing-section-head">
        <h3>${title}</h3>
        <span>${rows.length} entries</span>
      </div>
      ${table(entryColumns, [entryMapper(rows[0] || normalizeBillLine({}, 0))])}
      ${table(columns, rows.map(mapper))}
    </section>
  `;
}

function classicBillingSection(title, rows, entryColumns, entryMapper, columns, mapper) {
  const normalizedFirst = defaultEntryLine(title.toLowerCase());
  const isSalesSection = title === "Sales";
  const sectionKey = title.toLowerCase();
  const detailRows = rows.length
    ? tableWithRowAttrs(columns, rows.map((row, index) => ({
        attrs: `data-edit-line-scope="bill" data-edit-line-section="${sectionKey}" data-edit-line-index="${index}" title="Double-click to edit this row"`,
        cells: mapper(row, index)
      })))
    : table(columns, []);
  return `
    <section class="classic-entry-area billing-section">
      <div class="classic-entry-grid">
        ${table(entryColumns, [entryMapper(normalizedFirst)])}
        <button type="button" class="primary add-bill-item-button" data-action="add-bill-item">+ Add Item</button>
      </div>
      <div class="classic-subtabs">
        ${isSalesSection ? `<button class="active" type="button" data-classic-subtab="sales">Sales</button><button type="button" data-classic-subtab="diamond">Diamond</button>` : `<span class="active">${title}</span>`}
      </div>
      ${isSalesSection ? `
        <div class="classic-detail-grid" data-classic-panel="sales">${detailRows}</div>
        <div class="classic-detail-grid is-hidden" data-classic-panel="diamond">${table(diamondColumns(), [])}</div>
      ` : `<div class="classic-detail-grid">${detailRows}</div>`}
    </section>
  `;
}

function transactionHeader(kind, bill, options = {}) {
  const entryNo = kind === "Return" ? "14" : kind === "Purchase Return" ? "2" : bill?.entryNo || "262";
  const party = bill?.customer || "";
  const partyLabel = options.partyLabel || "Party";
  const nameLabel = options.nameLabel || "Name";
  const preparedLabel = options.preparedLabel || "Prepared By";
  const modeLabel = options.modeLabel || "Mode, Type";
  return `
    <div class="transaction-entry-header ${options.headerClass || ""}">
      <div class="classic-fields left">
        ${classicField("Entry No, Ref No", entryNo)}
        ${classicField("Date, Time", new Date().toLocaleDateString("en-GB"))}
        ${kind === "Purchase" || kind === "Purchase Return" ? classicField(modeLabel, "Cash / B2C", "text") : ""}
        <label class="classic-field"><span>${preparedLabel}</span>${staffDropdownCell("staffName", bill?.staffName || bill?.preparedBy || "")}</label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField(partyLabel === nameLabel ? "Party ID" : partyLabel, bill, bill?.customerId || bill?.partyId || "")}
        ${customerLookupField(nameLabel, "customer", party)}
        ${customerLookupField("Address", "address", bill?.address || "")}
        ${customerLookupField("Phone", "phone", bill?.phone || "")}
        ${customerLookupDatalist()}
      </div>
    </div>
  `;
}

function classicTransactionTable(kind, entryColumns, entryRow, columns, rows) {
  return `
    <section class="classic-entry-area billing-section ${kind}" data-entry-kind="${kind}">
      <div class="classic-entry-grid">${table(entryColumns, [entryRow])}</div>
      <div class="classic-detail-grid">${tableWithRowAttrs(columns, rows.map((row, index) => ({
        attrs: `data-edit-line-scope="transaction" data-edit-line-kind="${kind}" data-edit-line-index="${index}" title="Double-click to edit this row"`,
        cells: row
      })))}</div>
    </section>
  `;
}

function staffDropdownCell(field, selected = "") {
  const options = staffNameOptions();
  return `<select class="classic-input" data-header-field="${field}">${options.map((name) => `<option ${name === selected ? "selected" : ""}>${name}</option>`).join("")}</select>`;
}

function itemCatalogRows() {
  const stockRows = (state?.stock || seed.stock || []).map((item, index) => ({
    sl: index + 1,
    itemId: item.itemId || item.huid || item.barcode || item.item || "",
    itemName: item.item || item.itemName || "",
    itemType: item.purity || item.typeWastage || "",
    itemCategory: item.product || item.category || (String(item.item || "").toLowerCase().includes("diamond") ? "Diamond" : "Gold")
  }));
  const masterRows = (state?.itemMasters || seed.itemMasters || []).map((item, index) => ({
    sl: stockRows.length + index + 1,
    itemId: item.itemId || item.itemCode || "",
    itemName: item.itemName || "",
    itemType: item.typeWastage || item.subGroup || "",
    itemCategory: item.product || ""
  }));
  const seen = new Set();
  return [...stockRows, ...masterRows].filter((item) => {
    const key = `${item.itemId}|${item.itemName}`.toLowerCase();
    if (!item.itemName || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function itemDatalistId(field = "itemName") {
  return `item-catalog-${field}`;
}

function itemDatalist(field = "itemName") {
  const valueFor = (item) => ["itemId", "itemCode", "barcode"].includes(field) ? item.itemId : item.itemName;
  return `<datalist id="${itemDatalistId(field)}">${itemCatalogRows().map((item) => `<option value="${pdcAttr(valueFor(item))}" label="${pdcAttr(`${item.itemId} | ${item.itemType} | ${item.itemCategory}`)}"></option>`).join("")}</datalist>`;
}

function itemFieldListAttribute(field) {
  return ["itemName", "item", "itemId", "itemCode", "itemDescription", "description", "barcode"].includes(field) ? ` list="${itemDatalistId(field)}"` : "";
}

function findItemCatalogMatch(value = "") {
  const key = String(value || "").trim().toLowerCase();
  if (!key) return null;
  return itemCatalogRows().find((item) => [item.itemId, item.itemName].some((candidate) => String(candidate || "").trim().toLowerCase() === key)) || null;
}

function enrichLineFromItemCatalog(line = {}) {
  const match = findItemCatalogMatch(line.itemName) || findItemCatalogMatch(line.item) || findItemCatalogMatch(line.itemCode) || findItemCatalogMatch(line.barcode);
  if (!match) return line;
  const master = (state.itemMasters || []).find((item) => item.itemName === match.itemName || item.itemId === match.itemId);
  return {
    ...line,
    item: line.item || match.itemId,
    itemCode: line.itemCode || match.itemId,
    itemName: match.itemName || line.itemName,
    va: Number(line.va || master?.va || 0),
    mcPerGm: Number(line.mcPerGm || master?.mcGram || 0)
  };
}

function dmdReturnHeader(bill) {
  return `
    <div class="transaction-entry-header dmd-header dmd-return-header">
      <div class="classic-fields left">
        ${classicField("Entry No, Ref No", bill.entryNo)}
        ${classicField("Date, Time", bill.date)}
        <label class="classic-field split-field"><span>Staff, Agent</span><span class="field-pair">${staffDropdownCell("preparedBy", bill.preparedBy)}${staffDropdownCell("customerAgent", bill.customerAgent || "")}</span></label>
        <div class="radio-row">
          ${["Cash", "Credit", "Bank"].map((mode) => `<label><input type="radio" name="dmdReturnMode" ${bill.paymentMode === mode ? "checked" : ""} />${mode}</label>`).join("")}
        </div>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Cust ID", bill, bill.customerId)}
        ${customerLookupField("Customer Name", "customer", bill.customer)}
        ${classicField("GSTIN", bill.gstin)}
        ${classicField("Pan Card No", bill.panCardNo)}
        ${customerQuickAddButton()}
      </div>
    </div>
  `;
}

function dmdWholesaleHeader(bill) {
  return `
    <div class="transaction-entry-header dmd-header dmd-wholesale-header">
      <div class="classic-fields left">
        ${classicField("Entry No, Ref No.", bill.entryNo)}
        ${classicField("Date, Time", bill.date)}
        ${classicField("Invoice No, Date", bill.invoiceNo || (sharedWorkspace ? "" : bill.invoiceDate), "text",
          sharedWorkspace ? 'data-shared-dmd-invoice title="Enter the original shared diamond sale ID"' : "")}
      </div>
      <div class="classic-fields middle">
        ${classicField("Invoice Date", bill.invoiceDate)}
        <label class="checkbox-line"><input type="checkbox" data-dmd-add-to-stock ${bill.addToStock ? "checked" : ""} /> Add to Stock</label>
        <label class="classic-field"><span>Return Type</span><select data-dmd-return-field="returnType">${DMD_RETURN_TYPES.map((type) => `<option ${type === (bill.returnType || "Sales Return") ? "selected" : ""}>${type}</option>`).join("")}</select></label>
      </div>
      <div class="classic-fields right">
        ${partyIdLookupField("Cust ID", bill, bill.customerId || bill.partyId || "")}
        ${customerLookupField("Customer", "customer", bill.customer)}
        ${customerLookupField("Party Name", "customer", bill.partyName)}
        <label class="classic-field split-field"><span>Staff, Agent</span><span class="field-pair">${staffDropdownCell("preparedBy", bill.preparedBy)}${staffDropdownCell("customerAgent", bill.customerAgent || "")}</span></label>
        ${customerQuickAddButton()}
      </div>
    </div>
  `;
}

function classicTotalStrip(bill, sectionTitle) {
  if (!bill) return "";
  let sectionKey = sectionTitle.toLowerCase();
  if (sectionKey === "sales order") sectionKey = "sales";
  if (sectionKey.includes("purchase")) sectionKey = "exchange";
  const rows = bill.sections?.[sectionKey] || [];
  return `
    <div class="classic-total-strip">
      ${classicTotalBox("Total", sumField(rows, "qty"))}
      ${classicTotalBox("Gross", grams(sumField(rows, "gross")))}
      ${classicTotalBox("Stone", grams(sumField(rows, "stone")))}
      ${classicTotalBox("Wastage", grams(sumField(rows, "wastage")))}
      ${classicTotalBox("Net", grams(sumField(rows, "net")))}
      ${classicTotalBox(`${sectionTitle} Total`, money(sumLines(rows)), true)}
    </div>
  `;
}

function classicTotalBox(label, value, wide = false) {
  return `<label class="classic-total-box ${wide ? "wide" : ""}" data-total-label="${label}"><span>${label}</span><input data-total-value="${label}" value="${value}" readonly /></label>`;
}

function salesEntryColumns() {
  return ["Barcode", "Item", "Description", "Qty", "Gross", "Stone", "Wastage", "Net", "Stn Charge", "Rate", "VA%", "MC/Grm", "Total MC", "Tax%", "Tax", "Amount"];
}

function salesColumns() {
  return ["X", "Sl", "Barcode", "Item Name", "Description", "Qty", "Gross Weight", "Stone Weight", "Wastage", "Net Weight", "Stone Charge", "Rate", "VA%", "Making Charge", "MC/Grm", "VA Dis%", "VA After Disc", "Amount", "Dmd Amt", "Discount", "Tax %", "Tax Amt", "Cess Amt", "Item Total", "HUID", "CessPerc"];
}

function diamondColumns() {
  return ["IID", "IName", "Barcode", "Color Type", "Colour Scale", "Shape", "Cut", "Clarity", "Seive", "Carat / Cent", "CT", "Pcs", "Selling Rate"];
}

function salesOrderEntryColumns() {
  return ["Item ID", "Item Name", "Qty", "Gross", "Stone", "Wastage", "Net", "Stn Charge", "Rate", "VA%", "MC/Grm", "MC", "Amount", "Length", "Breadth", "Model", "Add"];
}

function salesOrderColumns() {
  return ["X", "Sl", "Item Code", "Item Name", "Qty", "Gross Weight", "Stone Weight", "Wastage", "Net Weight", "Stone Charge", "Rate", "VA%", "MC/Grm", "Making Charge", "Amount", "Length", "Breadth", "Model"];
}

function salesOrderExchangeEntryColumns() {
  return ["ID", "Item", "Qty", "Gross", "Stone", "MudLess", "Less%", "Less Weight", "Touch%", "Touch Less", "Net Wght", "Stn Charge", "Rate", "Item Total", "Add"];
}

function salesOrderExchangeColumns() {
  return ["X", "#", "Item Name", "Qty", "Gross Wght", "Stn Wght", "Mud Less", "Less %", "Wght Less", "Touch %", "Touch Less", "Net Wght", "Stn Chge", "Rate", "Amount", "Item Descri"];
}

function salesOrderReturnEntryColumns() {
  return ["ID", "Name", "Qty", "Gross Weight", "Stone", "Wastage", "Net Weight", "Stn Charge", "VA%", "MC/Grm", "Make Charge", "Rate", "Tax%", "Tax Amt", "Amount", "Add"];
}

function salesOrderReturnColumns() {
  return ["X", "Sl", "Item Name", "Qty", "Gross Weight", "Stone Weight", "Wastage", "Net Weight", "StnCharge", "VA%", "MC/Grm", "Making Charge", "Rate", "Tax%", "TaxAmt", "Total", "CessPerc", "Cess Amt"];
}

function exchangeEntryColumns() {
  return ["ID", "Item", "Qty", "Gross", "Stone", "MudLess", "Less%", "Less Weight", "Touch%", "Touch Less", "Net Wght", "Stn Charge", "RateLess%", "Rate", "Item Total"];
}

function exchangeColumns() {
  return ["X", "#", "Item Name", "Qty", "Gross Wght", "Stn Wght", "Mud Less", "Less%", "Wght Less", "Touch%", "Touch Less", "Net Wght", "Stn Chge", "Rate%", "Rate", "Amount", "ItemDescri"];
}

function returnEntryColumns() {
  return ["ID", "Name", "Description", "Qty", "GrossWT", "StoneWT", "Wastage", "NetWT", "Stn Charge", "VA%", "MC/Grm", "TotalMC", "Rate", "Tax%", "Tax Amt", "Amt", "Add"];
}

function returnColumns() {
  return ["Sl", "X", "Item Name", "Description", "Qty", "Gross Weight", "Stone Weight", "Wastage", "Net Weight", "Stn Charge", "VA%", "MC/Grm", "Making Charge", "Rate", "Tax%", "TaxAmt", "Total"];
}

function purchaseEntryColumns() {
  return ["ID", "Item", ...(sharedWorkspace ? ["Barcode"] : []), "Qty", "Gross", "Stone", "MudLess", "Less%", "Less Weight", "Touch%", "Touch Less", "Net Wght", "Stn Charge", "RateLess%", "Rate", "Tax%", "Tax Amt", "Item Total", "Add"];
}

function purchaseColumns() {
  return ["X", "#", "Item Name", ...(sharedWorkspace ? ["Barcode"] : []), "Qty", "Gross Wght", "Stone Wght", "Mud Less", "Less %", "Wght Less", "Touch %", "Touch Less", "Net Wght", "Stone Chge", "Rate%", "Rate", "Tax%", "TaxAmt", "Amount"];
}

function purchaseReturnEntryColumns() {
  return ["Item ID", "Item", ...(sharedWorkspace ? ["Barcode"] : []), "Qty", "Gross", "Stone", "MudLess", "Less%", "Less Weight", "Touch%", "Touch Less", "Net Weight", "Stn Charge", "Rate", "Total", "Add"];
}

function purchaseReturnColumns() {
  return ["Sl", "X", "ItemID", "Item Name", ...(sharedWorkspace ? ["Barcode"] : []), "Nos", "Gross Weight", "Stone Weight", "Mud Less", "Less %", "Weight Less", "Touch %", "Touch Less", "Net Weight", "Stone Charge", "Rate", "Amount"];
}

function directPurchaseEntryColumns() {
  return ["ID", "Item", "Qty", "Gross", "Stone", "Net Wght", "Rate", "Stn Charge", "MC/Grm", "Total MC", "Tax%", "Tax Amt", "Item Total", "Add"];
}

function directPurchaseColumns() {
  return ["X", "#", "Item Name", "Qty", "Gross Wght", "Stone Wght", "Net Wght", "Rate", "Stone Chge", "MC/Grm", "Total MC", "Tax%", "TaxAmt", "Amount", "CessPerc", "CessAmt"];
}

function directPurchaseReturnColumns() {
  return ["X", "#", "Item Name", "Qty", "Gross Wght", "Stone Wght", "Net Wght", "Rate", "Stone Chge", "MC/Grm", "Total MC", "Tax%", "TaxAmt", "Amount", "CessPerc", "CessAmt"];
}

function dmdReturnEntryColumns() {
  return ["Barcode", "Item Description", "Qty", "Gross Wght", "Precious Wght", "Diamond Wt/Cent", "Colour Stone Wt", "Net Weight", "Touch", "Pure Wght", "Rate RTGS", "Crt/Cent Rate", "Diamond Amount", "MC Grm", "Total MC", "Item Total"];
}

function dmdReturnColumns() {
  return ["X", "Sl", "IID", "Item Name", "Qty", "Gross Weight", "Precious Weight", "Diamond WT/Cent", "Color Stone", "Net Weight", "Touch", "Pure Wght", "Rate RTGS", "Crt/Cent Rate", "Diamond Amount", "MC Grm", "Making Charge", "Amount"];
}

function dmdWholeSalesClassicEntryColumns() {
  return ["Barcode", "Item Description", "Qty", "Gross Wght", "Precious Wght", "Diamond Wt/Cent", "Colour Stone Wt", "Net Weight", "Touch", "Pure Wght", "Rate RTGS", "Crt/Cnt Rate", "Diamond Amount", "MC Grm", "Total MC", "Item Total"];
}

function dmdWholeSalesClassicColumns() {
  return ["X", "Sl", "IID", "Item Name", "Qty", "Gross Weight", "Precious Weight", "Diamond WT/Cent", "Color Stone", "Net Weight", "Touch", "Pure Wght", "Rate", "RTGS", "Crt/Cnt Rate", "Diamond Amount", "MC Grm", "Making Charge", "Amount", "Barcode", "Preci_Amt", "Clr Stn Amt"];
}

function dmdWholesaleEntryColumns() {
  return ["Item", "Descri", "Nos", "Gross", "Stone", "Stone Price", "VA%", "Gold Type", "Sales Type", "Gold Rate", "Total", "DmdWgt", "Stn S.price", "Pur. MC", "Sales MC", "Sales Amt", "Add"];
}

function diamondPurchaseReturnEntryColumns() {
  return ["Item ID", "Item", "Barcode", "Nos", "Gross", "Stone", "Net Weight", "Type", "Stone Price", "Gold Type", "Gold Rate", "Total", "DmdWgt", "Pur. MC", "Add"];
}

function diamondPurchaseReturnColumns() {
  return ["X", "SL", "Item ID", "ItemName", "Barcode", "Nos", "Gross Weight", "Stone Weight", "Net Weight", "Stone Price", "Gold Type", "Gold Rate", "Total", "Diamond Weight", "Purchase MC", "SaleType"];
}

function dmdWholesaleColumns() {
  return ["X", "SL", "Item ID", "ItemName", "Item Description", "Barcode", "Nos", "Gross Weight", "Stone Weight", "Net Weight", "Stone Price", "VA %", "Gold Type", "SaleType", "Gold Rate", "Total", "DmdWgt", "Stn S.price", "Pur. MC", "Sales MC", "Sales Amt"];
}

function dmdReturnOpColumns() {
  return ["X", "SL", "Item ID", "ItemName", "Item Description", "Barcode", "Nos", "Gross Weight", "Stone Weight", "Net Weight", "Stone Price", "VA %", "Gold Type", "SaleType", "Gold Rate", "Total", "Diamond Weight", "Stone Sales Price", "Purchase MC", "Sale MC", "Sale Amount"];
}

function dmdStoneEntryColumns() {
  return ["Color Type", "Color Scale", "Shape", "Cut", "Clarity", "Seive/Size", "Carat/Cent", "CT", "Pcs", "P.Rate", "S.Rate", "Add"];
}

function dmdStoneColumns() {
  return ["X", "Sl", "ICol", "Barcode", "Color Type", "Color Scale", "Shape", "Cut", "Clarity", "Seive / Size", "Carat / Cent", "CT", "Pcs", "Purchase Rate", "Selling Rate", "Amount"];
}

function dmdStonePurchaseEntryColumns() {
  return ["Item", "Nos", "Crt/Cnt", "CT", "Pcs", "Rate", "Sales Rate", "Total", "Color Type", "Color Scale", "Shape", "Cut", "Clarity", "Seive/Size", "Add"];
}

function dmdStonePurchaseColumns() {
  return ["X", "SL", "ID", "ItemName", "Nos", "Crt/Cnt", "Type", "Pcs", "Rate", "Sales Rate", "Total", "ColorType", "Scale", "Shape", "Cut", "Clarity", "Seive/Size"];
}

function salesEntryRow(line) {
  return [
    editCell("barcode", line.barcode || ""),
    editCell("itemName", line.itemName || ""),
    editCell("description", line.description || ""),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("wastage", numericValue(line.wastage), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    editCell("va", numericValue(line.va, 2), "decimal"),
    editCell("mcPerGm", numericValue(line.mcPerGm, 2), "decimal"),
    autoCell("makingCharge", moneyValue(line.makingCharge), "decimal"),
    editCell("taxPct", numericValue(line.taxPct, 2), "decimal"),
    calcCell("tax", money(line.tax)),
    calcCell("amount", money(line.amount))
  ];
}

