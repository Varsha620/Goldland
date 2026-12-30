function utilitiesScreen() {
  if (utilityView === "Day Lock") return dayLockScreen();
  if (utilityView === "Barcode Checking") return barcodeCheckingScreen();
  if (utilityView === "Barcode Verification") return barcodeVerificationScreen();
  const descriptions = {
    "Barcode Verification": "Enter a barcode to verify its item, weight, stock status and location.",
    "Barcode Checking": "Run a controlled physical-stock check with checked, missing, duplicate and unexpected barcode results.",
    "System Diagnostics": "Inspect storage availability, invalid totals, missing references and duplicate identifiers.",
    "Audit & Event Logs": "Review sign-ins, edits, deletions, reposting and day-lock activity with user and timestamp details.",
    "Backup & Restore": "Create validated dated backups and perform owner-authorized recovery.",
    "Data Integrity Check": "Reconcile stock, bills, ledgers, payments and transfers without silently changing data.",
    "Print Setup": "Configure printer, paper size, invoice layout and test printing."
  };
  const backupActions = sharedWorkspace && utilityView === "Backup & Restore" ?
    `<div><button class="secondary" data-recovery-command="backup" ${sharedRecoveryConfigured ? "" : "disabled"}>Create Backup</button>
      <button class="secondary" data-recovery-command="restore" ${sharedRecoveryConfigured ? "" : "disabled"}>Restore Copy</button></div>` : undefined;
  let status = backupActions && !sharedRecoveryConfigured ? "Office configuration required" : "Ready";
  let results = "";
  let actions = backupActions;
  if (sharedWorkspace && sharedStaff?.role === "admin" && utilityView === "System Diagnostics") {
    const checks = sharedDiagnostics;
    status = !checks ? "Awaiting shared diagnostics" :
      checks.integrity && !checks.missingReferences && !checks.invalidTotals && !checks.duplicateBarcodes ? "Checks passed" : "Review required";
    actions = "";
    if (checks) results = table(["Check", "Result"], [
      ["SQLite storage integrity", checks.integrity ? "Passed" : "Review required"],
      ["Missing references", checks.missingReferences], ["Unbalanced journals", checks.invalidTotals],
      ["Duplicate barcodes", checks.duplicateBarcodes],
      ["Sales", checks.sales], ["Purchase invoices", checks.purchases],
      ["Stock tags", checks.stockTags], ["Journals", checks.journals]
    ]);
  } else if (sharedWorkspace && sharedStaff?.role === "admin" && utilityView === "Audit & Event Logs") {
    status = sharedAuditEvents ? "Recent shared events" : "Awaiting shared events";
    actions = "";
    if (sharedAuditEvents) results = table(["Timestamp (UTC)", "User", "Event", "Reference"],
      sharedAuditEvents.map(({ at, actor, action, reference }) => [at, actor, action, reference].map(escapeHtml)));
  } else if (sharedWorkspace && sharedStaff?.role === "admin" && utilityView === "Data Integrity Check") {
    const check = sharedReconciliation;
    status = !check ? "Awaiting shared reconciliation" : check.exceptions.length ? "Review required" : "Checks passed";
    actions = "";
    if (check) results = integrityResults(check);
  } else if (sharedWorkspace && sharedStaff?.role === "admin" && utilityView === "Print Setup") {
    actions = '<a href="/api/pilot/test-print" target="_blank" rel="noopener">Open Test Print</a>';
    results = '<p class="soft-note">Open the test copy and select Print customer copy. In the browser print dialog, choose the printer and check the paper size, orientation, and scale against the preview.</p>';
  }
  return `<section class="utilities-page"><header class="utilities-hero"><div><p class="eyebrow">Owner &amp; software tools</p><h2>${escapeHtml(utilityView)}</h2><p>${escapeHtml(descriptions[utilityView] || "Technical utility workspace")}</p></div><span>Admin only</span></header><div class="utility-workspace">${utilityStatusCard(utilityView, descriptions[utilityView] || "Technical utility workspace", status, actions)}${results}</div></section>`;
}

