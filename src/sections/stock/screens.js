function stock() {
  const activeScreen = stockView === "Barcode Entry" ? barcodeEntryScreen() : stockView === "Stock Adjustments"
    ? stockAdjustmentScreen()
    : stockView === "Item Transfer"
      ? itemTransferScreen()
    : stockView === OPENING_STOCK_VIEW
      ? openingStockScreen()
      : stockView === "Gold Deposit"
        ? goldDepositScreen("Deposit")
        : stockView === "Gold Withdrawal"
          ? goldDepositScreen("Withdrawal")
          : stockView !== "Stock Register"
            ? stockActionPage(stockView)
            : stockRegisterScreen();
  return `
    ${moduleSwitcher("Stock", STOCK_ITEMS, stockView, "data-stock-section")}
    ${activeScreen}
  `;
}

function barcodeModule() {
  if (barcodeView === "Barcode Entry") return barcodeEntryScreen();
  if (barcodeView === "Barcode List") return barcodeListScreen();
  if (barcodeView === "Barcode Printing") return barcodeMultiplePrintScreen();
  if (barcodeView === "Barcode Edit") return barcodeStandaloneEditScreen();
  const rows = barcodeCurrentInventory();
  const descriptions = {
    "Barcode Entry": "Create barcode records for newly received or manually entered stock items.",
    "Barcode List": "Browse all current barcode records and their stock details.",
    "Barcode Printing": "Select barcode records and prepare jewellery labels for printing.",
    "Barcode Edit": "Find an existing barcode and update its item or weight details."
  };
  const list = table(
    ["Barcode", "Item", "Nos", "Gross", "Stone", "Net", "Location", "Status"],
    rows.map((row) => [row.barcode, row.itemName, row.nos, grams(row.gross), grams(row.stone), grams(row.net), row.location, row.status || "In Stock"])
  );
  const controls = barcodeView === "Barcode Entry"
    ? `<button class="primary" data-action="open-stock">Create Barcode</button>`
    : barcodeView === "Barcode Printing"
      ? `<button class="primary" data-action="print-page">Print Barcodes</button>`
      : `<label class="command"><span>Find</span><input placeholder="Enter barcode" /></label>`;
  return `${moduleSwitcher("Barcode", BARCODE_ITEMS, barcodeView, "data-barcode-section")}
    <section class="panel">
      <div class="panel-head"><div><h2>${escapeHtml(barcodeView)}</h2><p>${escapeHtml(descriptions[barcodeView])}</p></div><div class="panel-actions">${controls}</div></div>
      ${list}
    </section>`;
}

