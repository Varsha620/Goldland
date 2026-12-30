const PURCHASE_REPORT_OPTIONS = [
  "Purchase Register",
  "Item wise",
  "Salesman Wise",
  "Salesman Summary",
  "Purchase Register-All",
  "Item wise-All",
  "DMD Bulk Purchase - Summary",
  "DMD Bulk Purchase - Details"
];

function purchaseReportScreen() {
  const config = purchaseReportConfig();
  return `
    <div class="classic-report-layout focused-classic-report">
      <section class="classic-stock-report sales-report purchase-report">
        ${purchaseReportToolbar()}
        <header class="classic-report-title sales-report-title purchase-report-title">
          <h3>***MT GOLD LAND***</h3>
          <h4>***MT GOLD LAND***</h4>
          <h2>${escapeHtml(salesReportOptions.purchaseReportOption)}</h2>
          <span>From ${escapeHtml(displaySalesDate(salesReportOptions.from))}&nbsp;&nbsp; To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</span>
        </header>
        ${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function purchaseReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "purchase-report-close"]
  ];
  return `
    <div class="classic-report-toolbar sales-report-toolbar purchase-report-toolbar">
      <div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div>
      <label class="classic-a4"><input type="checkbox" />A4</label>
      <select class="purchase-report-select" data-purchase-report-option aria-label="Purchase report type">
        ${PURCHASE_REPORT_OPTIONS.map((option) => `<option value="${escapeHtml(option)}" ${salesReportOptions.purchaseReportOption === option ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}
      </select>
      ${salesReportOptions.dateOpen ? salesDatePopup() : ""}
    </div>
  `;
}

function purchaseReportConfig() {
  const option = salesReportOptions.purchaseReportOption;
  if (option === "DMD Bulk Purchase - Summary") return purchaseDmdBulkConfig(true);
  if (option === "DMD Bulk Purchase - Details") return purchaseDmdBulkConfig(false);
  const includeAll = option.endsWith("-All");
  const bills = purchaseReportSourceRows(includeAll);
  if (option === "Item wise-All") return purchaseItemWiseAllReportConfig(bills);
  if (option.startsWith("Item wise")) return purchaseItemWiseReportConfig(bills);
  if (option === "Salesman Wise") return purchaseSalesmanWiseReportConfig(bills);
  if (option === "Salesman Summary") return purchaseSalesmanSummaryReportConfig(bills);
  const columns = includeAll ? purchaseRegisterAllColumns() : purchaseRegisterColumns();
  return { columns, rows: bills, gridClass: "purchase-register-grid", totals: salesTotalsForColumns(bills, columns) };
}

function purchaseReportSourceRows(includeAll = false) {
  const sources = reportRecords("bills")
    .filter((bill) => String(bill.type || "").toLowerCase().includes("purchase") && (!sharedWorkspace || bill.type !== "Purchase Return"))
    .map((bill) => ({ record: bill, storage: "bills", view: "Purchase Invoice" }));
  if (includeAll) {
    [
      [reportRecords("directPurchases"), "directPurchases", "Direct Purchase"],
      [reportRecords("diamondPurchases"), "diamondPurchases", "Diamond Purchase"],
      [reportRecords("dmdStonePurchases"), "dmdStonePurchases", "DMD Stone Purchase"]
    ].forEach(([records, storage, view]) => records.forEach((record) => sources.push({ record, storage, view })));
  }
  return sources
    .filter(({ record }) => isDateWithinPeriod(record.date || record.invoiceDate, salesReportOptions.from, salesReportOptions.to))
    .map(({ record: bill, storage, view }) => purchaseReportBillRow(bill, storage, view));
}

function purchaseReportBillRow(bill, storage, view) {
  const sourceLines = (bill.sections?.exchange || []).length ? bill.sections.exchange : (bill.lines || bill.ornamentLines || [bill.line].filter(Boolean));
  const snapshot = bill.reportFinancials;
  const lines = snapshot ? sourceLines : sourceLines.map((line) => normalizeBillLine(line, line.amount || line.itemTotal || 0, bill, "purchase"));
  const partyId = bill.customerId || bill.supplierId || bill.partyId || bill.customerCode || "";
  const party = (state.parties || []).find((item) => item.id === partyId || item.customerId === partyId || item.customerCode === partyId || item.name === bill.customer || item.name === bill.partyName || item.name === bill.supplierName) || {};
  const netWeight = lines.reduce((sum, line) => sum + Number(line.net || 0), 0);
  const billAmount = snapshot?.billAmount ?? lines.reduce((sum, line) => sum + Number(line.itemTotal || line.amount || 0), 0);
  const gst = snapshot?.gstVat ?? lines.reduce((sum, line) => sum + Number(line.tax || 0), 0);
  const cessAmount = snapshot?.cess ?? lines.reduce((sum, line) => sum + Number(line.cessAmount || 0), 0);
  const addition = Number(bill.totals?.addition || bill.addition || 0);
  const discount = Number(bill.totals?.flatDiscount || bill.discount || 0);
  const invoiceTotal = snapshot?.invoiceTotal ?? billAmount + addition - discount + gst + cessAmount;
  return {
    bill,
    lines,
    storage,
    purchaseView: view,
    purchaseSource: purchaseReportSourceLabel(bill, view),
    entryNo: bill.entryNo || bill.invoiceNo || bill.billNo || bill.id,
    referenceNo: bill.refNo || bill.referenceNo || "",
    entryDate: displaySalesDate(bill.date || bill.invoiceDate),
    purchaseMode: bill.paymentMode || (Number(bill.balance || bill.totals?.balance || 0) > 0 ? "Credit" : "Cash"),
    partyId: partyId || party.customerCode || party.id || "",
    partyName: bill.customer || bill.partyName || bill.supplierName || party.name || "",
    partyAddress: bill.customerAddress || bill.address || party.address || party.place || "",
    netWeight,
    billAmount,
    addition,
    discount,
    gst,
    cgst: gst / 2,
    sgst: gst / 2,
    cessAmount,
    invoiceTotal,
    cashPaid: snapshot?.payment ?? snapshot?.cashPayment ?? Number(bill.totals?.cashPaid || bill.totals?.payment || bill.paid || 0),
    balance: snapshot?.accountBalance ?? snapshot?.balance ?? Number(bill.totals?.accountBalance ?? bill.accountBalance ?? bill.balance ?? 0),
    salesman: bill.staffName || bill.preparedBy || "Not Set",
    sourceBillId: bill.id || "",
    sourceEntryNo: bill.entryNo || bill.invoiceNo || "",
    sourceBillNo: bill.billNo || bill.invoiceNo || "",
    sourceSection: "exchange",
    drillTarget: "purchase",
    drillStorage: storage,
    drillView: view
  };
}

function purchaseReportSourceLabel(bill, view) {
  if (view === "Direct Purchase") return "Direct";
  if (view === "Diamond Purchase") return "Diamond";
  if (view === "DMD Stone Purchase") return "DMD Bulk";
  const text = `${bill.purchaseMode || ""} ${bill.type || ""}`.toLowerCase();
  if (text.includes("exchange")) return "Exchange Sales";
  if (text.includes("direct")) return "Direct";
  return "Purchase";
}

function purchaseRegisterColumns() {
  const money = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  return [
    { key: "entryNo", label: "EntryNo" }, { key: "referenceNo", label: "RefNo" }, { key: "entryDate", label: "EDate" },
    { key: "purchaseMode", label: "PurMode" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" },
    { key: "partyAddress", label: "PartyAddress" }, money("netWeight", "NetWeight"), money("billAmount", "BillAmount"),
    money("addition", "Addition"), money("discount", "Discount"), money("gst", "GST"), money("cgst", "CGST", 6),
    money("sgst", "SGST", 6), money("cessAmount", "CessAmt"), money("invoiceTotal", "InvoiceTotal"),
    money("cashPaid", "CashPaid"), money("balance", "Balance")
  ];
}

function purchaseRegisterAllColumns() {
  const columns = purchaseRegisterColumns().filter((column) => column.key !== "netWeight");
  return [{ key: "purchaseSource", label: "Purchase_Mode" }, ...columns];
}

function purchaseItemWiseReportConfig(bills) {
  const rows = bills.flatMap((bill) => bill.lines.map((line) => ({
    ...bill,
    itemName: line.itemName || "",
    description: line.description || line.itemDescription || "",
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
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "entryNo", label: "EntryNo" },
    { key: "entryDate", label: "EDate" },
    { key: "itemName", label: "ItemName" },
    { key: "description", label: "Description" },
    { key: "partyName", label: "PartyName" },
    number("nos", "Nos", 0),
    number("grossWeight", "GrossWeight"),
    number("weightLess", "WeightLess"),
    number("mudLess", "MudLess"),
    number("rate", "Rate"),
    number("stoneCharge", "StoneCharge"),
    number("touchPercentage", "TouchPerc", 2),
    number("touchLess", "TouchLess", 2),
    number("stoneWeight", "StoneWeight"),
    number("netWeight", "NetWeight"),
    number("amount", "Amount")
  ];
  return { columns, rows, gridClass: "purchase-item-wise-grid", totals: salesTotalsForColumns(rows, columns) };
}

function purchaseItemWiseAllReportConfig(bills) {
  const config = purchaseItemWiseReportConfig(bills);
  const rows = config.rows.map((row) => ({
    ...row,
    salesNo: row.bill?.salesNo || row.bill?.salesBillNo || row.bill?.linkedSalesNo || row.bill?.salesEntryNo || ""
  }));
  const detailColumns = config.columns.filter((column) => !["entryNo", "entryDate"].includes(column.key));
  const columns = [
    { key: "purchaseSource", label: "Purchase_Mode" },
    { key: "salesman", label: "Salesman" },
    { key: "entryNo", label: "EntryNo" },
    { key: "salesNo", label: "SalesNo" },
    { key: "entryDate", label: "EDate" },
    ...detailColumns
  ];
  return { columns, rows, gridClass: "purchase-item-wise-all-grid", totals: salesTotalsForColumns(rows, columns) };
}

function purchaseSalesmanWiseReportConfig(bills) {
  const base = purchaseItemWiseReportConfig(bills);
  base.columns = [{ key: "salesman", label: "SalesMan" }, ...base.columns];
  base.rows.sort((left, right) => `${left.salesman}|${left.entryNo}`.localeCompare(`${right.salesman}|${right.entryNo}`));
  base.gridClass = "purchase-salesman-wise-grid";
  base.totals = salesTotalsForColumns(base.rows, base.columns);
  return base;
}

function purchaseSalesmanSummaryReportConfig(bills) {
  const detail = purchaseSalesmanWiseReportConfig(bills);
  const grouped = new Map();
  detail.rows.forEach((row) => {
    if (!grouped.has(row.salesman)) grouped.set(row.salesman, {
      salesman: row.salesman,
      quantity: 0,
      grossWeight: 0,
      stoneWeight: 0,
      mudLess: 0,
      touchLess: 0,
      weightLess: 0,
      netWeight: 0,
      amount: 0
    });
    const target = grouped.get(row.salesman);
    target.quantity += Number(row.nos || 0);
    target.grossWeight += Number(row.grossWeight || 0);
    target.stoneWeight += Number(row.stoneWeight || 0);
    target.mudLess += Number(row.mudLess || 0);
    target.touchLess += Number(row.touchLess || 0);
    target.weightLess += Number(row.weightLess || 0);
    target.netWeight += Number(row.netWeight || 0);
    target.amount += Number(row.amount || 0);
  });
  const rows = [...grouped.values()].sort((left, right) => left.salesman.localeCompare(right.salesman));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "salesman", label: "SalesMan" },
    number("quantity", "QTY", 0),
    number("grossWeight", "GrossWt"),
    number("stoneWeight", "StoneWt"),
    number("mudLess", "Mudless"),
    number("touchLess", "TouchLess"),
    number("weightLess", "WeightLess"),
    number("netWeight", "NetWt"),
    number("amount", "Amount")
  ];
  return { columns, rows, gridClass: "purchase-salesman-summary-grid", totals: salesTotalsForColumns(rows, columns) };
}

function purchaseDmdBulkConfig(summary) {
  const records = [...reportRecords("diamondPurchases"), ...reportRecords("dmdStonePurchases")].filter((record) => isDateWithinPeriod(record.date || record.invoiceDate, salesReportOptions.from, salesReportOptions.to));
  const details = records.flatMap((record) => (record.lines || record.ornamentLines || []).map((line) => ({ entryNo: record.entryNo || record.invoiceNo || record.id, date: displaySalesDate(record.date || record.invoiceDate), supplier: record.supplierName || record.partyName || "", itemName: line.itemName || line.colorType || "Diamond", carat: Number(line.caratCent || line.carat || 0), pieces: Number(line.pcs || line.qty || 0), purchaseRate: Number(line.purchaseRate || line.rate || 0), amount: Number(line.amount || line.itemTotal || 0) })));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  if (!summary) {
    const columns = [{ key: "entryNo", label: "EntryNo" }, { key: "date", label: "EDate" }, { key: "supplier", label: "Supplier" }, { key: "itemName", label: "ItemName" }, number("carat", "Carat"), number("pieces", "Pieces", 0), number("purchaseRate", "PurchaseRate"), number("amount", "Amount")];
    return { columns, rows: details, gridClass: "purchase-dmd-details-grid", totals: salesTotalsForColumns(details, columns) };
  }
  const grouped = new Map();
  details.forEach((row) => { if (!grouped.has(row.supplier)) grouped.set(row.supplier, { supplier: row.supplier, entries: 0, carat: 0, pieces: 0, amount: 0 }); const target = grouped.get(row.supplier); target.entries += 1; target.carat += row.carat; target.pieces += row.pieces; target.amount += row.amount; });
  const rows = [...grouped.values()];
  const columns = [{ key: "supplier", label: "Supplier" }, number("entries", "Entries", 0), number("carat", "Carat"), number("pieces", "Pieces", 0), number("amount", "Amount")];
  return { columns, rows, gridClass: "purchase-dmd-summary-grid", totals: salesTotalsForColumns(rows, columns) };
}

const DIRECT_GOLD_PURCHASE_REPORT_OPTIONS = ["Purchase Register", "Item wise", "Salesman Wise", "Salesman Summary"];

function directGoldPurchaseReportScreen() {
  const config = directGoldPurchaseReportConfig();
  return `
    <div class="classic-report-layout focused-classic-report">
      <section class="classic-stock-report sales-report direct-gold-purchase-report">
        ${directGoldPurchaseReportToolbar()}
        <header class="classic-report-title sales-report-title direct-gold-purchase-report-title">
          <h3>***MT GOLD LAND***</h3>
          <h4>***MT GOLD LAND***</h4>
          <h2>Direct Gold Purchase ${escapeHtml(salesReportOptions.directGoldPurchaseReportOption)}</h2>
          <span>From ${escapeHtml(displaySalesDate(salesReportOptions.from))}&nbsp;&nbsp; To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</span>
        </header>
        ${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function directGoldPurchaseReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "direct-gold-purchase-report-close"]
  ];
  return `
    <div class="classic-report-toolbar sales-report-toolbar direct-gold-purchase-report-toolbar">
      <div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div>
      <label class="classic-a4"><input type="checkbox" />A4</label>
      <select class="direct-gold-purchase-report-select" data-direct-gold-purchase-report-option aria-label="Direct Gold Purchase report type">
        ${DIRECT_GOLD_PURCHASE_REPORT_OPTIONS.map((option) => `<option value="${option}" ${salesReportOptions.directGoldPurchaseReportOption === option ? "selected" : ""}>${option}</option>`).join("")}
      </select>
      ${salesReportOptions.dateOpen ? salesDatePopup() : ""}
    </div>
  `;
}

function directGoldPurchaseReportConfig() {
  const bills = reportRecords("directPurchases")
    .filter((record) => isDateWithinPeriod(record.date || record.invoiceDate, salesReportOptions.from, salesReportOptions.to))
    .map((record) => directGoldPurchaseReportBillRow(record))
    .filter((row) => row.lines.length || row.billAmount || row.invoiceTotal);
  const option = salesReportOptions.directGoldPurchaseReportOption;
  if (option === "Item wise") return directGoldPurchaseItemWiseConfig(bills);
  if (option === "Salesman Wise") return directGoldPurchaseSalesmanWiseConfig(bills);
  if (option === "Salesman Summary") return directGoldPurchaseSalesmanSummaryConfig(bills);
  const columns = directGoldPurchaseRegisterColumns();
  return { columns, rows: bills, gridClass: "direct-gold-purchase-register-grid", totals: salesTotalsForColumns(bills, columns) };
}

function directGoldPurchaseItemWiseConfig(bills) {
  const rows = bills.flatMap((bill) => bill.lines.map((line, index) => {
    const grossWeight = Number(line.gross || 0);
    const stoneWeight = Number(line.stone || 0);
    return {
      ...bill,
      entryNo: bill.entryNo || bill.bill?.entryNo || bill.bill?.invoiceNo || `DP-${index + 1}`,
      entryDate: bill.entryDate || displaySalesDate(bill.bill?.date || bill.bill?.invoiceDate),
      itemName: line.itemName || line.item || line.itemId || "DIRECT GOLD",
      itemId: line.item || line.itemId || itemIdForSalesItem(line.itemName || "DIRECT GOLD") || "DG",
      nos: Number(line.qty || line.nos || 0),
      grossWeight,
      rate: Number(line.rate || line.purchaseRate || 0),
      stoneCharge: Number(line.stoneCharge || line.stoneAmount || 0),
      stoneWeight,
      netWeight: Number(line.net ?? Math.max(0, grossWeight - stoneWeight)),
      amount: Number(line.itemTotal || line.amount || 0)
    };
  }));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "entryNo", label: "EntryNo" },
    { key: "entryDate", label: "EDate" },
    { key: "itemName", label: "ItemName" },
    number("nos", "Nos", 0),
    number("grossWeight", "GrossWeight"),
    number("rate", "Rate"),
    number("stoneCharge", "StoneCharge"),
    number("stoneWeight", "StoneWeight"),
    number("netWeight", "NetWeight"),
    number("amount", "Amount")
  ];
  return { columns, rows, gridClass: "direct-gold-purchase-item-grid", totals: salesTotalsForColumns(rows, columns) };
}

function directGoldPurchaseSalesmanWiseConfig(bills) {
  const detail = directGoldPurchaseItemWiseConfig(bills);
  const rows = detail.rows
    .map((row) => ({ ...row, salesman: row.salesman || row.bill?.staffName || row.bill?.preparedBy || "UNASSIGNED" }))
    .sort((left, right) => `${left.salesman}|${left.entryNo}`.localeCompare(`${right.salesman}|${right.entryNo}`));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "salesman", label: "SalesMan" },
    { key: "entryNo", label: "EntryNo" },
    { key: "entryDate", label: "tDate" },
    { key: "itemId", label: "IID" },
    { key: "itemName", label: "Item_Name" },
    number("nos", "QTY", 0),
    number("grossWeight", "GrossWt"),
    number("stoneWeight", "StoneWt"),
    number("netWeight", "NetWt"),
    number("rate", "Rate"),
    number("amount", "Amount")
  ];
  return { columns, rows, gridClass: "direct-gold-purchase-salesman-grid", totals: salesTotalsForColumns(rows, columns) };
}

function directGoldPurchaseSalesmanSummaryConfig(bills) {
  const detail = directGoldPurchaseSalesmanWiseConfig(bills);
  const grouped = new Map();
  detail.rows.forEach((row) => {
    if (!grouped.has(row.salesman)) grouped.set(row.salesman, {
      salesman: row.salesman,
      quantity: 0,
      grossWeight: 0,
      stoneWeight: 0,
      netWeight: 0,
      amount: 0,
      sourceBillId: row.sourceBillId,
      sourceEntryNo: row.sourceEntryNo,
      sourceBillNo: row.sourceBillNo,
      sourceSection: row.sourceSection,
      drillStorage: row.drillStorage || "directPurchases",
      drillView: row.drillView || "Direct Purchase",
      drillTarget: row.drillTarget || "purchase"
    });
    const target = grouped.get(row.salesman);
    target.quantity += Number(row.nos || 0);
    target.grossWeight += Number(row.grossWeight || 0);
    target.stoneWeight += Number(row.stoneWeight || 0);
    target.netWeight += Number(row.netWeight || 0);
    target.amount += Number(row.amount || 0);
  });
  const rows = [...grouped.values()].sort((left, right) => left.salesman.localeCompare(right.salesman));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "salesman", label: "SalesMan" },
    number("quantity", "QTY", 0),
    number("grossWeight", "GrossWt"),
    number("stoneWeight", "StoneWt"),
    number("netWeight", "NetWt"),
    number("amount", "Amount")
  ];
  return { columns, rows, gridClass: "direct-gold-purchase-salesman-summary-grid", totals: salesTotalsForColumns(rows, columns) };
}

function directGoldPurchaseReportBillRow(bill) {
  const row = purchaseReportBillRow(bill, "directPurchases", "Direct Purchase");
  const party = (state.parties || []).find((item) => item.id === row.partyId || item.customerId === row.partyId || item.customerCode === row.partyId || item.name === row.partyName) || {};
  return {
    ...row,
    purchaseMode: bill.purchaseModeCode ?? bill.modeCode ?? bill.purMode ?? row.purchaseMode,
    gstNumber: bill.gstin || bill.gstNo || party.gstin || party.panGst || ""
  };
}

function directGoldPurchaseRegisterColumns() {
  const money = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  return [
    { key: "entryNo", label: "EntryNo" }, { key: "referenceNo", label: "RefNo" }, { key: "entryDate", label: "EDate" },
    { key: "purchaseMode", label: "PurMode" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" },
    { key: "partyAddress", label: "PartyAddress" }, { key: "gstNumber", label: "GSTNo" }, money("billAmount", "BillAmount"),
    money("addition", "Addition"), money("discount", "Discount"), money("gst", "GST", 2), money("cgst", "CGST", 6),
    money("sgst", "SGST", 6), money("cessAmount", "CessAmt"), money("invoiceTotal", "InvoiceTotal"),
    money("cashPaid", "CashPaid"), money("balance", "Balance")
  ];
}

const DIRECT_GOLD_PURCHASE_RETURN_REPORT_OPTIONS = ["Purchase Return Register", "Item wise", "Salesman Wise", "Salesman Summary"];

function directGoldPurchaseReturnReportScreen() {
  const config = directGoldPurchaseReturnReportConfig();
  return `
    <div class="classic-report-layout focused-classic-report">
      <section class="classic-stock-report sales-report direct-gold-purchase-return-report">
        ${directGoldPurchaseReturnReportToolbar()}
        <header class="classic-report-title sales-report-title direct-gold-purchase-return-report-title">
          <h3>***MT GOLD LAND***</h3>
          <h4>***MT GOLD LAND***</h4>
          <h2>Direct Gold Purchase Return ${escapeHtml(salesReportOptions.directGoldPurchaseReturnReportOption)}</h2>
          <span>From ${escapeHtml(displaySalesDate(salesReportOptions.from))}&nbsp;&nbsp; To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</span>
        </header>
        ${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function directGoldPurchaseReturnReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "direct-gold-purchase-return-report-close"]
  ];
  return `
    <div class="classic-report-toolbar sales-report-toolbar direct-gold-purchase-return-report-toolbar">
      <div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div>
      <label class="classic-a4"><input type="checkbox" />A4</label>
      <select class="direct-gold-purchase-return-report-select" data-direct-gold-purchase-return-report-option aria-label="Direct Gold Purchase Return report type">
        ${DIRECT_GOLD_PURCHASE_RETURN_REPORT_OPTIONS.map((option) => `<option value="${option}" ${salesReportOptions.directGoldPurchaseReturnReportOption === option ? "selected" : ""}>${option}</option>`).join("")}
      </select>
      ${salesReportOptions.dateOpen ? salesDatePopup() : ""}
    </div>
  `;
}

function directGoldPurchaseReturnReportConfig() {
  const bills = reportRecords("directPurchaseReturns")
    .filter((record) => isDateWithinPeriod(record.date || record.invoiceDate, salesReportOptions.from, salesReportOptions.to))
    .map((record) => purchaseReportBillRow(record, "directPurchaseReturns", "Direct Purchase Return"))
    .filter((row) => row.lines.length || row.billAmount || row.invoiceTotal);
  const option = salesReportOptions.directGoldPurchaseReturnReportOption;
  if (option === "Item wise") return directGoldPurchaseReturnItemWiseConfig(bills);
  if (option === "Salesman Wise") return directGoldPurchaseReturnSalesmanWiseConfig(bills);
  if (option === "Salesman Summary") return directGoldPurchaseReturnSalesmanSummaryConfig(bills);
  const columns = directGoldPurchaseReturnRegisterColumns();
  return { columns, rows: bills, gridClass: "direct-gold-purchase-return-register-grid", totals: salesTotalsForColumns(bills, columns) };
}

function directGoldPurchaseReturnRegisterColumns() {
  const money = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  return [
    { key: "entryNo", label: "EntryNo" }, { key: "referenceNo", label: "RefNo" }, { key: "entryDate", label: "EDate" },
    { key: "purchaseMode", label: "PurMode" }, { key: "partyId", label: "PartyID" }, { key: "partyName", label: "PartyName" },
    { key: "partyAddress", label: "PartyAddress" }, money("billAmount", "BillAmount"), money("addition", "Addition"),
    money("discount", "Discount"), money("gst", "GST", 2), money("cgst", "CGST", 6), money("sgst", "SGST", 6),
    money("cessAmount", "CessAmt"), money("invoiceTotal", "InvoiceTotal"), money("cashPaid", "CashPaid"), money("balance", "Balance")
  ];
}

function directGoldPurchaseReturnItemWiseConfig(bills) {
  const config = directGoldPurchaseItemWiseConfig(bills);
  const rows = config.rows.map((row) => ({
    ...row,
    drillStorage: "directPurchaseReturns",
    drillView: "Direct Purchase Return",
    drillTarget: "purchase"
  }));
  return {
    ...config,
    rows,
    gridClass: "direct-gold-purchase-return-item-grid",
    totals: salesTotalsForColumns(rows, config.columns)
  };
}

function directGoldPurchaseReturnSalesmanWiseConfig(bills) {
  const detail = directGoldPurchaseReturnItemWiseConfig(bills);
  const rows = detail.rows
    .map((row) => ({ ...row, salesman: row.salesman || row.bill?.staffName || row.bill?.preparedBy || "UNASSIGNED" }))
    .sort((left, right) => `${left.salesman}|${left.entryNo}`.localeCompare(`${right.salesman}|${right.entryNo}`));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "salesman", label: "SalesMan" },
    { key: "entryNo", label: "EntryNo" },
    { key: "entryDate", label: "tDate" },
    { key: "itemId", label: "IID" },
    { key: "itemName", label: "Item_Name" },
    number("nos", "QTY", 0),
    number("grossWeight", "GrossWt"),
    number("stoneWeight", "StoneWt"),
    number("netWeight", "NetWt"),
    number("rate", "Rate", 0),
    number("amount", "Amount", 0)
  ];
  return { columns, rows, gridClass: "direct-gold-purchase-return-salesman-grid", totals: salesTotalsForColumns(rows, columns) };
}

