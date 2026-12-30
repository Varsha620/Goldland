function reportsHomePlaceholder() {
  return `
    <section class="panel reports-home-placeholder">
      <p class="eyebrow">Reports</p>
      <h2>Select a report from the menu</h2>
      <p>Use the Reports dropdown in the left menu to open Stock, Sales, Purchase, Tax, Bills, Day End, and other report screens.</p>
    </section>
  `;
}

function isStockReport(name) {
  return name === "CurrentStock" || STOCK_CURRENT_REPORTS.includes(name) || STOCK_REPORT_MENU[0].items.includes(name);
}

function reportQuickButton(name, kind) {
  const label = kind === "pin" ? "Pinned" : "Recent";
  return `<button class="report-pill ${selectedReport === name ? "active" : ""}" data-report-item="${escapeHtml(name)}"><span>${escapeHtml(name)}</span><small>${label}</small></button>`;
}

function reportResultButton(item) {
  return `
    <button class="report-result" data-report-item="${escapeHtml(item.label)}">
      <span>${escapeHtml(item.label)}</span>
      <small>${escapeHtml(item.group)}</small>
    </button>
  `;
}

function reportGroupCard(group) {
  return `
    <details class="report-group" ${group.items.includes(selectedReport) ? "open" : ""}>
      <summary>
        <span>${escapeHtml(group.title)}</span>
        <small>${group.items.length} reports</small>
      </summary>
      <div class="report-group-items">
        ${group.items.map((item) => `
          <button class="report-row ${selectedReport === item ? "active" : ""}" data-report-item="${escapeHtml(item)}">
            <span>${escapeHtml(item)}</span>
            <small>Open</small>
          </button>
        `).join("")}
      </div>
    </details>
  `;
}

function reportPreview(name) {
  if (name === "Barcode Entry") return barcodeReportsScreen();
  if (name === "Audit Trail") {
    return table(["Time", "User", "Action"], state.audit.map((a) => [a.time, a.user, a.action]));
  }
  if (name === "Rate History") {
    return rateTimeline();
  }
  if (name === "CurrentStock" || STOCK_CURRENT_REPORTS.includes(name)) {
    return currentStockReportScreen(name);
  }
  if (isSalesReport(name)) {
    return salesReportScreen(name);
  }
  if (name === "Exchange") return exchangeReportScreen();
  if (name === "Purchase") return purchaseReportScreen();
  if (name === "Purchase Return") return purchaseReturnReportScreen();
  if (name === "Direct Gold Purchase") return directGoldPurchaseReportScreen();
  if (name === "Direct Gold Purchase Return") return directGoldPurchaseReturnReportScreen();
  if (name === "Diamond Purchase") return diamondPurchaseReportScreen();
  if (name === "Diamond Sales") return diamondSalesReportScreen();
  if (name === "Diamond Purchase Return") return diamondPendingReportScreen(name);
  if (name === "Stock Adjustment") return stockAdjustmentReportScreen();
  if (name === "Smith Transfer") return smithTransferReportScreen();
  if (name === "Smith Ledger") return smithLedgerReportScreen();
  if (name === "Smith Ledger Detailed") return smithLedgerDetailedReportScreen();
  if (name === "Smith Reconciliation") return smithReconciliationReportScreen();
  if (name === "Jeweller Transfer") return jewellerTransferReportScreen();
  if (name === "Ledger") return jewellerLedgerReportScreen();
  if (name === "Ledger Detailed") return jewellerDetailedLedgerReportScreen();
  if (name === "Reconciliation") return jewellerReconciliationReportScreen();
  if (name === "Sales Order" || name === "Sales Order Report") return salesOrderReportScreen();
  if (name === "Additional Order Advance Report") return additionalOrderAdvanceReportScreen();
  if (name === "Order Advance Refund Report") return orderAdvanceRefundReportScreen();
  if (name === "Gold Deposit Ledger") return goldDepositLedgerReportScreen();
  if (name === "Gold Deposit Summary") return goldDepositSummaryReportScreen();
  if (name === "Gold Deposit Transactions") return goldDepositTransactionsReportScreen();
  if (name === "Order Due") return orderDueReportScreen();
  if (name === "Collection Due") return collectionDueReportScreen();
  if (name === "Payment Due") return paymentDueReportScreen();
  if (name === "Day End Day Summary") return dayEndSummaryScreen();
  if (name === "Day End Day Book") return dayEndBookScreen();
  if (name === "Tax Sales HSN Summary") return taxSalesHsnReportScreen();
  if (name === "Bill Customer Receivable") return customerReceivableReportScreen();
  if (name === "Complimentary Items Report") return complimentaryItemsReportScreen();
  if (name === "Discount Voucher") return discountVoucherReportScreen();
  if (name === "Refiner Transfer") return refinerReportScreen();
  if (name === "Item Transfer Report") return itemTransferReportScreen();
  if (STOCK_REPORT_MENU[0].items.includes(name)) {
    return stockReportSubmenuScreen(name);
  }
  const group = REPORT_MENU_GROUPS.find((item) => item.items.includes(name))?.title || "Reports";
  return `
    <div class="report-placeholder">
      <strong>${escapeHtml(name)}</strong>
      <p>${escapeHtml(group)} report screen placeholder. Final columns, filters, Excel/PDF output and print format will be completed during production report implementation.</p>
      <div class="report-placeholder-grid">
        ${readout("Menu Group", group)}
        ${readout("Status", "Planned")}
        ${readout("Output", "View / Print / Export")}
      </div>
    </div>
  `;
}

function diamondPendingReportScreen(name) {
  const label = name === "Diamond Purchase Return" ? "Purchase Return" : "Sales";
  return `
    <section class="panel reports-home-placeholder diamond-pending-report">
      <p class="eyebrow">Reports / Diamond</p>
      <h2>${escapeHtml(label)}</h2>
      <p>This Diamond submenu screen is awaiting its reference screenshots and confirmed report rules.</p>
      <div class="report-placeholder-grid">
        ${readout("Menu", `Diamond → ${label}`)}
        ${readout("Status", "Placeholder")}
        ${readout("Available now", "Diamond → Purchase")}
      </div>
    </section>
  `;
}