function barcodeListScreen() {
 const items=barcodeListItems();
 selectedBarcodeListItem ||= items[0]?.itemId||'';
 const item=items.find(row=>row.itemId===selectedBarcodeListItem),rows=barcodeListRows();
 const net=rows.reduce((sum,row)=>sum+Number(row.net||0),0);
 const selected=barcodeListSelected;
 return `${moduleSwitcher('Barcode',BARCODE_ITEMS,barcodeView,'data-barcode-section')}<section class="be-window bl-window" aria-label="Barcode List"><header class="bl-title">Barcode List</header>${barcodePrintState?barcodePrintingDialog():''}<div class="bl-top"><div class="bl-item-grid"><table><thead><tr>${['Item_Name','ID','Category','Type'].map(label=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${items.map(row=>`<tr tabindex="0" data-bl-item="${escapeHtml(row.itemId)}" class="${row.itemId===selectedBarcodeListItem?'selected':''}" aria-selected="${row.itemId===selectedBarcodeListItem}"><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.itemId)}</td><td>${escapeHtml(row.category)}</td><td>${escapeHtml(row.type)}</td></tr>`).join('')}</tbody></table></div><div class="bl-net"><label class="be-field"><span>Net Weight</span><output>${net.toFixed(3)}</output></label></div><div class="bl-filters"><label><span>Item Type</span><select data-bl-filter="category"><option value="">All types</option>${[...new Set(items.map(row=>row.category))].filter(Boolean).map(category=>`<option ${barcodeListCategory===category?'selected':''}>${escapeHtml(category)}</option>`).join('')}</select></label><label><span>Item Code</span><input data-bl-filter="query" value="${escapeHtml(barcodeListFilter.value)}" placeholder="Item code or barcode" /></label><label><span>Item Name</span><input readonly value="${escapeHtml(barcodeListViewAll?'All items':item?.name||'')}" /></label><div><button data-bl-action="show">Show</button><button data-bl-action="print">Print</button></div></div></div><div class="bl-options"><label class="be-check"><input type="checkbox" data-bl-all ${barcodeListViewAll?'checked':''}>View All Barcode</label><label class="be-check"><input type="checkbox" data-bl-refresh ${barcodeListRefresh?'checked':''}>Refresh Data</label><span>${rows.length} records · ${selected.length} selected</span></div><div class="bl-grid" tabindex="0" role="region" aria-label="Barcode list details"><table><colgroup>${barcodeListColumns.map(([key])=>`<col style="width:${key==='remove'||key==='pick'?32:key==='name'?140:key==='description'?130:105}px">`).join('')}</colgroup><thead><tr>${barcodeListColumns.map(([,label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${barcodeListColumns.map(([key])=>`<td>${key==='remove'?`<button data-bl-remove="${escapeHtml(row.barcode)}" aria-label="Remove ${escapeHtml(row.barcode)}" ${row.sourceEntryId?'':'disabled title="Reference record: edit its source entry"'}>×</button>`:key==='pick'?`<input type="checkbox" aria-label="Select ${escapeHtml(row.barcode)}" data-bl-pick="${escapeHtml(row.barcode)}" ${selected.includes(row.barcode)?'checked':''}>`:barcodeListCell(row,key)}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="30">No barcode records match the selected filters.</td></tr>'}</tbody></table></div></section>`;
}

function stockRegisterScreen(rows = state.stock) {
  const lookup = sharedWorkspace ? sharedBarcodeQuery.trim().toUpperCase() : "";
  if (lookup) rows = rows.filter((row) => row.barcode === lookup);
  const columns=['Item Name','Barcode','Purity','HUID/BIS','Qty','Opening (g)','Addition (g)','Deduction (g)','Closing (g)','Gross (g)','Stone (g)','Net (g)','Location','Status'];
  const digits = sharedWorkspace ? 4 : 3;
  const weight=value=>Number(value||0).toLocaleString('en-IN',{minimumFractionDigits:digits,maximumFractionDigits:digits});
  return `<section class="panel stock-register-panel" aria-label="Stock Register"><header class="stock-register-heading"><h2>Stock Register</h2><span>${rows.length} records</span></header><div class="stock-register-table-wrap" tabindex="0" role="region" aria-label="Stock balances"><table class="stock-register-table"><colgroup>${[128,160,52,98,40,70,70,70,70,70,70,70,110,90].map(width=>`<col style="width:${width}px">`).join('')}</colgroup><thead><tr>${columns.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.map(item=>{
    const status=String(item.status||'Available');
    const statusClass=/sold|returned|out|reversed/i.test(status)?'stock-status-out':/review|low/i.test(status)?'stock-status-review':'stock-status-ready';
    const itemLabel = (item.item || item.itemName || "—") + (item.diamond ? ` · ${item.carats} ct / ${item.pieces} pcs` : "");
    return `<tr><td>${escapeHtml(itemLabel)}</td><td class="stock-barcode">${escapeHtml(item.barcode||'—')}</td><td>${escapeHtml(item.purity||'—')}</td><td>${escapeHtml(item.huid||item.bisUid||'—')}</td><td class="stock-number">${Number(item.qty??item.nos??0).toLocaleString('en-IN')}</td>${[item.opening,item.addition,item.deduction,item.closing,item.gross,item.stone,item.net??item.closing].map(value=>`<td class="stock-number">${weight(value)}</td>`).join('')}<td>${escapeHtml(item.stockLocation||"Main Stock")}</td><td><span class="stock-status ${statusClass}">${escapeHtml(status)}</span></td></tr>`;
  }).join('')||`<tr><td colspan="14" class="stock-register-empty">No stock records yet.</td></tr>`}</tbody></table></div></section>`;
}

