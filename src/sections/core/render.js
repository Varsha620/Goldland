let preservedSidebarScroll = 0;
let screenTransitionTimer = null;

function render({ animateScreen = false, contentScrollTop = null } = {}) {
  const currentSidebar = document.querySelector(".sidebar");
  if (currentSidebar) preservedSidebarScroll = currentSidebar.scrollTop;
  document.getElementById("app").innerHTML = sharedWorkspace ? sharedWorkspaceShell() : authenticated ? appShell() : loginScreen();
  const sidebar = document.querySelector(".sidebar");
  if (sidebar) sidebar.scrollTop = preservedSidebarScroll;
  const content = document.querySelector(".content");
  if (contentScrollTop !== null && content) content.scrollTop = contentScrollTop;
  if (animateScreen && content) content.classList.add("screen-enter");
  const businessReport = document.querySelector(".business-report");
  if (businessReport) {
    businessReport.classList.add("business-report-content");
    businessReport.classList.toggle("a4", financialReportOptions.a4);
    businessReport.style.setProperty("--financial-zoom", financialReportOptions.zoom);
  }
  bindEvents();
}

function normalizeSchemeMaster(item = {}) {
  return {
    schemeId: String(item.schemeId || "").trim().toUpperCase(),
    schemeName: String(item.schemeName || "").trim(),
    periodFrom: item.periodFrom || "",
    periodTo: item.periodTo || "",
    amount: Number(item.amount || 0),
    noOfEmi: Number(item.noOfEmi || 0),
    emiAmount: Number(item.emiAmount || 0),
    minEmi: Number(item.minEmi || 0),
    maxEmi: Number(item.maxEmi || 0),
    schemeHead: item.schemeHead || "Scheme Cash",
    schemeCash: item.schemeCash || "Cash in Hand",
    collectionDay: Number(item.collectionDay || 0),
    active: item.active !== false,
    disableAfterPeriod: Boolean(item.disableAfterPeriod)
  };
}

function normalizeSchemeCollectionLine(line = {}) {
  const amount = Number(line.amount || 0), goldRate = Number(line.goldRate || 0);
  return { id: line.id || crypto.randomUUID(), headId: line.headId || "", book: line.book || "", accountHead: line.accountHead || line.memberName || "", schemeId: line.schemeId || "", amount, goldRate, weight: Number(line.weight ?? (goldRate > 0 ? amount / goldRate : 0)), remark: line.remark || line.remarks || "", voucherNo: line.voucherNo || "", opAmount: Number(line.opAmount || 0), opWeight: Number(line.opWeight || 0), closingBalance: Number(line.closingBalance || 0) };
}

function normalizeSchemeCollection(item = {}) {
  return { id: item.id || crypto.randomUUID(), voucherNo: item.voucherNo || "", refNo: item.refNo || "", date: item.date || new Date().toISOString().slice(0, 10), time: item.time || new Date().toLocaleTimeString("en-US"), autoVoucher: item.autoVoucher !== false, preparedBy: item.preparedBy || "", sendSms: Boolean(item.sendSms), cashBank: item.cashBank || "Cash in Hand", bankCardType: item.bankCardType || "UPI", costCenter: item.costCenter || "cost1", collectedBy: item.collectedBy || "", goldRate: Number(item.goldRate || 13200), voucherDate: item.voucherDate || item.date || new Date().toISOString().slice(0, 10), narration: item.narration || "", separateVoucher: Boolean(item.separateVoucher), lines: (item.lines || []).map(normalizeSchemeCollectionLine) };
}

function normalizeSchemeClosureLine(line = {}) {
  return { id: line.id || crypto.randomUUID(), headId: line.headId || "", book: line.book || "", accountHead: line.accountHead || "", schemeId: line.schemeId || "", amount: Number(line.amount || 0), mode: line.mode || "Close", weight: Number(line.weight || 0), averageRate: Number(line.averageRate || 0), remark: line.remark || "", voucherNo: line.voucherNo || "", voucherDate: line.voucherDate || "" };
}