function directGoldPurchaseReturnSalesmanSummaryConfig(bills) {
  const detail = directGoldPurchaseReturnSalesmanWiseConfig(bills);
  const grouped = new Map();
  detail.rows.forEach((row) => {
    if (!grouped.has(row.salesman)) grouped.set(row.salesman, {
      salesman: row.salesman,
      quantity: 0,
      grossWeight: 0,
      stoneWeight: 0,
      netWeight: 0,
      amount: 0,
      sourceBillId: row.sourceBillId,
      sourceEntryNo: row.sourceEntryNo,
      sourceBillNo: row.sourceBillNo,
      sourceSection: row.sourceSection,
      drillStorage: "directPurchaseReturns",
      drillView: "Direct Purchase Return",
      drillTarget: "purchase"
    });
    const target = grouped.get(row.salesman);
    target.quantity += Number(row.nos || 0);
    target.grossWeight += Number(row.grossWeight || 0);
    target.stoneWeight += Number(row.stoneWeight || 0);
    target.netWeight += Number(row.netWeight || 0);
    target.amount += Number(row.amount || 0);
  });
  const rows = [...grouped.values()].sort((left, right) => left.salesman.localeCompare(right.salesman));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "salesman", label: "SalesMan" },
    number("quantity", "QTY", 0),
    number("grossWeight", "GrossWt"),
    number("stoneWeight", "StoneWt"),
    number("netWeight", "NetWt"),
    number("amount", "Amount")
  ];
  return { columns, rows, gridClass: "direct-gold-purchase-return-salesman-summary-grid", totals: salesTotalsForColumns(rows, columns) };
}

