function workOrders() {
  if (workOrderView === "Complimentary Item") return complimentaryModule();
  if (workOrderView === "Refining") return refineryWorkOrders();
  if (workOrderView === "Sample") return sampleWorkOrders();
  if (workOrderView === "Polishing") return polishingScreen();
  if (workOrderView === "Service / Job") return serviceWorkOrders();
  if (workOrderView === "Smith" || workOrderView === "Jeweller") return smithWorkOrders();
  const keyMap = {
    Smith: "smith",
    Jeweller: "jeweller",
    Refining: "refiner",
    Sample: "sample",
    Polishing: "polishing",
    "Service / Job": "service"
  };
  const key = keyMap[workOrderView] || "smith";
  const config = workConfig(key);
  return `
    ${moduleSwitcher("Work Orders", WORK_ORDER_ITEMS, workOrderView, "data-work-section")}
    <section class="panel transaction-hero">
      <div>
        <p class="eyebrow">Work orders</p>
        <h2>${config.workflow}</h2>
        <p>Issue, receive and reconcile job-work items without searching through transaction submenus.</p>
      </div>
      <button class="primary" data-action="open-work-${key}">Open ${config.workflow}</button>
    </section>
    <section class="grid transaction-grid compact-transaction-grid">
      <article class="transaction-card">
        <div class="transaction-card-head">
          <div>
            <h3>${config.workflow}</h3>
            <p>Actions available for this workflow.</p>
          </div>
        </div>
        <div class="transaction-list">
          ${config.actions.map((action) => `<button class="transaction-row" data-action="open-work-${key}"><span>${action}</span></button>`).join("")}
        </div>
      </article>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>${config.workflow} Register</h2></div>
      ${table(["Ref No", "Date", "Workflow", "Action", "Party", "Item", "Qty", "Gross", "Issue", "Receive", "Balance", "Status"], state.workLogs.filter((w) => w.workflow === config.workflow || config.workflow === "Service / Job").map((w) => [w.refNo, w.date, w.workflow, w.action, w.party, w.item, w.qty, grams(w.gross), grams(w.issue), grams(w.receive), grams(w.balance), w.status]))}
    </section>
  `;
}

function itemTransferScreen() { return editableItemTransferScreen(); }

function serviceWorkOrders() {
  const tabs = ["New Service / Job", "Close Service / Job"];
  if (!tabs.includes(serviceWorkView)) serviceWorkView = tabs[0];
  const type = serviceWorkView === "Close Service / Job" ? "Close" : "New";
  return `
    ${moduleSwitcher("Work Orders", WORK_ORDER_ITEMS, workOrderView, "data-work-section")}
    <section class="panel management-hero work-smith-hero service-hero">
      <div>
        <p class="eyebrow">Service / job work</p>
        <h2>${serviceWorkView}</h2>
        <p>Register service jobs with item complaints, due details, advance and final balance.</p>
      </div>
      <div class="module-tabs compact-tabs">
        ${tabs.map((tab) => `<button class="module-tab ${serviceWorkView === tab ? "active" : ""}" data-service-view="${tab}">${tab}</button>`).join("")}
      </div>
    </section>
    ${type==="Close"?servicePendingJobSelector():""}
    ${serviceJobScreen(type)}
  `;
}

function serviceJobScreen(type = "New") {
  const isClose = type === "Close";
  state.serviceJobs ||= [];
  state.serviceClosures ||= [];
  if (isClose) {
    serviceCloseDraft = normalizeServiceJob(serviceCloseDraft || state.serviceClosures[0] || defaultServiceJob("Close"), "Close");
  } else {
    serviceNewDraft = normalizeServiceJob(serviceNewDraft || state.serviceJobs[0] || defaultServiceJob("New"), "New");
  }
  const record = isClose ? serviceCloseDraft : serviceNewDraft;
  const totals = serviceFinancials(record);
  const prefix = isClose ? "service-close" : "service-new";
  return `
    <section class="classic-billing-shell clean-entry-shell panel service-job-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("New", `refresh-${prefix}`)}
        ${toolbarButton("Save", `save-${prefix}`)}
        ${toolbarButton("Refresh", `refresh-${prefix}`)}
        ${toolbarButton("Search", "find-service-job")}
        ${toolbarButton("Delete", `delete-${prefix}`)}
        ${toolbarButton("Print", "print-service-job")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Close", "close-work-orders")}
      </div>
      ${serviceJobHeader(record)}
      ${classicTransactionTable("service-job-entry", serviceEntryColumns(), serviceEntryRow(defaultServiceLine()), serviceColumns(), record.lines.map((line, index) => serviceRow(line, index)))}
      ${serviceBottom(record, totals)}
    </section>
  `;
}

function serviceJobHeader(record) {
  return `
    <div class="transaction-entry-header sample-header service-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-service-field="entryNo" value="${record.entryNo}" /><input data-service-field="refNo" value="${record.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" data-service-field="date" value="${toDateInputValue(record.date)}" /><input data-service-field="time" value="${record.time}" /></span></label>
        <label class="classic-field split-field"><span>Due Days, Date</span><span class="field-pair"><input inputmode="numeric" data-service-field="dueDays" value="${record.dueDays}" /><input type="date" data-service-field="dueDate" value="${toDateInputValue(record.dueDate)}" /></span></label>
        <label class="classic-field"><span>Sales Man</span>${employeeDropdown("salesMan", record.salesMan, "data-service-field")}</label>
        <label class="classic-field"><span>Job Status</span><select class="classic-input" data-service-field="jobStatus">${["Pending", "In Progress", "Ready", "Closed", "Cancelled"].map((status) => `<option ${record.jobStatus === status ? "selected" : ""}>${status}</option>`).join("")}</select></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field"><span>Party Account</span><input data-service-field="partyAccount" value="${record.partyAccount}" /></label>
        <label class="classic-field"><span>Party Name</span><input data-service-field="partyName" value="${record.partyName}" list="customer-options" /></label>
        <label class="classic-field"><span>Place</span><input data-service-field="place" value="${record.place}" /></label>
        <label class="classic-field"><span>Contact No.</span><input data-service-field="contactNo" value="${record.contactNo}" /></label>
      </div>
    </div>
  `;
}

function serviceEntryColumns() {
  return ["#", "Item Name", "Description", "Nos", "Gross Wght", "Stone Wght", "Net Weight", "Complaint", "Add"];
}