function stockAdjustmentReportScreen() {
  const config = stockAdjustmentReportConfig();
  return `
    <div class="classic-report-layout focused-classic-report">
      <section class="classic-stock-report sales-report stock-adjustment-report">
        ${stockAdjustmentReportToolbar()}
        <header class="classic-report-title sales-report-title stock-adjustment-report-title">
          <h3>***MT GOLD LAND***</h3>
          <h2>Stock Adjustment Report from ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2>
        </header>
        ${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function stockAdjustmentReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "stock-adjustment-report-close"]
  ];
  return `<div class="classic-report-toolbar sales-report-toolbar stock-adjustment-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function stockAdjustmentReportConfig() {
  const rows = reportRecords("stockAdjustments")
    .filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to))
    .flatMap((record) => (record.lines || []).map((source) => {
      const line = normalizeStockAdjustmentLine(source);
      return {
        record,
        itemType: line.type,
        entryNo: record.entryNo,
        entryDate: displaySalesDate(record.date),
        refNo: record.refNo || "",
        itemId: source.itemId || source.itemID || line.id || "",
        itemName: line.itemName,
        barcode: line.barcode,
        oldNos: line.nos,
        oldGross: line.gross,
        oldStone: line.stone,
        addNos: line.nosAdd,
        addGross: line.grossAdd,
        addStone: line.stoneAdd,
        lessNos: line.nosLess,
        lessGross: line.grossLess,
        lessStone: line.stoneLess,
        newNos: line.closingNos,
        newGross: line.closingGross,
        newStone: line.closingStone,
        newNet: line.closingNet,
        preparedBy: record.preparedBy,
        reason: record.reason,
        branchId: record.branchId || record.branchID || "MAIN",
        sourceBillId: record.id,
        sourceEntryNo: record.entryNo,
        sourceSection: "stock-adjustment",
        drillTarget: "stock-adjustment",
        drillStorage: "stockAdjustments",
        drillView: "Stock Adjustments"
      };
    }));
  const quantity = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 0) });
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const columns = [
    { key: "itemType", label: "ItemType" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "entryDate" },
    { key: "refNo", label: "refno" }, { key: "itemId", label: "itemID" }, { key: "itemName", label: "item_Name" }, { key: "barcode", label: "barcode" },
    quantity("oldNos", "OldNos"), weight("oldGross", "OldGross"), weight("oldStone", "OldStone"), quantity("addNos", "AddNos"),
    weight("addGross", "AddGross"), weight("addStone", "AddStone"), quantity("lessNos", "LessNos"), weight("lessGross", "LessGross"),
    weight("lessStone", "LessStone"), quantity("newNos", "NewNos"), weight("newGross", "NewGross"), weight("newStone", "NewStone"), weight("newNet", "NewNet"),
    { key: "preparedBy", label: "PreparedBy" }, { key: "reason", label: "reason" }, { key: "branchId", label: "branchID" }
  ];
  return { columns, rows, gridClass: "stock-adjustment-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function smithTransferReportScreen() {
  const config = smithTransferReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report smith-transfer-report">${smithTransferReportToolbar()}<header class="classic-report-title sales-report-title smith-transfer-report-title"><h3>***MT GOLD LAND***</h3><h2>Smith Transfer Report from ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2></header>${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}</section></div>`;
}

function smithTransferPartyOptions() {
  const savedNames = reportRecords("smithWorkOrders").map((record) => record.smithName);
  const masterNames = (state.parties || []).filter((party) => party.type === "Smith").map((party) => party.name);
  return [...new Set([...masterNames, ...savedNames].filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

function smithTransferReportToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "smith-transfer-report-close"]];
  const parties = smithTransferPartyOptions();
  return `<div class="classic-report-toolbar sales-report-toolbar smith-transfer-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><select class="smith-transfer-party-select" data-smith-transfer-party aria-label="Smith"><option value="">All Smiths</option>${parties.map((name) => `<option value="${escapeHtml(name)}" ${salesReportOptions.smithTransferParty === name ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select><label class="smith-transfer-line-total"><input type="checkbox" /> Line Total</label>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function smithTransferReportConfig() {
  const rows = reportRecords("smithWorkOrders")
    .filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to))
    .filter((record) => !salesReportOptions.smithTransferParty || record.smithName === salesReportOptions.smithTransferParty)
    .flatMap((record) => (record.lines || []).map((source, index) => {
      const line = normalizeSmithWorkLine(source);
      const netWeight = Math.max(0, line.gross - line.stone - line.mudLess);
      const smithWeight = line.smWeight;
      const makingCharge = line.mc;
      const cost = line.total;
      return {
        record, slNo: index + 1, transMode: record.transType || "Normal", entryNo: record.entryNo, entryDate: displaySalesDate(record.date), mode: line.mode,
        partyId: record.smithCode || "", partyName: record.smithName || "", itemId: source.itemId || source.itemID || line.id || "", itemName: line.itemName,
        subGroup: source.subGroup || "", employeeName: record.preparedBy || "", quantity: line.qty, gross: line.gross, stone: line.stone,
        wastage: line.wastage, itemTouch: line.touch, netWeight, stoneCharge: line.stoneCharge, mcPerGram: line.mcGram, makingCharge, hmc: line.hmc,
        barcode: line.barcode, smithWeight, rate24: Number(source.rate24 || 0), rate22: Number(source.rate22 ?? line.rate ?? 0), cost,
        sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceSection: "smith-transfer", drillTarget: "smith-transfer", drillStorage: "smithWorkOrders", drillView: "Smith"
      };
    }));
  const qty = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 0) });
  const weight = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "slNo", label: "Slno", numeric: true, format: (value) => numberValue(value, 0) }, { key: "transMode", label: "TransMode" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "EntryDate" }, { key: "mode", label: "Mode" },
    { key: "partyId", label: "Partyid" }, { key: "partyName", label: "Party_Name" }, { key: "itemId", label: "ItemID" }, { key: "itemName", label: "Item_Name" },
    { key: "subGroup", label: "SubGroup" }, { key: "employeeName", label: "EmpName" }, qty("quantity", "Qty"), weight("gross", "Gross"), weight("stone", "Stone"),
    weight("wastage", "Wastage"), weight("itemTouch", "Itouch", 2), weight("netWeight", "NetWght"), weight("stoneCharge", "StnCharge"), weight("mcPerGram", "MCpGrm"),
    weight("makingCharge", "MakeCharge"), weight("hmc", "HMC"), { key: "barcode", label: "Barcode" }, weight("smithWeight", "SmithWeig"),
    weight("rate24", "Rate24"), weight("rate22", "Rate22"), weight("cost", "Cost")
  ];
  return { columns, rows, gridClass: "smith-transfer-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function smithLedgerParties() {
  const masters = (state.parties || []).filter((party) => party.type === "Smith");
  const savedNames = [...reportRecords("smithWorkOrders").map((record) => record.smithName), ...reportRecords("cashWeightSmiths").map((record) => record.partyName)].filter(Boolean);
  const map = new Map(masters.map((party) => [party.name, party]));
  savedNames.forEach((name) => { if (!map.has(name)) map.set(name, { id: "", customerCode: "", name, mobile: "", address: "", place: "", careOf: "", openingWeight: 0 }); });
  return [...map.values()].sort((left, right) => left.name.localeCompare(right.name));
}

function jewellerTransferReportScreen() {
  const config = jewellerTransferReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report jeweller-transfer-report">${jewellerTransferReportToolbar()}<header class="classic-report-title sales-report-title jeweller-transfer-report-title"><h3>***MT GOLD LAND***</h3><h2>Jeweller Transfer Report from ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2></header>${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}</section></div>`;
}

function jewellerTransferReportToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "jeweller-transfer-report-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar jeweller-transfer-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><select class="jeweller-transfer-filter-select" data-jeweller-transfer-filter aria-label="Jeweller transfer filter">${["All", "Sample OUT"].map((option) => `<option ${salesReportOptions.jewellerTransferFilter === option ? "selected" : ""}>${option}</option>`).join("")}</select><label class="smith-transfer-line-total"><input type="checkbox" /> Line Total</label>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function jewellerTransferReportConfig() {
  const sampleOut = salesReportOptions.jewellerTransferFilter === "Sample OUT";
  const rows = reportRecords("jewellerWorkOrders")
    .filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to))
    .flatMap((record) => (record.lines || []).map((source, index) => ({ record, source, index, line: normalizeJewellerWorkLine(source) })))
    .filter(({ record, line }) => !sampleOut || line.mode === "OUT" || String(record.transType || "").toLowerCase() === "sample out")
    .map(({ record, source, index, line }) => {
      const netWeight = Math.max(0, line.gross - line.stone - line.mudLess);
      const difference = line.jwWeight - line.pureWeight;
      return {
        slNo: index + 1, transMode: record.transType || "Normal Work", entryNo: record.entryNo, entryDate: displaySalesDate(record.date), mode: line.mode,
        partyId: record.jewellerCode || "", partyName: record.jewellerName || "", itemId: line.itemId || source.itemID || "", itemName: line.itemName,
        subGroup: source.subGroup || line.gType || line.iType || "", employeeName: record.preparedBy || "", quantity: line.qty, gross: line.gross, stone: line.stone,
        wastage: line.wastage, mudLess: line.mudLess, netWeight, stoneCharge: line.stoneCharge, mcPerGram: line.mcGram, makingCharge: line.mc, hmc: line.hmc,
        barcode: line.barcode, jewellerWeight: line.jwWeight, itemTouch: line.touch, difference,
        sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceSection: "jeweller-transfer", drillTarget: "jeweller-transfer", drillStorage: "jewellerWorkOrders", drillView: "Jeweller Transfer"
      };
    });
  const qty = { key: "quantity", label: "Qty", numeric: true, total: true, format: (value) => numberValue(value, 0) };
  const weight = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "slNo", label: "Slno", numeric: true, format: (value) => numberValue(value, 0) }, { key: "transMode", label: "TransMode" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "EntryDate" }, { key: "mode", label: "Mode" },
    { key: "partyId", label: "Partyid" }, { key: "partyName", label: "Party_Name" }, { key: "itemId", label: "ItemID" }, { key: "itemName", label: "Item_Name" }, { key: "subGroup", label: "SubGroup" }, { key: "employeeName", label: "EmpName" },
    qty, weight("gross", "Gross"), weight("stone", "Stone"), weight("wastage", "Wastage"), weight("netWeight", "NetWght"), weight("stoneCharge", "StnCharge"), weight("mcPerGram", "MCpGrm"), weight("makingCharge", "MakeCharge"), weight("hmc", "HMC"),
    { key: "barcode", label: "Barcode" }, weight("jewellerWeight", "JewellerWeight"), weight("itemTouch", "iTouch", 2), weight("difference", "Difference")
  ];
  return { columns, rows, gridClass: "jeweller-transfer-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function smithLedgerReportScreen() {
  return smithLedgerOptions.detailed && selectedSmithLedgerParty ? smithWeightLedgerDetailScreen() : smithLedgerPartyPicker();
}

function smithLedgerPartyPicker() {
  const query = smithLedgerOptions.search.trim().toLowerCase();
  const parties = smithLedgerParties().filter((party) => !query || `${party.customerCode || party.id} ${party.name} ${party.mobile} ${party.address} ${party.place}`.toLowerCase().includes(query));
  const costCenters = miscOptions("costCenters", ["cost1"]);
  return `<section class="smith-ledger-picker-stage"><div class="smith-ledger-picker-window">
    <div class="smith-ledger-picker-form">
      <label><span>Date From</span><input type="date" data-smith-ledger-option="from" value="${toDateInputValue(smithLedgerOptions.from)}" /></label><button data-action="smith-ledger-today">Today</button>
      <label><span>Date To</span><input type="date" data-smith-ledger-option="to" value="${toDateInputValue(smithLedgerOptions.to)}" /></label><button data-action="smith-ledger-term">Term</button>
      <label><span>CostCenter</span><select data-smith-ledger-option="costCenter">${costCenters.map((value) => `<option ${value === smithLedgerOptions.costCenter ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label><span></span>
      <label class="smith-ledger-account-search"><span>Account Head</span><input data-smith-ledger-search value="${escapeHtml(smithLedgerOptions.search)}" /></label>
    </div>
    <div class="smith-ledger-party-table-wrap"><table class="smith-ledger-party-table"><thead><tr><th></th><th>AccID</th><th>AccName</th><th>Mobile</th><th>address</th><th>c/o</th><th>Adminonly</th></tr></thead><tbody>${parties.map((party) => `<tr class="${selectedSmithLedgerParty === party.name ? "selected" : ""}" data-smith-ledger-party="${escapeHtml(party.name)}"><td>&#9654;</td><td>${escapeHtml(party.customerCode || party.id || "")}</td><td>${escapeHtml(party.name)}</td><td>${escapeHtml(party.mobile || "")}</td><td>${escapeHtml(party.address || "")}</td><td>${escapeHtml(party.careOf || party.place || "")}</td><td>${party.adminOnly ? "1" : "0"}</td></tr>`).join("")}</tbody></table></div>
    <footer><button data-action="open-smith-weight-ledger">OK</button></footer>
  </div></section>`;
}

function smithWeightLedgerEntries() {
  const party = smithLedgerParties().find((item) => item.name === selectedSmithLedgerParty) || {};
  const from = toDateInputValue(smithLedgerOptions.from), to = toDateInputValue(smithLedgerOptions.to);
  const records = reportRecords("smithWorkOrders").filter((record) => record.smithName === selectedSmithLedgerParty).sort((left, right) => toDateInputValue(left.date).localeCompare(toDateInputValue(right.date)) || String(left.entryNo).localeCompare(String(right.entryNo)));
  const movement = (record) => {
    const lines = (record.lines || []).map(normalizeSmithWorkLine);
    return { toSmith: lines.filter((line) => line.mode === "OUT").reduce((sum, line) => sum + line.smWeight, 0), fromSmith: lines.filter((line) => line.mode === "IN").reduce((sum, line) => sum + line.smWeight, 0) };
  };
  let opening = Number(party.openingWeight || 0);
  records.filter((record) => toDateInputValue(record.date) < from).forEach((record) => { const value = movement(record); opening += value.toSmith - value.fromSmith; });
  let balance = opening;
  const rows = [{ id: "opening", date: "", voucherNo: "", particular: "Day Opening", toSmith: 0, fromSmith: -opening, balance, direction: balance >= 0 ? "IN" : "OUT" }];
  records.filter((record) => { const date = toDateInputValue(record.date); return date >= from && date <= to; }).forEach((record) => {
    const value = movement(record); balance += value.toSmith - value.fromSmith;
    rows.push({ id: record.id, date: displaySalesDate(record.date), voucherNo: record.entryNo, particular: record.remarks || record.transType || "Smith Transfer", ...value, balance: Math.abs(balance), direction: balance >= 0 ? "IN" : "OUT" });
  });
  return { party, rows, totalToSmith: rows.slice(1).reduce((sum, row) => sum + row.toSmith, 0), totalFromSmith: rows.slice(1).reduce((sum, row) => sum + row.fromSmith, 0), closing: balance };
}

function smithWeightLedgerDetailScreen() {
  const ledger = smithWeightLedgerEntries();
  return `<section class="classic-stock-report smith-weight-ledger-report">${smithWeightLedgerToolbar()}<header class="smith-weight-ledger-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>${escapeHtml(selectedSmithLedgerParty)} - Weight Ledger Report From ${escapeHtml(displaySalesDate(smithLedgerOptions.from))} To ${escapeHtml(displaySalesDate(smithLedgerOptions.to))}</h2></header><div class="smith-weight-ledger-wrap"><table><thead><tr><th>SL</th><th>Date</th><th>Vou.No</th><th>Particular</th><th>To Smith</th><th>From Smith</th><th>Balance</th><th>Out/In</th></tr></thead><tbody>${ledger.rows.map((row, index) => `<tr class="${index === 0 ? "selected" : ""}"><td>${index + 1}</td><td>${escapeHtml(row.date)}</td><td>${escapeHtml(row.voucherNo)}</td><td>${escapeHtml(row.particular)}</td><td class="num">${numberValue(row.toSmith, 3)}</td><td class="num">${numberValue(row.fromSmith, 3)}</td><td class="num">${numberValue(row.balance, 3)}</td><td>${row.direction}</td></tr>`).join("")}</tbody><tfoot><tr><td></td><td></td><td></td><td><em>Total Weight</em></td><td>${numberValue(ledger.totalToSmith, 3)}</td><td>${numberValue(ledger.totalFromSmith, 3)}</td><td></td><td></td></tr><tr><td></td><td></td><td></td><td><strong>Balance Weight</strong></td><td></td><td><strong>${numberValue(Math.abs(ledger.closing), 3)}</strong></td><td></td><td></td></tr></tfoot></table></div></section>`;
}

function smithWeightLedgerToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "smith-ledger-back"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "smith-ledger-back"]];
  return `<div class="classic-report-toolbar sales-report-toolbar smith-ledger-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><label class="smith-ledger-firm"><input type="checkbox" checked /> Print FirmName</label></div>`;
}