const PURCHASE_RETURN_REPORT_OPTIONS = ["Purchase Return Register", "Purchase Return Report"];

function diamondSalesReportScreen() {
  const config = diamondSalesReportConfig();
  return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report diamond-sales-report">${diamondSalesReportToolbar()}<header class="classic-report-title sales-report-title"><h3>***MT GOLD LAND***</h3><h4>M.T.PLAZA,OOTY ROAD</h4><h2>Diamond Sales Report From ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2></header>${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}</section></div>`;
}

function diamondSalesReportToolbar() {
  const tools = [["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"], ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "diamond-sales-report-close"]];
  return `<div class="classic-report-toolbar sales-report-toolbar diamond-sales-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><div class="diamond-sales-mode"><label><input type="radio" name="diamond-sales-mode" value="detailed" data-diamond-sales-mode ${salesReportOptions.diamondSalesMode === "detailed" ? "checked" : ""}/> Detailed</label><label><input type="radio" name="diamond-sales-mode" value="summary" data-diamond-sales-mode ${salesReportOptions.diamondSalesMode === "summary" ? "checked" : ""}/> Summary</label></div>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function diamondSalesDetailRows() {
  const rows = salesReportSourceRows("Sales").filter((row) => row.category === "Diamond" || /diamond|talia/i.test(`${row.itemName} ${row.description}`)).map((row) => {
    const clean = normalizeBillLine(row.bill?.sections?.sales?.find((line) => (line.id || line.barcode) === (row.bill?.sections?.sales?.[row.sl - 1]?.id || row.barcode)) || row.bill?.sections?.sales?.[row.sl - 1] || {}, 0, row.bill, "sales");
    const taxable = Number(row.taxable || Math.max(0, row.amount - row.tax));
    return {
      ...row, branchEntryNo: row.branchEntryNo, salesman: row.staffName || "", itemDescription: row.description || "", quantity: row.qty,
      entryDate: row.date,
      grossWeight: row.gross, stoneWeight: row.stone, netWeight: row.net, stoneCharge: row.stoneCharge, vaPercent: row.va,
      mcPerGram: row.mcPerGm, makingCharge: row.mc, taxAmount: row.tax, cessAmount: row.cess, discountAmount: row.discount,
      additionalAmount: Number(clean.addition || 0), diamondAmount: row.dmdAmount, taxable, lineAmount: row.amount,
      diamondCarat: Number(clean.dmdWgt || 0), diamondCaratType: clean.dmdCaratType || "Cnt", diamondPieces: Number(clean.dmdPcs || 0), diamondLineAmount: Number(clean.dmdAmount || row.dmdAmount || 0),
      drillTarget: "sales", drillStorage: "bills", drillView: "Sales Invoice"
    };
  });
  if (sharedWorkspace) for (const bill of reportRecords("dmdWholesales")) {
    if (!isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to)) continue;
    for (const [index, line] of bill.lines.entries()) {
      const stone = bill.diamondLines?.find((item) => item.barcode === line.barcode);
      rows.push({ bill, entryNo: bill.entryNo, branchEntryNo: salesBranchEntryNo(bill, index), date: bill.date, entryDate: bill.date,
        salesman: bill.preparedBy, customer: bill.customer, itemId: line.itemId, itemName: line.itemName,
        itemDescription: line.itemDescription, barcode: line.barcode, quantity: line.qty,
        grossWeight: line.gross, stoneWeight: line.colourStoneWt, netWeight: line.netWeight, rate: line.rateRtgs,
        mcPerGram: line.mcGrm, makingCharge: line.makingCharge, diamondCarat: line.diamondWtCent, diamondCaratType: "Cnt",
        diamondPieces: stone?.pcs, diamondAmount: line.diamondAmount, diamondLineAmount: line.diamondAmount,
        taxable: line.amount, lineAmount: line.amount, sourceBillId: bill.id, sourceEntryNo: bill.entryNo,
        sourceBillNo: bill.invoiceNo, drillTarget: "sales", drillStorage: "dmdWholesales", drillView: "DMD Sales WholeSales" });
    }
  }
  return rows;
}

function diamondSalesReportConfig() {
  const details = diamondSalesDetailRows();
  const number = (key, label, decimals = 2) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  if (salesReportOptions.diamondSalesMode === "summary") {
    const rows = [...details.reduce((grouped, row) => {
      const key = row.sourceBillId || row.entryNo;
      if (!grouped.has(key)) grouped.set(key, { ...row, quantity: 0, grossWeight: 0, stoneWeight: 0, netWeight: 0, diamondCarat: 0, diamondAmount: 0, taxable: 0, lineAmount: 0 });
      const target = grouped.get(key); ["quantity", "grossWeight", "stoneWeight", "netWeight", "diamondCarat", "diamondAmount", "taxable", "lineAmount"].forEach((field) => { target[field] += Number(row[field] || 0); });
      return grouped;
    }, new Map()).values()];
    const columns = [{ key: "entryNo", label: "Eno" }, { key: "entryDate", label: "Date" }, { key: "salesman", label: "SmanName" }, { key: "customer", label: "Customer" }, number("quantity", "Qty", 0), number("grossWeight", "Gross_Weight", 3), number("stoneWeight", "stone_Weight", 3), number("netWeight", "Net_Weight", 3), number("diamondCarat", "DmdCarat", 3), number("diamondAmount", "Diamond"), number("taxable", "Taxable"), number("lineAmount", "Amount")];
    return { columns, rows, gridClass: "diamond-sales-summary-grid", totals: salesTotalsForColumns(rows, columns) };
  }
  const columns = [
    { key: "entryNo", label: "Eno" }, { key: "branchEntryNo", label: "BRANCHEno" }, { key: "date", label: "Date" }, { key: "salesman", label: "SmanName" },
    { key: "itemId", label: "itemId" }, { key: "itemName", label: "item_Name" }, { key: "itemDescription", label: "item_desc" }, { key: "barcode", label: "barcode" },
    number("quantity", "qty", 0), number("grossWeight", "Gross_Weight", 3), number("stoneWeight", "stone_Weight", 3), number("netWeight", "Net_Weight", 3),
    number("stoneCharge", "Stone_Charge"), number("vaPercent", "Va_Perc"), number("mcPerGram", "mcPerGrm"), number("makingCharge", "MC"), number("rate", "Rate"),
    number("taxAmount", "TaxAmt"), number("cessAmount", "CessAmt"), number("discountAmount", "Discount"), number("additionalAmount", "Additional"),
    number("diamondAmount", "Diamond"), number("taxable", "Taxable"), number("lineAmount", "Amount"), number("diamondCarat", "DmdCarat", 3),
    { key: "diamondCaratType", label: "dmdCarat" }, number("diamondPieces", "dmdPcs", 0), number("diamondLineAmount", "dmdAmt")
  ];
  return { columns, rows: details, gridClass: "diamond-sales-detail-grid", totals: salesTotalsForColumns(details, columns) };
}

const DIAMOND_PURCHASE_REPORT_OPTIONS = [
  "Purchase Register", "Purchase Report", "Diamond Report", "SR/OP/LP Report", "SR/OP/LP Report Summary",
  "SR/OP/LP Diamond Report", "SR/OP/LP Diamond Report Summary", "Summary Report"
];

function diamondPurchaseReportScreen() {
  const config = diamondPurchaseReportConfig();
  return `
    <div class="classic-report-layout focused-classic-report">
      <section class="classic-stock-report sales-report diamond-purchase-report">
        ${diamondPurchaseReportToolbar()}
        <header class="classic-report-title sales-report-title diamond-purchase-report-title">
          <h3>***MT GOLD LAND***</h3><h4>***MT GOLD LAND***</h4>
          <h2>${escapeHtml(salesReportOptions.diamondPurchaseReportOption)}&nbsp;&nbsp; [From ${escapeHtml(displaySalesDate(salesReportOptions.from))}&nbsp;&nbsp; To ${escapeHtml(displaySalesDate(salesReportOptions.to))} ]</h2>
        </header>
        ${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function diamondPurchaseReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "diamond-purchase-report-close"]
  ];
  return `<div class="classic-report-toolbar sales-report-toolbar diamond-purchase-report-toolbar"><div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div><label class="classic-a4"><input type="checkbox" />A4</label><select class="diamond-purchase-report-select" data-diamond-purchase-report-option aria-label="Diamond Purchase report type">${DIAMOND_PURCHASE_REPORT_OPTIONS.map((option) => `<option value="${option}" ${salesReportOptions.diamondPurchaseReportOption === option ? "selected" : ""}>${option}</option>`).join("")}</select>${salesReportOptions.dateOpen ? salesDatePopup() : ""}</div>`;
}

