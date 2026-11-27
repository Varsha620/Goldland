function setupBillwiseScreens() {
  document.querySelectorAll("[data-billwise-field]").forEach((field) => {
    const update = () => updateBillwiseField(field.dataset.billwiseType, field.dataset.billwiseField, field.type === "radio" ? field.value : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      if (field.type === "radio" && !field.checked) return;
      update();
      render();
    });
  });

  document.querySelectorAll("[data-billwise-line-field]").forEach((field) => {
    const update = () => updateBillwiseLine(field.dataset.billwiseType, Number(field.dataset.billwiseLine), field.dataset.billwiseLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addBillwiseRow(field.dataset.billwiseType);
      }
    });
  });
}

function setupBankTransactionScreens() {
  document.querySelectorAll("[data-bank-field]").forEach((field) => {
    const update = () => updateBankTransactionField(field.dataset.bankType, field.dataset.bankField, field.type === "checkbox" ? field.checked : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });

  document.querySelectorAll("[data-bank-entry-field]").forEach((field) => {
    const update = () => updateBankTransactionEntry(field.dataset.bankType, field.dataset.bankEntryField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addBankTransactionLine(field.dataset.bankType);
      }
    });
  });

  document.querySelectorAll("[data-bank-line-field]").forEach((field) => {
    const update = () => updateBankTransactionLine(field.dataset.bankType, Number(field.dataset.bankLine), field.dataset.bankLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
}

function updateBankTransactionField(type, field, value) {
  const draft = bankTransactionDraft(type);
  if (["showAllAccount", "noPrint", "rateFixed"].includes(field)) draft[field] = Boolean(value);
  else draft[field] = value;
}

function updateBankTransactionEntry(type, field, value) {
  const draft = bankTransactionDraft(type);
  const entry = normalizeBankTransactionLine(draft.entry || defaultBankTransactionLine());
  entry[field] = field === "amount" ? Number(value || 0) : value;
  if (field === "accountHead") {
    const match = bankAccountHeadOptions().find((account) => account.name === value);
    if (match && !entry.headId) entry.headId = match.id;
  }
  draft.entry = entry;
}

function updateBankTransactionLine(type, index, field, value) {
  const draft = bankTransactionDraft(type);
  const line = normalizeBankTransactionLine(draft.lines[index] || defaultBankTransactionLine());
  line[field] = field === "amount" ? Number(value || 0) : value;
  if (field === "accountHead") {
    const match = bankAccountHeadOptions().find((account) => account.name === value);
    if (match && !line.headId) line.headId = match.id;
  }
  draft.lines[index] = normalizeBankTransactionLine(line);
  draft.totalAmount = bankTransactionFinancials(draft).totalAmount;
}

function addBankTransactionLine(type) {
  const draft = bankTransactionDraft(type);
  const line = normalizeBankTransactionLine(draft.entry || defaultBankTransactionLine());
  if (!line.headId && !line.accountHead && !line.amount) {
    toast("Enter an account head or amount before adding.");
    return;
  }
  draft.lines.push(line);
  draft.entry = defaultBankTransactionLine();
  draft.totalAmount = bankTransactionFinancials(draft).totalAmount;
  render();
}

function deleteBankTransactionLine(type, index) {
  const draft = bankTransactionDraft(type);
  draft.lines = (draft.lines || []).filter((_, rowIndex) => rowIndex !== Number(index));
  draft.totalAmount = bankTransactionFinancials(draft).totalAmount;
  render();
}

function resetBankTransactionAction(type) {
  bankTransactionDrafts[type] = defaultBankTransaction(type);
  accountView = bankTransactionView(type);
  active = "Accounts";
  render();
}

function refreshBankTransactionAction(type) {
  bankTransactionDrafts[type] = normalizeBankTransaction(state[bankTransactionStorageKey(type)]?.[0] || defaultBankTransaction(type), type);
  accountView = bankTransactionView(type);
  active = "Accounts";
  render();
}

function saveBankTransactionAction(type) {
  const key = bankTransactionStorageKey(type);
  const draft = normalizeBankTransaction(bankTransactionDraft(type), type);
  state[key] = [draft, ...(state[key] || []).filter((record) => record.id !== draft.id)];
  bankTransactionDrafts[type] = draft;
  state.audit.unshift(audit(`Saved ${bankTransactionTitle(type)} ${draft.voucherNo || draft.refNo || ""}`.trim()));
  saveState();
  bankTransactionDrafts[type] = defaultBankTransaction(type);
  render();
  toast(`${bankTransactionTitle(type)} saved.`);
}

function deleteBankTransactionAction(type) {
  const key = bankTransactionStorageKey(type);
  const draft = bankTransactionDraft(type);
  state[key] = (state[key] || []).filter((record) => record.id !== draft.id);
  bankTransactionDrafts[type] = defaultBankTransaction(type);
  state.audit.unshift(audit(`Deleted ${bankTransactionTitle(type)} entry`));
  saveState();
  render();
  toast(`${bankTransactionTitle(type)} deleted.`);
}

function printBankTransactionAction(type) {
  state.audit.unshift(audit(`Printed ${bankTransactionTitle(type)}`));
  saveState();
  window.print();
}

function setupPdcScreens() {
  document.querySelectorAll("[data-pdc-section]").forEach((button) => {
    button.addEventListener("click", () => {
      pdcView = button.dataset.pdcSection;
      accountView = "PDC Transactions";
      active = "Accounts";
      render();
    });
  });

  document.querySelectorAll("[data-pdc-field]").forEach((field) => {
    const update = () => updatePdcField(field.dataset.pdcType, field.dataset.pdcField, field.type === "checkbox" ? field.checked : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });

  document.querySelectorAll("[data-pdc-entry-field]").forEach((field) => {
    const update = () => updatePdcEntry(field.dataset.pdcType, field.dataset.pdcEntryField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addPdcLine(field.dataset.pdcType);
      }
    });
  });

  document.querySelectorAll("[data-pdc-line-field]").forEach((field) => {
    const update = () => updatePdcLine(field.dataset.pdcType, Number(field.dataset.pdcLine), field.dataset.pdcLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
}

function updatePdcField(type, field, value) {
  const draft = pdcDraft(type);
  if (["chequeAmount", "receivedTotal"].includes(field)) draft[field] = Number(value || 0);
  else draft[field] = value;
  if (field === "bankName") draft.bankAccount = value;
  if (field === "bankAccount") draft.bankName = value;
  if (field === "preparedBy") draft.preparedByCode = pdcStaffCode(value);
  if (field === "receivedBy" && ["receipt", "issue", "pdcRequest"].includes(type)) draft.receivedByCode = pdcStaffCode(value);
  if (field === "partyName" && ["receipt", "issue", "pdcRequest"].includes(type)) {
    const party = (state.parties || []).find((item) => item.name === value);
    draft.partyCode = party?.customerCode || party?.customerId || draft.partyCode || "";
  }
  if (type === "request" && field === "bouncedChequeId") applyPdcBounceToRequest(draft);
  draft.totalAmount = pdcFinancials(draft, type).totalAmount;
}

function updatePdcEntry(type, field, value) {
  const draft = pdcDraft(type);
  const entry = type === "bounce"
    ? normalizePdcBounceLine(draft.entry || defaultPdcBounceLine())
    : ["receipt", "issue", "pdcRequest"].includes(type)
      ? normalizePdcReceiptLine(draft.entry || defaultPdcReceiptLine())
      : normalizePdcSubmissionLine(draft.entry || defaultPdcSubmissionLine());
  if (["amount", "serviceChargeBank", "serviceChargeParty", "billAmount", "paid", "received"].includes(field)) entry[field] = Number(value || 0);
  else entry[field] = value;
  draft.entry = ["receipt", "issue", "pdcRequest"].includes(type) ? normalizePdcReceiptLine(entry) : entry;
}

function updatePdcLine(type, index, field, value) {
  const draft = pdcDraft(type);
  const normalizer = type === "bounce" ? normalizePdcBounceLine : ["receipt", "issue", "pdcRequest"].includes(type) ? normalizePdcReceiptLine : normalizePdcSubmissionLine;
  const fallback = type === "bounce" ? defaultPdcBounceLine : ["receipt", "issue", "pdcRequest"].includes(type) ? defaultPdcReceiptLine : defaultPdcSubmissionLine;
  const line = normalizer(draft.lines[index] || fallback());
  if (["amount", "serviceChargeBank", "serviceChargeParty", "billAmount", "paid", "received"].includes(field)) line[field] = Number(value || 0);
  else line[field] = value;
  draft.lines[index] = normalizer(line);
  draft.totalAmount = pdcFinancials(draft, type).totalAmount;
}

function addPdcLine(type) {
  const draft = pdcDraft(type);
  const line = type === "bounce"
    ? normalizePdcBounceLine(draft.entry || defaultPdcBounceLine())
    : ["receipt", "issue", "pdcRequest"].includes(type)
      ? normalizePdcReceiptLine(draft.entry || defaultPdcReceiptLine())
      : normalizePdcSubmissionLine(draft.entry || defaultPdcSubmissionLine());
  if (["receipt", "issue", "pdcRequest"].includes(type) ? (!line.invoiceNo && !line.received && !line.billAmount) : (!line.chequeNo && !line.partyName && !line.amount)) {
    toast(["receipt", "issue", "pdcRequest"].includes(type) ? "Enter invoice allocation details before adding." : "Enter cheque details before adding.");
    return;
  }
  draft.lines.push(line);
  draft.entry = type === "bounce" ? defaultPdcBounceLine() : ["receipt", "issue", "pdcRequest"].includes(type) ? defaultPdcReceiptLine() : defaultPdcSubmissionLine();
  draft.totalAmount = pdcFinancials(draft, type).totalAmount;
  render();
}

function deletePdcLine(type, index) {
  const draft = pdcDraft(type);
  draft.lines = (draft.lines || []).filter((_, rowIndex) => rowIndex !== Number(index));
  draft.totalAmount = pdcFinancials(draft, type).totalAmount;
  render();
}

function resetPdcAction(type) {
  pdcDrafts[type] = defaultPdcRecord(type);
  pdcView = pdcViewFromType(type);
  accountView = "PDC Transactions";
  active = "Accounts";
  render();
}

function refreshPdcAction(type) {
  pdcDrafts[type] = normalizePdcRecord(state[pdcStorageKey(type)]?.[0] || defaultPdcRecord(type), type);
  pdcView = pdcViewFromType(type);
  accountView = "PDC Transactions";
  active = "Accounts";
  render();
}

function savePdcAction(type) {
  const key = pdcStorageKey(type);
  const draft = normalizePdcRecord(pdcDraft(type), type);
  state[key] = [draft, ...(state[key] || []).filter((record) => record.id !== draft.id)];
  pdcDrafts[type] = draft;
  state.audit.unshift(audit(`Saved ${pdcTitle(type)} ${draft.entryNo || draft.refNo || ""}`.trim()));
  saveState();
  pdcDrafts[type] = defaultPdcRecord(type);
  render();
  toast(`${pdcTitle(type)} saved.`);
}

function deletePdcAction(type) {
  const key = pdcStorageKey(type);
  const draft = pdcDraft(type);
  state[key] = (state[key] || []).filter((record) => record.id !== draft.id);
  pdcDrafts[type] = defaultPdcRecord(type);
  state.audit.unshift(audit(`Deleted ${pdcTitle(type)} entry`));
  saveState();
  render();
  toast(`${pdcTitle(type)} deleted.`);
}

function printPdcAction(type) {
  state.audit.unshift(audit(`Printed ${pdcTitle(type)}`));
  saveState();
  window.print();
}

function loadPdcReceipt(recordId) {
  const record = (state.pdcReceipts || []).find((item) => item.id === recordId);
  if (!record) {
    toast("PDC receipt not found.");
    return;
  }
  pdcDrafts.receipt = normalizePdcRecord(record, "receipt");
  pdcView = "PDC Receipt";
  accountView = "PDC Transactions";
  active = "Accounts";
  render();
}

function searchPdcReceiptAction() {
  const latest = state.pdcReceipts?.[0];
  if (!latest) {
    toast("No saved PDC receipts to search.");
    return;
  }
  loadPdcReceipt(latest.id);
  toast("Loaded latest PDC receipt.");
}

function setupJournalVoucherScreen() {
  document.querySelectorAll("[data-journal-field]").forEach((field) => {
    const update = () => updateJournalVoucherField(field.dataset.journalField, field.type === "checkbox" ? field.checked : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });

  document.querySelectorAll("[data-journal-entry-field]").forEach((field) => {
    const update = () => updateJournalVoucherEntry(field.dataset.journalEntryField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addJournalVoucherLine();
      }
    });
  });

  document.querySelectorAll("[data-journal-line-field]").forEach((field) => {
    const update = () => updateJournalVoucherLine(Number(field.dataset.journalLine), field.dataset.journalLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
}

function updateJournalVoucherField(field, value) {
  const draft = journalVoucherDraftRecord();
  if (["rateFixed", "ignoreReverseAccount"].includes(field)) draft[field] = Boolean(value);
  else draft[field] = value;
  Object.assign(draft, journalVoucherFinancials(draft));
}

function updateJournalVoucherEntry(field, value) {
  const draft = journalVoucherDraftRecord();
  const entry = normalizeJournalVoucherLine(draft.entry || defaultJournalVoucherLine());
  if (["debit", "credit"].includes(field)) {
    entry[field] = Number(value || 0);
    if (field === "debit" && entry.debit > 0) entry.credit = 0;
    if (field === "credit" && entry.credit > 0) entry.debit = 0;
  } else {
    entry[field] = value;
  }
  if (field === "accountHead") {
    const match = resolveJournalAccount(value);
    if (match && !entry.accountId) entry.accountId = match.id;
  }
  if (field === "accountId") {
    const match = resolveJournalAccount(value);
    if (match && !entry.accountHead) entry.accountHead = match.name;
  }
  draft.entry = entry;
}

function updateJournalVoucherLine(index, field, value) {
  const draft = journalVoucherDraftRecord();
  const line = normalizeJournalVoucherLine(draft.lines[index] || defaultJournalVoucherLine());
  if (["debit", "credit"].includes(field)) {
    line[field] = Number(value || 0);
    if (field === "debit" && line.debit > 0) line.credit = 0;
    if (field === "credit" && line.credit > 0) line.debit = 0;
  } else {
    line[field] = value;
  }
  if (field === "accountHead") {
    const match = resolveJournalAccount(value);
    if (match && !line.accountId) line.accountId = match.id;
  }
  if (field === "accountId") {
    const match = resolveJournalAccount(value);
    if (match && !line.accountHead) line.accountHead = match.name;
  }
  draft.lines[index] = normalizeJournalVoucherLine(line);
  Object.assign(draft, journalVoucherFinancials(draft));
}

function addJournalVoucherLine() {
  const draft = journalVoucherDraftRecord();
  const line = normalizeJournalVoucherLine(draft.entry || defaultJournalVoucherLine());
  if (!line.accountId && !line.accountHead) {
    toast("Choose an account head before adding.");
    return;
  }
  if (!line.debit && !line.credit) {
    toast("Enter debit or credit amount before adding.");
    return;
  }
  draft.lines.push({ ...line, id: crypto.randomUUID() });
  draft.entry = defaultJournalVoucherLine();
  Object.assign(draft, journalVoucherFinancials(draft));
  render();
}

function deleteJournalVoucherLine(index) {
  const draft = journalVoucherDraftRecord();
  draft.lines = (draft.lines || []).filter((_, rowIndex) => rowIndex !== Number(index));
  Object.assign(draft, journalVoucherFinancials(draft));
  render();
}

function refreshJournalVoucherAction() {
  journalVoucherDraft = normalizeJournalVoucher(state.journalVouchers?.[0] || defaultJournalVoucher());
  accountView = "Journal Voucher";
  active = "Accounts";
  render();
}

function saveJournalVoucherAction() {
  const draft = normalizeJournalVoucher(journalVoucherDraftRecord());
  if (!draft.lines.length) {
    toast("Add at least one journal row.");
    return;
  }
  if (Math.abs(draft.totalDebit - draft.totalCredit) > 0.005) {
    toast("Debit and credit totals must match before saving.");
    return;
  }
  const voucherNo = draft.voucherNo || draft.refNo || `JV-${draft.date}`;
  state.journalVouchers = [draft, ...(state.journalVouchers || []).filter((record) => record.id !== draft.id)];
  state.accounts = [
    ...draft.lines.map((line) => normalizeAccount({
      date: draft.date,
      vouNo: voucherNo,
      ledger: line.accountHead || line.accountId,
      particular: draft.narration || line.remark || "Journal Voucher",
      debit: line.debit,
      credit: line.credit,
      balance: Number(line.debit || 0) - Number(line.credit || 0),
      crdr: Number(line.debit || 0) >= Number(line.credit || 0) ? "Dr" : "Cr"
    })),
    ...(state.accounts || []).filter((account) => account.vouNo !== voucherNo)
  ];
  journalVoucherDraft = draft;
  state.audit.unshift(audit(`Saved Journal Voucher ${voucherNo}`));
  saveState();
  journalVoucherDraft = defaultJournalVoucher();
  render();
  toast("Journal voucher saved.");
}

function deleteJournalVoucherAction() {
  const draft = journalVoucherDraftRecord();
  const voucherNo = draft.voucherNo || draft.refNo || `JV-${draft.date}`;
  state.journalVouchers = (state.journalVouchers || []).filter((record) => record.id !== draft.id);
  state.accounts = (state.accounts || []).filter((account) => account.vouNo !== voucherNo);
  journalVoucherDraft = defaultJournalVoucher();
  state.audit.unshift(audit("Deleted Journal Voucher"));
  saveState();
  render();
  toast("Journal voucher deleted.");
}

function printJournalVoucherAction() {
  state.audit.unshift(audit("Printed Journal Voucher"));
  saveState();
  window.print();
}

function setupCashVoucherScreens() {
  document.querySelectorAll("[data-cash-voucher-field]").forEach((field) => {
    const update = () => updateCashVoucherField(field.dataset.cashVoucherType, field.dataset.cashVoucherField, field.type === "checkbox" ? field.checked : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });

  document.querySelectorAll("[data-cash-voucher-entry-field]").forEach((field) => {
    const update = () => updateCashVoucherEntry(field.dataset.cashVoucherType, field.dataset.cashVoucherEntryField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addCashVoucherLine(field.dataset.cashVoucherType);
      }
    });
  });

  document.querySelectorAll("[data-cash-voucher-line-field]").forEach((field) => {
    const update = () => updateCashVoucherLine(field.dataset.cashVoucherType, Number(field.dataset.cashVoucherLine), field.dataset.cashVoucherLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
}

function updateCashVoucherField(type, field, value) {
  const draft = cashVoucherDraft(type);
  if (["showAllAccount", "enableCashAccount", "noPrint", "rateFixed"].includes(field)) {
    draft[field] = Boolean(value);
    if (field === "enableCashAccount" && !draft.enableCashAccount) draft.cashAccount = "Cash in Hand";
  } else if (field === "openingBalance") {
    draft[field] = Number(value || 0);
  } else {
    draft[field] = value;
  }
  Object.assign(draft, cashVoucherFinancials(draft, type));
}

function updateCashVoucherEntry(type, field, value) {
  const draft = cashVoucherDraft(type);
  const entry = normalizeCashVoucherLine(draft.entry || defaultCashVoucherLine(type), type);
  entry[field] = ["amount", "discount"].includes(field) ? Number(value || 0) : value;
  if (field === "accountHead") {
    const match = bankAccountHeadOptions().find((account) => account.name === value);
    if (match && !entry.headId) entry.headId = match.id;
  }
  draft.entry = entry;
}

function updateCashVoucherLine(type, index, field, value) {
  const draft = cashVoucherDraft(type);
  const line = normalizeCashVoucherLine(draft.lines[index] || defaultCashVoucherLine(type), type);
  line[field] = ["amount", "discount"].includes(field) ? Number(value || 0) : value;
  if (field === "accountHead") {
    const match = bankAccountHeadOptions().find((account) => account.name === value);
    if (match && !line.headId) line.headId = match.id;
  }
  draft.lines[index] = normalizeCashVoucherLine(line, type);
  Object.assign(draft, cashVoucherFinancials(draft, type));
}

function addCashVoucherLine(type) {
  const draft = cashVoucherDraft(type);
  const line = normalizeCashVoucherLine(draft.entry || defaultCashVoucherLine(type), type);
  if (!line.headId && !line.accountHead && !line.amount) {
    toast("Enter an account head or amount before adding.");
    return;
  }
  draft.lines.push(line);
  draft.entry = defaultCashVoucherLine(type);
  Object.assign(draft, cashVoucherFinancials(draft, type));
  render();
}

function deleteCashVoucherLine(type, index) {
  const draft = cashVoucherDraft(type);
  draft.lines = (draft.lines || []).filter((_, rowIndex) => rowIndex !== Number(index));
  Object.assign(draft, cashVoucherFinancials(draft, type));
  render();
}

function resetCashVoucherAction(type) {
  cashVoucherDrafts[type] = defaultCashVoucher(type);
  accountView = cashVoucherView(type);
  active = "Accounts";
  render();
}

function refreshCashVoucherAction(type) {
  cashVoucherDrafts[type] = normalizeCashVoucher(state[cashVoucherStorageKey(type)]?.[0] || defaultCashVoucher(type), type);
  accountView = cashVoucherView(type);
  active = "Accounts";
  render();
}

function saveCashVoucherAction(type) {
  const key = cashVoucherStorageKey(type);
  const draft = normalizeCashVoucher(cashVoucherDraft(type), type);
  state[key] = [draft, ...(state[key] || []).filter((record) => record.id !== draft.id)];
  cashVoucherDrafts[type] = draft;
  (draft.lines || []).forEach((line) => {
    const amount = type === "receipt" ? Math.max(0, Number(line.amount || 0) - Number(line.discount || 0)) : Number(line.amount || 0);
    state.accounts.unshift(normalizeAccount({
      date: formatDisplayDate(draft.date),
      vouNo: line.voucherNo || draft.voucherNo || draft.refNo || (type === "payment" ? "CP" : "CR"),
      ledger: draft.cashAccount || "Cash in Hand",
      particular: `${cashVoucherTitle(type)} - ${line.accountHead || "Account"}`,
      debit: type === "payment" ? amount : 0,
      credit: type === "receipt" ? amount : 0,
      balance: type === "payment" ? amount : -amount,
      crdr: type === "payment" ? "Dr" : "Cr"
    }));
  });
  state.audit.unshift(audit(`Saved ${cashVoucherTitle(type)} ${draft.voucherNo || draft.refNo || ""}`.trim()));
  saveState();
  cashVoucherDrafts[type] = defaultCashVoucher(type);
  render();
  toast(`${cashVoucherTitle(type)} saved.`);
}

function deleteCashVoucherAction(type) {
  const key = cashVoucherStorageKey(type);
  const draft = cashVoucherDraft(type);
  state[key] = (state[key] || []).filter((record) => record.id !== draft.id);
  cashVoucherDrafts[type] = defaultCashVoucher(type);
  state.audit.unshift(audit(`Deleted ${cashVoucherTitle(type)} entry`));
  saveState();
  render();
  toast(`${cashVoucherTitle(type)} deleted.`);
}

function printCashVoucherAction(type) {
  state.audit.unshift(audit(`Printed ${cashVoucherTitle(type)}`));
  saveState();
  window.print();
}

function setupDirectEntryScreen() {
  document.querySelectorAll("[data-direct-entry-field]").forEach((field) => {
    const update = () => updateDirectEntryField(field.dataset.directEntryField, field.type === "checkbox" ? field.checked : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });

  document.querySelectorAll("[data-direct-entry-entry-field]").forEach((field) => {
    const update = () => updateDirectEntryEntry(field.dataset.directEntryEntryField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addDirectEntryLine();
      }
    });
  });

  document.querySelectorAll("[data-direct-entry-line-field]").forEach((field) => {
    const update = () => updateDirectEntryLine(Number(field.dataset.directEntryLine), field.dataset.directEntryLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
}

function updateDirectEntryField(field, value) {
  const draft = directEntryRecord();
  if (["repeatLastHead", "repeatLastNarration"].includes(field)) draft[field] = Boolean(value);
  else draft[field] = value;
}

function updateDirectEntryEntry(field, value) {
  const draft = directEntryRecord();
  const entry = normalizeDirectEntryLine(draft.entry || defaultDirectEntryLine());
  entry[field] = ["receipt", "payment"].includes(field) ? Number(value || 0) : value;
  draft.entry = entry;
}

function updateDirectEntryLine(index, field, value) {
  const draft = directEntryRecord();
  const line = normalizeDirectEntryLine(draft.lines[index] || defaultDirectEntryLine());
  line[field] = ["receipt", "payment"].includes(field) ? Number(value || 0) : value;
  draft.lines[index] = normalizeDirectEntryLine(line);
  Object.assign(draft, directEntryFinancials(draft));
}

function addDirectEntryLine() {
  const draft = directEntryRecord();
  const line = normalizeDirectEntryLine(draft.entry || defaultDirectEntryLine());
  if (!line.accountHead && !line.receipt && !line.payment && !line.remark) {
    toast("Enter an account head or amount before adding.");
    return;
  }
  draft.lines.push(line);
  draft.entry = {
    ...defaultDirectEntryLine(),
    accountHead: draft.repeatLastHead ? line.accountHead : "",
    remark: draft.repeatLastNarration ? line.remark : ""
  };
  Object.assign(draft, directEntryFinancials(draft));
  render();
}

function deleteDirectEntryLine(index) {
  const draft = directEntryRecord();
  draft.lines = (draft.lines || []).filter((_, rowIndex) => rowIndex !== Number(index));
  Object.assign(draft, directEntryFinancials(draft));
  render();
}

function resetDirectEntryAction() {
  directEntryDraft = defaultDirectEntry();
  active = "Accounts";
  accountView = "Direct Entry";
  render();
}

function refreshDirectEntryAction() {
  directEntryDraft = normalizeDirectEntry(state.directEntries?.[0] || defaultDirectEntry());
  active = "Accounts";
  accountView = "Direct Entry";
  render();
}

function saveDirectEntryAction() {
  const draft = normalizeDirectEntry(directEntryRecord());
  if (!draft.lines.length) {
    toast("Add at least one direct entry line before saving.");
    return;
  }
  state.directEntries = [draft, ...(state.directEntries || []).filter((record) => record.id !== draft.id)];
  draft.lines.forEach((line) => {
    state.accounts.unshift({
      date: formatDisplayDate(line.date),
      vouNo: draft.entryNo,
      ledger: draft.cashBank,
      particular: `${line.accountHead || "Direct Entry"}${line.remark ? ` - ${line.remark}` : ""}`,
      debit: Number(line.receipt || 0),
      credit: Number(line.payment || 0),
      balance: Number(line.receipt || 0) - Number(line.payment || 0),
      crdr: Number(line.receipt || 0) >= Number(line.payment || 0) ? "Dr" : "Cr"
    });
  });
  directEntryDraft = draft;
  state.audit.unshift(audit(`Saved Direct Entry ${draft.entryNo}`));
  saveState();
  directEntryDraft = defaultDirectEntry();
  render();
  toast("Direct Entry saved.");
}

function setupExpenseEntryScreen() {
  document.querySelectorAll("[data-expense-entry-field]").forEach((field) => {
    const update = () => updateExpenseEntryField(field.dataset.expenseEntryField, field.type === "radio" ? field.value : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      if (field.type === "radio" && !field.checked) return;
      update();
      render();
    });
  });

  document.querySelectorAll("[data-expense-entry-entry-field]").forEach((field) => {
    const update = () => updateExpenseEntryEntry(field.dataset.expenseEntryEntryField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addExpenseEntryLine();
      }
    });
  });

  document.querySelectorAll("[data-expense-entry-line-field]").forEach((field) => {
    const update = () => updateExpenseEntryLine(Number(field.dataset.expenseEntryLine), field.dataset.expenseEntryLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
}

function recalculateExpenseLine(line) {
  const clean = normalizeExpenseEntryLine(line);
  clean.tds = Number(clean.tds || (clean.taxable * clean.tdsPercent / 100) || 0);
  clean.total = Number(clean.taxable || 0) + Number(clean.gst || 0) - Number(clean.tds || 0);
  return clean;
}

function updateExpenseEntryField(field, value) {
  const draft = expenseEntryRecord();
  draft[field] = value;
}

function updateExpenseEntryEntry(field, value) {
  const draft = expenseEntryRecord();
  const entry = normalizeExpenseEntryLine(draft.entry || defaultExpenseEntryLine());
  entry[field] = ["taxable", "gst", "tdsPercent", "tds"].includes(field) ? Number(value || 0) : value;
  if (field === "tdsPercent") entry.tds = Number(entry.taxable || 0) * Number(entry.tdsPercent || 0) / 100;
  draft.entry = recalculateExpenseLine(entry);
}

function updateExpenseEntryLine(index, field, value) {
  const draft = expenseEntryRecord();
  const line = normalizeExpenseEntryLine(draft.lines[index] || defaultExpenseEntryLine());
  line[field] = ["taxable", "gst", "tdsPercent", "tds"].includes(field) ? Number(value || 0) : value;
  if (field === "tdsPercent") line.tds = Number(line.taxable || 0) * Number(line.tdsPercent || 0) / 100;
  draft.lines[index] = recalculateExpenseLine(line);
  Object.assign(draft, expenseEntryFinancials(draft));
}

function addExpenseEntryLine() {
  const draft = expenseEntryRecord();
  const line = recalculateExpenseLine(draft.entry || defaultExpenseEntryLine());
  if (!line.ledgerHead && !line.billNo && !line.taxable && !line.gst && !line.total) {
    toast("Enter expense details before adding.");
    return;
  }
  draft.lines.push(line);
  draft.entry = defaultExpenseEntryLine();
  Object.assign(draft, expenseEntryFinancials(draft));
  render();
}

function deleteExpenseEntryLine(index) {
  const draft = expenseEntryRecord();
  draft.lines = (draft.lines || []).filter((_, rowIndex) => rowIndex !== Number(index));
  Object.assign(draft, expenseEntryFinancials(draft));
  render();
}

function resetExpenseEntryAction() {
  expenseEntryDraft = defaultExpenseEntry();
  active = "Accounts";
  accountView = "Expense Entry";
  render();
}

function refreshExpenseEntryAction() {
  expenseEntryDraft = normalizeExpenseEntry(state.expenseEntries?.[0] || defaultExpenseEntry());
  active = "Accounts";
  accountView = "Expense Entry";
  render();
}

function saveExpenseEntryAction() {
  const draft = normalizeExpenseEntry(expenseEntryRecord());
  if (!draft.lines.length) {
    toast("Add at least one expense row before saving.");
    return;
  }
  state.expenseEntries = [draft, ...(state.expenseEntries || []).filter((record) => record.id !== draft.id)];
  draft.lines.forEach((line) => {
    state.accounts.unshift({
      date: formatDisplayDate(draft.date),
      vouNo: draft.entryNo,
      ledger: draft.cashAccount,
      particular: `Expense: ${line.ledgerHead || "Ledger"}${line.billNo ? ` / Bill ${line.billNo}` : ""}`,
      debit: 0,
      credit: Number(line.total || 0),
      balance: -Number(line.total || 0),
      crdr: "Cr"
    });
  });
  expenseEntryDraft = draft;
  state.audit.unshift(audit(`Saved Expense Entry ${draft.entryNo}`));
  saveState();
  expenseEntryDraft = defaultExpenseEntry();
  render();
  toast("Expense Entry saved.");
}

function deleteExpenseEntryAction() {
  const draft = expenseEntryRecord();
  state.expenseEntries = (state.expenseEntries || []).filter((record) => record.id !== draft.id);
  expenseEntryDraft = defaultExpenseEntry();
  state.audit.unshift(audit("Deleted Expense Entry"));
  saveState();
  render();
  toast("Expense Entry deleted.");
}

function updateBillwiseField(type, field, value) {
  const draft = billwiseDraft(type);
  if (["collectionAmount", "paidAmount", "discount", "collectionReference", "paidReference"].includes(field)) draft[field] = Number(value || 0);
  else draft[field] = value;
}

function updateBillwiseLine(type, index, field, value) {
  const draft = billwiseDraft(type);
  const line = draft.lines[index] || defaultBillwiseLine(type);
  line[field] = ["billAmount", "totalReceived", "oldCreditNote", "received", "discount", "totalPaid", "dnd", "paid"].includes(field) ? Number(value || 0) : value;
  draft.lines[index] = normalizeBillwiseLine(line, type);
  const financials = billwiseFinancials(draft, type);
  if (type === "collection") {
    draft.collectionAmount = financials.collectionAmount;
    draft.discount = financials.discount;
  } else {
    draft.paidAmount = financials.paidAmount;
  }
}

function addBillwiseRow(type) {
  const draft = billwiseDraft(type);
  draft.lines.push(defaultBillwiseLine(type));
  render();
}

function deleteBillwiseRow(type, index) {
  const draft = billwiseDraft(type);
  draft.lines = draft.lines.filter((_, rowIndex) => rowIndex !== Number(index));
  if (!draft.lines.length) draft.lines = [defaultBillwiseLine(type)];
  const financials = billwiseFinancials(draft, type);
  draft.collectionAmount = financials.collectionAmount;
  draft.paidAmount = financials.paidAmount;
  draft.discount = financials.discount;
  render();
}

function openBillwiseAction(type) {
  active = "Accounts";
  accountView = billwiseViewFromType(type);
  billwiseDraft(type);
  render();
}

function resetBillwiseAction(type) {
  billwiseDrafts[type] = defaultBillwiseTransaction(type);
  active = "Accounts";
  accountView = billwiseViewFromType(type);
  render();
}

function refreshBillwiseAction(type) {
  billwiseDrafts[type] = normalizeBillwiseTransaction(state[billwiseStorageKey(type)]?.[0] || defaultBillwiseTransaction(type), type);
  active = "Accounts";
  accountView = billwiseViewFromType(type);
  render();
}

function saveBillwiseAction(type) {
  const key = billwiseStorageKey(type);
  const draft = normalizeBillwiseTransaction(billwiseDraft(type), type);
  state[key] = [draft, ...(state[key] || []).filter((record) => record.id !== draft.id)];
  billwiseDrafts[type] = draft;
  state.audit.unshift(audit(`Saved ${billwiseTitle(type)} ${draft.entryNo || draft.refNo || ""}`.trim()));
  saveState();
  billwiseDrafts[type] = defaultBillwiseTransaction(type);
  render();
  toast(`${billwiseTitle(type)} saved.`);
}

function deleteBillwiseAction(type) {
  const key = billwiseStorageKey(type);
  const draft = billwiseDraft(type);
  state[key] = (state[key] || []).filter((record) => record.id !== draft.id);
  billwiseDrafts[type] = defaultBillwiseTransaction(type);
  state.audit.unshift(audit(`Deleted ${billwiseTitle(type)} entry`));
  saveState();
  render();
  toast(`${billwiseTitle(type)} deleted.`);
}

function printBillwiseAction(type) {
  state.audit.unshift(audit(`Printed ${billwiseTitle(type)}`));
  saveState();
  window.print();
}

function autoAllocateBillwise(type) {
  const draft = billwiseDraft(type);
  let remaining = type === "collection" ? Number(draft.collectionReference || draft.collectionAmount || 0) : Number(draft.paidReference || draft.paidAmount || 0);
  if (remaining <= 0) remaining = sumBy(draft.lines, "billAmount");
  draft.lines = draft.lines.map((line) => {
    const normalized = normalizeBillwiseLine(line, type);
    const alreadySettled = type === "collection"
      ? Number(normalized.totalReceived || 0) + Number(normalized.oldCreditNote || 0) + Number(normalized.discount || 0)
      : type === "payment"
        ? Number(normalized.totalPaid || 0) + Number(normalized.dnd || 0)
        : type === "credit"
          ? Number(normalized.paid || 0)
          : Number(normalized.totalPaid || 0);
    const due = Math.max(0, Number(normalized.billAmount || 0) - alreadySettled);
    const applied = Math.min(remaining, due);
    remaining -= applied;
    if (type === "payment") normalized.paid = applied;
    else normalized.received = applied;
    return normalizeBillwiseLine(normalized, type);
  });
  const financials = billwiseFinancials(draft, type);
  draft.collectionAmount = financials.collectionAmount;
  draft.paidAmount = financials.paidAmount;
  draft.discount = financials.discount;
  render();
  toast("Billwise amount allocated.");
}

function setupCustomVoucherScreen() {
  document.querySelectorAll("[data-custom-voucher-field]").forEach((field) => {
    const update = () => {
      updateCustomVoucherField(field.dataset.customVoucherField, field.type === "checkbox" ? field.checked : field.value);
    };
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      if (field.dataset.customVoucherField === "accountType") render();
    });
  });
  document.querySelectorAll("[data-custom-voucher-entry-field]").forEach((field) => {
    const update = () => updateCustomVoucherEntryField(field.dataset.customVoucherEntryField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", update);
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addCustomVoucherLine();
      }
    });
  });
  document.querySelectorAll("[data-custom-voucher-line]").forEach((row) => {
    row.addEventListener("dblclick", () => deleteCustomVoucherLine(Number(row.dataset.customVoucherLine)));
  });
}

function openCustomVoucher() {
  active = "Accounts";
  accountView = "Custom Voucher";
  customVoucherDraft = normalizeCustomVoucher(customVoucherDraft || defaultCustomVoucher());
  customVoucherEntryDraft = defaultCustomVoucherEntryLine();
  render();
}

function updateCustomVoucherField(field, value) {
  customVoucherDraft = customVoucherDraftRecord();
  if (field === "confirmBeforeDelete") {
    customVoucherDraft.confirmBeforeDelete = Boolean(value);
    customVoucherConfirmDelete = customVoucherDraft.confirmBeforeDelete;
    return;
  }
  if (["periodFrom", "periodTo", "date"].includes(field)) customVoucherDraft[field] = toDateInputValue(value);
  else customVoucherDraft[field] = value;
  if (field === "accountType") {
    const parties = customVoucherParties(value);
    if (!parties.includes(customVoucherDraft.partyName)) customVoucherDraft.partyName = parties[0] || "";
  }
  if (field === "periodFrom" && toDateInputValue(customVoucherDraft.periodTo) < toDateInputValue(value)) {
    customVoucherDraft.periodTo = toDateInputValue(value);
  }
  customVoucherDraft = normalizeCustomVoucher(customVoucherDraft);
}

function updateCustomVoucherEntryField(field, value) {
  customVoucherEntryDraft = customVoucherEntryRecord();
  if (["amount", "nos"].includes(field)) customVoucherEntryDraft[field] = Number(value || 0);
  else if (field === "paymentDate") customVoucherEntryDraft.paymentDate = toDateInputValue(value);
  else customVoucherEntryDraft[field] = value;
}

function addCustomVoucherLine() {
  customVoucherDraft = customVoucherDraftRecord();
  const entry = customVoucherEntryRecord();
  if (!entry.description) {
    toast("Select a description before adding a row.");
    return;
  }
  if (Number(entry.amount || 0) <= 0) {
    toast("Enter an amount greater than zero.");
    return;
  }
  try {
    const lines = buildCustomVoucherLinesFromEntry(entry, customVoucherDraft.periodFrom, customVoucherDraft.periodTo);
    customVoucherDraft.lines = [...customVoucherDraft.lines, ...lines];
    customVoucherDraft = normalizeCustomVoucher(customVoucherDraft);
    customVoucherEntryDraft = defaultCustomVoucherEntryLine();
    render();
  } catch (error) {
    toast(error.message || "Could not add schedule row.");
  }
}

function deleteCustomVoucherLine(index) {
  customVoucherDraft = customVoucherDraftRecord();
  const rowIndex = Number(index);
  if (!Number.isFinite(rowIndex) || !customVoucherDraft.lines[rowIndex]) return;
  const remove = () => {
    customVoucherDraft.lines = customVoucherDraft.lines.filter((_, itemIndex) => itemIndex !== rowIndex);
    customVoucherDraft = normalizeCustomVoucher(customVoucherDraft);
    render();
  };
  if (customVoucherConfirmDelete && !window.confirm("Delete this scheduled voucher row?")) return;
  remove();
}

function newCustomVoucher() {
  customVoucherDraft = defaultCustomVoucher();
  customVoucherEntryDraft = defaultCustomVoucherEntryLine();
  render();
}

function refreshCustomVoucher() {
  customVoucherDraft = defaultCustomVoucher();
  customVoucherEntryDraft = defaultCustomVoucherEntryLine();
  render();
  toast("Custom voucher cleared for a fresh entry.");
}

function loadCustomVoucher(recordId) {
  const record = (state.customVouchers || []).find((item) => item.id === recordId);
  if (!record) {
    toast("Custom voucher not found.");
    return;
  }
  customVoucherDraft = normalizeCustomVoucher(structuredClone(record));
  customVoucherEntryDraft = defaultCustomVoucherEntryLine();
  accountView = "Custom Voucher";
  active = "Accounts";
  render();
  toast(`Loaded custom voucher ${record.entryNo}.`);
}

function searchCustomVoucher() {
  const records = state.customVouchers || [];
  if (!records.length) {
    toast("No saved custom vouchers yet.");
    return;
  }
  openModal(
    "Search Custom Voucher",
    "Load a saved scheduled voucher entry.",
    `<div class="table-wrap">${table(["Entry No", "Party", "Date", "Total", "Load"], records.map((record) => {
      const financials = customVoucherFinancials(record);
      return [record.entryNo, record.partyName || "-", record.date, moneyValue(financials.totalAmount), `<button type="button" class="text-button" data-action="load-custom-voucher" data-record-id="${record.id}">Load</button>`];
    }))}</div>`,
    "Close",
    "noop"
  );
  document.querySelectorAll(".modal-backdrop [data-action]").forEach((button) => {
    button.addEventListener("click", () => handleAction(button.dataset.action, button));
  });
}

function saveCustomVoucher() {
  const record = normalizeCustomVoucher(customVoucherDraft || defaultCustomVoucher());
  if (!record.partyName) {
    toast("Select a party name.");
    return;
  }
  if (!record.lines.length) {
    toast("Add at least one scheduled row.");
    return;
  }
  if (Number(record.totalAmount || 0) <= 0) {
    toast("Total amount must be greater than zero.");
    return;
  }
  if (toDateInputValue(record.periodFrom) > toDateInputValue(record.periodTo)) {
    toast("Period start date cannot be after the end date.");
    return;
  }
  state.customVouchers = [record, ...(state.customVouchers || []).filter((item) => item.id !== record.id)];
  const debit = record.accountType === "Payable" ? Number(record.totalAmount || 0) : 0;
  const credit = record.accountType === "Receivable" ? Number(record.totalAmount || 0) : 0;
  state.accounts.unshift({
    date: formatDisplayDate(record.date),
    vouNo: record.entryNo,
    ledger: record.partyName,
    particular: `Custom voucher ${record.accountType} schedule (${record.lines.length} row${record.lines.length === 1 ? "" : "s"})`,
    debit,
    credit,
    balance: debit - credit,
    crdr: debit >= credit ? "Dr" : "Cr"
  });
  state.audit.unshift(audit(`Saved custom voucher ${record.entryNo} for ${record.partyName}`));
  saveState();
  customVoucherDraft = defaultCustomVoucher();
  customVoucherEntryDraft = defaultCustomVoucherEntryLine();
  render();
  toast("Custom voucher saved.");
}

function deleteCustomVoucher() {
  const draft = customVoucherDraft;
  if (draft?.id) state.customVouchers = (state.customVouchers || []).filter((item) => item.id !== draft.id);
  customVoucherDraft = defaultCustomVoucher();
  customVoucherEntryDraft = defaultCustomVoucherEntryLine();
  saveState();
  render();
  toast("Custom voucher deleted.");
}