function jewellerLedgerParties() {
  const masters = (state.parties || []).filter((party) => party.type === "Jeweller");
  const savedNames = reportRecords("jewellerWorkOrders").map((record) => record.jewellerName).filter(Boolean);
  const map = new Map(masters.map((party) => [party.name, party]));
  savedNames.forEach((name) => { if (!map.has(name)) map.set(name, { id: "", customerCode: "", name, mobile: "", address: "", place: "", careOf: "", openingWeight: 0 }); });
  return [...map.values()].sort((left, right) => left.name.localeCompare(right.name));
}

function jewellerLedgerReportScreen() {
  return jewellerLedgerOptions.detailed && selectedJewellerLedgerParty ? jewellerWeightLedgerDetailScreen() : jewellerLedgerPartyPicker();
}

function jewellerLedgerPartyPicker() {
  const query = jewellerLedgerOptions.search.trim().toLowerCase();
  const parties = jewellerLedgerParties().filter((party) => !query || `${party.customerCode || party.id} ${party.name} ${party.mobile || ""} ${party.address || ""} ${party.place || ""}`.toLowerCase().includes(query));
  const costCenters = miscOptions("costCenters", ["cost1"]);
  return `<section class="smith-ledger-picker-stage jeweller-ledger-picker-stage"><div class="smith-ledger-picker-window">
    <div class="smith-ledger-picker-form">
      <label><span>Date From</span><input type="date" data-jeweller-ledger-option="from" value="${toDateInputValue(jewellerLedgerOptions.from)}" /></label><button data-action="jeweller-ledger-today">Today</button>
      <label><span>Date To</span><input type="date" data-jeweller-ledger-option="to" value="${toDateInputValue(jewellerLedgerOptions.to)}" /></label><button data-action="jeweller-ledger-term">Term</button>
      <label><span>CostCenter</span><select data-jeweller-ledger-option="costCenter">${costCenters.map((value) => `<option ${value === jewellerLedgerOptions.costCenter ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label><span></span>
      <label class="smith-ledger-account-search"><span>Account Head</span><input data-jeweller-ledger-search value="${escapeHtml(jewellerLedgerOptions.search)}" /></label>
    </div>
    <div class="smith-ledger-party-table-wrap"><table class="smith-ledger-party-table"><thead><tr><th></th><th>AccID</th><th>AccName</th><th>Mobile</th><th>address</th><th>c/o</th><th>Adminonly</th></tr></thead><tbody>${parties.map((party) => `<tr class="${selectedJewellerLedgerParty === party.name ? "selected" : ""}" data-jeweller-ledger-party="${escapeHtml(party.name)}"><td>&#9654;</td><td>${escapeHtml(party.customerCode || party.id || "")}</td><td>${escapeHtml(party.name)}</td><td>${escapeHtml(party.mobile || "")}</td><td>${escapeHtml(party.address || "")}</td><td>${escapeHtml(party.careOf || party.place || "")}</td><td>${party.adminOnly ? "1" : "0"}</td></tr>`).join("")}</tbody></table></div>
    <footer><button data-action="open-jeweller-weight-ledger">OK</button></footer>
  </div></section>`;
}

function jewellerWeightLedgerEntries() {
  const party = jewellerLedgerParties().find((item) => item.name === selectedJewellerLedgerParty) || {};
  const from = toDateInputValue(jewellerLedgerOptions.from), to = toDateInputValue(jewellerLedgerOptions.to);
  const records = reportRecords("jewellerWorkOrders").filter((record) => record.jewellerName === selectedJewellerLedgerParty).sort((left, right) => toDateInputValue(left.date).localeCompare(toDateInputValue(right.date)) || String(left.entryNo).localeCompare(String(right.entryNo)));
  const movement = (record) => {
    const lines = (record.lines || []).map(normalizeJewellerWorkLine);
    return { toJeweller: lines.filter((line) => line.mode === "OUT").reduce((sum, line) => sum + line.jwWeight, 0), fromJeweller: lines.filter((line) => line.mode === "IN").reduce((sum, line) => sum + line.jwWeight, 0) };
  };
  let opening = Number(party.openingWeight || 0);
  records.filter((record) => toDateInputValue(record.date) < from).forEach((record) => { const value = movement(record); opening += value.toJeweller - value.fromJeweller; });
  let balance = opening;
  const rows = [{ id: "opening", date: "", voucherNo: "", particular: "Day Opening", toJeweller: 0, fromJeweller: -opening, balance: Math.abs(balance), direction: balance >= 0 ? "IN" : "OUT" }];
  records.filter((record) => { const date = toDateInputValue(record.date); return date >= from && date <= to; }).forEach((record) => {
    const value = movement(record); balance += value.toJeweller - value.fromJeweller;
    rows.push({ id: record.id, date: displaySalesDate(record.date), voucherNo: record.entryNo, particular: record.remarks || record.transType || "Jeweller Transfer", ...value, balance: Math.abs(balance), direction: balance >= 0 ? "IN" : "OUT" });
  });
  return { party, rows, totalToJeweller: rows.slice(1).reduce((sum, row) => sum + row.toJeweller, 0), totalFromJeweller: rows.slice(1).reduce((sum, row) => sum + row.fromJeweller, 0), closing: balance };
}

function jewellerWeightLedgerDetailScreen() {
  const ledger = jewellerWeightLedgerEntries();
  return `<section class="classic-stock-report smith-weight-ledger-report jeweller-weight-ledger-report">${jewellerWeightLedgerToolbar()}<header class="smith-weight-ledger-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>${escapeHtml(selectedJewellerLedgerParty)} - Weight Ledger Report From ${escapeHtml(displaySalesDate(jewellerLedgerOptions.from))} To ${escapeHtml(displaySalesDate(jewellerLedgerOptions.to))}</h2></header><div class="smith-weight-ledger-wrap"><table><thead><tr><th>SL</th><th>Date</th><th>Vou.No</th><th>Particular</th><th>To Jeweller</th><th>From Jeweller</th><th>Balance</th><th>Out/In</th></tr></thead><tbody>${ledger.rows.map((row, index) => `<tr class="${index === 0 ? "selected" : ""}"><td>${index + 1}</td><td>${escapeHtml(row.date)}</td><td>${escapeHtml(row.voucherNo)}</td><td>${escapeHtml(row.particular)}</td><td class="num">${numberValue(row.toJeweller, 3)}</td><td class="num">${numberValue(row.fromJeweller, 3)}</td><td class="num">${numberValue(row.balance, 3)}</td><td>${row.direction}</td></tr>`).join("")}</tbody><tfoot><tr><td></td><td></td><td></td><td><em>Total Weight</em></td><td>${numberValue(ledger.totalToJeweller, 3)}</td><td>${numberValue(ledger.totalFromJeweller, 3)}</td><td></td><td></td></tr><tr><td></td><td></td><td></td><td><strong>Balance Weight</strong></td><td></td><td><strong>${numberValue(Math.abs(ledger.closing), 3)}</strong></td><td></td><td></td></tr></tfoot></table></div></section>`;
}

function jewellerWeightLedgerToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "jeweller-ledger-back"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "jeweller-ledger-back"]];
  return `<div class="classic-report-toolbar sales-report-toolbar smith-ledger-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><label class="smith-ledger-firm"><input type="checkbox" checked /> Print FirmName</label></div>`;
}