function diamondPurchaseRegisterRow(bill) {
  const totals = bill.reportFinancials || diamondPurchaseFinancials(bill, normalizeDmdWholesaleLine);
  const billAmount = totals.ornamentAmount, diamondAmount = totals.diamondAmount;
  const addition = totals.addition, discount = totals.discount;
  const tax = dmdMoneySum([totals.gst, totals.tcs, -totals.tds]);
  const invoiceTotal = totals.invoiceTotal, cashPaid = Number(bill.cashPayment || 0);
  return {
    bill, entryNo: bill.entryNo || bill.id, referenceNo: bill.refNo || "", entryDate: displaySalesDate(bill.date), purchaseMode: bill.paymentMode || "Credit",
    invoiceNo: bill.invoiceNo || "", invoiceDate: displaySalesDate(bill.invoiceDate || bill.date), partyName: bill.supplierSmith || bill.partyName || "",
    billAmount, addition, discount, tax, diamondAmount, invoiceTotal, cashPaid, billBalance: totals.balance,
    sourceBillId: bill.id || "", sourceEntryNo: bill.entryNo || "", sourceBillNo: bill.invoiceNo || "", sourceSection: "diamond",
    drillTarget: "purchase", drillStorage: "diamondPurchases", drillView: "Diamond Purchase"
  };
}

