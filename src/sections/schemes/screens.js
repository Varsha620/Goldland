function schemes() {
  if (schemeView === "Scheme Master") return schemeMasterScreen();
  if (schemeView === "Scheme Members") return schemeMembersScreen();
  if (schemeView === "Scheme Collection") return schemeCollectionScreen();
  if (schemeView === "Scheme Refund/Close") return schemeClosureScreen();
  if (schemeView === "Scheme Collection Report") return schemeCollectionReportsScreen();
  if (schemeView === "Scheme Member Ledger") return schemeMemberLedgerScreen();
  if (schemeView !== "Scheme Collection") {
    return `${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}<section class="panel scheme-placeholder"><div class="panel-head"><div><p class="eyebrow">Scheme / Chitty</p><h2>${escapeHtml(schemeView)}</h2></div></div><p class="soft-note">This menu is ready for the ${escapeHtml(schemeView)} screen reference.</p></section>`;
  }
  const collectionMode = schemeView === "Scheme Collection";
  return `
    ${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}
    <section class="panel">
      <div class="panel-head">
        <div><p class="eyebrow">Scheme / Chitty</p><h2>${collectionMode ? "Scheme Collection" : "Scheme Members"}</h2></div>
        <button class="primary" data-action="open-scheme">${collectionMode ? "New Collection" : "Add Scheme Member"}</button>
      </div>
      ${table(["Member ID", "Member Name", "Address", "Place", "Mobile", "Scheme", "Book No", "Qty", "Join Date", "End Date", "Op Amount", "Op Weight", "Op Date", "Collection", "Due", "Balance"], state.schemes.map((s) => [s.memberId, s.member, s.address, s.place, s.mobile || "-", s.scheme, s.book, s.qty, s.joinDate, s.endDate, money(s.opAmount), s.opWeight, s.opDate, money(s.collection), money(s.due), money(s.balance)]))}
    </section>
  `;
}

const accountLedgerHeaders = ["Date", "Voucher No", "Ledger", "Particular", "Debit Amt", "Credit Amt", "Balance", "Cr/Dr"];

function sharedAccountRegisterRows() {
  const candidates = ledgerAccountCandidates();
  const running = new Map(candidates.map(({ key, opening }) => [key, opening]));
  const rows = candidates.filter(({ opening }) => opening !== 0).map(({ name, opening }) => ({
    date: "", vouNo: "0", account: name, particular: "Day Opening", debit: Math.max(0, opening),
    credit: Math.max(0, -opening), balance: opening
  }));
  for (const row of sharedAccountLedgerRows) {
    const key = row.account.trim().toLowerCase();
    const balance = (running.get(key) ?? 0) + row.debit - row.credit;
    running.set(key, balance);
    rows.push({ ...row, balance });
  }
  return rows.reverse();
}

function accounts() {
  const accountBody = accountView === "Account Ledger" ? `
    <section class="panel">
      <div class="panel-head">
        <h2>Accounts 2026-2027</h2>
        <div class="button-row">
          <button class="secondary" data-action="open-account">Add New Entry</button>
          <button class="secondary" data-action="export-report">Export</button>
        </div>
      </div>
      ${table(accountLedgerHeaders, sharedWorkspace ? sharedAccountRegisterRows().map((a) => [
        escapeHtml(a.date), escapeHtml(a.vouNo), escapeHtml(a.account), escapeHtml(a.particular),
        money(a.debit), money(a.credit), money(a.balance), a.balance < 0 ? "Cr" : "Dr"
      ]) : state.accounts.map((a) => [a.date, a.vouNo, a.ledger, a.particular, money(a.debit), money(a.credit), money(a.balance), a.crdr]))}
    </section>
  ` : accountActionPage(accountView);
  return `
    ${moduleSwitcher("Accounts", ACCOUNT_ITEMS, accountView, "data-account-section")}
    ${accountBody}
  `;
}

const SCHEME_CASH_BANKS = ["Cash in Hand", "Canara Bank Edakkara", "Federal Bank Edakkara", "FEDERAL BANK EDAKKARA NEW", "Upi Payment", "Scheme Cash", "NILAMBUR CO-OPERATIVE URBAN BANK"];

function nextSchemeVoucherNo() {
  const vouchers = sharedWorkspace ? sharedSchemeVoucherHistory.collection : state.schemeCollections || [];
  const max = Math.max(0, ...vouchers.map((item) => Number(String(item.voucherNo || "").replace(/\D/g, "")) || 0));
  return String(max + 1).padStart(5, "0");
}

function defaultSchemeCollection() {
  const today = new Date().toISOString().slice(0, 10);
  return normalizeSchemeCollection({ voucherNo: nextSchemeVoucherNo(), date: today, voucherDate: today, autoVoucher: true, cashBank: "Cash in Hand", costCenter: "cost1", goldRate: 13200 });
}

function activeSchemeCollection() {
  return normalizeSchemeCollection(schemeCollectionDraft || defaultSchemeCollection());
}

function schemeCollectionTotal(record = activeSchemeCollection()) { return (record.lines || []).reduce((sum, line) => sum + Number(line.amount || 0), 0); }
function schemeCollectionUsesBank(record = activeSchemeCollection()) { return !/cash in hand|scheme cash/i.test(record.cashBank || ""); }

