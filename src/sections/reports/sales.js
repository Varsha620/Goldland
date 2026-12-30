function salesReturnReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "profit-first"], ["PREV", "profit-prev"], ["NEXT", "profit-next"], ["LAST", "profit-last"], ["VIEW/HIDE", "profit-view-hide"], ["ZOOM IN", "profit-zoom-in"], ["DEFAULT", "profit-zoom-default"], ["ZOOM OUT", "profit-zoom-out"], ["CLOSE", "sales-report-close"]
  ];
  return `
    <div class="classic-report-toolbar sales-report-toolbar sales-return-report-toolbar">
      <div class="classic-tool-buttons">
        ${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}
      </div>
      <label class="classic-a4"><input type="checkbox" />A4</label>
      <select class="sales-return-report-select" data-sales-return-report-option aria-label="Sales Return report type">
        ${["Sales Return Register", "Sales Return Report"].map((option) => `<option value="${option}" ${salesReportOptions.returnReportOption === option ? "selected" : ""}>${option}</option>`).join("")}
      </select>
      ${salesReportOptions.dateOpen ? salesDatePopup() : ""}
    </div>
  `;
}

function salesReturnReportConfig() {
  const detailRows = salesReportSourceRows("Sales Return").map((row) => ({
    ...row,
    partyId: row.customerId,
    partyName: row.partyName,
    category: row.category,
    salesman: row.staffName,
    branchEntryNo: row.branchNo,
    entryDate: displaySalesDate(row.date),
    itemId: row.itemId,
    itemName: row.itemName,
    barcode: row.barcode,
    description: row.description,
    quantity: Number(row.qty || 0),
    grossWeight: Number(row.gross || 0),
    stoneWeight: Number(row.stone || 0),
    netWeight: Number(row.net || 0),
    vaPercentage: Number(row.va || 0),
    makingCharge: Number(row.mc || 0),
    total: Number(row.itemTotal || row.amount || 0),
    type: row.itemType
  }));
  if (salesReportOptions.returnReportOption === "Sales Return Register") return salesReturnRegisterConfig(detailRows);
  const columns = salesReturnReportColumns();
  return { columns, rows: detailRows, gridClass: "sales-return-report-grid", totals: salesTotalsForColumns(detailRows, columns) };
}

function salesReturnReportColumns() {
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  return [
    { key: "billNo", label: "BillNo" },
    { key: "partyId", label: "PartyID" },
    { key: "partyName", label: "PartyName" },
    { key: "category", label: "Category" },
    { key: "salesman", label: "Salesman" },
    { key: "branchEntryNo", label: "BranchENo" },
    { key: "entryDate", label: "EDate" },
    { key: "itemId", label: "ItemID" },
    { key: "itemName", label: "ItemName" },
    { key: "barcode", label: "Barcode" },
    { key: "description", label: "Description" },
    { key: "quantity", label: "Qty", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    weight("grossWeight", "GrossWeight"),
    weight("stoneWeight", "StoneWeight"),
    weight("netWeight", "NetWeight"),
    { key: "vaPercentage", label: "VAPercentage", numeric: true, format: (value) => numberValue(value, 2) },
    money("makingCharge", "MC"),
    money("rate", "Rate"),
    money("total", "Total"),
    { key: "type", label: "Type" }
  ];
}

function salesReturnRegisterConfig(rows) {
  const grouped = new Map();
  rows.forEach((row) => {
    const key = row.sourceBillId || row.billNo || row.entryNo;
    if (!grouped.has(key)) grouped.set(key, { ...row, returnLines: [] });
    const target = grouped.get(key);
    target.returnLines.push(row);
  });
  const reportRows = [...grouped.values()].map((row) => {
    const bill = row.bill || {};
    const party = (state.parties || []).find((item) => item.id === row.partyId || item.customerId === row.partyId || item.customerCode === row.partyId || item.name === row.partyName) || {};
    const staff = (state.staffs || []).find((item) => item.id === bill.staffId || item.staffId === bill.staffId || item.name === row.salesman) || {};
    const gst = row.returnLines.reduce((sum, line) => sum + Number(line.tax || 0), 0);
    const grossReturn = row.returnLines.reduce((sum, line) => sum + Number(line.total || 0), 0);
    const invoiceTotal = Math.max(0, grossReturn - gst);
    const addition = Number(bill.totals?.addition || bill.addition || 0);
    const discount = Number(bill.totals?.flatDiscount || bill.discount || 0);
    const billAmount = invoiceTotal + gst + addition - discount;
    return {
      ...row,
      branchEntryNo: bill.entryNo || row.branchEntryNo || row.billNo,
      referenceNo: bill.refNo || bill.referenceNo || "",
      employeeCode: bill.staffId || staff.staffId || staff.id || "",
      employeeName: row.salesman || staff.name || "",
      partyAddress: bill.customerAddress || bill.address || party.address || party.place || "",
      remark: bill.remark || bill.phone || party.mobile || party.phone || "",
      invoiceTotal,
      gst,
      cgst: gst / 2,
      sgst: gst / 2,
      addition,
      discount,
      billAmount,
      balance: Number(bill.returnBalance ?? bill.totals?.returnBalance ?? billAmount)
    };
  }).sort((left, right) => toDateInputValue(left.entryDate).localeCompare(toDateInputValue(right.entryDate)));
  const money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const columns = [
    { key: "billNo", label: "BillNo" },
    { key: "branchEntryNo", label: "Branch_ENo" },
    { key: "referenceNo", label: "RefNo" },
    { key: "entryDate", label: "EDate" },
    { key: "employeeCode", label: "Empcode" },
    { key: "employeeName", label: "EmpName" },
    { key: "partyId", label: "PartyID" },
    { key: "partyName", label: "PartyName" },
    { key: "partyAddress", label: "PartyAddress" },
    { key: "remark", label: "Remark" },
    money("invoiceTotal", "InvoiceTotal"),
    money("gst", "GST"),
    money("cgst", "CGST"),
    money("sgst", "SGST"),
    money("addition", "Addition"),
    money("discount", "Discount"),
    money("billAmount", "BillAmount"),
    money("balance", "Balance")
  ];
  return { columns, rows: reportRows, gridClass: "sales-return-register-grid", totals: salesTotalsForColumns(reportRows, columns) };
}

function salesProfitReportScreen() {
  return `
    <div class="classic-report-layout focused-classic-report">
      ${salesReportSubmenus("Sales Profit")}
      <section class="classic-stock-report sales-report sales-profit-report">
        ${salesProfitToolbar()}
        <header class="classic-report-title sales-report-title sales-profit-title">
          <h3>MT GOLD LAND</h3>
          <h4>M.T.PLAZA,OOTY ROAD EDAKKARA</h4>
          <h2>${escapeHtml(salesProfitTransactionTitle())}&nbsp;&nbsp; Report From ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}</h2>
        </header>
        ${salesReportOptions.shown ? salesProfitReportBody() : salesReportBlankState()}
      </section>
    </div>
  `;
}

function salesProfitTransactionTitle() {
  if (salesReportOptions.profitTransaction === "sales") return "Sales Only";
  if (salesReportOptions.profitTransaction === "return") return "Return Only";
  return "Total Sales";
}

function salesProfitToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "profit-first"], ["PREV", "profit-prev"], ["NEXT", "profit-next"], ["LAST", "profit-last"], ["VIEW/HIDE", "profit-view-hide"], ["ZOOM IN", "profit-zoom-in"], ["DEFAULT", "profit-zoom-default"], ["ZOOM OUT", "profit-zoom-out"], ["CLOSE", "sales-report-close"]
  ];
  return `
    <div class="classic-report-toolbar sales-report-toolbar sales-profit-toolbar">
      <div class="classic-tool-buttons">
        ${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}" title="${escapeHtml(label)}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}
      </div>
      <div class="sales-profit-options" aria-label="Sales profit report options">
        <div role="radiogroup" aria-label="Grouping">
          ${profitRadio("profitGroup", "item", "By Item")}
          ${profitRadio("profitGroup", "invoice", "By Invoice")}
          ${profitRadio("profitGroup", "date", "By Date")}
        </div>
        <div role="radiogroup" aria-label="Transaction type">
          ${profitRadio("profitTransaction", "sales", "Sales")}
          ${profitRadio("profitTransaction", "return", "Return")}
          ${profitRadio("profitTransaction", "all", "All")}
        </div>
      </div>
      ${salesReportOptions.dateOpen ? salesDatePopup() : ""}
    </div>
  `;
}

function profitRadio(field, value, label) {
  return `<label><input type="radio" name="${field}" value="${value}" data-sales-profit-option="${field}" ${salesReportOptions[field] === value ? "checked" : ""} /><span>${label}</span></label>`;
}

function salesProfitReportBody() {
  const config = salesProfitConfig();
  const classes = ["sales-profit-grid", salesReportOptions.profitCompact ? "sales-profit-grid-compact" : ""].filter(Boolean).join(" ");
  return `<div class="sales-profit-scale" style="--profit-zoom:${salesReportOptions.profitZoom}">${salesReportTable(config.columns, config.rows, classes, config.totals)}</div>`;
}

function salesProfitConfig() {
  const transaction = salesReportOptions.profitTransaction;
  const sales = transaction === "return" ? [] : salesReportSourceRows("Sales").map((row) => salesProfitRow(row, 1));
  const returns = transaction === "sales" ? [] : salesReportSourceRows("Sales Return").map((row) => salesProfitRow(row, -1));
  const detailRows = [...sales, ...returns].sort((left, right) => toDateInputValue(left.date).localeCompare(toDateInputValue(right.date)));
  const rows = salesProfitGroupRows(detailRows, salesReportOptions.profitGroup);
  const columns = salesProfitColumns(salesReportOptions.profitGroup);
  return { columns, rows, totals: salesTotalsForColumns(rows, columns) };
}