function diamondPurchaseReportConfig() {
  const rows = reportRecords("diamondPurchases").filter((bill) => isDateWithinPeriod(bill.date || bill.invoiceDate, salesReportOptions.from, salesReportOptions.to)).map(diamondPurchaseRegisterRow);
  if (salesReportOptions.diamondPurchaseReportOption === "Purchase Report") return diamondPurchaseDetailReportConfig(rows);
  if (salesReportOptions.diamondPurchaseReportOption === "Diamond Report") return diamondPurchaseDiamondReportConfig(rows);
  if (salesReportOptions.diamondPurchaseReportOption === "SR/OP/LP Report") return diamondSrOpLpReportConfig(false, false);
  if (salesReportOptions.diamondPurchaseReportOption === "SR/OP/LP Report Summary") return diamondSrOpLpReportConfig(true, false);
  if (salesReportOptions.diamondPurchaseReportOption === "SR/OP/LP Diamond Report") return diamondSrOpLpReportConfig(false, true);
  if (salesReportOptions.diamondPurchaseReportOption === "SR/OP/LP Diamond Report Summary") return diamondSrOpLpReportConfig(true, true);
  if (salesReportOptions.diamondPurchaseReportOption === "Summary Report") return diamondPurchaseSummaryReportConfig(rows);
  const columns = diamondPurchaseRegisterColumns();
  return { columns, rows, gridClass: "diamond-purchase-register-grid", totals: salesTotalsForColumns(rows, columns) };
}