function management() {
  const sections = ["Customers", "Suppliers", "Smiths", "Refiners", "Employees", "Item Category", "Miscellaneous", "Item Creation", "Account Creation"];
  const views = {
    Customers: () => managementPartyWindow("Customer Master", "Customer", customerColumns(), customerRow, "open-customer"),
    Suppliers: () => managementPartyWindow("Supplier Master", "Supplier", supplierColumns(), supplierRow, "open-supplier"),
    Smiths: () => managementPartyWindow("Smith Master", "Smith", smithColumns(), smithRow, "open-smith"),
    Refiners: () => managementPartyWindow("Refiner Master", "Refiner", refinerColumns(), refinerRow, "open-refiner"),
    Employees: employeeWindow,
    "Item Category": itemCategoryWindow,
    Miscellaneous: miscellaneousWindow,
    "Item Creation": itemCreationWindow,
    "Account Creation": accountMasterWindow
  };
  return `
    <section class="panel management-hero management-station">
      <div>
        <p class="eyebrow">Master management</p>
        <h2>${managementView}</h2>
        <p>Separate master windows for party, staff, item and account records.</p>
      </div>
      <div class="module-tabs">
        ${sections.map((item) => `<button class="module-tab ${managementView === item ? "active" : ""}" data-management="${item}">${item}</button>`).join("")}
      </div>
    </section>
    ${views[managementView]?.() || views.Customers()}
  `;
}

function openOpeningStockEntry() {
  active = "Stock";
  expandedNavGroups.add("Stock");
  stockView = OPENING_STOCK_VIEW;
  openingStockDraft = normalizeOpeningStockEntry(
    openingStockDraft || state.openingStockEntries?.[0] || defaultOpeningStockEntry()
  );
  if (sharedWorkspace && loadedOpeningDate !== openingStockDraft.openingDate && sharedStaff?.role === "admin") {
    return sharedOpeningStockAction("show-opening-stock");
  }
  render();
}

function stockActionPage(view) {
  const configs = {
    "Barcode Entry": ["Create or print barcode records for stock items.", "open-stock"],
    [OPENING_STOCK_VIEW]: ["Enter opening stock balances for the financial year.", "open-opening-stock"],
    "Stock Adjustments": ["Approve additions, deductions and reconciliation corrections.", "open-stock-adjustment"],
    "Item Transfer": ["Move stock between internal item groups.", "open-work-transfer"],
    "Gold Deposit": ["Record gold deposited into the shop account.", "open-transaction-gold-deposit"],
    "Gold Withdrawal": ["Record gold withdrawn from the shop account.", "open-transaction-gold-withdrawal"]
  };
  const [note, action] = configs[view] || ["Open stock transaction.", "open-stock"];
  return transactionLauncherPage(view, note, [["Open Window", action], ["Back To Stock Register", "Stock Register", "data-stock-section"]]);
}

function openingStockScreen() {
  state.openingStockEntries ||= [];
  openingStockDraft = normalizeOpeningStockEntry(openingStockDraft || state.openingStockEntries[0] || defaultOpeningStockEntry());
  const totals = openingStockTotals(openingStockDraft);
  return `
    <section class="classic-billing-shell clean-entry-shell panel opening-stock-shell">
      <div class="opening-stock-title">Opening Stock</div>
      <div class="opening-stock-controls">
        <label class="classic-field inline-date-field"><span>Opening Date</span><input class="classic-input" type="date" data-opening-stock-date value="${toDateInputValue(openingStockDraft.openingDate)}" /></label>
        <button class="secondary compact-button" data-action="show-opening-stock">Show</button>
      </div>
      <div class="opening-stock-grid-wrap">
        <table class="opening-stock-grid">
          <thead>
            <tr>${["Description", "Weight", "Stone", "Net Weight", "Rate", "Amount", "%", "Pure Wght"].map((head) => `<th>${head}</th>`).join("")}</tr>
          </thead>
          <tbody>${openingStockDraft.lines.map(openingStockRow).join("")}</tbody>
        </table>
      </div>
      <div class="opening-stock-footer">
        <input class="classic-input opening-stock-code" value="--- --- ---" readonly />
        <input class="classic-input opening-stock-total" value="${numericValue(totals.pureWeight, 3)}" readonly />
        <button class="classic-ok-button" data-action="save-opening-stock">OK</button>
      </div>
    </section>
  `;
}

