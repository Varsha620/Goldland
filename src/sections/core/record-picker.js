function openExistingPartyModal(recordId) {
  const party = state.parties.find((item) => item.id === recordId || item.customerCode === recordId);
  if (!party) {
    toast("Record not found.");
    return;
  }
  openPartyModal(party.type, party.id);
}

function deleteManagementRecord(kind, recordId) {
  if (sharedWorkspace && (sharedBusy || !sharedMasterSnapshot)) return;
  const names = {
    party: "master party",
    employee: "employee",
    itemMaster: "item master",
    accountMaster: "account master"
  };
  if (!window.confirm(`Delete this ${names[kind]} record?`)) return;
  if (kind === "party") state.parties = state.parties.filter((party) => party.id !== recordId && party.customerCode !== recordId);
  if (kind === "employee") state.staffs = state.staffs.filter((staff) => staff.staffId !== recordId && staff.employeeId !== recordId);
  if (kind === "itemMaster") state.itemMasters = state.itemMasters.filter((item) => item.itemId !== recordId);
  if (kind === "accountMaster") state.accountMasters = state.accountMasters.filter((account) => account.accountId !== recordId);
  state.audit.unshift(audit(`Deleted ${names[kind]} ${recordId}`));
  if (sharedWorkspace) return commitSharedMasters("Shared record deleted.");
  saveState();
  render();
  toast("Record deleted.");
}

function deleteCategoryRecord(key, recordId) {
  if (sharedWorkspace && (sharedBusy || !sharedMasterSnapshot)) return;
  if (!window.confirm("Delete this item category record?")) return;
  state.itemCategories[key] = (state.itemCategories[key] || []).filter((item) => item.id !== recordId);
  state.audit.unshift(audit(`Deleted ${key} category ${recordId}`));
  if (sharedWorkspace) return commitSharedMasters("Shared category deleted.");
  saveState();
  render();
  toast("Category record deleted.");
}

function openMiscModal(key) {
  openModal(
    `Add New ${miscellaneousTitle(key)}`,
    "Create a miscellaneous master value used in connected dropdowns.",
    `<input type="hidden" name="key" value="${key}" /><input type="hidden" name="recordId" value="" />${miscFormBody(key, {})}`,
    `Save ${miscellaneousTitle(key)}`,
    "miscellaneous"
  );
}

function deleteMiscRecord(key, recordId) {
  if (sharedWorkspace && (sharedBusy || !sharedMasterSnapshot)) return;
  if (!window.confirm("Delete this miscellaneous record?")) return;
  state.miscellaneous[key] = (state.miscellaneous[key] || []).filter((item) => miscRecordId(item) !== recordId);
  state.audit.unshift(audit(`Deleted ${miscellaneousTitle(key)} ${recordId}`));
  if (sharedWorkspace) return commitSharedMasters("Shared master value deleted.");
  saveState();
  render();
  toast("Miscellaneous record deleted.");
}

function workConfig(key) {
  const configs = {
    smith: { workflow: "Smith", actions: ["Issue", "Return", "Cash for Weight Smith", "Ledger", "Reconciliation"] },
    jeweller: { workflow: "Jeweller", actions: ["Jeweller Transfer", "Cash for Weight Jeweller", "Ledger", "Ledger Detailed", "Reconciliation"] },
    refiner: { workflow: "Refiner", actions: ["Issue", "Return", "Final Return", "Melting Issue", "Melting Return"] },
    polishing: { workflow: "Polishing", actions: ["Issue", "Return"] },
    sample: { workflow: "Sample", actions: ["Issue", "Return"] },
    service: { workflow: "Service / Job", actions: ["New Service / Job", "Close Service / Job"] },
    transfer: { workflow: "Transfers", actions: ["Smith Transfer", "Jeweller Transfer", "Item Transfer"] },
    adjustment: { workflow: "Stock Adjustment", actions: ["Addition", "Deduction", "Reconciliation"] }
  };
  return configs[key] || configs.adjustment;
}