function normalizeSchemeClosure(item = {}) {
  return { id: item.id || crypto.randomUUID(), voucherNo: item.voucherNo || "", refNo: item.refNo || "", date: item.date || new Date().toISOString().slice(0, 10), time: item.time || new Date().toLocaleTimeString("en-US"), preparedBy: item.preparedBy || "", cashBank: item.cashBank || "Cash in Hand", bankCardType: item.bankCardType || "UPI", costCenter: item.costCenter || "cost1", collectedBy: item.collectedBy || "", goldRate: Number(item.goldRate || 13200), averageGoldRate: Number(item.averageGoldRate || 0), narration: item.narration || "", lines: (item.lines || []).map(normalizeSchemeClosureLine) };
}

function recalculateSchemeMemberInvestment(memberId) {
  const member = (state.schemes || []).find((item) => item.memberId === memberId); if (!member) return null;
  const openingAmount = Number(member.ledgerOpeningAmount ?? member.opAmount ?? 0), openingWeight = Number(member.ledgerOpeningWeight ?? member.opWeight ?? 0);
  let contributions = 0, acquiredWeight = 0, refunds = 0, releasedWeight = 0, closed = false, closeDate = "", closeVoucherNo = "";
  for (const voucher of state.schemeCollections || []) for (const line of voucher.lines || []) if (line.headId === memberId) { const amount = Number(line.amount || 0), rate = Number(line.goldRate || voucher.goldRate || 0); contributions += amount; acquiredWeight += Number(line.weight ?? (rate > 0 ? amount / rate : 0)); }
  for (const voucher of state.schemeClosures || []) for (const line of voucher.lines || []) if (line.headId === memberId) { const amount = Number(line.amount || 0), averageRate = Number(line.averageRate || voucher.averageGoldRate || 0); refunds += amount; releasedWeight += Number(line.weight ?? (averageRate > 0 ? amount / averageRate : 0)); if (line.mode === "Close") { closed = true; closeDate = voucher.date; closeVoucherNo = voucher.voucherNo; } }
  member.collection = contributions; member.investedAmount = Math.max(0, openingAmount + contributions - refunds); member.accumulatedWeight = Math.max(0, openingWeight + acquiredWeight - releasedWeight); member.balance = member.investedAmount; member.averageRate = member.accumulatedWeight > 0 ? member.investedAmount / member.accumulatedWeight : 0;
  member.refundAmount = refunds; member.closeWeight = releasedWeight; member.closeDate = closeDate; member.closeVoucherNo = closeVoucherNo; member.active = !closed && (member.investedAmount > 0 || refunds === 0); member.schemeStatus = member.active ? "Active" : "Closed";
  return member;
}

function renderScreen() {
  const content = document.querySelector(".content");
  const sidebar = document.querySelector(".sidebar");
  if (sidebar) preservedSidebarScroll = sidebar.scrollTop;
  if (sharedWorkspace && (sharedScreenConnected() || sharedSalePending || sharedPurchasePending ||
      sharedStockDocumentPending || sharedPurchaseVariantPending || sharedDiamondSalePending)) {
    void refreshSharedWorkspace();
    return;
  }
  if (!content || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    render({ animateScreen: true, contentScrollTop: 0 });
    return;
  }
  content.classList.remove("screen-enter");
  content.classList.add("screen-exit");
  window.clearTimeout(screenTransitionTimer);
  screenTransitionTimer = window.setTimeout(() => {
    render({ animateScreen: true, contentScrollTop: 0 });
    screenTransitionTimer = null;
  }, 120);
}

function renderAndFocus(selector) {
  render();
  const field = document.querySelector(selector);
  if (!field) return;
  field.focus();
  const end = field.value.length;
  field.setSelectionRange?.(end, end);
}

function loginScreen() {
  return `
    <main class="login-shell">
      <form class="login-card" id="loginForm">
        <div class="brand-mark">G</div>
        <p class="eyebrow">Goldland secure access</p>
        <h1>Enter shop password</h1>
        <p>One password opens the complete shop system for authorized staff.</p>
        <label>
          <span>Password</span>
          <input name="password" type="password" autocomplete="current-password" autofocus required />
        </label>
        <button class="primary">Unlock Goldland</button>
      </form>
    </main>
  `;
}

