function salesReportScreen(name) {
  if (name === "Sales Profit") return salesProfitReportScreen();
  if (name === "Sales Return") return salesReturnReportScreen();
  return `
    <div class="classic-report-layout focused-classic-report">
      ${salesReportSubmenus(name)}
      <section class="classic-stock-report sales-report">
        ${salesReportToolbar()}
        <header class="classic-report-title sales-report-title">
          <h3>MT GOLD LAND</h3>
          <h4>M.T.PLAZA,OOTY ROAD EDAKKARA</h4>
          <h2>${escapeHtml(salesReportDisplayTitle(salesReportOptions.option))}&nbsp; From ${escapeHtml(displaySalesDate(salesReportOptions.from))}&nbsp; To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2>
        </header>
        ${salesReportOptions.shown ? salesReportBody(name) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function salesReturnReportScreen() {
  const config = salesReturnReportConfig();
  return `
    <div class="classic-report-layout focused-classic-report">
      ${salesReportSubmenus("Sales Return")}
      <section class="classic-stock-report sales-report sales-return-report">
        ${salesReturnReportToolbar()}
        <header class="classic-report-title sales-report-title sales-return-report-title">
          <h3>MT GOLD LAND</h3>
          <h4>MT GOLD LAND</h4>
          <h2>${escapeHtml(salesReportOptions.returnReportOption)}</h2>
          <span>From ${escapeHtml(displaySalesDate(salesReportOptions.from))}&nbsp; To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</span>
        </header>
        ${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function exchangeReportScreen() {
  const config = exchangeReportConfig();
  return `
    <div class="classic-report-layout focused-classic-report">
      <section class="classic-stock-report sales-report exchange-report">
        ${exchangeReportToolbar()}
        <header class="classic-report-title sales-report-title exchange-report-title">
          <h3>MT GOLD LAND</h3>
          <h4>MT GOLD LAND</h4>
          <h2>${escapeHtml(salesReportOptions.exchangeReportOption)}</h2>
          <span>From ${escapeHtml(displaySalesDate(salesReportOptions.from))}&nbsp; To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</span>
        </header>
        ${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function exchangeReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "exchange-report-close"]
  ];
  return `
    <div class="classic-report-toolbar sales-report-toolbar exchange-report-toolbar">
      <div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div>
      <label class="classic-a4"><input type="checkbox" />A4</label>
      <select class="exchange-report-select" data-exchange-report-option aria-label="Exchange report type">
        ${["Register", "Item Wise", "Salesman Wise", "Salesman Summary"].map((option) => `<option value="${option}" ${salesReportOptions.exchangeReportOption === option ? "selected" : ""}>${option}</option>`).join("")}
      </select>
      ${salesReportOptions.dateOpen ? salesDatePopup() : ""}
    </div>
  `;
}

function exchangeReportSourceRows() {
  return (sharedWorkspace ? reportRecords("exchanges") : (state.bills || []).filter((bill) => String(bill.type || "").toLowerCase().includes("purchase")))
    .filter((bill) => isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to))
    .filter((bill) => (bill.sections?.exchange || []).length || bill.line)
    .map((bill) => {
      const lines = (bill.sections?.exchange || []).length ? bill.sections.exchange : [bill.line].filter(Boolean);
      const normalized = sharedWorkspace ? lines : lines.map((line) => normalizeBillLine(line, line.amount || line.itemTotal || 0, bill, "purchase"));
      const party = (state.parties || []).find((item) => item.id === bill.customerId || item.customerId === bill.customerId || item.customerCode === bill.customerId || item.name === bill.customer || item.name === bill.partyName) || {};
      const billAmount = normalized.reduce((sum, line) => sum + Number(line.itemTotal || line.amount || 0), 0);
      const gst = normalized.reduce((sum, line) => sum + Number(line.tax || 0), 0);
      const addition = Number(bill.totals?.addition || bill.addition || 0);
      const discount = Number(bill.totals?.flatDiscount || bill.discount || 0);
      const invoiceTotal = sharedWorkspace ? bill.reportFinancials.exchangeTotal : billAmount + addition - discount + gst;
      return {
        bill,
        lines: normalized,
        entryNo: bill.entryNo || bill.billNo || bill.id,
        referenceNo: bill.refNo || bill.referenceNo || "",
        entryDate: displaySalesDate(bill.date),
        purchaseMode: bill.paymentMode || (Number(bill.balance || bill.totals?.balance || 0) > 0 ? "Credit" : "Cash"),
        partyId: bill.customerId || party.customerId || party.customerCode || party.id || "",
        partyName: bill.customer || bill.partyName || party.name || "",
        partyAddress: bill.customerAddress || bill.address || party.address || party.place || "",
        billAmount,
        addition,
        discount,
        gst,
        invoiceTotal,
        cashPaid: Number(bill.totals?.cashPaid || bill.totals?.payment || bill.paid || 0),
        balance: Number(bill.totals?.accountBalance ?? bill.accountBalance ?? bill.balance ?? 0),
        salesman: bill.staffName || "Not Set",
        sourceBillId: bill.id || "",
        sourceEntryNo: bill.entryNo || "",
        sourceBillNo: bill.billNo || "",
        sourceSection: "exchange",
        drillTarget: sharedWorkspace ? "sales" : "purchase"
      };
    });
}

function exchangeReportConfig() {
  const bills = exchangeReportSourceRows();
  if (salesReportOptions.exchangeReportOption === "Item Wise") return exchangeItemWiseConfig(bills);
  if (salesReportOptions.exchangeReportOption === "Salesman Wise") return exchangeSalesmanWiseConfig(bills);
  if (salesReportOptions.exchangeReportOption === "Salesman Summary") return exchangeSalesmanSummaryConfig(bills);
  const columns = exchangeRegisterColumns();
  return { columns, rows: bills, gridClass: "exchange-register-grid", totals: salesTotalsForColumns(bills, columns) };
}

function exchangeRegisterColumns() {
  const money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  return [
    { key: "entryNo", label: "EntryNo" }, { key: "referenceNo", label: "RefNo" }, { key: "entryDate", label: "EDate" },
    { key: "purchaseMode", label: "PurMode" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" },
    { key: "partyAddress", label: "PartyAddress" }, money("billAmount", "BillAmount"), money("addition", "Addition"),
    money("discount", "Discount"), money("gst", "GST"), money("invoiceTotal", "InvoiceTotal"), money("cashPaid", "CashPaid"), money("balance", "Balance")
  ];
}

function exchangeItemWiseConfig(bills) {
  const rows = bills.flatMap((bill) => bill.lines.map((line) => ({
    ...bill,
    itemName: line.itemName || "OLD GOLD",
    itemDescription: line.description || line.itemDescription || "",
    nos: Number(line.qty || 0),
    grossWeight: Number(line.gross || 0),
    weightLess: Number(line.weightLess || line.lessWeight || 0),
    mudLess: Number(line.mudLess || 0),
    rate: Number(line.rate || 0),
    stoneCharge: Number(line.stoneCharge || 0),
    touchPercentage: Number(line.touchPct || line.touch || 0),
    touchLess: Number(line.touchLess || 0),
    stoneWeight: Number(line.stone || 0),
    netWeight: Number(line.net || 0),
    amount: Number(line.itemTotal || line.amount || 0)
  })));
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const columns = [
    { key: "entryNo", label: "EntryNo" },
    { key: "entryDate", label: "EDate" },
    { key: "itemName", label: "ItemName" },
    { key: "itemDescription", label: "ItemDescription" },
    { key: "nos", label: "Nos", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    weight("grossWeight", "GrossWeight"),
    weight("weightLess", "WeightLess"),
    weight("mudLess", "MudLess"),
    weight("rate", "Rate"),
    weight("stoneCharge", "StoneCharge"),
    { key: "touchPercentage", label: "TouchPerc", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "touchLess", label: "TouchLess", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    weight("stoneWeight", "StoneWeight"),
    weight("netWeight", "NetWeight"),
    weight("amount", "Amount")
  ];
  return { columns, rows, gridClass: "exchange-item-grid", totals: salesTotalsForColumns(rows, columns) };
}

function exchangeSalesmanWiseConfig(bills) {
  const rows = bills.flatMap((bill) => bill.lines.map((line) => ({
    ...bill,
    itemId: line.item || line.itemId || "OG",
    itemName: line.itemName || "OLD GOLD",
    quantity: Number(line.qty || 0),
    grossWeight: Number(line.gross || 0),
    stoneWeight: Number(line.stone || 0),
    mudLess: Number(line.mudLess || 0),
    touchLess: Number(line.touchLess || 0),
    weightLess: Number(line.weightLess || line.lessWeight || 0),
    netWeight: Number(line.net || 0),
    rate: Number(line.rate || 0),
    amount: Number(line.itemTotal || line.amount || 0)
  }))).sort((left, right) => `${left.salesman}|${left.entryNo}`.localeCompare(`${right.salesman}|${right.entryNo}`));
  const weight = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "salesman", label: "SalesMan" },
    { key: "entryNo", label: "EntryNo" },
    { key: "entryDate", label: "tDate" },
    { key: "itemId", label: "IID" },
    { key: "itemName", label: "Item_Name" },
    weight("quantity", "QTY", 0),
    weight("grossWeight", "GrossWt"),
    weight("stoneWeight", "StoneWt"),
    weight("mudLess", "Mudless"),
    weight("touchLess", "TouchLess"),
    weight("weightLess", "WeightLess"),
    weight("netWeight", "NetWt"),
    weight("rate", "Rate"),
    weight("amount", "Amount")
  ];
  return { columns, rows, gridClass: "exchange-salesman-grid", totals: salesTotalsForColumns(rows, columns) };
}

function exchangeSalesmanSummaryConfig(bills) {
  const grouped = new Map();
  bills.forEach((bill) => {
    if (!grouped.has(bill.salesman)) grouped.set(bill.salesman, {
      salesman: bill.salesman,
      quantity: 0,
      grossWeight: 0,
      stoneWeight: 0,
      mudLess: 0,
      touchLess: 0,
      weightLess: 0,
      netWeight: 0,
      amount: 0
    });
    const summary = grouped.get(bill.salesman);
    bill.lines.forEach((line) => {
      summary.quantity += Number(line.qty || 0);
      summary.grossWeight += Number(line.gross || 0);
      summary.stoneWeight += Number(line.stone || 0);
      summary.mudLess += Number(line.mudLess || 0);
      summary.touchLess += Number(line.touchLess || 0);
      summary.weightLess += Number(line.weightLess || line.lessWeight || 0);
      summary.netWeight += Number(line.net || 0);
      summary.amount += Number(line.itemTotal || line.amount || 0);
    });
  });
  const rows = [...grouped.values()].sort((left, right) => left.salesman.localeCompare(right.salesman));
  const numeric = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "salesman", label: "SalesMan" },
    numeric("quantity", "QTY", 0),
    numeric("grossWeight", "GrossWt"),
    numeric("stoneWeight", "StoneWt"),
    numeric("mudLess", "Mudless"),
    numeric("touchLess", "TouchLess"),
    numeric("weightLess", "WeightLess"),
    numeric("netWeight", "NetWt"),
    numeric("amount", "Amount")
  ];
  return { columns, rows, gridClass: "exchange-salesman-summary-grid", totals: salesTotalsForColumns(rows, columns) };
}