function diamondSrOpLpDetailRows() {
  return reportRecords("dmdWholesales")
    .filter((bill) => isDateWithinPeriod(bill.date || bill.invoiceDate, salesReportOptions.from, salesReportOptions.to))
    .flatMap((bill) => (bill.ornamentLines || []).map((line, index) => {
      const diamond = (bill.diamondLines || []).find((item) => item.barcode && item.barcode === line.barcode) || (bill.diamondLines || [])[index] || {};
      const grossWeight = Number(line.gross || 0), stoneWeight = Number(line.stone || 0), netWeight = Number(line.netWeight ?? Math.max(0, grossWeight - stoneWeight));
      const qty = Number(line.nos || 0), goldRate = Number(line.goldRate || 0), goldBasis = line.salesType === "Nos" ? qty : netWeight;
      const stonePrice = Number(line.stonePrice || 0), va = Number(line.va || 0), purchaseMc = Number(line.purMc || 0);
      const diamondWeight = Number(diamond.caratCent || line.dmdWgt || 0), caratCentRate = Number(diamond.purchaseRate || line.stnSPrice || 0);
      const diamondAmount = Number(diamond.amount || diamondWeight * caratCentRate);
      const base = goldBasis * goldRate + (goldBasis * goldRate * va / 100) + stoneWeight * stonePrice + purchaseMc + diamondAmount;
      const gstAmount = base * (Number(bill.gstPct || 0) / 100), total = base + gstAmount;
      const employee = (state.staffs || []).find((staff) => staff.name === bill.preparedBy) || {};
      const salesDiamondAmount = Number(line.dmdSalesAmount || diamond.sellingAmount || diamondWeight * Number(diamond.sellingRate || line.dmdSalesRate || 0));
      return {
        bill, entryType: bill.entryType || "DMDLP", entryNo: bill.entryNo || bill.id, entryDate: displaySalesDate(bill.date || bill.invoiceDate),
        partyName: bill.partyName || bill.customer || "", employeeId: bill.employeeId || employee.id || employee.code || "", employeeName: bill.preparedBy || employee.name || "",
        itemId: line.itemId || "", itemName: line.itemName || "", description: line.itemDescription || "", barcode: line.barcode || "", qty,
        grossWeight, stoneWeight, netWeight, stonePrice, va, goldRate, purchaseMc, diamondWeight, caratCentRate, diamondAmount, gstAmount, total,
        saleStonePrice: Number(line.saleStonePrice || line.salesStonePrice || 0), salesMc: Number(line.salesMc || 0), diamondSalesAmount: salesDiamondAmount,
        diamondType: diamond.ct || line.dmdType || "Cnt", diamondPieces: Number(diamond.pcs || line.dmdPcs || 0),
        colorType: diamond.colorType || line.colorType || "", colorScale: diamond.colorScale || line.colorScale || "", dmdShape: diamond.shape || line.dmdShape || "",
        dmdCut: diamond.cut || line.dmdCut || "", dmdClarity: diamond.clarity || line.dmdClarity || "", dmdSieve: diamond.sieveSize || line.dmdSieve || "",
        sourceBillId: bill.id || "", sourceEntryNo: bill.entryNo || "", sourceBillNo: bill.invoiceNo || "", sourceSection: "dmd-wholesale",
        drillTarget: "sales", drillStorage: "dmdWholesales", drillView: "DMD Sales WholeSales"
      };
    }));
}

function diamondSrOpLpReportConfig(summary = false, diamondView = false) {
  const detailRows = diamondSrOpLpDetailRows();
  const rows = summary ? [...detailRows.reduce((grouped, row) => {
    if (!grouped.has(row.sourceBillId || row.entryNo)) grouped.set(row.sourceBillId || row.entryNo, { ...row });
    else {
      const target = grouped.get(row.sourceBillId || row.entryNo);
      ["qty", "grossWeight", "stoneWeight", "netWeight", "stonePrice", "va", "purchaseMc", "diamondWeight", "caratCentRate", "diamondAmount", "gstAmount", "total", "saleStonePrice", "salesMc", "diamondSalesAmount", "diamondPieces"].forEach((key) => { target[key] += Number(row[key] || 0); });
    }
    return grouped;
  }, new Map()).values()] : detailRows;
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  let columns;
  if (diamondView) columns = [
    { key: "entryType", label: "EntryType" }, { key: "partyName", label: "partyName" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "Date" },
    { key: "employeeId", label: "empid" }, { key: "employeeName", label: "EmpName" },
    ...(!summary ? [{ key: "itemId", label: "ItemID" }, { key: "itemName", label: "Item_Name" }, { key: "barcode", label: "Barcode" }] : []),
    number("qty", "Qty", 0), number("grossWeight", "Gross"), number("stoneWeight", "Stone"), number("netWeight", "Net"), number("stonePrice", "Stone_Price", 2),
    number("purchaseMc", "PurchaseMC", 2), number("diamondWeight", "DMDCarat"), ...(!summary ? [{ key: "diamondType", label: "Type" }] : []), number("diamondPieces", "DMD_Pcs", 0),
    ...(!summary ? [number("goldRate", "GoldRate", 2)] : []), number("diamondAmount", "SaleAmount", 2), number("salesMc", "SaleMc", 2),
    number("diamondAmount", "PRate", 2), number("diamondSalesAmount", "SRate", 2),
    ...(!summary ? [{ key: "colorType", label: "ColorType" }, { key: "colorScale", label: "ColorScale" }, { key: "dmdShape", label: "DMDShape" }, { key: "dmdCut", label: "DMDcut" }, { key: "dmdClarity", label: "DMDClarity" }, { key: "dmdSieve", label: "DMDSieve" }] : [])
  ]; else columns = [
    { key: "entryType", label: "EntryType" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "Date" },
    ...(summary ? [{ key: "partyName", label: "PartyName" }] : []), { key: "employeeId", label: "empid" }, { key: "employeeName", label: "EmpName" },
    ...(!summary ? [{ key: "itemId", label: "ItemId" }, { key: "itemName", label: "Item_Name" }, { key: "description", label: "Description" }, { key: "barcode", label: "Barcode" }] : []),
    number("qty", "Qty", 0), number("grossWeight", "GrossWeight"), number("stoneWeight", "StoneWeight"), number("netWeight", "NetWeight"), number("stonePrice", "StonePrice"), number("va", "VA", 2),
    ...(!summary ? [number("goldRate", "GoldRate"), number("purchaseMc", "PurchaseMC")] : []), number("diamondWeight", "DmdWeight"), number("caratCentRate", "Crt_CntRate"),
    number("diamondAmount", "DmdAmount"), number("gstAmount", "GstAmount"), number("total", "Total"), number("saleStonePrice", "SaleStonePrice"), number("salesMc", "SalesMC"), number("diamondSalesAmount", "DmdSalesAmount")
  ];
  return { columns, rows, gridClass: diamondView ? "diamond-sr-diamond-grid" : "diamond-sr-report-grid", totals: salesTotalsForColumns(rows, columns) };
}

function diamondPurchaseSummaryReportConfig(registerRows) {
  const rows = registerRows.map((row) => {
    const bill = row.bill, ornamentLines = bill.ornamentLines || [];
    const gross = ornamentLines.reduce((sum, line) => sum + Number(line.gross || 0), 0), stone = ornamentLines.reduce((sum, line) => sum + Number(line.stone || 0), 0);
    const net = ornamentLines.reduce((sum, line) => sum + Number(line.netWeight ?? Math.max(0, Number(line.gross || 0) - Number(line.stone || 0))), 0);
    const diamondLines = bill.diamondLines || [];
    // Diamond detail rows describe the same stones referenced by ornament lines.
    // Prefer their authoritative carat/cent total and only fall back to the
    // ornament-level value, otherwise the summary can count the stones twice.
    const caratCent = diamondLines.length
      ? diamondLines.reduce((sum, line) => sum + Number(line.caratCent || 0), 0)
      : ornamentLines.reduce((sum, line) => sum + Number(line.dmdWgt || 0), 0);
    return { ...row, type: "DMD Purchase", branchEntryNo: row.entryNo, gross, stone, net, caratCent, tcsAmount: Number(bill.tcsPct || 0) * (row.billAmount + row.diamondAmount + row.addition - row.discount) / 100, tdsAmount: Number(bill.tdsPct || 0) * (row.billAmount + row.diamondAmount + row.addition - row.discount) / 100, hallmarking: Number(bill.hallmarking || 0), certification: Number(bill.certification || 0), gstHcAmount: Number(bill.gstHcAmount || 0) };
  });
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "type", label: "Type" }, { key: "branchEntryNo", label: "branchEno" }, { key: "entryDate", label: "entryDate" }, { key: "purchaseMode", label: "pMode" },
    { key: "invoiceNo", label: "invNo" }, { key: "invoiceDate", label: "invDate" }, { key: "partyName", label: "partyName" },
    number("gross", "Gross"), number("stone", "Stone"), number("net", "Net"), number("caratCent", "Crt/Cnt"), number("diamondAmount", "DmdAmount"),
    number("billAmount", "billAmt"), number("addition", "addition"), number("discount", "discount"), number("tax", "gst"), number("tcsAmount", "Tcs_Amt"), number("tdsAmount", "Tds_Amt"),
    number("hallmarking", "HallMarking"), number("certification", "Certification"), number("gstHcAmount", "GST_HC_Amt"), number("invoiceTotal", "invTotal")
  ];
  return { columns, rows, gridClass: "diamond-purchase-summary-grid", totals: salesTotalsForColumns(rows, columns) };
}