function openingStockRow(line, index) {
  const selected = index === 0 ? "selected" : "";
  return `
    <tr class="${selected}">
      <td class="description-cell">${line.description}</td>
      <td><input data-opening-stock-row="${index}" data-opening-stock-field="weight" value="${numericValue(line.weight, 3)}" inputmode="decimal" /></td>
      <td><input data-opening-stock-row="${index}" data-opening-stock-field="stone" value="${numericValue(line.stone, 3)}" inputmode="decimal" /></td>
      <td><input class="readonly-cell" value="${numericValue(line.netWeight, 3)}" readonly /></td>
      <td><input data-opening-stock-row="${index}" data-opening-stock-field="rate" value="${numericValue(line.rate, 2)}" inputmode="decimal" /></td>
      <td><input class="readonly-cell" value="${moneyValue(line.amount)}" readonly /></td>
      <td><input data-opening-stock-row="${index}" data-opening-stock-field="percent" value="${numericValue(line.percent, 2)}" inputmode="decimal" /></td>
      <td><input class="readonly-cell" value="${numericValue(line.pureWeight, 3)}" readonly /></td>
    </tr>
  `;
}

function stockAdjustmentScreen() {
  state.stockAdjustments ||= [];
  stockAdjustmentDraft = normalizeStockAdjustment(stockAdjustmentDraft || state.stockAdjustments[0] || defaultStockAdjustment());
  const record = stockAdjustmentDraft;
  return `
    <section class="classic-billing-shell clean-entry-shell panel stock-adjustment-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save", "save-stock-adjustment")}
        ${toolbarButton("Refresh", "refresh-stock-adjustment")}
        ${toolbarButton("Delete", "delete-stock-adjustment")}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Print", "print-stock-adjustment")}
        ${toolbarButton("Close", "close-stock-adjustment")}
      </div>
      ${stockAdjustmentHeader(record)}
      ${stockAdjustmentSummary(record)}
      ${classicTransactionTable("stock-adjustment-entry", stockAdjustmentEntryColumns(), stockAdjustmentEntryRow(defaultStockAdjustmentLine()), stockAdjustmentColumns(), record.lines.map(stockAdjustmentRow))}
    </section>
  `;
}

function stockAdjustmentHeader(record) {
  return `
    <div class="transaction-entry-header stock-adjustment-header">
      <div class="stock-adjustment-left">
        <label class="classic-field split-field stock-adjustment-line"><span>Entry No, Ref No</span><span class="field-pair"><input class="classic-input" data-stock-adjust-field="entryNo" value="${escapeHtml(record.entryNo)}" /><input class="classic-input" data-stock-adjust-field="refNo" value="${escapeHtml(record.refNo)}" /></span></label>
        <label class="classic-field split-field stock-adjustment-line"><span>Date, Time</span><span class="field-pair"><input class="classic-input" data-stock-adjust-field="date" value="${escapeHtml(record.date)}" /><input class="classic-input" data-stock-adjust-field="time" value="${escapeHtml(record.time)}" /></span></label>
      </div>
      <div class="stock-adjustment-right">
        <label class="classic-field split-field stock-adjustment-line"><span>Prepared By</span><span class="field-pair staff-pair"><input class="classic-code" value="${staffCodeForName(record.preparedBy)}" readonly />${employeeDropdown("preparedBy", record.preparedBy, "data-stock-adjust-field")}</span></label>
        <label class="classic-field stock-adjustment-line reason-line"><span>Reason</span><textarea class="classic-input reason-box" data-stock-adjust-field="reason">${escapeHtml(record.reason)}</textarea></label>
      </div>
    </div>
  `;
}

function stockAdjustmentEntryColumns() {
  return ["ID", "Type", "Barcode", "Item Name", "Nos", "Gross", "Stone", "Net", "+", "+ Gross", "+ Stone", "- Nos", "- Gross", "- Stone", "Cls Nos", "Cls Gross", "Cls Stone", "Cls Net", "Add"];
}