function integrityResults({ sales, paymentTotalsPaise, purchases, purchaseReturns, stock, journalBalances, exceptions }) {
  const totals = table(["Document", "Posted", "Reversed", "Invoiced", "Paid / Received", "Balance Due", "Refund Due"], [
    ["Sales", sales.posted, sales.reversed, ...[sales.invoicedPaise, sales.receivedPaise, sales.duePaise, sales.refundDuePaise].map((value) => money(value / 100))],
    ...[["Purchases", purchases], ["Purchase returns", purchaseReturns]].map(([name, row]) =>
      [name, row.posted, row.reversed, ...[row.invoicedPaise, row.paidPaise, row.balancePaise].map((value) => money(value / 100)), "—"])
  ]);
  const paymentLabels = { cash: "Cash", gpay: "Google Pay", card: "Card", bank: "Bank", other: "Other" };
  return totals + table(["Sales payment mode", "Received"], Object.entries(paymentTotalsPaise)
    .map(([mode, amount]) => [paymentLabels[mode], money(amount / 100)])) +
    table(["Stock custody", "Tags", "Net weight (g)"], [
      ["Total", stock.tags, stock.netUnits], ["Available", stock.availableTags, stock.availableNetUnits],
      ["Sold", stock.soldTags, stock.soldNetUnits], ["Pending work", stock.pendingWorkTags, stock.pendingWorkNetUnits],
      ["Removed", stock.removedTags, stock.removedNetUnits]
    ].map(([name, count, units]) => [name, count, (units / 10000).toFixed(4)])) +
    table(["Ledger account", "Balance"], journalBalances.map(({ account, balancePaise }) =>
      [escapeHtml(account), money(balancePaise / 100)])) +
    (exceptions.length ? table(["Source record", "Exception"], exceptions.map(({ source, issue }) =>
      [escapeHtml(source), escapeHtml(issue)])) : "");
}

function dayLockScreen() {
  const lock = state.utilities?.dayLock || {}, users = (state.staffs || []).filter((staff) => staff.status !== "Inactive"), selectedUser = dayLockDraft.user || users[0]?.name || "Goldland";
  if (!utilityAdminAuthenticated && !(sharedWorkspace && sharedStaff?.role === "admin")) return `<section class="utilities-page day-lock-page"><header class="utilities-hero"><div><p class="eyebrow">Protected utility</p><h2>Day Lock</h2><p>Authenticate as owner or administrator before changing transaction locks.</p></div><span>Admin only</span></header><form class="utility-login-card" data-day-lock-login><div class="utility-login-title"><h3>Login</h3><span>×</span></div><label><span>Enter User ID</span><input name="userId" autocomplete="username" autofocus required /></label><label><span>Enter Password</span><input name="password" type="password" autocomplete="current-password" required /></label><footer><button class="primary">Continue</button></footer></form></section>`;
  const status = lock.locked ? `Transactions from ${displaySalesDate(lock.from)} to ${displaySalesDate(lock.to)} are locked` : "No transaction dates are currently locked";
  return `<section class="utilities-page day-lock-page"><header class="utilities-hero"><div><p class="eyebrow">Protected utility</p><h2>Day Lock</h2><p>Prevent changes to completed accounting days.</p></div><span class="${lock.locked ? "locked" : "ready"}">${lock.locked ? "Locked" : "Open"}</span></header><form class="day-lock-card" data-day-lock-form><div class="day-lock-status ${lock.locked ? "locked" : ""}"><strong>${escapeHtml(status)}</strong>${lock.locked ? `<small>Locked by ${escapeHtml(lock.user || "Administrator")} · ${escapeHtml(lock.lockedAt || "")}</small>` : ""}</div><div class="day-lock-fields"><span>Date</span><input name="from" type="date" value="${escapeHtml(dayLockDraft.from)}" ${lock.locked ? "disabled" : ""}/><input name="to" type="date" value="${escapeHtml(dayLockDraft.to)}" ${lock.locked ? "disabled" : ""}/><span>User</span><select name="user" ${lock.locked ? "disabled" : ""}>${users.map((staff) => `<option ${staff.name === selectedUser ? "selected" : ""}>${escapeHtml(staff.name)}</option>`).join("") || `<option>Goldland</option>`}</select></div><footer><button type="button" class="secondary" data-day-lock-command="unlock" ${lock.locked ? "" : "disabled"}>Unlock</button><button type="button" class="primary" data-day-lock-command="lock" ${lock.locked ? "disabled" : ""}>Lock</button><button type="button" class="danger" data-day-lock-command="close">Close</button></footer></form></section>`;
}