function jewellerDetailedLedgerReportScreen() {
  return jewellerDetailedLedgerOptions.detailed && selectedJewellerDetailedLedgerParty ? jewellerDetailedLedgerDetailScreen() : jewellerDetailedLedgerPartyPicker();
}

function jewellerDetailedLedgerPartyPicker() {
  const query = jewellerDetailedLedgerOptions.search.trim().toLowerCase();
  const parties = jewellerLedgerParties().filter((party) => !query || `${party.customerCode || party.id} ${party.name} ${party.mobile || ""} ${party.address || ""} ${party.place || ""}`.toLowerCase().includes(query));
  const costCenters = miscOptions("costCenters", ["cost1"]);
  return `<section class="smith-ledger-picker-stage jeweller-detailed-ledger-picker-stage"><div class="smith-ledger-picker-window smith-detailed-picker-window"><div class="smith-ledger-picker-form">
    <label><span>Date From</span><input type="date" data-jeweller-detailed-option="from" value="${toDateInputValue(jewellerDetailedLedgerOptions.from)}" /></label><button data-action="jeweller-detailed-today">Today</button>
    <label><span>Date To</span><input type="date" data-jeweller-detailed-option="to" value="${toDateInputValue(jewellerDetailedLedgerOptions.to)}" /></label><button data-action="jeweller-detailed-term">Term</button>
    <label><span>CostCenter</span><select data-jeweller-detailed-option="costCenter">${costCenters.map((value) => `<option ${value === jewellerDetailedLedgerOptions.costCenter ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label><span></span>
    <label class="smith-ledger-account-search"><span>Account Head</span><input data-jeweller-detailed-search value="${escapeHtml(jewellerDetailedLedgerOptions.search)}" /></label></div>
    <div class="smith-ledger-party-table-wrap"><table class="smith-ledger-party-table"><thead><tr><th></th><th>AccID</th><th>AccName</th><th>Mobile</th><th>address</th><th>c/o</th></tr></thead><tbody>${parties.map((party) => `<tr class="${selectedJewellerDetailedLedgerParty === party.name ? "selected" : ""}" data-jeweller-detailed-party="${escapeHtml(party.name)}"><td>&#9654;</td><td>${escapeHtml(party.customerCode || party.id || "")}</td><td>${escapeHtml(party.name)}</td><td>${escapeHtml(party.mobile || "")}</td><td>${escapeHtml(party.address || "")}</td><td>${escapeHtml(party.careOf || party.place || "")}</td></tr>`).join("")}</tbody></table></div><footer><button data-action="open-jeweller-detailed-ledger">OK</button></footer></div></section>`;
}

function jewellerDetailedLedgerConfig() {
  const party = jewellerLedgerParties().find((item) => item.name === selectedJewellerDetailedLedgerParty) || {};
  const from = toDateInputValue(jewellerDetailedLedgerOptions.from), to = toDateInputValue(jewellerDetailedLedgerOptions.to);
  const records = reportRecords("jewellerWorkOrders").filter((record) => record.jewellerName === selectedJewellerDetailedLedgerParty).sort((left, right) => toDateInputValue(left.date).localeCompare(toDateInputValue(right.date)) || String(left.entryNo).localeCompare(String(right.entryNo)));
  let openingWeight = Number(party.openingWeight || 0), openingPureWeight = openingWeight * Number(party.touch || 100) / 100;
  records.filter((record) => toDateInputValue(record.date) < from).forEach((record) => (record.lines || []).map(normalizeJewellerWorkLine).forEach((line) => { const sign = line.mode === "OUT" ? 1 : -1; openingWeight += sign * line.jwWeight; openingPureWeight += sign * line.pureWeight; }));
  const rows = [{ sl: 1, entryNo: "0", entryDate: "01-01-1900", itemId: "", itemName: "Opening", mode: "IN", nos: 0, grossWeight: 0, stoneWeight: 0, touch: Number(party.touch || 0), wastage: 0, netWeight: 0, stoneCharge: 0, mcPerGram: 0, makeCharge: 0, jewellerWeight: openingWeight, pureWeight: openingPureWeight, rowTotal: openingWeight, transType: "0", remarks: "OP" }];
  records.filter((record) => { const date = toDateInputValue(record.date); return date >= from && date <= to; }).forEach((record) => (record.lines || []).forEach((source) => {
    const line = normalizeJewellerWorkLine(source), netWeight = Math.max(0, line.gross - line.stone - line.mudLess);
    rows.push({ sl: rows.length + 1, entryNo: record.entryNo, entryDate: displaySalesDate(record.date), itemId: line.itemId || source.itemID || "", itemName: line.itemName, mode: line.mode, nos: line.qty, grossWeight: line.gross, stoneWeight: line.stone, touch: line.touch, wastage: line.wastage, netWeight, stoneCharge: line.stoneCharge, mcPerGram: line.mcGram, makeCharge: line.mc, jewellerWeight: line.jwWeight, pureWeight: line.pureWeight, rowTotal: line.total, transType: record.transType || "Normal Work", remarks: record.remarks || "" });
  }));
  const totalKeys = ["nos", "grossWeight", "stoneWeight", "wastage", "netWeight", "stoneCharge", "makeCharge", "jewellerWeight", "pureWeight", "rowTotal"];
  const totals = Object.fromEntries(totalKeys.map((key) => [key, rows.reduce((sum, row) => sum + Number(row[key] || 0), 0)]));
  return { party, rows, totals };
}

function jewellerDetailedLedgerDetailScreen() {
  const config = jewellerDetailedLedgerConfig(), number = (value, decimals = 3) => numberValue(value, decimals);
  const columns = [["sl", "Sl", 0], ["entryNo", "EntryNo"], ["entryDate", "EntryDate"], ["itemId", "ItemID"], ["itemName", "ItemName"], ["mode", "Mode"], ["nos", "Nos", 0], ["grossWeight", "GrossWght", 3], ["stoneWeight", "StoneWght", 3], ["touch", "Touch", 2], ["wastage", "Wastage", 3], ["netWeight", "NetWeight", 3], ["stoneCharge", "StnCharge", 2], ["mcPerGram", "MCperGrm", 2], ["makeCharge", "MakeCharge", 3], ["jewellerWeight", "JewellerWght", 3], ["pureWeight", "PureWeight", 3], ["rowTotal", "RowTotal", 3], ["transType", "transType"], ["remarks", "Remarks"]];
  const totalKeys = new Set(["nos", "grossWeight", "stoneWeight", "wastage", "netWeight", "stoneCharge", "makeCharge", "jewellerWeight", "pureWeight", "rowTotal"]);
  return `<section class="classic-stock-report smith-detailed-ledger-report jeweller-detailed-ledger-report">${jewellerDetailedLedgerToolbar()}<header class="smith-weight-ledger-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>${escapeHtml(config.party.customerCode || config.party.id || "")}/${escapeHtml(selectedJewellerDetailedLedgerParty)} - Jeweller Ledger For the Period from ${escapeHtml(displaySalesDate(jewellerDetailedLedgerOptions.from))} To ${escapeHtml(displaySalesDate(jewellerDetailedLedgerOptions.to))}</h2></header><div class="smith-detailed-ledger-wrap"><table><thead><tr>${columns.map(([, label]) => `<th>${label}</th>`).join("")}</tr></thead><tbody>${config.rows.map((row, index) => `<tr class="${index === 0 ? "selected" : ""}">${columns.map(([key,, decimals]) => `<td class="${decimals !== undefined ? "num" : ""}">${decimals !== undefined ? number(row[key], decimals) : escapeHtml(row[key])}</td>`).join("")}</tr>`).join("")}</tbody><tfoot><tr>${columns.map(([key], index) => `<td class="${totalKeys.has(key) ? "num" : ""}">${index === 4 ? "Total" : totalKeys.has(key) ? number(config.totals[key], key === "nos" ? 0 : 3) : ""}</td>`).join("")}</tr></tfoot></table></div></section>`;
}

function jewellerDetailedLedgerToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "jeweller-detailed-back"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "jeweller-detailed-back"]];
  return `<div class="classic-report-toolbar sales-report-toolbar smith-ledger-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><label class="smith-ledger-firm"><input type="checkbox" checked /> Print FirmName</label></div>`;
}