function openExistingRecordPicker(filter = "current") {
  existingRecordPickerItems = existingRecordsForCurrentScreen(filter);
  if (!existingRecordPickerItems.length) {
    toast("No existing records found for this screen.");
    return;
  }
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop record-picker-backdrop">
      <section class="modal record-picker-modal">
        <div class="modal-titlebar">
          <div>
            <p class="eyebrow">Existing records</p>
            <h2>Select Record To Edit</h2>
            <p>Search customer, phone, bill number, entry number, or party name.</p>
          </div>
          <button type="button" class="icon-close" data-action="close-modal">x</button>
        </div>
        <div class="form-grid">
          <section class="form-section wide">
            <label class="search-field"><span>Search</span><input data-record-picker-search placeholder="Customer / phone / bill no" autofocus /></label>
            <div data-record-picker-results>${existingRecordPickerTable(existingRecordPickerItems)}</div>
          </section>
        </div>
        <footer>
          <button type="button" class="secondary" data-action="close-modal">Cancel</button>
        </footer>
      </section>
    </div>
  `);
  const modal = document.querySelector(".record-picker-modal");
  modal.querySelectorAll("[data-action='close-modal']").forEach((button) => button.addEventListener("click", closeModal));
  modal.querySelector("[data-record-picker-search]")?.addEventListener("input", (event) => {
    const query = String(event.target.value || "").trim().toLowerCase();
    const filtered = existingRecordPickerItems.filter((item) => item.searchText.includes(query));
    modal.querySelector("[data-record-picker-results]").innerHTML = existingRecordPickerTable(filtered);
    bindRecordPickerRows(modal);
  });
  bindRecordPickerRows(modal);
}

function bindRecordPickerRows(scope = document) {
  scope.querySelectorAll("[data-load-existing-record]").forEach((button) => {
    button.addEventListener("click", () => loadExistingRecord(button.dataset.loadExistingRecord));
  });
}

function existingRecordPickerTable(items) {
  const rows = items.map((item) => [
    `<button type="button" class="text-button" data-load-existing-record="${item.key}">Load</button>`,
    item.type,
    item.entryNo || "-",
    item.billNo || item.invoiceNo || "-",
    item.date || "-",
    item.party || "-",
    item.phone || "-",
    money(item.total || 0)
  ]);
  return rows.length
    ? table(["", "Screen", "Entry No", "Bill / Invoice", "Date", "Customer / Party", "Phone", "Total"], rows)
    : `<p class="soft-note">No matching records.</p>`;
}

function existingRecordsForCurrentScreen(filter = "current") {
  const records = [];
  const add = (type, storage, record, options = {}) => {
    if (!record) return;
    const key = `${storage}:${record.id || record.entryNo || records.length}`;
    const party = record.customer || record.partyName || record.supplierSmith || record.staffName || "";
    const phone = record.phone || record.customerMobile || "";
    const entryNo = record.entryNo || record.returnEntryNo || record.refNo || "";
    const billNo = record.billNo || record.invoiceNo || record.refNo || "";
    const total = record.invoiceTotal || record.amount || record.total || record.totals?.invoiceTotal || sumLines(record.sections?.sales || record.lines || record.ornamentLines || []);
    records.push({
      key,
      storage,
      id: record.id,
      type,
      entryNo,
      billNo,
      invoiceNo: record.invoiceNo || "",
      date: record.date || record.invoiceDate || "",
      party,
      phone,
      total,
      view: options.view,
      searchText: [type, entryNo, billNo, record.invoiceNo, record.date, party, phone, record.customerId, record.customerCode].filter(Boolean).join(" ").toLowerCase()
    });
  };

  if (filter === "sales-only") {
    const bills = sharedWorkspace ? sharedReturnSources : state.bills || [];
    bills.filter((bill) => !String(bill.type || "").toLowerCase().includes("purchase")).forEach((bill) => add("Sales Invoice", "bills", bill,
      { view: sharedWorkspace ? "shared-return-source" : "Sales Invoice" }));
    return records;
  }

  const operationalKind=currentOperationalKind();
  if(operationalKind){const config=operationalConfig(operationalKind);(state[config.collection]||[]).forEach(record=>{const totals=config.totals(record);add(config.workflow,config.collection,{...record,date:record.date||record.openingDate,partyName:operationalPartyName(record),total:totals.netTotal??totals.totalAmount??totals.total??totals.amount??totals.approxAmount??0},{view:operationalKind});});return records;}
  if (active === "Sales") {
    if (salesView === "Sales Order") (state.salesOrders || []).forEach((order) => add("Sales Order", "salesOrders", order, { view: "Sales Order" }));
    else if (salesView === "DMD Return/DMD OP") (state.dmdReturns || []).forEach((bill) => add("DMD Return/DMD OP", "dmdReturns", bill, { view: salesView }));
    else if (salesView === "DMD Sales WholeSales") (state.dmdWholesales || []).forEach((bill) => add("DMD Sales WholeSales", "dmdWholesales", bill, { view: salesView }));
    else (state.bills || []).filter((bill) => salesView === "Sales Return" ? bill.sections?.return?.length : !String(bill.type || "").toLowerCase().includes("purchase")).forEach((bill) => add(salesView, "bills", bill, { view: salesView }));
  } else if (active === "Purchase") {
    if (purchaseView === "Direct Purchase") (state.directPurchases || []).forEach((bill) => add("Direct Purchase", "directPurchases", bill, { view: purchaseView }));
    else if (purchaseView === "Direct Purchase Return") (state.directPurchaseReturns || []).forEach((bill) => add("Direct Purchase Return", "directPurchaseReturns", bill, { view: purchaseView }));
    else if (purchaseView === "Diamond Purchase") (state.diamondPurchases || []).forEach((bill) => add("Diamond Purchase", "diamondPurchases", bill, { view: purchaseView }));
    else if (purchaseView === "Diamond Purchase Return") (state.diamondPurchaseReturns || []).forEach((bill) => add("Diamond Purchase Return", "diamondPurchaseReturns", bill, { view: purchaseView }));
    else if (purchaseView === "DMD Stone Purchase") (state.dmdStonePurchases || []).forEach((bill) => add("DMD Stone Purchase", "dmdStonePurchases", bill, { view: purchaseView }));
    else (state.bills || []).filter((bill) => String(bill.type || "").toLowerCase().includes("purchase")).forEach((bill) => add(purchaseView, "bills", bill, { view: purchaseView }));
  } else if (active === "Work Orders" && workOrderView === "Complimentary Item") {
    if (complimentaryView === "Complimentary Item Issue") {
      (state.complimentaryIssues || []).forEach((record) => add("Complimentary Issue", "complimentaryIssues", record, { view: complimentaryView }));
    } else {
      (state.complimentaryPurchases || []).forEach((record) => add("Complimentary Purchase", "complimentaryPurchases", record, { view: complimentaryView }));
    }
  }
  return records;
}

function loadExistingRecord(key) {
  const item = existingRecordPickerItems.find((record) => record.key === key);
  if (!item) return;
  if (sharedWorkspace && item.view === "shared-return-source") {
    return pickSharedReturnSource(item.id);
  }
  const list = state[item.storage];
  const index = (list || []).findIndex((record) => record.id === item.id || record.entryNo === item.entryNo || record.billNo === item.billNo);
  if (index < 0) {
    toast("Record not found.");
    return;
  }
  const [record] = list.splice(index, 1);
  list.unshift(record);
  if (sharedWorkspace && active === "Purchase" && purchaseView === "Purchase Invoice" && record.type === "Purchase Invoice") {
    sharedPurchaseDraft = record;
    if (record.saved && !record.reversal) {
      sharedPurchaseDraft = { ...structuredClone(record), id: crypto.randomUUID(), saved: false, sharedEditOf: record.id };
      state.bills.unshift(sharedPurchaseDraft);
    }
  }
  if (sharedWorkspace && active === "Sales" && salesView === "Sales Invoice" && item.storage === "bills" &&
      record.type === "Sale" && record.saved && !record.sharedReversal && record.sections.sales.length &&
      (sharedStaff?.role === "admin" || sharedStaff?.username === record.sharedPostedBy)) {
    const draft = structuredClone(record);
    draft.sharedEditOf = record.id;
    draft.id = crypto.randomUUID();
    draft.saved = false;
    state.bills.unshift(draft);
  }
  const operationalKind=currentOperationalKind();
  if(operationalKind&&operationalConfig(operationalKind).collection===item.storage){const config=operationalConfig(operationalKind);config.set(config.normalize(structuredClone(record)));closeModal();render();toast('Saved entry loaded.');return;}
  if (item.storage === "salesOrders") {
    active = "Sales";
    expandedNavGroups.add("Sales");
    salesView = "Sales Order";
  } else if (item.storage === "dmdReturns") {
    active = "Sales";
    expandedNavGroups.add("Sales");
    salesView = "DMD Return/DMD OP";
  } else if (item.storage === "dmdWholesales") {
    active = "Sales";
    expandedNavGroups.add("Sales");
    salesView = "DMD Sales WholeSales";
  } else if (item.storage === "complimentaryPurchases") {
    complimentaryPurchaseDraft = normalizeComplimentaryPurchase(structuredClone(record));
    complimentaryPurchaseSelectedRow = 0;
    active = "Work Orders";
    workOrderView = "Complimentary Item";
    complimentaryView = "Complimentary Item Purchase";
  } else if (item.storage === "complimentaryIssues") {
    complimentaryIssueDraft = normalizeComplimentaryIssue(structuredClone(record));
    complimentaryIssueSelectedRow = 0;
    active = "Work Orders";
    workOrderView = "Complimentary Item";
    complimentaryView = "Complimentary Item Issue";
  } else if (item.storage === "bills") {
    if (String(record.type || "").toLowerCase().includes("purchase")) {
      active = "Purchase";
      expandedNavGroups.add("Purchase");
      purchaseView = item.view || "Purchase Invoice";
    } else {
      active = "Sales";
      expandedNavGroups.add("Sales");
      salesView = item.view || "Sales Invoice";
    }
  } else {
    active = "Purchase";
    expandedNavGroups.add("Purchase");
    purchaseView = item.view || purchaseView;
  }
  closeModal();
  render();
  toast(`Loaded ${item.entryNo || item.billNo || item.type} for editing.`);
}