function dayLockAudit(action, user) {
  const now = new Date();
  state.audit ||= [];
  state.audit.unshift({ id: crypto.randomUUID(), user: user || "Administrator", action, time: now.toLocaleTimeString("en-GB"), date: now.toLocaleDateString("en-GB") });
}

function isTransactionDateLocked(value) {
  const lock = state.utilities?.dayLock;
  if (!lock?.locked || !lock.from || !lock.to || !value) return false;
  const date = toDateInputValue(value);
  return date >= toDateInputValue(lock.from) && date <= toDateInputValue(lock.to);
}

function visibleTransactionDate() {
  const root = document.querySelector(".content"), field = root?.querySelector('input[name="date"], input[name="entryDate"], input[data-entry-date], input[type="date"]');
  return field?.value || "";
}

function blockedByDayLock(action) {
  if (sharedWorkspace) return false;
  if (!state.utilities?.dayLock?.locked || !/(save|update|delete|post|repost|close-order|remove-discount)/i.test(action || "")) return false;
  const date = visibleTransactionDate();
  if (!date || !isTransactionDateLocked(date)) return false;
  toast(`Day locked: transactions dated ${displaySalesDate(date)} cannot be changed.`);
  return true;
}

function barcodeLineIdentity(line = {}) {
  const gross = Number(line.gross ?? line.grossWeight ?? 0), stone = Number(line.stone ?? line.stoneWeight ?? 0);
  return { barcode: String(line.barcode || line.huid || line.code || "").trim().toUpperCase(), itemName: line.itemName || line.item || line.name || "", nos: Number(line.qty ?? line.nos ?? (line.barcode ? 1 : 0)), gross, stone, net: Number(line.net ?? line.netWeight ?? (gross - stone)), location: line.location || line.stockLocation || "Shop" };
}

function barcodeMovementData(barcode = "") {
  const target = String(barcode || "").trim().toUpperCase(), rows = [], add = (record, line, transactionType, direction, location = "Shop") => {
    const identity = barcodeLineIdentity(line);
    if (!identity.barcode || (target && identity.barcode !== target)) return;
    rows.push({ ...identity, entryNo: record.entryNo || record.billNo || record.refNo || "0", date: record.date || record.entryDate || "", transactionType, direction, location: location || identity.location || "Shop", sourceId: record.id || "", sortDate: toDateInputValue(record.date || record.entryDate || "") });
  };
  (state.openingStockEntries || []).forEach((record) => (record.lines || []).forEach((line) => add(record, line, "Barcode Entry", "IN", record.location || "Shop")));
  (state.barcodeEntries || []).forEach(record => record.lines.forEach(line => add(record, line, "Barcode Entry", "IN", "Shop")));
  (state.itemTransfers || []).forEach((record) => (record.lines || []).forEach((line) => add(record, line, `Item Transfer ${line.mode || ""}`.trim(), line.mode === "OUT" ? "OUT" : "IN", record.stockLocation || "Shop")));
  (state.bills || []).forEach((record) => {
    if(record.saved===false)return;
    const type = String(record.type || ""), isReturn = /return/i.test(type), isPurchase = /purchase/i.test(type), direction = isPurchase ? (isReturn ? "OUT" : "IN") : (isReturn ? "IN" : "OUT"), transactionType = `${type || (isPurchase ? "Purchase" : "Sales")}${record.customer || record.partyName ? ` \\ ${record.customer || record.partyName}` : ""}`;
    Object.values(record.sections || {}).flat().forEach((line) => add(record, line, transactionType, direction, record.location || "Shop"));
  });
  for(const posting of Object.values(state.operationalPostings||{})){
    const config=operationalConfig(posting.kind),record=(state[config.collection]||[]).find(record=>record.id===posting.sourceId);if(!record)continue;
    for(const move of posting.moves||[]){const item=(state.stock||[]).find(item=>item.id===move.stockId);const before=posting.entries.find(entry=>entry.stockId===move.stockId)?.before;const barcode=item?.barcode||before?.barcode;if(barcode)add(record,{barcode,itemName:item?.item||before?.item,qty:move.qty,gross:move.gross,stone:move.stone,net:move.net},config.workflow+' '+posting.kind,move.sign<0?'OUT':'IN',item?.stockLocation||'Shop');}
  }
  (state.stock || []).forEach((line) => { const identity = barcodeLineIdentity(line); if (!identity.barcode || rows.some((row) => row.barcode === identity.barcode) || (target && identity.barcode !== target)) return; add({ entryNo: "0", date: line.date || line.transDate || "" }, line, "Barcode Entry", "IN", line.location || "Shop"); });
  rows.sort((left, right) => left.sortDate.localeCompare(right.sortDate) || String(left.entryNo).localeCompare(String(right.entryNo)));
  return rows;
}

