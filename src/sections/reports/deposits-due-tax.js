function goldDepositLedgerParties(applySearch = true) {
  const parties = new Map(), add = (item = {}, fallbackName = "") => {
    const name = item.name || item.customerName || item.partyName || fallbackName;
    if (!name) return;
    const id = item.customerCode || item.customerId || item.partyId || item.accountId || item.id || "";
    const existing = [...parties.values()].find((party) => party.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (existing) return;
    const key = id || name.toLowerCase();
    if (!parties.has(key)) parties.set(key, { id, name, mobile: item.mobile || item.phone || "", address: item.address || "", careOf: item.careOf || item.c_o || item.place || "", adminOnly: Number(item.adminOnly || 0), openingWeight: Number(item.openingWeight || item.openingDrWeight || 0) - Number(item.openingCrWeight || 0), openingAmount: Number(item.openingAmount || item.openingDr || 0) - Number(item.openingCr || 0) });
  };
  [...(state.customers || []), ...(state.parties || [])].forEach((party) => add(party));
  [...reportRecords("goldDeposits"), ...reportRecords("goldWithdrawals")].forEach((record) => add({ partyName: record.partyName, partyId: record.partyId || record.customerId || "" }, record.partyName));
  const search = goldDepositLedgerOptions.search.trim().toLowerCase();
  return [...parties.values()].filter((party) => !applySearch || !search || `${party.id} ${party.name} ${party.mobile} ${party.address} ${party.careOf}`.toLowerCase().includes(search)).sort((a, b) => a.name.localeCompare(b.name));
}

function goldDepositLedgerReportScreen() {
  if (selectedGoldDepositLedgerParty) return goldDepositWeightLedgerScreen();
  const parties = goldDepositLedgerParties();
  return `<div class="classic-report-layout focused-classic-report"><section class="gold-deposit-ledger-picker"><div class="gold-ledger-picker-fields"><label>Date From <input type="date" data-gold-ledger-field="from" value="${toDateInputValue(goldDepositLedgerOptions.from)}" /></label><button data-action="gold-ledger-today">Today</button><label>Date To <input type="date" data-gold-ledger-field="to" value="${toDateInputValue(goldDepositLedgerOptions.to)}" /></label><button data-action="gold-ledger-term">Term</button><label>CostCenter <select data-gold-ledger-field="costCenter"><option>${escapeHtml(goldDepositLedgerOptions.costCenter)}</option></select></label><span></span><label class="gold-ledger-account-search">Account Head <input data-gold-ledger-field="search" value="${escapeHtml(goldDepositLedgerOptions.search)}" /></label></div><div class="classic-report-grid-wrap"><table class="classic-report-grid gold-deposit-party-grid"><thead><tr><th></th><th>AccID</th><th>AccName</th><th>Mobile</th><th>Address</th><th>c / o</th><th>Adminonly</th></tr></thead><tbody>${parties.length ? parties.map((party, index) => `<tr class="${index === 0 ? "selected" : ""}" data-gold-ledger-party="${escapeHtml(party.id || party.name)}"><td>${index + 1}</td><td>${escapeHtml(party.id)}</td><td>${escapeHtml(party.name)}</td><td>${escapeHtml(party.mobile)}</td><td>${escapeHtml(party.address)}</td><td>${escapeHtml(party.careOf)}</td><td class="num">${party.adminOnly}</td></tr>`).join("") : `<tr><td colspan="7">No matching accounts.</td></tr>`}</tbody></table></div><button class="gold-ledger-ok" data-action="gold-ledger-open">OK</button></section></div>`;
}

function selectedGoldDepositParty() {
  return goldDepositLedgerParties(false).find((party) => party.id === selectedGoldDepositLedgerParty || party.name === selectedGoldDepositLedgerParty) || null;
}

function goldDepositRecordMatchesParty(record, party) {
  if (!party) return false;
  const recordId = record.partyId || record.customerId || record.accountId || "";
  return (recordId && recordId === party.id) || String(record.partyName || "").trim().toLowerCase() === party.name.trim().toLowerCase();
}

function goldDepositWeightLedgerData() {
  const party = selectedGoldDepositParty(), from = toDateInputValue(goldDepositLedgerOptions.from), to = toDateInputValue(goldDepositLedgerOptions.to);
  const movements = [
    ...reportRecords("goldDeposits").filter((record) => goldDepositRecordMatchesParty(record, party)).map((record) => ({ record, type: "Deposit", sortDate: toDateInputValue(record.date), weight: goldDepositFinancials(record).totalWeight })),
    ...reportRecords("goldWithdrawals").filter((record) => goldDepositRecordMatchesParty(record, party)).map((record) => ({ record, type: "Withdrawal", sortDate: toDateInputValue(record.date), weight: goldDepositFinancials(record).totalWeight }))
  ].sort((a, b) => a.sortDate.localeCompare(b.sortDate) || String(a.record.entryNo).localeCompare(String(b.record.entryNo)));
  let balance = Number(party?.openingWeight || 0);
  movements.filter((movement) => movement.sortDate < from).forEach((movement) => { balance += movement.type === "Deposit" ? movement.weight : -movement.weight; });
  const opening = balance, rows = [];
  movements.filter((movement) => movement.sortDate >= from && movement.sortDate <= to).forEach((movement, index) => { balance += movement.type === "Deposit" ? movement.weight : -movement.weight; rows.push({ slNo: index + 2, entryNo: movement.record.entryNo || "", date: displaySalesDate(movement.record.date), remarks: movement.record.remarks || movement.type, deposit: movement.type === "Deposit" ? movement.weight : "", withdraw: movement.type === "Withdrawal" ? movement.weight : "", balance }); });
  const openingDateValue = new Date(`${from}T00:00:00`); openingDateValue.setDate(openingDateValue.getDate() - 1);
  rows.unshift({ slNo: 1, entryNo: "0", date: openingDateValue.toLocaleDateString("en-GB"), remarks: "Opening", deposit: "", withdraw: "", balance: opening });
  return { party, rows, opening, closing: balance };
}

function goldDepositWeightLedgerScreen() {
  const report = goldDepositWeightLedgerData(), weight = (key, label, total = false) => ({ key, label, numeric: true, total, format: (value) => value === "" ? "" : numberValue(value, 3) });
  const columns = [{ key: "slNo", label: "Slno" }, { key: "entryNo", label: "EntryNo" }, { key: "date", label: "Date" }, { key: "remarks", label: "Remarks" }, weight("deposit", "Deposit", true), weight("withdraw", "WithDraw", true), weight("balance", "Balance")];
  const totals = salesTotalsForColumns(report.rows, columns);
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report gold-deposit-weight-ledger">${goldDepositLedgerToolbar()}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>***MT GOLD LAND***</h4><h2>Deposit Weight Ledger</h2><p>${escapeHtml(report.party?.id || "")}/${escapeHtml(report.party?.name || "")} From ${escapeHtml(displaySalesDate(goldDepositLedgerOptions.from))} To ${escapeHtml(displaySalesDate(goldDepositLedgerOptions.to))}</p></header>${salesReportTable(columns, report.rows, "gold-deposit-weight-ledger-grid", totals)}</section></div>`;
}

function goldDepositLedgerToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "gold-ledger-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "gold-ledger-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label></div>`;
}

function goldDepositSummaryReportData() {
  const to = toDateInputValue(goldDepositLedgerOptions.to);
  const rows = goldDepositLedgerParties(false).map((party) => {
    const deposits = reportRecords("goldDeposits").filter((record) => goldDepositRecordMatchesParty(record, party) && toDateInputValue(record.date) <= to).reduce((sum, record) => sum + goldDepositFinancials(record).totalWeight, 0);
    const withdrawals = reportRecords("goldWithdrawals").filter((record) => goldDepositRecordMatchesParty(record, party) && toDateInputValue(record.date) <= to).reduce((sum, record) => sum + goldDepositFinancials(record).totalWeight, 0);
    const net = Number(party.openingWeight || 0) + deposits - withdrawals;
    return { accountId: party.id, partyName: party.name, net, party, deposits, withdrawals };
  }).filter((row) => Math.abs(row.net) > 0.0000001 || row.deposits > 0 || row.withdrawals > 0 || Math.abs(row.party.openingWeight) > 0.0000001);
  return { rows, totalNet: sumField(rows, "net") };
}

function goldDepositSummaryReportScreen() {
  const report = goldDepositSummaryReportData();
  const columns = [{ key: "accountId", label: "AccID" }, { key: "partyName", label: "PartyName" }, { key: "net", label: "Net", numeric: true, total: true, format: (value) => numberValue(value, 3) }];
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report gold-deposit-summary-report">${goldDepositSummaryToolbar()}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>***MT GOLD LAND***</h4><h2>Deposit Summary</h2><p>From ${escapeHtml(displaySalesDate(goldDepositLedgerOptions.from))} To ${escapeHtml(displaySalesDate(goldDepositLedgerOptions.to))}</p></header>${salesReportTable(columns, report.rows, "gold-deposit-summary-grid", { net: report.totalNet })}</section></div>`;
}

function goldDepositSummaryToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "gold-summary-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "gold-summary-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label>${goldDepositLedgerOptions.dateOpen ? `<div class="sales-date-popup"><label>From<input type="date" data-gold-ledger-field="from" value="${toDateInputValue(goldDepositLedgerOptions.from)}" /></label><label>To<input type="date" data-gold-ledger-field="to" value="${toDateInputValue(goldDepositLedgerOptions.to)}" /></label><button data-action="gold-summary-date-set">Apply</button></div>` : ""}</div>`;
}

function goldDepositTransactionRows() {
  const from = toDateInputValue(goldDepositLedgerOptions.from), to = toDateInputValue(goldDepositLedgerOptions.to), parties = goldDepositLedgerParties(false);
  const movements = [
    ...reportRecords("goldDeposits").flatMap((record) => (record.lines || []).filter((line) => line.active !== false).map((line, index) => ({ record, line: normalizeGoldDepositLine(line), lineIndex: index, transType: "Issued", sign: 1, sortDate: toDateInputValue(record.date), storage: "goldDeposits", view: "Gold Deposit" }))),
    ...reportRecords("goldWithdrawals").flatMap((record) => (record.lines || []).filter((line) => line.active !== false).map((line, index) => ({ record, line: normalizeGoldDepositLine(line), lineIndex: index, transType: "Redeemed", sign: -1, sortDate: toDateInputValue(record.date), storage: "goldWithdrawals", view: "Gold Withdrawal" })))
  ].filter((movement) => movement.sortDate <= to).sort((a, b) => a.sortDate.localeCompare(b.sortDate) || String(a.record.entryNo).localeCompare(String(b.record.entryNo)) || a.lineIndex - b.lineIndex);
  const balances = new Map();
  const partyFor = (record) => parties.find((party) => goldDepositRecordMatchesParty(record, party)) || { id: record.partyId || "", name: record.partyName || "", openingWeight: 0, openingAmount: 0 };
  const rows = [];
  movements.forEach((movement) => {
    const party = partyFor(movement.record), key = party.id || party.name.toLowerCase();
    if (!balances.has(key)) balances.set(key, { weight: Number(party.openingWeight || 0), amount: Number(party.openingAmount || 0) });
    const balance = balances.get(key);
    balance.weight += movement.sign * Number(movement.line.partyWeight || 0);
    balance.amount += movement.sign * Number(movement.line.amount || 0);
    if (movement.sortDate < from || (goldDepositTransactionFilter !== "All" && movement.transType !== goldDepositTransactionFilter)) return;
    rows.push({ transType: movement.transType, entryNo: movement.record.entryNo || "", entryDate: displaySalesDate(movement.record.date), partyId: party.id || "", partyName: party.name || movement.record.partyName || "", itemId: movement.line.itemId || "", itemName: movement.line.itemName || "", gross: movement.line.gross, stone: movement.line.stone, mudless: movement.line.mudless, net: movement.line.net, touch: movement.line.touch, rate: movement.line.rate, amount: movement.line.amount, balanceWeight: balance.weight, balanceAmount: balance.amount, dueDate: displaySalesDate(movement.record.dueDate || ""), remarks: movement.record.remarks || "", salesman: movement.record.preparedBy || "", sourceBillId: movement.record.id, sourceEntryNo: movement.record.entryNo, sourceBillNo: movement.record.refNo, sourceSection: "gold-deposit", drillTarget: "gold-deposit-entry", drillStorage: movement.storage, drillView: movement.view });
  });
  return rows;
}

function goldDepositTransactionsReportConfig() {
  const rows = goldDepositTransactionRows(), weight = (key, label, total = true) => ({ key, label, numeric: true, total, format: (value) => numberValue(value, 3) }), moneyColumn = (key, label, total = true) => ({ key, label, numeric: true, total, format: (value) => numberValue(value, 2) });
  const columns = [{ key: "transType", label: "TransType" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "EntryDate" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "Party Name" }, { key: "itemId", label: "ItemID" }, { key: "itemName", label: "item_Name" }, weight("gross", "Gross"), weight("stone", "Stone"), weight("mudless", "Mudless"), weight("net", "Net"), { key: "touch", label: "Touch", numeric: true, format: (value) => numberValue(value, 2) }, moneyColumn("rate", "Rate", false), moneyColumn("amount", "Amount"), weight("balanceWeight", "Bal_Weight", false), moneyColumn("balanceAmount", "Bal_Amount", false), { key: "dueDate", label: "DueDate" }, { key: "remarks", label: "Remarks" }, { key: "salesman", label: "SaleMan" }];
  return { columns, rows, gridClass: "gold-deposit-transactions-grid", totals: salesTotalsForColumns(rows, columns) };
}

function goldDepositTransactionsReportScreen() {
  const config = goldDepositTransactionsReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report gold-deposit-transactions-report">${goldDepositTransactionsToolbar()}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4></header>${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function goldDepositTransactionsToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "gold-summary-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "gold-summary-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar gold-deposit-transactions-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><select data-gold-transaction-filter>${["All", "Issued", "Redeemed"].map((option) => `<option ${option === goldDepositTransactionFilter ? "selected" : ""}>${option}</option>`).join("")}</select>${goldDepositLedgerOptions.dateOpen ? `<div class="sales-date-popup"><label>From<input type="date" data-gold-ledger-field="from" value="${toDateInputValue(goldDepositLedgerOptions.from)}" /></label><label>To<input type="date" data-gold-ledger-field="to" value="${toDateInputValue(goldDepositLedgerOptions.to)}" /></label><button data-action="gold-summary-date-set">Apply</button></div>` : ""}</div>`;
}