function stockAdjustmentColumns() {
  return ["Sl", "X", "Type", "Barcode", "Item Name", "Nos", "Gross", "Stone", "Net", "Nos Add", "Gross Add", "Stone Add", "Nos Less", "Gross Less", "Stone Less", "Closing Nos", "Closing Gross", "Closing Stone", "Closing Net"];
}

function stockAdjustmentEntryRow(line) {
  return [
    editCell("id", ""),
    selectCell("type", line.type, ["Barcode Only", "Item Wise", "Manual"]),
    editCell("barcode", line.barcode),
    editCell("itemName", line.itemName),
    editCell("nos", numericValue(line.nos, 0), "decimal"),
    editCell("gross", grams(line.gross), "decimal"),
    editCell("stone", grams(line.stone), "decimal"),
    autoCell("net", grams(line.net), "decimal"),
    editCell("nosAdd", numericValue(line.nosAdd, 0), "decimal"),
    editCell("grossAdd", grams(line.grossAdd), "decimal"),
    editCell("stoneAdd", grams(line.stoneAdd), "decimal"),
    editCell("nosLess", numericValue(line.nosLess, 0), "decimal"),
    editCell("grossLess", grams(line.grossLess), "decimal"),
    editCell("stoneLess", grams(line.stoneLess), "decimal"),
    autoCell("closingNos", numericValue(line.closingNos, 0), "decimal"),
    autoCell("closingGross", grams(line.closingGross), "decimal"),
    autoCell("closingStone", grams(line.closingStone), "decimal"),
    autoCell("closingNet", grams(line.closingNet), "decimal"),
    `<button class="grid-add-button" data-action="add-stock-adjustment-line">+</button>`
  ];
}

function stockAdjustmentRow(line, index) {
  return [
    index + 1,
    `<button class="grid-delete" data-action="delete-stock-adjustment-line" data-index="${index}">x</button>`,
    escapeHtml(line.type),
    escapeHtml(line.barcode),
    escapeHtml(line.itemName),
    numericValue(line.nos, 0),
    grams(line.gross),
    grams(line.stone),
    grams(line.net),
    numericValue(line.nosAdd, 0),
    grams(line.grossAdd),
    grams(line.stoneAdd),
    numericValue(line.nosLess, 0),
    grams(line.grossLess),
    grams(line.stoneLess),
    numericValue(line.closingNos, 0),
    grams(line.closingGross),
    grams(line.closingStone),
    grams(line.closingNet)
  ];
}

function goldDepositScreen(type = "Deposit") {
  const isWithdrawal = type === "Withdrawal";
  const collection = isWithdrawal ? "goldWithdrawals" : "goldDeposits";
  if (isWithdrawal) goldWithdrawalDraft = normalizeGoldDeposit(goldWithdrawalDraft || state[collection]?.[0] || defaultGoldDeposit(type), type);
  else goldDepositDraft = normalizeGoldDeposit(goldDepositDraft || state[collection]?.[0] || defaultGoldDeposit(type), type);
  const record = isWithdrawal ? goldWithdrawalDraft : goldDepositDraft;
  const totals = goldDepositFinancials(record);
  const title = isWithdrawal ? "Gold Deposit Withdrawal" : "Gold Deposit";
  return `
    <section class="classic-billing-shell clean-entry-shell panel gold-deposit-shell">
      <div class="entry-actions body-toolbar">
        ${toolbarButton("Save F9", `save-gold-${isWithdrawal ? "withdrawal" : "deposit"}`)}
        ${toolbarButton("Refresh", `refresh-gold-${isWithdrawal ? "withdrawal" : "deposit"}`)}
        ${toolbarButton("Edit", "edit-current-bill")}
        ${toolbarButton("Delete", `delete-gold-${isWithdrawal ? "withdrawal" : "deposit"}`)}
        ${toolbarButton("Print", "print-gold-deposit")}
        ${toolbarButton("Close", "close-gold-deposit")}
        <span class="toolbar-rate">Gold Rate <input value="${moneyValue(activeGoldRate())}" readonly /></span>
      </div>
      <div class="gold-deposit-title">${title}</div>
      ${goldDepositHeader(record, isWithdrawal)}
      ${classicTransactionTable("gold-deposit-entry", goldDepositEntryColumns(), goldDepositEntryRow(defaultGoldDepositLine()), goldDepositColumns(), record.lines.map(goldDepositRow))}
      ${goldDepositBottom(record, totals)}
    </section>
  `;
}