function diamondPurchaseDiamondReportConfig(bills) {
  const purchaseDetail = diamondPurchaseDetailReportConfig(bills);
  const rows = purchaseDetail.rows.map((row) => {
    const line = (row.bill?.ornamentLines || []).find((item) => item.barcode === row.barcode) || {};
    const descriptionPieces = String(row.description || "").match(/(\d+)\s*pcs/i);
    const dmdPieces = Number(line.dmdPcs || line.pcs || descriptionPieces?.[1] || 0);
    const salesDiamondAmount = Number(line.dmdSalesAmount || (row.diamondWeight * Number(line.dmdSalesRate || row.caratCentRate || 0)));
    return {
      ...row,
      partyName: row.partyName || row.bill?.supplierSmith || row.bill?.partyName || "",
      dmdCarat: row.diamondWeight,
      dmdType: line.dmdType || line.ct || "Cnt",
      dmdPieces,
      saleAmount: row.diamondAmount,
      saleMc: row.salesMc,
      purchaseRate: row.diamondAmount,
      salesRate: salesDiamondAmount,
      colorType: line.colorType || "",
      colorScale: line.colorScale || "",
      dmdShape: line.dmdShape || line.shape || "",
      dmdCut: line.dmdCut || line.cut || "",
      dmdClarity: line.dmdClarity || line.clarity || "",
      dmdSieve: line.dmdSieve || line.sieveSize || ""
    };
  });
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "partyName", label: "partyName" }, { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "Date" },
    { key: "itemId", label: "ItemID" }, { key: "itemName", label: "Item_Name" }, { key: "barcode", label: "Barcode" },
    number("qty", "Qty", 0), number("grossWeight", "Gross"), number("stoneWeight", "Stone"), number("netWeight", "Net"),
    number("stonePrice", "Stone_Price", 2), number("purchaseMc", "PurchaseMC", 2), number("dmdCarat", "DMDCarat"),
    { key: "dmdType", label: "Type" }, number("dmdPieces", "DMD_Pcs", 0), number("goldRate", "GoldRate", 2),
    number("saleAmount", "SaleAmount", 2), number("saleMc", "SaleMc", 2), number("purchaseRate", "PRate", 2), number("salesRate", "SRate", 2),
    { key: "colorType", label: "ColorType" }, { key: "colorScale", label: "ColorScale" }, { key: "dmdShape", label: "DMDShape" },
    { key: "dmdCut", label: "DMDcut" }, { key: "dmdClarity", label: "DMDClarity" }, { key: "dmdSieve", label: "DMDSieve" }
  ];
  return { columns, rows, gridClass: "diamond-purchase-diamond-grid", totals: salesTotalsForColumns(rows, columns) };
}

function diamondPurchaseDetailReportConfig(bills) {
  const rows = bills.flatMap((parent) => (parent.bill.ornamentLines || []).map((line) => {
    const grossWeight = Number(line.gross || 0), stoneWeight = Number(line.stone || 0);
    const netWeight = Number(line.netWeight ?? Math.max(0, grossWeight - stoneWeight));
    const stonePrice = Number(line.stonePrice || 0), va = Number(line.va || 0), goldRate = Number(line.goldRate || 0);
    const purchaseMc = Number(line.purMc || line.purchaseMc || 0), diamondWeight = Number(line.dmdWgt || 0);
    const caratCentRate = Number(line.stnSPrice || line.caratCentRate || 0);
    const diamondAmount = Number(line.diamondAmount || diamondWeight * caratCentRate);
    const goldAmount = (line.salesType === "Nos" ? Number(line.nos || 0) : netWeight) * goldRate;
    const stoneAmount = stoneWeight * stonePrice;
    const baseAmount = goldAmount + goldAmount * (va / 100) + stoneAmount + purchaseMc + diamondAmount;
    const gstAmount = baseAmount * (Number(parent.bill.gstPct || 0) / 100);
    const total = baseAmount + gstAmount;
    const saleStonePrice = Number(line.saleStonePrice || line.salesStonePrice || 0);
    const salesMc = Number(line.salesMc || 0);
    const diamondSalesAmount = Number(line.dmdSalesAmount || diamondWeight * Number(line.dmdSalesRate || line.salesDiamondRate || 0));
    return {
      ...parent,
      itemId: line.itemId || "", itemName: line.itemName || "", description: line.itemDescription || "", barcode: line.barcode || "",
      qty: Number(line.nos || 0), grossWeight, stoneWeight, netWeight, stonePrice, va, goldRate, purchaseMc,
      diamondWeight, caratCentRate, diamondAmount, gstAmount, total, saleStonePrice, salesMc, diamondSalesAmount
    };
  }));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "entryNo", label: "EntryNo" }, { key: "entryDate", label: "Date" }, { key: "itemId", label: "ItemId" },
    { key: "itemName", label: "Item_Name" }, { key: "description", label: "Description" }, { key: "barcode", label: "Barcode" },
    number("qty", "Qty", 0), number("grossWeight", "GrossWeight"), number("stoneWeight", "StoneWeight"), number("netWeight", "NetWeight"),
    number("stonePrice", "StonePrice"), number("va", "VA%", 2), number("goldRate", "GoldRate"), number("purchaseMc", "PurchaseMC"),
    number("diamondWeight", "DmdWeight"), number("caratCentRate", "Crt/CntRate"), number("diamondAmount", "DmdAmount"),
    number("gstAmount", "GstAmount"), number("total", "Total"), number("saleStonePrice", "SaleStonePrice"),
    number("salesMc", "SalesMC"), number("diamondSalesAmount", "DmdSalesAmount")
  ];
  return { columns, rows, gridClass: "diamond-purchase-detail-grid", totals: salesTotalsForColumns(rows, columns) };
}

function diamondPurchaseRegisterColumns() {
  const money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  return [
    { key: "entryNo", label: "EntryNo" }, { key: "referenceNo", label: "RefNo" }, { key: "entryDate", label: "Entry_Date" },
    { key: "purchaseMode", label: "Purchase_Mode" }, { key: "invoiceNo", label: "InvNo" }, { key: "invoiceDate", label: "InvDate" },
    { key: "partyName", label: "Party_Name" }, money("billAmount", "Bill_Amt"), money("addition", "Addition"), money("discount", "Discount"),
    money("tax", "Tax"), money("diamondAmount", "DmdAmt"), money("invoiceTotal", "InvTotal"), money("cashPaid", "Cash_Paid"), money("billBalance", "Bill_Balance")
  ];
}

function purchaseReturnReportScreen() {
  const config = purchaseReturnReportConfig();
  return `
    <div class="classic-report-layout focused-classic-report">
      <section class="classic-stock-report sales-report purchase-return-report">
        ${purchaseReturnReportToolbar()}
        <header class="classic-report-title sales-report-title purchase-return-report-title">
          <h3>***MT GOLD LAND***</h3>
          <h4>***MT GOLD LAND***</h4>
          <h2>${escapeHtml(salesReportOptions.purchaseReturnReportOption)}</h2>
          <span>From ${escapeHtml(displaySalesDate(salesReportOptions.from))}&nbsp;&nbsp; To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</span>
        </header>
        ${salesReportOptions.shown ? salesReportTable(config.columns, config.rows, config.gridClass, config.totals) : salesReportBlankState()}
      </section>
    </div>
  `;
}

function purchaseReturnReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "purchase-return-report-close"]
  ];
  return `
    <div class="classic-report-toolbar sales-report-toolbar purchase-return-report-toolbar">
      <div class="classic-tool-buttons">${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}</div>
      <label class="classic-a4"><input type="checkbox" />A4</label>
      <select class="purchase-return-report-select" data-purchase-return-report-option aria-label="Purchase Return report type">
        ${PURCHASE_RETURN_REPORT_OPTIONS.map((option) => `<option value="${option}" ${salesReportOptions.purchaseReturnReportOption === option ? "selected" : ""}>${option}</option>`).join("")}
      </select>
      ${salesReportOptions.dateOpen ? salesDatePopup() : ""}
    </div>
  `;
}