const JEWELLER_RECONCILIATION_OPTIONS = ["Reconciliation", "Summary", "Day Summary"];

function jewellerReconciliationPartyRows() {
  const from = toDateInputValue(salesReportOptions.from), to = toDateInputValue(salesReportOptions.to);
  return jewellerLedgerParties().map((party) => {
    const records = reportRecords("jewellerWorkOrders").filter((record) => record.jewellerName === party.name);
    let opening = Number(party.openingWeight || 0), toJeweller = 0, fromJeweller = 0;
    const movement = (record) => (record.lines || []).map(normalizeJewellerWorkLine).reduce((value, line) => {
      if (line.mode === "OUT") value.toJeweller += line.jwWeight; else value.fromJeweller += line.jwWeight;
      return value;
    }, { toJeweller: 0, fromJeweller: 0 });
    records.forEach((record) => {
      const date = toDateInputValue(record.date), value = movement(record);
      if (date < from) opening += value.toJeweller - value.fromJeweller;
      else if (date <= to) { toJeweller += value.toJeweller; fromJeweller += value.fromJeweller; }
    });
    const closing = opening + toJeweller - fromJeweller;
    const openingAmount = Number(party.openingBalance || 0) * (party.balanceType === "Cr" ? -1 : 1);
    const amount = openingAmount + records.filter((record) => toDateInputValue(record.date) <= to).reduce((sum, record) => sum - jewellerWorkFinancials(record).netTotal, 0);
    return { partyId: party.customerCode || party.id || "", partyName: party.name, groups: party.group || party.subSchedule || "", opening, toJeweller, fromJeweller, closing, status: closing > 0.0000001 ? "Give" : closing < -0.0000001 ? "Receive" : "", weight: closing, amount };
  });
}

function jewellerReconciliationReportScreen() {
  const option = JEWELLER_RECONCILIATION_OPTIONS.includes(salesReportOptions.jewellerReconciliationOption) ? salesReportOptions.jewellerReconciliationOption : "Reconciliation";
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report jeweller-reconciliation-report">${jewellerReconciliationToolbar()}<header class="classic-report-title sales-report-title smith-reconciliation-title"><h3>***MT GOLD LAND***</h3><h2>Jeweller Reconciliation (${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))})</h2></header>${salesReportTable(...jewellerReconciliationTableArgs(option))}</section></div>`;
}

function jewellerReconciliationToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "jeweller-reconciliation-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar smith-reconciliation-toolbar jeweller-reconciliation-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><select class="smith-reconciliation-select" data-jeweller-reconciliation-option>${JEWELLER_RECONCILIATION_OPTIONS.map((option) => `<option ${option === salesReportOptions.jewellerReconciliationOption ? "selected" : ""}>${option}</option>`).join("")}</select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function jewellerReconciliationTableArgs(option = salesReportOptions.jewellerReconciliationOption) {
  const partyRows = jewellerReconciliationPartyRows();
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  if (option === "Summary") {
    const columns = [{ key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" }, { key: "groups", label: "Groups" }, weight("weight", "Weight"), weight("amount", "Amount")];
    return [columns, partyRows, "jeweller-reconciliation-summary-grid", salesTotalsForColumns(partyRows, columns)];
  }
  if (option === "Day Summary") {
    const rows = partyRows.flatMap((party) => {
      const records = reportRecords("jewellerWorkOrders").filter((record) => record.jewellerName === party.partyName && isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to));
      return records.map((record, index) => {
        const lines = (record.lines || []).map(normalizeJewellerWorkLine), jewellerIn = lines.filter((line) => line.mode === "OUT").reduce((sum, line) => sum + line.jwWeight, 0), jewellerOut = lines.filter((line) => line.mode === "IN").reduce((sum, line) => sum + line.jwWeight, 0);
        return { slNo: index + 1, transMode: record.transType || "Normal Work", entryDate: displaySalesDate(record.date), groupEntryNo: record.refNo || 0, entryNo: record.entryNo, partyName: party.partyName, netIn: jewellerIn, netOut: jewellerOut, smithIn: jewellerIn, smithOut: jewellerOut };
      });
    });
    const columns = [{ key: "slNo", label: "Slno", numeric: true, format: (value) => numberValue(value, 0) }, { key: "transMode", label: "TransMode" }, { key: "entryDate", label: "EntryDate" }, { key: "groupEntryNo", label: "Grp_EntryNo" }, { key: "entryNo", label: "EntryNo" }, { key: "partyName", label: "Party_Name" }, weight("netIn", "NetIn"), weight("netOut", "NetOut"), weight("smithIn", "SmithIn"), weight("smithOut", "smithOut")];
    return [columns, rows, "jeweller-reconciliation-day-grid", salesTotalsForColumns(rows, columns)];
  }
  const columns = [{ key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" }, { key: "groups", label: "Groups" }, weight("opening", "Opening"), weight("toJeweller", "ToJewell"), weight("fromJeweller", "FromJewel"), weight("closing", "Closing"), { key: "status", label: "Status" }];
  return [columns, partyRows, "jeweller-reconciliation-grid", salesTotalsForColumns(partyRows, columns)];
}

function smithLedgerDetailedReportScreen() {
  return smithDetailedLedgerOptions.detailed && selectedSmithDetailedLedgerParty ? smithDetailedLedgerDetailScreen() : smithDetailedLedgerPartyPicker();
}

function smithDetailedLedgerPartyPicker() {
  const query = smithDetailedLedgerOptions.search.trim().toLowerCase();
  const parties = smithLedgerParties().filter((party) => !query || `${party.customerCode || party.id} ${party.name} ${party.mobile} ${party.address} ${party.place}`.toLowerCase().includes(query));
  const costCenters = miscOptions("costCenters", ["cost1"]);
  return `<section class="smith-ledger-picker-stage"><div class="smith-ledger-picker-window smith-detailed-picker-window"><div class="smith-ledger-picker-form">
    <label><span>Date From</span><input type="date" data-smith-detailed-option="from" value="${toDateInputValue(smithDetailedLedgerOptions.from)}" /></label><button data-action="smith-detailed-today">Today</button>
    <label><span>Date To</span><input type="date" data-smith-detailed-option="to" value="${toDateInputValue(smithDetailedLedgerOptions.to)}" /></label><button data-action="smith-detailed-term">Term</button>
    <label><span>CostCenter</span><select data-smith-detailed-option="costCenter">${costCenters.map((value) => `<option ${value === smithDetailedLedgerOptions.costCenter ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label><span></span>
    <label class="smith-ledger-account-search"><span>Account Head</span><input data-smith-detailed-search value="${escapeHtml(smithDetailedLedgerOptions.search)}" /></label></div>
    <div class="smith-ledger-party-table-wrap"><table class="smith-ledger-party-table"><thead><tr><th></th><th>AccID</th><th>AccName</th><th>Mobile</th><th>address</th><th>c/o</th></tr></thead><tbody>${parties.map((party) => `<tr class="${selectedSmithDetailedLedgerParty === party.name ? "selected" : ""}" data-smith-detailed-party="${escapeHtml(party.name)}"><td>&#9654;</td><td>${escapeHtml(party.customerCode || party.id || "")}</td><td>${escapeHtml(party.name)}</td><td>${escapeHtml(party.mobile || "")}</td><td>${escapeHtml(party.address || "")}</td><td>${escapeHtml(party.place || "")}</td></tr>`).join("")}</tbody></table></div><footer><button data-action="open-smith-detailed-ledger">OK</button></footer></div></section>`;
}

function smithDetailedLedgerConfig() {
  const party = smithLedgerParties().find((item) => item.name === selectedSmithDetailedLedgerParty) || {};
  const from = toDateInputValue(smithDetailedLedgerOptions.from), to = toDateInputValue(smithDetailedLedgerOptions.to);
  const records = reportRecords("smithWorkOrders").filter((record) => record.smithName === selectedSmithDetailedLedgerParty).sort((left, right) => toDateInputValue(left.date).localeCompare(toDateInputValue(right.date)) || String(left.entryNo).localeCompare(String(right.entryNo)));
  let openingWeight = Number(party.openingWeight || 0), openingPureWeight = openingWeight * Number(party.touch || 100) / 100;
  records.filter((record) => toDateInputValue(record.date) < from).forEach((record) => (record.lines || []).map(normalizeSmithWorkLine).forEach((line) => { const sign = line.mode === "OUT" ? 1 : -1; openingWeight += sign * line.smWeight; openingPureWeight += sign * line.smWeight * line.touch / 100; }));
  const rows = [{ sl: 1, entryNo: "0", entryDate: "01-01-1900", itemId: "", itemName: "Opening", mode: "IN", nos: 0, grossWeight: 0, stoneWeight: 0, touch: Number(party.touch || 0), wastage: 0, netWeight: 0, stoneCharge: 0, mcPerGram: 0, makeCharge: 0, jewellerWeight: openingWeight, pureWeight: openingPureWeight, rowTotal: openingWeight, transType: "0", remarks: "OP" }];
  records.filter((record) => { const date = toDateInputValue(record.date); return date >= from && date <= to; }).forEach((record) => (record.lines || []).forEach((source) => {
    const line = normalizeSmithWorkLine(source), netWeight = Math.max(0, line.gross - line.stone - line.mudLess), pureWeight = line.smWeight * line.touch / 100;
    rows.push({ sl: rows.length + 1, entryNo: record.entryNo, entryDate: displaySalesDate(record.date), itemId: source.itemId || source.itemID || line.id || "", itemName: line.itemName, mode: line.mode, nos: line.qty, grossWeight: line.gross, stoneWeight: line.stone, touch: line.touch, wastage: line.wastage, netWeight, stoneCharge: line.stoneCharge, mcPerGram: line.mcGram, makeCharge: line.mc, jewellerWeight: line.smWeight, pureWeight, rowTotal: line.total, transType: record.transType || "Normal", remarks: record.remarks || "" });
  }));
  const totalKeys = ["nos", "grossWeight", "stoneWeight", "wastage", "netWeight", "stoneCharge", "makeCharge", "jewellerWeight", "pureWeight", "rowTotal"];
  const totals = Object.fromEntries(totalKeys.map((key) => [key, rows.reduce((sum, row) => sum + Number(row[key] || 0), 0)]));
  return { party, rows, totals };
}

function smithDetailedLedgerDetailScreen() {
  const config = smithDetailedLedgerConfig();
  const number = (value, decimals = 3) => numberValue(value, decimals);
  const columns = [["sl", "Sl", 0], ["entryNo", "EntryNo"], ["entryDate", "EntryDate"], ["itemId", "ItemID"], ["itemName", "ItemName"], ["mode", "Mode"], ["nos", "Nos", 0], ["grossWeight", "GrossWght", 3], ["stoneWeight", "StoneWght", 3], ["touch", "Touch", 2], ["wastage", "Wastage", 3], ["netWeight", "NetWeight", 3], ["stoneCharge", "StnCharge", 2], ["mcPerGram", "MCperGrm", 2], ["makeCharge", "MakeCharge", 3], ["jewellerWeight", "JewellerWght", 3], ["pureWeight", "PureWeight", 3], ["rowTotal", "RowTotal", 3], ["transType", "transType"], ["remarks", "Remarks"]];
  const totalKeys = new Set(["nos", "grossWeight", "stoneWeight", "wastage", "netWeight", "stoneCharge", "makeCharge", "jewellerWeight", "pureWeight", "rowTotal"]);
  return `<section class="classic-stock-report smith-detailed-ledger-report">${smithDetailedLedgerToolbar()}<header class="smith-weight-ledger-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>${escapeHtml(config.party.customerCode || config.party.id || "")}/${escapeHtml(selectedSmithDetailedLedgerParty)} - Smith Ledger For the Period from ${escapeHtml(displaySalesDate(smithDetailedLedgerOptions.from))} To ${escapeHtml(displaySalesDate(smithDetailedLedgerOptions.to))}</h2></header><div class="smith-detailed-ledger-wrap"><table><thead><tr>${columns.map(([, label]) => `<th>${label}</th>`).join("")}</tr></thead><tbody>${config.rows.map((row, index) => `<tr class="${index === 0 ? "selected" : ""}">${columns.map(([key,, decimals]) => `<td class="${decimals !== undefined ? "num" : ""}">${decimals !== undefined ? number(row[key], decimals) : escapeHtml(row[key])}</td>`).join("")}</tr>`).join("")}</tbody><tfoot><tr>${columns.map(([key], index) => `<td class="${totalKeys.has(key) ? "num" : ""}">${index === 4 ? "Total" : totalKeys.has(key) ? number(config.totals[key], key === "nos" ? 0 : 3) : ""}</td>`).join("")}</tr></tfoot></table></div></section>`;
}

function smithDetailedLedgerToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "smith-detailed-back"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "smith-detailed-back"]];
  return `<div class="classic-report-toolbar sales-report-toolbar smith-ledger-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><label class="smith-ledger-firm"><input type="checkbox" checked /> Print FirmName</label></div>`;
}

const SMITH_RECONCILIATION_OPTIONS = ["Reconciliation", "Summary", "Day Summary"];

function smithReconciliationPartyRows() {
  const from = toDateInputValue(salesReportOptions.from), to = toDateInputValue(salesReportOptions.to);
  return smithLedgerParties().map((party) => {
    const records = reportRecords("smithWorkOrders").filter((record) => record.smithName === party.name);
    let opening = Number(party.openingWeight || 0), toSmith = 0, fromSmith = 0;
    const movement = (record) => (record.lines || []).map(normalizeSmithWorkLine).reduce((value, line) => {
      if (line.mode === "OUT") value.toSmith += line.smWeight; else value.fromSmith += line.smWeight;
      return value;
    }, { toSmith: 0, fromSmith: 0 });
    records.forEach((record) => {
      const date = toDateInputValue(record.date), value = movement(record);
      if (date < from) opening += value.toSmith - value.fromSmith;
      else if (date <= to) { toSmith += value.toSmith; fromSmith += value.fromSmith; }
    });
    const closing = opening + toSmith - fromSmith;
    const openingAmount = Number(party.openingBalance || 0) * (party.balanceType === "Cr" ? -1 : 1);
    const workAmount = records.filter((record) => toDateInputValue(record.date) <= to).reduce((sum, record) => sum - smithWorkFinancials(record).netTotal, 0);
    const amount = openingAmount + workAmount;
    return { partyId: party.customerCode || party.id || "", partyName: party.name, opening, toSmith, fromSmith, closing, status: closing > 0.0000001 ? "Give" : closing < -0.0000001 ? "Receive" : "", weight: closing, amount, mode: closing > 0.0000001 ? "Give" : "Receive", touch: Number(party.touch || 100) };
  });
}