function goldDepositHeader(record, isWithdrawal) {
  const attr = isWithdrawal ? "data-gold-withdrawal-field" : "data-gold-deposit-field";
  return `
    <div class="transaction-entry-header gold-deposit-header">
      <div class="classic-fields left">
        <label class="classic-field split-field"><span>Entry No, Ref No</span><span class="field-pair"><input ${attr}="entryNo" value="${escapeHtml(record.entryNo)}" /><input ${attr}="refNo" value="${escapeHtml(record.refNo)}" /></span></label>
        <label class="classic-field split-field"><span>Date, Time</span><span class="field-pair"><input type="date" ${attr}="date" value="${toDateInputValue(record.date)}" /><input ${attr}="time" value="${escapeHtml(record.time)}" /></span></label>
      </div>
      <div class="classic-fields middle">
        <label class="checkbox-line gold-by-amount"><input type="checkbox" ${record.byAmount ? "checked" : ""} ${attr}="byAmount" /> <strong>By Amount</strong></label>
      </div>
      <div class="classic-fields right">
        <label class="classic-field"><span>Party Name</span><input ${attr}="partyName" value="${escapeHtml(record.partyName)}" /></label>
        <label class="classic-field"><span>Prepared By</span>${employeeDropdown("preparedBy", record.preparedBy, attr)}</label>
      </div>
    </div>
  `;
}

function goldDepositEntryColumns() {
  return ["Item ID", "Item Name", "Gross", "Stone", "MudLess", "Net", "Touch", "PrtyWgt", "Rate", "Amount", "Add"];
}

function goldDepositEntryRow(line) {
  return [
    editCell("itemId", line.itemId),
    editCell("itemName", line.itemName),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("mudless", numericValue(line.mudless), "decimal"),
    autoCell("net", numericValue(line.net), "decimal"),
    editCell("touch", numericValue(line.touch, 2), "decimal"),
    autoCell("partyWeight", numericValue(line.partyWeight), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    editCell("amount", moneyValue(line.amount), "decimal"),
    `<button class="grid-add-button" data-action="add-gold-deposit-line">+ Add</button>`
  ];
}

function goldDepositColumns() {
  return ["SL", "ID", "Item Name", "Gross", "Stone", "Mudless", "Net", "Touch", "PrtyWgt", "Rate", "Amount", "X"];
}

function goldDepositRow(line, index) {
  return [
    index + 1,
    escapeHtml(line.itemId),
    escapeHtml(line.itemName),
    grams(line.gross),
    grams(line.stone),
    numericValue(line.mudless, 2),
    grams(line.net),
    numericValue(line.touch, 2),
    grams(line.partyWeight),
    money(line.rate),
    money(line.amount),
    `<button class="line-delete" data-action="delete-gold-deposit-line" data-index="${index}">x</button>`
  ];
}

function goldDepositBottom(record, totals) {
  const attr = record.type === "Withdrawal" ? "data-gold-withdrawal-field" : "data-gold-deposit-field";
  return `
    <div class="gold-deposit-bottom">
      <label class="classic-field remarks-line"><span>Remarks</span><input ${attr}="remarks" value="${escapeHtml(record.remarks)}" /></label>
      <label class="classic-field compact-date"><span>Due Date</span><input type="date" ${attr}="dueDate" value="${toDateInputValue(record.dueDate)}" /></label>
      <div class="gold-deposit-readouts">
        <span>Balance Weight/Amount</span>
        <input class="green-readout" value="${numericValue(record.balanceWeight ?? totals.totalWeight)}" readonly />
        <input class="green-readout" value="${moneyValue(record.balanceAmount ?? totals.totalAmount)}" readonly />
      </div>
      <div class="gold-deposit-readouts">
        <span>Total Weight/Amount</span>
        <input class="blue-readout" value="${numericValue(totals.totalWeight)}" readonly />
        <input class="blue-readout" value="${moneyValue(totals.totalAmount)}" readonly />
      </div>
    </div>
  `;
}