function purchaseReturnReportConfig() {
  const bills = purchaseReturnReportSourceRows();
  if (salesReportOptions.purchaseReturnReportOption === "Purchase Return Report") return purchaseReturnDetailConfig(bills);
  const columns = purchaseReturnRegisterColumns();
  return { columns, rows: bills, gridClass: "purchase-return-register-grid", totals: salesTotalsForColumns(bills, columns) };
}

function purchaseReturnReportSourceRows() {
  const sources = [];
  reportRecords("bills").filter((bill) => {
    const type = String(bill.type || "").toLowerCase();
    return type.includes("purchase") && type.includes("return");
  }).forEach((record) => sources.push({ record, storage: "bills", view: "Purchase Return" }));
  reportRecords("directPurchaseReturns").forEach((record) => sources.push({ record, storage: "directPurchaseReturns", view: "Direct Purchase Return" }));
  reportRecords("diamondPurchaseReturns").forEach((record) => sources.push({ record, storage: "diamondPurchaseReturns", view: "Diamond Purchase Return" }));
  return sources
    .filter(({ record }) => isDateWithinPeriod(record.date || record.invoiceDate, salesReportOptions.from, salesReportOptions.to))
    .map(({ record, storage, view }) => purchaseReturnReportBillRow(record, storage, view))
    .filter((row) => row.lines.length || row.billAmount || row.invoiceTotal);
}

function purchaseReturnReportBillRow(bill, storage, view) {
  const sourceLines = (bill.sections?.exchange || []).length ? bill.sections.exchange : (bill.lines || bill.ornamentLines || bill.diamondLines || [bill.line].filter(Boolean));
  const snapshot = bill.reportFinancials;
  const lines = snapshot ? sourceLines : sourceLines.map((line) => normalizeBillLine(line, line.amount || line.itemTotal || 0, bill, "purchase-return"));
  const partyId = bill.customerId || bill.supplierId || bill.partyId || bill.customerCode || "";
  const party = (state.parties || []).find((item) => item.id === partyId || item.customerId === partyId || item.customerCode === partyId || item.name === bill.customer || item.name === bill.partyName || item.name === bill.supplierName) || {};
  const billAmount = lines.reduce((sum, line) => sum + Number(line.itemTotal || line.amount || 0), 0) || Number(bill.billAmount || bill.total || 0);
  const gst = lines.reduce((sum, line) => sum + Number(line.tax || 0), 0) || Number(bill.gst || bill.taxAmount || 0);
  const addition = Number(bill.totals?.addition || bill.addition || 0);
  const discount = Number(bill.totals?.flatDiscount || bill.discount || 0);
  const invoiceTotal = snapshot?.invoiceTotal ?? billAmount + addition - discount + gst;
  const entryMode = bill.paymentMode || bill.entryMode || "Cash";
  const explicitCash = bill.totals?.cashPaid ?? bill.totals?.payment ?? bill.paid;
  const cashPaid = Number(explicitCash ?? (String(entryMode).toLowerCase() === "cash" ? invoiceTotal : 0));
  const explicitBalance = bill.totals?.accountBalance ?? bill.accountBalance ?? bill.balance;
  const balance = Number(explicitBalance ?? Math.max(0, invoiceTotal - cashPaid));
  return {
    bill,
    lines,
    billNo: bill.billNo || bill.entryNo || bill.invoiceNo || bill.id,
    branchEntryNo: bill.entryNo || bill.returnEntryNo || bill.billNo || "",
    referenceNo: bill.refNo || bill.referenceNo || "",
    entryDate: displaySalesDate(bill.date || bill.invoiceDate),
    entryMode,
    partyId: partyId || party.customerCode || party.id || "",
    ledgerName: bill.ledgerName || bill.cashAccount || bill.accountName || "Cash in Hand",
    partyName: bill.customer || bill.partyName || bill.supplierName || party.name || "",
    partyAddress: bill.customerAddress || bill.address || party.address || party.place || "",
    billAmount,
    addition,
    discount,
    gst,
    cgst: gst / 2,
    sgst: gst / 2,
    invoiceTotal,
    cashPaid,
    balance,
    sourceBillId: bill.id || "",
    sourceEntryNo: bill.entryNo || bill.returnEntryNo || bill.invoiceNo || "",
    sourceBillNo: bill.billNo || bill.invoiceNo || "",
    sourceSection: "exchange",
    drillTarget: "purchase",
    drillStorage: storage,
    drillView: view
  };
}

function purchaseReturnRegisterColumns() {
  const money = (key, label, decimals = 2) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, decimals) });
  return [
    { key: "billNo", label: "BillNo" }, { key: "branchEntryNo", label: "BranchENo" }, { key: "referenceNo", label: "RefNo" },
    { key: "entryDate", label: "EDate" }, { key: "entryMode", label: "EMode" }, { key: "partyId", label: "PartyID" },
    { key: "ledgerName", label: "LedgerName" }, { key: "partyName", label: "PartyName" }, { key: "partyAddress", label: "PartyAddress" },
    money("billAmount", "BillAmount"), money("addition", "Addition"), money("discount", "Discount"), money("gst", "GST"),
    money("cgst", "CGST"), money("sgst", "SGST"), money("invoiceTotal", "InvoiceTotal"), money("cashPaid", "CashPaid"), money("balance", "Balance")
  ];
}

function purchaseReturnDetailConfig(bills) {
  const rows = bills.flatMap((bill) => bill.lines.map((line) => {
    const grossWeight = Number(line.gross || 0);
    const stoneWeight = Number(line.stone || 0);
    const mudLess = Number(line.mudLess || 0);
    const lossPercentage = Number(line.lessPct || line.weightLessPct || 0);
    const weightLess = Number(line.weightLess || line.lessWeight || 0);
    const touchLess = Number(line.touchLess || 0);
    const calculatedNet = Math.max(0, grossWeight - stoneWeight - mudLess - weightLess - touchLess);
    return {
      ...bill,
      itemId: line.item || line.itemId || "",
      itemName: line.itemName || "",
      itemDescription: line.description || line.itemDescription || "",
      itemType: line.itemType || line.goldType || itemCategoryForName(line.itemName) || "",
      quantity: Number(line.qty || 0),
      grossWeight,
      stoneWeight,
      mudLess,
      lossPercentage,
      weightLess,
      touchPercentage: Number(line.touchPct || line.touch || 0),
      touchLess,
      netWeight: Number(line.net ?? calculatedNet),
      stoneAmount: Number(line.stoneAmount || line.stoneCharge || 0),
      rate: Number(line.rate || 0),
      amount: Number(line.itemTotal || line.amount || 0),
      category: line.category || "",
      itemDiscount: Number(line.discount || line.itemDiscount || 0),
      itemAddition: Number(line.addition || line.itemAddition || 0)
    };
  }));
  const number = (key, label, decimals = 3) => ({ key, label, numeric: true, format: (value) => numberValue(value, decimals) });
  const columns = [
    { key: "billNo", label: "BillNo" },
    { key: "branchEntryNo", label: "BranchENo" },
    { key: "referenceNo", label: "RefNo" },
    { key: "entryDate", label: "EDate" },
    { key: "partyId", label: "PartyID" },
    { key: "ledgerName", label: "LedgerName" },
    { key: "partyName", label: "PartyName" },
    { key: "partyAddress", label: "PartyAddress" },
    { key: "itemId", label: "ItemID" },
    { key: "itemName", label: "ItemName" },
    { key: "itemDescription", label: "ItemDescription" },
    { key: "itemType", label: "ItemType" },
    number("quantity", "Qty", 0),
    number("grossWeight", "GrossWeight"),
    number("stoneWeight", "StoneWeight"),
    number("mudLess", "MudLess"),
    number("lossPercentage", "WeightLess", 2),
    number("weightLess", "WeightLess"),
    number("touchPercentage", "TouchPerc", 2),
    number("touchLess", "TouchLess"),
    number("netWeight", "NetWeight"),
    number("stoneAmount", "StoneAmount"),
    number("rate", "Rate"),
    number("amount", "Amount"),
    { key: "category", label: "Category" },
    number("itemDiscount", "ItemDiscount"),
    number("itemAddition", "ItemAddition")
  ];
  return { columns, rows, gridClass: "purchase-return-detail-grid", totals: {} };
}