function smithReconciliationReportScreen() {
  const option = salesReportOptions.smithReconciliationOption || "Reconciliation";
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report smith-reconciliation-report">${smithReconciliationToolbar()}<header class="classic-report-title sales-report-title smith-reconciliation-title"><h3>***MT GOLD LAND***</h3><h2>Smith Reconciliation (${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))})</h2></header>${salesReportTable(...smithReconciliationTableArgs(option))}</section></div>`;
}

function smithReconciliationToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "smith-reconciliation-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar smith-reconciliation-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><select class="smith-reconciliation-select" data-smith-reconciliation-option>${SMITH_RECONCILIATION_OPTIONS.map((option) => `<option ${option === salesReportOptions.smithReconciliationOption ? "selected" : ""}>${option}</option>`).join("")}</select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function smithReconciliationTableArgs(option = salesReportOptions.smithReconciliationOption) {
  const partyRows = smithReconciliationPartyRows();
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  if (option === "Summary") {
    const columns = [{ key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" }, weight("weight", "Weight"), weight("amount", "Amount"), { key: "mode", label: "Mode" }, { key: "touch", label: "Touch", numeric: true, format: (value) => numberValue(value, 0) }];
    return [columns, partyRows, "smith-reconciliation-summary-grid", salesTotalsForColumns(partyRows, columns)];
  }
  if (option === "Day Summary") {
    const rows = partyRows.map((row, index) => ({ slNo: index + 1, transMode: "Normal", entryDate: displaySalesDate(salesReportOptions.from), groupEntryNo: 0, entryNo: 0, partyName: row.partyName, netIn: Math.max(0, row.closing), netOut: Math.max(0, -row.closing), smithIn: row.toSmith || Math.max(0, row.opening), smithOut: row.fromSmith || Math.max(0, -row.opening) }));
    const columns = [{ key: "slNo", label: "Slno", numeric: true, format: (value) => numberValue(value, 0) }, { key: "transMode", label: "TransMode" }, { key: "entryDate", label: "EntryDate" }, { key: "groupEntryNo", label: "Grp_EntryNo" }, { key: "entryNo", label: "EntryNo" }, { key: "partyName", label: "Party_Name" }, weight("netIn", "NetIn"), weight("netOut", "NetOut"), weight("smithIn", "SmithIn"), weight("smithOut", "smithOut")];
    return [columns, rows, "smith-reconciliation-day-grid", salesTotalsForColumns(rows, columns)];
  }
  const columns = [{ key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" }, weight("opening", "Opening"), weight("toSmith", "ToSmith"), weight("fromSmith", "FromSmith"), weight("closing", "Closing"), { key: "status", label: "Status" }];
  return [columns, partyRows, "smith-reconciliation-grid", salesTotalsForColumns(partyRows, columns)];
}

function itemTransferReportScreen() {
  const config = salesReportOptions.itemTransferFormat === "2" ? itemTransferFormatTwoConfig() : itemTransferReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report item-transfer-report">${itemTransferReportToolbar()}<header class="classic-report-title sales-report-title item-transfer-report-title"><h3>***MT GOLD LAND***</h3><h2>Item Transfer Report from ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2></header>${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function salesOrderReportScreen() {
  const config = salesOrderReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report sales-order-report">${salesOrderReportToolbar()}<header class="classic-report-title sales-report-title sales-order-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>Report From ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2></header>${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function additionalOrderAdvanceReportScreen() {
  const config = additionalOrderAdvanceReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report additional-order-advance-report">${additionalOrderAdvanceReportToolbar()}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>Report From ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2></header>${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function additionalOrderAdvanceReportToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "sales-order-report-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar additional-order-advance-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function additionalOrderAdvanceReportConfig() {
  const rows = reportRecords("orderAdvances").filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).map((record) => {
    const order = findSalesOrderForAdvance(record.orderId || record.orderEntryNo || record.orderRefNo);
    const orderTotal = order ? billFinancials(order).invoiceTotal : Number(record.orderTotal || 0);
    const amount = Number(record.advanceAmount || record.amount || record.totalAmount || 0), exchangeAmount = Number(record.exchangeAmount || 0), totalAdvance = amount + exchangeAmount, goldRate = Number(record.goldRateGram || record.goldRate || 0);
    return { entryNo: record.entryNo || "", entryDate: displaySalesDate(record.date), refNo: record.refNo || "", partyName: order?.customer || record.partyName || record.customer || "", phone: order?.phone || record.phone || "", orderNo: order?.entryNo || record.orderEntryNo || "", orderDate: displaySalesDate(order?.date || record.orderDate || ""), orderTotal, advanceType: record.cashBank || record.paymentMode || "", amount, exchangeAmount, totalAdvance, goldRate, approximateWeight: goldRate > 0 ? totalAdvance / goldRate : 0, remark: record.remark || "", sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceBillNo: record.refNo, sourceSection: "order-advance", drillTarget: "order-advance", drillStorage: "orderAdvances", drillView: "Additional Order Advance" };
  });
  const moneyColumn = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) });
  const columns = [{ key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "EntryDate" }, { key: "refNo", label: "RefNo" }, { key: "partyName", label: "PartyName" }, { key: "phone", label: "Phone" }, { key: "orderNo", label: "OrderNo" }, { key: "orderDate", label: "OrderDate" }, moneyColumn("orderTotal", "OrderTotal"), { key: "advanceType", label: "AdvanceType" }, moneyColumn("amount", "Amount"), moneyColumn("exchangeAmount", "ExchangeAmount"), moneyColumn("totalAdvance", "TotalAdvance"), { key: "goldRate", label: "Goldrate", numeric: true, format: (value) => numberValue(value, 0) }, { key: "approximateWeight", label: "AprxWeight", numeric: true, total: true, format: (value) => numberValue(value, 3) }, { key: "remark", label: "Remark" }];
  return { columns, rows, gridClass: "additional-order-advance-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function orderAdvanceRefundReportScreen() {
  const config = orderAdvanceRefundReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report order-advance-refund-report">${additionalOrderAdvanceReportToolbar()}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>Report From ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2></header>${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function orderAdvanceRefundReportConfig() {
  const rows = reportRecords("orderAdvanceRefunds").filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).map((record) => {
    const refundAmount = Number(record.refundAmount || record.amount || 0), goldRate = Number(record.goldRateGram || record.goldRate || 0);
    return { branchEntryNo: record.entryNo || record.branchEntryNo || "", entryDate: displaySalesDate(record.date), refNo: record.refNo || "", orderNo: record.orderEntryNo || record.orderRefNo || "", refundAmount, refundWeight: goldRate > 0 ? refundAmount / goldRate : Number(record.refundWeight || 0), remark: record.remark || "", sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceBillNo: record.refNo, sourceSection: "order-advance-refund", drillTarget: "order-advance-refund", drillStorage: "orderAdvanceRefunds", drillView: "Order Advance Refund" };
  });
  const columns = [{ key: "branchEntryNo", label: "branchENo" }, { key: "entryDate", label: "eDate" }, { key: "refNo", label: "refNo" }, { key: "orderNo", label: "orderNo" }, { key: "refundAmount", label: "refundAmt", numeric: true, total: true, format: (value) => numberValue(value, 2) }, { key: "refundWeight", label: "refundWeight", numeric: true, total: true, format: (value) => numberValue(value, 3) }, { key: "remark", label: "remark" }];
  return { columns, rows, gridClass: "order-advance-refund-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

