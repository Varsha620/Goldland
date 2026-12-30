function setupComplimentaryScreens() {
  document.querySelectorAll("[data-complimentary-purchase-field]").forEach((field) => {
    const update = () => updateComplimentaryPurchaseField(field.dataset.complimentaryPurchaseField, field.value);
    field.addEventListener("input", () => {
      update();
      refreshComplimentaryPurchaseOutputs();
    });
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
  document.querySelectorAll("[data-complimentary-purchase-line-field]").forEach((field) => {
    const update = () => updateComplimentaryPurchaseLine(Number(field.dataset.index), field.dataset.complimentaryPurchaseLineField, field.value);
    field.addEventListener("input", () => {
      update();
      refreshComplimentaryPurchaseOutputs();
    });
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addComplimentaryPurchaseRow(Number(field.dataset.index) + 1);
      }
    });
  });
  document.querySelectorAll("[data-complimentary-purchase-row]").forEach((row) => {
    row.addEventListener("click", () => {
      complimentaryPurchaseSelectedRow = Number(row.dataset.complimentaryPurchaseRow);
      document.querySelectorAll("[data-complimentary-purchase-row]").forEach((item) => item.classList.toggle("selected", item === row));
    });
  });
  document.querySelectorAll("[data-complimentary-issue-field]").forEach((field) => {
    const update = () => updateComplimentaryIssueField(field.dataset.complimentaryIssueField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
  document.querySelectorAll("[data-complimentary-issue-line-field]").forEach((field) => {
    const update = () => updateComplimentaryIssueLine(Number(field.dataset.index), field.dataset.complimentaryIssueLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addComplimentaryIssueRow(Number(field.dataset.index) + 1);
      }
    });
  });
  document.querySelectorAll("[data-complimentary-issue-row]").forEach((row) => {
    row.addEventListener("click", () => {
      complimentaryIssueSelectedRow = Number(row.dataset.complimentaryIssueRow);
      document.querySelectorAll("[data-complimentary-issue-row]").forEach((item) => item.classList.toggle("selected", item === row));
    });
  });
}

function openComplimentaryPurchase() {
  active = "Work Orders";
  workOrderView = "Complimentary Item";
  complimentaryView = "Complimentary Item Purchase";
  if (sharedWorkspace) return renderScreen();
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft || defaultComplimentaryPurchase());
  render();
}

function openComplimentaryIssue() {
  active = "Work Orders";
  workOrderView = "Complimentary Item";
  complimentaryView = "Complimentary Item Issue";
  if (sharedWorkspace) return renderScreen();
  complimentaryIssueDraft = normalizeComplimentaryIssue(complimentaryIssueDraft || defaultComplimentaryIssue());
  render();
}

function loadComplimentaryPurchase(recordId) {
  const record = (state.complimentaryPurchases || []).find((item) => item.id === recordId);
  if (!record) {
    toast("Purchase entry not found.");
    return;
  }
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(structuredClone(record));
  complimentaryPurchaseSelectedRow = 0;
  complimentaryView = "Complimentary Item Purchase";
  active = "Work Orders";
  workOrderView = "Complimentary Item";
  render();
  toast(`Loaded purchase ${record.entryNo}.`);
}

function loadComplimentaryIssue(recordId) {
  const record = (state.complimentaryIssues || []).find((item) => item.id === recordId);
  if (!record) {
    toast("Issue entry not found.");
    return;
  }
  complimentaryIssueDraft = normalizeComplimentaryIssue(structuredClone(record));
  complimentaryIssueSelectedRow = 0;
  complimentaryView = "Complimentary Item Issue";
  active = "Work Orders";
  workOrderView = "Complimentary Item";
  render();
  toast(`Loaded issue ${record.entryNo}.`);
}

function updateComplimentaryPurchaseField(field, value) {
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft || defaultComplimentaryPurchase());
  if (["addition", "discount"].includes(field)) complimentaryPurchaseDraft[field] = Number(value || 0);
  else complimentaryPurchaseDraft[field] = value;
  if (field === "partyName") {
    const party = supplierPartyByName(value);
    complimentaryPurchaseDraft.partyId = party?.customerCode || complimentaryPurchaseDraft.partyId || "";
    complimentaryPurchaseDraft.address = party?.address || complimentaryPurchaseDraft.address || "";
  }
  if (field === "partyId") {
    const party = supplierPartyByCode(value);
    if (party) {
      complimentaryPurchaseDraft.partyName = party.name;
      complimentaryPurchaseDraft.address = party.address || "";
    }
  }
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft);
}

function updateComplimentaryPurchaseLine(index, field, value) {
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft || defaultComplimentaryPurchase());
  const line = { ...(complimentaryPurchaseDraft.lines[index] || defaultComplimentaryPurchaseLine()) };
  line[field] = ["quantity", "foc", "price"].includes(field) ? Number(value || 0) : value;
  const catalogItem = complimentaryItemCatalog().find((item) => item.itemName === line.itemName || item.itemId === line.itemId);
  if (catalogItem && ["itemName", "itemId"].includes(field)) {
    line.itemId = catalogItem.itemId || line.itemId;
    line.itemName = catalogItem.itemName || line.itemName;
    line.unit = catalogItem.unit || line.unit;
  }
  complimentaryPurchaseDraft.lines[index] = normalizeComplimentaryPurchaseLine(line);
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft);
}