function serviceEntryRow(line) {
  return [
    "",
    editCell("itemName", line.itemName),
    editCell("description", line.description),
    editCell("nos", line.nos, "numeric"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    autoCell("net", numericValue(line.net), "decimal"),
    editCell("complaint", line.complaint),
    `<button class="grid-add-button" data-action="add-service-line">Add</button>`
  ];
}

function serviceColumns() {
  return ["Sl", "X", "Item Name", "Description", "Nos", "Gross Weight", "Stone Weight", "Net Weight", "Complaint"];
}

function serviceLineInput(index, field, value, mode = "text", extraClass = "") {
  return `<input class="grid-input ${extraClass}" data-service-line-field="${field}" data-index="${index}" inputmode="${mode}" value="${value ?? ""}" />`;
}

function serviceRow(line, index) {
  return [
    index + 1,
    `<button class="row-remove" data-action="delete-service-line" data-index="${index}">X</button>`,
    serviceLineInput(index, "itemName", line.itemName),
    serviceLineInput(index, "description", line.description),
    serviceLineInput(index, "nos", line.nos, "numeric"),
    serviceLineInput(index, "gross", numericValue(line.gross), "decimal"),
    serviceLineInput(index, "stone", numericValue(line.stone), "decimal"),
    serviceLineInput(index, "net", numericValue(line.net), "decimal", "auto-field"),
    serviceLineInput(index, "complaint", line.complaint)
  ];
}

function serviceBottom(record, totals) {
  return `
    <div class="service-bottom classic-bottom-grid">
      <label class="classic-field remarks-wide"><span>Remarks</span><textarea data-service-field="remarks">${record.remarks}</textarea></label>
      <div class="bill-totals return-bottom service-totals">
        <label><span>Aprx Amount</span><input data-service-field="approxAmount" inputmode="decimal" value="${moneyValue(totals.approxAmount)}" /></label>
        <label><span>Advance</span><input ${record.type==="Close"?"readonly":""} data-service-field="advance" inputmode="decimal" value="${moneyValue(totals.advance)}" /></label>
        ${record.type==="Close"?`<label><span>Final Payment</span><input data-service-field="cashPayment" inputmode="decimal" value="${moneyValue(totals.cashPayment)}" /></label>`:""}
        <label><span>Balance</span><input class="orange-readout" value="${moneyValue(totals.balance)}" readonly /></label>
      </div>
    </div>
  `;
}

function sampleWorkOrders() {
  const tabs = ["Sample Issue", "Sample Return"];
  if (!tabs.includes(sampleWorkView)) sampleWorkView = tabs[0];
  return `
    ${moduleSwitcher("Work Orders", WORK_ORDER_ITEMS, workOrderView, "data-work-section")}
    <section class="panel management-hero work-smith-hero sample-hero">
      <div>
        <p class="eyebrow">Sample workflow</p>
        <h2>${sampleWorkView}</h2>
        <p>Issue and receive sample ornaments with jeweller, prepared-by and stock movement tracking.</p>
      </div>
      <div class="module-tabs compact-tabs">
        ${tabs.map((tab) => `<button class="module-tab ${sampleWorkView === tab ? "active" : ""}" data-sample-view="${tab}">${tab}</button>`).join("")}
      </div>
    </section>
    ${sampleWorkView === "Sample Return" ? sampleScreen("Return") : sampleScreen("Issue")}
  `;
}

function sampleScreen(type = "Issue") {
  const isReturn = type === "Return";
  state.sampleIssues ||= [];
  state.sampleReturns ||= [];
  if (isReturn) {
    sampleReturnDraft = normalizeSample(sampleReturnDraft || state.sampleReturns[0] || defaultSample("Return"), "Return");
  } else {
    sampleIssueDraft = normalizeSample(sampleIssueDraft || state.sampleIssues[0] || defaultSample("Issue"), "Issue");
  }
  const record = isReturn ? sampleReturnDraft : sampleIssueDraft;
  const totals = sampleFinancials(record);
  const prefix = isReturn ? "sample-return" : "sample-issue";
  return `
    <section class="classic-billing-shell clean-entry-shell panel sample-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", `refresh-${prefix}`)}
        ${toolbarButton("Save", `save-${prefix}`)}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", `delete-${prefix}`)}
        ${toolbarButton("Print", "print-sample")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Close", "close-work-orders")}
      </div>
      ${sampleHeader(record, type)}
      ${classicTransactionTable("sample-entry", sampleEntryColumns(), sampleEntryRow(defaultSampleLine()), sampleColumns(), record.lines.map((line, index) => sampleRow(line, index, type)))}
      ${sampleBottom(record, totals, type)}
    </section>
  `;
}

function sampleHeader(record, type) {
  const attr = type === "Return" ? "data-sample-return-field" : "data-sample-issue-field";
  return `
    <div class="transaction-entry-header sample-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Date</span><span class="field-pair"><input ${attr}="entryNo" value="${escapeHtml(record.entryNo)}" /><input type="date" ${attr}="date" value="${toDateInputValue(record.date)}" /></span></label>
        <label class="classic-field split-field"><span>Ref. No, Time</span><span class="field-pair"><input ${attr}="refNo" value="${escapeHtml(record.refNo)}" /><input ${attr}="time" value="${escapeHtml(record.time)}" /></span></label>
      </div>
      <div class="sample-title-center">
        <input ${attr}="sampleCode" value="${escapeHtml(record.sampleCode)}" />
        <strong>${type === "Return" ? "Sample Return" : "Sample Issue"}</strong>
      </div>
      <div class="classic-fields right">
        <label class="classic-check inline-check"><input type="checkbox" ${attr}="selectJeweller" ${record.selectJeweller ? "checked" : ""} /><span>Jeweller</span>${jewellerDropdown("jewellerName", record.jewellerName, attr)}</label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair staff-pair"><input class="classic-code" value="${staffCodeForName(record.preparedBy)}" readonly />${employeeDropdown("preparedBy", record.preparedBy, attr)}</span></label>
      </div>
    </div>
  `;
}

function sampleEntryColumns() {
  return ["ID", "Barcode", "Item Name", "Qty", "Gross", "Stone", "Net Wght", "Rate", "HMC", "Tax", "Tax Amt", "Total", "Add"];
}

function sampleEntryRow(line) {
  return [
    editCell("itemId", line.itemId),
    editCell("barcode", line.barcode),
    editCell("itemName", line.itemName),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    autoCell("net", numericValue(line.net), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    editCell("hmc", moneyValue(line.hmc), "decimal"),
    editCell("taxPct", numericValue(line.taxPct), "decimal"),
    autoCell("taxAmount", moneyValue(line.taxAmount), "decimal"),
    autoCell("total", moneyValue(line.total), "decimal"),
    `<button class="grid-add-button" data-action="add-sample-line">+ Add</button>`
  ];
}

function sampleColumns() {
  return ["SL", "X", "ID", "Barcode", "Item Name", "Qty", "Gross", "Stone", "Net Wght", "Rate", "HMC", "Tax", "Tax Amt", "Total"];
}

function sampleRow(line, index, type) {
  const action = type === "Return" ? "delete-sample-return-line" : "delete-sample-issue-line";
  return [
    index + 1,
    `<button class="mini-danger" data-action="${action}" data-index="${index}">X</button>`,
    escapeHtml(line.itemId || ""),
    escapeHtml(line.barcode || ""),
    escapeHtml(line.itemName || ""),
    numericValue(line.qty, 0),
    grams(line.gross),
    grams(line.stone),
    grams(line.net),
    money(line.rate),
    money(line.hmc),
    numericValue(line.taxPct),
    money(line.taxAmount),
    money(line.total)
  ];
}

function sampleBottom(record, totals, type) {
  const attr = type === "Return" ? "data-sample-return-field" : "data-sample-issue-field";
  return `
    <div class="sample-bottom">
      <label class="sample-remarks"><span>Remarks</span><textarea ${attr}="remarks">${escapeHtml(record.remarks)}</textarea></label>
      <label class="classic-check"><input type="checkbox" ${attr}="showRate" ${record.showRate ? "checked" : ""} /><span>Show Rate</span></label>
      <span></span>
      <label class="sample-total"><span>Total Amount</span><input value="${moneyValue(totals.totalAmount)}" readonly /></label>
    </div>
  `;
}

function polishingScreen() {
  state.polishingEntries ||= [];
  polishingDraft = normalizePolishingEntry(polishingDraft || state.polishingEntries[0] || defaultPolishingEntry());
  const record = polishingDraft;
  const totals = polishingFinancials(record);
  return `
    ${moduleSwitcher("Work Orders", WORK_ORDER_ITEMS, workOrderView, "data-work-section")}
    <section class="classic-billing-shell clean-entry-shell panel sample-work-shell polishing-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh-polishing")}
        ${toolbarButton("Update", "save-polishing")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "delete-polishing")}
        ${toolbarButton("Print", "print-polishing")}
        ${toolbarButton("Close", "close-work-orders")}
      </div>
      <label class="classic-field"><span>Movement</span><select data-polishing-movement><option value="Issue" ${record.movement!=="Return"?"selected":""}>Issue for polishing</option><option value="Return" ${record.movement==="Return"?"selected":""}>Return from polishing</option></select></label>
      ${polishingHeader(record)}
      ${classicTransactionTable("polishing-item-entry", polishingEntryColumns(), polishingEntryRow(defaultPolishingLine()), polishingColumns(), record.lines.map(polishingRow))}
      ${classicTransactionTable("polishing-stone-entry", polishingStoneEntryColumns(), polishingStoneEntryRow(defaultPolishingStoneLine()), polishingStoneColumns(), record.stones.map(polishingStoneRow))}
      ${polishingBottom(record, totals)}
    </section>
  `;
}

function polishingHeader(record) {
  const partyOptions = ["", ...(state.parties || []).map((party) => party.name)];
  return `
    <div class="transaction-entry-header polishing-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Date</span><span class="field-pair"><input data-polishing-field="entryNo" value="${escapeHtml(record.entryNo)}" /><input type="date" data-polishing-field="date" value="${toDateInputValue(record.date)}" /></span></label>
        <label class="classic-field split-field"><span>Ref. No, Time</span><span class="field-pair"><input data-polishing-field="refNo" value="${escapeHtml(record.refNo)}" /><input data-polishing-field="time" value="${escapeHtml(record.time)}" /></span></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-check inline-check"><input type="checkbox" data-polishing-field="hasParty" ${record.hasParty ? "checked" : ""} /><span>Party Name</span><select data-polishing-field="partyName">${partyOptions.map((option) => `<option ${option === record.partyName ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair staff-pair"><input class="classic-code" value="${staffCodeForName(record.preparedBy)}" readonly />${employeeDropdown("preparedBy", record.preparedBy, "data-polishing-field")}</span></label>
      </div>
    </div>
  `;
}

function polishingEntryColumns() {
  return ["ID", "Barcode", "Item Name", "Qty", "Gross", "Stone", "Net Wght", "Add"];
}

function polishingEntryRow(line) {
  return [
    editCell("itemId", line.itemId),
    editCell("barcode", line.barcode),
    editCell("itemName", line.itemName),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    autoCell("net", numericValue(line.net), "decimal"),
    `<button class="grid-add-button" data-action="add-polishing-line">+ Add</button>`
  ];
}

function polishingColumns() {
  return ["X", "Sl", "ID", "Barcode", "Item Name", "Qty", "Gross", "Stone", "Net Wght"];
}

function polishingRow(line, index) {
  return [
    `<button class="mini-danger" data-action="delete-polishing-line" data-index="${index}">X</button>`,
    index + 1,
    escapeHtml(line.itemId || ""),
    escapeHtml(line.barcode || ""),
    escapeHtml(line.itemName || ""),
    numericValue(line.qty, 0),
    grams(line.gross),
    grams(line.stone),
    grams(line.net)
  ];
}

function polishingStoneEntryColumns() {
  return ["ICo", "Barcode", "Color Type", "Color Scale", "Shape", "Cut", "Clarity", "Seive/Size", "Carat/Cent", "CT", "Pcs", "Purchase Rate", "Selling Rate", "Amount", "Add"];
}

function polishingStoneEntryRow(line) {
  return [
    editCell("code", line.code),
    editCell("barcode", line.barcode),
    selectCell("colorType", line.colorType, ["", "White", "Fancy", "Yellow", "Blue", "Pink"]),
    selectCell("colorScale", line.colorScale, ["", "D", "E", "F", "G", "H", "I"]),
    selectCell("shape", line.shape, ["", "Round", "Oval", "Pear", "Princess", "Emerald"]),
    selectCell("cut", line.cut, ["", "Excellent", "Very Good", "Good", "Fair"]),
    selectCell("clarity", line.clarity, ["", "VVS", "VS", "SI", "I"]),
    editCell("sieveSize", line.sieveSize),
    editCell("caratCent", numericValue(line.caratCent), "decimal"),
    selectCell("ct", line.ct, ["Cnt", "Ct"]),
    editCell("pcs", numericValue(line.pcs, 0), "decimal"),
    editCell("purchaseRate", moneyValue(line.purchaseRate), "decimal"),
    editCell("sellingRate", moneyValue(line.sellingRate), "decimal"),
    autoCell("amount", moneyValue(line.amount), "decimal"),
    `<button class="grid-add-button" data-action="add-polishing-stone">+ Add</button>`
  ];
}

function polishingStoneColumns() {
  return ["X", "Sl", "ICo", "Barcode", "Color Type", "Color Scale", "Shape", "Cut", "Clarity", "Seive / Size", "Carat / Cent", "CT", "Pcs", "Purchase Rate", "Selling Rate", "Amount"];
}

function polishingStoneRow(line, index) {
  return [
    `<button class="mini-danger" data-action="delete-polishing-stone" data-index="${index}">X</button>`,
    index + 1,
    escapeHtml(line.code || ""),
    escapeHtml(line.barcode || ""),
    escapeHtml(line.colorType || ""),
    escapeHtml(line.colorScale || ""),
    escapeHtml(line.shape || ""),
    escapeHtml(line.cut || ""),
    escapeHtml(line.clarity || ""),
    escapeHtml(line.sieveSize || ""),
    numericValue(line.caratCent),
    escapeHtml(line.ct || ""),
    numericValue(line.pcs, 0),
    money(line.purchaseRate),
    money(line.sellingRate),
    money(line.amount)
  ];
}

function polishingBottom(record, totals) {
  return `
    <div class="polishing-bottom">
      <label class="sample-remarks"><span>Remarks</span><textarea data-polishing-field="remarks">${escapeHtml(record.remarks)}</textarea></label>
      <div class="polishing-totals">
        <span>Total Net Weight</span><input value="${grams(totals.net)}" readonly />
        <span>Stone Amount</span><input value="${moneyValue(totals.stoneAmount)}" readonly />
        <span>Total Amount</span><input value="${moneyValue(totals.totalAmount)}" readonly />
      </div>
    </div>
  `;
}

function refineryWorkOrders() {
  const tabs = ["Refinery Issue", "Refinery Return", "Refinery Final Return", "Melting Issue", "Melting Return"];
  if (!tabs.includes(refineryView)) refineryView = tabs[0];
  const activeScreen = refineryView === "Refinery Return"
    ? refineryReturnScreen()
    : refineryView === "Refinery Final Return"
      ? refineryFinalReturnScreen()
      : refineryView === "Melting Issue"
        ? meltingIssueScreen()
        : refineryView === "Melting Return"
          ? meltingReturnScreen()
          : refineryIssueScreen();
  return `
    ${moduleSwitcher("Work Orders", WORK_ORDER_ITEMS, workOrderView, "data-work-section")}
    <section class="panel management-hero work-smith-hero refinery-hero">
      <div>
        <p class="eyebrow">Refinery workflow</p>
        <h2>${refineryView}</h2>
        <p>Issue melting items, record test return, and close final refined return with live weight and amount calculations.</p>
      </div>
      <div class="module-tabs compact-tabs">
        ${tabs.map((item) => `<button class="module-tab ${refineryView === item ? "active" : ""}" data-refinery-view="${item}">${item}</button>`).join("")}
      </div>
    </section>
    ${activeScreen}
  `;
}

function refineryIssueScreen() {
  state.refineryIssues ||= [];
  refineryIssueDraft = normalizeRefineryIssue(refineryIssueDraft || state.refineryIssues[0] || defaultRefineryIssue());
  const record = refineryIssueDraft;
  const totals = refineryIssueFinancials(record);
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell refinery-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save", "save-refinery-issue")}
        ${toolbarButton("Refresh", "refresh-refinery-issue")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "delete-refinery-issue")}
        ${toolbarButton("Close", "close-work-orders")}
      </div>
      ${refineryIssueHeader(record)}
      ${classicTransactionTable("refinery-issue-entry", refineryIssueEntryColumns(), refineryIssueEntryRow(defaultRefineryIssueLine()), refineryIssueColumns(), record.lines.map(refineryIssueRow))}
      <div class="refinery-work-bottom issue-bottom">
        ${refineryTotalInput("Issue Weight", numericValue(totals.issueWeight), true)}
        ${refineryTotalInput("Issue Amount", moneyValue(totals.issueAmount), true)}
      </div>
    </section>
  `;
}

function meltingIssueScreen() {
  state.meltingIssues ||= [];
  meltingIssueDraft = normalizeMeltingIssue(meltingIssueDraft || state.meltingIssues[0] || defaultMeltingIssue());
  const record = meltingIssueDraft;
  const totals = meltingIssueFinancials(record);
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell refinery-work-shell melting-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save F9", "save-melting-issue")}
        ${toolbarButton("Refresh", "refresh-melting-issue")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "delete-melting-issue")}
        ${toolbarButton("Close", "close-work-orders")}
      </div>
      ${meltingIssueHeader(record)}
      ${classicTransactionTable("melting-issue-entry", meltingIssueEntryColumns(), meltingIssueEntryRow(defaultMeltingIssueLine()), meltingIssueColumns(), record.lines.map(meltingIssueRow))}
      <div class="refinery-work-bottom issue-bottom">
        ${refineryTotalInput("Issue Weight", numericValue(totals.issueWeight), true)}
        ${refineryTotalInput("Issue Amount", moneyValue(totals.issueAmount), true)}
      </div>
    </section>
  `;
}

function meltingIssueHeader(record) {
  return `
    <div class="transaction-entry-header refinery-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-melting-issue-field="entryNo" value="${record.entryNo}" /><input data-melting-issue-field="refNo" value="${record.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" data-melting-issue-field="date" value="${toDateInputValue(record.date)}" /><input data-melting-issue-field="time" value="${record.time}" /></span></label>
        <label class="classic-field"><span>Issue Type</span>${plainSelect("issueType", record.issueType, ["Melting", "Testing", "Re-Melting"], "data-melting-issue-field")}</label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field"><span>Refiner Name</span>${refinerDropdown("refinerName", record.refinerName, "data-melting-issue-field")}</label>
        <label class="classic-field"><span>Prepared By</span>${employeeDropdown("preparedBy", record.preparedBy, "data-melting-issue-field")}</label>
      </div>
    </div>
  `;
}

function meltingIssueEntryColumns() {
  return ["Item ID", "Item Name", "Nos", "Gross Wght", "Stone Wght", "Net Wght", "Rate", "Amount", "Add"];
}

function meltingIssueEntryRow(line) {
  return [
    editCell("itemId", line.itemId),
    editCell("itemName", line.itemName),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    autoCell("net", numericValue(line.net), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    autoCell("amount", moneyValue(line.amount), "decimal"),
    `<button class="grid-add-button" data-action="add-melting-issue-line">+ Add</button>`
  ];
}

function meltingIssueColumns() {
  return ["SL", "ID", "Item Name", "Qty", "Gross", "Stone", "Net", "Rate", "Amount", "X"];
}

function meltingIssueRow(line, index) {
  return [
    index + 1,
    line.itemId || "",
    line.itemName || "",
    numericValue(line.qty, 0),
    grams(line.gross),
    grams(line.stone),
    grams(line.net),
    money(line.rate),
    money(line.amount),
    `<button class="line-delete" data-action="delete-melting-issue-line" data-index="${index}">x</button>`
  ];
}

function meltingReturnScreen() {
  state.meltingReturns ||= [];
  meltingReturnDraft = normalizeMeltingReturn(meltingReturnDraft || state.meltingReturns[0] || defaultMeltingReturn());
  const record = meltingReturnDraft;
  const totals = meltingReturnFinancials(record);
  const issueActive = meltingReturnView === "Issue";
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell refinery-work-shell melting-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save", "save-melting-return")}
        ${toolbarButton("Refresh", "refresh-melting-return")}
        ${toolbarButton("Search", "find-melting-return")}
        ${toolbarButton("Delete", "delete-melting-return")}
        ${toolbarButton("Close", "close-work-orders")}
      </div>
      <div class="classic-subtabs refinery-inner-tabs">
        <button class="${issueActive ? "" : "active"}" type="button" data-melting-return-view="Final Return">Final Return</button>
        <button class="${issueActive ? "active" : ""}" type="button" data-melting-return-view="Issue">Issue</button>
      </div>
      ${issueActive ? meltingReturnIssueDetails(record) : `
        ${meltingReturnHeader(record)}
        <section class="classic-entry-area billing-section refinery-final-table">
          <div class="classic-detail-grid">${table(meltingReturnColumns(), record.lines.map(meltingReturnRow))}</div>
        </section>
        ${meltingReturnTotals(record, totals)}
      `}
    </section>
  `;
}

function meltingReturnIssueDetails(returnRecord) {
  const issue = selectedMeltingIssue(returnRecord.pendingIssueId);
  const lines = issue?.lines || [];
  return `
    <div class="transaction-entry-header refinery-header melting-return-issue-header">
      <div class="classic-fields left">
        ${refineryIssuedReadout("Entry No, Ref No", issue?.entryNo, issue?.refNo, "", true)}
        ${refineryIssuedReadout("Date, Time", issue?.date, issue?.time, "", true)}
      </div>
      <div class="melting-issue-type-readout">
        <input value="${issue?.issueType || ""}" readonly aria-label="Issue type" />
      </div>
      <div class="classic-fields right">
        ${refineryIssuedReadout("Refiner Name", issue?.refinerName)}
        ${refineryPreparedByReadout(issue?.preparedBy)}
      </div>
    </div>
    <section class="classic-entry-area billing-section melting-return-issue-table">
      <div class="classic-detail-grid">
        ${table(meltingReturnIssueColumns(), lines.map(meltingReturnIssueRow))}
        ${issue ? "" : `<div class="refinery-issued-empty">Select a pending Melting Issue in Final Return to view its details.</div>`}
      </div>
    </section>
  `;
}

function meltingReturnIssueColumns() {
  return ["Sl", "Item Name", "Qty", "Gross Weight", "Net Weight", "Rate", "Amount"];
}

function meltingReturnIssueRow(line, index) {
  return [
    index + 1,
    line.itemName || "",
    numericValue(line.qty, 0),
    grams(line.gross),
    grams(line.net),
    money(line.rate),
    money(line.amount)
  ];
}

function meltingReturnHeader(record) {
  return `
    <div class="transaction-entry-header refinery-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-melting-return-field="entryNo" value="${record.entryNo}" /><input data-melting-return-field="refNo" value="${record.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" data-melting-return-field="date" value="${toDateInputValue(record.date)}" /><input data-melting-return-field="time" value="${record.time}" /></span></label>
        <label class="classic-field split-field"><span>Pending</span><span class="field-pair">${meltingPendingDropdown("pendingIssueId", record.pendingIssueId, "data-melting-return-field")}<input value="${moneyValue(activeGoldRate())}" readonly /></span></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field"><span>Prepared By</span>${employeeDropdown("preparedBy", record.preparedBy, "data-melting-return-field")}</label>
        <label class="classic-field"><span>Remark</span><textarea data-melting-return-field="remark">${record.remark}</textarea></label>
      </div>
    </div>
  `;
}

function meltingReturnColumns() {
  return ["Sl", "Item Name", "Issued Weight", "Melting Loss", "Test Weight", "Received Weight", "Touch", "Rate", "Bottle Stock Weight", "Amount"];
}

function meltingReturnRow(line, index) {
  return [
    index + 1,
    editableMeltingReturnLineInput(index, "itemName", line.itemName),
    editableMeltingReturnLineInput(index, "issuedWeight", numericValue(line.issuedWeight), "decimal"),
    editableMeltingReturnLineInput(index, "meltingLoss", numericValue(line.meltingLoss), "decimal"),
    editableMeltingReturnLineInput(index, "testWeight", numericValue(line.testWeight), "decimal"),
    editableMeltingReturnLineInput(index, "receivedWeight", numericValue(line.receivedWeight), "decimal"),
    editableMeltingReturnLineInput(index, "touch", numericValue(line.touch), "decimal"),
    editableMeltingReturnLineInput(index, "rate", moneyValue(line.rate), "decimal"),
    editableMeltingReturnLineInput(index, "bottleStockWeight", numericValue(line.bottleStockWeight), "decimal"),
    `<input class="grid-input auto-field" value="${moneyValue(line.amount)}" readonly />`
  ];
}

function meltingReturnTotals(record, totals) {
  return `
    <div class="refinery-work-bottom refinery-final-bottom">
      <div class="classic-fields">
        ${meltingTotalInput("Refiner charge", moneyValue(record.refinerCharge), false, "refinerCharge")}
        ${meltingTotalInput("Addition", moneyValue(record.addition), false, "addition")}
        ${meltingTotalInput("Discount", moneyValue(record.discount), false, "discount")}
      </div>
      <div class="classic-fields">
        ${meltingTotalInput("Total", moneyValue(totals.total), true)}
        ${meltingTotalInput("Cash paid", moneyValue(record.cashPaid), false, "cashPaid")}
        ${meltingTotalInput("Balance", moneyValue(totals.balance), true)}
      </div>
    </div>
  `;
}

function refineryIssueHeader(record) {
  return `
    <div class="transaction-entry-header refinery-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-refinery-issue-field="entryNo" value="${record.entryNo}" /><input data-refinery-issue-field="refNo" value="${record.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" data-refinery-issue-field="date" value="${toDateInputValue(record.date)}" /><input data-refinery-issue-field="time" value="${record.time}" /></span></label>
        <label class="classic-field split-field"><span>Expected Touch</span><span class="field-pair"><input class="important-input" data-refinery-issue-field="expectedTouch" value="${moneyValue(record.expectedTouch)}" />${plainSelect("metalType", record.metalType, ["Gold", "Silver"], "data-refinery-issue-field")}</span></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field"><span>Refiner Name</span>${refinerDropdown("refinerName", record.refinerName, "data-refinery-issue-field")}</label>
        <label class="classic-field"><span>Prepared By</span>${employeeDropdown("preparedBy", record.preparedBy, "data-refinery-issue-field")}</label>
        <label class="classic-field"><span>Remark</span><input data-refinery-issue-field="remark" value="${record.remark}" /></label>
      </div>
    </div>
  `;
}

function refineryIssueEntryColumns() {
  return ["ID", "Item Name", "Qty", "Gross", "Stone", "Net", "Rate", "Amount", "Add"];
}

function refineryIssueEntryRow(line) {
  return [
    editCell("itemId", line.itemId),
    editCell("itemName", line.itemName),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    autoCell("net", numericValue(line.net), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    autoCell("amount", moneyValue(line.amount), "decimal"),
    `<button class="grid-add-button" data-action="add-refinery-issue-line">+ Add</button>`
  ];
}

function refineryIssueColumns() {
  return ["SL", "ID", "Item Name", "Qty", "Gross", "Stone", "Net", "Rate", "Amount", "X"];
}

function refineryIssueRow(line, index) {
  return [
    index + 1,
    line.itemId || "",
    line.itemName || "",
    numericValue(line.qty, 0),
    grams(line.gross),
    grams(line.stone),
    grams(line.net),
    money(line.rate),
    money(line.amount),
    `<button class="line-delete" data-action="delete-refinery-issue-line" data-index="${index}">x</button>`
  ];
}

function refineryReturnScreen() {
  state.refineryReturns ||= [];
  refineryReturnDraft = normalizeRefineryReturn(refineryReturnDraft || state.refineryReturns[0] || defaultRefineryReturn());
  const record = refineryReturnDraft;
  const totals = refineryReturnFinancials(record);
  const issuedDetailsActive = refineryReturnView === "Issued Details";
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell refinery-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save", "save-refinery-return")}
        ${toolbarButton("Refresh", "refresh-refinery-return")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "delete-refinery-return")}
        ${toolbarButton("Close", "close-work-orders")}
      </div>
      <div class="classic-subtabs refinery-inner-tabs">
        <button class="${issuedDetailsActive ? "" : "active"}" type="button" data-refinery-return-view="Test Return">Test Return</button>
        <button class="${issuedDetailsActive ? "active" : ""}" type="button" data-refinery-return-view="Issued Details">Issued Details</button>
      </div>
      ${issuedDetailsActive ? refineryIssuedDetails(record) : `
        ${refineryReturnHeader(record)}
        <section class="classic-entry-area billing-section refinery-return-table">
          <div class="classic-detail-grid">${table(refineryReturnColumns(), record.lines.map(refineryReturnRow))}</div>
        </section>
        <div class="refinery-work-bottom">
          ${refineryTotalInput("Issued Weight", numericValue(totals.issuedWeight), true)}
          ${refineryTotalInput("Melting Loss", numericValue(totals.meltingLoss), true)}
          ${refineryTotalInput("Received Weight", numericValue(totals.receivedWeight), true)}
          ${refineryTotalInput("Bottle Stock Weight", numericValue(totals.bottleStockWeight), true)}
          ${refineryTotalInput("Test Weight", numericValue(totals.testWeight), true)}
          ${refineryTotalInput("Reissue Weight", numericValue(totals.reissueWeight), true)}
        </div>
      `}
    </section>
  `;
}

function refineryIssuedDetails(returnRecord, extraClass = "") {
  const issue = selectedRefineryIssue(returnRecord.pendingIssueId);
  const lines = issue?.lines || [];
  return `
    <div class="transaction-entry-header refinery-header refinery-issued-header ${extraClass}">
      <div class="classic-fields left">
        ${refineryIssuedReadout("Entry No, Ref No", issue?.entryNo, issue?.refNo, "", true)}
        ${refineryIssuedReadout("Date, Time", issue?.date, issue?.time, "", true)}
        ${refineryIssuedReadout("Expected Touch", issue ? moneyValue(issue.expectedTouch) : "", "", "important-input")}
      </div>
      <div class="classic-fields right">
        ${refineryIssuedReadout("Refiner Name", issue?.refinerName)}
        ${refineryPreparedByReadout(issue?.preparedBy)}
        ${refineryIssuedReadout("Remark", issue?.remark)}
      </div>
    </div>
    <section class="classic-entry-area billing-section refinery-issued-table ${extraClass}">
      <div class="classic-detail-grid">
        ${table(refineryIssuedColumns(), lines.map(refineryIssuedRow))}
        ${issue ? "" : `<div class="refinery-issued-empty">Select a refinery pending issue in Test Return to view its issued details.</div>`}
      </div>
    </section>
  `;
}

function refineryIssuedReadout(label, first = "", second = "", inputClass = "", paired = false) {
  const inputs = `<input class="${inputClass}" value="${first || ""}" readonly />${paired ? `<input value="${second || ""}" readonly />` : ""}`;
  return `<label class="classic-field ${paired ? "split-field" : ""}"><span>${label}</span><span class="${paired ? "field-pair" : "issued-readout"}">${inputs}</span></label>`;
}

function refineryPreparedByReadout(value = "") {
  return `<label class="classic-field"><span>Prepared By</span>${readonlyEmployeeDropdown(value)}</label>`;
}

function refineryIssuedColumns() {
  return ["Sl", "Item Name", "Qty", "Gross Weight", "Stone Weight", "Net Weight", "Rate", "Amount"];
}

function refineryIssuedRow(line, index) {
  return [
    index + 1,
    line.itemName || "",
    numericValue(line.qty, 0),
    grams(line.gross),
    grams(line.stone),
    grams(line.net),
    money(line.rate),
    money(line.amount)
  ];
}

function refineryReturnHeader(record) {
  return `
    <div class="transaction-entry-header refinery-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-refinery-return-field="entryNo" value="${record.entryNo}" /><input data-refinery-return-field="refNo" value="${record.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" data-refinery-return-field="date" value="${toDateInputValue(record.date)}" /><input data-refinery-return-field="time" value="${record.time}" /></span></label>
        <label class="classic-field"><span>Refinary Pending</span>${refineryPendingDropdown("pendingIssueId", record.pendingIssueId, "data-refinery-return-field")}</label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field"><span>Prepared By</span>${employeeDropdown("preparedBy", record.preparedBy, "data-refinery-return-field")}</label>
        <label class="classic-field"><span>Remark</span><input data-refinery-return-field="remark" value="${record.remark}" /></label>
      </div>
    </div>
  `;
}

function refineryReturnColumns() {
  return ["Sl", "Item Name", "Issued Weight", "Melting Loss", "Received Weight", "Bottle Stock Weight", "Test Weight", "Reissue Weight"];
}

function refineryReturnRow(line, index) {
  return [
    index + 1,
    editableRefineryLineInput("return", index, "itemName", line.itemName),
    editableRefineryLineInput("return", index, "issuedWeight", numericValue(line.issuedWeight), "decimal"),
    editableRefineryLineInput("return", index, "meltingLoss", numericValue(line.meltingLoss), "decimal"),
    editableRefineryLineInput("return", index, "receivedWeight", numericValue(line.receivedWeight), "decimal"),
    editableRefineryLineInput("return", index, "bottleStockWeight", numericValue(line.bottleStockWeight), "decimal"),
    editableRefineryLineInput("return", index, "testWeight", numericValue(line.testWeight), "decimal"),
    editableRefineryLineInput("return", index, "reissueWeight", numericValue(line.reissueWeight), "decimal")
  ];
}

function refineryFinalReturnScreen() {
  state.refineryFinalReturns ||= [];
  refineryFinalDraft = normalizeRefineryFinalReturn(refineryFinalDraft || state.refineryFinalReturns[0] || defaultRefineryFinalReturn());
  const record = refineryFinalDraft;
  const totals = refineryFinalFinancials(record);
  const isFinalReturn = refineryFinalView === "Final Return";
  const isTestReturn = refineryFinalView === "Test Return";
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell refinery-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save F9", "save-refinery-final")}
        ${toolbarButton("Refresh", "refresh-refinery-final")}
        ${toolbarButton("Find", "find-refinery-final")}
        ${toolbarButton("Delete", "delete-refinery-final")}
        ${toolbarButton("Close", "close-work-orders")}
        <strong class="classic-rate">Gold 24ct: ${moneyValue(activeGoldRate())}</strong>
        <strong class="classic-rate">Gold Rate <input class="mini-rate" value="${moneyValue(activeGoldRate())}" readonly /></strong>
      </div>
      <div class="classic-subtabs refinery-inner-tabs">
        <button class="${isFinalReturn ? "active" : ""}" type="button" data-refinery-final-view="Final Return">Final Return</button>
        <button class="${isTestReturn ? "active" : ""}" type="button" data-refinery-final-view="Test Return">Test Return</button>
        <button class="${!isFinalReturn && !isTestReturn ? "active" : ""}" type="button" data-refinery-final-view="Issue">Issue</button>
      </div>
      ${isFinalReturn ? `
        ${refineryFinalHeader(record, totals)}
        <section class="classic-entry-area billing-section refinery-final-table">
          <div class="classic-detail-grid">${table(refineryFinalColumns(), record.lines.map(refineryFinalRow))}</div>
        </section>
        ${refineryFinalTotals(record, totals)}
      ` : isTestReturn
        ? refineryFinalTestReturnDetails(record)
        : refineryIssuedDetails(record, "refinery-final-issue-view")}
    </section>
  `;
}

function refineryFinalTestReturnDetails(finalRecord) {
  const returnRecord = selectedRefineryReturn(finalRecord.pendingIssueId);
  const lines = returnRecord?.lines || [];
  return `
    <div class="transaction-entry-header refinery-header refinery-test-return-header">
      <div class="classic-fields left">
        ${refineryIssuedReadout("Entry No, Ref No", returnRecord?.entryNo, returnRecord?.refNo, "", true)}
        ${refineryIssuedReadout("Date, Time", returnRecord?.date, returnRecord?.time, "", true)}
      </div>
      <div class="refinery-test-touch">
        <input value="${moneyValue(finalRecord.expectedTouch)}" readonly aria-label="Expected touch" />
      </div>
      <div class="classic-fields right">
        ${refineryPreparedByReadout(returnRecord?.preparedBy)}
        ${refineryIssuedReadout("Remark", returnRecord?.remark)}
      </div>
    </div>
    <section class="classic-entry-area billing-section refinery-final-test-table">
      <div class="classic-detail-grid">
        ${table(refineryFinalTestColumns(), lines.map(refineryFinalTestRow))}
        ${returnRecord ? "" : `<div class="refinery-issued-empty">Save a Test Return for the selected pending issue to view its details here.</div>`}
      </div>
    </section>
  `;
}

function refineryFinalTestColumns() {
  return ["Sl", "Item Name", "Issued Weight", "Mud Less", "Received Weight", "Bottle Stock Weight", "Test Weight", "Reissue Weight"];
}

function refineryFinalTestRow(line, index) {
  return [
    index + 1,
    line.itemName || "",
    grams(line.issuedWeight),
    grams(line.meltingLoss),
    grams(line.receivedWeight),
    grams(line.bottleStockWeight),
    grams(line.testWeight),
    grams(line.reissueWeight)
  ];
}

function refineryFinalHeader(record, totals) {
  return `
    <div class="transaction-entry-header refinery-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input data-refinery-final-field="entryNo" value="${record.entryNo}" /><input data-refinery-final-field="refNo" value="${record.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" data-refinery-final-field="date" value="${toDateInputValue(record.date)}" /><input data-refinery-final-field="time" value="${record.time}" /></span></label>
        <label class="classic-field"><span>Refinary Pending</span>${refineryPendingDropdown("pendingIssueId", record.pendingIssueId, "data-refinery-final-field")}</label>
        <label class="classic-field split-field"><span>Expected, Diff. Touch</span><span class="field-pair"><input data-refinery-final-field="expectedTouch" value="${moneyValue(record.expectedTouch)}" /><input data-refinery-final-field="diffTouch" value="${moneyValue(record.diffTouch)}" /></span></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field"><span>Prepared By</span>${employeeDropdown("preparedBy", record.preparedBy, "data-refinery-final-field")}</label>
        <label class="classic-field"><span>Remark</span><textarea data-refinery-final-field="remark">${record.remark}</textarea></label>
        <label class="classic-field split-field"><span>Issued, Refined Amt</span><span class="field-pair"><input value="${moneyValue(refineryIssueFinancials(selectedRefineryIssue(record.pendingIssueId) || {}).issueAmount)}" readonly /><input value="${moneyValue(totals.refinedAmount)}" readonly /></span></label>
      </div>
    </div>
  `;
}

function refineryFinalColumns() {
  return ["Sl", "Item Name", "Received Weight", "Aciding Loss", "Test Weight", "Touch", "Bottle Stock Weight", "Rate", "Amount"];
}

function refineryFinalRow(line, index) {
  return [
    index + 1,
    editableRefineryLineInput("final", index, "itemName", line.itemName),
    editableRefineryLineInput("final", index, "receivedWeight", numericValue(line.receivedWeight), "decimal"),
    editableRefineryLineInput("final", index, "acidingLoss", numericValue(line.acidingLoss), "decimal"),
    editableRefineryLineInput("final", index, "testWeight", numericValue(line.testWeight), "decimal"),
    editableRefineryLineInput("final", index, "touch", numericValue(line.touch), "decimal"),
    editableRefineryLineInput("final", index, "bottleStockWeight", numericValue(line.bottleStockWeight), "decimal"),
    editableRefineryLineInput("final", index, "rate", moneyValue(line.rate), "decimal"),
    `<input class="grid-input auto-field" value="${moneyValue(line.amount)}" readonly />`
  ];
}

function refineryFinalTotals(record, totals) {
  return `
    <div class="refinery-work-bottom refinery-final-bottom">
      <div class="classic-fields">
        ${refineryTotalInput("Refiner charge", moneyValue(record.refinerCharge), false, "refinerCharge")}
        ${refineryTotalInput("Addition", moneyValue(record.addition), false, "addition")}
        ${refineryTotalInput("Discount", moneyValue(record.discount), false, "discount")}
      </div>
      <div class="classic-fields">
        ${refineryTotalInput("Total", moneyValue(totals.total), true)}
        ${refineryTotalInput("Cash paid", moneyValue(record.cashPaid), false, "cashPaid")}
        ${refineryTotalInput("Balance", moneyValue(totals.balance), true)}
      </div>
    </div>
  `;
}

function editableRefineryLineInput(kind, index, field, value, inputMode = "text") {
  const attr = kind === "final" ? "data-refinery-final-line-field" : "data-refinery-return-line-field";
  return `<input class="grid-input" ${attr}="${field}" data-index="${index}" inputmode="${inputMode}" value="${value ?? ""}" />`;
}

function editableMeltingReturnLineInput(index, field, value, inputMode = "text") {
  return `<input class="grid-input" data-melting-return-line-field="${field}" data-index="${index}" inputmode="${inputMode}" value="${value ?? ""}" />`;
}

function refineryTotalInput(label, value, readonly = true, field = "") {
  const attr = field ? `data-refinery-final-field="${field}"` : "";
  return `<label class="classic-total-box wide"><span>${label}</span><input ${attr} value="${value}" ${readonly ? "readonly" : ""} /></label>`;
}

function meltingTotalInput(label, value, readonly = true, field = "") {
  const attr = field ? `data-melting-return-field="${field}"` : "";
  return `<label class="classic-total-box wide"><span>${label}</span><input ${attr} value="${value}" ${readonly ? "readonly" : ""} /></label>`;
}

function refinerDropdown(field, value, attr) {
  const options = ["", ...refinerOptions()];
  return `<select class="classic-input" ${attr}="${field}">${options.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function refineryPendingDropdown(field, value, attr) {
  const options = refineryPendingOptions();
  return `<select class="classic-input" ${attr}="${field}">
    <option value="">Select pending issue</option>
    ${options.map((option) => `<option value="${option.id}" ${option.id === value ? "selected" : ""}>${option.label}</option>`).join("")}
  </select>`;
}

function meltingPendingDropdown(field, value, attr) {
  const options = meltingPendingOptions();
  return `<select class="classic-input" ${attr}="${field}">
    <option value="">Select pending issue</option>
    ${options.map((option) => `<option value="${option.id}" ${option.id === value ? "selected" : ""}>${option.label}</option>`).join("")}
  </select>`;
}

function smithWorkOrders() {
  const tabs = workOrderView === "Jeweller"
    ? ["Jeweller", "Cash for Weight Jeweller"]
    : ["Smith", "Cash for Weight Smith"];
  if (!tabs.includes(smithWorkView)) smithWorkView = tabs[0];
  const activeScreen = smithWorkView === "Cash for Weight Smith"
    ? cashForWeightSmithScreen()
    : smithWorkView === "Jeweller"
      ? jewellerWorkOrderScreen()
      : smithWorkView === "Cash for Weight Jeweller"
        ? cashForWeightJewellerScreen()
        : smithWorkOrderScreen();
  return `
    ${moduleSwitcher("Work Orders", WORK_ORDER_ITEMS, workOrderView, "data-work-section")}
    <section class="panel management-hero work-smith-hero">
      <div>
        <p class="eyebrow">Work order workflow</p>
        <h2>${smithWorkView}</h2>
        <p>Issue, receive, pay by weight and keep Smith/Jeweller touch and wastage balances in one compact window.</p>
      </div>
      <div class="module-tabs compact-tabs">
        ${tabs.map((item) => `<button class="module-tab ${smithWorkView === item ? "active" : ""}" data-smith-work-view="${item}">${item}</button>`).join("")}
      </div>
    </section>
    ${activeScreen}
  `;
}

function smithWorkOrderScreen() {
  state.smithWorkOrders ||= [];
  smithWorkDraft = normalizeSmithWorkOrder(smithWorkDraft || state.smithWorkOrders[0] || defaultSmithWorkOrder());
  const bill = smithWorkDraft;
  const totals = smithWorkFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh-smith-work")}
        ${toolbarButton("Save", "save-smith-work")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "delete-smith-work")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-smith-work")}
        ${toolbarButton("Add Exp", "work-add-expense")}
        ${toolbarButton("Close", "close-work-orders")}
        <strong class="classic-rate">Gold Rate <input class="mini-rate" data-smith-field="goldRate" value="${moneyValue(activeGoldRate())}" readonly /></strong>
      </div>
      ${smithWorkHeader(bill)}
      ${classicTransactionTable("smith-work-entry", smithWorkEntryColumns(), smithWorkEntryRow(defaultSmithWorkLine()), smithWorkColumns(), bill.lines.map(smithWorkRow))}
      ${smithWorkTotals(bill, totals)}
    </section>
  `;
}

function cashForWeightSmithScreen() {
  state.cashWeightSmiths ||= [];
  cashWeightSmithDraft = normalizeCashWeightSmith(cashWeightSmithDraft || state.cashWeightSmiths[0] || defaultCashWeightSmith());
  const record = cashWeightSmithDraft;
  const totals = cashWeightSmithFinancials(record);
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell cash-weight-smith-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh-cash-smith")}
        ${toolbarButton("Save", "save-cash-smith")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "delete-cash-smith")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-cash-smith")}
        ${toolbarButton("Close", "close-work-orders")}
        <strong class="classic-rate">Gold Rate <input class="mini-rate" value="${moneyValue(activeGoldRate())}" readonly /></strong>
      </div>
      ${cashWeightSmithHeader(record)}
      ${classicTransactionTable("cash-smith-entry", cashWeightSmithEntryColumns(), cashWeightSmithEntryRow(defaultCashWeightSmithLine()), cashWeightSmithColumns(), record.lines.map(cashWeightSmithRow))}
      ${cashWeightSmithTotals(record, totals)}
    </section>
  `;
}

function jewellerWorkOrderScreen() {
  state.jewellerWorkOrders ||= [];
  jewellerWorkDraft = normalizeJewellerWorkOrder(jewellerWorkDraft || state.jewellerWorkOrders[0] || defaultJewellerWorkOrder());
  const bill = jewellerWorkDraft;
  const totals = jewellerWorkFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell jeweller-work-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh-jeweller-work")}
        ${toolbarButton("Save", "save-jeweller-work")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "delete-jeweller-work")}
        ${toolbarButton("Print", "print-jeweller-work")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Export", "export-report")}
        ${toolbarButton("Import", "import-stock")}
        ${toolbarButton("Close", "close-work-orders")}
        ${toolbarButton("AccRepost", "work-repost")}
        <strong class="classic-rate">Gold Rate <input class="mini-rate" value="${moneyValue(activeGoldRate())}" readonly /></strong>
      </div>
      ${jewellerWorkHeader(bill)}
      ${classicTransactionTable("jeweller-work-entry", jewellerWorkEntryColumns(), jewellerWorkEntryRow(defaultJewellerWorkLine()), jewellerWorkColumns(), bill.lines.map(jewellerWorkRow))}
      ${jewellerWorkTotals(bill, totals)}
    </section>
  `;
}

function cashForWeightJewellerScreen() {
  state.cashWeightJewellers ||= [];
  cashWeightJewellerDraft = normalizeCashWeightJeweller(cashWeightJewellerDraft || state.cashWeightJewellers[0] || defaultCashWeightJeweller());
  const record = cashWeightJewellerDraft;
  const totals = cashWeightJewellerFinancials(record);
  return `
    <section class="classic-billing-shell clean-entry-shell panel smith-work-shell cash-weight-jeweller-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Refresh", "refresh-cash-jeweller")}
        ${toolbarButton("Save", "save-cash-jeweller")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "delete-cash-jeweller")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-cash-jeweller")}
        ${toolbarButton("Close", "close-work-orders")}
        <strong class="classic-rate">Gold Rate <input class="mini-rate" value="${moneyValue(activeGoldRate())}" readonly /></strong>
      </div>
      ${cashWeightJewellerHeader(record)}
      ${classicTransactionTable("cash-jeweller-entry", cashWeightSmithEntryColumns(), cashWeightJewellerEntryRow(defaultCashWeightSmithLine()), cashWeightSmithColumns(), record.lines.map(cashWeightJewellerRow))}
      ${cashWeightJewellerTotals(record, totals)}
    </section>
  `;
}

function smithWorkHeader(bill) {
  return `
    <div class="transaction-entry-header smith-work-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref. No</span><span class="field-pair"><input data-smith-field="entryNo" value="${bill.entryNo}" /><input data-smith-field="refNo" value="${bill.refNo}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" data-smith-field="date" value="${toDateInputValue(bill.date)}" /><input data-smith-field="time" value="${bill.time}" /></span></label>
        <label class="classic-field split-field"><span>Mode, Trans Type</span><span class="field-pair">${plainSelect("paymentMode", bill.paymentMode, ["Cash", "Credit", "Bank"], "data-smith-field")}${plainSelect("transType", bill.transType, ["Normal", "Issue", "Return", "Final Return", "Melting Issue", "Melting Return"], "data-smith-field")}</span></label>
      </div>
      <div class="classic-fields middle smith-flags">
        <label class="checkbox-line"><input type="checkbox" data-smith-check="taxable" ${bill.taxable ? "checked" : ""} /> <strong class="danger-text">Taxable</strong></label>
        <label class="checkbox-line"><input type="checkbox" data-smith-check="skipStone" ${bill.skipStone ? "checked" : ""} /> Skip Stone &lt;F11&gt;</label>
        <label class="checkbox-line"><input type="checkbox" data-smith-check="itemTouch" ${bill.itemTouch ? "checked" : ""} /> Item Touch</label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field split-field"><span>Smith Name</span><span class="field-pair short-code"><input data-smith-field="smithCode" value="${bill.smithCode}" />${smithDropdown("smithName", bill.smithName, "data-smith-field")}</span></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair short-code"><input value="${staffCodeForName(bill.preparedBy)}" readonly />${employeeDropdown("preparedBy", bill.preparedBy, "data-smith-field")}</span></label>
      </div>
    </div>
  `;
}

function cashWeightSmithHeader(record) {
  return `
    <div class="transaction-entry-header smith-work-header cash-smith-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Date</span><span class="field-pair"><input data-cash-smith-field="entryNo" value="${record.entryNo}" /><input type="date" data-cash-smith-field="date" value="${toDateInputValue(record.date)}" /></span></label>
        <label class="classic-field split-field"><span>Ref. No, Time</span><span class="field-pair"><input data-cash-smith-field="refNo" value="${record.refNo}" /><input data-cash-smith-field="time" value="${record.time}" /></span></label>
        <label class="classic-field split-field"><span>Mode, Party Type</span><span class="field-pair">${plainSelect("mode", record.mode, ["Payment", "Receipt"], "data-cash-smith-field")}<select class="classic-input" data-cash-smith-field="partyType"><option selected>Smith</option></select></span></label>
      </div>
      <div class="classic-fields middle">
        <label class="checkbox-line on-account-line"><input type="checkbox" data-cash-smith-check="onAccount" ${record.onAccount ? "checked" : ""} /> On Account</label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field split-field"><span>Party Name</span><span class="field-pair short-code"><input data-cash-smith-field="partyCode" value="${record.partyCode}" />${smithDropdown("partyName", record.partyName, "data-cash-smith-field")}</span></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair short-code"><input value="${staffCodeForName(record.preparedBy)}" readonly />${employeeDropdown("preparedBy", record.preparedBy, "data-cash-smith-field")}</span></label>
        <label class="classic-field split-field"><span>Cash / Bank</span><span class="field-pair short-code"><input data-cash-smith-field="cashBankCode" value="${record.cashBankCode}" />${cashBankDropdown("cashBank", record.cashBank, "data-cash-smith-field")}</span></label>
      </div>
    </div>
  `;
}

function jewellerWorkHeader(bill) {
  return `
    <div class="transaction-entry-header smith-work-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Date</span><span class="field-pair"><input data-jeweller-field="entryNo" value="${bill.entryNo}" /><input type="date" data-jeweller-field="date" value="${toDateInputValue(bill.date)}" /></span></label>
        <label class="classic-field split-field"><span>Ref. No, Time</span><span class="field-pair"><input data-jeweller-field="refNo" value="${bill.refNo}" /><input data-jeweller-field="time" value="${bill.time}" /></span></label>
        <label class="classic-field split-field"><span>Mode,Trans Type</span><span class="field-pair">${plainSelect("paymentMode", bill.paymentMode, ["Cash", "Credit", "Bank"], "data-jeweller-field")}${plainSelect("transType", bill.transType, ["Normal Work", "Issue", "Return", "Final Return", "Melting Issue", "Melting Return"], "data-jeweller-field")}</span></label>
      </div>
      <div class="classic-fields middle smith-flags">
        <label class="checkbox-line"><input type="checkbox" data-jeweller-check="skipStone" ${bill.skipStone ? "checked" : ""} /> Skip Stone &lt;F11&gt;</label>
        <label class="checkbox-line"><input type="checkbox" data-jeweller-check="itemTouch" ${bill.itemTouch ? "checked" : ""} /> Item Touch</label>
      </div>
      <div class="classic-fields right">
        <label class="checkbox-line"><input type="checkbox" data-jeweller-check="jewellerChecked" ${bill.jewellerChecked ? "checked" : ""} /> Jeweller</label>
        <label class="classic-field split-field"><span>Jeweller</span><span class="field-pair short-code"><input data-jeweller-field="jewellerCode" value="${bill.jewellerCode}" />${jewellerDropdown("jewellerName", bill.jewellerName, "data-jeweller-field")}</span></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair short-code"><input value="${staffCodeForName(bill.preparedBy)}" readonly />${employeeDropdown("preparedBy", bill.preparedBy, "data-jeweller-field")}</span></label>
      </div>
    </div>
  `;
}

function cashWeightJewellerHeader(record) {
  return `
    <div class="transaction-entry-header smith-work-header cash-smith-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Date</span><span class="field-pair"><input data-cash-jeweller-field="entryNo" value="${record.entryNo}" /><input type="date" data-cash-jeweller-field="date" value="${toDateInputValue(record.date)}" /></span></label>
        <label class="classic-field split-field"><span>Ref. No, Time</span><span class="field-pair"><input data-cash-jeweller-field="refNo" value="${record.refNo}" /><input data-cash-jeweller-field="time" value="${record.time}" /></span></label>
        <label class="classic-field split-field"><span>Mode, Party Type</span><span class="field-pair">${plainSelect("mode", record.mode, ["Payment", "Receipt"], "data-cash-jeweller-field")}<select class="classic-input" data-cash-jeweller-field="partyType"><option selected>Jeweller</option></select></span></label>
      </div>
      <div class="classic-fields middle">
        <label class="checkbox-line on-account-line"><input type="checkbox" data-cash-jeweller-check="onAccount" ${record.onAccount ? "checked" : ""} /> On Account</label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field split-field"><span>Party Name</span><span class="field-pair short-code"><input data-cash-jeweller-field="partyCode" value="${record.partyCode}" />${jewellerDropdown("partyName", record.partyName, "data-cash-jeweller-field")}</span></label>
        <label class="classic-field split-field"><span>Prepared By</span><span class="field-pair short-code"><input value="${staffCodeForName(record.preparedBy)}" readonly />${employeeDropdown("preparedBy", record.preparedBy, "data-cash-jeweller-field")}</span></label>
        <label class="classic-field split-field"><span>Cash / Bank</span><span class="field-pair short-code"><input data-cash-jeweller-field="cashBankCode" value="${record.cashBankCode}" />${cashBankDropdown("cashBank", record.cashBank, "data-cash-jeweller-field")}</span></label>
      </div>
    </div>
  `;
}

function plainSelect(field, value, options, attr) {
  return `<select class="classic-input" ${attr}="${field}">${options.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function smithDropdown(field, value, attr) {
  const options = (state.parties || []).filter((party) => party.type === "Smith").map((party) => party.name).filter(Boolean);
  const list = options.length ? ["", ...options] : ["", "PRABBHA", "Heera Chains", "MJ GOLD"];
  return `<select class="classic-input" ${attr}="${field}">${list.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function jewellerDropdown(field, value, attr) {
  const options = (state.parties || []).filter((party) => party.type === "Jeweller").map((party) => party.name).filter(Boolean);
  const list = options.length ? ["", ...options] : ["", "Babu Jeweller", "MJ GOLD", "A J C M GOLD"];
  return `<select class="classic-input" ${attr}="${field}">${list.map((option) => `<option ${option === value ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`;
}

function employeeDropdown(field, value, attr) {
  const options = (state.staffs || []).map((staff) => staff.name).filter(Boolean);
  const list = options.length ? ["", ...options] : ["", "BIJU GEORGE", "ABDUL SALAM AP"];
  return `<select class="classic-input" ${attr}="${field}">${list.map((option) => `<option ${option === value ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`;
}

function readonlyEmployeeDropdown(value = "") {
  const options = staffNameOptions();
  const hasSelectedStaff = options.includes(value);
  return `<select class="classic-input prepared-by-readonly" disabled aria-label="Prepared By">
    <option value="" ${hasSelectedStaff ? "" : "selected"}>Select staff</option>
    ${options.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}
  </select>`;
}

function cashBankDropdown(field, value, attr) {
  const options = (state.accountMasters || []).filter((account) => /bank|cash/i.test(`${account.subSchedule} ${account.accountName}`)).map((account) => account.accountName);
  const list = options.length ? options : ["Cash in Hand", "Canara Bank Edakkara", "Scheme Cash"];
  return `<select class="classic-input" ${attr}="${field}">${list.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select>`;
}

function staffCodeForName(name) {
  const staff = (state?.staffs || seed.staffs || []).find((item) => item.name === name);
  return staff?.employeeId || staff?.staffId || "";
}

function smithOpeningWeight(name) {
  const smith = (state.parties || []).find((party) => party.type === "Smith" && party.name === name);
  return Number(smith?.openingWeight || 0);
}

function jewellerOpeningWeight(name) {
  const jeweller = (state.parties || []).find((party) => party.type === "Jeweller" && party.name === name);
  return Number(jeweller?.openingWeight || 0);
}

function smithWorkEntryColumns() {
  return ["ID", "Barcode", "Item Name", "Mode", "Qty", "Gross", "Stone", "Touch", "Wastage", "SM Wght", "Stn Chge", "MC/Grm", "MC", "HMC", "Rate", "Total", "Add"];
}

function smithWorkColumns() {
  return ["Sl", "X", "Barcode", "Item Name", "Mode", "Nos", "Gross", "Stone", "Touch", "Wastage", "SmWght", "StnCharge", "MC/Grm", "MC", "HMC", "Rate", "MudLess", "Total"];
}

function smithWorkEntryRow(line) {
  return [
    editCell("id", ""),
    editCell("barcode", ""),
    editCell("itemName", ""),
    selectCell("mode", "IN", ["IN", "OUT"]),
    editCell("qty", "0", "decimal"),
    editCell("gross", "0.000", "decimal"),
    editCell("stone", "0.000", "decimal"),
    editCell("touch", "0.00", "decimal"),
    editCell("wastage", "0.000", "decimal"),
    autoCell("smWeight", "0.000", "decimal"),
    editCell("stoneCharge", "0.000", "decimal"),
    editCell("mcGram", "0.000", "decimal"),
    autoCell("mc", "0.000", "decimal"),
    editCell("hmc", "0.000", "decimal"),
    editCell("rate", moneyValue(activeGoldRate()), "decimal"),
    autoCell("total", "0.000", "decimal"),
    `<button class="grid-add-button" data-action="add-smith-work-line">+</button>`
  ];
}

function smithWorkRow(line, index) {
  return [
    index + 1,
    `<button class="line-delete" data-action="delete-smith-work-line" data-index="${index}">x</button>`,
    line.barcode || "-",
    line.itemName || "-",
    line.mode,
    numericValue(line.qty, 0),
    grams(line.gross),
    grams(line.stone),
    numericValue(line.touch, 2),
    numericValue(line.wastage),
    grams(line.smWeight),
    money(line.stoneCharge),
    moneyValue(line.mcGram),
    money(line.mc),
    money(line.hmc),
    money(line.rate),
    grams(line.mudLess),
    money(line.total)
  ];
}

function cashWeightSmithEntryColumns() {
  return ["Amount", "Rate", "Weight", "Touch", "Convert", "Net Weight", "Add"];
}

function cashWeightSmithColumns() {
  return ["Sl", "X", "Amount", "Rate", "Weight", "Touch", "Convert", "Net Weight"];
}

function cashWeightSmithEntryRow() {
  return [
    editCell("amount", "0.000", "decimal"),
    editCell("rate", moneyValue(activeGoldRate()), "decimal"),
    editCell("weight", "0.000", "decimal"),
    editCell("touch", "99.50", "decimal"),
    editCell("convert", "100.00", "decimal"),
    autoCell("netWeight", "0.000", "decimal"),
    `<button class="grid-add-button" data-action="add-cash-smith-line">Add</button>`
  ];
}

function cashWeightSmithRow(line, index) {
  return [
    index + 1,
    `<button class="line-delete" data-action="delete-cash-smith-line" data-index="${index}">x</button>`,
    money(line.amount),
    money(line.rate),
    grams(line.weight),
    numericValue(line.touch, 2),
    numericValue(line.convert, 2),
    grams(line.netWeight)
  ];
}

function jewellerWorkEntryColumns() {
  return ["ID", "Barcode", "Item Name", "Mode", "Qty", "Gross", "Stone", "Wastage", "Touch", "JW Wght", "Stn Chge", "Mc/Grm", "VA%", "MC Amt", "HMC", "Rate", "Total", "Add"];
}

function jewellerWorkColumns() {
  return ["#", "X", "Barcode", "Item Name", "Mode", "Qty", "Gross", "Stone", "Wastage", "Touch", "JwWght", "StnCharge", "MC/Grm", "VA%", "MC", "HMC", "Rate", "MudLess", "Pure Wght", "Total", "Net", "ICode", "Item ID", "Bar Slno", "GType", "IType", "Descri"];
}

function jewellerWorkEntryRow(line) {
  return [
    editCell("id", ""),
    editCell("barcode", ""),
    editCell("itemName", ""),
    selectCell("mode", line.mode || "OUT", ["IN", "OUT"]),
    editCell("qty", "0", "decimal"),
    editCell("gross", "0.000", "decimal"),
    editCell("stone", "0.000", "decimal"),
    editCell("wastage", "0.000", "decimal"),
    editCell("touch", "0.00", "decimal"),
    autoCell("jwWeight", "0.000", "decimal"),
    editCell("stoneCharge", "0.000", "decimal"),
    editCell("mcGram", "0.000", "decimal"),
    editCell("vaPercent", "0.00", "decimal"),
    autoCell("mc", "0.000", "decimal"),
    editCell("hmc", "0.000", "decimal"),
    editCell("rate", moneyValue(activeGoldRate()), "decimal"),
    autoCell("total", "0.000", "decimal"),
    `<button class="grid-add-button" data-action="add-jeweller-work-line">Add</button>`
  ];
}

function jewellerWorkRow(line, index) {
  return [
    index + 1,
    `<button class="line-delete" data-action="delete-jeweller-work-line" data-index="${index}">x</button>`,
    line.barcode || "-",
    line.itemName || "-",
    line.mode,
    numericValue(line.qty, 0),
    grams(line.gross),
    grams(line.stone),
    numericValue(line.wastage),
    numericValue(line.touch, 2),
    grams(line.jwWeight),
    money(line.stoneCharge),
    moneyValue(line.mcGram),
    numericValue(line.vaPercent, 2),
    money(line.mc),
    money(line.hmc),
    money(line.rate),
    grams(line.mudLess),
    grams(line.pureWeight),
    money(line.total),
    grams(line.net),
    line.iCode || "",
    line.itemId || "",
    line.barSlno || "",
    line.gType || "",
    line.iType || "",
    line.description || ""
  ];
}

function cashWeightJewellerEntryRow() {
  return [
    editCell("amount", "0.000", "decimal"),
    editCell("rate", moneyValue(activeGoldRate()), "decimal"),
    editCell("weight", "0.000", "decimal"),
    editCell("touch", "99.50", "decimal"),
    editCell("convert", "100.00", "decimal"),
    autoCell("netWeight", "0.000", "decimal"),
    `<button class="grid-add-button" data-action="add-cash-jeweller-line">Add</button>`
  ];
}

function cashWeightJewellerRow(line, index) {
  return [
    index + 1,
    `<button class="line-delete" data-action="delete-cash-jeweller-line" data-index="${index}">x</button>`,
    money(line.amount),
    money(line.rate),
    grams(line.weight),
    numericValue(line.touch, 2),
    numericValue(line.convert, 2),
    grams(line.netWeight)
  ];
}

function smithWorkFinancials(bill) {
  const lines = (bill.lines || []).map(normalizeSmithWorkLine);
  const totalIn = lines.filter((line) => line.mode === "IN");
  const totalOut = lines.filter((line) => line.mode === "OUT");
  const totalInQty = sumField(totalIn, "qty");
  const totalOutQty = sumField(totalOut, "qty");
  const totalInWeight = sumField(totalIn, "smWeight");
  const totalOutWeight = sumField(totalOut, "smWeight");
  const smWeight = totalInWeight - totalOutWeight;
  const opening = operationalPartyOpening("smith",bill);
  const closing = workflowRound(opening - smWeight);
  const stoneAmt = dmdMoneySum(lines.map(line=>line.stoneCharge||0));
  const smithMc = dmdMoneySum(lines.map(line=>line.mc||0));
  const lineTotal = dmdMoneySum(lines.map(line=>line.total||0));
  const totalAmt = bill.postOnlyMc ? dmdMoneySum([stoneAmt,smithMc,...lines.map(line=>line.hmc||0)]) : lineTotal;
  const taxableBase = dmdMoneySum([totalAmt,bill.addition||0,-Number(bill.discount||0)]);
  const gst = bill.taxable ? dmdMoneyTerms([[taxableBase,bill.gstPct||0,.01]]) : 0;
  const netTotal = dmdMoneySum([taxableBase,gst]);
  const balance = dmdMoneySum([netTotal,-Number(bill.cashPayment||0)]);
  return { totalInQty, totalOutQty, totalInWeight, totalOutWeight, smWeight, opening, closing, stoneAmt, totalAmt, smithMc, gst, netTotal, balance };
}

function cashWeightSmithFinancials(record) {
  const lines = (record.lines || []).map(normalizeCashWeightSmithLine);
  const amount = dmdMoneySum(lines.map(line=>line.amount||0));
  const weight = sumField(lines, "weight");
  const netWeight = sumField(lines, "netWeight");
  const opening = operationalPartyOpening("smith",record);
  const closing = workflowRound(opening + (record.mode === "Receipt" ? netWeight : -netWeight));
  return { amount, weight, netWeight, opening, closing };
}

function jewellerWorkFinancials(bill) {
  const lines = (bill.lines || []).map(normalizeJewellerWorkLine);
  const totalIn = lines.filter((line) => line.mode === "IN");
  const totalOut = lines.filter((line) => line.mode === "OUT");
  const totalInQty = sumField(totalIn, "qty");
  const totalOutQty = sumField(totalOut, "qty");
  const totalInWeight = sumField(totalIn, "jwWeight");
  const totalOutWeight = sumField(totalOut, "jwWeight");
  const jwWeight = totalInWeight - totalOutWeight;
  const opening = operationalPartyOpening("jeweller",bill);
  const closing = workflowRound(opening - jwWeight);
  const jewellerMc = dmdMoneySum(lines.map(line=>line.mc||0));
  const totalAmount = dmdMoneySum(lines.map(line=>line.total||0));
  const taxableBase = dmdMoneySum([totalAmount,bill.addition||0,-Number(bill.discount||0)]);
  const gst = dmdMoneyTerms([[taxableBase,bill.gstPct||0,.01]]);
  const netTotal = dmdMoneySum([taxableBase,gst]);
  const balance = dmdMoneySum([netTotal,-Number(bill.cashPayment||0)]);
  return { totalInQty, totalOutQty, totalInWeight, totalOutWeight, jwWeight, opening, closing, totalAmount, jewellerMc, gst, netTotal, balance };
}

function cashWeightJewellerFinancials(record) {
  const lines = (record.lines || []).map(normalizeCashWeightSmithLine);
  const amount = dmdMoneySum(lines.map(line=>line.amount||0));
  const weight = sumField(lines, "weight");
  const netWeight = sumField(lines, "netWeight");
  const opening = operationalPartyOpening("jeweller",record);
  const closing = workflowRound(opening + (record.mode === "Receipt" ? netWeight : -netWeight));
  return { amount, weight, netWeight, opening, closing };
}

function smithWorkTotals(bill, totals) {
  return `
    <div class="smith-work-bottom">
      <div class="smith-summary-left">
        <div class="smith-inline-flags">
          <label class="checkbox-line"><input type="checkbox" data-smith-check="showRate" ${bill.showRate ? "checked" : ""} /> Show Rate</label>
          <label class="checkbox-line"><input type="checkbox" data-smith-check="postOnlyMc" ${bill.postOnlyMc ? "checked" : ""} /> Post Only MC</label>
          <span>Total IN</span><input readonly value="${numericValue(totals.totalInQty, 0)}" /><input readonly value="${numericValue(totals.totalInWeight)}" />
          <span>Total OUT</span><input readonly value="${numericValue(totals.totalOutQty, 0)}" /><input readonly value="${numericValue(totals.totalOutWeight)}" />
          <span>Sm Wt</span><input readonly value="${numericValue(totals.smWeight)}" />
          <span>Net.Wt</span><input readonly value="${numericValue(totals.smWeight)}" />
        </div>
        ${smithTouchMatrix("Smith Touch /", totals.opening, totals.totalInWeight, totals.totalOutWeight, totals.closing, totals.totalAmt)}
        <label class="smith-remarks"><span>Remarks</span><textarea data-smith-field="remarks">${bill.remarks}</textarea></label>
      </div>
      <div class="smith-total-form">
        ${smithMoneyField("Stone Amt", totals.stoneAmt, "readonly")}
        ${smithMoneyField("Total Amt", totals.totalAmt, "readonly total")}
        ${smithMoneyField("Smith MC", totals.smithMc, "readonly")}
        <label><span>Gst%, Amt</span><input data-smith-field="gstPct" value="${moneyValue(bill.gstPct)}" /><input readonly value="${moneyValue(totals.gst)}" /></label>
        ${smithEditableMoneyField("Addition", bill.addition, "addition")}
        ${smithEditableMoneyField("Discount", bill.discount, "discount")}
        ${smithMoneyField("Net Total", totals.netTotal, "readonly highlight")}
        ${smithEditableMoneyField("Cash Payment", bill.cashPayment, "cashPayment")}
        ${smithMoneyField("Balance", totals.balance, "readonly balance")}
      </div>
    </div>
  `;
}

function cashWeightSmithTotals(record, totals) {
  return `
    <div class="smith-work-bottom cash-smith-bottom">
      <div class="smith-summary-left">
        <div class="cash-smith-total-line">
          <span>Total</span>
          <input readonly value="${moneyValue(totals.amount)}" />
          <input readonly value="${numericValue(totals.weight)}" />
          <input readonly value="${numericValue(totals.netWeight)}" />
        </div>
        ${smithTouchMatrix("Smith Touch / Wastage", totals.opening, totals.netWeight, 0, totals.closing, totals.amount)}
        <label class="smith-remarks"><span>Remarks</span><textarea data-cash-smith-field="remarks">${record.remarks}</textarea></label>
      </div>
    </div>
  `;
}

function jewellerWorkTotals(bill, totals) {
  return `
    <div class="smith-work-bottom">
      <div class="smith-summary-left">
        <div class="smith-inline-flags">
          <label class="checkbox-line"><input type="checkbox" data-jeweller-check="exportEnabled" ${bill.exportEnabled ? "checked" : ""} /> Export</label>
          <label class="checkbox-line"><input type="checkbox" data-jeweller-check="autoBarcode" ${bill.autoBarcode ? "checked" : ""} /> Auto Barcode</label>
          <label class="checkbox-line"><input type="checkbox" data-jeweller-check="showRate" ${bill.showRate ? "checked" : ""} /> Show Rate</label>
          <label class="checkbox-line"><input type="checkbox" data-jeweller-check="ledgerPost" ${bill.ledgerPost ? "checked" : ""} /> Ledger Post</label>
          <span>Total IN</span><input readonly value="${numericValue(totals.totalInQty, 0)}" /><input readonly value="${numericValue(totals.totalInWeight)}" />
          <span>OUT</span><input readonly value="${numericValue(totals.totalOutQty, 0)}" /><input readonly value="${numericValue(totals.totalOutWeight)}" />
        </div>
        ${smithTouchMatrix("Jeweller Touch", totals.opening, totals.totalInWeight, totals.totalOutWeight, totals.closing, totals.totalAmount)}
        <label class="smith-remarks"><span>Remarks</span><textarea data-jeweller-field="remarks">${bill.remarks}</textarea></label>
      </div>
      <div class="smith-total-form">
        ${smithMoneyField("Total Amount", totals.totalAmount, "readonly total")}
        ${smithMoneyField("Jeweller MC", totals.jewellerMc, "readonly")}
        <label><span>Gst%, Amount</span><input data-jeweller-field="gstPct" value="${moneyValue(bill.gstPct)}" /><input readonly value="${moneyValue(totals.gst)}" /></label>
        ${smithEditableMoneyFieldWithAttr("Addition", bill.addition, "addition", "data-jeweller-field")}
        ${smithEditableMoneyFieldWithAttr("Discount", bill.discount, "discount", "data-jeweller-field")}
        ${smithMoneyField("Net Total", totals.netTotal, "readonly highlight")}
        ${smithEditableMoneyFieldWithAttr("Cash", bill.cashPayment, "cashPayment", "data-jeweller-field")}
        ${smithMoneyField("Balance", totals.balance, "readonly balance")}
      </div>
    </div>
  `;
}

function cashWeightJewellerTotals(record, totals) {
  return `
    <div class="smith-work-bottom cash-smith-bottom">
      <div class="smith-summary-left">
        <div class="cash-smith-total-line">
          <span>Total</span>
          <input readonly value="${moneyValue(totals.amount)}" />
          <input readonly value="${numericValue(totals.weight)}" />
          <input readonly value="${numericValue(totals.netWeight)}" />
        </div>
        ${smithTouchMatrix("Jeweller Touch / Wastage", totals.opening, totals.netWeight, 0, totals.closing, totals.amount)}
        <label class="smith-remarks"><span>Remarks</span><textarea data-cash-jeweller-field="remarks">${record.remarks}</textarea></label>
      </div>
    </div>
  `;
}

function smithTouchMatrix(title, opening, totalIn, totalOut, closing, amount) {
  return `
    <div class="smith-touch-card">
      <div class="smith-touch-head"><span>${title}</span><strong>${numericValue(closing)}</strong><strong>${moneyValue(amount)}</strong></div>
      <div class="smith-matrix">
        <span></span><strong>Opening</strong><strong>Total IN</strong><strong>Total Out</strong><strong>Closing</strong>
        <strong>Weight</strong><input readonly value="${numericValue(opening)}" /><input readonly value="${numericValue(totalIn)}" /><input readonly value="${numericValue(totalOut)}" /><input readonly value="${numericValue(closing)}" />
        <strong>Amount</strong><input readonly value="0.000" /><input readonly value="${moneyValue(amount)}" /><input readonly value="0.00" /><input readonly value="${moneyValue(amount)}" />
      </div>
    </div>
  `;
}

function smithMoneyField(label, value, className = "") {
  return `<label><span>${label}</span><input class="${className}" readonly value="${moneyValue(value)}" /></label>`;
}

function smithEditableMoneyField(label, value, field) {
  return `<label><span>${label}</span><input data-smith-field="${field}" value="${moneyValue(value)}" /></label>`;
}

function smithEditableMoneyFieldWithAttr(label, value, field, attr) {
  return `<label><span>${label}</span><input ${attr}="${field}" value="${moneyValue(value)}" /></label>`;
}

function dmdReturn() {
  state.dmdReturns ||= [normalizeDmdReturnBill()];
  state.dmdReturns[0] = normalizeDmdReturnBill(state.dmdReturns[0]);
  const bill = state.dmdReturns[0];
  const totals = bill.sharedFinancials || dmdReturnFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel dmd-return-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("New", "new-sales-bill")}
        ${toolbarButton("Save F9", "save-dmd-return")}
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Barcode", "open-stock")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Gold Rate ${moneyValue(activeGoldRate())}</strong>
      </div>
      ${dmdWholesaleHeader(bill)}
      ${classicTransactionTable("dmd-return-ornament", dmdWholesaleEntryColumns(), dmdWholesaleEntryRow(defaultDmdWholesaleLine()), dmdReturnOpColumns(), bill.ornamentLines.map(dmdReturnOpRow))}
      ${classicTransactionTable("dmd-return-stone", dmdStoneEntryColumns(), dmdStoneEntryRow(defaultDmdStoneLine()), dmdStoneColumns(), bill.diamondLines.map(dmdReturnStoneRow))}
      ${dmdWholesaleTotals(totals, bill)}
    </section>
  `;
}

function dmdWholesale() {
  state.dmdWholesales ||= [normalizeDmdWholesaleBill()];
  state.dmdWholesales[0] = normalizeDmdWholesaleBill(state.dmdWholesales[0]);
  const bill = state.dmdWholesales[0];
  const totals = bill.sharedFinancials || dmdWholeSalesClassicFinancials(bill);
  return `
    <section class="classic-billing-shell clean-entry-shell panel dmd-wholesale-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("New", "new-sales-bill")}
        ${toolbarButton("Refresh", "refresh")}
        ${toolbarButton("Save", "save-dmd-wholesale")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", "void-bill")}
        ${toolbarButton("Previous", "previous-bill")}
        ${toolbarButton("Next", "next-bill")}
        ${toolbarButton("Print", "print-last-bill")}
        ${toolbarButton("Settings", "billing-settings")}
        ${toolbarButton("Notes", "billing-notes")}
        ${toolbarButton("Close", "close-billing")}
        <strong class="classic-rate">Rate: 1Grm:-${moneyValue(activeGoldRate())}, 8Grm:-${moneyValue(activeGoldRate() * 8)}</strong>
        <button class="toolbar-button help-button" data-action="help">Help</button>
      </div>
      ${dmdReturnHeader(bill)}
      ${classicTransactionTable("dmd-wholesale-entry", dmdWholeSalesClassicEntryColumns(), dmdReturnEntryRow(defaultDmdReturnLine()), dmdWholeSalesClassicColumns(), bill.lines.map(dmdWholeSalesClassicRow))}
      ${classicTransactionTable("dmd-wholesale-stone", dmdStoneEntryColumns(), dmdStoneEntryRow(defaultDmdStoneLine()), dmdStoneColumns(), bill.diamondLines.map(dmdStoneRow))}
      ${dmdReturnTotals(totals, bill)}
    </section>
  `;
}