function orderDueReportConfig() {
  const dueDate = toDateInputValue(orderDueOptions.date), rows = [];
  reportRecords("salesOrders").filter((order) => salesOrderRecordStatus(order) === "Pending" && toDateInputValue(order.dueDate || order.deliveryDate || order.date) === dueDate).forEach((order) => {
    const lines = (order.sections?.sales || []).map((line) => normalizeBillLine(line, 0, order, "order"));
    const advance = orderAdvanceSummary(order, {}, "none").netAdvance;
    (lines.length ? lines : [normalizeBillLine(order.line || {}, 0, order, "order")]).forEach((line, index) => rows.push({ orderNo: order.entryNo || "", refNo: order.refNo || "", dueDate: displaySalesDate(order.dueDate || order.deliveryDate || order.date), partyName: order.customer || order.partyName || "", address: order.address || "", phone: order.phone || order.customerMobile || "", salesman: order.staffName || order.preparedBy || "", advance: index === 0 ? advance : 0, itemName: line.itemName || line.item || "", qty: Number(line.qty || 0), gross: Number(line.gross || 0), model: line.model || "", length: line.length || "", breadth: line.breadth || "", sourceBillId: order.id, sourceEntryNo: order.entryNo, sourceBillNo: order.billNo || order.refNo, sourceSection: "sales-order", drillTarget: "sales-order", drillStorage: "salesOrders", drillView: "Sales Order" }));
  });
  const columns = [{ key: "orderNo", label: "OrderNo" }, { key: "refNo", label: "RefNo" }, { key: "dueDate", label: "dueDate" }, { key: "partyName", label: "PartyName" }, { key: "address", label: "address" }, { key: "phone", label: "phone" }, { key: "salesman", label: "Salesman" }, { key: "advance", label: "Advance", numeric: true, total: true, format: (value) => numberValue(value, 3) }, { key: "itemName", label: "ItemName" }, { key: "qty", label: "Qty", numeric: true, total: true, format: (value) => numberValue(value, 0) }, { key: "gross", label: "Gross", numeric: true, total: true, format: (value) => numberValue(value, 3) }, { key: "model", label: "Model" }, { key: "length", label: "Lenght" }, { key: "breadth", label: "bredth" }];
  return { columns, rows, gridClass: "order-due-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function orderDueReportScreen() {
  const config = orderDueReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report order-due-report">${orderDueReportToolbar()}${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function orderDueReportToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "order-due-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "order-due-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar order-due-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="order-due-startup"><input type="checkbox" data-order-due-startup ${orderDueOptions.showAtStartup ? "checked" : ""}/> Show at Startup</label>${orderDueOptions.dateOpen ? `<div class="sales-date-popup"><label>Due date<input type="date" data-order-due-date value="${toDateInputValue(orderDueOptions.date)}" /></label><button data-action="order-due-date-set">Apply</button></div>` : ""}</div>`;
}

function collectionDueReceiptsForBill(bill, asOf = "") {
  const references = new Set([bill.id, bill.entryNo, bill.refNo, bill.billNo].filter(Boolean).map(String));
  let received = 0, adjustments = 0;
  reportRecords("billwiseCollections").filter((record) => financialRecordIsPosted(record) &&
    (!sharedWorkspace || !asOf || toDateInputValue(record.date) <= asOf)).forEach((record) => (record.lines || []).forEach((line) => {
    if (!references.has(String(line.invoiceNo || ""))) return;
    received += Number(line.received || 0);
    adjustments += Number(line.discount || 0) + Number(line.oldCreditNote || 0);
  }));
  return { received, adjustments };
}

function dueDaysBetween(dueDate, asOfDate) {
  const due = new Date(`${toDateInputValue(dueDate)}T00:00:00`), asOf = new Date(`${toDateInputValue(asOfDate)}T00:00:00`);
  return Number.isNaN(due.getTime()) || Number.isNaN(asOf.getTime()) ? 0 : Math.max(0, Math.floor((asOf - due) / 86400000));
}

function collectionDueReportConfig() {
  const asOf = toDateInputValue(collectionDueOptions.date);
  const rows = reportRecords("bills").filter((bill) => !/purchase|return/i.test(String(bill.type || "")) && toDateInputValue(bill.dueDate || bill.date) <= asOf).map((bill) => {
    const financials = billFinancials(bill), breakup = normalizePaymentBreakup(bill.paymentBreakup), explicitPayment = breakup.cash + breakup.gpay + breakup.card + breakup.bank + breakup.other;
    const initialReceived = explicitPayment > 0 ? explicitPayment : Number(bill.paid || bill.totals?.cashReceived || 0), receipt = collectionDueReceiptsForBill(bill, asOf);
    const baseAdjustments = Number(financials.totalAdjustments || 0), invoiceTotal = Number(financials.invoiceTotal || 0) + baseAdjustments, totalReceived = initialReceived + receipt.received, adjustments = baseAdjustments + receipt.adjustments, balance = Math.max(0, invoiceTotal - totalReceived - adjustments);
    return { entryNo: bill.entryNo || "", entryDate: displaySalesDate(bill.date), partyId: bill.customerId || bill.customerCode || "", partyName: bill.customer || bill.partyName || "", phone: bill.phone || bill.customerMobile || "", salesman: bill.staffName || bill.preparedBy || "", agentName: bill.customerAgent || bill.agentName || "", invoiceTotal, totalReceived, adjustments, balance, dueDate: displaySalesDate(bill.dueDate || bill.date), dueDays: dueDaysBetween(bill.dueDate || bill.date, collectionDueOptions.date), sourceBillId: bill.id, sourceEntryNo: bill.entryNo, sourceBillNo: bill.billNo || bill.refNo, sourceSection: "sales", drillStorage: "bills", drillView: "Sales Invoice" };
  }).filter((row) => collectionDueOptions.withZero || row.balance > 0.000001).sort((a, b) => b.dueDays - a.dueDays || toDateInputValue(a.dueDate).localeCompare(toDateInputValue(b.dueDate)) || String(a.entryNo).localeCompare(String(b.entryNo)));
  const moneyColumn = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) });
  const columns = [{ key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "EntryDate" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" }, { key: "phone", label: "Phone" }, { key: "salesman", label: "SalesMen" }, { key: "agentName", label: "AgentName" }, moneyColumn("invoiceTotal", "InvoiceTotal"), moneyColumn("totalReceived", "TotalReceived"), moneyColumn("adjustments", "Adjustments"), moneyColumn("balance", "Balance"), { key: "dueDate", label: "DueDate" }, { key: "dueDays", label: "DueDays", numeric: true, format: (value) => numberValue(value, 0) }];
  return { columns, rows, gridClass: "collection-due-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function collectionDueReportScreen() {
  const config = collectionDueReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report collection-due-report">${collectionDueReportToolbar()}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>Due Report</h2></header>${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function collectionDueReportToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "collection-due-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "collection-due-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar collection-due-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label><input type="checkbox" data-collection-due-startup ${collectionDueOptions.showAtStartup ? "checked" : ""}/> Show at Startup</label><label><input type="checkbox" data-collection-due-zero ${collectionDueOptions.withZero ? "checked" : ""}/> With 0</label>${collectionDueOptions.dateOpen ? `<div class="sales-date-popup"><label>As of<input type="date" data-collection-due-date value="${toDateInputValue(collectionDueOptions.date)}" /></label><button data-action="collection-due-date-set">Apply</button></div>` : ""}</div>`;
}

function paymentDuePaymentsForBill(bill, asOf = "") {
  const references = new Set([bill.id, bill.entryNo, bill.refNo, bill.billNo, bill.invoiceNo].filter(Boolean).map(String));
  let paid = 0, adjustments = 0;
  reportRecords("billwisePayments").filter((record) => financialRecordIsPosted(record) &&
    (!sharedWorkspace || !asOf || toDateInputValue(record.date) <= asOf)).forEach((record) => (record.lines || []).forEach((line) => {
    if (!references.has(String(line.invoiceNo || ""))) return;
    paid += Number(line.paid || 0);
    adjustments += Number(line.dnd || 0) + Number(line.discount || 0);
  }));
  return { paid, adjustments };
}

function paymentDuePurchaseSources() {
  const sources = reportRecords("bills").filter((bill) => /purchase/i.test(bill.type) && (!sharedWorkspace || !/return/i.test(bill.type))).map((bill) => ({ bill, storage: "bills", view: "Purchase Invoice" }));
  [[reportRecords("directPurchases"), "directPurchases", "Direct Purchase"], [reportRecords("diamondPurchases"), "diamondPurchases", "Diamond Purchase"], [reportRecords("dmdStonePurchases"), "dmdStonePurchases", "DMD Stone Purchase"]].forEach(([records, storage, view]) => records.forEach((bill) => sources.push({ bill, storage, view })));
  return sources;
}

function paymentDueReportConfig() {
  const asOf = toDateInputValue(paymentDueOptions.date);
  const rows = paymentDuePurchaseSources().map(({ bill, storage, view }) => {
    const purchase = purchaseReportBillRow(bill, storage, view), payment = paymentDuePaymentsForBill(bill, asOf), dueDate = bill.dueDate || bill.paymentDueDate || bill.date || bill.invoiceDate;
    const invoiceDiscount = Number(purchase.discount || 0), invoiceTotal = Number(purchase.invoiceTotal || 0) + invoiceDiscount, totalReceived = Number(purchase.cashPaid || 0) + payment.paid, adjustments = invoiceDiscount + payment.adjustments, balance = Math.max(0, invoiceTotal - totalReceived - adjustments);
    return { entryNo: purchase.entryNo, entryDate: purchase.entryDate, dueDate: displaySalesDate(dueDate), partyName: purchase.partyName, invoiceTotal, totalReceived, adjustments, balance, dueDays: dueDaysBetween(dueDate, paymentDueOptions.date), sourceBillId: bill.id, sourceEntryNo: bill.entryNo || bill.invoiceNo, sourceBillNo: bill.billNo || bill.invoiceNo || bill.refNo, sourceSection: "exchange", drillTarget: "purchase", drillStorage: storage, drillView: view, sortDueDate: toDateInputValue(dueDate) };
  }).filter((row) => row.sortDueDate <= asOf && row.balance > 0.000001).sort((a, b) => b.dueDays - a.dueDays || a.sortDueDate.localeCompare(b.sortDueDate) || String(a.entryNo).localeCompare(String(b.entryNo)));
  const moneyColumn = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) });
  const columns = [{ key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "EntryDate" }, { key: "dueDate", label: "DueDate" }, { key: "partyName", label: "PartyName" }, moneyColumn("invoiceTotal", "InvoiceTotal"), moneyColumn("totalReceived", "TotalReceived"), moneyColumn("adjustments", "Adjustments"), moneyColumn("balance", "Balance")];
  return { columns, rows, gridClass: "payment-due-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function paymentDueReportScreen() {
  const config = paymentDueReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report payment-due-report">${paymentDueReportToolbar()}${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function paymentDueReportToolbar() {
  const tools = [["SHOW", "noop"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "payment-due-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "payment-due-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar payment-due-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label><input type="checkbox" data-payment-due-startup ${paymentDueOptions.showAtStartup ? "checked" : ""}/> Show at Startup</label>${paymentDueOptions.dateOpen ? `<div class="sales-date-popup"><label>As of<input type="date" data-payment-due-date value="${toDateInputValue(paymentDueOptions.date)}" /></label><button data-action="payment-due-date-set">Apply</button></div>` : ""}</div>`;
}

const DAY_END_CATEGORIES = ["Diamond", "Gold", "Other", "Pure Gold", "Silver"];

function dayEndCategory(item = {}) {
  const text = `${item.category || item.itemType || ""} ${item.itemName || item.name || item.item || ""} ${item.description || ""}`.toLowerCase();
  if (/diamond|dmd/.test(text) || Number(item.dmdAmount || item.diamondAmount || item.dmdWgt || 0) > 0) return "Diamond";
  if (/silver/.test(text)) return "Silver";
  if (/pure|24k|999/.test(text)) return "Pure Gold";
  if (/other|copper|old gold|stone/.test(text)) return "Other";
  return "Gold";
}

function dayEndSelected(category) { return dayEndSummaryOptions.categories.includes(category); }

function dayEndSalesRows() {
  const grouped = new Map(DAY_END_CATEGORIES.map((category) => [category, { category, gross: 0, stone: 0, net: 0, mc: 0, tax: 0, discount: 0, amount: 0 }]));
  reportRecords("bills").filter((bill) => !/purchase|return|order/i.test(String(bill.type || "")) && isDateWithinPeriod(bill.date, dayEndSummaryOptions.from, dayEndSummaryOptions.to)).forEach((bill) => (bill.sections?.sales || [bill.line].filter(Boolean)).forEach((source) => {
    const line = normalizeBillLine(source, source.amount || 0, bill, "sales"), row = grouped.get(dayEndCategory(line));
    row.gross += line.gross; row.stone += line.stone; row.net += line.net; row.mc += Number(line.totalMc || line.makingCharge || 0); row.tax += Number(line.tax || 0); row.discount += Number(line.discount || 0); row.amount += Number(line.itemTotal || line.amount || 0);
  }));
  return [...grouped.values()].filter((row) => dayEndSelected(row.category));
}

function dayEndStockRows() {
  const grouped = new Map(DAY_END_CATEGORIES.map((category) => [category, { category, openingWeight: 0, openingStone: 0, openingNet: 0, closingWeight: 0, closingStone: 0, closingNet: 0, dayLess: 0, countCarat: 0 }]));
  const stock = sharedWorkspace && sharedReportScope() === "operations"
    ? sharedStockReportBalances(dayEndSummaryOptions.from, dayEndSummaryOptions.to).map(({ tag, opening, closing }) =>
      ({ ...tag, openingGross: opening.gross, openingStone: opening.stone, openingNet: opening.gross - opening.stone,
        closingGross: closing.gross, closingStone: closing.stone, closingNet: closing.gross - closing.stone,
        countCarat: closing.carats || closing.qty, qty: closing.qty }))
    : reportRecords("stock");
  stock.forEach((item) => {
    const row = grouped.get(dayEndCategory(item)); if (!row) return;
    const openingWeight = Number(item.openingGross ?? item.opening ?? item.gross ?? 0), openingStone = Number(item.openingStone ?? item.stone ?? 0), openingNet = Number(item.openingNet ?? Math.max(0, openingWeight - openingStone));
    const closingWeight = Number(item.closingGross ?? item.gross ?? item.closing ?? 0), closingStone = Number(item.closingStone ?? item.stone ?? 0), closingNet = Number(item.closingNet ?? item.closing ?? Math.max(0, closingWeight - closingStone));
    row.openingWeight += openingWeight; row.openingStone += openingStone; row.openingNet += openingNet; row.closingWeight += closingWeight; row.closingStone += closingStone; row.closingNet += closingNet; row.dayLess += Number(item.dayLess || 0); row.countCarat += Number(item.carat || item.dmdCarat || item.countCarat || item.qty || 0);
  });
  return [...grouped.values()].filter((row) => dayEndSelected(row.category)).map((row) => ({ ...row, openingLess: row.openingWeight - row.openingStone - row.openingNet, closingLess: row.closingWeight - row.closingStone - row.closingNet }));
}

function dayEndOperationalSummary() {
  const inRange = (record) => isDateWithinPeriod(record.date, dayEndSummaryOptions.from, dayEndSummaryOptions.to);
  const smithLines = reportRecords("smithWorkOrders").filter(inRange).flatMap((record) => (record.lines || []).map(normalizeSmithWorkLine));
  const refineryIssues = reportRecords("refineryIssues").filter(inRange).flatMap((record) => (record.lines || []).map(normalizeRefineryIssueLine));
  const refineryReturns = [...reportRecords("refineryReturns"), ...reportRecords("refineryFinalReturns")].filter(inRange).flatMap((record) => (record.lines || []).map(normalizeRefineryReturnLine));
  const transferLines = reportRecords("itemTransfers").filter(inRange).flatMap((record) => (record.lines || []).map(normalizeItemTransferLine));
  return {
    smith: { gross: sumField(smithLines, "gross"), stone: sumField(smithLines, "stone"), net: sumField(smithLines, "smWeight"), smithWeight: sumField(smithLines, "smWeight") },
    refinery: { issue: sumField(refineryIssues, "net") + sumField(refineryReturns, "issuedWeight"), returned: sumField(refineryReturns, "receivedWeight") },
    transfers: { incoming: sumField(transferLines.filter((line) => line.mode === "IN"), "net"), outgoing: sumField(transferLines.filter((line) => line.mode === "OUT"), "net") }
  };
}

function dayEndDiamondInfo() {
  const inRange = (record) => isDateWithinPeriod(record.date || record.invoiceDate, dayEndSummaryOptions.from, dayEndSummaryOptions.to), sum = (records, lines) => records.filter(inRange).reduce((total, record) => { const rows = lines(record); return { dmd: total.dmd + rows.reduce((value, line) => value + Number(line.dmdWgt || line.caratCent || line.diamondWeight || 0), 0), amount: total.amount + rows.reduce((value, line) => value + Number(line.dmdAmount || line.amount || 0), 0) }; }, { dmd: 0, amount: 0 });
  const purchases = sum([...reportRecords("diamondPurchases"), ...reportRecords("dmdStonePurchases")], (record) => [...(record.diamondLines || []), ...(record.lines || [])]);
  const purchaseReturns = sum(reportRecords("diamondPurchaseReturns"), (record) => [...(record.diamondLines || []), ...(record.lines || [])]);
  const sales = sum(reportRecords("bills").filter((bill) => !/purchase|return/i.test(String(bill.type || ""))), (record) => record.sections?.sales || []);
  const salesReturns = sum(reportRecords("bills").filter((bill) => /return/i.test(String(bill.type || "")) || (bill.sections?.return || []).length), (record) => record.sections?.return || []);
  return { purchaseReturn: { dmd: purchases.dmd - purchaseReturns.dmd, amount: purchases.amount - purchaseReturns.amount }, salesReturn: { dmd: sales.dmd - salesReturns.dmd, amount: sales.amount - salesReturns.amount } };
}

function dayEndSummaryData() {
  const sales = dayEndSalesRows(), stock = dayEndStockRows(), operations = dayEndOperationalSummary(), diamond = dayEndDiamondInfo();
  const closing = { gross: sumField(stock, "closingWeight"), stone: sumField(stock, "closingStone"), net: sumField(stock, "closingNet") };
  return { sales, stock, operations, diamond, closing };
}

function dayEndSummaryScreen() { return dayEndSummaryOptions.ready ? dayEndPrintableSummary() : dayEndSummaryDialog(); }

function dayEndSummaryDialog() {
  return `<div class="day-end-dialog-backdrop"><section class="day-end-dialog" role="dialog" aria-label="Day Summary"><header><span>Day Summary</span><button data-action="day-summary-close">×</button></header><div class="day-end-dialog-body"><label class="day-end-sales-only"><input type="checkbox" data-day-end-sales-only ${dayEndSummaryOptions.salesOnly ? "checked" : ""}/> Sales Only</label><div class="day-end-date-row"><strong>Date</strong><input type="date" data-day-end-date="from" value="${toDateInputValue(dayEndSummaryOptions.from)}"/><span>to</span><input type="date" data-day-end-date="to" value="${toDateInputValue(dayEndSummaryOptions.to)}"/></div><fieldset>${DAY_END_CATEGORIES.map((category) => `<label><input type="checkbox" data-day-end-category="${category}" ${dayEndSelected(category) ? "checked" : ""}/> ${category}</label>`).join("")}</fieldset></div><footer><button class="primary" data-action="day-summary-run">OK</button><button class="danger" data-action="day-summary-close">CLOSE</button></footer></section></div>`;
}

function dayEndPrintableSummary() {
  const data = dayEndSummaryData(), salesTotal = { category: "Total", gross: sumField(data.sales, "gross"), stone: sumField(data.sales, "stone"), net: sumField(data.sales, "net"), mc: sumField(data.sales, "mc"), tax: sumField(data.sales, "tax"), discount: sumField(data.sales, "discount"), amount: sumField(data.sales, "amount") };
  const stockTotal = { category: "Total", openingWeight: sumField(data.stock, "openingWeight"), openingStone: sumField(data.stock, "openingStone"), openingLess: sumField(data.stock, "openingLess"), openingNet: sumField(data.stock, "openingNet"), closingWeight: sumField(data.stock, "closingWeight"), closingStone: sumField(data.stock, "closingStone"), closingLess: sumField(data.stock, "closingLess"), closingNet: sumField(data.stock, "closingNet"), dayLess: sumField(data.stock, "dayLess"), countCarat: sumField(data.stock, "countCarat") };
  return `<div class="day-summary-preview"><div class="day-summary-preview-toolbar"><button data-action="day-summary-back">← Options</button><button class="primary" data-action="print-now">Print / Save PDF</button><button data-action="day-summary-close">Close</button></div><article class="day-summary-paper"><header><p>MT GOLD LAND</p><h1>Day Summary</h1><div>${displaySalesDate(dayEndSummaryOptions.from)} — ${displaySalesDate(dayEndSummaryOptions.to)}</div></header>${dayEndSalesTable([...data.sales, salesTotal])}${dayEndSummaryOptions.salesOnly ? "" : `${dayEndStockTable([...data.stock, stockTotal])}<div class="day-summary-two-col">${dayEndMetricPanel("Smith Transactions", [["Gross", data.operations.smith.gross], ["Stone", data.operations.smith.stone], ["Net", data.operations.smith.net], ["Smith Weight", data.operations.smith.smithWeight]])}${dayEndMetricPanel("Refinery Report", [["Issue Wgt", data.operations.refinery.issue], ["Return Wgt", data.operations.refinery.returned]])}</div><div class="day-summary-two-col">${dayEndMetricPanel("Item Transfer", [["Item IN (wgt)", data.operations.transfers.incoming], ["Item OUT (wgt)", data.operations.transfers.outgoing]])}${dayEndMetricPanel("Closing Stock", [["Gross", data.closing.gross], ["Stone", data.closing.stone], ["Net", data.closing.net]])}</div>${dayEndDiamondPanel(data.diamond)}`}</article></div>`;
}

function dayEndSalesTable(rows) { return `<section class="day-summary-section"><h2>Sales by Category</h2><table><thead><tr><th>Category</th><th>Gross wt</th><th>Stone wt</th><th>Net wt</th><th>MC</th><th>Tax</th><th>Disc</th><th>Amount</th></tr></thead><tbody>${rows.map((row) => `<tr class="${row.category === "Total" ? "total" : ""}"><td>${row.category}</td>${["gross", "stone", "net"].map((key) => `<td>${numberValue(row[key], 3)}</td>`).join("")}${["mc", "tax", "discount", "amount"].map((key) => `<td>${numberValue(row[key], 2)}</td>`).join("")}</tr>`).join("")}</tbody></table></section>`; }
function dayEndStockTable(rows) { return `<section class="day-summary-section"><h2>Stock Movement</h2><table><thead><tr><th rowspan="2">Category</th><th colspan="4">Opening</th><th colspan="6">Closing</th></tr><tr><th>Weight</th><th>Stone</th><th>OP Less</th><th>Net</th><th>Weight</th><th>Stone</th><th>Total Less</th><th>Net</th><th>Day Less</th><th>Cnt/Crt</th></tr></thead><tbody>${rows.map((row) => `<tr class="${row.category === "Total" ? "total" : ""}"><td>${row.category}</td>${["openingWeight", "openingStone", "openingLess", "openingNet", "closingWeight", "closingStone", "closingLess", "closingNet", "dayLess", "countCarat"].map((key) => `<td>${numberValue(row[key], 3)}</td>`).join("")}</tr>`).join("")}</tbody></table></section>`; }
function dayEndMetricPanel(title, metrics) { return `<section class="day-summary-metric"><h2>${title}</h2><div>${metrics.map(([label, value]) => `<span>${label}<strong>${numberValue(value, 3)}</strong></span>`).join("")}</div></section>`; }
function dayEndDiamondPanel(data) { return `<section class="day-summary-section day-summary-diamond"><h2>Diamond Information</h2><table><thead><tr><th></th><th>DMD</th><th>Amount</th></tr></thead><tbody><tr><td>Purchase / Return</td><td>${numberValue(data.purchaseReturn.dmd, 3)}</td><td>${numberValue(data.purchaseReturn.amount, 2)}</td></tr><tr><td>Sales / Purchase Return</td><td>${numberValue(data.salesReturn.dmd, 3)}</td><td>${numberValue(data.salesReturn.amount, 2)}</td></tr></tbody></table></section>`; }

function dayEndBookScreen() { return dayEndBookOptions.ready ? dayEndBookReport() : dayEndBookDialog(); }

function dayEndBookDialog() {
  const centers = [...new Set(["cost1", ...miscOptions("costCenters", []).filter(Boolean)])];
  const accounts = [...new Set(["Cash in Hand", ...(state.accountMasters || []).filter((row) => /cash|bank/i.test(`${row.subSchedule || ""} ${row.accountName || ""}`)).map((row) => row.accountName), ...(state.accounts || []).filter((row) => /cash|bank/i.test(row.ledger || "")).map((row) => row.ledger)])];
  const options = (values, selected) => values.map((value) => `<option ${value === selected ? "selected" : ""}>${escapeHtml(value)}</option>`).join("");
  return `<div class="day-end-dialog-backdrop"><section class="day-book-dialog" role="dialog" aria-label="Day Book filters"><header><span>Day Book</span><button data-action="day-book-close">×</button></header><div class="day-book-dialog-body"><label><span>Date From</span><input type="date" data-day-book-field="from" value="${toDateInputValue(dayEndBookOptions.from)}"/></label><label><span>Date To</span><input type="date" data-day-book-field="to" value="${toDateInputValue(dayEndBookOptions.to)}"/></label><label><span>Cost Center</span><select data-day-book-field="costCenter">${options(centers, dayEndBookOptions.costCenter)}</select></label><label><span>Cash Account</span><select data-day-book-field="cashAccount">${options(accounts, dayEndBookOptions.cashAccount)}</select></label></div><footer><button data-action="day-book-fin">Fin</button><button data-action="day-book-today">Today</button><button class="primary" data-action="day-book-run">OK</button><button class="danger" data-action="day-book-close">Close</button></footer></section></div>`;
}

function dayEndBookData() {
  const from = toDateInputValue(dayEndBookOptions.from), to = toDateInputValue(dayEndBookOptions.to);
  const source = dayBookPostingRows().filter((row) => row.sortDate >= from && row.sortDate <= to &&
    (!row.costCenter || row.costCenter === dayEndBookOptions.costCenter) &&
    (!sharedWorkspace || row.account === dayEndBookOptions.cashAccount));
  const debits = source.filter((row) => row.debit || row.drWeight), credits = source.filter((row) => row.credit || row.crWeight), length = Math.max(debits.length, credits.length);
  const rows = Array.from({ length }, (_, index) => ({ debit: debits[index] || null, credit: credits[index] || null }));
  return { rows, totalDebit: sumField(debits, "debit"), totalDrWeight: sumField(debits, "drWeight"), totalCredit: sumField(credits, "credit"), totalCrWeight: sumField(credits, "crWeight") };
}

function dayEndBookReport() {
  const report = dayEndBookData(), cell = (row, key, decimals = 2) => row && Number(row[key] || 0) ? numberValue(row[key], decimals) : "";
  return `<div class="day-book-preview"><div class="day-summary-preview-toolbar"><button data-action="day-book-back">← Options</button><button class="primary" data-action="print-now">Print / Save PDF</button><button data-action="day-book-close">Close</button></div><article class="day-book-paper"><header><h2>MT GOLD LAND</h2><p>M.T. PLAZA, OOTY ROAD</p><h1>Day Book · Weight &amp; Cash</h1><div>${displaySalesDate(dayEndBookOptions.from)} — ${displaySalesDate(dayEndBookOptions.to)}</div><small>Cost Center: ${escapeHtml(dayEndBookOptions.costCenter)} &nbsp; · &nbsp; Cash Account: ${escapeHtml(dayEndBookOptions.cashAccount)}</small></header><table><thead><tr><th>Description</th><th>Debit</th><th>Dr-Weight</th><th>Description</th><th>Credit</th><th>Cr-Weight</th></tr></thead><tbody>${report.rows.length ? report.rows.map(({ debit, credit }) => `<tr><td>${debit ? `${escapeHtml(debit.date)} / ${escapeHtml(debit.particular)}` : ""}</td><td class="num">${cell(debit, "debit")}</td><td class="num">${cell(debit, "drWeight", 3)}</td><td>${credit ? `${escapeHtml(credit.date)} / ${escapeHtml(credit.particular)}` : ""}</td><td class="num">${cell(credit, "credit")}</td><td class="num">${cell(credit, "crWeight", 3)}</td></tr>`).join("") : `<tr><td colspan="6" class="empty">No posted transactions in this period.</td></tr>`}</tbody><tfoot><tr><td>Total</td><td class="num">${numberValue(report.totalDebit, 2)}</td><td class="num">${numberValue(report.totalDrWeight, 3)}</td><td>Total</td><td class="num">${numberValue(report.totalCredit, 2)}</td><td class="num">${numberValue(report.totalCrWeight, 3)}</td></tr></tfoot></table></article></div>`;
}

const TAX_REPORT_TYPES = ["Sales With HSN Summary", "Sales With HSN Summary By Category", "Smith Report", "Purchase Summary", "Sales", "Sales Return", "Purchase", "Purchase Return", "Sales With Exchange", "Exchange Report", "Sales Invoice Wise"];
const BILL_REPORT_TYPES = ["Customer Receivable", "AgentWise Customer Receivable Summary", "Agent wise Customer Receivable", "Order Balance"];

function taxReportSalesLine(source, index, bill, section) {
  const line = normalizeBillLine(source, index, bill, section);
  if (!sharedWorkspace || sharedReportScope() !== "operations") return line;
  return { ...line, goldAmount: source.metalValue, totalMc: source.makingCharge,
    taxPercent: source.taxPct, taxAmount: source.tax,
    taxableAmount: Number.isFinite(source.taxPct) && source.taxPct > 0 && Number.isFinite(source.tax)
      ? source.tax * 100 / source.taxPct : undefined };
}

function taxSalesHsnRows(includeCategory = false) {
  return reportRecords("bills").filter((bill) => !/purchase|return|order/i.test(String(bill.type || "")) && isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to)).flatMap((bill) => {
    const lines = (bill.sections?.sales || bill.lines || [bill.line].filter(Boolean)).map((source, index) => { const line = taxReportSalesLine(source, index, bill, "sales"); return { ...line, hsnCode: source.hsnCode || source.hsn || line.hsnCode || line.hsn }; });
    const grouped = new Map();
    lines.forEach((line) => {
      const hsnCode = String(line.hsnCode || line.hsn || bill.hsnCode || "7113"), itemCategory = dayEndCategory(line), groupKey = includeCategory ? `${itemCategory}\u0000${hsnCode}` : hsnCode, row = grouped.get(groupKey) || { itemCategory, hsnCode, gross: 0, amount: 0, dmdAmount: 0, makingCharge: 0, taxable: 0, gst: 0 };
      const gross = Number(line.gross || 0), net = Number(line.net ?? gross - Number(line.stone || 0)), metalAmount = Number(line.goldAmount ?? line.metalAmount ?? line.baseAmount ?? (net * Number(line.rate || 0))), dmdAmount = Number(line.dmdAmount ?? line.diamondAmount ?? line.diamondCharge ?? 0), makingCharge = Number(line.totalMc ?? line.makingCharge ?? line.mc ?? 0), taxable = Number(line.taxableAmount ?? (metalAmount + dmdAmount + makingCharge + Number(line.stoneCharge || 0))), rate = Number(line.taxPercent ?? line.gstPercent ?? bill.taxPercent ?? bill.gstPercent ?? 3), gst = Number(line.taxAmount ?? (taxable * rate / 100));
      row.gross += gross; row.amount += metalAmount; row.dmdAmount += dmdAmount; row.makingCharge += makingCharge; row.taxable += taxable; row.gst += gst;
      grouped.set(groupKey, row);
    });
    const groups = [...grouped.values()], billDiscount = Number(bill.discount ?? bill.totals?.flatDiscount ?? 0), taxableTotal = sumField(groups, "taxable");
    return groups.map((group) => {
      const discount = taxableTotal ? billDiscount * group.taxable / taxableTotal : 0, interstate = /igst|interstate/i.test(`${bill.taxMode || ""} ${bill.gstType || ""}`), igst = interstate ? group.gst : 0, cgst = interstate ? 0 : group.gst / 2, sgst = interstate ? 0 : group.gst / 2;
      return { date: displaySalesDate(bill.date), billNo: bill.billNo || bill.entryNo || bill.refNo || bill.id || "", customerName: bill.customer || bill.partyName || "", gstNo: bill.gstNo || bill.gstin || bill.customerGstNo || "", ...group, cgst, sgst, igst, discount, total: group.taxable + group.gst - discount };
    });
  });
}

function taxEntryRange(values) {
  const entries = values.map(String).filter(Boolean);
  return entries.length ? `${entries[0]}-${entries[entries.length - 1]}` : "";
}

function taxSmithReportRows() {
  const groups = new Map();
  reportRecords("smithWorkOrders").filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).forEach((record) => {
    (record.lines || []).map(normalizeSmithWorkLine).forEach((line) => {
      const date = displaySalesDate(record.date), hsnCode = String(line.hsnCode || line.hsn || record.hsnCode || ""), key = `${date}\u0000${hsnCode}`, row = groups.get(key) || { date, hsnCode, entries: [], netWeight: 0, amount: 0, taxAmount: 0 };
      const netWeight = Number(line.netWeight ?? line.net ?? (Number(line.gross || 0) - Number(line.stone || 0))), amount = Number(line.amount ?? line.cost ?? line.rowTotal ?? (netWeight * Number(line.rate24 || line.rate || 0))), taxAmount = Number(line.taxAmount ?? (amount * Number(line.taxPercent ?? record.taxPercent ?? 3) / 100));
      row.entries.push(record.entryNo || record.refNo || record.id || ""); row.netWeight += netWeight; row.amount += amount; row.taxAmount += taxAmount; groups.set(key, row);
    });
  });
  return [...groups.values()].map((row) => ({ ...row, entryNo: taxEntryRange(row.entries) }));
}

function taxPurchaseSummaryRows() {
  const groups = new Map(), sources = [...reportRecords("bills").filter((bill) => /purchase/i.test(String(bill.type || "")) && !/return/i.test(String(bill.type || ""))), ...reportRecords("directPurchases"), ...reportRecords("diamondPurchases"), ...reportRecords("dmdStonePurchases")];
  sources.filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).forEach((record) => {
    const date = displaySalesDate(record.date), row = groups.get(date) || { date, entries: [], netWeight: 0, amount: 0 }, lines = record.sections?.purchase || record.lines || [record.line].filter(Boolean);
    row.entries.push(record.entryNo || record.billNo || record.refNo || record.id || "");
    row.netWeight += lines.reduce((sum, line) => sum + Number(line.net ?? (Number(line.gross || 0) - Number(line.stone || 0))), 0);
    row.amount += Number(record.invoiceTotal ?? record.totalAmount ?? record.amount ?? record.totals?.invoiceTotal ?? lines.reduce((sum, line) => sum + Number(line.itemTotal || line.amount || 0), 0));
    groups.set(date, row);
  });
  return [...groups.values()].map((row) => ({ ...row, entryNo: taxEntryRange(row.entries) }));
}

function taxSalesDetailRows() {
  return reportRecords("bills").filter((bill) => !/purchase|return|order/i.test(String(bill.type || "")) && isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to)).flatMap((bill) => {
    const lines = (bill.sections?.sales || bill.lines || [bill.line].filter(Boolean)).map((line, index) => taxReportSalesLine(line, index, bill, "sales"));
    const prepared = lines.map((line) => {
      const grossWeight = Number(line.gross || 0), stoneWeight = Number(line.stone || 0), netWeight = Number(line.net ?? grossWeight - stoneWeight), rate = Number(line.rate || 0), amount = Number(line.goldAmount ?? line.metalAmount ?? line.baseAmount ?? netWeight * rate), makingCharge = Number(line.totalMc ?? line.makingCharge ?? line.mc ?? 0), dmdAmount = Number(line.dmdAmount ?? line.diamondAmount ?? line.diamondCharge ?? 0), taxable = Number(line.taxableAmount ?? amount + makingCharge + dmdAmount + Number(line.stoneCharge || 0)), taxPercent = Number(line.taxPercent ?? line.gstPercent ?? bill.taxPercent ?? bill.gstPercent ?? 3), taxAmount = Number(line.taxAmount ?? taxable * taxPercent / 100), interstate = /igst|interstate/i.test(`${bill.taxMode || ""} ${bill.gstType || ""}`);
      return { branchEntryNo: bill.entryNo || bill.billNo || bill.refNo || bill.id || "", date: displaySalesDate(bill.date), ornament: line.ornament === false ? "N" : "Y", itemCategory: dayEndCategory(line), partyName: bill.customer || bill.partyName || "", itemName: line.itemName || "", hsnCode: line.hsnCode || line.hsn || bill.hsnCode || "7113", rate, grossWeight, stoneWeight, netWeight, amount, makingCharge, dmdAmount, taxable, sgstPercent: interstate ? 0 : taxPercent / 2, sgstAmount: interstate ? 0 : taxAmount / 2, cgstPercent: interstate ? 0 : taxPercent / 2, cgstAmount: interstate ? 0 : taxAmount / 2, igstPercent: interstate ? taxPercent : 0, igstAmount: interstate ? taxAmount : 0, taxPercent, taxAmount };
    });
    const taxableTotal = sumField(prepared, "taxable"), billDiscount = Number(bill.discount ?? bill.totals?.flatDiscount ?? 0);
    return prepared.map((row) => { const discount = taxableTotal ? billDiscount * row.taxable / taxableTotal : 0; return { ...row, discount, netAmount: row.taxable + row.taxAmount - discount }; });
  });
}

function taxSalesReturnRows() {
  return reportRecords("bills").filter((bill) => isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to) &&
    (!sharedWorkspace || !/purchase/i.test(bill.type))).flatMap((bill) => {
    const sources = bill.sections?.return?.length ? bill.sections.return : /return/i.test(String(bill.type || "")) ? (bill.lines || [bill.line].filter(Boolean)) : [];
    return sources.map((source, index) => {
      const line = taxReportSalesLine(source, index, bill, "return"), grossWeight = Number(line.gross || 0), stoneWeight = Number(line.stone || 0), netWeight = Number(line.net ?? grossWeight - stoneWeight), rate = Number(line.rate || 0), amount = Number(line.goldAmount ?? line.metalAmount ?? line.baseAmount ?? netWeight * rate), stoneCharge = Number(line.stoneCharge || 0), makingCharge = Number(line.totalMc ?? line.makingCharge ?? line.mc ?? 0), taxableAmount = Number(line.taxableAmount ?? amount + stoneCharge + makingCharge + Number(line.dmdAmount ?? line.diamondAmount ?? 0)), taxPercent = Number(line.taxPercent ?? line.gstPercent ?? bill.taxPercent ?? bill.gstPercent ?? 3), gst = Number(line.taxAmount ?? taxableAmount * taxPercent / 100);
      return { billNo: bill.billNo || bill.entryNo || bill.refNo || bill.id || "", date: displaySalesDate(bill.date), ornament: line.ornament === false ? "N" : "Y", partyName: bill.customer || bill.partyName || "", itemName: line.itemName || "", rate, nos: Number(line.qty || line.nos || 0), grossWeight, stoneWeight, netWeight, amount, stoneCharge, makingCharge, taxableAmount, gst, total: taxableAmount + gst };
    });
  });
}

function taxPurchaseRows() {
  const sources = [...reportRecords("bills").filter((bill) => /purchase/i.test(String(bill.type || "")) && !/return/i.test(String(bill.type || ""))), ...reportRecords("directPurchases"), ...reportRecords("diamondPurchases"), ...reportRecords("dmdStonePurchases")];
  return sources.filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).map((record) => {
    const lines = record.sections?.purchase || record.lines || [record.line].filter(Boolean), totalWeight = lines.reduce((sum, line) => sum + Number(line.net ?? (Number(line.gross || 0) - Number(line.stone || 0))), 0), totals = record.totals || {}, addition = Number(totals.addition ?? record.addition ?? 0), discount = Number(totals.flatDiscount ?? record.discount ?? 0), roundOff = Number(totals.billAmountRoundOff ?? record.roundOff ?? 0), explicitTax = Number(record.taxAmount ?? totals.taxAmount ?? totals.gst ?? 0), baseTotal = Number(totals.salesTotal ?? record.subtotal ?? record.total ?? lines.reduce((sum, line) => sum + Number(line.itemTotal || line.amount || 0), 0)), netTotal = Number(record.invoiceTotal ?? record.totalAmount ?? record.amount ?? totals.invoiceTotal ?? (baseTotal + addition - discount + explicitTax + roundOff)), taxAmount = explicitTax || Math.max(0, netTotal - baseTotal - addition + discount - roundOff), interstate = /igst|interstate/i.test(`${record.taxMode || ""} ${record.gstType || ""}`);
    return { entryNo: record.entryNo || record.billNo || record.id || "", refNo: record.refNo || record.invoiceNo || "", entryDate: displaySalesDate(record.date), partyName: record.partyName || record.supplierName || record.customer || "", gstin: record.gstin || record.gstNo || record.supplierGstNo || "", totalWeight, total: baseTotal, addition, discount, taxAmount, sgst: interstate ? 0 : taxAmount / 2, cgst: interstate ? 0 : taxAmount / 2, roundOff, netTotal };
  });
}

function taxPurchaseReturnRows() {
  const sources = [...reportRecords("bills").filter((bill) => /purchase/i.test(String(bill.type || "")) && /return/i.test(String(bill.type || ""))), ...reportRecords("directPurchaseReturns"), ...reportRecords("diamondPurchaseReturns"), ...reportRecords("dmdReturns")];
  return sources.filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).map((record) => {
    const lines = record.sections?.return || record.lines || [record.line].filter(Boolean), totals = record.totals || {}, addition = Number(totals.addition ?? record.addition ?? 0), discount = Number(totals.flatDiscount ?? record.discount ?? 0), roundOff = Number(totals.billAmountRoundOff ?? record.roundOff ?? 0), explicitTax = Number(record.taxAmount ?? totals.taxAmount ?? totals.gst ?? 0), baseTotal = Number(totals.salesTotal ?? record.subtotal ?? record.total ?? lines.reduce((sum, line) => sum + Number(line.itemTotal || line.amount || 0), 0)), netTotal = Number(record.invoiceTotal ?? record.totalAmount ?? record.amount ?? totals.invoiceTotal ?? (baseTotal + addition - discount + explicitTax + roundOff)), taxAmount = explicitTax || Math.max(0, netTotal - baseTotal - addition + discount - roundOff), interstate = /igst|interstate/i.test(`${record.taxMode || ""} ${record.gstType || ""}`);
    return { entryNo: record.entryNo || record.billNo || record.id || "", refNo: record.refNo || record.invoiceNo || "", entryDate: displaySalesDate(record.date), partyName: record.partyName || record.supplierName || record.customer || "", gstin: record.gstin || record.gstNo || record.supplierGstNo || "", total: baseTotal, addition, discount, taxAmount, sgst: interstate ? 0 : taxAmount / 2, cgst: interstate ? 0 : taxAmount / 2, roundOff, netTotal };
  });
}

function taxSalesExchangeRows() {
  return reportRecords("bills").filter((bill) => !/purchase|return|order/i.test(String(bill.type || "")) && isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to)).map((bill) => {
    const financials = billFinancials(bill), totals = bill.totals || {}, salesLines = (bill.sections?.sales || bill.lines || [bill.line].filter(Boolean)).map((line, index) => normalizeBillLine(line, index, bill, "sales")), exchangeLines = (bill.sections?.exchange || []).map((line, index) => normalizeBillLine(line, index, bill, "exchange")), invoiceTotal = Number(totals.invoiceTotal ?? bill.invoiceTotal ?? bill.amount ?? financials.invoiceTotal ?? 0), gstAmount = Number(bill.taxAmount ?? totals.taxAmount ?? totals.gst ?? invoiceTotal * Number(bill.gstPercent || 0) / 100), discountAmount = Number(totals.flatDiscount ?? bill.discount ?? 0), exchangeAmount = Number(totals.exchangeTotal ?? bill.exchangeTotal ?? financials.exchangeTotal ?? sumField(exchangeLines, "itemTotal")), payment = bill.paymentBreakup || {}, bankAmount = Number(payment.bank || 0) + Number(payment.card || 0) + Number(payment.gpay || 0) + Number(payment.other || 0), roundOff = Number(totals.billAmountRoundOff ?? bill.roundOff ?? 0), billAmount = Number(bill.billAmount ?? totals.billAmount ?? totals.cashPaid ?? totals.cashReceived ?? (invoiceTotal - exchangeAmount - discountAmount + roundOff)), gstPercent = Number(bill.gstPercent || bill.taxPercent || (invoiceTotal ? gstAmount / Math.max(invoiceTotal - gstAmount, 1) * 100 : 0)), interstate = /igst|interstate/i.test(`${bill.taxMode || ""} ${bill.gstType || ""}`), totalNetWeight = sumField(salesLines, "net"), bankCardDetails = bill.bankCardDetails || payment.reference || bill.paymentReference || bill.cardType || "";
    return { entryNo: bill.entryNo || bill.billNo || bill.id || "", transactionDate: displaySalesDate(bill.date), partyName: bill.customer || bill.partyName || "", customerPhone: bill.phone || bill.mobile || "", invoiceTotal, gstAmount, discountAmount, exchangeAmount, bankAmount, roundOff, billAmount, gstPercent, sgst: interstate ? 0 : gstAmount / 2, cgst: interstate ? 0 : gstAmount / 2, totalNetWeight, bankCardDetails };
  });
}

function taxExchangeReportRows() {
  const rows = [];
  const append = (record, sources) => sources.forEach((source, index) => {
    const line = normalizeBillLine(source, index, record, "exchange"), netWeight = Number(line.net ?? (Number(line.gross || 0) - Number(line.stone || 0))), rate = Number(line.rate || record.rate || 0), amount = Number(line.itemTotal ?? line.amount ?? netWeight * rate);
    rows.push({ branchEntryNo: record.entryNo || record.billNo || record.refNo || record.id || "", transactionDate: displaySalesDate(record.date), itemName: line.itemName || "OLD GOLD", itemDescription: line.description || line.remarks || line.remark || "", netWeight, rate, amount });
  });
  reportRecords("bills").filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).forEach((record) => append(record, record.sections?.exchange || []));
  if (!sharedWorkspace) (state.exchanges || []).filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).forEach((record) => append(record, record.lines || [record.line].filter(Boolean)));
  return rows;
}

function taxSalesInvoiceWiseRows() {
  return reportRecords("bills").filter((bill) => !/purchase|return|order/i.test(String(bill.type || "")) && isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to)).flatMap((bill) => {
    const details = (bill.sections?.sales || bill.lines || [bill.line].filter(Boolean)).map((source, index) => {
      const line = taxReportSalesLine(source, index, bill, "sales"), grossWeight = Number(line.gross || 0), stoneWeight = Number(line.stone || 0), netWeight = Number(line.net ?? grossWeight - stoneWeight), amount = Number(line.goldAmount ?? line.metalAmount ?? line.baseAmount ?? netWeight * Number(line.rate || 0)), dmdAmount = Number(line.dmdAmount ?? line.diamondAmount ?? line.diamondCharge ?? 0), makingCharge = Number(line.totalMc ?? line.makingCharge ?? line.mc ?? 0), taxableValue = Number(line.taxableAmount ?? amount + dmdAmount + makingCharge + Number(line.stoneCharge || 0)), taxPercent = Number(line.taxPercent ?? line.gstPercent ?? bill.taxPercent ?? bill.gstPercent ?? 3), gst = Number(line.taxAmount ?? taxableValue * taxPercent / 100);
      return { category: dayEndCategory(line), grossWeight, stoneWeight, dmdCarat: Number(line.dmdWgt ?? line.diamondWeight ?? line.carat ?? 0), netWeight, amount, dmdAmount, makingCharge, taxableValue, gst };
    }), groups = new Map();
    details.forEach((line) => { const row = groups.get(line.category) || { category: line.category, grossWeight: 0, stoneWeight: 0, dmdCarat: 0, netWeight: 0, amount: 0, dmdAmount: 0, makingCharge: 0, taxableValue: 0, gst: 0 }; Object.keys(row).filter((key) => key !== "category").forEach((key) => { row[key] += Number(line[key] || 0); }); groups.set(line.category, row); });
    const values = [...groups.values()], taxableTotal = sumField(values, "taxableValue"), discountTotal = Number(bill.discount ?? bill.totals?.flatDiscount ?? 0), roundTotal = Number(bill.roundOff ?? bill.totals?.billAmountRoundOff ?? 0), gstNo = bill.gstNo || bill.gstin || bill.customerGstNo || "", interstate = /igst|interstate/i.test(`${bill.taxMode || ""} ${bill.gstType || ""}`);
    return values.map((row) => { const ratio = taxableTotal ? row.taxableValue / taxableTotal : 0, discount = discountTotal * ratio, roundOff = roundTotal * ratio, igst = interstate ? row.gst : 0, sgst = interstate ? 0 : row.gst / 2, cgst = interstate ? 0 : row.gst / 2; return { invoiceDate: displaySalesDate(bill.date), billType: gstNo ? "B2B" : "B2C", invoiceNumber: bill.billNo || bill.entryNo || bill.refNo || bill.id || "", customerName: bill.customer || bill.partyName || "", gstNo, ...row, discount, sgst, cgst, igst, roundOff, invoiceTotal: row.taxableValue + row.gst - discount + roundOff }; });
  });
}

function taxSalesHsnReportConfig() {
  const byCategory = taxReportType === "Sales With HSN Summary By Category", number = (key, label, decimals = 2) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  let rows = taxSalesHsnRows(byCategory), columns = [{ key: "sl", label: "Slno" }, { key: "date", label: "Date" }, ...(byCategory ? [{ key: "itemCategory", label: "item_category" }] : []), { key: "billNo", label: "Billno" }, { key: "customerName", label: "CustName" }, { key: "gstNo", label: "GstNo" }, { key: "hsnCode", label: "hsnCode" }, number("gross", "Gross", 3), number("amount", "Amount"), number("dmdAmount", "DmdAmt"), ...(byCategory ? [] : [number("makingCharge", "Making Charge")]), number("taxable", "Taxable"), number("gst", "GST", 3), number("cgst", "CGST", 3), number("sgst", "SGST", 3), number("igst", "IGST", 3), number("discount", "Discount"), number("total", "Total")];
  if (taxReportType === "Smith Report") { rows = taxSmithReportRows(); columns = [{ key: "sl", label: "" }, { key: "date", label: "TDate" }, { key: "entryNo", label: "Entryno" }, { key: "hsnCode", label: "hsncode" }, number("netWeight", "NetWeight", 3), number("amount", "Amount"), number("taxAmount", "TaxAmount")]; }
  if (taxReportType === "Purchase Summary") { rows = taxPurchaseSummaryRows(); columns = [{ key: "sl", label: "" }, { key: "date", label: "TDate" }, { key: "entryNo", label: "Entryno" }, number("netWeight", "NetWeight", 3), number("amount", "Amount")]; }
  if (taxReportType === "Sales") { rows = taxSalesDetailRows(); columns = [{ key: "branchEntryNo", label: "brancheno" }, { key: "date", label: "Date" }, { key: "ornament", label: "Ornament" }, { key: "itemCategory", label: "item_Category" }, { key: "partyName", label: "PartyName" }, { key: "itemName", label: "item_Name" }, { key: "hsnCode", label: "hsnCode" }, number("rate", "iRate"), number("grossWeight", "Gross_Weight", 3), number("stoneWeight", "Stone_Weight", 3), number("netWeight", "Net_Weight", 3), number("amount", "Amount"), number("makingCharge", "MakingCharge"), number("dmdAmount", "DmdAmount"), number("taxable", "Taxable"), number("sgstPercent", "SGST_PERC"), number("sgstAmount", "SGST_AMT"), number("cgstPercent", "CGST_PERC"), number("cgstAmount", "CGST_AMT"), number("igstPercent", "IGST_PERC"), number("igstAmount", "IGST_AMT"), number("taxPercent", "itaxPerc"), number("taxAmount", "itaxAmt"), number("discount", "Discount"), number("netAmount", "NetAmount")]; }
  if (taxReportType === "Sales Return") { rows = taxSalesReturnRows(); columns = [{ key: "billNo", label: "BillNo" }, { key: "date", label: "Date" }, { key: "ornament", label: "Ornament" }, { key: "partyName", label: "PartyName" }, { key: "itemName", label: "item_Name" }, number("rate", "Rate"), number("nos", "Nos", 0), number("grossWeight", "GrossWeight", 3), number("stoneWeight", "StoneWeight", 3), number("netWeight", "NetWeight", 3), number("amount", "Amount"), number("stoneCharge", "StoneCharge"), number("makingCharge", "MakingCharge"), number("taxableAmount", "TaxableAmt"), number("gst", "GST"), number("total", "Total")]; }
  if (taxReportType === "Purchase") { rows = taxPurchaseRows(); columns = [{ key: "entryNo", label: "EntryNo" }, { key: "refNo", label: "RefNo" }, { key: "entryDate", label: "EntryDate" }, { key: "partyName", label: "PartyName" }, { key: "gstin", label: "GSTIN" }, number("totalWeight", "TotalWght", 3), number("total", "Total", 3), number("addition", "Addition", 3), number("discount", "Discount", 3), number("taxAmount", "TaxAmount", 3), number("sgst", "SGST", 3), number("cgst", "CGST", 3), number("roundOff", "RoundOff", 3), number("netTotal", "NetTotal", 3)]; }
  if (taxReportType === "Purchase Return") { rows = taxPurchaseReturnRows(); columns = [{ key: "entryNo", label: "EntryNo" }, { key: "refNo", label: "RefNo" }, { key: "entryDate", label: "EntryDate" }, { key: "partyName", label: "PartyName" }, { key: "gstin", label: "GSTIN" }, number("total", "Total", 3), number("addition", "Addition", 3), number("discount", "Discount", 3), number("taxAmount", "TaxAmount", 3), number("sgst", "SGST", 3), number("cgst", "CGST", 3), number("roundOff", "RoundOff", 3), number("netTotal", "NetTotal", 3)]; }
  if (taxReportType === "Sales With Exchange") { rows = taxSalesExchangeRows(); columns = [{ key: "entryNo", label: "entryNo" }, { key: "transactionDate", label: "tdate" }, { key: "partyName", label: "Pname" }, { key: "customerPhone", label: "cust_Phone" }, number("invoiceTotal", "invTotal"), number("gstAmount", "gst_Amt"), number("discountAmount", "discount_Amt"), number("exchangeAmount", "exchange"), number("bankAmount", "BankAmt"), number("roundOff", "roundOff"), number("billAmount", "bill_Amt"), number("gstPercent", "gst_Perc"), number("sgst", "sGst"), number("cgst", "cGst"), number("totalNetWeight", "TtlNetWght", 3), { key: "bankCardDetails", label: "bankCardDetails" }]; }
  if (taxReportType === "Exchange Report") { rows = taxExchangeReportRows(); columns = [{ key: "branchEntryNo", label: "branchENo" }, { key: "transactionDate", label: "tDate" }, { key: "itemName", label: "itemName" }, { key: "itemDescription", label: "itemDescription" }, number("netWeight", "NetWeight", 3), number("rate", "rate"), number("amount", "Amount")]; }
  if (taxReportType === "Sales Invoice Wise") { rows = taxSalesInvoiceWiseRows(); columns = [{ key: "invoiceDate", label: "InvoiceDate" }, { key: "billType", label: "BillType" }, { key: "invoiceNumber", label: "InvoiceNum" }, { key: "customerName", label: "CustomerName" }, { key: "gstNo", label: "GSTNo" }, { key: "category", label: "Category" }, number("grossWeight", "GrossWeight", 3), number("stoneWeight", "StoneWeight", 3), number("dmdCarat", "DMDCarat", 3), number("netWeight", "NetWeight", 3), number("amount", "Amount"), number("dmdAmount", "DMDAmount"), number("makingCharge", "MakingCharge"), number("discount", "Discount"), number("taxableValue", "Taxable_Value"), number("gst", "GST", 3), number("sgst", "SGST", 3), number("cgst", "CGST", 3), number("igst", "IGST", 3), number("roundOff", "RoundOff"), number("invoiceTotal", "Invoice_Total")]; }
  const numbered = rows.map((row, index) => ({ ...row, sl: index + 1 })), implemented = ["Sales With HSN Summary", "Sales With HSN Summary By Category", "Smith Report", "Purchase Summary", "Sales", "Sales Return", "Purchase", "Purchase Return", "Sales With Exchange", "Exchange Report", "Sales Invoice Wise"].includes(taxReportType);
  return { rows: numbered, columns, implemented, totals: salesTotalsForColumns(numbered, columns) };
}

function taxSalesHsnReportScreen() {
  const { rows: numbered, columns, implemented, totals } = taxSalesHsnReportConfig();
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "tax-report-close"]];
  const toolbar = `<div class="classic-report-toolbar sales-report-toolbar tax-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><select data-tax-report-type>${TAX_REPORT_TYPES.map((type) => `<option ${type === taxReportType ? "selected" : ""}>${type}</option>`).join("")}</select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report tax-hsn-report">${toolbar}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA, OOTY ROAD</h4><h2>${escapeHtml(taxReportType)} · ${displaySalesDate(salesReportOptions.from)} To ${displaySalesDate(salesReportOptions.to)}</h2></header>${implemented ? salesReportTable(columns, numbered, "tax-hsn-report-grid", totals) : `<div class="tax-report-awaiting">${escapeHtml(taxReportType)} is ready for its reference screen. HSN, Smith, and Purchase Summary reports are fully available.</div>`}</section></div>`;
}

function customerReceivableReportConfig() {
  const rows = reportRecords("bills").filter((bill) => !/purchase|return|order/i.test(String(bill.type || "")) && isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to)).map((bill) => {
    const financials = billFinancials(bill), breakup = normalizePaymentBreakup(bill.paymentBreakup), explicitPayment = breakup.cash + breakup.gpay + breakup.card + breakup.bank + breakup.other, initialReceived = explicitPayment > 0 ? explicitPayment : Number(bill.paid || bill.totals?.cashReceived || 0), receipt = collectionDueReceiptsForBill(bill), baseAdjustments = Number(financials.totalAdjustments || 0), invoiceTotal = Number(financials.invoiceTotal || 0) + baseAdjustments, totalReceived = initialReceived + receipt.received, adjustments = baseAdjustments + receipt.adjustments, balance = Math.max(0, invoiceTotal - totalReceived - adjustments);
    return { agentName: bill.customerAgent || bill.agentName || "", salesman: bill.staffName || bill.preparedBy || "", entryNo: bill.entryNo || "", entryDate: displaySalesDate(bill.date), partyId: bill.customerId || bill.customerCode || "", partyName: bill.customer || bill.partyName || "", phone: bill.phone || bill.customerMobile || "", invoiceTotal, totalReceived, adjustments, balance, dueDate: displaySalesDate(bill.dueDate || bill.date), dueDays: dueDaysBetween(bill.dueDate || bill.date, salesReportOptions.to), sourceBillId: bill.id, sourceEntryNo: bill.entryNo, sourceBillNo: bill.billNo || bill.refNo, sourceSection: "sales", drillTarget: "sales", drillStorage: "bills", drillView: "Sales Invoice" };
  }).filter((row) => row.balance > 0.000001).filter((row) => !billReportFilters.agent || row.agentName === billReportFilters.agent).filter((row) => !billReportFilters.salesman || row.salesman === billReportFilters.salesman).sort((left, right) => right.dueDays - left.dueDays || toDateInputValue(left.dueDate).localeCompare(toDateInputValue(right.dueDate)) || String(left.entryNo).localeCompare(String(right.entryNo)));
  const money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) }), columns = [{ key: "agentName", label: "AgentName" }, { key: "salesman", label: "SalesMen" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "EntryDate" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" }, { key: "phone", label: "Phone" }, money("invoiceTotal", "InvoiceTotal"), money("totalReceived", "TotalReceived"), money("adjustments", "Adjustments"), money("balance", "Balance"), { key: "dueDate", label: "DueDate" }, { key: "dueDays", label: "DueDays", numeric: true, format: (value) => numberValue(value, 0) }];
  return { rows, columns, totals: salesTotalsForColumns(rows, columns), gridClass: "customer-receivable-report-grid" };
}

function agentWiseReceivableSummaryConfig() {
  const detail = customerReceivableReportConfig().rows, groups = new Map();
  detail.forEach((row) => {
    const bill = reportRecords("bills").find((record) => record.id === row.sourceBillId) || {}, key = `${row.agentName}\u0000${row.partyId || row.partyName}`, current = groups.get(key) || { agentId: bill.agentId || bill.customerAgentId || "", agentName: row.agentName, partyId: row.partyId, partyName: row.partyName, phone: row.phone, address: bill.address || bill.customerAddress || "", place: bill.place || bill.city || bill.area || "", lastInvoiceDue: row.dueDate, balance: 0, sourceBillId: row.sourceBillId, sourceEntryNo: row.sourceEntryNo, sourceBillNo: row.sourceBillNo, sourceSection: "sales", drillTarget: "sales", drillStorage: "bills", drillView: "Sales Invoice" };
    current.balance += row.balance;
    if (toDateInputValue(row.dueDate) >= toDateInputValue(current.lastInvoiceDue)) { current.lastInvoiceDue = row.dueDate; current.sourceBillId = row.sourceBillId; current.sourceEntryNo = row.sourceEntryNo; current.sourceBillNo = row.sourceBillNo; }
    groups.set(key, current);
  });
  const rows = [...groups.values()].map((row) => { const party = (state.parties || []).find((record) => String(record.customerId || record.partyId || record.id || "") === String(row.partyId) || record.name === row.partyName) || {}, opening = Number(party.openingBalance || 0) * (String(party.balanceType || "Dr").toLowerCase() === "cr" ? -1 : 1); return { ...row, ledgerBalance: opening + row.balance }; }).sort((left, right) => String(left.agentName).localeCompare(String(right.agentName)) || String(left.partyName).localeCompare(String(right.partyName)));
  const money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) }), columns = [{ key: "agentId", label: "AgentId" }, { key: "agentName", label: "AgentName" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" }, { key: "phone", label: "Phone" }, { key: "address", label: "Address" }, { key: "place", label: "Place" }, { key: "lastInvoiceDue", label: "LastInvDue" }, money("balance", "Balance"), money("ledgerBalance", "LedgerBalance")];
  return { rows, columns, totals: salesTotalsForColumns(rows, columns), gridClass: "agent-wise-receivable-summary-grid" };
}

function agentWiseReceivableConfig() {
  const rows = customerReceivableReportConfig().rows, money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) }), columns = [{ key: "agentName", label: "AgentName" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "EntryDate" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" }, { key: "salesman", label: "SalesMen" }, { key: "phone", label: "Phone" }, money("invoiceTotal", "InvoiceTotal"), money("totalReceived", "TotalReceived"), money("adjustments", "Adjustments"), money("balance", "Balance"), { key: "dueDate", label: "DueDate" }, { key: "dueDays", label: "DueDays", numeric: true, format: (value) => numberValue(value, 0) }];
  return { rows, columns, totals: salesTotalsForColumns(rows, columns), gridClass: "agent-wise-receivable-grid" };
}

function orderBalanceReportConfig() {
  const rows = reportRecords("salesOrders").filter((order) => isDateWithinPeriod(order.date, salesReportOptions.from, salesReportOptions.to)).map((order) => {
    const advance = orderAdvanceSummary(order), exchangeAdvance = Number(advance.exchangeTotal || 0), cashAdvance = Number(advance.baseAdvance || 0) + Number(advance.additionalAdvance || 0), cashRefund = Number(advance.advanceRefund || 0), balance = exchangeAdvance + cashAdvance - cashRefund;
    return { customerId: order.customerId || order.customerCode || "", partyName: order.customer || order.partyName || "", orderNo: order.entryNo || order.billNo || order.refNo || "", entryDate: displaySalesDate(order.date), exchangeAdvance, cashAdvance, cashRefund, balance, sourceBillId: order.id, sourceEntryNo: order.entryNo, sourceBillNo: order.billNo || order.refNo, sourceSection: "sales-order", drillTarget: "sales-order", drillStorage: "salesOrders", drillView: "Sales Order" };
  }).sort((left, right) => toDateInputValue(left.entryDate).localeCompare(toDateInputValue(right.entryDate)) || String(left.orderNo).localeCompare(String(right.orderNo)));
  const money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) }), columns = [{ key: "customerId", label: "custID" }, { key: "partyName", label: "PartyName" }, { key: "orderNo", label: "OrderNo" }, { key: "entryDate", label: "eDate" }, money("exchangeAdvance", "exchangeAdvance"), money("cashAdvance", "cashAdvance"), money("cashRefund", "CashRefund"), money("balance", "Balance")];
  return { rows, columns, totals: salesTotalsForColumns(rows, columns), gridClass: "order-balance-report-grid" };
}

function customerReceivableViewConfig() {
  if (billReportType === "AgentWise Customer Receivable Summary") return agentWiseReceivableSummaryConfig();
  if (billReportType === "Agent wise Customer Receivable") return agentWiseReceivableConfig();
  if (billReportType === "Order Balance") return orderBalanceReportConfig();
  return customerReceivableReportConfig();
}

function customerReceivableReportScreen() {
  const receivable = customerReceivableReportConfig(), config = customerReceivableViewConfig(), agents = [...new Set(receivable.rows.map((row) => row.agentName).filter(Boolean))], salesmen = [...new Set(receivable.rows.map((row) => row.salesman).filter(Boolean))], tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "bill-report-close"]], select = (key, label, values, selected) => `<select data-bill-report-filter="${key}" aria-label="${label}"><option value="">${label}</option>${values.map((value) => `<option ${value === selected ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select>`;
  const toolbar = `<div class="classic-report-toolbar sales-report-toolbar bill-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox"/>A4</label><select data-bill-report-type>${BILL_REPORT_TYPES.map((type) => `<option ${type === billReportType ? "selected" : ""}>${type}</option>`).join("")}</select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
  const implemented = ["Customer Receivable", "AgentWise Customer Receivable Summary", "Agent wise Customer Receivable", "Order Balance"].includes(billReportType);
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report bill-customer-receivable-report">${toolbar}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA, OOTY ROAD</h4><h2>Bills Receivable Report (${displaySalesDate(salesReportOptions.from)} - ${displaySalesDate(salesReportOptions.to)})</h2><div class="bill-report-inline-filters">${select("agent", "All Agents", agents, billReportFilters.agent)}${select("salesman", "All Salesmen", salesmen, billReportFilters.salesman)}</div></header>${implemented ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : `<div class="tax-report-awaiting">${escapeHtml(billReportType)} is ready for its reference screen. Customer Receivable reports are available.</div>`}</section></div>`;
}

const COMPLIMENTARY_REPORT_TYPES = ["Item List", "Purchase", "Sales", "Stock", "Stock Movement"];

function complimentaryIssueReportRows(salesOnly = false) {
  return reportRecords("complimentaryIssues").filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to) && (!salesOnly || Boolean(record.invoiceNo) || /sales/i.test(record.issueType || ""))).flatMap((record) => (record.lines || []).map((source) => {
    const line = normalizeComplimentaryIssueLine(source);
    return { salesmanName: record.preparedBy || "", entryNo: record.entryNo || "", date: displaySalesDate(record.date), itemCode: line.itemId, itemName: line.itemName, unit: line.unit, quantity: line.quantity, issueMode: record.issueType || "", saleBillNo: record.invoiceNo || "", remarks: record.remarks || "", sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceBillNo: record.refNo, sourceSection: "complimentary-issue", drillTarget: "complimentary-issue", drillStorage: "complimentaryIssues", drillView: "Complimentary Item Issue" };
  }));
}

function complimentaryPurchaseReportRows() {
  return reportRecords("complimentaryPurchases").filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).flatMap((record) => {
    const lines = (record.lines || []).map(normalizeComplimentaryPurchaseLine), lineTotal = sumField(lines, "total"), adjustment = Number(record.addition || 0) - Number(record.discount || 0);
    return lines.map((line) => { const allocated = lineTotal ? adjustment * line.total / lineTotal : 0, effectiveTotal = line.total + allocated, itemCost = line.quantity > 0 ? effectiveTotal / line.quantity : 0; return { salesmanName: record.preparedBy || "", entryNo: record.entryNo || "", date: displaySalesDate(record.date), supplier: record.partyName || "", itemId: line.itemId, itemName: line.itemName, quantity: line.quantity, price: line.price, itemTotal: line.total, focQty: line.foc, itemCost, sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceBillNo: record.refNo, sourceSection: "complimentary-purchase", drillTarget: "complimentary-purchase", drillStorage: "complimentaryPurchases", drillView: "Complimentary Item Purchase" }; });
  });
}

function complimentaryLatestTransaction(itemName) {
  const records = [];
  reportRecords("complimentaryPurchases").forEach((record) => { if ((record.lines || []).some((line) => line.itemName === itemName)) records.push({ record, target: "complimentary-purchase", storage: "complimentaryPurchases", view: "Complimentary Item Purchase" }); });
  reportRecords("complimentaryIssues").forEach((record) => { if ((record.lines || []).some((line) => line.itemName === itemName)) records.push({ record, target: "complimentary-issue", storage: "complimentaryIssues", view: "Complimentary Item Issue" }); });
  return records.sort((left, right) => toDateInputValue(right.record.date).localeCompare(toDateInputValue(left.record.date)) || String(right.record.entryNo).localeCompare(String(left.record.entryNo)))[0];
}

function complimentaryStockReportRows() {
  rebuildComplimentaryStock();
  return reportRecords("complimentaryStock").map((item) => { const latest = complimentaryLatestTransaction(item.itemName); return { itemId: item.itemId, itemName: item.itemName, stock: item.balance, sourceBillId: latest?.record.id || "", sourceEntryNo: latest?.record.entryNo || "", sourceBillNo: latest?.record.refNo || "", sourceSection: latest?.target || "", drillTarget: latest?.target || "", drillStorage: latest?.storage || "", drillView: latest?.view || "" }; });
}

function complimentaryStockMovementRows() {
  const from = toDateInputValue(salesReportOptions.from), movements = [];
  reportRecords("complimentaryPurchases").forEach((record) => {
    const lines = (record.lines || []).map(normalizeComplimentaryPurchaseLine), lineTotal = sumField(lines, "total"), adjustment = Number(record.addition || 0) - Number(record.discount || 0);
    lines.forEach((line) => { const allocated = lineTotal ? adjustment * line.total / lineTotal : 0, effectiveTotal = line.total + allocated; movements.push({ sortDate: toDateInputValue(record.date), entryNo: record.entryNo || "", date: displaySalesDate(record.date), movement: "Purchase", salesmanName: record.preparedBy || "", supplierCustomer: record.partyName || "", itemId: line.itemId, itemName: line.itemName, unit: line.unit, quantity: line.quantity, foc: line.foc, amount: line.total, cost: line.quantity ? effectiveTotal / line.quantity : 0, inQty: line.quantity, outQty: 0, remarks: record.partyName || "", sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceBillNo: record.refNo, sourceSection: "complimentary-purchase", drillTarget: "complimentary-purchase", drillStorage: "complimentaryPurchases", drillView: "Complimentary Item Purchase" }); });
  });
  reportRecords("complimentaryIssues").forEach((record) => (record.lines || []).forEach((source) => { const line = normalizeComplimentaryIssueLine(source); movements.push({ sortDate: toDateInputValue(record.date), entryNo: record.entryNo || "", date: displaySalesDate(record.date), movement: "Gift Issue", salesmanName: record.preparedBy || "", supplierCustomer: record.invoiceNo ? `Sale ${record.invoiceNo}` : record.issueType || "Customer", itemId: line.itemId, itemName: line.itemName, unit: line.unit, quantity: line.quantity, foc: 0, amount: 0, cost: 0, inQty: 0, outQty: line.quantity, remarks: record.remarks || record.invoiceNo || "", sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceBillNo: record.refNo, sourceSection: "complimentary-issue", drillTarget: "complimentary-issue", drillStorage: "complimentaryIssues", drillView: "Complimentary Item Issue" }); }));
  const balances = new Map((sharedWorkspace ? [] : seed.complimentaryStock || []).map((item) => [item.itemName, Number(item.balance ?? Number(item.purchased || 0) - Number(item.issued || 0))]));
  movements.sort((left, right) => left.sortDate.localeCompare(right.sortDate) || String(left.entryNo).localeCompare(String(right.entryNo))).filter((row) => row.sortDate < from).forEach((row) => balances.set(row.itemName, Number(balances.get(row.itemName) || 0) + row.inQty - row.outQty));
  return movements.filter((row) => isDateWithinPeriod(row.date, salesReportOptions.from, salesReportOptions.to) && (!complimentaryMovementOptions.item || row.itemName === complimentaryMovementOptions.item)).map((row) => { const balance = Number(balances.get(row.itemName) || 0) + row.inQty - row.outQty; balances.set(row.itemName, balance); return { ...row, balance }; });
}

function complimentaryMovementDialog() {
  const items = [...new Set([...(sharedWorkspace ? reportRecords("complimentaryStock") : seed.complimentaryStock || []).map((item) => item.itemName), ...reportRecords("complimentaryPurchases").flatMap((record) => (record.lines || []).map((line) => line.itemName)), ...reportRecords("complimentaryIssues").flatMap((record) => (record.lines || []).map((line) => line.itemName))].filter(Boolean))].sort();
  const from = toDateInputValue(complimentaryMovementOptions.from || salesReportOptions.from), to = toDateInputValue(complimentaryMovementOptions.to || salesReportOptions.to);
  return `<div class="modal-backdrop complimentary-movement-backdrop"><section class="complimentary-movement-dialog" role="dialog" aria-modal="true" aria-label="Complimentary stock movement filters"><label><span>Item</span><select data-complimentary-movement-field="item"><option value="">All Gift Items</option>${items.map((item) => `<option ${item === complimentaryMovementOptions.item ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}</select></label><label><span>From</span><input type="date" data-complimentary-movement-field="from" value="${from}" /></label><label><span>To</span><input type="date" data-complimentary-movement-field="to" value="${to}" /></label><footer><button data-action="complimentary-movement-ok">OK</button><button data-action="complimentary-movement-cancel">Cancel</button></footer></section></div>`;
}

function complimentaryItemsReportConfig() {
  const number = (key, label, decimals = 2) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  if (complimentaryReportType === "Purchase") { const rows = complimentaryPurchaseReportRows(), columns = [{ key: "salesmanName", label: "SmanName" }, { key: "entryNo", label: "Entryno" }, { key: "date", label: "Date" }, { key: "supplier", label: "Supplier" }, { key: "itemId", label: "ItemId" }, { key: "itemName", label: "ItemName" }, number("quantity", "Qty"), number("price", "Price"), number("itemTotal", "ItemTotal"), number("focQty", "FocQty"), number("itemCost", "ItemCost")]; return { rows, columns, totals: salesTotalsForColumns(rows, columns), gridClass: "complimentary-purchase-report-grid" }; }
  if (complimentaryReportType === "Stock") { const rows = complimentaryStockReportRows(), columns = [{ key: "itemId", label: "itemID" }, { key: "itemName", label: "itemName" }, number("stock", "Stock")]; return { rows, columns, totals: salesTotalsForColumns(rows, columns), gridClass: "complimentary-stock-report-grid" }; }
  if (complimentaryReportType === "Stock Movement") { const rows = complimentaryStockMovementRows(), columns = [{ key: "movement", label: "Type" }, { key: "entryNo", label: "entryno" }, { key: "date", label: "Date" }, { key: "salesmanName", label: "SmanName" }, { key: "supplierCustomer", label: "Sup Customer" }, { key: "itemId", label: "itemID" }, { key: "itemName", label: "itemName" }, { key: "unit", label: "Unit" }, number("quantity", "Qty"), number("foc", "foc"), number("amount", "Amount"), number("cost", "Cost"), number("balance", "Balance")]; return { rows, columns, totals: salesTotalsForColumns(rows, columns), gridClass: "complimentary-movement-report-grid" }; }
  const rows = complimentaryIssueReportRows(complimentaryReportType === "Sales"), columns = [{ key: "salesmanName", label: "SmanName" }, { key: "entryNo", label: "entryNo" }, { key: "date", label: "Date" }, { key: "itemCode", label: "itemCode" }, { key: "itemName", label: "ItemName" }, { key: "unit", label: "Unit" }, number("quantity", "Qty"), { key: "issueMode", label: "issueMode" }, { key: "saleBillNo", label: "saleBillNo" }, { key: "remarks", label: "Remarks" }];
  return { rows, columns, totals: salesTotalsForColumns(rows, columns), gridClass: complimentaryReportType === "Sales" ? "complimentary-sales-report-grid" : "complimentary-item-list-report-grid" };
}

function complimentaryItemsReportScreen() {
  const config = complimentaryItemsReportConfig(), tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "complimentary-report-close"]];
  const toolbar = `<div class="classic-report-toolbar sales-report-toolbar complimentary-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox"/>A4</label><select data-complimentary-report-type>${COMPLIMENTARY_REPORT_TYPES.map((type) => `<option ${type === complimentaryReportType ? "selected" : ""}>${type}</option>`).join("")}</select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report complimentary-items-report">${toolbar}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA, OOTY ROAD</h4><h2>Complimentary Item Report From ${displaySalesDate(salesReportOptions.from)} To ${displaySalesDate(salesReportOptions.to)}</h2></header>${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section>${complimentaryReportType === "Stock Movement" && !complimentaryMovementOptions.ready ? complimentaryMovementDialog() : ""}</div>`;
}

function discountVoucherReportRows() {
  const coupons = (state.miscellaneous?.discountCoupons || []).map((coupon) => ({ ...coupon, couponNo: coupon.couponNo || coupon.id || "", value: Number(coupon.value || 0) }));
  const usedCouponIds = new Set(), redeemed = reportRecords("bills").filter((bill) => Number(bill.adjustments?.coupon || 0) > 0).map((bill) => {
    const explicit = bill.couponNo || bill.discountCouponNo || bill.adjustments?.couponNo || "";
    const coupon = coupons.find((item) => explicit && item.couponNo === explicit) || coupons.find((item) => !usedCouponIds.has(item.couponNo) && item.value === Number(bill.adjustments?.coupon || 0));
    if (coupon) usedCouponIds.add(coupon.couponNo);
    return { couponId: coupon?.couponNo || explicit || `DV-${bill.entryNo || bill.billNo || bill.id}`, couponAmount: Number(bill.adjustments?.coupon || coupon?.value || 0), issueNo: coupon?.issueNo || coupon?.couponNo || explicit || "", issueDate: coupon?.issueDate || coupon?.date || "", redeemNo: bill.entryNo || bill.billNo || bill.id || "", redeemDate: displaySalesDate(bill.date), couponStatus: "Redeemed", sourceBillId: bill.id, sourceEntryNo: bill.entryNo, sourceBillNo: bill.billNo, sourceSection: "sales", drillTarget: "sales", drillStorage: "bills", drillView: "Sales Invoice" };
  });
  const issued = coupons.filter((coupon) => !usedCouponIds.has(coupon.couponNo)).map((coupon) => ({ couponId: coupon.couponNo, couponAmount: coupon.value, issueNo: coupon.issueNo || coupon.couponNo, issueDate: coupon.issueDate ? displaySalesDate(coupon.issueDate) : coupon.date ? displaySalesDate(coupon.date) : "", redeemNo: "", redeemDate: "", couponStatus: "Issued", sourceBillId: coupon.id || coupon.couponNo, sourceEntryNo: coupon.couponNo, sourceBillNo: "", sourceSection: "discount-coupon", drillTarget: "discount-coupon-master", drillStorage: "", drillView: "Discount Coupon Master" }));
  const rows = [...issued, ...redeemed].sort((left, right) => String(left.couponId).localeCompare(String(right.couponId)));
  return discountVoucherReportFilter === "All" ? rows : rows.filter((row) => row.couponStatus === discountVoucherReportFilter);
}

function discountVoucherReportConfig() {
  const rows = discountVoucherReportRows(), columns = [{ key: "couponId", label: "CouponID" }, { key: "couponAmount", label: "CouponAmt", numeric: true, total: true, format: moneyValue }, { key: "issueNo", label: "IssueNo" }, { key: "issueDate", label: "IssueDate" }, { key: "redeemNo", label: "RedeemNo" }, { key: "redeemDate", label: "RedeemDate" }, { key: "couponStatus", label: "CouponStatus" }];
  return { rows, columns, totals: salesTotalsForColumns(rows, columns) };
}

function discountVoucherReportScreen() {
  const { rows, columns, totals } = discountVoucherReportConfig();
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "discount-voucher-report-close"]];
  const toolbar = `<div class="classic-report-toolbar sales-report-toolbar discount-voucher-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><select data-discount-voucher-filter>${["All", "Issued", "Redeemed"].map((option) => `<option ${option === discountVoucherReportFilter ? "selected" : ""}>${option}</option>`).join("")}</select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report discount-voucher-report">${toolbar}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA, OOTY ROAD</h4></header>${salesReportTable(columns, rows, "discount-voucher-report-grid", totals)}</section></div>`;
}

function salesOrderReportToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "sales-order-report-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar sales-order-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><select class="sales-order-status-select" data-sales-order-status aria-label="Sales Order status">${["All", "Pending", "Finished"].map((option) => `<option ${option === salesReportOptions.salesOrderStatus ? "selected" : ""}>${option}</option>`).join("")}</select><select class="sales-order-format-select" data-sales-order-format aria-label="Sales Order report format">${["Register", "Report"].map((option) => `<option ${option === salesReportOptions.salesOrderFormat ? "selected" : ""}>${option}</option>`).join("")}</select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function salesOrderRecordStatus(order = {}) {
  const value = String(order.status || order.orderStatus || "").toLowerCase();
  return order.closed || order.finished || order.completed || value.includes("finish") || value.includes("close") || value.includes("complete") ? "Finished" : "Pending";
}

function salesOrderReportSourceRows() {
  return reportRecords("salesOrders")
    .filter((order) => isDateWithinPeriod(order.date, salesReportOptions.from, salesReportOptions.to))
    .filter((order) => salesReportOptions.salesOrderStatus === "All" || salesOrderRecordStatus(order) === salesReportOptions.salesOrderStatus)
    .map((order) => {
      const financials = billFinancials(order), advance = orderAdvanceSummary(order);
      const salesLines = (order.sections?.sales || []).map((line) => normalizeBillLine(line, 0, order, "order"));
      const exchangeLines = (order.sections?.exchange || []).map((line) => normalizeBillLine(line, 0, order, "exchange"));
      const returnLines = (order.sections?.return || []).map((line) => normalizeBillLine(line, 0, order, "return"));
      const orderWeight = sumField(salesLines, "net"), exchangeWeight = sumField(exchangeLines, "net"), returnWeight = sumField(returnLines, "net");
      const bankAmount = Number(order.paymentBreakup?.bank || 0) + Number(order.paymentBreakup?.gpay || 0) + Number(order.paymentBreakup?.card || 0) + Number(order.paymentBreakup?.other || 0) + Number(order.adjustments?.card || 0);
      const cashAdvance = Number(order.paymentBreakup?.cash || 0) + Number(advance.additionalAdvance || 0) - Number(advance.advanceRefund || 0);
      const totalAdvance = financials.exchangeTotal + financials.returnTotal + bankAmount + cashAdvance;
      const balance = financials.invoiceTotal - totalAdvance;
      const orderRate = Number(salesLines.find((line) => line.rate)?.rate || activeGoldRate() || 0);
      const moneyWeight = orderRate > 0 ? (bankAmount + cashAdvance) / orderRate : 0;
      return {
        order, salesman: order.staffName || (state.staffs || []).find((staff) => staff.staffId === order.staffId || staff.employeeId === order.staffId)?.name || "", entryNo: order.entryNo || "", refNo: order.refNo || "", orderDate: displaySalesDate(order.date), dueDate: displaySalesDate(order.dueDate || order.date), orderType: order.paymentMode || order.orderType || "Cash", partyName: order.customer || order.partyName || "", address: order.address || "", phone: order.phone || "",
        orderTotal: financials.invoiceTotal, exchangeAmount: financials.exchangeTotal, returnAmount: financials.returnTotal, bankAmount, cashAdvance, balance, totalAdvance, orderWeight, exchangeWeight, returnWeight, totalAdvanceWeight: exchangeWeight + returnWeight + moneyWeight,
        status: salesOrderRecordStatus(order), salesLines, exchangeLines, returnLines,
        sourceBillId: order.id, sourceEntryNo: order.entryNo, sourceBillNo: order.billNo || "", sourceSection: "sales-order", drillTarget: "sales-order", drillStorage: "salesOrders", drillView: "Sales Order"
      };
    });
}