function barcodeCurrentInventory(location = "") {
  const movements = sharedWorkspace ? [] : barcodeMovementData(), balances = new Map();
  movements.forEach((row) => {
    if (location && row.location !== location) return;
    const current = balances.get(row.barcode) || { barcode: row.barcode, itemName: row.itemName, nos: 0, gross: row.gross, stone: row.stone, net: row.net, location: row.location };
    current.nos += row.direction === "OUT" ? -Math.max(1, row.nos || 1) : Math.max(1, row.nos || 1);
    current.itemName ||= row.itemName; current.gross = row.gross || current.gross; current.stone = row.stone || current.stone; current.net = row.net || current.net; current.location = row.location || current.location;
    balances.set(row.barcode, current);
  });
  for(const item of state.stock||[]){const code=workflowKey(item.barcode);if(!code)continue;const actualLocation=item.stockLocation||item.location||'Shop',sameLocation=!location||location===actualLocation||['Shop','Main Stock'].includes(location)&&['Shop','Main Stock'].includes(actualLocation);if(!sameLocation){balances.delete(code);continue;}const qty=Number(item.qty??item.nos??0);if(qty<=0){balances.delete(code);continue;}balances.set(code,{barcode:code,itemName:item.item||item.itemName,nos:qty,gross:Number(item.gross||0),stone:Number(item.stone||0),net:Number(item.net??item.closing??0),location:actualLocation,status:item.status||'Available'});}
  return [...balances.values()].filter((row) => row.nos > 0).sort((a, b) => a.barcode.localeCompare(b.barcode));
}

let sharedBarcodeCheck = null;

async function lookupSharedBarcodeCheck(value) {
  barcodeCheckingQuery = value;
  const code = value.trim().toUpperCase();
  const lookup = { code, movements: [], status: "Checking…" };
  sharedBarcodeCheck = lookup;
  if (code) {
    try {
      const { history } = await sharedRequest(`/api/pilot/stock-history?barcode=${encodeURIComponent(code)}`);
      const { stock } = await sharedRequest("/api/pilot/stock-register");
      const item = stock.find((row) => row.barcode === code);
      lookup.status = item ? item.status || "In Stock" : "Not Found";
      lookup.movements = history.map((event) => ({ entryNo: event.id,
        date: new Date(event.at).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
        transactionType: event.kind, location: event.after.location || event.to || "" }));
    } catch (error) {
      lookup.status = error.status === 404 ? "Not Found" : error.message;
    }
  }
  if (sharedBarcodeCheck === lookup && active === "Utilities" && utilityView === "Barcode Checking") {
    const field = document.querySelector("[data-barcode-checking-input]");
    if (document.activeElement === field) renderAndFocus("[data-barcode-checking-input]");
    else render();
  }
}