function appShell() {
  return `
    <main class="shell">
      ${sidebar()}
      <section class="workspace">
        ${topbar()}
        <div class="content">${sharedWorkspace ? sharedScreenContent() : route()}</div>
      </section>
    </main>
  `;
}

function sidebar() {
  const stockItems = STOCK_ITEMS;
  const workItems = WORK_ORDER_ITEMS;
  const isGroupOpen = (name) => expandedNavGroups.has(name);
  return `
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">G</div>
        <div>
          <strong>Goldland</strong>
          <span>Jewellery ERP</span>
        </div>
      </div>
      <nav>
        <button class="nav ${active === "Dashboard" ? "active" : ""}" data-nav="Dashboard">${icon("Dashboard")}<span>Dashboard</span></button>
        <div class="nav-group ${isGroupOpen("Sales") ? "open" : ""}">
          <button class="nav ${active === "Sales" ? "active" : ""}" data-nav="Sales">${icon("Billing")}<span>Sales</span><span class="chevron">⌄</span></button>
          <div class="subnav">
            ${SALES_ITEMS.map((item) => `<button class="subnav-item ${active === "Sales" && salesView === item ? "active" : ""}" data-sales-section="${item}">${item}</button>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Purchase") ? "open" : ""}">
          <button class="nav ${active === "Purchase" ? "active" : ""}" data-nav="Purchase">${icon("Transactions")}<span>Purchase</span><span class="chevron">⌄</span></button>
          <div class="subnav">
            ${PURCHASE_ITEMS.map((item) => `<button class="subnav-item ${active === "Purchase" && purchaseView === item ? "active" : ""}" data-purchase-section="${item}">${item}</button>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Stock") ? "open" : ""}">
          <button class="nav ${active === "Stock" ? "active" : ""}" data-nav="Stock">${icon("Stock")}<span>Stock</span><span class="chevron">v</span></button>
          <div class="subnav">
            ${stockItems.map((item) => `<button class="subnav-item ${active === "Stock" && stockView === item ? "active" : ""}" data-stock-section="${item}">${item}</button>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Barcode") ? "open" : ""}">
          <button class="nav ${active === "Barcode" ? "active" : ""}" data-nav="Barcode">${icon("Stock")}<span>Barcode</span><span class="chevron">v</span></button>
          <div class="subnav">
            ${BARCODE_ITEMS.map((item) => `<button class="subnav-item ${active === "Barcode" && barcodeView === item ? "active" : ""}" data-barcode-section="${item}">${item}</button>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Work Orders") ? "open" : ""}">
          <button class="nav ${active === "Work Orders" ? "active" : ""}" data-nav="Work Orders">${icon("Work Orders")}<span>Work Orders</span><span class="chevron">v</span></button>
          <div class="subnav">
            ${workItems.map((item) => `<button class="subnav-item ${active === "Work Orders" && workOrderView === item ? "active" : ""}" data-work-section="${item}">${item}</button>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Accounts") ? "open" : ""}">
          <button class="nav ${active === "Accounts" ? "active" : ""}" data-nav="Accounts">${icon("Accounts")}<span>Accounts</span><span class="chevron">v</span></button>
          <div class="subnav">
            ${ACCOUNT_ITEMS.map((item) => `<button class="subnav-item ${active === "Accounts" && accountView === item ? "active" : ""}" data-account-section="${item}">${item}</button>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Management") ? "open" : ""}">
          <button class="nav ${active === "Management" ? "active" : ""}" data-nav="Management">${icon("Management")}<span>Management</span><span class="chevron">⌄</span></button>
          <div class="subnav">
            ${MANAGEMENT_ITEMS.map((item) => `<button class="subnav-item ${active === "Management" && managementView === item ? "active" : ""}" data-management="${item}">${item}</button>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Financial Reports") || active === "Financial Reports" ? "open" : ""}">
          <button class="nav ${active === "Financial Reports" ? "active" : ""}" data-nav="Financial Reports">${icon("Financial Reports")}<span>Financial Reports</span><span class="chevron">v</span></button>
          <div class="subnav financial-reports-subnav">
            ${FINANCIAL_REPORT_ITEMS.map((item) => `<div class="financial-subnav-entry"><button class="subnav-item ${active === "Financial Reports" && selectedFinancialReport === item ? "active" : ""}" data-financial-report="${escapeHtml(item)}"><span>${escapeHtml(item)}</span>${item === "Voucher Reports" ? "<b>›</b>" : ""}</button>${item === "Voucher Reports" && selectedFinancialReport === "Voucher Reports" ? `<div class="voucher-sidebar-submenu">${VOUCHER_REPORT_ITEMS.map((child) => `<button class="subnav-item ${selectedVoucherReport === child ? "active" : ""}" data-voucher-report="${escapeHtml(child)}">${escapeHtml(child)}</button>`).join("")}</div>` : ""}</div>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Reports") || active === "Reports" ? "open" : ""}">
          <button class="nav ${active === "Reports" ? "active" : ""}" data-nav="Reports">${icon("Reports")}<span>Reports</span><span class="chevron">v</span></button>
          <div class="subnav reports-subnav">
            ${REPORT_ROOT_MENU_ITEMS.map((item) => `
              <button class="subnav-item report-root-item ${selectedReport === (item.target || item.label) ? "active" : ""}" data-report-item="${escapeHtml(item.target || item.label)}">
                <span class="classic-menu-chevron">»</span>
                <span>${escapeHtml(item.label)}</span>
                ${item.hasSubmenu ? `<span class="report-root-arrow">›</span>` : ""}
              </button>
            `).join("")}
            ${diamondReportNavigation("sidebar")}
            ${transferReportNavigation("sidebar")}
            ${salesOrderReportNavigation("sidebar")}
            ${goldDepositReportNavigation("sidebar")}
            ${todaysDueReportNavigation("sidebar")}
            ${dayEndReportNavigation("sidebar")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Schemes") || active === "Schemes" ? "open" : ""}">
          <button class="nav ${active === "Schemes" ? "active" : ""}" data-nav="Schemes">${icon("Schemes")}<span>Scheme / Chitty</span><span class="chevron">v</span></button>
          <div class="subnav scheme-subnav">
            ${SCHEME_ITEMS.map((item, index) => `<button class="subnav-item ${active === "Schemes" && schemeView === item ? "active" : ""} ${index === 2 || index === 4 ? "scheme-menu-divider" : ""}" data-scheme-section="${escapeHtml(item)}"><span>${escapeHtml(item)}</span>${item === "Scheme Collection" ? "<kbd>Ctrl+Shift+S</kbd>" : ""}</button>`).join("")}
          </div>
        </div>
        <div class="nav-group ${isGroupOpen("Utilities") || active === "Utilities" ? "open" : ""}">
          <button class="nav ${active === "Utilities" ? "active" : ""}" data-nav="Utilities">${icon("Utilities")}<span>Utilities</span><span class="chevron">v</span></button>
          <div class="subnav utilities-subnav">
            ${UTILITY_ITEMS.map((item) => `<button class="subnav-item ${active === "Utilities" && utilityView === item ? "active" : ""}" data-utility-section="${escapeHtml(item)}">${escapeHtml(item)}</button>`).join("")}
          </div>
        </div>
      </nav>
      <div class="security-card">
        <span>Access mode</span>
        <strong>Single password</strong>
        <button class="secondary full" data-action="logout">Lock</button>
      </div>
    </aside>
  `;
}

function topbar() {
  const rateText = latestRates()
    .filter((item) => item.type === "Gold")
    .map((item) => `${item.grade} ${money(item.price)}/g`)
    .join(" | ");
  const title = active === "Management" ? managementView : active === "Sales" ? salesView : active === "Purchase" ? purchaseView : active === "Stock" ? stockView : active === "Barcode" ? barcodeView : active === "Work Orders" ? (workOrderView === "Complimentary Item" ? complimentaryView : workOrderView) : active === "Accounts" ? accountView : active === "Schemes" ? schemeView : active === "Utilities" ? utilityView : active === "Financial Reports" ? selectedFinancialReport || "Financial Reports" : active === "Reports" ? selectedReport || "Reports" : active;

  return `
    <header class="topbar">
      <div>
        <p class="eyebrow">Local-first shop system</p>
        <h1>${title}</h1>
      </div>
      <label class="command">
        <span>Find</span>
        <input id="search" data-global-menu-search placeholder="menu, report, bill, HUID..." value="${escapeHtml(globalMenuSearch)}" autocomplete="off" />
        <kbd>Ctrl K</kbd>
        ${globalSearchResults()}
      </label>
      <div class="topbar-rate-area">
        ${sharedWorkspace ? `<a href="/pilot/tools">Pilot tools</a>` : `
          <div class="rate-strip">${rateText}</div>
          <button class="rate-update-button" data-action="open-rate">Rate Update</button>`}
      </div>
    </header>
  `;
}

function reportsTopDropdown() {
  return `
    <div class="top-report-menu">
      <button class="top-report-trigger" type="button">Reports</button>
      <div class="top-report-dropdown">
        ${REPORT_ROOT_MENU_ITEMS.map((item) => `
          <button class="${selectedReport === (item.target || item.label) ? "active" : ""}" data-report-item="${escapeHtml(item.target || item.label)}">
            <span class="classic-menu-chevron">»</span>
            <span>${escapeHtml(item.label)}</span>
            ${item.hasSubmenu ? `<span class="top-report-arrow">›</span>` : ""}
          </button>
        `).join("")}
        ${diamondReportNavigation("top")}
        ${transferReportNavigation("top")}
        ${salesOrderReportNavigation("top")}
        ${goldDepositReportNavigation("top")}
        ${todaysDueReportNavigation("top")}
        ${dayEndReportNavigation("top")}
      </div>
    </div>
  `;
}

function diamondReportNavigation(placement = "sidebar") {
  const options = REPORT_ROOT_MENU_ITEMS.find((item) => item.label === "Diamond")?.children || [];
  const open = selectedReport === "Diamond" || options.some((item) => item.target === selectedReport);
  if (!open) return "";
  return `
    <div class="diamond-report-cascade ${placement}" aria-label="Diamond reports">
      ${options.map((item) => `<button class="${selectedReport === item.target ? "active" : ""}" data-report-item="${escapeHtml(item.target)}"><span class="classic-menu-chevron">»</span><span>${escapeHtml(item.label)}</span></button>`).join("")}
    </div>
  `;
}

function salesOrderReportNavigation(placement = "sidebar") {
  const options = REPORT_ROOT_MENU_ITEMS.find((item) => item.label === "Sales Order")?.children || [];
  const open = options.some((item) => item.target === selectedReport);
  if (!open) return "";
  return `<div class="diamond-report-cascade sales-order-report-cascade ${placement}" aria-label="Sales Order reports">${options.map((item) => `<button class="${selectedReport === item.target ? "active" : ""}" data-report-item="${escapeHtml(item.target)}"><span class="classic-menu-chevron">»</span><span>${escapeHtml(item.label)}</span></button>`).join("")}</div>`;
}

function goldDepositReportNavigation(placement = "sidebar") {
  const options = REPORT_ROOT_MENU_ITEMS.find((item) => item.label === "Gold Deposit")?.children || [];
  const open = options.some((item) => item.target === selectedReport);
  if (!open) return "";
  return `<div class="diamond-report-cascade gold-deposit-report-cascade ${placement}" aria-label="Gold Deposit reports">${options.map((item) => `<button class="${selectedReport === item.target ? "active" : ""}" data-report-item="${escapeHtml(item.target)}"><span class="classic-menu-chevron">»</span><span>${escapeHtml(item.label)}</span></button>`).join("")}</div>`;
}

function todaysDueReportNavigation(placement = "sidebar") {
  const options = REPORT_ROOT_MENU_ITEMS.find((item) => item.label === "Today's Dues")?.children || [];
  const open = options.some((item) => item.target === selectedReport);
  if (!open) return "";
  return `<div class="diamond-report-cascade todays-due-report-cascade ${placement}" aria-label="Today's Due reports">${options.map((item) => `<button class="${selectedReport === item.target ? "active" : ""}" data-report-item="${escapeHtml(item.target)}"><span class="classic-menu-chevron">»</span><span>${escapeHtml(item.label)}</span></button>`).join("")}</div>`;
}

function dayEndReportNavigation(placement = "sidebar") {
  const options = REPORT_ROOT_MENU_ITEMS.find((item) => item.label === "Day end Report")?.children || [];
  const open = options.some((item) => item.target === selectedReport);
  if (!open) return "";
  return `<div class="diamond-report-cascade day-end-report-cascade ${placement}" aria-label="Day End reports">${options.map((item) => `<button class="${selectedReport === item.target ? "active" : ""}" data-report-item="${escapeHtml(item.target)}"><span class="classic-menu-chevron">»</span><span>${escapeHtml(item.label)}</span></button>`).join("")}</div>`;
}

function transferReportNavigation(placement = "sidebar") {
  const options = REPORT_ROOT_MENU_ITEMS.find((item) => item.label === "Transfers")?.children || [];
  const smith = options.find((item) => item.label === "Smith");
  const smithChildren = smith?.children || [];
  const jeweller = options.find((item) => item.label === "Jeweller");
  const jewellerChildren = jeweller?.children || [];
  const open = selectedReport === "Transfers" || options.some((item) => item.target === selectedReport) || smithChildren.includes(selectedReport) || jewellerChildren.includes(selectedReport);
  if (!open) return "";
  const smithOpen = smithChildren.includes(selectedReport);
  const jewellerOpen = jewellerChildren.includes(selectedReport);
  return `<div class="transfer-report-cascade ${placement}" aria-label="Transfer reports">
    ${jewellerOpen ? `<div class="smith-transfer-report-cascade jeweller-transfer-report-cascade">${jewellerChildren.map((item) => `<button class="${selectedReport === item ? "active" : ""}" data-report-item="${escapeHtml(item)}"><span class="classic-menu-chevron">»</span><span>${escapeHtml(item)}</span></button>`).join("")}</div>` : ""}
    ${options.map((item) => `<button class="${selectedReport === item.target || (item.label === "Smith" && smithOpen) ? "active" : ""}" data-report-item="${escapeHtml(item.target)}"><span class="classic-menu-chevron">Â»</span><span>${escapeHtml(item.label)}</span>${item.children ? `<b>â€º</b>` : ""}</button>`).join("")}
    ${smithOpen ? `<div class="smith-transfer-report-cascade">${smithChildren.map((item) => `<button class="${selectedReport === item ? "active" : ""}" data-report-item="${escapeHtml(item)}"><span class="classic-menu-chevron">Â»</span><span>${escapeHtml(item)}</span></button>`).join("")}</div>` : ""}
  </div>`;
}

function route() {
  if (active === "Dashboard") return dashboard();
  if (active === "Sales") return sales();
  if (active === "Purchase") return purchase();
  if (active === "Billing") return sales();
  if (active === "Transactions") return transactions();
  if (active === "Stock") return stock();
  if (active === "Barcode") return barcodeModule();
  if (active === "Work Orders") return workOrders();
  if (active === "Management") return management();
  if (active === "Schemes") return schemes();
  if (active === "Accounts") return accounts();
  if (active === "Financial Reports") return financialReports();
  if (active === "Utilities") return utilitiesScreen();
  return reports();
}

function utilityStatusCard(title, description, status = "Ready") {
  return `<article class="utility-status-card"><div><span>${escapeHtml(status)}</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(description)}</p></div><button class="secondary" disabled>Awaiting screen reference</button></article>`;
}