function schemeCollectionScreen() {
  const record = activeSchemeCollection();
  const total = schemeCollectionTotal(record);
  const staff = ["", ...(state.staffs || []).map((item) => item.name)];
  const members = (state.schemes || []).filter((item) => item.active !== false);
  const rows = record.lines.map((line, index) => `<div class="scheme-collection-row"><span>${index + 1}</span><button type="button" data-action="remove-scheme-collection-line" data-index="${index}">×</button><span>${escapeHtml(line.headId)}</span><span>${escapeHtml(line.book)}</span><span>${escapeHtml(line.accountHead)}</span><span>${escapeHtml(line.schemeId)}</span><span>${numericValue(line.amount)}</span><span>${escapeHtml(line.remark)}</span><span>${escapeHtml(line.voucherNo)}</span><span>${numericValue(line.opAmount)}</span><span>${numericValue(line.opWeight)}</span><span>${numericValue(line.closingBalance)}</span></div>`).join("");
  return `${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}
    <section class="panel scheme-collection-window">
      <div class="classic-billing-toolbar scheme-collection-toolbar" aria-label="Scheme Collection actions">
        ${toolbarButton("Save", "save-scheme-collection")}${toolbarButton("Refresh", "refresh-scheme-collection")}${toolbarButton("Edit", "edit-scheme-collection")}${toolbarButton("Delete", "delete-scheme-collection")}${toolbarButton("Print", "print-scheme-collection")}${toolbarButton("Import", "import-scheme-collection")}${toolbarButton("DEVICE", "device-scheme-collection")}${toolbarButton("Close", "close-scheme-collection")}${toolbarButton("Save Separate Voucher", "save-separate-scheme-voucher")}
        <span class="toolbar-spacer"></span><label class="scheme-gold-rate"><span>Gold Rate</span><input form="schemeCollectionForm" name="goldRate" type="number" min="0" step="0.001" value="${numericValue(record.goldRate)}" /></label>
      </div>
      <form id="schemeCollectionForm" data-scheme-collection-form>
        <div class="scheme-collection-header">
          <div class="scheme-collection-meta">
            <label><span>Voucher No, Ref No</span><span><input name="voucherNo" value="${escapeHtml(record.voucherNo)}" ${record.autoVoucher ? "readonly" : ""} required /><input name="refNo" value="${escapeHtml(record.refNo)}" /></span></label>
            <label><span>Date, Time</span><span><input name="date" type="date" value="${schemeDateInput(record.date)}" required /><input name="time" value="${escapeHtml(record.time)}" required /></span></label>
            <label><span>Prepared By</span><select name="preparedBy" required>${staff.map((value) => `<option ${value === record.preparedBy ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>
          </div>
          <div class="scheme-collection-flags"><label><input name="autoVoucher" type="checkbox" ${record.autoVoucher ? "checked" : ""} /> Auto Voucher</label><label class="send-sms"><input name="sendSms" type="checkbox" ${record.sendSms ? "checked" : ""} /> Send SMS</label>${schemeCollectionUsesBank(record) ? `<label class="bank-card-type"><span>Bank Card Type</span><select name="bankCardType" required>${["UPI", "Debit Card", "Credit Card"].map((value) => `<option ${value === record.bankCardType ? "selected" : ""}>${value}</option>`).join("")}</select></label>` : ""}</div>
          <div class="scheme-collection-cash"><label><span>Cash/Bank</span><select name="cashBank" data-scheme-cash-bank required>${SCHEME_CASH_BANKS.map((value) => `<option ${value === record.cashBank ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label><label><span>Cost Center</span><select name="costCenter" required>${miscOptions("costCenters", ["cost1"]).map ? "" : ""}${["cost1", "Main shop"].map((value) => `<option ${value === record.costCenter ? "selected" : ""}>${value}</option>`).join("")}</select></label><label><span>Collected By</span><select name="collectedBy" required>${staff.map((value) => `<option ${value === record.collectedBy ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label></div>
        </div>
        <div class="scheme-collection-entry">
          <label><span>Head ID</span><input name="headId" data-scheme-collection-member list="schemeCollectionMembers" /></label>
          <label><span>Book No.</span><input name="book" readonly /></label>
          <label><span>Member Name</span><input name="memberName" readonly /></label>
          <label><span>SchemeID</span><input name="schemeId" readonly /></label>
          <label><span>Amount</span><input name="amount" type="number" min="0.001" step="0.001" value="0.000" /></label>
          <label><span>Remarks</span><input name="remark" /></label>
          <label><span>Voucher No</span><input name="lineVoucherNo" value="${escapeHtml(record.voucherNo)}" readonly /></label>
          <label><span>Voucher Date</span><input name="voucherDate" type="date" value="${schemeDateInput(record.voucherDate)}" required /></label>
          <button type="button" data-action="add-scheme-collection-line">＋ Add</button>
          <datalist id="schemeCollectionMembers">${members.map((item) => `<option value="${escapeHtml(item.memberId)}">${escapeHtml(item.member)} — ${escapeHtml(item.book)}</option>`).join("")}</datalist>
        </div>
        <div class="scheme-collection-grid"><div class="scheme-collection-grid-head"><span>Sl</span><span>×</span><span>ID</span><span>BookNo</span><span>Account Head</span><span>SchemeID</span><span>Amount</span><span>Remark</span><span>Voucher No</span><span>Op_Amount</span><span>Op_Weight</span><span>Cl.Bal</span></div><div class="scheme-collection-grid-body">${rows}</div></div>
        <div class="scheme-collection-totals"><output>${numericValue(total)}</output><strong>${numericValue(total)}</strong></div>
        <label class="scheme-collection-narration"><span>Narration</span><textarea name="narration">${escapeHtml(record.narration)}</textarea></label>
      </form><input type="file" data-scheme-collection-import accept=".csv,text/csv" hidden />
    </section>`;
}

function captureSchemeCollectionHeader() {
  const form = document.querySelector("[data-scheme-collection-form]"); if (!form) return activeSchemeCollection();
  const data = new FormData(form), current = activeSchemeCollection();
  return normalizeSchemeCollection({ ...current, voucherNo: data.get("voucherNo"), refNo: data.get("refNo"), date: data.get("date"), time: data.get("time"), autoVoucher: data.has("autoVoucher"), preparedBy: data.get("preparedBy"), sendSms: data.has("sendSms"), cashBank: data.get("cashBank"), bankCardType: data.get("bankCardType") || current.bankCardType, costCenter: data.get("costCenter"), collectedBy: data.get("collectedBy"), goldRate: data.get("goldRate"), voucherDate: data.get("voucherDate"), narration: data.get("narration"), lines: current.lines });
}

function schemeMemberForCollection(form) {
  const id = form.elements.headId.value.trim().toUpperCase(), book = form.elements.book.value.trim().toUpperCase();
  if (sharedWorkspace) return sharedSchemeBook(id, book);
  return (state.schemes || []).find((item) => item.memberId.toUpperCase() === id || item.book.toUpperCase() === book);
}

function addSchemeCollectionLine() {
  const form = document.querySelector("[data-scheme-collection-form]"); if (!form) return;
  const member = schemeMemberForCollection(form); if (!member || (sharedWorkspace && !member.active)) return toast("Select a valid active scheme member.");
  const amount = Number(form.elements.amount.value || 0); if (amount <= 0) return toast("Enter a collection amount greater than zero.");
  const record = captureSchemeCollectionHeader();
  const rate = Number(record.goldRate || 0), weight = schemeWeight(amount, rate);
  record.lines.push(normalizeSchemeCollectionLine({ headId: member.memberId, book: member.book, accountHead: member.member, schemeId: (state.schemeMasters || []).find((item) => item.schemeName.toLowerCase() === String(member.scheme).toLowerCase())?.schemeId || (String(member.scheme).toUpperCase().includes("DIAMOND") ? "DMT" : "MT"), amount, goldRate: rate, weight, remark: form.elements.remark.value, voucherNo: record.voucherNo, opAmount: member.investedAmount ?? member.opAmount, opWeight: member.accumulatedWeight ?? member.opWeight, closingBalance: Number(member.investedAmount ?? member.balance ?? 0) + amount }));
  schemeCollectionDraft = record; render(); toast("Collection line added.");
}

function saveSchemeCollection(separateVoucher = false) {
  if (sharedWorkspace && schemeCollectionDraft?.postedAt) return toast("Choose Refresh to start a new collection.");
  const form = document.querySelector("[data-scheme-collection-form]"); if (!form || !form.reportValidity()) return;
  const record = captureSchemeCollectionHeader(); if (!record.lines.length) return toast("Add at least one scheme collection line.");
  record.separateVoucher = separateVoucher;
  if (sharedWorkspace) return writeSharedScheme({ id: record.id, kind: "collection", record });
  state.schemeCollections ||= []; const index = state.schemeCollections.findIndex((item) => item.id === record.id);
  const previous = index >= 0 ? state.schemeCollections[index] : null;
  const affectedMembers = new Set([...(previous?.lines || []), ...record.lines].map((line) => line.headId));
  if (index >= 0) state.schemeCollections[index] = record; else state.schemeCollections.unshift(record);
  affectedMembers.forEach(recalculateSchemeMemberInvestment);
  schemeCollectionDraft = record; state.audit.unshift(audit(`Saved scheme collection voucher ${record.voucherNo}`)); saveState(); schemeCollectionDraft = defaultSchemeCollection(); render(); toast(`Scheme collection${separateVoucher ? " and separate voucher" : ""} saved.`);
}

function deleteSchemeCollection() {
  if (sharedWorkspace) return schemeCollectionDraft?.postedAt && !schemeCollectionDraft.reversal &&
    promptSharedSchemeReversal("collection", schemeCollectionDraft.id);
  const record = activeSchemeCollection(), index = (state.schemeCollections || []).findIndex((item) => item.id === record.id); if (index < 0) return toast("This voucher has not been saved.");
  if (!window.confirm(`Delete scheme collection voucher ${record.voucherNo}?`)) return;
  const affectedMembers = new Set(record.lines.map((line) => line.headId));
  state.schemeCollections.splice(index, 1); affectedMembers.forEach(recalculateSchemeMemberInvestment); schemeCollectionDraft = defaultSchemeCollection(); saveState(); render(); toast("Scheme collection deleted.");
}

function openSchemeCollectionPicker() {
  if (sharedWorkspace) return openSharedSchemeVoucher("collection");
  const latestByMember = new Map(); for (const voucher of state.schemeCollections || []) for (const line of voucher.lines || []) if (!latestByMember.has(line.headId)) latestByMember.set(line.headId, { voucher, line });
  document.body.insertAdjacentHTML("beforeend", `<div class="modal-backdrop scheme-picker-backdrop"><section class="scheme-collection-picker"><header><h2>Scheme Collection</h2><button data-action="close-modal">×</button></header><label>Entry No/Account Head <input data-scheme-picker-search autofocus /></label><div class="scheme-picker-table"><div class="scheme-picker-head"><span>Sl</span><span>Voucher No</span><span>Voucher Date</span><span>Account Head</span><span>SchemeID</span><span>BookNo</span><span>Amount</span></div>${(state.schemes || []).map((member, index) => { const found = latestByMember.get(member.memberId), master = (state.schemeMasters || []).find((item) => item.schemeName.toLowerCase() === String(member.scheme).toLowerCase()); return `<button data-scheme-picker-member="${escapeHtml(member.memberId)}" data-voucher-id="${escapeHtml(found?.voucher.id || "")}"><span>${index + 1}</span><span>${escapeHtml(found?.voucher.voucherNo || "")}</span><span>${escapeHtml(found?.voucher.voucherDate || "")}</span><span>${escapeHtml(member.member)} [${escapeHtml(member.book)}]</span><span>${escapeHtml(master?.schemeId || "MT")}</span><span>${escapeHtml(member.book)}</span><span>${numericValue(found?.line.amount || 0)}</span></button>`; }).join("")}</div></section></div>`);
  document.querySelector(".scheme-picker-backdrop [data-action='close-modal']")?.addEventListener("click", closeModal);
  const filter = () => { const q = document.querySelector("[data-scheme-picker-search]").value.toLowerCase(); document.querySelectorAll("[data-scheme-picker-member]").forEach((row) => row.hidden = !row.textContent.toLowerCase().includes(q)); };
  document.querySelector("[data-scheme-picker-search]")?.addEventListener("input", filter);
  document.querySelectorAll("[data-scheme-picker-member]").forEach((row) => row.addEventListener("click", () => { const saved = (state.schemeCollections || []).find((item) => item.id === row.dataset.voucherId); schemeCollectionDraft = saved ? normalizeSchemeCollection(saved) : defaultSchemeCollection(); const member = (state.schemes || []).find((item) => item.memberId === row.dataset.schemePickerMember); if (!saved && member) schemeCollectionDraft.lines = []; closeModal(); render(); toast(saved ? "Collection loaded for editing." : `No saved collection for ${member?.member || "member"}.`); }));
}

function schemeMemberReportRows() {
  return (state.schemes || []).flatMap((member) => (member.schemeLines?.length ? member.schemeLines : [member]).map((line) => {
    const master = (state.schemeMasters || []).find((item) => item.schemeName.toLowerCase() === String(line.scheme || member.scheme).toLowerCase());
    const balance = sharedWorkspace ? (member.books?.find((book) => book.book === line.book) || member) : member;
    return {
      bookNumber: line.book || member.book || "", schemeId: master?.schemeId || (String(line.scheme || member.scheme).toUpperCase().includes("DIAMOND") ? "DMT" : "MT"), schemeName: master?.schemeName || line.scheme || member.scheme || "", memberId: member.memberId,
      memberName: member.member, address: member.address, mobile: member.mobile, place: member.place, city: member.city, area: member.area,
      openingAmount: Number(line.opAmount ?? member.opAmount ?? 0), openingWeight: Number(line.opWeight ?? member.opWeight ?? 0), joinDate: line.joinDate || member.joinDate || "", endDate: line.endDate || member.endDate || "",
      agentName: line.agent || member.collectionAgent || "", nomineeName: member.nomineeName || "", relationMobile: member.relationMobile || "", relation: member.relation || "", idProof: member.idProof || "",
      qty: Number(line.qty ?? member.qty ?? 0), active: member.active !== false && balance.active !== false ? "Active" : "Inactive",
      schemeStatus: balance.schemeStatus || (member.active !== false && balance.active !== false ? "Active" : "Closed"),
      collection: Number(balance.collection || 0), investedAmount: Number(balance.investedAmount ?? balance.balance ?? 0), accumulatedWeight: Number(balance.accumulatedWeight ?? balance.opWeight ?? 0), averageRate: Number(balance.averageRate || 0), balance: Number(balance.balance || 0), closeDate: balance.closeDate || "", closeVoucherNo: balance.closeVoucherNo || "", refundAmount: Number(balance.refundAmount || 0), closeWeight: Number(balance.closeWeight || 0)
    };
  }));
}

function schemeMembersListReportRows() {
  return schemeMemberReportRows().filter((row) => !schemeReportOptions.scheme || row.schemeName === schemeReportOptions.scheme);
}

function schemeReportToolbar() {
  const tools = [["SHOW", "show-scheme-report"], ["PRINT", "print-scheme-report"], ["EXCEL", "excel-scheme-report"], ["SAVE AS", "save-scheme-report"], ["DATE", "date-scheme-report"], ["FIRST", "first-scheme-report"], ["PREV", "prev-scheme-report"], ["NEXT", "next-scheme-report"], ["LAST", "last-scheme-report"], ["VIEW/HIDE", "toggle-scheme-report"], ["ZOOM IN", "zoom-in-scheme-report"], ["DEFAULT", "default-zoom-scheme-report"], ["ZOOM OUT", "zoom-out-scheme-report"], ["CLOSE", "close-scheme-report"]];
  const schemeNames = ["", ...(state.schemeMasters || []).map((item) => item.schemeName)];
  const agents = [...new Set([...(state.miscellaneous?.agents || []).map((item) => item.name), ...(state.staffs || []).map((item) => item.name), ...(state.schemes || []).map((item) => item.collectionAgent).filter(Boolean)])].sort();
  const agentFilter = schemeCollectionReportView === "New Schemes By Agent-By Date" ? `<select class="scheme-report-agent" data-scheme-report-agent><option value="">All Agents</option>${agents.map((item) => `<option ${item === schemeReportOptions.agent ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}</select>` : "";
  const paidFilter = schemeCollectionReportView === "Collection Paid/Unpaid" ? `<select class="scheme-report-paid" data-scheme-report-paid><option value="">All Members</option><option ${schemeReportOptions.paidStatus === "Paid" ? "selected" : ""}>Paid</option><option ${schemeReportOptions.paidStatus === "Unpaid" ? "selected" : ""}>Unpaid</option></select>` : "";
  return `<div class="scheme-report-toolbar"><div class="scheme-report-tools">${tools.map(([label, action]) => `<button data-action="${action}"><strong>${toolbarGlyph(label)}</strong><span>${label}</span></button>`).join("")}</div><label class="scheme-report-a4"><input type="checkbox" checked />A4</label><input class="scheme-report-search" data-scheme-report-search placeholder="Search report..." /><select class="scheme-report-scheme" data-scheme-report-scheme><option value="">All Schemes</option>${schemeNames.slice(1).map((item) => `<option ${item === schemeReportOptions.scheme ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}</select>${agentFilter}${paidFilter}<select data-scheme-report-view>${SCHEME_REPORT_ITEMS.map((item) => `<option ${item === schemeCollectionReportView ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}</select>${schemeReportOptions.dateOpen ? `<div class="scheme-report-date"><label>From<input type="date" data-scheme-report-date="from" value="${schemeReportOptions.from}" /></label><label>To<input type="date" data-scheme-report-date="to" value="${schemeReportOptions.to}" /></label><button data-action="apply-scheme-report-date">Apply</button></div>` : ""}</div>`;
}

function schemeCollectionReportsScreen() {
  return `${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}<section class="panel scheme-report-window">${schemeReportToolbar()}${schemeCollectionReportBody()}</section>`;
}

function schemeCollectionReportRows() {
  const rows = (state.schemeCollections || []).flatMap((voucher) => (voucher.lines || []).map((line) => {
    const member = (state.schemes || []).find((item) => item.memberId === line.headId) || {};
    const master = (state.schemeMasters || []).find((item) => item.schemeId === line.schemeId || item.schemeName.toLowerCase() === String(member.scheme || "").toLowerCase()) || {};
    const goldRate = Number(line.goldRate || voucher.goldRate || 0), amount = Number(line.amount || 0);
    return { sourceId: voucher.id, mode: "Collection", entryNo: voucher.voucherNo, entryDate: voucher.date, memberId: line.headId, bookNo: line.book, memberName: line.accountHead || member.member, collectedBy: voucher.collectedBy || "", schemeId: line.schemeId || master.schemeId, schemeName: master.schemeName || member.scheme || "", agentName: member.collectionAgent || "", preparedBy: voucher.preparedBy || "", payMode: voucher.cashBank || "", bankType: schemeCollectionUsesBank(voucher) ? voucher.bankCardType : "", amount, goldRate, weight: Number(line.weight || (goldRate > 0 ? amount / goldRate : 0)), remarks: line.remark || voucher.narration || "", voucherNo: line.voucherNo || voucher.voucherNo, voucherDate: voucher.voucherDate || voucher.date };
  }));
  if (!rows.length) (state.schemes || []).forEach((member, index) => {
    const amount = Number(member.collection || 0); if (amount <= 0) return; const master = (state.schemeMasters || []).find((item) => item.schemeName.toLowerCase() === String(member.scheme || "").toLowerCase()) || {}; const goldRate = 13200;
    const reportDate = schemeDateInput(member.collectionDate || "") || schemeReportOptions.to;
    rows.push({ sourceId: "", mode: "Collection", entryNo: String(23900 + index), entryDate: reportDate, memberId: member.memberId, bookNo: member.book, memberName: member.member, collectedBy: member.collectionAgent || "", schemeId: master.schemeId || "MT", schemeName: master.schemeName || member.scheme, agentName: member.collectionAgent || "", preparedBy: member.collectionAgent || "", payMode: "Cash in Hand", bankType: "", amount, goldRate, weight: amount / goldRate, remarks: "Opening scheme collection", voucherNo: "", voucherDate: reportDate });
  });
  return rows.filter((row) => (!schemeReportOptions.scheme || row.schemeName === schemeReportOptions.scheme) && (!schemeReportOptions.from || row.entryDate >= schemeReportOptions.from) && (!schemeReportOptions.to || row.entryDate <= schemeReportOptions.to));
}

function schemeTransactionReport() {
  const allRows = schemeCollectionReportRows(), start = schemeReportOptions.page * schemeReportOptions.pageSize, rows = allRows.slice(start, start + schemeReportOptions.pageSize);
  const columns = [["Mode", "mode"], ["EntryNo", "entryNo"], ["EntryDate", "entryDate"], ["MemberID", "memberId"], ["BookNo", "bookNo"], ["MemberName", "memberName"], ["CollectedBy", "collectedBy"], ["SchemeID", "schemeId"], ["SchemeName", "schemeName"], ["AgentName", "agentName"], ["PreparedBy", "preparedBy"], ["PayMode", "payMode"], ["BankType", "bankType"], ["Amount", "amount", "number"], ["GoldRate", "goldRate", "number"], ["Weight", "weight", "weight"], ["remarks", "remarks"], ["VoucherNo", "voucherNo"], ["VoucherDate", "voucherDate"]];
  return `<div class="scheme-report-paper scheme-transaction-report" style="--scheme-report-zoom:${schemeReportOptions.zoom}"><header><h2>***MT GOLD LAND***</h2><p>M.T.PLAZA, OOTY ROAD</p><strong>Scheme Collection Report for the Period From ${formatDisplayDate(schemeReportOptions.from)} To ${formatDisplayDate(schemeReportOptions.to)}</strong></header><div class="scheme-transaction-table"><div class="scheme-transaction-head"><span>#</span>${columns.map(([label]) => `<span>${label}<b>⌄</b></span>`).join("")}</div>${rows.map((row, index) => `<button type="button" data-scheme-collection-report-id="${escapeHtml(row.sourceId)}"><span>${start + index + 1}</span>${columns.map(([, key, type]) => `<span class="${type ? "number" : ""}">${type === "weight" ? numericValue(row[key], 3) : type === "number" ? numericValue(row[key], key === "amount" ? 2 : 0) : escapeHtml(row[key])}</span>`).join("")}</button>`).join("")}</div><footer>Showing ${rows.length ? start + 1 : 0}–${Math.min(start + rows.length, allRows.length)} of ${allRows.length} collection entries</footer></div>`;
}

function newSchemesByAgentRows() {
  const members = schemeMemberReportRows().map((row) => ({ ...row, joinIso: schemeDateInput(row.joinDate), agentName: row.agentName || "Unassigned" })).filter((row) => (!schemeReportOptions.from || row.joinIso >= schemeReportOptions.from) && (!schemeReportOptions.to || row.joinIso <= schemeReportOptions.to));
  const byAgent = new Map(), byAgentScheme = new Map(), byScheme = new Map();
  for (const row of members) { byAgent.set(row.agentName, (byAgent.get(row.agentName) || 0) + 1); byAgentScheme.set(`${row.agentName}|${row.schemeId}`, (byAgentScheme.get(`${row.agentName}|${row.schemeId}`) || 0) + 1); byScheme.set(row.schemeId, (byScheme.get(row.schemeId) || 0) + 1); }
  const groups = new Map();
  for (const row of members) { const key = `${row.joinIso}|${row.agentName}|${row.schemeId}`; if (!groups.has(key)) groups.set(key, { joinDate: row.joinIso, agentName: row.agentName, schemeId: row.schemeId, schemeName: (state.schemeMasters || []).find((item) => item.schemeId === row.schemeId)?.schemeName || "", totalMembers: 0, firstMemberId: row.memberId }); groups.get(key).totalMembers += 1; }
  const agentSources = [...(state.miscellaneous?.agents || []), ...(state.staffs || [])];
  return [...groups.values()].map((row) => ({ ...row, agentId: agentSources.find((item) => item.name === row.agentName)?.id || agentSources.find((item) => item.name === row.agentName)?.staffId || "", byAgentTotal: byAgent.get(row.agentName) || 0, byAgentName: byAgentScheme.get(`${row.agentName}|${row.schemeId}`) || 0, totalByScheme: byScheme.get(row.schemeId) || 0, total: members.length })).filter((row) => (!schemeReportOptions.scheme || row.schemeName === schemeReportOptions.scheme) && (!schemeReportOptions.agent || row.agentName === schemeReportOptions.agent)).sort((a, b) => a.joinDate.localeCompare(b.joinDate) || a.agentName.localeCompare(b.agentName));
}

function newSchemesByAgentReport() {
  const allRows = newSchemesByAgentRows(), start = schemeReportOptions.page * schemeReportOptions.pageSize, rows = allRows.slice(start, start + schemeReportOptions.pageSize);
  const columns = [["JoinDate", "joinDate"], ["AgentId", "agentId"], ["AgentName", "agentName"], ["Schemeid", "schemeId"], ["SchemeName", "schemeName"], ["TotalMembers", "totalMembers", true], ["ByAgent_TOTAL", "byAgentTotal", true], ["ByAgentName", "byAgentName", true], ["Total_ByScheme", "totalByScheme", true], ["Total", "total", true]];
  return `<div class="scheme-report-paper scheme-agent-report" style="--scheme-report-zoom:${schemeReportOptions.zoom}"><header><h2>***MT GOLD LAND***</h2><p>M.T.PLAZA, OOTY ROAD</p><strong>New Schemes By Agent-By Date Upto ${formatDisplayDate(schemeReportOptions.to)}</strong></header><div class="scheme-agent-table"><div class="scheme-agent-head"><span>#</span>${columns.map(([label]) => `<span>${label}<b>⌄</b></span>`).join("")}</div>${rows.map((row, index) => `<button type="button" data-scheme-agent-member="${escapeHtml(row.firstMemberId)}"><span>${start + index + 1}</span>${columns.map(([, key, number]) => `<span class="${number ? "number" : ""}">${key === "joinDate" ? formatDisplayDate(row[key]) : escapeHtml(row[key])}</span>`).join("")}</button>`).join("")}</div><footer>Showing ${rows.length ? start + 1 : 0}–${Math.min(start + rows.length, allRows.length)} of ${allRows.length} grouped enrollments</footer></div>`;
}

function schemeReportMonths() {
  const start = new Date(`${schemeReportOptions.from.slice(0, 7)}-01T00:00:00Z`), end = new Date(`${schemeReportOptions.to.slice(0, 7)}-01T00:00:00Z`), months = [];
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return months;
  for (const date = new Date(start); date <= end && months.length < 60; date.setUTCMonth(date.getUTCMonth() + 1)) months.push(date.toISOString().slice(0, 7));
  return months;
}

function collectionPaidUnpaidRows() {
  const months = schemeReportMonths(), savedAmounts = new Map(), hasSaved = (state.schemeCollections || []).length > 0;
  const add = (memberId, month, amount) => { if (!months.includes(month)) return; const key = `${memberId}|${month}`; savedAmounts.set(key, (savedAmounts.get(key) || 0) + Number(amount || 0)); };
  for (const voucher of state.schemeCollections || []) for (const line of voucher.lines || []) add(line.headId, String(voucher.date || voucher.voucherDate).slice(0, 7), line.amount);
  for (const voucher of state.schemeClosures || []) for (const line of voucher.lines || []) add(line.headId, String(voucher.date || line.voucherDate).slice(0, 7), -Number(line.amount || 0));
  const lastMonth = months.at(-1) || "";
  const rows = schemeMemberReportRows().map((member) => {
    const values = Object.fromEntries(months.map((month) => [month, savedAmounts.get(`${member.memberId}|${month}`) || 0]));
    if (!hasSaved && Number(member.collection || 0) !== 0 && lastMonth) values[lastMonth] += Number(member.collection || 0);
    const totalPaid = months.reduce((sum, month) => sum + Number(values[month] || 0), 0), status = totalPaid > 0 ? "Paid" : "Unpaid";
    return { ...member, memberDisplay: `${member.memberName}[${member.bookNumber}]`, values, totalPaid, status };
  });
  return rows.filter((row) => (!schemeReportOptions.scheme || (state.schemeMasters || []).find((item) => item.schemeId === row.schemeId)?.schemeName === schemeReportOptions.scheme) && (!schemeReportOptions.paidStatus || row.status === schemeReportOptions.paidStatus));
}

function collectionPaidUnpaidReport() {
  const months = schemeReportMonths(), allRows = collectionPaidUnpaidRows(), start = schemeReportOptions.page * schemeReportOptions.pageSize, rows = allRows.slice(start, start + schemeReportOptions.pageSize);
  return `<div class="scheme-report-paper scheme-paid-report" style="--scheme-report-zoom:${schemeReportOptions.zoom}"><header><h2>***MT GOLD LAND***</h2><p>M.T.PLAZA, OOTY ROAD</p><strong>Collection Paid/Unpaid Upto ${formatDisplayDate(schemeReportOptions.to)}</strong></header><div class="scheme-paid-table" style="--paid-month-count:${months.length}"><div class="scheme-paid-head"><span>#</span><span>MemberName<b>⌄</b></span><span>BookNo<b>⌄</b></span><span>Mobile<b>⌄</b></span>${months.map((month) => `<span>${month}<b>⌄</b></span>`).join("")}<span>Total<b>⌄</b></span><span>Status<b>⌄</b></span></div>${rows.map((row, index) => `<button type="button" data-scheme-paid-member="${escapeHtml(row.memberId)}"><span>${start + index + 1}</span><span>${escapeHtml(row.memberDisplay)}</span><span>${escapeHtml(row.bookNumber)}</span><span>${escapeHtml(row.mobile)}</span>${months.map((month) => `<span class="number ${row.values[month] < 0 ? "negative" : ""}">${numericValue(row.values[month], 2)}</span>`).join("")}<span class="number">${numericValue(row.totalPaid, 2)}</span><span>${row.status}</span></button>`).join("")}</div><footer>Showing ${rows.length ? start + 1 : 0}–${Math.min(start + rows.length, allRows.length)} of ${allRows.length} members · ${months.length} monthly columns</footer></div>`;
}

function schemeCollectionReportBody() {
  if (schemeCollectionReportView === "Scheme Collection Report") return schemeTransactionReport();
  if (schemeCollectionReportView === "New Schemes By Agent-By Date") return newSchemesByAgentReport();
  if (schemeCollectionReportView === "Collection Paid/Unpaid") return collectionPaidUnpaidReport();
  if (schemeCollectionReportView !== "Scheme Members List") return `<section class="scheme-report-placeholder"><p class="eyebrow">Scheme Collection Report</p><h2>${escapeHtml(schemeCollectionReportView)}</h2><p>This submenu is ready for its supplied reference screen.</p></section>`;
  const allRows = schemeMembersListReportRows(), start = schemeReportOptions.page * schemeReportOptions.pageSize, rows = allRows.slice(start, start + schemeReportOptions.pageSize);
  const columns = [
    ["BookNumber", "bookNumber"], ["SchemeId", "schemeId"], ["Memberid", "memberId"], ["MemberName", "memberName"], ["Address", "address"], ["Mobile", "mobile"], ["Place", "place"], ["City", "city"], ["Area", "area"],
    ["OpeningAmt", "openingAmount", "number"], ["Op_Weight", "openingWeight", "number"], ["joindate", "joinDate"], ["EndDate", "endDate"], ["AgentName", "agentName"], ["NomineeName", "nomineeName"],
    ["RelationMobile", "relationMobile"], ["Relation", "relation"], ["IDProof", "idProof"], ["Qty", "qty", "number"], ["Active", "active"], ["SchemeStatus", "schemeStatus"], ["Collection", "collection", "number"], ["InvestedAmount", "investedAmount", "number"], ["AccumulatedWeight", "accumulatedWeight", "number"], ["AverageRate", "averageRate", "number"], ["Balance", "balance", "number"],
    ["CloseDate", "closeDate"], ["CloseVoucherNo", "closeVoucherNo"], ["RefundAmount", "refundAmount", "number"], ["CloseWeight", "closeWeight", "number"]
  ];
  return `<div class="scheme-report-paper" style="--scheme-report-zoom:${schemeReportOptions.zoom}"><header><h2>***MT GOLD LAND***</h2><p>M.T.PLAZA, OOTY ROAD</p><strong>Scheme Members List</strong></header><div class="scheme-member-report-table"><div class="scheme-member-report-head"><span>#</span>${columns.map(([label]) => `<span>${label}<b>⌄</b></span>`).join("")}</div>${rows.map((row, index) => `<button type="button" data-scheme-report-member="${escapeHtml(row.memberId)}"><span>${start + index + 1}</span>${columns.map(([, key, type]) => `<span class="${type === "number" ? "number" : ""}">${type === "number" ? numericValue(row[key]) : escapeHtml(row[key])}</span>`).join("")}</button>`).join("")}</div><footer>Showing ${rows.length ? start + 1 : 0}–${Math.min(start + rows.length, allRows.length)} of ${allRows.length} scheme enrollments</footer></div>`;
}

function exportSchemeMemberReport() {
  const rows = schemeMembersListReportRows(), keys = ["bookNumber", "schemeId", "schemeName", "memberId", "memberName", "address", "mobile", "place", "city", "area", "openingAmount", "openingWeight", "joinDate", "endDate", "agentName", "nomineeName", "relationMobile", "relation", "idProof", "qty", "active", "schemeStatus", "collection", "investedAmount", "accumulatedWeight", "averageRate", "balance", "closeDate", "closeVoucherNo", "refundAmount", "closeWeight"];
  const csv = [keys, ...rows.map((row) => keys.map((key) => row[key]))].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n"); const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = "scheme-members-list.csv"; link.click(); URL.revokeObjectURL(link.href); toast("Scheme members list exported.");
}

function exportSchemeTransactionReport() {
  const keys = ["mode", "entryNo", "entryDate", "memberId", "bookNo", "memberName", "collectedBy", "schemeId", "schemeName", "agentName", "preparedBy", "payMode", "bankType", "amount", "goldRate", "weight", "remarks", "voucherNo", "voucherDate"];
  const csv = [keys, ...schemeCollectionReportRows().map((row) => keys.map((key) => row[key]))].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n"); const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = "scheme-collection-report.csv"; link.click(); URL.revokeObjectURL(link.href); toast("Scheme collection report exported.");
}

function exportNewSchemesByAgentReport() {
  const keys = ["joinDate", "agentId", "agentName", "schemeId", "schemeName", "totalMembers", "byAgentTotal", "byAgentName", "totalByScheme", "total"];
  const csv = [keys, ...newSchemesByAgentRows().map((row) => keys.map((key) => row[key]))].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n"); const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = "new-schemes-by-agent-date.csv"; link.click(); URL.revokeObjectURL(link.href); toast("New schemes by agent report exported.");
}

function exportCollectionPaidUnpaidReport() {
  const months = schemeReportMonths(), headings = ["MemberName", "BookNo", "Mobile", ...months, "Total", "Status"], rows = collectionPaidUnpaidRows().map((row) => [row.memberDisplay, row.bookNumber, row.mobile, ...months.map((month) => row.values[month]), row.totalPaid, row.status]);
  const csv = [headings, ...rows].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n"); const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = "collection-paid-unpaid.csv"; link.click(); URL.revokeObjectURL(link.href); toast("Collection paid/unpaid report exported.");
}

function activeSchemeReportRowCount() { if (schemeCollectionReportView === "Scheme Collection Report") return schemeCollectionReportRows().length; if (schemeCollectionReportView === "New Schemes By Agent-By Date") return newSchemesByAgentRows().length; if (schemeCollectionReportView === "Collection Paid/Unpaid") return collectionPaidUnpaidRows().length; return schemeMembersListReportRows().length; }

function schemeMemberLedgerEntries(member) {
  const entries = [];
  const openingAmount = Number(member.ledgerOpeningAmount ?? member.opAmount ?? 0), openingWeight = Number(member.ledgerOpeningWeight ?? member.opWeight ?? 0);
  const openings = sharedWorkspace ? member.schemeLines : [{ ...member, opAmount: openingAmount, opWeight: openingWeight }];
  for (const record of openings) {
    const { opAmount, opWeight } = record;
    if (opAmount || opWeight) entries.push({ id: `opening-${member.memberId}-${record.book}`, date: schemeDateInput(record.opDate || record.joinDate), entryNo: "OPENING", installment: 0, particular: "Opening scheme balance", debit: 0, credit: opAmount, drWeight: 0, crWeight: opWeight, goldRate: opWeight > 0 ? opAmount / opWeight : 0, remarks: "Opening balance", mode: "Opening" });
  }
  for (const voucher of state.schemeCollections || []) for (const line of voucher.lines || []) if (line.headId === member.memberId) {
    const amount = Number(line.amount || 0), rate = Number(line.goldRate || voucher.goldRate || 0), weight = Number(line.weight || (rate > 0 ? amount / rate : 0));
    entries.push({ id: line.id, date: schemeDateInput(voucher.date), entryNo: voucher.voucherNo, installment: 0, particular: `Scheme installment – ${voucher.cashBank || "Cash"}`, debit: 0, credit: amount, drWeight: 0, crWeight: weight, goldRate: rate, remarks: line.remark || voucher.narration || "", mode: "Collection", preparedBy: voucher.preparedBy || "", collectedBy: voucher.collectedBy || "", bankType: voucher.bankCardType || "", costCenter: voucher.costCenter || "" });
  }
  for (const voucher of state.schemeClosures || []) for (const line of voucher.lines || []) if (line.headId === member.memberId) {
    entries.push({ id: line.id, date: schemeDateInput(voucher.date), entryNo: voucher.voucherNo, installment: 0, particular: line.mode === "Close" ? "Scheme closed / settled" : "Scheme refund", debit: Number(line.amount || 0), credit: 0, drWeight: Number(line.weight || 0), crWeight: 0, goldRate: Number(line.averageRate || voucher.averageGoldRate || 0), remarks: line.remark || voucher.narration || "", mode: line.mode, preparedBy: voucher.preparedBy || "", collectedBy: voucher.collectedBy || "", bankType: voucher.bankCardType || "", costCenter: voucher.costCenter || "" });
  }
  entries.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.entryNo).localeCompare(String(b.entryNo)));
  let balance = 0, weightBalance = 0, installment = 0;
  return entries.map((entry) => { if (entry.mode === "Collection") installment += 1; balance += entry.credit - entry.debit; weightBalance += entry.crWeight - entry.drWeight; return { ...entry, installment: entry.mode === "Collection" ? installment : "", balance, weightBalance, status: member.schemeStatus || (member.active !== false ? "Active" : "Closed") }; });
}

function filteredSchemeLedgerMembers() {
  const query = schemeLedgerOptions.accountHead.trim().toLowerCase();
  return schemeMemberReportRows().filter((row) => (!schemeLedgerOptions.schemeId || row.schemeId === schemeLedgerOptions.schemeId) && (!query || `${row.memberId} ${row.memberName} ${row.bookNumber} ${row.mobile}`.toLowerCase().includes(query)));
}

function schemeMemberLedgerScreen() {
  const selected = (state.schemes || []).find((item) => item.memberId === selectedSchemeLedgerMemberId);
  if (selected) {
    const master = (state.schemeMasters || []).find((item) => item.schemeName.toLowerCase() === String(selected.scheme).toLowerCase()), allEntries = schemeMemberLedgerEntries(selected), entries = allEntries.filter((entry) => (!schemeLedgerOptions.from || entry.date >= schemeLedgerOptions.from) && (!schemeLedgerOptions.to || entry.date <= schemeLedgerOptions.to));
    const totals = entries.reduce((sum, row) => ({ debit: sum.debit + row.debit, credit: sum.credit + row.credit, drWeight: sum.drWeight + row.drWeight, crWeight: sum.crWeight + row.crWeight }), { debit: 0, credit: 0, drWeight: 0, crWeight: 0 });
    return `${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}<section class="panel scheme-ledger-window"><div class="scheme-ledger-detail-head"><button type="button" data-action="back-scheme-ledger">← Members</button><div><h2>${escapeHtml(selected.member)} <small>${escapeHtml(selected.memberId)}</small></h2><p>${escapeHtml(master?.schemeName || selected.scheme)} · Book ${escapeHtml(selected.book)} · ${escapeHtml(selected.mobile || "No mobile")}</p></div><div><strong>${escapeHtml(selected.schemeStatus || (selected.active !== false ? "Active" : "Closed"))}</strong><span>Avg. Rate ${numericValue(selected.averageRate || 0, 3)}</span><span>Cash Balance ${numericValue(selected.investedAmount ?? selected.balance ?? 0)}</span><span>Weight Balance ${numericValue(selected.accumulatedWeight ?? 0, 3)}</span></div></div><div class="scheme-ledger-table"><div class="scheme-ledger-row head"><span>#</span><span>Installment</span><span>Entry No</span><span>Date</span><span>Particular</span><span>Debit</span><span>Credit</span><span>DrWeight</span><span>CrWeight</span><span>GoldRate</span><span>Balance</span><span>Weight Balance</span><span>Prepared By</span><span>Collected By</span><span>Pay Mode</span><span>Remarks</span><span>Status</span></div>${entries.map((row, index) => `<div class="scheme-ledger-row"><span>${index + 1}</span><span>${row.installment}</span><span>${escapeHtml(row.entryNo)}</span><span>${formatDisplayDate(row.date)}</span><span>${escapeHtml(row.particular)}</span><span class="number">${numericValue(row.debit)}</span><span class="number">${numericValue(row.credit)}</span><span class="number">${numericValue(row.drWeight, 3)}</span><span class="number">${numericValue(row.crWeight, 3)}</span><span class="number">${numericValue(row.goldRate, 3)}</span><span class="number">${numericValue(row.balance)}</span><span class="number">${numericValue(row.weightBalance, 3)}</span><span>${escapeHtml(row.preparedBy || "")}</span><span>${escapeHtml(row.collectedBy || "")}</span><span>${escapeHtml(row.bankType || "")}</span><span>${escapeHtml(row.remarks)}</span><span>${escapeHtml(row.status)}</span></div>`).join("") || `<p class="soft-note">No ledger entries in this date range.</p>`}</div><footer class="scheme-ledger-totals"><span>Entries: ${entries.length}</span><span>Debit ${numericValue(totals.debit)}</span><span>Credit ${numericValue(totals.credit)}</span><span>DrWeight ${numericValue(totals.drWeight, 3)}</span><span>CrWeight ${numericValue(totals.crWeight, 3)}</span></footer></section>`;
  }
  const rows = filteredSchemeLedgerMembers(), schemes = state.schemeMasters || [];
  return `${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}<section class="panel scheme-ledger-window"><div class="scheme-ledger-filters"><label><span>Date From</span><input type="date" data-scheme-ledger-filter="from" value="${schemeLedgerOptions.from}" /></label><button type="button" data-action="scheme-ledger-today">Today</button><label><span>Date To</span><input type="date" data-scheme-ledger-filter="to" value="${schemeLedgerOptions.to}" /></label><button type="button" data-action="scheme-ledger-term">Term</button><label><span>CostCenter</span><select data-scheme-ledger-filter="costCenter"><option>cost1</option><option>Main shop</option></select></label><label class="wide"><span>Account Head</span><input data-scheme-ledger-filter="accountHead" value="${escapeHtml(schemeLedgerOptions.accountHead)}" placeholder="Member ID, name, book or mobile" /></label><label><span>Scheme ID</span><select data-scheme-ledger-filter="schemeId"><option value="">All Schemes</option>${schemes.map((item) => `<option value="${escapeHtml(item.schemeId)}" ${item.schemeId === schemeLedgerOptions.schemeId ? "selected" : ""}>${escapeHtml(item.schemeId)} – ${escapeHtml(item.schemeName)}</option>`).join("")}</select></label></div><p class="scheme-ledger-help">Double-click a member to open the complete installment and settlement ledger.</p><div class="scheme-ledger-members"><div class="scheme-ledger-member-row head"><span></span><span>MemberID</span><span>MemberName</span><span>Mobile</span><span>BookNumber</span><span>SchemeID</span><span>Status</span><span>Cash Balance</span><span>Weight Balance</span></div>${rows.map((row) => `<button type="button" class="scheme-ledger-member-row" data-scheme-ledger-member="${escapeHtml(row.memberId)}"><span>›</span><span>${escapeHtml(row.memberId)}</span><span>${escapeHtml(row.memberName)}</span><span>${escapeHtml(row.mobile)}</span><span>${escapeHtml(row.bookNumber)}</span><span>${escapeHtml(row.schemeId)}</span><span>${escapeHtml(row.schemeStatus)}</span><span class="number">${numericValue(row.investedAmount)}</span><span class="number">${numericValue(row.accumulatedWeight, 3)}</span></button>`).join("")}</div><button class="scheme-ledger-ok" type="button" data-action="close-scheme-ledger">OK</button></section>`;
}

function nextSchemeClosureVoucherNo() {
  const vouchers = sharedWorkspace ? sharedSchemeVoucherHistory.closure : state.schemeClosures || [];
  const max = Math.max(0, ...vouchers.map((item) => Number(String(item.voucherNo || "").replace(/\D/g, "")) || 0));
  return String(max + 1).padStart(5, "0");
}

function defaultSchemeClosure() {
  const today = new Date().toISOString().slice(0, 10);
  return normalizeSchemeClosure({ voucherNo: nextSchemeClosureVoucherNo(), date: today, goldRate: 13200, averageGoldRate: 0, cashBank: "Cash in Hand", costCenter: "cost1" });
}

function activeSchemeClosure() { return normalizeSchemeClosure(schemeClosureDraft || defaultSchemeClosure()); }
function schemeClosureTotal(record = activeSchemeClosure()) { return (record.lines || []).reduce((sum, line) => sum + Number(line.amount || 0), 0); }

function schemeClosureScreen() {
  const record = activeSchemeClosure(), total = schemeClosureTotal(record), staff = ["", ...(state.staffs || []).map((item) => item.name)], members = state.schemes || [];
  const rows = record.lines.map((line, index) => `<div class="scheme-close-row"><span>${index + 1}</span><button type="button" data-action="remove-scheme-close-line" data-index="${index}">×</button><span>${escapeHtml(line.headId)}</span><span>${escapeHtml(line.book)}</span><span>${escapeHtml(line.accountHead)}</span><span>${escapeHtml(line.schemeId)}</span><span>${numericValue(line.amount)}</span><span>${escapeHtml(line.mode)}</span><span>${numericValue(line.weight)}</span><span>${escapeHtml(line.remark)}</span><span>${escapeHtml(line.voucherNo)}</span><span>${escapeHtml(line.voucherDate)}</span></div>`).join("");
  return `${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}
    <section class="panel scheme-close-window">
      <div class="classic-billing-toolbar scheme-close-toolbar" aria-label="Scheme Close actions">
        ${toolbarButton("Save", "save-scheme-close")}${toolbarButton("Refresh", "refresh-scheme-close")}${toolbarButton("Edit", "edit-scheme-close")}${toolbarButton("Delete", "delete-scheme-close")}${toolbarButton("Print", "print-scheme-close")}${toolbarButton("Close", "close-scheme-close")}
        <span class="toolbar-spacer"></span><label class="scheme-gold-rate"><span>Gold Rate</span><input form="schemeCloseForm" name="goldRate" type="number" min="0" step="0.001" value="${numericValue(record.goldRate)}" required /></label>
      </div>
      <form id="schemeCloseForm" data-scheme-close-form>
        <div class="scheme-close-header">
          <div class="scheme-collection-meta"><label><span>Voucher No, Ref No</span><span><input name="voucherNo" value="${escapeHtml(record.voucherNo)}" readonly required /><input name="refNo" value="${escapeHtml(record.refNo)}" /></span></label><label><span>Date, Time</span><span><input name="date" type="date" value="${schemeDateInput(record.date)}" required /><input name="time" value="${escapeHtml(record.time)}" required /></span></label><label><span>Prepared By</span><select name="preparedBy" required>${staff.map((value) => `<option ${value === record.preparedBy ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label></div>
          <label class="scheme-average-rate"><span>Avg. Gold Rate</span><input name="averageGoldRate" type="number" min="0" step="0.001" value="${numericValue(record.averageGoldRate)}" required /></label>
          <div class="scheme-collection-cash"><label><span>Cash/Bank</span><select name="cashBank" data-scheme-close-cash-bank required>${SCHEME_CASH_BANKS.map((value) => `<option ${value === record.cashBank ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label><label><span>Cost Center</span><select name="costCenter" required>${["cost1", "Main shop"].map((value) => `<option ${value === record.costCenter ? "selected" : ""}>${value}</option>`).join("")}</select></label><label><span>Collected By</span><select name="collectedBy" required>${staff.map((value) => `<option ${value === record.collectedBy ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>${schemeCollectionUsesBank(record) ? `<label class="scheme-close-bank-card"><span>Bank Card Type</span><select name="bankCardType" required>${["UPI", "Debit Card", "Credit Card"].map((value) => `<option ${value === record.bankCardType ? "selected" : ""}>${value}</option>`).join("")}</select></label>` : ""}</div>
        </div>
        <div class="scheme-close-entry">
          <label><span>Head ID</span><input name="headId" list="schemeCloseMembers" /></label><label><span>Book No.</span><input name="book" readonly /></label><label><span>Member Name</span><input name="memberName" readonly /></label><label><span>SchemeID</span><input name="schemeId" readonly /></label><label><span>Amount</span><input name="amount" type="number" min="0" step="0.001" value="0.000" /></label><label><span>Mode</span><select name="mode"><option>Close</option><option>Refund</option></select></label><label><span>Weight</span><input name="weight" type="number" min="0" step="0.001" value="0.000" /></label><label><span>Remarks</span><input name="remark" /></label><label><span>Voucher No</span><input name="lineVoucherNo" value="${escapeHtml(record.voucherNo)}" readonly /></label><label><span>Voucher Date</span><input name="voucherDate" type="date" value="${schemeDateInput(record.date)}" /></label><button type="button" data-action="add-scheme-close-line">＋ Add</button><datalist id="schemeCloseMembers">${members.map((item) => `<option value="${escapeHtml(item.memberId)}">${escapeHtml(item.member)} — ${escapeHtml(item.book)}</option>`).join("")}</datalist>
        </div>
        <div class="scheme-close-grid"><div class="scheme-close-grid-head"><span>Sl</span><span>×</span><span>ID</span><span>BookNo</span><span>Account Head</span><span>SchemeID</span><span>Amount</span><span>Mode</span><span>Weight</span><span>Remark</span><span>Voucher No</span><span>Voucher Date</span></div><div>${rows}</div></div>
        <div class="scheme-close-total"><output>${numericValue(total)}</output></div><label class="scheme-collection-narration"><span>Narration</span><textarea name="narration">${escapeHtml(record.narration)}</textarea></label>
      </form>
    </section>`;
}

function captureSchemeClosureHeader() {
  const form = document.querySelector("[data-scheme-close-form]"); if (!form) return activeSchemeClosure(); const data = new FormData(form), current = activeSchemeClosure();
  return normalizeSchemeClosure({ ...current, voucherNo: data.get("voucherNo"), refNo: data.get("refNo"), date: data.get("date"), time: data.get("time"), preparedBy: data.get("preparedBy"), cashBank: data.get("cashBank"), bankCardType: data.get("bankCardType") || current.bankCardType, costCenter: data.get("costCenter"), collectedBy: data.get("collectedBy"), goldRate: data.get("goldRate"), averageGoldRate: data.get("averageGoldRate"), narration: data.get("narration"), lines: current.lines });
}

function addSchemeClosureLine() {
  const form = document.querySelector("[data-scheme-close-form]"); if (!form) return; const id = form.elements.headId.value.trim().toUpperCase(); const member = sharedWorkspace ? sharedSchemeBook(id, form.elements.book.value) : (state.schemes || []).find((item) => item.memberId.toUpperCase() === id || item.book.toUpperCase() === id); if (!member || (sharedWorkspace && !member.active)) return toast("Select a valid scheme member.");
  const record = captureSchemeClosureHeader(), master = (state.schemeMasters || []).find((item) => item.schemeName.toLowerCase() === String(member.scheme).toLowerCase());
  const amount = Number(form.elements.amount.value || 0), averageRate = Number(member.averageRate || record.averageGoldRate || 0);
  const weight = Number(form.elements.weight.value || 0) || schemeWeight(amount, averageRate);
  if (amount <= 0) return toast("Enter a refund or close amount greater than zero.");
  record.averageGoldRate = averageRate;
  record.lines.push(normalizeSchemeClosureLine({ headId: member.memberId, book: member.book, accountHead: member.member, schemeId: master?.schemeId || (String(member.scheme).toUpperCase().includes("DIAMOND") ? "DMT" : "MT"), amount, mode: form.elements.mode.value, weight, averageRate, remark: form.elements.remark.value, voucherNo: record.voucherNo, voucherDate: form.elements.voucherDate.value })); schemeClosureDraft = record; render(); toast("Scheme close line added.");
}

function saveSchemeClosure() {
  if (sharedWorkspace && schemeClosureDraft?.postedAt) return toast("Choose Refresh to start a new settlement.");
  const form = document.querySelector("[data-scheme-close-form]"); if (!form || !form.reportValidity()) return; const record = captureSchemeClosureHeader(); if (!record.lines.length) return toast("Add at least one member to close.");
  if (sharedWorkspace) return writeSharedScheme({ id: record.id, kind: "closure", record });
  state.schemeClosures ||= []; const index = state.schemeClosures.findIndex((item) => item.id === record.id), previous = index >= 0 ? state.schemeClosures[index] : null;
  const affectedMembers = new Set([...(previous?.lines || []), ...record.lines].map((line) => line.headId));
  if (index >= 0) state.schemeClosures[index] = record; else state.schemeClosures.unshift(record);
  affectedMembers.forEach(recalculateSchemeMemberInvestment);
  schemeClosureDraft = record; state.audit.unshift(audit(`Saved scheme refund/close voucher ${record.voucherNo}`)); saveState(); schemeClosureDraft = defaultSchemeClosure(); render(); toast("Scheme refund/close saved successfully.");
}

function deleteSchemeClosure() {
  if (sharedWorkspace) return schemeClosureDraft?.postedAt && !schemeClosureDraft.reversal &&
    promptSharedSchemeReversal("closure", schemeClosureDraft.id);
  const record = activeSchemeClosure(), index = (state.schemeClosures || []).findIndex((item) => item.id === record.id); if (index < 0) return toast("This close voucher has not been saved."); if (!window.confirm(`Delete scheme close voucher ${record.voucherNo}?`)) return;
  const affectedMembers = new Set(record.lines.map((line) => line.headId));
  state.schemeClosures.splice(index, 1); affectedMembers.forEach(recalculateSchemeMemberInvestment); schemeClosureDraft = defaultSchemeClosure(); saveState(); render(); toast("Scheme refund/close voucher deleted.");
}

function openSchemeClosurePicker() {
  if (sharedWorkspace) return openSharedSchemeVoucher("closure");
  document.body.insertAdjacentHTML("beforeend", `<div class="modal-backdrop scheme-picker-backdrop"><section class="scheme-collection-picker"><header><h2>Scheme Close Entry</h2><button data-action="close-modal">×</button></header><label>Entry No/Account Head <input data-scheme-close-picker-search autofocus /></label><div class="scheme-picker-table"><div class="scheme-picker-head"><span>Sl</span><span>Voucher No</span><span>Voucher Date</span><span>Account Head</span><span>SchemeID</span><span>BookNo</span><span>Amount</span></div>${(state.schemeClosures || []).flatMap((voucher) => voucher.lines.map((line, index) => `<button data-scheme-close-voucher="${escapeHtml(voucher.id)}"><span>${index + 1}</span><span>${escapeHtml(voucher.voucherNo)}</span><span>${escapeHtml(voucher.date)}</span><span>${escapeHtml(line.accountHead)}</span><span>${escapeHtml(line.schemeId)}</span><span>${escapeHtml(line.book)}</span><span>${numericValue(line.amount)}</span></button>`)).join("") || `<p class="soft-note">No saved close vouchers.</p>`}</div></section></div>`);
  document.querySelector(".scheme-picker-backdrop [data-action='close-modal']")?.addEventListener("click", closeModal); document.querySelector("[data-scheme-close-picker-search]")?.addEventListener("input", (event) => { const q = event.currentTarget.value.toLowerCase(); document.querySelectorAll("[data-scheme-close-voucher]").forEach((row) => row.hidden = !row.textContent.toLowerCase().includes(q)); }); document.querySelectorAll("[data-scheme-close-voucher]").forEach((row) => row.addEventListener("click", () => { schemeClosureDraft = normalizeSchemeClosure(state.schemeClosures.find((item) => item.id === row.dataset.schemeCloseVoucher)); closeModal(); render(); toast("Scheme close voucher loaded."); }));
}

function schemeDateInput(value = "") {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = String(value).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
}

function nextSchemeMemberId() {
  const max = Math.max(0, ...(state.schemes || []).map((item) => Number(String(item.memberId || "").replace(/\D/g, "")) || 0));
  return `H${String(max + 1).padStart(4, "0")}`;
}

function nextSchemeBookNo(schemeName = "") {
  const master = (state.schemeMasters || []).find((item) => item.schemeName === schemeName || item.schemeId === schemeName);
  const prefix = master?.schemeId || (schemeName.toUpperCase().includes("DIAMOND") ? "DMT" : "MT");
  const numbers = (state.schemes || []).flatMap((member) => member.schemeLines || [member]).filter((line) => String(line.book || "").toUpperCase().startsWith(prefix)).map((line) => Number(String(line.book || "").slice(prefix.length).replace(/\D/g, "")) || 0);
  return `${prefix}${String(Math.max(0, ...numbers) + 1).padStart(5, "0")}`;
}

function emptySchemeMember() {
  const today = new Date().toISOString().slice(0, 10);
  const scheme = state.schemeMasters?.[0]?.schemeName || "MT SUVARNA";
  const member = normalizeScheme({ memberId: nextSchemeMemberId(), active: true, scheme, book: nextSchemeBookNo(scheme), qty: 1, joinDate: today, endDate: today, opDate: today, schemeLines: [] });
  member.schemeLines = [];
  return member;
}

function schemeMemberLineRow(line, index) {
  return `<div class="scheme-member-enrollment-row"><button type="button" data-remove-scheme-line="${index}" title="Remove enrollment">×</button><span>${escapeHtml(line.scheme)}</span><span>${escapeHtml(line.book)}</span><span>${line.qty}</span><span>${escapeHtml(line.joinDate)}</span><span>${escapeHtml(line.endDate)}</span><span>${numericValue(line.opAmount)}</span><span>${numericValue(line.opWeight)}</span><span>${escapeHtml(line.opDate)}</span><span>${escapeHtml(line.agent || "")}</span></div>`;
}

function schemeMembersScreen() {
  const members = state.schemes || [];
  const query = schemeMemberSearch.trim().toLowerCase();
  const filtered = members.filter((item) => !query || `${item.memberId} ${item.member} ${item.address} ${item.place} ${item.mobile}`.toLowerCase().includes(query));
  const selected = members.find((item) => item.memberId === selectedSchemeMemberId) || (selectedSchemeMemberId ? members[0] : null);
  const record = selected || emptySchemeMember();
  const line = record.schemeLines?.[0] || { scheme: record.scheme, book: record.book, qty: record.qty || 1, joinDate: record.joinDate, endDate: record.endDate, opAmount: record.opAmount, opWeight: record.opWeight, opDate: record.opDate, agent: record.collectionAgent };
  const schemeOptions = (state.schemeMasters || []).map((item) => item.schemeName);
  const agents = ["", ...(state.miscellaneous?.agents || []).map((item) => item.name)];
  const listRows = filtered.map((item) => `<button type="button" class="scheme-member-row ${item.memberId === selected?.memberId ? "selected" : ""}" data-scheme-member-id="${escapeHtml(item.memberId)}"><span>${escapeHtml(item.memberId)}</span><span>${escapeHtml(item.member)}</span><span>${escapeHtml(item.address)}</span><span>${escapeHtml(item.place)}</span></button>`).join("");
  return `${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}
    <section class="panel scheme-members-window">
      <div class="classic-billing-toolbar scheme-member-toolbar" aria-label="Scheme Members actions">
        ${toolbarButton("New", "new-scheme-member")}${toolbarButton(selected ? "Update" : "Save", "save-scheme-member")}${toolbarButton("Refresh", "refresh-scheme-members")}${toolbarButton("Delete", "delete-scheme-member")}${toolbarButton("Close", "close-scheme-members")}${toolbarButton("Export", "export-scheme-members")}
      </div>
      <div class="scheme-members-layout">
        <aside class="scheme-members-list">
          <label class="scheme-master-search"><span>Quick Search</span><input type="search" data-scheme-member-search value="${escapeHtml(schemeMemberSearch)}" autocomplete="off" /></label>
          <div class="scheme-member-grid"><div class="scheme-member-grid-head"><span>MemberID</span><span>MemberName</span><span>Address</span><span>Place</span></div><div>${listRows || `<p class="soft-note">No matching members.</p>`}</div></div>
        </aside>
        <form class="scheme-member-form" data-scheme-member-form>
          <div class="scheme-member-identity">
            <div class="scheme-member-fields">
              <label><span>Member ID</span><input name="memberId" value="${escapeHtml(record.memberId)}" readonly required /></label>
              <label><span>Member Name</span><input name="member" value="${escapeHtml(record.member)}" required /></label>
              <label><span>Address</span><input name="address" value="${escapeHtml(record.address)}" required /></label>
              <label><span>Place</span><input name="place" value="${escapeHtml(record.place)}" required /></label>
              <label><span>City</span><input name="city" value="${escapeHtml(record.city)}" required /></label>
              <label><span>Area</span><input name="area" value="${escapeHtml(record.area)}" required /></label>
              <label><span>Mobile</span><input name="mobile" value="${escapeHtml(record.mobile)}" inputmode="tel" required /></label>
              <label><span>Nominee Name</span><input name="nomineeName" value="${escapeHtml(record.nomineeName)}" required /></label>
              <label class="member-relation"><span>Mobile, Relation</span><span><input name="relationMobile" value="${escapeHtml(record.relationMobile)}" inputmode="tel" required /><select name="relation" required>${["", "Father", "Mother", "Spouse", "Son", "Daughter", "Other"].map((value) => `<option ${value === record.relation ? "selected" : ""}>${value}</option>`).join("")}</select></span></label>
              <label><span>Collection Agent</span><select name="collectionAgent" required>${agents.map((value) => `<option ${value === record.collectionAgent ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>
            </div>
            <div class="scheme-member-photo"><div class="member-photo-box">${record.photo ? `<img src="${escapeHtml(record.photo)}" alt="Member photo" />` : "<span>Member Photo</span>"}</div><label class="member-photo-upload">Choose Photo<input name="photo" type="file" accept="image/*" /></label></div>
            <div class="scheme-member-proof"><label><span>ID Proof</span><input name="idProof" value="${escapeHtml(record.idProof)}" required /></label><label class="member-active"><input name="active" type="checkbox" ${(sharedWorkspace ? record.enrollmentActive ?? record.active : record.active) ? "checked" : ""} /><strong>Active</strong></label></div>
          </div>
          <div class="scheme-enrollment-editor">
            <label><span>Scheme</span><select name="scheme" data-member-scheme required>${schemeOptions.map((value) => `<option ${value === line.scheme ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>
            <label><span>Book No</span><input name="book" value="${escapeHtml(line.book)}" readonly required /></label>
            <label><span>Qty</span><input name="qty" type="number" min="1" step="1" value="${line.qty || 1}" required /></label>
            <label><span>Join Date</span><input name="joinDate" type="date" value="${schemeDateInput(line.joinDate)}" required /></label>
            <label><span>End Date</span><input name="endDate" type="date" value="${schemeDateInput(line.endDate)}" required /></label>
            <label><span>Op Amount</span><input name="opAmount" type="number" min="0" step="0.001" value="${numericValue(line.opAmount)}" required /></label>
            <label><span>Op Weight</span><input name="opWeight" type="number" min="0" step="0.001" value="${numericValue(line.opWeight)}" required /></label>
            <label><span>Op Date</span><input name="opDate" type="date" value="${schemeDateInput(line.opDate)}" required /></label>
            <label><span>Agent</span><select name="agent" required>${agents.map((value) => `<option ${value === line.agent ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>
            <button type="button" class="scheme-line-add" data-action="add-scheme-member-line">+</button>
          </div>
          <div class="scheme-member-enrollments"><div class="scheme-member-enrollment-head"><span>×</span><span>Scheme</span><span>Book No</span><span>Qty</span><span>Joining Date</span><span>End Date</span><span>Op_Amt</span><span>OpWght</span><span>OpDate</span><span>Agent</span></div>${(record.schemeLines || []).map(schemeMemberLineRow).join("")}</div>
        </form>
      </div>
    </section>`;
}

function readSchemeMemberForm() {
  const form = document.querySelector("[data-scheme-member-form]");
  if (!form || !form.reportValidity()) return null;
  const data = new FormData(form);
  const existing = (state.schemes || []).find((item) => item.memberId === selectedSchemeMemberId);
  const line = { scheme: data.get("scheme"), book: data.get("book"), qty: Number(data.get("qty") || 1), joinDate: data.get("joinDate"), endDate: data.get("endDate"), opAmount: Number(data.get("opAmount") || 0), opWeight: Number(data.get("opWeight") || 0), opDate: data.get("opDate"), agent: data.get("agent") };
  return normalizeScheme({ ...existing, memberId: data.get("memberId"), member: data.get("member"), address: data.get("address"), place: data.get("place"), city: data.get("city"), area: data.get("area"), mobile: data.get("mobile"), nomineeName: data.get("nomineeName"), relationMobile: data.get("relationMobile"), relation: data.get("relation"), idProof: data.get("idProof"), collectionAgent: data.get("collectionAgent"), active: data.has("active"), scheme: line.scheme, book: line.book, qty: line.qty, joinDate: line.joinDate, endDate: line.endDate, opAmount: line.opAmount, opWeight: line.opWeight, opDate: line.opDate, schemeLines: existing?.schemeLines?.length ? existing.schemeLines : [line] });
}

function saveSchemeMember(addLine = false) {
  const record = readSchemeMemberForm(); if (!record) return;
  const formData = new FormData(document.querySelector("[data-scheme-member-form]"));
  const line = { scheme: formData.get("scheme"), book: formData.get("book"), qty: Number(formData.get("qty") || 1), joinDate: formData.get("joinDate"), endDate: formData.get("endDate"), opAmount: Number(formData.get("opAmount") || 0), opWeight: Number(formData.get("opWeight") || 0), opDate: formData.get("opDate"), agent: formData.get("agent") };
  if (line.endDate < line.joinDate) return toast("Scheme end date cannot be before joining date.");
  if (addLine) {
    const duplicate = record.schemeLines.some((item) => item.book === line.book);
    if (!duplicate) record.schemeLines.push(line);
  } else if (record.schemeLines.length) record.schemeLines[0] = line;
  else record.schemeLines = [line];
  if (sharedWorkspace) return saveSharedSchemeDirectory("member", record, selectedSchemeMemberId);
  const index = (state.schemes || []).findIndex((item) => item.memberId === record.memberId);
  if (index >= 0) state.schemes[index] = record; else state.schemes.push(record);
  selectedSchemeMemberId = record.memberId;
  state.audit.unshift(audit(`${index >= 0 ? "Updated" : "Created"} scheme member ${record.memberId}`)); saveState(); if (!addLine) selectedSchemeMemberId = ""; render(); toast(`Scheme member ${index >= 0 ? "updated" : "saved"}.`);
}

function deleteSchemeMember() {
  const record = (state.schemes || []).find((item) => item.memberId === selectedSchemeMemberId);
  if (sharedWorkspace) return record && promptSharedSchemeReversal("member", record.memberId, record.version);
  if (!record || !window.confirm(`Delete member ${record.memberId} - ${record.member}?`)) return;
  state.schemes = state.schemes.filter((item) => item.memberId !== record.memberId); selectedSchemeMemberId = state.schemes[0]?.memberId || "";
  state.audit.unshift(audit(`Deleted scheme member ${record.memberId}`)); saveState(); render(); toast("Scheme member deleted.");
}

function exportSchemeMembers() {
  const headings = ["Member ID", "Member Name", "Address", "Place", "City", "Area", "Mobile", "Nominee", "Relation Mobile", "Relation", "ID Proof", "Collection Agent", "Active", "Scheme", "Book No", "Qty", "Join Date", "End Date", "Opening Amount", "Opening Weight", "Opening Date", "Agent"];
  const rows = (state.schemes || []).flatMap((member) => (member.schemeLines || [member]).map((line) => [member.memberId, member.member, member.address, member.place, member.city, member.area, member.mobile, member.nomineeName, member.relationMobile, member.relation, member.idProof, member.collectionAgent, member.active ? "Yes" : "No", line.scheme, line.book, line.qty, line.joinDate, line.endDate, line.opAmount, line.opWeight, line.opDate, line.agent]));
  const csv = [headings, ...rows].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
  const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = "scheme-members.csv"; link.click(); URL.revokeObjectURL(link.href); toast("Scheme members exported.");
}

function emptySchemeMaster() {
  return normalizeSchemeMaster({ active: true, schemeHead: "Scheme Cash", schemeCash: "Cash in Hand" });
}

function schemeMasterScreen() {
  const records = state.schemeMasters || [];
  const query = schemeMasterSearch.trim().toLowerCase();
  const filtered = records.filter((item) => !query || `${item.schemeId} ${item.schemeName}`.toLowerCase().includes(query));
  const selected = records.find((item) => item.schemeId === selectedSchemeMasterId) || (selectedSchemeMasterId ? records[0] : null);
  const record = selected || emptySchemeMaster();
  const rows = filtered.map((item) => `
    <button type="button" class="scheme-master-row ${item.schemeId === selected?.schemeId ? "selected" : ""}" data-scheme-master-id="${escapeHtml(item.schemeId)}">
      <span>${escapeHtml(item.schemeId)}</span><span>${escapeHtml(item.schemeName)}</span><span>${numericValue(item.amount)}</span><span>${item.collectionDay}</span>
    </button>`).join("");
  return `
    ${moduleSwitcher("Scheme / Chitty", SCHEME_ITEMS, schemeView, "data-scheme-section")}
    <section class="panel scheme-master-window">
      <div class="classic-billing-toolbar scheme-master-toolbar" aria-label="Scheme Master actions">
        ${toolbarButton("New", "new-scheme-master")}
        ${toolbarButton("Update", "update-scheme-master")}
        ${toolbarButton("Refresh", "refresh-scheme-master")}
        ${toolbarButton("Delete", "delete-scheme-master")}
        ${toolbarButton("Close", "close-scheme-master")}
      </div>
      <div class="scheme-master-layout">
        <div class="scheme-master-list">
          <label class="scheme-master-search"><span>Quick Search</span><input type="search" data-scheme-master-search value="${escapeHtml(schemeMasterSearch)}" autocomplete="off" /></label>
          <div class="scheme-master-grid" role="table">
            <div class="scheme-master-grid-head" role="row"><span>SchemeID</span><span>SchemeName</span><span>SchemeAmount</span><span>collectionDay</span></div>
            <div class="scheme-master-grid-body">${rows || `<p class="soft-note">No matching schemes.</p>`}</div>
          </div>
        </div>
        <form class="scheme-master-form" data-scheme-master-form>
          <label><span>Scheme ID</span><input name="schemeId" value="${escapeHtml(record.schemeId)}" ${selected ? "readonly" : ""} required /></label>
          <label><span>Scheme Name</span><input name="schemeName" value="${escapeHtml(record.schemeName)}" required /></label>
          <label class="scheme-period"><span>Period</span><span><input name="periodFrom" type="date" value="${escapeHtml(record.periodFrom)}" required /><input name="periodTo" type="date" value="${escapeHtml(record.periodTo)}" required /></span></label>
          <label><span>Amount</span><input name="amount" type="number" min="0" step="0.001" value="${numericValue(record.amount)}" required /></label>
          <label><span>No of EMI</span><input name="noOfEmi" type="number" min="0" step="1" value="${record.noOfEmi}" required /></label>
          <label><span>EMI Amount</span><input name="emiAmount" type="number" min="0" step="0.001" value="${numericValue(record.emiAmount)}" required /></label>
          <label><span>Min EMI</span><input name="minEmi" type="number" min="0" step="0.001" value="${numericValue(record.minEmi)}" required /></label>
          <label><span>Max EMI</span><input name="maxEmi" type="number" min="0" step="0.001" value="${numericValue(record.maxEmi)}" required /></label>
          <label><span>Scheme Head</span><select name="schemeHead" required>${["Scheme Acc", "Scheme Cash"].map((value) => `<option ${value === record.schemeHead ? "selected" : ""}>${value}</option>`).join("")}</select></label>
          <label><span>Scheme Cash</span><select name="schemeCash" required>${["Cash in Hand", "Scheme Cash", "Canara Bank Edak", "Federal Bank Edak"].map((value) => `<option ${value === record.schemeCash ? "selected" : ""}>${value}</option>`).join("")}</select></label>
          <label class="scheme-collection-day"><span>Collection Day</span><input name="collectionDay" type="number" min="0" max="31" step="1" value="${record.collectionDay}" required /></label>
          <label class="scheme-check"><span>Scheme Status</span><span><input name="active" type="checkbox" ${record.active ? "checked" : ""} /> Active</span></label>
          <label class="scheme-check scheme-disable"><span></span><span><input name="disableAfterPeriod" type="checkbox" ${record.disableAfterPeriod ? "checked" : ""} /> Disable Collection after Scheme Period</span></label>
          <p class="scheme-master-note">Min &amp; Max Emi 0 Unlimited</p>
        </form>
      </div>
    </section>`;
}

function schemeMasterFromForm() {
  const form = document.querySelector("[data-scheme-master-form]");
  if (!form || !form.reportValidity()) return null;
  const data = new FormData(form);
  return normalizeSchemeMaster({
    schemeId: data.get("schemeId"), schemeName: data.get("schemeName"), periodFrom: data.get("periodFrom"), periodTo: data.get("periodTo"),
    amount: data.get("amount"), noOfEmi: data.get("noOfEmi"), emiAmount: data.get("emiAmount"), minEmi: data.get("minEmi"), maxEmi: data.get("maxEmi"),
    schemeHead: data.get("schemeHead"), schemeCash: data.get("schemeCash"), collectionDay: data.get("collectionDay"), active: data.has("active"), disableAfterPeriod: data.has("disableAfterPeriod")
  });
}

function saveSchemeMaster() {
  const record = schemeMasterFromForm();
  if (!record) return;
  if (!record.schemeId || !record.schemeName) return toast("Scheme ID and Scheme Name are required.");
  if (record.periodTo < record.periodFrom) return toast("Scheme end date cannot be before the start date.");
  if (sharedWorkspace) return saveSharedSchemeDirectory("master", record, selectedSchemeMasterId);
  state.schemeMasters ||= [];
  const index = state.schemeMasters.findIndex((item) => item.schemeId === selectedSchemeMasterId || item.schemeId === record.schemeId);
  if (index < 0 && state.schemeMasters.some((item) => item.schemeId === record.schemeId)) return toast("Scheme ID already exists.");
  if (index >= 0) state.schemeMasters[index] = record; else state.schemeMasters.push(record);
  selectedSchemeMasterId = record.schemeId;
  state.audit.unshift(audit(`${index >= 0 ? "Updated" : "Created"} scheme master ${record.schemeId}`));
  saveState(); selectedSchemeMasterId = ""; render(); toast(`Scheme ${record.schemeId} ${index >= 0 ? "updated" : "created"}.`);
}

function deleteSchemeMaster() {
  if (!selectedSchemeMasterId) return toast("Select a scheme to delete.");
  const record = (state.schemeMasters || []).find((item) => item.schemeId === selectedSchemeMasterId);
  if (sharedWorkspace) return record && promptSharedSchemeReversal("master", record.schemeId, record.version);
  if (!record || !window.confirm(`Delete scheme ${record.schemeId} - ${record.schemeName}?`)) return;
  state.schemeMasters = state.schemeMasters.filter((item) => item.schemeId !== record.schemeId);
  selectedSchemeMasterId = state.schemeMasters[0]?.schemeId || "";
  state.audit.unshift(audit(`Deleted scheme master ${record.schemeId}`));
  saveState(); render(); toast("Scheme deleted.");
}