function updateComplimentaryIssueField(field, value) {
  complimentaryIssueDraft = normalizeComplimentaryIssue(complimentaryIssueDraft || defaultComplimentaryIssue());
  complimentaryIssueDraft[field] = value;
  if (field === "invoiceNo") {
    const bill = (state.bills || []).find((item) => item.billNo === value || item.id === value || item.entryNo === value);
    if (bill && !complimentaryIssueDraft.remarks) {
      complimentaryIssueDraft.remarks = bill.customer ? `Linked to ${bill.customer}` : complimentaryIssueDraft.remarks;
    }
  }
  complimentaryIssueDraft = normalizeComplimentaryIssue(complimentaryIssueDraft);
}

function updateComplimentaryIssueLine(index, field, value) {
  complimentaryIssueDraft = normalizeComplimentaryIssue(complimentaryIssueDraft || defaultComplimentaryIssue());
  const line = { ...(complimentaryIssueDraft.lines[index] || defaultComplimentaryIssueLine()) };
  line[field] = field === "quantity" ? Number(value || 0) : value;
  const catalogItem = complimentaryItemCatalog().find((item) => item.itemName === line.itemName || item.itemId === line.itemId);
  if (catalogItem && ["itemName", "itemId"].includes(field)) {
    line.itemId = catalogItem.itemId || line.itemId;
    line.itemName = catalogItem.itemName || line.itemName;
    line.unit = catalogItem.unit || line.unit;
  }
  complimentaryIssueDraft.lines[index] = normalizeComplimentaryIssueLine(line);
  complimentaryIssueDraft = normalizeComplimentaryIssue(complimentaryIssueDraft);
}

function refreshComplimentaryPurchaseOutputs() {
  if (!complimentaryPurchaseDraft) return;
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft);
  const financials = complimentaryPurchaseFinancials(complimentaryPurchaseDraft);
  document.querySelector("[data-comp-purchase-output='billAmount']")?.replaceChildren(document.createTextNode(moneyValue(financials.billAmount)));
  document.querySelector("[data-comp-purchase-output='invoiceTotal']")?.replaceChildren(document.createTextNode(moneyValue(financials.invoiceTotal)));
  complimentaryPurchaseDraft.lines.forEach((line, index) => {
    document.querySelector(`[data-comp-purchase-row-total="${index}"]`)?.replaceChildren(document.createTextNode(moneyValue(normalizeComplimentaryPurchaseLine(line).total)));
  });
}

function addComplimentaryPurchaseRow(insertAt) {
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft || defaultComplimentaryPurchase());
  const next = defaultComplimentaryPurchaseLine();
  if (Number.isFinite(insertAt)) complimentaryPurchaseDraft.lines.splice(Math.max(0, insertAt), 0, next);
  else complimentaryPurchaseDraft.lines.push(next);
  render();
}

function addComplimentaryIssueRow(insertAt) {
  complimentaryIssueDraft = normalizeComplimentaryIssue(complimentaryIssueDraft || defaultComplimentaryIssue());
  const next = defaultComplimentaryIssueLine();
  if (Number.isFinite(insertAt)) complimentaryIssueDraft.lines.splice(Math.max(0, insertAt), 0, next);
  else complimentaryIssueDraft.lines.push(next);
  render();
}

function deleteComplimentaryPurchaseRow(index) {
  complimentaryPurchaseDraft = normalizeComplimentaryPurchase(complimentaryPurchaseDraft || defaultComplimentaryPurchase());
  const fallback = complimentaryPurchaseSelectedRow;
  const rowIndex = Number.isFinite(Number(index)) ? Number(index) : fallback;
  complimentaryPurchaseDraft.lines = complimentaryPurchaseDraft.lines.filter((_, itemIndex) => itemIndex !== rowIndex);
  if (!complimentaryPurchaseDraft.lines.length) complimentaryPurchaseDraft.lines = [defaultComplimentaryPurchaseLine()];
  complimentaryPurchaseSelectedRow = Math.min(complimentaryPurchaseSelectedRow, complimentaryPurchaseDraft.lines.length - 1);
  render();
}

function deleteComplimentaryIssueRow(index) {
  complimentaryIssueDraft = normalizeComplimentaryIssue(complimentaryIssueDraft || defaultComplimentaryIssue());
  const fallback = complimentaryIssueSelectedRow;
  const rowIndex = Number.isFinite(Number(index)) ? Number(index) : fallback;
  complimentaryIssueDraft.lines = complimentaryIssueDraft.lines.filter((_, itemIndex) => itemIndex !== rowIndex);
  if (!complimentaryIssueDraft.lines.length) complimentaryIssueDraft.lines = [defaultComplimentaryIssueLine()];
  complimentaryIssueSelectedRow = Math.min(complimentaryIssueSelectedRow, complimentaryIssueDraft.lines.length - 1);
  render();
}

function saveComplimentaryPurchase() { return saveComplimentaryDocument('purchase'); }

function saveComplimentaryIssue() { return saveComplimentaryDocument('issue'); }

function deleteComplimentaryPurchase() { return removeComplimentaryDocument('purchase'); }

function deleteComplimentaryIssue() { return removeComplimentaryDocument('issue'); }

