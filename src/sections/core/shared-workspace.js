const sharedMasterKeys = ["parties", "staffs", "itemMasters", "accountMasters", "itemCategories", "miscellaneous"];
let sharedStaff = null;
let sharedMasterSnapshot = null;
let sharedBusy = false;
let sharedStatus = "";
let sharedStock = [];
let sharedBarcodeQuery = "";
let sharedSalePending = null;
let sharedPurchasePending = null;
let sharedPurchaseDraft = null;
let sharedReturnDraft = null;
let sharedStockDocumentPending = null;
let sharedBarcodeHistory = [];

async function sharedRequest(path, method = "GET", body) {
  const response = await fetch(path, body === undefined ? undefined : {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  if (response.status === 401) {
    sharedStaff = null;
    render();
    throw new Error("Sign in again to continue.");
  }
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "Could not reach the shared database.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function sharedScreenConnected(view = active) {
  const isAdmin = sharedStaff?.role === "admin";
  return (view === "Sales" && salesView === "Sales Invoice") ||
    (view === "Stock" && stockView === "Stock Register") ||
    (isAdmin && (view === "Management" ||
      (view === "Barcode" && barcodeView === "Barcode Entry") ||
      (view === "Purchase" && purchaseView === "Purchase Invoice") || Boolean(sharedStockDocumentKind(view))));
}

function sharedStockDocumentKind(view = active) {
  if (view === "Purchase" && purchaseView === "Purchase Return") return "purchase-return";
  if (view === "Stock" && stockView === "Stock Adjustments") return "stock-adjustment";
  return "";
}

async function lockSharedWorkspace() {
  try {
    await sharedRequest("/api/staff/sign-out", "POST", {});
    window.location.replace("/");
  } catch (error) {
    sharedStatus = error.message;
    render();
  }
}

function applySharedMasters(snapshot) {
  sharedMasterSnapshot = snapshot;
  for (const key of sharedMasterKeys) state[key] = structuredClone(snapshot.data[key]);
}

async function refreshSharedWorkspace(view = active) {
  if (sharedBusy || !sharedStaff) return;
  if (sharedStockDocumentPending && sharedStockDocumentPending.kind !== sharedStockDocumentKind(view)) {
    if (sharedStockDocumentPending.kind === "purchase-return") {
      active = "Purchase";
      purchaseView = "Purchase Return";
      state.bills = [sharedReturnDraft];
    } else {
      active = "Stock";
      stockView = "Stock Adjustments";
    }
    sharedStatus = "Retry the pending action before leaving this document.";
    render();
    return;
  }
  if (sharedSalePending && (view !== "Sales" || salesView !== "Sales Invoice")) {
    active = "Sales";
    salesView = "Sales Invoice";
    sharedStatus = "Retry Save to confirm the pending invoice before leaving it.";
    render();
    return;
  }
  if (sharedPurchasePending && (view !== "Purchase" || purchaseView !== "Purchase Invoice")) {
    active = "Purchase";
    purchaseView = "Purchase Invoice";
    sharedStatus = "Retry Save to confirm the pending purchase before leaving it.";
    render();
    return;
  }
  sharedBusy = true;
  try {
    if (sharedStaff.role === "admin") applySharedMasters(await sharedRequest("/api/pilot/masters"));
    if (view === "Sales" && sharedScreenConnected(view)) {
      state.parties = (await sharedRequest("/api/pilot/customers")).customers;
      await loadSharedSales();
    }
    if (view === "Purchase" && sharedScreenConnected(view)) {
      if (purchaseView === "Purchase Return") {
        if (!sharedReturnDraft) resetSharedStockDocument("purchase-return");
        state.bills = [sharedReturnDraft];
      } else {
        if (!sharedPurchaseDraft) newSharedPurchase();
        state.bills = [sharedPurchaseDraft];
      }
    }
    if (view === "Stock" && stockView === "Stock Adjustments" && !stockAdjustmentDraft) {
      resetSharedStockDocument("stock-adjustment");
    }
    const result = await sharedRequest("/api/pilot/stock-register");
    sharedStock = result.stock;
    state.stock = sharedStock;
    active = view;
    sharedStatus = "";
    sharedBarcodeHistory = [];
    if (view === "Stock" && stockView === "Stock Register" && sharedBarcodeQuery.trim()) {
      const barcode = sharedBarcodeQuery.trim();
      if (sharedStock.some((row) => row.barcode === barcode.toUpperCase())) {
        ({ history: sharedBarcodeHistory } = await sharedRequest(`/api/pilot/stock-history?barcode=${encodeURIComponent(barcode)}`));
      }
    }
  } catch (error) {
    sharedStatus = error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

async function startSharedWorkspace() {
  try {
    const result = await sharedRequest("/api/staff/session");
    sharedStaff = result.staff;
    authenticated = true;
    state.barcodeEntries = [];
    state.itemTransfers = [];
    state.stockAdjustments = [];
    state.bills = [];
    await refreshSharedWorkspace("Dashboard");
  } catch (error) {
    sharedStatus = error.message;
    render();
  }
}

function sharedWorkspaceShell() {
  if (!sharedStaff) return `<main class="content"><p>${escapeHtml(sharedStatus || "Checking staff session…")}</p><a href="/">Staff sign-in</a></main>`;
  return appShell();
}

function sharedScreenContent() {
  const connected = sharedScreenConnected();
  const adminView = (active === "Management" || sharedStockDocumentKind() || (active === "Purchase" && purchaseView === "Purchase Invoice") ||
    (active === "Barcode" && barcodeView === "Barcode Entry")) && sharedStaff.role !== "admin";
  const note = adminView ? "An administrator account is required for shared access to this screen."
    : "Preview only. This screen does not post to the shared database.";
  return `
    ${connected ? "" : `<p>${note}</p>`}
    ${sharedStatus ? `<p role="status">${escapeHtml(sharedStatus)}</p>` : ""}
    ${active === "Stock" && stockView === "Stock Register" ? `<label>Find by barcode <input type="search" data-shared-barcode value="${escapeHtml(sharedBarcodeQuery)}" autocomplete="off" /></label>` : ""}
    ${connected ? route() : `<div inert>${route()}</div>`}
    ${active === "Stock" && stockView === "Stock Register" ? sharedBarcodeHistoryPanel() : ""}
  `;
}

function sharedBarcodeHistoryPanel() {
  if (!sharedBarcodeHistory.length) return "";
  const balance = ({ qty, gross, stone }) =>
    `${qty} / ${gross == null ? "—" : gross.toFixed(4)} / ${stone == null ? "—" : stone.toFixed(4)}`;
  const labels = { receipt: "Receipt", opening: "Opening stock", sale: "Sale", "sale-reversal": "Sale reversal",
    "purchase-return": "Purchase return", "purchase-return-reversal": "Purchase return reversal",
    "stock-adjustment": "Stock adjustment", "stock-adjustment-reversal": "Stock adjustment reversal",
    "work-issue": "Work order issue", "work-return": "Work order return",
    "weight-correction": "Weight correction", "weight-correction-reversal": "Weight correction reversal" };
  return `<section class="panel" aria-label="Barcode history"><h2>Barcode history</h2><table>
    <thead><tr><th>Movement</th><th>Document</th><th>When</th><th>Staff</th><th>Before (Qty / Gross / Stone)</th>
    <th>After (Qty / Gross / Stone)</th><th>Reason</th></tr></thead>
    <tbody>${sharedBarcodeHistory.map((event) => `<tr><td>${labels[event.kind]}</td><td>${escapeHtml(event.id)}</td>
      <td>${escapeHtml(new Date(event.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }))}</td>
      <td>${escapeHtml(event.by || "")}</td><td>${balance(event.before)}</td><td>${balance(event.after)}</td>
      <td>${escapeHtml(event.reason || "")}</td></tr>`).join("")}</tbody></table></section>`;
}

function resetSharedStockDocument(kind) {
  const id = crypto.randomUUID();
  if (kind === "purchase-return") {
    sharedReturnDraft = normalizeBill({ id, type: "Purchase Return", returnEntryNo: id,
      date: new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
      sections: { sales: [], exchange: [], return: [] } });
    state.bills = [sharedReturnDraft];
  } else {
    stockAdjustmentDraft = normalizeStockAdjustment({ id, entryNo: id, preparedBy: sharedStaff.username });
  }
}

function showSharedStockDocument(document) {
  const { id, kind, header, lines, reversal } = document;
  if (kind === "purchase-return") {
    sharedReturnDraft = normalizeBill({ id, type: "Purchase Return", billNo: id, date: header.date, returnEntryNo: id,
      returnRefNo: header.reference, customerId: header.supplierId, customer: document.supplier, address: document.address,
      location: header.location, paymentMode: header.paymentMode, preparedBy: document.postedBy,
      rateSnapshot: [...new Set(lines.map(({ rate }) => rate))].join(", "),
      amount: document.financials.invoiceTotal, balance: document.financials.accountBalance,
      sections: { sales: [], exchange: lines.map((line, index) => ({ ...line, id: `${id}-${index}` })), return: [] } });
    sharedReturnDraft.saved = true;
    state.bills = [sharedReturnDraft];
  } else {
    stockAdjustmentDraft = normalizeStockAdjustment({ ...header, id, refNo: header.reference, lines, saved: true });
  }
  sharedStatus = reversal ? `Reversed document ${id}. ${reversal.reason}` : `Shared document ${id}.`;
}

function sharedStockDocumentPayload(kind) {
  if (kind === "purchase-return") {
    const draft = structuredClone(sharedReturnDraft);
    capturePendingStockEntry(draft);
    return { id: draft.id, header: {
      reference: draft.returnRefNo || "", date: draft.date, supplierId: draft.customerId || "",
      paymentMode: draft.paymentMode || "Cash", location: draft.location || "LK1"
    }, lines: draft.sections.exchange };
  }
  const draft = captureOperationalPending("adjustment", structuredClone(stockAdjustmentDraft));
  return { id: draft.id, header: {
    reference: draft.refNo, date: draft.date, entryNo: draft.entryNo, time: draft.time,
    preparedBy: draft.preparedBy, reason: draft.reason
  }, lines: draft.lines.filter((line) => line.active !== false) };
}

function setupSharedStockDocumentFields(kind) {
  const isReturn = kind === "purchase-return";
  const draft = isReturn ? sharedReturnDraft : stockAdjustmentDraft;
  const shell = document.querySelector(isReturn ? ".purchase-entry-shell" : ".stock-adjustment-shell");
  if (!draft || !shell) return;
  if (draft.saved || sharedStockDocumentPending) {
    shell.querySelectorAll("input, select, textarea, .grid-add-button, .grid-delete").forEach((field) => {
      field.disabled = true;
    });
    shell.addEventListener("dblclick", (event) => event.stopImmediatePropagation(), true);
    return;
  }
  if (isReturn) {
    shell.querySelectorAll("[data-shared-return-field], [data-header-field]").forEach((field) => {
      const update = () => {
        const key = field.dataset.sharedReturnField || field.dataset.headerField;
        draft[key] = key === "date" ? formatDisplayDate(field.value) : field.value;
      };
      field.addEventListener("input", update);
      field.addEventListener("change", update);
    });
  }
  const barcode = shell.querySelector('[data-line-field="barcode"]');
  barcode?.addEventListener("input", () => {
    const row = barcode.closest("tr");
    const code = barcode.value.trim().toUpperCase();
    const item = sharedStock.find((stock) => stock.barcode === code && stock.qty === 1);
    const values = { itemName: item?.itemName || "", gross: item?.gross || 0, stone: item?.stone || 0,
      [isReturn ? "qty" : "nos"]: item?.qty ?? (isReturn ? 1 : 0) };
    for (const [key, value] of Object.entries(values)) {
      const field = row.querySelector(`[data-line-field="${key}"]`);
      if (field) field.value = value;
    }
  });
}

async function sharedStockDocumentAction(kind, action, reversalReason = "") {
  if (sharedBusy) return;
  const pending = sharedStockDocumentPending;
  if (pending && pending.action !== action) return;
  const isReturn = kind === "purchase-return";
  const path = `/api/pilot/stock-documents/${kind}`;
  const draft = isReturn ? sharedReturnDraft : stockAdjustmentDraft;
  if (!draft) return;
  if (action === "close-billing" || action === "close-stock-adjustment") {
    stockView = "Stock Register";
    return refreshSharedWorkspace("Stock");
  }
  if (action === "refresh" || action === "refresh-stock-adjustment") {
    resetSharedStockDocument(kind);
    return refreshSharedWorkspace();
  }
  if (action === "print-last-bill" || action === "print-stock-adjustment") {
    if (draft.saved && isReturn) openPrintModal();
    else if (draft.saved) window.print();
    return;
  }
  if (action === "shared-remove-return-row") {
    if (!draft.saved) {
      draft.sections.exchange.pop();
      render();
    }
    return;
  }
  const reversing = action === "void-bill" || action === "delete-stock-adjustment";
  if (reversing && draft.saved && !pending && !reversalReason) {
    openModal("Reverse shared document", "Enter the reason for reversing this stock movement.",
      input("reason", "Reason", "", "text", 'required maxlength="500"'),
      "Reverse", "sharedStockDocumentReversal");
    return;
  }
  sharedBusy = true;
  try {
    if (["edit-current-bill", "previous-bill", "next-bill"].includes(action)) {
      const { documents } = await sharedRequest(path);
      const index = documents.findIndex(({ id }) => id === draft.id);
      if (action === "edit-current-bill" && documents.length) {
        const options = documents.map(({ id, header, reversal }) => {
          const label = [header.entryNo !== id && header.entryNo, header.reference, id, reversal ? "Reversed" : ""].filter(Boolean).join(" · ");
          return `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`;
        }).join("");
        openModal("Open shared document", "Choose a saved stock document to view its original figures.",
          `<label><span>Document</span><select name="documentId">${options}</select></label>`, "Open", "openSharedStockDocument");
        return;
      }
      const candidate = documents[index < 0 ? 0 : index + (action === "previous-bill" ? 1 : -1)]?.id;
      if (candidate) {
        const result = await sharedRequest(`${path}/${encodeURIComponent(candidate)}`);
        showSharedStockDocument(result.document);
      } else {
        sharedStatus = "No further shared documents.";
      }
      return;
    }
    if (!pending && reversing) {
      if (!draft.saved) {
        resetSharedStockDocument(kind);
        return;
      }
      sharedStockDocumentPending = { kind, action, path: `${path}/${encodeURIComponent(draft.id)}/reverse`, body: { reason: reversalReason } };
    } else if (!pending) {
      if (draft.saved) throw new Error("Choose Refresh to start a new shared document.");
      sharedStockDocumentPending = { kind, action, path, body: sharedStockDocumentPayload(kind) };
    }
    const request = sharedStockDocumentPending;
    const result = await sharedRequest(request.path, "POST", request.body);
    sharedStockDocumentPending = null;
    showSharedStockDocument(result.document);
    state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
  } catch (error) {
    if ([400, 403, 404, 409, 422].includes(error.status)) sharedStockDocumentPending = null;
    sharedStatus = sharedStockDocumentPending ? `${error.message} Retry the same action to confirm the result.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

function sharedBillFromSale(sale) {
  const paymentBreakup = Object.fromEntries(Object.entries(sale.payment?.breakup ?? {})
    .map(([key, value]) => [key, key === "reference" ? value : value / 100]));
  const date = new Date(sale.postedAt);
  const bill = normalizeBill({
    id: sale.id, entryNo: sale.id, billNo: sale.id, type: "Sale", date: date.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
    time: date.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" }), staffName: sale.postedBy,
    customerId: sale.customer?.id, customer: sale.customer?.name, phone: sale.customer?.phone, address: sale.customer?.address,
    rateSnapshot: [...new Set(sale.lines.map((line) => line.rate))].join(", "),
    amount: sale.totalPaise / 100, paid: (sale.payment?.receivedPaise ?? 0) / 100, paymentBreakup,
    discount: (sale.discountPaise ?? 0) / 100, balance: (sale.payment?.balancePaise ?? sale.totalPaise) / 100,
    taxAmount: sale.lines.reduce((sum, line) => sum + line.tax, 0),
    totals: { flatDiscount: (sale.discountPaise ?? 0) / 100 },
    line: sale.lines[0], sections: { sales: sale.lines, exchange: [], return: [] }
  });
  // Use the posted line snapshots, including their recorded rates and tax amounts.
  bill.sections.sales = sale.lines.map((line, index) => ({
    description: "", wastage: 0, dmdAmount: 0, discount: 0,
    ...line, id: `${sale.id}-${index}`
  }));
  bill.line = bill.sections.sales[0];
  bill.saved = true;
  bill.sharedReversal = sale.reversal;
  return bill;
}

async function loadSharedSales() {
  const current = state.bills[0]?.type === "Sale" ? state.bills[0] : null;
  const { sales } = await sharedRequest("/api/pilot/sales");
  state.bills = sales.map(sharedBillFromSale);
  if (sharedSalePending && state.bills.some((bill) => bill.id === sharedSalePending.id)) sharedSalePending = null;
  if (current && !current.saved && !state.bills.some((bill) => bill.id === current.id)) state.bills.unshift(current);
  else if (current?.saved) {
    const index = state.bills.findIndex((bill) => bill.id === current.id);
    if (index >= 0) state.bills.unshift(state.bills.splice(index, 1)[0]);
  }
  if (!state.bills.length) {
    const id = crypto.randomUUID();
    state.bills.push(normalizeBill({ id, type: "Sale", billNo: id, date: new Date().toLocaleDateString("en-GB"),
      sections: { sales: [], exchange: [], return: [] } }));
  }
  billingView = "Sales";
  salesView = "Sales Invoice";
}

function newSharedPurchase() {
  const id = crypto.randomUUID();
  sharedPurchaseDraft = normalizeBill({ id, type: "Purchase Invoice", billNo: id, entryNo: id,
    date: new Date().toLocaleDateString("en-GB"), sections: { sales: [], exchange: [], return: [] } });
  state.bills = [sharedPurchaseDraft];
}

function showSharedPurchase(purchase) {
  sharedPurchaseDraft = normalizeBill({
    id: purchase.id, billNo: purchase.id, entryNo: purchase.id, refNo: purchase.reference,
    type: "Purchase Invoice", customer: purchase.supplier, customerId: purchase.supplierId,
    date: new Date(purchase.postedAt).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
    line: purchase.lines[0], sections: { sales: [], exchange: purchase.lines, return: [] }, ...purchase.amounts, saved: true
  });
  state.bills = [sharedPurchaseDraft];
}

async function saveSharedPurchase() {
  if (sharedBusy) return;
  sharedBusy = true;
  try {
    const bill = sharedPurchaseDraft;
    if (bill.saved) throw new Error("Choose New to start a shared purchase.");
    if (!sharedPurchasePending) {
      const draft = structuredClone(bill);
      capturePendingStockEntry(draft);
      const supplierId = draft.customerId || draft.partyId;
      if (!supplierId) throw new Error("Select a shared supplier.");
      const reference = document.querySelector("[data-shared-purchase-reference]")?.value.trim() || draft.id;
      const keys = ["addition", "discount", "cess", "tdsTcs", "roundOff", "cashPayment"];
      const amounts = Object.fromEntries(keys.filter((key) => draft[key] !== undefined).map((key) => [key, Number(draft[key])]));
      sharedPurchasePending = { id: draft.id, supplierId, reference, lines: draft.sections.exchange, amounts };
    }
    const { purchase } = await sharedRequest("/api/pilot/purchases", "POST", sharedPurchasePending);
    showSharedPurchase(purchase);
    sharedPurchasePending = null;
    sharedStatus = `Shared purchase saved. Invoice ID ${purchase.id}.`;
    state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
  } catch (error) {
    if (error.status === 400 || error.status === 409) sharedPurchasePending = null;
    sharedStatus = sharedPurchasePending ? `${error.message} Retry Save with the same purchase.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

async function sharedPurchaseAction(action) {
  if (action === "save-current-bill") return saveSharedPurchase();
  if (sharedBusy || sharedPurchasePending) return;
  if (action === "new-shared-purchase") { newSharedPurchase(); render(); return; }
  if (action === "close-billing") return refreshSharedWorkspace("Stock");
  if (action === "refresh") return refreshSharedWorkspace("Purchase");
  if (action === "edit-current-bill") {
    const id = window.prompt("Enter the shared purchase invoice ID")?.trim();
    if (!id) return;
    try {
      const { purchase } = await sharedRequest(`/api/pilot/purchases/${encodeURIComponent(id)}`);
      showSharedPurchase(purchase);
      sharedStatus = "";
    } catch (error) { sharedStatus = error.message; }
    render();
    return;
  }
  toast("This action is available in the regular demo.");
}

async function saveSharedSale() {
  if (sharedBusy) return;
  sharedBusy = true;
  try {
    const bill = captureSalesHeaderFields();
    if (!bill || bill.saved) throw new Error("Choose New to start a shared invoice.");
    if (!sharedSalePending) {
      const candidate = structuredClone(bill);
      capturePendingStockEntry(candidate);
      const adjustments = candidate.adjustments ?? {};
      const totals = candidate.totals ?? {};
      if (candidate.sections.exchange.length || candidate.sections.return.length ||
          [adjustments.salesOrder, adjustments.coupon, totals.addition, totals.rateDifference, totals.dmdAmount,
            totals.kfcGstAmount, totals.ledgerBalance, totals.billAmountRoundOff].some((value) => Number(value || 0))) {
        throw new Error("This shared screen posts standard tagged sales with optional flat discount and split payment.");
      }
      const lines = candidate.sections.sales;
      if (lines.some((line) => !line.barcode || Number(line.qty) !== 1 || Number(line.discount || 0))) {
        throw new Error("Enter one item per barcode. Use the invoice Discount field for a flat discount.");
      }
      const barcodes = lines.map((line) => line.barcode);
      const { preview } = await sharedRequest("/api/pilot/sale-preview", "POST", { barcodes });
      const discountPaise = Math.round(Number(totals.flatDiscount || 0) * 100);
      const payment = Object.fromEntries(Object.entries(normalizePaymentBreakup(candidate.paymentBreakup))
        .map(([key, value]) => [key, key === "reference" ? value : Math.round(value * 100)]));
      if (!Object.keys(payment).some((key) => key !== "reference" && payment[key])) {
        payment.cash = Math.round(Number(totals.cashReceived || candidate.paid || 0) * 100);
      }
      const customerId = candidate.customerId || "";
      if (candidate.customer && !customerId) throw new Error("Select the customer from the shared customer list.");
      if (!window.confirm(`Post shared invoice for ${money((preview.totalPaise - discountPaise) / 100)}?`)) return;
      sharedSalePending = { id: candidate.id, barcodes, quote: preview.quote, discountPaise, payment, customerId };
    }
    const { sale } = await sharedRequest("/api/pilot/sales", "POST", sharedSalePending);
    state.bills[0] = sharedBillFromSale(sale);
    sharedSalePending = null;
    sharedStatus = `Shared invoice saved. Invoice ID ${sale.id}.`;
    sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
    state.stock = sharedStock;
  } catch (error) {
    if (error.status === 400 || error.status === 409) sharedSalePending = null;
    sharedStatus = sharedSalePending ? `${error.message} Retry Save with the same invoice.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

function sharedSalesAction(action) {
  if (action === "save-current-bill") return saveSharedSale();
  if (sharedBusy) return;
  if (sharedSalePending && action !== "refresh") {
    sharedStatus = "Retry Save to confirm the pending invoice before leaving it.";
    render();
    return;
  }
  if (action === "new-sales-bill") return newSalesRecord();
  if (action === "refresh") return refreshSharedWorkspace("Sales");
  if (action === "close-billing") return refreshSharedWorkspace("Stock");
  if (action === "print-last-bill") {
    const bill = currentSalesRecord();
    if (bill?.saved) window.open(`/api/pilot/sales/${encodeURIComponent(bill.id)}/print`, "_blank", "noopener");
    else toast("Save or reopen an invoice before printing.");
    return;
  }
  if (action === "edit-current-bill" || action === "previous-bill" || action === "next-bill") {
    return refreshSharedWorkspace("Sales").then(() => {
      if (!sharedStaff || sharedStatus) return;
      if (action === "edit-current-bill") openExistingRecordPicker();
      else navigateSalesRecord(action === "previous-bill" ? "previous" : "next");
    });
  }
  toast("This action is available in the regular demo.");
}

async function commitSharedMasters(message) {
  if (sharedBusy || !sharedMasterSnapshot) return;
  sharedBusy = true;
  try {
    const data = Object.fromEntries(sharedMasterKeys.map((key) => [key, state[key]]));
    const saved = await sharedRequest("/api/pilot/masters", "PUT", { revision: sharedMasterSnapshot.revision, data });
    applySharedMasters(saved);
    sharedStatus = message;
  } catch (error) {
    applySharedMasters(sharedMasterSnapshot);
    sharedStatus = error.message;
  } finally {
    sharedBusy = false;
    closeModal();
    render();
  }
}

async function saveSharedBarcodeEntry() {
  if (sharedBusy || !sharedStaff) return;
  sharedBusy = true;
  try {
    if (barcodeEntryLine.itemId) barcodeEntryAddLine();
    const draft = barcodeEntryDraft;
    if (!draft.lines.length || !draft.date) throw new Error("Add at least one tagged item and choose an entry date.");
    const tags = draft.lines.map((raw) => {
      const line = barcodeEntryCalculate(raw);
      if (line.qty !== 1 || line.gross <= 0 || line.stone > line.gross) {
        throw new Error("Shared receipt currently accepts one weighed item per barcode.");
      }
      const item = state.itemMasters.find((entry) => entry.itemId === line.itemId);
      if (!item) throw new Error("Choose an existing shared item.");
      return {
        barcode: line.barcode, itemName: line.itemName, sharedRate: true,
        grossUnits: Math.round(line.gross * 10000), stoneUnits: Math.round(line.stone * 10000),
        vaBasisPoints: Math.round(line.va * 100), stoneChargePaise: Math.round(line.stoneCharge * 100),
        taxBasisPoints: 300,
        details: Object.fromEntries(Object.entries({ ...line, purity: item.typeWastage, entryDate: draft.date, receiptReference: draft.refNo, receiptRemarks: draft.remarks })
          .filter(([, value]) => typeof value === "number" || typeof value === "string"))
      };
    });
    const result = await sharedRequest("/api/pilot/stock-intakes", "POST", {
      id: draft.id, kind: "receipt", reference: draft.refNo.trim() || draft.id, tags
    });
    barcodeEntryDraft = null;
    barcodeEntryLine = {};
    barcodeEntryEditIndex = -1;
    barcodeEntryMessage = `Shared receipt saved. ${result.intake.tags.length} barcode(s) available.`;
    sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
    state.stock = sharedStock;
  } catch (error) {
    barcodeEntryMessage = error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}