function barcodeCheckingScreen() {
  const query = barcodeCheckingQuery.trim().toUpperCase();
  const lookup = sharedBarcodeCheck?.code === query ? sharedBarcodeCheck : null;
  const movements = !query ? [] : sharedWorkspace ? lookup?.movements || [] : barcodeMovementData(query);
  const latest = movements.at(-1);
  const status = !query ? "Enter a barcode" : sharedWorkspace ? lookup?.status || "Checking…" :
    !latest ? "Not Found" : latest.direction === "OUT" ? "Sold Out" : "In Stock";
  return `<section class="utilities-page barcode-checking-page"><header class="utilities-hero"><div><p class="eyebrow">Stock trace</p><h2>Barcode Checking</h2><p>Trace every movement and confirm the current status of a barcode.</p></div><span>${escapeHtml(status)}</span></header><div class="barcode-checking-form"><label><span>Barcode</span><input data-barcode-checking-input value="${escapeHtml(barcodeCheckingQuery)}" autofocus placeholder="Enter barcode" /></label><div class="barcode-check-status"><span>Status</span><strong class="${status === "Sold Out" || status === "Not Found" ? "warning" : ""}">${escapeHtml(status)}</strong></div></div><div class="barcode-checking-grid"><table><thead><tr><th></th><th>EntryNo</th><th>Date</th><th>Transaction Type</th><th>Location</th></tr></thead><tbody>${movements.length ? movements.map((row, index) => `<tr class="${index === movements.length - 1 ? "current" : ""}"><td>${index === movements.length - 1 ? "▶" : ""}</td><td>${escapeHtml(row.entryNo)}</td><td>${escapeHtml(displaySalesDate(row.date))}</td><td>${escapeHtml(row.transactionType)}</td><td>${escapeHtml(row.location)}</td></tr>`).join("") : `<tr><td colspan="5">${query ? "No movement history found" : "Enter a barcode to view its history"}</td></tr>`}</tbody></table></div></section>`;
}