function salesOrderReportConfig() {
  const orders = salesOrderReportSourceRows();
  if (salesReportOptions.salesOrderFormat === "Report") return salesOrderLineReportConfig(orders);
  const moneyColumn = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) });
  const weightColumn = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const columns = [{ key: "salesman", label: "Salemen" }, { key: "entryNo", label: "Eno" }, { key: "refNo", label: "RefNo" }, { key: "orderDate", label: "OrdDate" }, { key: "dueDate", label: "DueDate" }, { key: "orderType", label: "OrderType" }, { key: "partyName", label: "PartyName" }, { key: "address", label: "Address" }, { key: "phone", label: "Phone" }, moneyColumn("orderTotal", "OrdTotal"), moneyColumn("exchangeAmount", "ExchAmt"), moneyColumn("returnAmount", "RtAmt"), moneyColumn("bankAmount", "BankAmt"), moneyColumn("cashAdvance", "CashAdvance"), moneyColumn("balance", "Balance"), moneyColumn("totalAdvance", "TtlAdvance"), weightColumn("orderWeight", "OrdWeight"), weightColumn("exchangeWeight", "ExchWeight"), weightColumn("returnWeight", "RtWeight"), weightColumn("totalAdvanceWeight", "TtlAdvWeight")];
  return { columns, rows: orders, gridClass: "sales-order-register-grid", totals: salesTotalsForColumns(orders, columns) };
}