function salesProfitRow(row, sign) {
  const taxable = Number(row.taxable || (Number(row.goldAmount) + Number(row.stoneAmount) + Number(row.mc) + Number(row.dmdAmount)) || 0);
  const taxAmount = Number(row.tax || Math.max(0, Number(row.itemTotal || row.amount) - taxable));
  const lineAmount = Number(row.itemTotal || row.amount || taxable + taxAmount);
  const bill = row.bill || {};
  const financials = billFinancials(bill);
  const lineOrBill = (lineValue, billValue) => Number(lineValue || (row.sl === 1 ? billValue : 0) || 0);
  const lineExchange = lineOrBill(row.lineExchange, bill.exchangeAmount || bill.exchange || financials.exchangeAmount);
  const lineReturn = lineOrBill(row.lineReturn, bill.returnAmount || financials.returnAmount);
  const orderAmount = lineOrBill(row.orderAmount, bill.orderAdvance || bill.orderAmount);
  const schemeLess = lineOrBill(row.schemeLess, bill.schemeAmount || bill.schemeLess);
  const rateDifference = lineOrBill(row.rateDifference, bill.rateDifference);
  const advance = lineOrBill(row.advance, bill.advance || bill.additionalAdvance);
  const received = lineAmount - Number(row.discount || 0) - lineExchange - lineReturn - orderAmount - schemeLess + rateDifference - advance;
  const estimatedCost = Number(row.goldAmount || 0) + Number(row.stoneAmount || 0) + Number(row.dmdAmount || 0) + Number(row.mc || 0) * 0.5;
  const profitRs = taxable - estimatedCost;
  const profitPercent = estimatedCost ? profitRs / estimatedCost * 100 : 0;
  const signed = (value) => sign * Number(value || 0);
  return {
    ...row,
    date: displaySalesDate(row.date),
    itemCategory: row.category,
    ornament: row.itemType === "Silver" || String(row.category).toLowerCase() === "silver" ? "Y" : "Y",
    billNumber: row.billNo || row.entryNo,
    grossWeight: signed(row.gross),
    stoneWeight: signed(row.stone),
    netWeight: signed(row.net),
    goldAmount: signed(row.goldAmount),
    stoneCharge: signed(row.stoneAmount),
    makingCharge: signed(row.mc),
    diamondCarat: signed(row.dmdCarat),
    diamondAmount: signed(row.dmdAmount),
    taxable: signed(taxable),
    itemTaxAmount: signed(taxAmount),
    itemAmount: signed(lineAmount),
    discount: signed(row.discount),
    lineExchange: signed(lineExchange),
    lineReturn: signed(lineReturn),
    orderAmount: signed(orderAmount),
    schemeLess: signed(schemeLess),
    rateDifference: signed(rateDifference),
    advance: signed(advance),
    received: signed(received),
    lineVp: sign * profitPercent,
    lineVpInRs: signed(profitRs),
    profitCost: signed(estimatedCost),
    profitRs: signed(profitRs),
    transactionType: sign < 0 ? "Return" : "Sales"
  };
}

function salesProfitGroupRows(rows, group) {
  if (group === "item") return rows;
  const keyFor = group === "invoice"
    ? (row) => `${row.billNumber}|${row.transactionType}`
    : (row) => `${row.date}|${row.itemCategory}|${row.ornament}|${row.transactionType}`;
  const grouped = new Map();
  rows.forEach((row) => {
    const key = keyFor(row);
    if (!grouped.has(key)) grouped.set(key, { ...row, barcode: "", itemName: "" });
    else {
      const target = grouped.get(key);
      if (target.itemCategory !== row.itemCategory) target.itemCategory = "Mixed";
      if (target.ornament !== row.ornament) target.ornament = "";
      salesProfitColumns(group).filter((column) => column.numeric && !["lineVp", "lineVpInRs"].includes(column.key)).forEach((column) => {
        target[column.key] = Number(target[column.key] || 0) + Number(row[column.key] || 0);
      });
      target.profitCost = Number(target.profitCost || 0) + Number(row.profitCost || 0);
      target.profitRs = Number(target.profitRs || 0) + Number(row.profitRs || 0);
    }
  });
  return [...grouped.values()].map((row) => ({
    ...row,
    lineVp: row.profitCost ? row.profitRs / row.profitCost * 100 : 0,
    lineVpInRs: row.profitCost ? row.profitRs / row.profitCost * 100 : 0
  }));
}

function salesProfitColumns(group = "item") {
  const weight = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  const money = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) });
  const sharedStart = [
    { key: "date", label: "Date" },
    { key: "itemCategory", label: "item_Categ" },
    { key: "ornament", label: "Ornament" }
  ];
  if (group !== "date") sharedStart.push({ key: "billNumber", label: "BillNo" });
  if (group === "item") sharedStart.push({ key: "barcode", label: "BarCode" });
  const sharedAmounts = [
    weight("grossWeight", "Gross_Weight"),
    weight("stoneWeight", "Stone_Weight"),
    weight("netWeight", "Net_Weight"),
    money("goldAmount", "Gold_Amount"),
    money("stoneCharge", "stone_Charge"),
    money("makingCharge", "Making_Charge"),
    money("diamondCarat", "Diamond_Carat"),
    money("diamondAmount", "Diamond_Amount"),
    money("taxable", "Taxable"),
    money("itemTaxAmount", "ItaxAmt"),
    money("itemAmount", "IAmount"),
    money("discount", "Discount"),
    money("lineExchange", "LineExchange"),
    money("lineReturn", "Line_Return"),
    money("orderAmount", "Order_Amount"),
    money("schemeLess", "Scheme_Less"),
    money("rateDifference", "Rate_Diff"),
    money("advance", "Advance"),
    money("received", "Received")
  ];
  if (group === "invoice") sharedAmounts.push(money("lineVpInRs", "LineVp_in"));
  else if (group === "date") sharedAmounts.push(money("lineVpInRs", "LineVp_da"));
  else sharedAmounts.push(money("lineVp", "LineVp"), money("lineVpInRs", "LineVp_inRs"));
  return [...sharedStart, ...sharedAmounts];
}

function salesReportSubmenus(activeReport) {
  return `
    <div class="report-submenu-stack sales-report-submenus">
      <div class="report-submenu-row">
        <strong>Sales Reports</strong>
        ${["Sales", "Sales Profit", "Sales Return"].map((item) => `
          <button class="${activeReport === item ? "active" : ""}" data-report-item="${escapeHtml(item)}">${escapeHtml(item)}</button>
        `).join("")}
      </div>
    </div>
  `;
}