function barcodeVerificationScreen() {
  const locations = stockLocationOptions(), location = barcodeVerification.location || locations[0] || "Shop", totalExpectedWeight = sumField(barcodeVerification.expected, "net"), totalVerifiedWeight = sumField(barcodeVerification.verified, "net"), difference = Number(barcodeVerification.tagWeight || 0) - totalVerifiedWeight;
  const rows = (items, columns, empty) => items.length ? items.map((item) => `<tr>${columns.map((key) => `<td class="${["nos", "gross", "stone", "net"].includes(key) ? "num" : ""}">${["gross", "stone", "net"].includes(key) ? numberValue(item[key], 3) : escapeHtml(item[key])}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${columns.length}">${empty}</td></tr>`;
  return `<section class="utilities-page barcode-verification-page"><header class="utilities-hero"><div><p class="eyebrow">Physical stock audit</p><h2>Barcode Verification</h2><p>Compare entered barcodes with the expected stock at a selected location.</p></div><span>${barcodeVerification.verified.length ? (Math.abs(difference) < .001 ? "Verified" : "Discrepancy") : "Ready"}</span></header><div class="barcode-verification-layout"><section><div class="barcode-pane-toolbar"><input data-barcode-verification-input value="${escapeHtml(barcodeVerification.input)}" placeholder="Enter barcode" autofocus/><button class="primary" data-barcode-verification-command="attach">Attach</button></div><div class="barcode-pane-options"><label><input type="checkbox" data-barcode-verification-option="autoVerify" ${barcodeVerification.autoVerify ? "checked" : ""}/> Auto Verify</label><label><input type="checkbox" data-barcode-verification-option="appendBarcodes" ${barcodeVerification.appendBarcodes ? "checked" : ""}/> Append</label><span>No. of Record: <b>${barcodeVerification.entered.length}</b></span><button data-barcode-verification-command="clear-barcodes">Clear</button></div><table><thead><tr><th>Barcode</th><th>Status</th></tr></thead><tbody>${rows(barcodeVerification.entered, ["barcode", "status"], "No barcodes entered")}</tbody></table></section><section><div class="barcode-pane-toolbar"><select data-barcode-verification-location>${locations.map((item) => `<option ${item === location ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}</select><button data-barcode-verification-command="show">Show</button></div><div class="barcode-pane-options"><label><input type="checkbox" data-barcode-verification-option="appendExpected" ${barcodeVerification.appendExpected ? "checked" : ""}/> Append</label><span>No. of Record: <b>${barcodeVerification.expected.length}</b></span><button data-barcode-verification-command="clear-expected">Clear</button></div><table><thead><tr><th>Barcode</th><th>Nos</th><th>Gross</th><th>Stone</th><th>Net</th><th>Status</th></tr></thead><tbody>${rows(barcodeVerification.expected, ["barcode", "nos", "gross", "stone", "net", "status"], "Click Show to load expected stock")}</tbody><tfoot><tr><td>Total</td><td>${sumField(barcodeVerification.expected, "nos")}</td><td></td><td></td><td class="num">${numberValue(totalExpectedWeight, 3)}</td><td></td></tr></tfoot></table></section><section><div class="barcode-pane-toolbar"><label>Tag Weight <input type="number" step="0.001" data-barcode-verification-weight value="${numberValue(barcodeVerification.tagWeight, 3)}" /></label><button class="primary" data-barcode-verification-command="verify">Verify</button></div><div class="barcode-pane-options"><span>No. of Record: <b>${barcodeVerification.verified.length}</b></span><button data-barcode-verification-command="clear-verified">Clear</button></div><table><thead><tr><th>Barcode</th><th>Item Name</th><th>Nos</th><th>Gross</th><th>Stone</th><th>Net</th></tr></thead><tbody>${rows(barcodeVerification.verified, ["barcode", "itemName", "nos", "gross", "stone", "net"], "No verified tags")}</tbody><tfoot><tr><td colspan="5">Weight difference</td><td class="num ${Math.abs(difference) >= .001 ? "negative" : ""}">${numberValue(difference, 3)}</td></tr></tfoot></table></section></div></section>`;
}

function barcodeVerificationAttach() {
  const barcode = String(barcodeVerification.input || "").trim().toUpperCase();
  if (!barcode) { toast("Enter a barcode."); return; }
  const duplicate = barcodeVerification.entered.some((row) => row.barcode === barcode), inventory = barcodeCurrentInventory(), stockItem = inventory.find((row) => row.barcode === barcode), known = sharedWorkspace ? state.stock.some((item) => item.barcode === barcode) : barcodeMovementData(barcode).length > 0;
  const row = { barcode, status: duplicate ? "Duplicate" : stockItem ? "In Stock" : known ? "Not in current stock" : "Unknown" };
  if (!barcodeVerification.appendBarcodes) barcodeVerification.entered = [];
  barcodeVerification.entered.push(row); barcodeVerification.input = "";
  if (barcodeVerification.autoVerify) barcodeVerificationVerify(); else renderAndFocus("[data-barcode-verification-input]");
}

function barcodeVerificationVerify() {
  const expected = new Map(barcodeVerification.expected.map((row) => [row.barcode, row])), duplicates = new Set(), seen = new Set();
  barcodeVerification.entered.forEach((row) => { if (seen.has(row.barcode)) duplicates.add(row.barcode); seen.add(row.barcode); });
  barcodeVerification.verified = barcodeVerification.entered.map((entered) => {
    const item = expected.get(entered.barcode) || barcodeCurrentInventory().find((row) => row.barcode === entered.barcode) || { barcode: entered.barcode, itemName: "", nos: 0, gross: 0, stone: 0, net: 0 };
    return { ...item, status: duplicates.has(entered.barcode) ? "Duplicate" : expected.has(entered.barcode) ? "Matched" : "Unexpected" };
  });
  barcodeVerification.expected = barcodeVerification.expected.map((row) => ({ ...row, status: !seen.has(row.barcode) ? "Missing" : duplicates.has(row.barcode) ? "Duplicate" : "Matched" }));
  render();
}

async function handleBarcodeVerificationCommand(command) {
  if (command === "attach") return barcodeVerificationAttach();
  if (command === "show") {
    const location = document.querySelector("[data-barcode-verification-location]")?.value || barcodeVerification.location || "";
    if (sharedWorkspace) {
      try {
        const { stock } = await sharedRequest("/api/pilot/stock-register");
        if (active !== "Utilities" || utilityView !== "Barcode Verification") return;
        state.stock = sharedStock = stock;
      } catch (error) {
        toast(error.message);
        return;
      }
    }
    barcodeVerification.location = location;
    const stock = barcodeCurrentInventory(location).map((row) => ({ ...row, status: "Expected" }));
    barcodeVerification.expected = barcodeVerification.appendExpected ? [...new Map([...barcodeVerification.expected, ...stock].map((row) => [row.barcode, row])).values()] : stock;
    render(); return;
  }
  if (command === "verify") return barcodeVerificationVerify();
  if (command === "clear-barcodes") { barcodeVerification.entered = []; barcodeVerification.verified = []; }
  if (command === "clear-expected") barcodeVerification.expected = [];
  if (command === "clear-verified") barcodeVerification.verified = [];
  render();
}