function salesOrderLineReportConfig(orders) {
  const rows = orders.flatMap((order) => order.salesLines.map((line) => ({ ...order, customer: order.partyName, itemName: line.itemName || "", qty: line.qty, gross: line.gross, stone: line.stone, net: line.net, vaPercent: line.va, makingCharge: line.totalMc || line.makingCharge || 0, mcPerGram: line.mcPerGm, stoneCharge: line.stoneCharge, rate: line.rate, amount: line.itemTotal || line.amount || 0, model: line.model || "", length: line.length || "", breadth: line.breadth || "" })));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [{ key: "salesman", label: "Salemen" }, { key: "entryNo", label: "ENo" }, { key: "refNo", label: "RefNo" }, { key: "orderDate", label: "OrdDate" }, { key: "customer", label: "Customer" }, { key: "phone", label: "phone" }, { key: "itemName", label: "ItemName" }, number("qty", "Qty", 0), number("gross", "Gross"), number("stone", "Stone"), number("net", "Net"), number("vaPercent", "VA%", 2), number("makingCharge", "MC", 2), number("mcPerGram", "MC/Grm", 2), number("stoneCharge", "Stn Charge", 2), number("rate", "Rate", 2), number("amount", "Amount", 2), { key: "model", label: "Model" }, { key: "length", label: "Length" }, { key: "breadth", label: "Breadth" }];
  return { columns, rows, gridClass: "sales-order-line-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function refinerReportScreen() {
  const config = refinerReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report refiner-report">${refinerReportToolbar()}<header class="classic-report-title sales-report-title refiner-report-title"><h3>***MT GOLD LAND***</h3><h2>Refinery Report for the period From ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2></header>${salesReportTable(config.columns, config.rows, config.gridClass, config.totals)}</section></div>`;
}

function refinerReportToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "refiner-report-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar refiner-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><select class="refiner-report-select" aria-label="Refinery report type"><option>Refinery</option></select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function refinerReportConfig() {
  const issueById = new Map(reportRecords("refineryIssues").flatMap((record) => [[record.id, record], [record.entryNo, record]]));
  const refineryReturnByIssue = new Map(reportRecords("refineryReturns").map((record) => [record.pendingIssueId, record]));
  const meltingIssueById = new Map(reportRecords("meltingIssues").flatMap((record) => [[record.id, record], [record.entryNo, record]]));
  const base = (record, type, storage, view, category, issue = null) => ({
    entryType: type,
    category: category || issue?.metalType || issue?.issueType || "Gold",
    entryNo: record.entryNo || "",
    issueNo: issue?.entryNo || record.refNo || "",
    entryDate: displaySalesDate(record.date),
    sourceBillId: record.id,
    sourceEntryNo: record.entryNo,
    sourceSection: "refinery",
    drillTarget: "refinery",
    drillStorage: storage,
    drillView: view
  });
  const issueRows = reportRecords("refineryIssues").flatMap((record) => (record.lines || []).map((source) => {
    const line = normalizeRefineryIssueLine(source);
    return { ...base(record, "Issue", "refineryIssues", "Refinery Issue", record.metalType), itemName: line.itemName, qty: line.qty, gross: line.gross, stone: line.stone, net: line.net, rate: line.rate, amount: line.amount, issueWeight: line.net, mudLess: 0, receivedWeight: 0, bottleStock: 0, testPieceWeight: 0, reissueWeight: 0 };
  }));
  const returnRows = reportRecords("refineryReturns").flatMap((record) => {
    const issue = issueById.get(record.pendingIssueId);
    return (record.lines || []).map((source, index) => {
      const line = normalizeRefineryReturnLine(source), issued = issue?.lines?.[index] ? normalizeRefineryIssueLine(issue.lines[index]) : null;
      return { ...base(record, "Return", "refineryReturns", "Refinery Return", issue?.metalType, issue), itemName: line.itemName || issued?.itemName || "", qty: issued?.qty || 0, gross: issued?.gross || 0, stone: issued?.stone || 0, net: issued?.net || line.issuedWeight, rate: issued?.rate || 0, amount: issued?.amount || 0, issueWeight: line.issuedWeight, mudLess: line.meltingLoss, receivedWeight: line.receivedWeight, bottleStock: line.bottleStockWeight, testPieceWeight: line.testWeight, reissueWeight: line.reissueWeight };
    });
  });
  const finalRows = reportRecords("refineryFinalReturns").flatMap((record) => {
    const issue = issueById.get(record.pendingIssueId), returnRecord = refineryReturnByIssue.get(record.pendingIssueId);
    return (record.lines || []).map((source, index) => {
      const line = normalizeRefineryFinalLine(source), issued = issue?.lines?.[index] ? normalizeRefineryIssueLine(issue.lines[index]) : null, returned = returnRecord?.lines?.[index] ? normalizeRefineryReturnLine(returnRecord.lines[index]) : null;
      return { ...base(record, "Final Return", "refineryFinalReturns", "Refinery Final Return", issue?.metalType, issue), itemName: line.itemName || issued?.itemName || "", qty: issued?.qty || 0, gross: issued?.gross || 0, stone: issued?.stone || 0, net: issued?.net || line.receivedWeight, rate: line.rate, amount: line.amount, issueWeight: returned?.issuedWeight || issued?.net || 0, mudLess: line.acidingLoss, receivedWeight: line.receivedWeight, bottleStock: line.bottleStockWeight, testPieceWeight: line.testWeight, reissueWeight: returned?.reissueWeight || 0 };
    });
  });
  const meltingIssueRows = reportRecords("meltingIssues").flatMap((record) => (record.lines || []).map((source) => {
    const line = normalizeMeltingIssueLine(source);
    return { ...base(record, "Melting Issue", "meltingIssues", "Melting Issue", record.issueType), itemName: line.itemName, qty: line.qty, gross: line.gross, stone: line.stone, net: line.net, rate: line.rate, amount: line.amount, issueWeight: line.net, mudLess: 0, receivedWeight: 0, bottleStock: 0, testPieceWeight: 0, reissueWeight: 0 };
  }));
  const meltingReturnRows = reportRecords("meltingReturns").flatMap((record) => {
    const issue = meltingIssueById.get(record.pendingIssueId);
    return (record.lines || []).map((source, index) => {
      const line = normalizeMeltingReturnLine(source), issued = issue?.lines?.[index] ? normalizeMeltingIssueLine(issue.lines[index]) : null;
      return { ...base(record, "Melting Return", "meltingReturns", "Melting Return", issue?.issueType, issue), itemName: line.itemName || issued?.itemName || "", qty: issued?.qty || 0, gross: issued?.gross || 0, stone: issued?.stone || 0, net: issued?.net || line.issuedWeight, rate: line.rate, amount: line.amount, issueWeight: line.issuedWeight, mudLess: line.meltingLoss, receivedWeight: line.receivedWeight, bottleStock: line.bottleStockWeight, testPieceWeight: line.testWeight, reissueWeight: 0 };
    });
  });
  const rows = [...issueRows, ...returnRows, ...finalRows, ...meltingIssueRows, ...meltingReturnRows]
    .filter((row) => isDateWithinPeriod(row.entryDate, salesReportOptions.from, salesReportOptions.to))
    .sort((left, right) => toDateInputValue(left.entryDate).localeCompare(toDateInputValue(right.entryDate)) || String(left.entryNo).localeCompare(String(right.entryNo)));
  const qty = { key: "qty", label: "Qty", numeric: true, total: true, format: (value) => numberValue(value, 0) };
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const columns = [{ key: "entryType", label: "eType" }, { key: "category", label: "Category" }, { key: "entryNo", label: "eNo" }, { key: "issueNo", label: "issueNo" }, { key: "entryDate", label: "eDate" }, { key: "itemName", label: "iName" }, qty, weight("gross", "Gross"), weight("stone", "Stone"), weight("net", "Net"), weight("rate", "Rate"), weight("amount", "Amount"), weight("issueWeight", "IssueWeight"), weight("mudLess", "MuddLess"), weight("receivedWeight", "ReceivedWeight"), weight("bottleStock", "BottleStock"), weight("testPieceWeight", "TestPieceWeight"), weight("reissueWeight", "ReissueWeight")];
  return { columns, rows, gridClass: "refiner-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function itemTransferReportToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "item-transfer-report-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar item-transfer-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><div class="item-transfer-format-options"><label><input type="radio" name="item-transfer-format" value="1" data-item-transfer-format ${salesReportOptions.itemTransferFormat !== "2" ? "checked" : ""} /> Format 1</label><label><input type="radio" name="item-transfer-format" value="2" data-item-transfer-format ${salesReportOptions.itemTransferFormat === "2" ? "checked" : ""} /> Format 2</label></div>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function itemTransferReportConfig() {
  const rows = reportRecords("itemTransfers").filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).flatMap((record) => (record.lines || []).map((source) => {
    const line = normalizeItemTransferLine(source);
    return { entryNo: record.entryNo, date: displaySalesDate(record.date), refNo: record.refNo || record.remark || "", itemId: line.itemId, itemName: line.itemName, mode: line.mode, qty: line.qty, gross: line.gross, stone: line.stone, net: line.net, barcode: line.barcode, smCode: record.smCode || staffCodeForName(record.salesman) || "", sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceSection: "item-transfer", drillTarget: "item-transfer", drillStorage: "itemTransfers", drillView: "Item Transfer" };
  }));
  const qty = { key: "qty", label: "Qty", numeric: true, total: true, format: (value) => numberValue(value, 0) };
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const columns = [{ key: "entryNo", label: "Entry_No" }, { key: "date", label: "Date" }, { key: "refNo", label: "Ref_No" }, { key: "itemId", label: "ITEM_ID" }, { key: "itemName", label: "Item_Name" }, { key: "mode", label: "Mode" }, qty, weight("gross", "Gross"), weight("stone", "Stone"), weight("net", "Net"), { key: "barcode", label: "Barcode" }, { key: "smCode", label: "SMCode" }];
  return { columns, rows, gridClass: "item-transfer-format-one-grid", totals: salesTotalsForColumns(rows, columns) };
}

function itemTransferFormatTwoConfig() {
  const records = reportRecords("itemTransfers").filter((record) => isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to));
  const rows = records.flatMap((record) => {
    const outgoing = (record.lines || []).map(normalizeItemTransferLine).filter((line) => line.mode === "OUT");
    const incoming = (record.lines || []).map(normalizeItemTransferLine).filter((line) => line.mode === "IN");
    return Array.from({ length: Math.max(outgoing.length, incoming.length, 1) }, (_, index) => {
      const out = outgoing[index], incomingLine = incoming[index];
      return { entryNo: index === 0 ? record.entryNo : "", date: index === 0 ? displaySalesDate(record.date) : "", outItem: out?.itemName || "", outMode: out?.mode || "", outQty: Number(out?.qty || 0), outGross: Number(out?.gross || 0), outStone: Number(out?.stone || 0), outNet: Number(out?.net || 0), inItem: incomingLine?.itemName || "", inMode: incomingLine?.mode || "", inQty: Number(incomingLine?.qty || 0), inGross: Number(incomingLine?.gross || 0), inStone: Number(incomingLine?.stone || 0), inNet: Number(incomingLine?.net || 0), sourceBillId: record.id, sourceEntryNo: record.entryNo, sourceSection: "item-transfer", drillTarget: "item-transfer", drillStorage: "itemTransfers", drillView: "Item Transfer" };
    });
  });
  const qty = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 0) });
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const columns = [{ key: "entryNo", label: "Entry_No" }, { key: "date", label: "Date" }, { key: "outItem", label: "Out_Item" }, { key: "outMode", label: "Out_Mode" }, qty("outQty", "Out_Qty"), weight("outGross", "Out_Gross"), weight("outStone", "Out_Stone"), weight("outNet", "Out_Net"), { key: "inItem", label: "In_Item" }, { key: "inMode", label: "In_Mode" }, qty("inQty", "In_Qty"), weight("inGross", "In_Gross"), weight("inStone", "In_Stone"), weight("inNet", "In_Net")];
  return { columns, rows, gridClass: "item-transfer-format-two-grid", totals: salesTotalsForColumns(rows, columns) };
}

function isSalesReport(name) {
  return ["Sales", "Sales Profit", "Sales Return"].includes(name);
}