function salesReportToolbar() {
  const tools = [
    ["SHOW", "sales-report-show"], ["PRINT", "print-now"], ["DIRECT PRINT", "print-now"], ["EXCEL", "export-report"], ["SAVE AS", "export-report"], ["DATE", "sales-report-date"],
    ["FIRST", "noop"], ["PREV", "noop"], ["NEXT", "noop"], ["LAST", "noop"], ["VIEW/HIDE", "noop"], ["ZOOM IN", "noop"], ["DEFAULT", "noop"], ["ZOOM OUT", "noop"], ["CLOSE", "sales-report-close"]
  ];
  return `
    <div class="classic-report-toolbar sales-report-toolbar">
      <div class="classic-tool-buttons">
        ${tools.map(([label, action]) => `<button class="classic-tool" data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${escapeHtml(label)}</span></button>`).join("")}
      </div>
      <label class="classic-a4"><input type="checkbox" checked />A4</label>
      <span class="sales-green-input"></span>
      <select class="sales-report-select" data-sales-report-option>
        ${SALES_REPORT_OPTIONS.map((item) => `<option value="${escapeHtml(item)}" ${salesReportOptions.option === item ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}
      </select>
      ${salesReportOptions.dateOpen ? salesDatePopup() : ""}
    </div>
  `;
}

function salesDatePopup() {
  return `
    <div class="sales-date-popup">
      <div class="sales-date-popup-head" data-sales-date-drag-handle title="Drag to move">
        <strong>Date Range</strong><span aria-hidden="true">⠿</span>
      </div>
      <label><span>From</span><input data-sales-date-field="from" value="${escapeHtml(displaySalesDate(salesReportOptions.from))}" /><button data-action="sales-date-prev">◄</button></label>
      <label><span>To</span><input data-sales-date-field="to" value="${escapeHtml(displaySalesDate(salesReportOptions.to))}" /><button data-action="sales-date-today">▲</button></label>
      <button class="sales-date-set" data-action="sales-date-set">SET</button>
    </div>
  `;
}

function bindDraggableSalesDatePopup() {
  const popup = document.querySelector(".sales-date-popup");
  const handle = popup?.querySelector("[data-sales-date-drag-handle]");
  if (!popup || !handle) return;
  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    const parent = popup.offsetParent || popup.parentElement;
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = popup.offsetLeft;
    const startTop = popup.offsetTop;
    popup.style.right = "auto";
    handle.setPointerCapture?.(event.pointerId);
    const move = (moveEvent) => {
      const maxLeft = Math.max(0, (parent?.clientWidth || window.innerWidth) - popup.offsetWidth);
      const reportHeight = parent?.closest(".classic-stock-report")?.clientHeight || window.innerHeight;
      const maxTop = Math.max(0, reportHeight - popup.offsetHeight);
      popup.style.left = `${Math.min(maxLeft, Math.max(0, startLeft + moveEvent.clientX - startX))}px`;
      popup.style.top = `${Math.min(maxTop, Math.max(0, startTop + moveEvent.clientY - startY))}px`;
    };
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  });
}

function salesReportDisplayTitle(option) {
  if (isSalesmanCategoryNetOption(option)) return "Salesman Category Summary - Net Weight/Amount";
  return option;
}

function salesReportBlankState() {
  return `
    <div class="sales-report-empty">
      <p>Select a Sales report option and click <strong>SHOW</strong> to load data.</p>
    </div>
  `;
}

function salesReportBody(name) {
  const config = salesReportConfig(name, salesReportOptions.option);
  return salesReportTable(config.columns, config.rows, config.gridClass, config.totals);
}

function salesReportTable(columns, rows, gridClass = "", totals = null) {
  return `
    <div class="classic-report-grid-wrap sales-report-grid-wrap">
      <table class="classic-report-grid sales-report-grid ${gridClass}">
        <thead>
          <tr>
            <th></th>
            ${columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${rows.length ? rows.map((row, index) => `
            <tr class="${[index === 0 ? "selected" : "", row.rowClass || ""].filter(Boolean).join(" ")}" ${salesReportDrillAttrs(row)}>
              <td>${index + 1}</td>
              ${columns.map((column) => `<td class="${column.numeric ? "num" : ""}">${escapeHtml(column.format ? column.format(row[column.key], row) : row[column.key] ?? "")}</td>`).join("")}
            </tr>
          `).join("") : gridClass.includes("sales-profit-grid") ? "" : `<tr><td colspan="${columns.length + 1}">No data found for the selected report and date range.</td></tr>`}
        </tbody>
        ${totals ? `
          <tfoot>
            <tr>
              <td>${gridClass.includes("sales-profit-grid") ? "*" : `*${rows.length + 1}`}</td>
              ${columns.map((column) => `<td class="${column.numeric ? "num" : ""}">${column.total ? escapeHtml(column.format ? column.format(totals[column.key], totals) : totals[column.key] ?? "") : ""}</td>`).join("")}
            </tr>
          </tfoot>
        ` : ""}
      </table>
    </div>
  `;
}

function salesReportDrillAttrs(row = {}) {
  const bill = row.bill || {};
  const billId = row.sourceBillId || bill.id || "";
  const entryNo = row.sourceEntryNo || row.entryNo || bill.entryNo || "";
  const billNo = row.sourceBillNo || row.billNo || bill.billNo || "";
  if (!billId && !entryNo && !billNo) return "";
  const section = row.sourceSection || "";
  const target = row.drillTarget || "";
  const storage = row.drillStorage || "";
  const view = row.drillView || "";
  return [
    billId ? `data-report-bill-id="${escapeHtml(billId)}"` : "",
    entryNo ? `data-report-entry-no="${escapeHtml(entryNo)}"` : "",
    billNo ? `data-report-bill-no="${escapeHtml(billNo)}"` : "",
    section ? `data-report-section="${escapeHtml(section)}"` : "",
    target ? `data-report-target="${escapeHtml(target)}"` : "",
    storage ? `data-report-storage="${escapeHtml(storage)}"` : "",
    view ? `data-report-view="${escapeHtml(view)}"` : ""
  ].filter(Boolean).join(" ");
}

function carryReportBillSource(target, row) {
  if (!target || !row || target.sourceBillId || target.sourceEntryNo || target.sourceBillNo) return target;
  const bill = row.bill || {};
  target.sourceBillId = row.sourceBillId || bill.id || "";
  target.sourceEntryNo = row.sourceEntryNo || bill.entryNo || "";
  target.sourceBillNo = row.sourceBillNo || bill.billNo || "";
  target.sourceSection = row.sourceSection || "";
  return target;
}

function salesReportConfig(reportName, option) {
  const rows = salesReportSourceRows(reportName);
  if (option === "Bill Wise" || option === "Bill Wise 0 Discount") return salesBillWiseConfig(rows, option);
  if (option === "Customer Details") return salesCustomerDetailsConfig(rows);
  if (option === "Day Report") return salesDayReportConfig(rows);
  if (option === "Category Wise") return salesCategoryWiseConfig(rows);
  if (option === "Category Summary") return salesCategorySummaryConfig(rows);
  if (option === "Salesman Wise") return salesmanWiseConfig(rows);
  if (option === "Agent Wise") return agentWiseConfig(rows);
  if (option === "Agent Summary") return agentSummaryConfig(rows);
  if (option === "Salesman Summary") return salesmanSummaryConfig(rows);
  if (option === "Salesman Weight Summary") return salesmanWeightSummaryConfig(rows);
  if (option === "Salesman Category Summary") return salesmanCategorySummaryConfig(rows);
  if (isSalesmanCategoryNetOption(option)) return salesmanCategorySummaryConfig(rows, { netWeightAmount: true });
  if (option === "MC Report Summary") return salesMcReportSummaryConfig(rows);
  if (option.includes("Summary") || option.includes("Payment Mode") || ["Day Summary", "Month Summary", "Category Summary", "Salesman Summary", "Agent Summary", "Brand Summary", "By Payment Mode", "MC Report Summary"].includes(option)) return salesSummaryConfig(rows, option);
  if (option.includes("Weight")) return salesWeightConfig(rows, option);
  if (option.includes("DMD WH")) return salesDmdConfig(option);
  if (option === "Sold and Pending" || option === "CASHPOINT Pending") return salesPendingConfig(option);
  if (option === "Top Moving") return salesTopMovingConfig(rows);
  return salesItemWiseConfig(rows, option);
}

function salesReportSourceRows(reportName) {
  const bills = reportRecords("bills")
    .filter((bill) => !String(bill.type || "").toLowerCase().includes("purchase"))
    .filter((bill) => isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to));
  const sourceBills = reportName === "Sales Return"
    ? bills.filter((bill) => (bill.sections?.return || []).length)
    : sharedWorkspace ? bills.filter((bill) => bill.sections?.sales?.length) : bills;
  return sourceBills.flatMap((bill) => {
    const financials = bill.reportFinancials || billFinancials(bill);
    const salesLines = reportName === "Sales Return" ? (bill.sections?.return || []) : (bill.sections?.sales?.length ? bill.sections.sales : [bill.line].filter(Boolean));
    return salesLines.map((line, index) => {
      const clean = bill.reportFinancials ? line : normalizeBillLine(line, line.amount || line.itemTotal || 0, bill, reportName === "Sales Return" ? "return" : "sales");
      return {
        bill,
        sl: index + 1,
        date: bill.date,
        entryNo: bill.entryNo || bill.id,
        billNo: bill.billNo || bill.entryNo || "",
        customerId: bill.customerId || "",
        customer: bill.customer || bill.partyName || "",
        staffId: bill.staffId || "",
        staffName: bill.staffName || "",
        paymentMode: bill.paymentMode || Object.entries(normalizePaymentBreakup(bill.paymentBreakup)).filter(([, value]) => Number(value) > 0).map(([key]) => key.toUpperCase()).join(", ") || "Cash",
        branchNo: bill.entryNo || bill.id || "",
        branchEntryNo: salesBranchEntryNo(bill, index),
        partyName: bill.customer || bill.partyName || "",
        itemId: itemIdForSalesItem(clean.itemName),
        itemType: clean.goldType || clean.itemType || salesItemType(clean.itemName),
        salesMode: bill.paymentMode || (Number(financials.balance || 0) > 0 ? "Credit" : "Cash"),
        itemName: clean.itemName || "",
        description: clean.description || "",
        barcode: clean.barcode || "",
        category: bill.itemCategory || itemCategoryForName(clean.itemName),
        brand: clean.brand || "MT GOLD",
        agent: bill.customerAgent || "Direct",
        qty: Number(clean.qty || 0),
        gross: Number(clean.gross || 0),
        wastage: Number(clean.wastage || 0),
        stone: Number(clean.stone || 0),
        net: Number(clean.net || 0),
        rate: Number(clean.rate || 0),
        va: Number(clean.va || 0),
        mc: Number(clean.makingCharge || clean.totalMc || 0),
        mcPerGm: Number(clean.mcPerGm || 0),
        stoneAmount: Number(clean.stoneCharge || clean.stoneAmount || 0),
        stoneCharge: Number(clean.stoneCharge || clean.stoneAmount || 0),
        dmdAmount: Number(clean.dmdAmount || 0),
        goldAmount: Number(clean.metalValue || clean.amount || clean.itemTotal || 0),
        taxable: Number(clean.amount || clean.itemTotal || 0) - Number(clean.tax || 0),
        cess: Number(clean.cessAmount || 0),
        dmdCarat: Number(clean.dmdWgt || clean.diamondWeight || clean.dmdCarat || 0),
        itemTotal: Number(clean.itemTotal || clean.amount || 0),
        model: clean.model || "",
        size: clean.size || "",
        actualVaPerc: Number(clean.actualVaPerc ?? clean.va ?? 0),
        counter: clean.counter || bill.counter || "Main",
        tax: Number(clean.tax || 0),
        discount: Number(clean.discount || bill.discount || 0),
        lineExchange: Number(clean.lineExchange ?? clean.exchangeAmount ?? 0),
        lineReturn: Number(clean.lineReturn ?? clean.returnAmount ?? 0),
        orderAmount: Number(clean.orderAmount ?? clean.orderAdvance ?? 0),
        schemeLess: Number(clean.schemeLess ?? clean.schemeAmount ?? 0),
        rateDifference: Number(clean.rateDifference ?? 0),
        advance: Number(clean.advance ?? 0),
        amount: Number(clean.amount || clean.itemTotal || 0),
        invoiceTotal: financials.invoiceTotal,
        cashReceived: financials.cashReceived,
        balance: financials.balance,
        sourceBillId: bill.id || "",
        sourceEntryNo: bill.entryNo || "",
        sourceBillNo: bill.billNo || "",
        sourceSection: reportName === "Sales Return" ? "return" : "sales"
      };
    });
  });
}

function salesBranchEntryNo(bill, index) {
  const iso = toDateInputValue(bill.date);
  const compact = iso.replaceAll("-", "");
  const entry = String(bill.entryNo || bill.billNo || index + 1).replace(/\D/g, "") || String(index + 1);
  return `${compact}_${entry}`;
}

function itemIdForSalesItem(name = "") {
  const direct = ITEM_WISE_CLOSING_STOCK.find((item) => item.name.toLowerCase() === String(name).toLowerCase());
  if (direct) return direct.itemId;
  const fuzzy = ITEM_WISE_CLOSING_STOCK.find((item) => String(name).toLowerCase().includes(item.name.toLowerCase()) || item.name.toLowerCase().includes(String(name).toLowerCase()));
  return fuzzy?.itemId || String(name || "").slice(0, 3).toUpperCase();
}

function salesItemType(name = "") {
  const item = ITEM_WISE_CLOSING_STOCK.find((row) => row.name.toLowerCase() === String(name).toLowerCase());
  if (item?.itemType === "Diamond") return "18ct";
  if (item?.itemType === "Silver") return "Silver";
  return "22ct";
}

function itemCategoryForName(name = "") {
  const text = String(name).toLowerCase();
  if (text.includes("diamond")) return "Diamond";
  if (text.includes("silver")) return "Silver";
  if (text.includes("old")) return "Old Gold";
  return "Gold";
}

function salesItemWiseConfig(rows) {
  const columns = salesItemWiseColumns();
  return {
    gridClass: "sales-item-wise-grid",
    columns,
    rows,
    totals: salesTotalsForColumns(rows, columns)
  };
}

function salesItemWiseColumns() {
  return [
    { key: "branchNo", label: "brancheno" },
    { key: "branchEntryNo", label: "BRANCHEN" },
    { key: "date", label: "Date" },
    { key: "partyName", label: "PartyName" },
    { key: "itemName", label: "item_Name" },
    { key: "itemId", label: "itemID" },
    { key: "description", label: "Description" },
    { key: "category", label: "item_Categ" },
    { key: "itemType", label: "item_Type" },
    { key: "salesMode", label: "sMode" },
    { key: "qty", label: "Nos", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    { key: "gross", label: "Gross", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "wastage", label: "Wastage", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stone", label: "Stone", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "net", label: "Net", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "rate", label: "Irate", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "goldAmount", label: "Gold_Amou", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "stoneAmount", label: "StoneAmou", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "mc", label: "MakeCharg", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "dmdAmount", label: "DmdAmour", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "taxable", label: "Taxable", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "tax", label: "TaxAmount", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "cess", label: "Cess", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "dmdCarat", label: "Dmd_Carat", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "itemTotal", label: "ITotal", numeric: true, total: true, format: (value) => trimMoney(value) },
    { key: "staffName", label: "SmanName" },
    { key: "barcode", label: "barcode" },
    { key: "va", label: "VaPer", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "model", label: "Model" },
    { key: "size", label: "Size" },
    { key: "actualVaPerc", label: "Actual VaP", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "counter", label: "Counter" }
  ];
}

function salesCategoryWiseConfig(rows) {
  const columns = salesCategoryWiseColumns();
  const reportRows = salesCategoryBaseRows(rows);
  return {
    gridClass: "sales-category-wise-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function salesCategoryBaseRows(rows) {
  return rows.map((row) => ({
    ...row,
    itemCategory: row.category,
    salesMan: row.staffName || "Not Set",
    iid: row.itemId,
    qty: Number(row.qty || 0),
    grossWeight: Number(row.gross || 0),
    stoneWeight: Number(row.stone || 0),
    netWeight: Number(row.net || 0),
    vaPer: Number(row.va || 0),
    mcPerGram: Number(row.mcPerGm || 0),
    stnCharge: Number(row.stoneCharge || row.stoneAmount || 0),
    tmc: Number(row.mc || 0) + Number(row.stoneCharge || row.stoneAmount || 0),
    rate: Number(row.rate || 0),
    amount: Number(row.goldAmount || 0),
    discount: Number(row.discount || 0),
    netAmount: Number(row.itemTotal || row.amount || 0)
  }));
}

function salesCategoryWiseColumns() {
  return [
    { key: "itemCategory", label: "Item_Categ" },
    { key: "entryNo", label: "EntryNo" },
    { key: "date", label: "Date" },
    { key: "salesMan", label: "SalesMan" },
    { key: "iid", label: "IID" },
    { key: "itemName", label: "Item_Name" },
    { key: "qty", label: "QTY", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    { key: "grossWeight", label: "GrossWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stoneWeight", label: "StoneWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "netWeight", label: "NetWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "vaPer", label: "VA_Per", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "mcPerGram", label: "MCperGrm", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stnCharge", label: "StnCharge", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "tmc", label: "TMC", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "rate", label: "Rate", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "amount", label: "Amount", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "discount", label: "Discount", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "netAmount", label: "NetAmount", numeric: true, total: true, format: (value) => numberValue(value, 3) }
  ];
}

function salesCategorySummaryConfig(rows) {
  const columns = salesCategorySummaryColumns();
  const grouped = new Map();
  salesCategoryBaseRows(rows).forEach((row) => {
    const key = `${row.itemCategory}::${row.salesMan}`;
    const item = grouped.get(key) || {
      itemCategory: row.itemCategory,
      salesMan: row.salesMan,
      qty: 0,
      grossWeight: 0,
      stoneWeight: 0,
      netWeight: 0,
      vaPer: 0,
      mcPerGram: 0,
      stnCharge: 0,
      tmc: 0,
      amount: 0,
      discount: 0,
      netAmount: 0
    };
    item.qty += Number(row.qty || 0);
    item.grossWeight += Number(row.grossWeight || 0);
    item.stoneWeight += Number(row.stoneWeight || 0);
    item.netWeight += Number(row.netWeight || 0);
    item.vaPer += Number(row.vaPer || 0);
    item.mcPerGram += Number(row.mcPerGram || 0);
    item.stnCharge += Number(row.stnCharge || 0);
    item.tmc += Number(row.tmc || 0);
    item.amount += Number(row.amount || 0);
    item.discount += Number(row.discount || 0);
    item.netAmount += Number(row.netAmount || 0);
    carryReportBillSource(item, row);
    grouped.set(key, item);
  });
  const reportRows = [...grouped.values()].sort((left, right) => `${left.itemCategory} ${left.salesMan}`.localeCompare(`${right.itemCategory} ${right.salesMan}`));
  return {
    gridClass: "sales-category-summary-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function salesCategorySummaryColumns() {
  return salesCategoryWiseColumns().filter((column) => !["entryNo", "date", "iid", "itemName"].includes(column.key));
}

function salesmanWiseConfig(rows) {
  const columns = salesmanWiseColumns();
  const reportRows = salesCategoryBaseRows(rows)
    .sort((left, right) => `${left.salesMan} ${left.entryNo} ${left.itemName}`.localeCompare(`${right.salesMan} ${right.entryNo} ${right.itemName}`));
  return {
    gridClass: "sales-salesman-wise-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function salesmanWiseColumns() {
  return [
    { key: "itemCategory", label: "Item_Categ" },
    { key: "salesMan", label: "SalesMan" },
    { key: "qty", label: "QTY", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    { key: "grossWeight", label: "GrossWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stoneWeight", label: "StoneWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "netWeight", label: "NetWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "vaPer", label: "VA_Per", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "mcPerGram", label: "MCperGrm", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stnCharge", label: "StnCharge", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "tmc", label: "TMC", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "amount", label: "Amount", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "entryNo", label: "EntryNo" },
    { key: "date", label: "Date" },
    { key: "iid", label: "IID" },
    { key: "itemName", label: "Item_Name" },
    { key: "rate", label: "Rate", numeric: true, total: true, format: (value) => numberValue(value, 3) }
  ];
}

function agentWiseConfig(rows) {
  const columns = agentWiseColumns();
  const reportRows = salesCategoryBaseRows(rows)
    .map((row) => ({
      ...row,
      agentName: row.agent || "Direct",
      smode: row.salesMode || row.paymentMode || "Cash"
    }))
    .sort((left, right) => `${left.agentName} ${left.entryNo} ${left.itemName}`.localeCompare(`${right.agentName} ${right.entryNo} ${right.itemName}`));
  return {
    gridClass: "sales-agent-wise-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function agentWiseColumns() {
  return [
    { key: "agentName", label: "Agent" },
    { key: "smode", label: "smode" },
    { key: "entryNo", label: "EntryNo" },
    { key: "date", label: "Date" },
    { key: "iid", label: "IID" },
    { key: "itemName", label: "Item_Name" },
    { key: "qty", label: "QTY", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    { key: "grossWeight", label: "GrossWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stoneWeight", label: "StoneWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "netWeight", label: "NetWt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "vaPer", label: "VA_Per", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "mcPerGram", label: "MCperGrm", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stnCharge", label: "StnCharge", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "tmc", label: "TMC", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "rate", label: "Rate", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "amount", label: "Amount", numeric: true, total: true, format: (value) => numberValue(value, 3) }
  ];
}

function agentSummaryConfig(rows) {
  const columns = agentSummaryColumns();
  const grouped = new Map();
  rows.forEach((row) => {
    const agentName = row.agent || "Direct";
    const smode = row.salesMode || row.paymentMode || "Cash";
    const type = row.category || "Gold";
    const key = `${agentName}::${smode}::${type}`;
    const item = grouped.get(key) || {
      agentName,
      smode,
      type,
      nos: 0,
      grossWeight: 0,
      stoneWeight: 0,
      netWeight: 0,
      total: 0,
      dmdAmt: 0,
      discount: 0,
      netTotal: 0,
      cashReceiv: 0,
      invoiceIds: new Set()
    };
    item.nos += Number(row.qty || 0);
    item.grossWeight += Number(row.gross || 0);
    item.stoneWeight += Number(row.stone || 0);
    item.netWeight += Number(row.net || 0);
    item.total += Number(row.itemTotal || row.amount || 0);
    item.dmdAmt += Number(row.dmdAmount || 0);
    item.discount += Number(row.discount || 0);
    item.netTotal += Number(row.itemTotal || row.amount || 0) - Number(row.discount || 0);
    const invoiceKey = row.bill?.id || row.billNo || row.entryNo;
    if (!item.invoiceIds.has(invoiceKey)) {
    item.cashReceiv += Number(row.cashReceived || 0);
      item.invoiceIds.add(invoiceKey);
    }
    carryReportBillSource(item, row);
    grouped.set(key, item);
  });
  const reportRows = [...grouped.values()]
    .map(({ invoiceIds, ...row }) => row)
    .sort((left, right) => `${left.agentName} ${left.smode} ${left.type}`.localeCompare(`${right.agentName} ${right.smode} ${right.type}`));
  return {
    gridClass: "sales-agent-summary-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function agentSummaryColumns() {
  return [
    { key: "agentName", label: "Agent" },
    { key: "smode", label: "smode" },
    { key: "type", label: "Type" },
    { key: "nos", label: "Nos", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    { key: "grossWeight", label: "GrossWght", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stoneWeight", label: "StoneWght", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "netWeight", label: "NetWght", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "total", label: "Total", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "dmdAmt", label: "DmdAmt", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "discount", label: "Discount", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "netTotal", label: "NetTotal", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "cashReceiv", label: "CashReceiv", numeric: true, total: true, format: (value) => numberValue(value, 3) }
  ];
}

function salesmanSummaryConfig(rows) {
  const columns = salesmanSummaryColumns();
  const grouped = new Map();
  rows.forEach((row) => {
    const itemCategory = row.category || "Not Set";
    const smanName = row.staffName || "Not Set";
    const itemType = row.itemType || salesItemType(row.itemName);
    const key = `${itemCategory}::${smanName}::${itemType}`;
    const item = grouped.get(key) || {
      itemCategory,
      smanName,
      itemType,
      nos: 0,
      gross: 0,
      stone: 0,
      slNet: 0,
      srNet: 0,
      net: 0,
      discount: 0,
      slNetTotal: 0,
      srNetTotal: 0,
      netTotal: 0,
      slDmdAmt: 0,
      srDmdAmt: 0,
      netDmdAmt: 0,
      slDmdCar: 0,
      srDmdCar: 0,
      netDmdCar: 0
    };
    const qty = Number(row.qty || 0);
    const gross = Number(row.gross || 0);
    const stone = Number(row.stone || 0);
    const net = Number(row.net || 0);
    const amount = Number(row.itemTotal || row.amount || 0);
    const dmdAmount = Number(row.dmdAmount || 0);
    const dmdCarat = Number(row.dmdCarat || 0);
    item.nos += qty;
    item.gross += gross;
    item.stone += stone;
    item.slNet += net;
    item.net += net;
    item.discount += Number(row.discount || 0);
    item.slNetTotal += amount;
    item.netTotal += amount;
    item.slDmdAmt += dmdAmount;
    item.netDmdAmt += dmdAmount;
    item.slDmdCar += dmdCarat;
    item.netDmdCar += dmdCarat;
    carryReportBillSource(item, row);
    grouped.set(key, item);
  });
  const reportRows = [...grouped.values()].sort((left, right) => `${left.itemCategory} ${left.smanName} ${left.itemType}`.localeCompare(`${right.itemCategory} ${right.smanName} ${right.itemType}`));
  return {
    gridClass: "sales-salesman-summary-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function salesmanSummaryColumns() {
  return [
    { key: "itemCategory", label: "Item_Categ" },
    { key: "smanName", label: "smanName" },
    { key: "itemType", label: "item_Type" },
    { key: "nos", label: "Nos", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    { key: "gross", label: "Gross", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stone", label: "Stone", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "slNet", label: "Sl_Net", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "srNet", label: "Sr_Net", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "net", label: "Net", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "discount", label: "Discount", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "slNetTotal", label: "Sl_NetTotal", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "srNetTotal", label: "Sr_NetTota", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "netTotal", label: "NetTotal", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "slDmdAmt", label: "Sl_DmdAmt", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "srDmdAmt", label: "Sr_DmdAm", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "netDmdAmt", label: "NetDmdAm", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "slDmdCar", label: "Sl_DmdCar", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "srDmdCar", label: "Sr_DmdCar", numeric: true, total: true, format: (value) => numberValue(value, 2) },
    { key: "netDmdCar", label: "NetDmdCar", numeric: true, total: true, format: (value) => numberValue(value, 2) }
  ];
}

function salesmanWeightSummaryConfig(rows) {
  const columns = salesmanWeightSummaryColumns();
  const grouped = new Map();
  rows.forEach((row) => {
    const smanName = row.staffName || "Not Set";
    const item = grouped.get(smanName) || {
      smanName,
      invoiceIds: new Set(),
      noofInvoice: 0,
      goldGross: 0,
      goldStone: 0,
      goldNet: 0,
      ogGross: 0,
      ogLess: 0,
      ogNet: 0,
      goldReturn: 0,
      silverNet: 0,
      silverPur: 0,
      silverReturn: 0,
      caratSales: 0,
      caratReturn: 0
    };
    item.invoiceIds.add(row.bill?.id || row.billNo || row.entryNo);
    const category = String(row.category || "").toLowerCase();
    const itemType = String(row.itemType || "").toLowerCase();
    const itemName = String(row.itemName || "").toLowerCase();
    const gross = Number(row.gross || 0);
    const stone = Number(row.stone || 0);
    const net = Number(row.net || 0);
    if (category.includes("old") || itemType.includes("old") || itemName.includes("old")) {
      item.ogGross += gross;
      item.ogLess += stone;
      item.ogNet += net;
    } else if (category.includes("silver") || itemType.includes("silver")) {
      item.silverNet += net;
    } else if (category.includes("diamond") || category.includes("carat") || itemType.includes("18ct")) {
      item.caratSales += Number(row.dmdCarat || 0) || net;
    } else {
      item.goldGross += gross;
      item.goldStone += stone;
      item.goldNet += net;
    }
    item.noofInvoice = item.invoiceIds.size;
    carryReportBillSource(item, row);
    grouped.set(smanName, item);
  });
  const reportRows = [...grouped.values()]
    .map(({ invoiceIds, ...row }) => row)
    .sort((left, right) => left.smanName.localeCompare(right.smanName));
  return {
    gridClass: "sales-salesman-weight-summary-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function salesmanWeightSummaryColumns() {
  const weightColumn = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  return [
    { key: "smanName", label: "smanName" },
    { key: "noofInvoice", label: "NoofInvoice", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    weightColumn("goldGross", "GoldGross"),
    weightColumn("goldStone", "GoldStone"),
    weightColumn("goldNet", "GoldNet"),
    weightColumn("ogGross", "OGGross"),
    weightColumn("ogLess", "OGLess"),
    weightColumn("ogNet", "OGNet"),
    weightColumn("goldReturn", "GoldReturn"),
    weightColumn("silverNet", "SilverNet"),
    weightColumn("silverPur", "SilverPur"),
    weightColumn("silverReturn", "SilverReturn"),
    weightColumn("caratSales", "CaratSales"),
    weightColumn("caratReturn", "CaratReturn")
  ];
}

function isSalesmanCategoryNetOption(option) {
  return option === "Salesman Category Summary - Net" || option === "Salesman Category Summary - Net Wt/Amount";
}

function salesmanCategorySummaryConfig(rows, options = {}) {
  const columns = salesmanCategorySummaryColumns();
  const grouped = new Map();
  rows.forEach((row) => {
    const salesman = row.staffName || "Not Set";
    const item = grouped.get(salesman) || {
      accountId: salesmanAccountId(row),
      salesman,
      diamond: 0,
      gold: 0,
      silver: 0,
      platinum: 0,
      watch: 0,
      birthStones: 0,
      leaveDays: 0
    };
    const category = String(row.category || "").toLowerCase();
    const itemType = String(row.itemType || "").toLowerCase();
    const itemName = String(row.itemName || "").toLowerCase();
    const net = Number(row.net || 0);
    const amount = Number(row.itemTotal || row.amount || 0);
    const dmdMeasure = options.netWeightAmount ? amount : (Number(row.dmdCarat || 0) || net);
    if (category.includes("diamond") || itemType.includes("18ct") || itemName.includes("diamond")) item.diamond += dmdMeasure;
    else if (category.includes("silver") || itemType.includes("silver")) item.silver += net;
    else if (category.includes("platinum") || itemType.includes("platinum")) item.platinum += net;
    else if (category.includes("watch") || itemName.includes("watch")) item.watch += options.netWeightAmount ? amount : net;
    else if (category.includes("birth") || itemName.includes("birth stone")) item.birthStones += options.netWeightAmount ? amount : net;
    else item.gold += net;
    carryReportBillSource(item, row);
    grouped.set(salesman, item);
  });
  const reportRows = [...grouped.values()].sort((left, right) => left.salesman.localeCompare(right.salesman));
  return {
    gridClass: "sales-salesman-category-summary-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function salesmanAccountId(row) {
  const name = row.staffName || "";
  const match = (state.staffs || []).find((staff) => staff.name === name || staff.staffId === row.staffId || staff.employeeId === row.staffId);
  if (match) return match.employeeId || match.staffId || "";
  if (row.staffId) return row.staffId;
  return String(name).split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 4).toUpperCase();
}

function salesmanCategorySummaryColumns() {
  const amountColumn = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 2) });
  return [
    { key: "accountId", label: "account_ID" },
    { key: "salesman", label: "Salesman" },
    amountColumn("diamond", "Diamond"),
    amountColumn("gold", "Gold"),
    amountColumn("silver", "Silver"),
    amountColumn("platinum", "Platinum"),
    amountColumn("watch", "Watch"),
    amountColumn("birthStones", "BirthStones"),
    { key: "leaveDays", label: "LeaveDays", numeric: true, total: true, format: (value) => numberValue(value, 0) }
  ];
}

function salesTotalsForColumns(rows, columns) {
  const totals = {};
  columns.filter((column) => column.total).forEach((column) => {
    totals[column.key] = rows.reduce((sum, row) => sum + Number(row[column.key] || 0), 0);
  });
  return totals;
}

function salesBillWiseConfig(rows, option) {
  const billRows = salesBillWiseRows(rows).filter((row) => option !== "Bill Wise 0 Discount" || Number(row.discount || row.flatDiscount || 0) === 0);
  const columns = salesBillWiseColumns();
  return {
    gridClass: "sales-bill-wise-grid",
    columns,
    rows: billRows,
    totals: salesTotalsForColumns(billRows, columns)
  };
}

function salesBillWiseRows(rows) {
  return uniqueSalesBills(rows).map((bill) => {
    const relatedRows = rows.filter((row) => row.bill === bill);
    const financials = bill.reportFinancials || billFinancials(bill);
    const totals = bill.totals || {};
    const adjustments = bill.adjustments || {};
    const breakup = normalizePaymentBreakup(bill.paymentBreakup);
    const explicitPayment = breakup.cash + breakup.gpay + breakup.card + breakup.bank + breakup.other;
    const cashReceived = explicitPayment > 0 ? breakup.cash + breakup.gpay + breakup.other : financials.cashReceived;
    const bank = breakup.bank + breakup.card;
    const billAmount = bill.reportFinancials?.invoiceTotal ?? Number(totals.billAmount ?? totals.invoiceTotal ?? financials.invoiceTotal ?? 0);
    const roundOff = Number(totals.billAmountRoundOff || Math.round(financials.invoiceTotal) - financials.invoiceTotal || 0);
    return {
      entryNo: bill.entryNo || bill.id || "",
      sourceBillId: bill.id || "",
      sourceEntryNo: bill.entryNo || "",
      sourceBillNo: bill.billNo || "",
      sourceSection: (bill.sections?.return || []).length && !(bill.sections?.sales || []).length ? "return" : "sales",
      branchEntryNo: salesBranchEntryNo(bill, 0),
      date: bill.date || "",
      mode: bill.paymentMode || (financials.balance > 0 ? "Credit" : "Cash"),
      party: bill.customerId || bill.customerCode || "",
      partyName: bill.customer || bill.partyName || "",
      grossWeight: sumField(relatedRows, "gross"),
      stoneWeight: sumField(relatedRows, "stone"),
      netWeight: sumField(relatedRows, "net"),
      salesTotal: financials.salesTotal,
      dmdAmount: Number(totals.dmdAmount || sumField(relatedRows, "dmdAmount")),
      taxableAmount: financials.salesTotal - financials.taxTotal,
      tax: financials.taxTotal,
      cessAmount: sumField(relatedRows, "cess"),
      addition: Number(totals.addition || 0),
      discount: Number(bill.discount || 0),
      mcCharge: sumField(relatedRows, "mc"),
      flatDiscount: Number(totals.flatDiscount || bill.discount || 0),
      rateDiffDiscount: Number(totals.rateDifference || 0),
      billAmount,
      returnAmount: financials.returnTotal,
      exchange: financials.exchangeTotal,
      orderAdvance: Number(adjustments.salesOrder || 0),
      ledgerBalance: Number(totals.ledgerBalance || 0),
      coupon: Number(adjustments.coupon || 0),
      bank,
      roundOff,
      toReceive: financials.invoiceTotal,
      cashReceived,
      balance: financials.balance,
      agent: bill.customerAgent || "",
      soldBy: bill.staffName || "",
      address: bill.address || "",
      phone: bill.phone || bill.customerMobile || "",
      dueDate: bill.dueDate || bill.date || "",
      branchId: bill.branchId || "Main"
    };
  });
}

function salesBillWiseColumns() {
  const moneyColumn = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => trimMoney(value) });
  return [
    { key: "entryNo", label: "EntryNo" },
    { key: "branchEntryNo", label: "BRANCHEN" },
    { key: "date", label: "Date" },
    { key: "mode", label: "Mode" },
    { key: "party", label: "Party" },
    { key: "partyName", label: "Party Name" },
    { key: "grossWeight", label: "GrossWght", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stoneWeight", label: "StnWght", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "netWeight", label: "NetWght", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    moneyColumn("salesTotal", "SalesTotal"),
    moneyColumn("dmdAmount", "DmdAmour"),
    moneyColumn("taxableAmount", "TaxableAm"),
    moneyColumn("tax", "Tax"),
    moneyColumn("cessAmount", "CessAmt"),
    moneyColumn("addition", "Addition"),
    moneyColumn("discount", "Discount"),
    moneyColumn("mcCharge", "Mc_Charge"),
    moneyColumn("flatDiscount", "FlatDiscoun"),
    moneyColumn("rateDiffDiscount", "RateDiff_Di"),
    moneyColumn("billAmount", "BillAmount"),
    moneyColumn("returnAmount", "Return"),
    moneyColumn("exchange", "Exchange"),
    moneyColumn("orderAdvance", "OrderAdvar"),
    moneyColumn("ledgerBalance", "ledgerBalan"),
    moneyColumn("coupon", "Coupen"),
    moneyColumn("bank", "Bank"),
    moneyColumn("roundOff", "RoundOff"),
    moneyColumn("toReceive", "To Receive"),
    moneyColumn("cashReceived", "CashReceive"),
    moneyColumn("balance", "Balance"),
    { key: "agent", label: "Agent" },
    { key: "soldBy", label: "SoldBy" },
    { key: "address", label: "Address" },
    { key: "phone", label: "Phone" },
    { key: "dueDate", label: "DueDate" },
    { key: "branchId", label: "BranchID" }
  ];
}

function salesCustomerDetailsConfig(rows) {
  const customers = new Map();
  uniqueSalesBills(rows).forEach((bill) => {
    const code = bill.customerId || bill.customerCode || "";
    const master = findCustomerForReport(bill);
    const partyId = code || master?.customerCode || master?.id || "";
    const key = partyId || bill.customer || bill.partyName || bill.billNo || bill.entryNo;
    if (!key || customers.has(key)) return;
    customers.set(key, {
      date: bill.date || "",
      sourceBillId: bill.id || "",
      sourceEntryNo: bill.entryNo || "",
      sourceBillNo: bill.billNo || "",
      partyId,
      customerName: bill.customer || bill.partyName || master?.name || "",
      mobile: bill.customerMobile || bill.phone || master?.mobile || master?.phone || "",
      address: bill.address || master?.address || ""
    });
  });
  const reportRows = [...customers.values()].sort((left, right) => `${toDateInputValue(left.date)} ${left.partyId}`.localeCompare(`${toDateInputValue(right.date)} ${right.partyId}`));
  return {
    gridClass: "sales-customer-details-grid",
    columns: salesCustomerDetailsColumns(),
    rows: reportRows
  };
}

function findCustomerForReport(bill) {
  const code = bill.customerId || bill.customerCode || "";
  const name = bill.customer || bill.partyName || "";
  return (state.customers || state.parties || []).find((customer) => {
    const customerCode = customer.customerCode || customer.customerId || customer.id || "";
    return customerCode === code || customer.name === name || customer.customerName === name;
  });
}

function salesCustomerDetailsColumns() {
  return [
    { key: "date", label: "Date" },
    { key: "partyId", label: "PartyID" },
    { key: "customerName", label: "CustomerName" },
    { key: "mobile", label: "Mobile" },
    { key: "address", label: "Address" }
  ];
}

function salesDayReportConfig(rows) {
  const billRows = salesBillWiseRows(rows);
  const purchaseBills = reportRecords("bills")
    .filter((bill) => String(bill.type || "").toLowerCase().includes("purchase") && (!sharedWorkspace || bill.type !== "Purchase Return"))
    .filter((bill) => isDateWithinPeriod(bill.date, salesReportOptions.from, salesReportOptions.to));
  const expenseRows = reportRecords("expenseEntries")
    .filter((entry) => isDateWithinPeriod(entry.date, salesReportOptions.from, salesReportOptions.to));
  const schemeRows = sharedWorkspace ? reportRecords("schemeCollections").filter((record) =>
    isDateWithinPeriod(record.date, salesReportOptions.from, salesReportOptions.to)).map((record) => ({ collection: schemeCollectionTotal(record) })) :
    (state.schemes || []).filter((scheme) => isDateWithinPeriod(scheme.opDate || scheme.joinDate, salesReportOptions.from, salesReportOptions.to));
  const orderAdvanceRows = reportRecords("orderAdvances")
    .filter((entry) => isDateWithinPeriod(entry.date, salesReportOptions.from, salesReportOptions.to));
  const bankReceiptRows = reportRecords("bankDeposits")
    .filter((entry) => isDateWithinPeriod(entry.date, salesReportOptions.from, salesReportOptions.to));
  const bankWithdrawalRows = reportRecords("bankWithdrawals")
    .filter((entry) => isDateWithinPeriod(entry.date, salesReportOptions.from, salesReportOptions.to));
  const inPeriod = (bill) => isDateWithinPeriod(bill.date || bill.invoiceDate, salesReportOptions.from, salesReportOptions.to);
  const directPurchaseRows = sharedWorkspace ? reportRecords("directPurchases").filter(inPeriod) :
    purchaseBills.filter((bill) => /direct/i.test(`${bill.type || ""} ${bill.purchaseType || ""}`));
  const diamondPurchaseRows = sharedWorkspace ? [...reportRecords("diamondPurchases"), ...reportRecords("dmdStonePurchases")].filter(inPeriod) :
    purchaseBills.filter((bill) => /diamond|dmd/i.test(`${bill.type || ""} ${bill.purchaseType || ""}`));
  const oldGoldPurchaseRows = purchaseBills.filter((bill) => /old/i.test(`${bill.type || ""} ${bill.purchaseType || ""}`));
  const rowsOut = [
    dayReportRow("Sales", "", sumField(billRows, "salesTotal")),
    dayReportRow("Tax", "", sumField(billRows, "tax")),
    dayReportRow("Round Off", "", sumField(billRows, "roundOff")),
    dayReportRow("Spl.Discount", "", sumField(billRows, "flatDiscount") + sumField(billRows, "coupon")),
    dayReportRow("Old Gold Purchase", "", sumPurchaseBills(oldGoldPurchaseRows)),
    dayReportRow("Direct Gold Purchase", "", sumPurchaseBills(directPurchaseRows)),
    dayReportRow("Diamond Purchase", "", sumPurchaseBills(diamondPurchaseRows)),
    ...salesDayReportExpenseRows(expenseRows),
    dayReportRow("Scheme Cash", "", sumField(schemeRows, "collection")),
    dayReportRow("Order Advance", "", sumField(orderAdvanceRows, "advanceAmount")),
    dayReportRow("Bank Receipts", "", sumField(bankReceiptRows, "totalAmount")),
    dayReportRow("Other Receipts", "", sumField(bankWithdrawalRows, "totalAmount"))
  ];
  return {
    gridClass: "sales-day-report-grid",
    columns: salesDayReportColumns(),
    rows: rowsOut,
    totals: { amount: rowsOut.reduce((sum, row) => sum + Number(row.amount || 0), 0) }
  };
}

function salesDayReportExpenseRows(expenseRows) {
  if (!expenseRows.length) return [dayReportRow("Expenses", "", 0)];
  const grouped = new Map();
  expenseRows.forEach((entry) => {
    (entry.lines || []).forEach((line) => {
      const sub = line.ledgerHead || entry.supplier || entry.remarks || "Expenses";
      grouped.set(sub, Number(grouped.get(sub) || 0) + Number(line.amount || line.taxable || 0));
    });
  });
  return [...grouped.entries()].map(([sub, amount]) => dayReportRow("Expenses", sub, amount));
}

function dayReportRow(head, sub, amount) {
  return { head, sub, amount: Number(amount || 0) };
}

function sumPurchaseBills(bills) {
  return bills.reduce((sum, bill) => {
    if (bill.reportFinancials) return sum + Number(bill.reportFinancials.invoiceTotal || 0);
    const financials = billFinancials({ ...bill, sections: bill.sections || { sales: bill.lines || [], exchange: [], return: [] } });
    return sum + Number(bill.amount || bill.totalAmount || bill.invoiceTotal || bill.totals?.invoiceTotal || financials.invoiceTotal || 0);
  }, 0);
}

function salesDayReportColumns() {
  return [
    { key: "head", label: "Head" },
    { key: "sub", label: "Sub" },
    { key: "amount", label: "Amount", numeric: true, total: true, format: (value) => numberValue(value, 3) }
  ];
}

function salesMcReportSummaryConfig(rows) {
  const grouped = new Map();
  rows.forEach((row) => {
    const category = row.category || "Not Set";
    const item = grouped.get(category) || {
      category,
      grossSalesWeight: 0,
      grossSalesAmount: 0,
      stoneWeight: 0,
      stoneAmount: 0,
      netSalesWeight: 0,
      netSalesAmount: 0,
      salesMc: 0,
      salesDiscount: 0,
      salesMcAfterDiscount: 0
    };
    item.grossSalesWeight += Number(row.gross || 0);
    item.grossSalesAmount += Number(row.goldAmount || row.amount || 0);
    item.stoneWeight += Number(row.stone || 0);
    item.stoneAmount += Number(row.stoneAmount || 0);
    item.netSalesWeight += Number(row.net || 0);
    item.netSalesAmount += Number(row.itemTotal || row.amount || 0);
    item.salesMc += Number(row.mc || 0);
    item.salesDiscount += Number(row.discount || 0);
    item.salesMcAfterDiscount += Number(row.mc || 0) - Number(row.discount || 0);
    carryReportBillSource(item, row);
    grouped.set(category, item);
  });
  const reportRows = [...grouped.values()].sort((left, right) => left.category.localeCompare(right.category)).flatMap(salesMcReportRowsForCategory);
  return {
    gridClass: "sales-mc-report-summary-grid",
    columns: salesMcReportSummaryColumns(),
    rows: reportRows
  };
}

function salesMcReportRowsForCategory(item) {
  const avgMc = item.netSalesWeight ? item.salesMc / item.netSalesWeight : 0;
  const avgRate = item.netSalesWeight ? item.netSalesAmount / item.netSalesWeight : 0;
  const mcAvgPercent = item.netSalesAmount ? (item.salesMc / item.netSalesAmount) * 100 : 0;
  const netMc = item.salesMcAfterDiscount;
  const avgNetMc = item.netSalesWeight ? netMc / item.netSalesWeight : 0;
  const avgNetMcPercent = item.netSalesAmount ? (netMc / item.netSalesAmount) * 100 : 0;
  return [
    salesMcReportRow(item, 1, "Gross Sales", item.grossSalesWeight, item.grossSalesAmount),
    salesMcReportRow(item, 2, "Stone", item.stoneWeight, item.stoneAmount),
    salesMcReportRow(item, 3, "Net Sales", item.netSalesWeight, item.netSalesAmount),
    salesMcReportRow(item, 4, "Sales MC", 0, item.salesMc),
    salesMcReportRow(item, 5, "Sales Discount", 0, item.salesDiscount),
    salesMcReportRow(item, 6, "Sales Mc After Discount", 0, item.salesMcAfterDiscount),
    salesMcReportRow(item, 100, "Avg.Mc", 0, avgMc),
    salesMcReportRow(item, 120, "Avg.Rate", 0, avgRate),
    salesMcReportRow(item, 130, "MC Avg%", 0, mcAvgPercent),
    salesMcReportRow(item, 141, "Net MC", 0, netMc),
    salesMcReportRow(item, 150, "Net Sales", item.netSalesWeight, item.netSalesAmount),
    salesMcReportRow(item, 160, "AVG Rate", 0, avgRate),
    salesMcReportRow(item, 170, "AVG Net MC", 0, avgNetMc),
    salesMcReportRow(item, 180, "Avg Net MC%", 0, avgNetMcPercent)
  ];
}

function salesMcReportRow(item, slno, description, weight, amount) {
  return carryReportBillSource({ itemCategory: item.category, slno, description, weight: Number(weight || 0), amount: Number(amount || 0) }, item);
}

function salesMcReportSummaryColumns() {
  return [
    { key: "itemCategory", label: "Item_Categ" },
    { key: "slno", label: "Slno" },
    { key: "description", label: "Description" },
    { key: "weight", label: "Weight", numeric: true, format: (value) => numberValue(value, 3) },
    { key: "amount", label: "Amount", numeric: true, format: (value) => numberValue(value, 2) }
  ];
}

function salesSummaryConfig(rows, option) {
  if (option === "Day Summary") return salesDaySummaryConfig(rows);
  if (option === "Month Summary") return salesMonthSummaryConfig(rows);
  if (option === "Item Wise Day Summary") return salesItemWiseDaySummaryConfig(rows);
  if (option === "Item Wise Summary") return salesItemWiseSummaryConfig(rows);
  const key = option.includes("Day") ? "date" : option.includes("Month") ? "month" : option.includes("Category") ? "category" : option.includes("Salesman") ? "staffName" : option.includes("Agent") ? "agent" : option.includes("Brand") ? "brand" : option.includes("Payment") ? "paymentMode" : option.includes("MC") ? "itemName" : "itemName";
  const summaryRows = summarizeSalesRows(rows, key);
  return {
    gridClass: "sales-summary-grid",
    columns: [
      { key: "label", label: salesSummaryLabel(key) },
      { key: "bills", label: "Bills", numeric: true, format: (value) => numberValue(value, 0) },
      { key: "nos", label: "Nos", numeric: true, format: (value) => numberValue(value, 0) },
      { key: "gross", label: "Gross", numeric: true, format: (value) => numberValue(value, 3) },
      { key: "net", label: "Net", numeric: true, format: (value) => numberValue(value, 3) },
      { key: "mc", label: "MC", numeric: true, format: (value) => trimMoney(value) },
      { key: "discount", label: "Discount", numeric: true, format: (value) => trimMoney(value) },
      { key: "amount", label: "Amount", numeric: true, format: (value) => trimMoney(value) }
    ],
    rows: summaryRows
  };
}

function salesSummaryLabel(key) {
  return ({ date: "Date", month: "Month", category: "Category", staffName: "Salesman", agent: "Agent", brand: "Brand", paymentMode: "PaymentMode", itemName: "Name" })[key] || "Name";
}

function summarizeSalesRows(rows, key) {
  const grouped = new Map();
  rows.forEach((row) => {
    const label = key === "month" ? formatSalesMonth(row.date) : (row[key] || "Not Set");
    const item = grouped.get(label) || { label, billIds: new Set(), bills: 0, nos: 0, gross: 0, net: 0, mc: 0, discount: 0, amount: 0 };
    item.billIds.add(row.bill?.id || row.billNo);
    item.nos += Number(row.qty || 0);
    item.gross += Number(row.gross || 0);
    item.net += Number(row.net || 0);
    item.mc += Number(row.mc || 0);
    item.discount += Number(row.discount || 0);
    item.amount += Number(row.amount || 0);
    item.bills = item.billIds.size;
    carryReportBillSource(item, row);
    grouped.set(label, item);
  });
  return [...grouped.values()].map(({ billIds, ...row }) => row);
}

function salesItemWiseDaySummaryConfig(rows) {
  const columns = salesItemWiseDaySummaryColumns();
  const reportRows = salesItemWiseDaySummaryRows(rows);
  return {
    gridClass: "sales-item-day-summary-grid",
    columns,
    rows: reportRows
  };
}

function salesItemWiseSummaryConfig(rows) {
  const columns = salesItemWiseDaySummaryColumns();
  const reportRows = salesItemWiseSummaryRows(rows);
  return {
    gridClass: "sales-item-summary-grid",
    columns,
    rows: reportRows
  };
}

function salesItemWiseSummaryRows(rows) {
  const grouped = new Map();
  rows.forEach((row) => {
    const item = grouped.get(row.itemName) || emptySalesItemDayTotal(row.itemName);
    addSalesItemDayValues(item, row);
    grouped.set(row.itemName, item);
  });
  const output = [...grouped.values()];
  const total = emptySalesItemDayTotal("", "day-total-row");
  output.forEach((row) => addSalesItemDayValues(total, row));
  if (output.length) output.push(total);
  return output;
}

function salesItemWiseDaySummaryRows(rows) {
  const byDate = new Map();
  rows.forEach((row) => {
    const dateBucket = byDate.get(row.date) || [];
    dateBucket.push(row);
    byDate.set(row.date, dateBucket);
  });
  const output = [];
  const grand = emptySalesItemDayTotal("Grand Total", "grand-total-row");
  [...byDate.entries()].forEach(([date, dateRows]) => {
    output.push({ itemName: date, rowClass: "date-header-row" });
    const grouped = new Map();
    dateRows.forEach((row) => {
      const item = grouped.get(row.itemName) || emptySalesItemDayTotal(row.itemName);
      addSalesItemDayValues(item, row);
      grouped.set(row.itemName, item);
    });
    const dayTotal = emptySalesItemDayTotal("Day Total", "day-total-row");
    [...grouped.values()].forEach((item) => {
      output.push(item);
      addSalesItemDayValues(dayTotal, item);
      addSalesItemDayValues(grand, item);
    });
    output.push(dayTotal);
  });
  if (output.length) output.push(grand);
  return output;
}

function emptySalesItemDayTotal(itemName, rowClass = "") {
  return { itemName, nos: 0, gross: 0, wastage: 0, stone: 0, stoneCrg: 0, mcVa: 0, tmc: 0, net: 0, total: 0, rowClass };
}

function addSalesItemDayValues(target, row) {
  carryReportBillSource(target, row);
  target.nos += Number(row.nos ?? row.qty ?? 0);
  target.gross += Number(row.gross || 0);
  target.wastage += Number(row.wastage || 0);
  target.stone += Number(row.stone || 0);
  target.stoneCrg += Number(row.stoneCrg ?? row.stoneAmount ?? 0);
  target.mcVa += Number(row.mcVa ?? row.mc ?? 0);
  target.tmc += Number(row.tmc ?? (Number(row.mc || 0) + Number(row.stoneAmount || 0)));
  target.net += Number(row.net || 0);
  target.total += Number(row.total ?? row.itemTotal ?? row.amount ?? 0);
}

function salesItemWiseDaySummaryColumns() {
  return [
    { key: "itemName", label: "ItemName" },
    { key: "nos", label: "NoS", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 0) },
    { key: "gross", label: "Gross", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 3) },
    { key: "wastage", label: "Wastage", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 3) },
    { key: "stone", label: "Stone", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 3) },
    { key: "stoneCrg", label: "Stone_Crg", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 3) },
    { key: "mcVa", label: "MC/VA", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 3) },
    { key: "tmc", label: "TMC", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 3) },
    { key: "net", label: "Net", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 3) },
    { key: "total", label: "Total", numeric: true, format: (value, row) => row.rowClass === "date-header-row" ? "" : numberValue(value, 3) }
  ];
}

function salesWeightConfig(rows, option) {
  if (option === "Weight Report Net") return salesWeightReportNetConfig(rows);
  const filtered = option.includes("Net") ? rows.filter((row) => row.net !== 0) : rows;
  return {
    gridClass: "sales-weight-grid",
    columns: [
      { key: "date", label: "Date" },
      { key: "itemName", label: "ItemName" },
      { key: "category", label: "Category" },
      { key: "qty", label: "Nos", numeric: true, format: (value) => numberValue(value, 0) },
      { key: "gross", label: "Gross", numeric: true, format: (value) => numberValue(value, 3) },
      { key: "stone", label: "Stone", numeric: true, format: (value) => numberValue(value, 3) },
      { key: "net", label: "Net", numeric: true, format: (value) => numberValue(value, 3) },
      { key: "amount", label: "Amount", numeric: true, format: (value) => trimMoney(value) }
    ],
    rows: filtered
  };
}

function salesWeightReportNetConfig(rows) {
  const billRows = salesWeightReportNetRows(rows);
  const columns = salesWeightReportNetColumns();
  return {
    gridClass: "sales-weight-net-grid",
    columns,
    rows: billRows,
    totals: salesTotalsForColumns(billRows, columns)
  };
}

function salesWeightReportNetRows(rows) {
  return uniqueSalesBills(rows).map((bill) => {
    const relatedRows = rows.filter((row) => row.bill === bill);
    return {
      entryNo: bill.entryNo || bill.id || "",
      branchEntryNo: salesBranchEntryNo(bill, 0),
      date: bill.date || "",
      partyName: bill.customer || bill.partyName || "",
      qty: sumField(relatedRows, "qty"),
      column1: "Sales",
      grossWeight: sumField(relatedRows, "gross"),
      wastage: sumField(relatedRows, "wastage"),
      stoneWeight: sumField(relatedRows, "stone"),
      netWeight: sumField(relatedRows, "net")
    };
  }).filter((row) => row.netWeight !== 0 || row.grossWeight !== 0 || row.qty !== 0);
}

function salesWeightReportNetColumns() {
  return [
    { key: "entryNo", label: "EntryNo" },
    { key: "branchEntryNo", label: "BRANCHEN" },
    { key: "date", label: "Date" },
    { key: "partyName", label: "Party Name" },
    { key: "qty", label: "Qty", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    { key: "column1", label: "Column1" },
    { key: "grossWeight", label: "Gross_Weig", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "wastage", label: "Wastage", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stoneWeight", label: "Stone_Weig", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "netWeight", label: "Net_Weight", numeric: true, total: true, format: (value) => numberValue(value, 3) }
  ];
}

function salesDaySummaryConfig(rows) {
  const billRows = salesBillWiseRows(rows);
  const columns = salesDaySummaryColumns();
  const summaryRows = salesDaySummaryRows(billRows);
  return {
    gridClass: "sales-day-summary-grid",
    columns,
    rows: summaryRows,
    totals: salesTotalsForColumns(summaryRows, columns)
  };
}

function salesMonthSummaryConfig(rows) {
  const billRows = salesBillWiseRows(rows);
  const columns = salesMonthSummaryColumns();
  const summaryRows = salesMonthSummaryRows(billRows);
  return {
    gridClass: "sales-month-summary-grid",
    columns,
    rows: summaryRows,
    totals: salesTotalsForColumns(summaryRows, columns)
  };
}

function salesMonthSummaryRows(billRows) {
  const monthlyRows = billRows.map((row) => ({ ...row, date: formatSalesMonth(row.date) }));
  return salesDaySummaryRows(monthlyRows).map((row) => ({ month: row.date, ...row }));
}

function salesMonthSummaryColumns() {
  return salesDaySummaryColumns().map((column) => column.key === "date" ? { ...column, key: "month", label: "Month" } : column);
}

function salesDaySummaryRows(billRows) {
  const grouped = new Map();
  billRows.forEach((row) => {
    const item = grouped.get(row.date) || {
      date: row.date,
      invoiceTotal: 0,
      exchange: 0,
      returnAmount: 0,
      orderAmount: 0,
      couponAmount: 0,
      bankAmount: 0,
      gstAmount: 0,
      additionAmount: 0,
      discountAmount: 0,
      schemeDiscount: 0,
      rateDiffDiscount: 0,
      billAmount: 0,
      cashReceived: 0,
      billBalance: 0
    };
    item.invoiceTotal += Number(row.salesTotal || 0);
    item.exchange += Number(row.exchange || 0);
    item.returnAmount += Number(row.returnAmount || 0);
    item.orderAmount += Number(row.orderAdvance || 0);
    item.couponAmount += Number(row.coupon || 0);
    item.bankAmount += Number(row.bank || 0);
    item.gstAmount += Number(row.tax || 0);
    item.additionAmount += Number(row.addition || 0);
    item.discountAmount += Number(row.discount || row.flatDiscount || 0);
    item.schemeDiscount += Number(row.schemeDiscount || 0);
    item.rateDiffDiscount += Number(row.rateDiffDiscount || 0);
    item.billAmount += Number(row.billAmount || 0);
    item.cashReceived += Number(row.cashReceived || 0);
    item.billBalance += Number(row.balance || 0);
    grouped.set(row.date, item);
  });
  return [...grouped.values()];
}

function salesDaySummaryColumns() {
  const amount = (key, label) => ({ key, label, numeric: true, total: true, format: (value) => numberValue(value, 3) });
  return [
    { key: "date", label: "Date" },
    amount("invoiceTotal", "InvoiceTota"),
    amount("exchange", "Exchange"),
    amount("returnAmount", "Return_Am"),
    amount("orderAmount", "Order_Amt"),
    amount("couponAmount", "Coupen_Am"),
    amount("bankAmount", "Bank_Amt"),
    amount("gstAmount", "Gst_Amt"),
    amount("additionAmount", "Addition_An"),
    amount("discountAmount", "Discount_A"),
    amount("schemeDiscount", "SchemeDisc"),
    amount("rateDiffDiscount", "RateDiffDisc"),
    amount("billAmount", "Bill_Amt"),
    amount("cashReceived", "Cash_Rece"),
    amount("billBalance", "BillBalance")
  ];
}

function salesDmdConfig(option) {
  const rows = reportRecords("dmdWholesales")
    .filter((bill) => isDateWithinPeriod(bill.date || bill.invoiceDate, salesReportOptions.from, salesReportOptions.to))
    .flatMap((bill) => (bill.lines || []).length ? bill.lines.map((line) => ({ bill, line })) : [{ bill, line: {} }])
    .map(({ bill, line }) => ({
      date: bill.date || bill.invoiceDate || "",
      invoiceNo: bill.invoiceNo || bill.entryNo || "",
      partyName: bill.partyName || bill.customer || "",
      itemName: line.itemName || line.itemDescription || "DMD Wholesale",
      nos: Number(line.nos || line.qty || 0),
      gross: Number(line.gross || line.grossWeight || 0),
      net: Number(line.net || line.netWeight || 0),
      amount: Number(line.amount || line.itemTotal || bill.cashPayment || 0)
    }));
  return {
    gridClass: "sales-dmd-grid",
    columns: [
      { key: "date", label: "Date" },
      { key: "invoiceNo", label: "InvoiceNo" },
      { key: "partyName", label: "Party" },
      { key: "itemName", label: option.includes("Details") ? "ItemName" : "Summary" },
      { key: "nos", label: "Nos", numeric: true, format: (value) => numberValue(value, 0) },
      { key: "gross", label: "Gross", numeric: true, format: (value) => numberValue(value, 3) },
      { key: "net", label: "Net", numeric: true, format: (value) => numberValue(value, 3) },
      { key: "amount", label: "Amount", numeric: true, format: (value) => trimMoney(value) }
    ],
    rows
  };
}

function salesTopMovingConfig(rows) {
  const grouped = new Map();
  rows.forEach((row) => {
    const itemId = row.itemId || itemIdForSalesItem(row.itemName);
    const itemName = row.itemName || "";
    const key = `${itemId}::${itemName}`;
    const item = grouped.get(key) || { itemId, itemName, qty: 0, gross: 0, stone: 0, net: 0 };
    item.qty += Number(row.qty || 0);
    item.gross += Number(row.gross || 0);
    item.stone += Number(row.stone || 0);
    item.net += Number(row.net || 0);
    carryReportBillSource(item, row);
    grouped.set(key, item);
  });
  const reportRows = [...grouped.values()]
    .sort((left, right) => Number(right.gross || 0) - Number(left.gross || 0) || left.itemName.localeCompare(right.itemName));
  const columns = salesTopMovingColumns();
  return {
    gridClass: "sales-top-moving-grid",
    columns,
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, columns)
  };
}

function salesTopMovingColumns() {
  return [
    { key: "itemId", label: "ItemID" },
    { key: "itemName", label: "ItemName" },
    { key: "qty", label: "Qty", numeric: true, total: true, format: (value) => numberValue(value, 0) },
    { key: "gross", label: "Gross", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "stone", label: "Stone", numeric: true, total: true, format: (value) => numberValue(value, 3) },
    { key: "net", label: "Net", numeric: true, total: true, format: (value) => numberValue(value, 3) }
  ];
}

function salesPendingConfig(option) {
  const salesRows = salesReportSourceRows("Sales");
  const grouped = new Map();
  const stockRows = sharedWorkspace ? sharedReportStock.map((tag) => ({
    barcode: tag.barcode, itemCategory: tag.carats !== undefined ? "Diamond" : "", iid: tag.itemId, name: tag.itemName, net: tag.net
  })) : BARCODE_WISE_CLOSING_STOCK;
  stockRows.forEach((stock) => {
    grouped.set(stock.barcode, {
      category: stock.itemCategory || stock.type || itemCategoryForName(stock.name),
      itemId: stock.iid || itemIdForSalesItem(stock.name),
      itemName: stock.name || "",
      barcode: stock.barcode || "",
      netIn: Number(stock.net || 0),
      netOut: 0,
      netDiff: Number(stock.net || 0)
    });
  });
  salesRows.forEach((row) => {
    const barcode = row.barcode || `${row.itemId || itemIdForSalesItem(row.itemName)}-${row.entryNo || row.sl}`;
    const item = grouped.get(barcode) || {
      category: row.category || itemCategoryForName(row.itemName),
      itemId: row.itemId || itemIdForSalesItem(row.itemName),
      itemName: row.itemName || "",
      barcode,
      netIn: 0,
      netOut: 0,
      netDiff: 0
    };
    item.netOut -= Math.abs(Number(row.net || 0));
    if (sharedWorkspace) item.netIn += Math.abs(Number(row.net || 0));
    item.netDiff = Number(item.netIn || 0) + Number(item.netOut || 0);
    grouped.set(barcode, item);
  });
  const pendingOnly = option === "CASHPOINT Pending";
  const reportRows = [...grouped.values()]
    .filter((row) => !pendingOnly || Math.abs(Number(row.netDiff || 0)) > 0.0005)
    .sort((left, right) => `${left.category} ${left.itemId} ${left.itemName} ${left.barcode}`.localeCompare(`${right.category} ${right.itemId} ${right.itemName} ${right.barcode}`));
  return {
    gridClass: "sales-pending-grid",
    columns: [
      { key: "category", label: "Category" },
      { key: "itemId", label: "itemID" },
      { key: "itemName", label: "ItemName" },
      { key: "barcode", label: "Barcode" },
      { key: "netIn", label: "Net IN", numeric: true, total: true, format: (value) => numberValue(value, 3) },
      { key: "netOut", label: "Net OUT", numeric: true, total: true, format: (value) => numberValue(value, 3) },
      { key: "netDiff", label: "Netdiff", numeric: true, total: true, format: (value) => numberValue(value, 3) }
    ],
    rows: reportRows,
    totals: salesTotalsForColumns(reportRows, [
      { key: "netIn", total: true },
      { key: "netOut", total: true },
      { key: "netDiff", total: true }
    ])
  };
}

function uniqueSalesBills(rows) {
  return [...new Map(rows.map((row) => [row.bill?.id || row.billNo, row.bill])).values()].filter(Boolean);
}

function formatSalesMonth(dateValue) {
  const iso = toDateInputValue(dateValue);
  const date = new Date(iso);
  return date.toLocaleString("en-US", { month: "short", year: "numeric" });
}

function displaySalesDate(value) {
  const iso = toDateInputValue(value);
  const [year, month, day] = iso.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(day).toString().padStart(2, "0")}-${months[Number(month) - 1]}-${year}`;
}

function normalizeSalesDateInput(value) {
  const text = String(value || "").trim();
  const named = text.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (named) {
    const months = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
    return `${named[1].padStart(2, "0")}/${months[named[2].toLowerCase()] || "01"}/${named[3]}`;
  }
  return formatDisplayDate(toDateInputValue(text));
}

