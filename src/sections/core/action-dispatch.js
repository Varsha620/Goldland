function deleteLine(button) {
  if (button.dataset.lineScope === "dmd-stone-purchase") {
    const bill = normalizeDmdStonePurchaseBill(state.dmdStonePurchases?.[0]);
    bill.lines = bill.lines.filter((line) => line.id !== button.dataset.lineId);
    state.dmdStonePurchases = [bill];
    saveState();
    render();
    return;
  }
  if (button.dataset.lineScope === "direct-purchase-return") {
    const bill = normalizeDirectPurchaseReturnBill(state.directPurchaseReturns?.[0]);
    bill.lines = bill.lines.filter((line) => line.id !== button.dataset.lineId);
    state.directPurchaseReturns = [bill];
    saveState();
    render();
    return;
  }
  if (button.dataset.lineScope === "direct-purchase") {
    const bill = normalizeDirectPurchaseBill(state.directPurchases?.[0]);
    bill.lines = bill.lines.filter((line) => line.id !== button.dataset.lineId);
    state.directPurchases = [bill];
    saveState();
    render();
    return;
  }
  if (button.dataset.lineScope === "diamond-purchase-return") {
    const bill = normalizeDiamondPurchaseReturnBill(state.diamondPurchaseReturns?.[0]);
    if (button.dataset.lineSection === "diamondPurchaseReturnStone") {
      bill.diamondLines = bill.diamondLines.filter((line) => line.id !== button.dataset.lineId);
    } else {
      bill.ornamentLines = bill.ornamentLines.filter((line) => line.id !== button.dataset.lineId);
    }
    state.diamondPurchaseReturns = [bill];
    saveState();
    render();
    return;
  }
  if (button.dataset.lineScope === "diamond-purchase") {
    const bill = normalizeDiamondPurchaseBill(state.diamondPurchases?.[0]);
    if (button.dataset.lineSection === "diamondPurchaseStone") {
      bill.diamondLines = bill.diamondLines.filter((line) => line.id !== button.dataset.lineId);
    } else {
      bill.ornamentLines = bill.ornamentLines.filter((line) => line.id !== button.dataset.lineId);
    }
    state.diamondPurchases[0] = bill;
    saveState();
    render();
    return;
  }
  if (button.dataset.lineScope === "dmd-return") {
    const bill = normalizeDmdReturnBill(state.dmdReturns[0]);
    if (button.dataset.lineSection === "dmdReturnStone") {
      bill.diamondLines = bill.diamondLines.filter((line) => line.id !== button.dataset.lineId);
    } else if (button.dataset.lineSection === "dmdReturnOrnament") {
      bill.ornamentLines = bill.ornamentLines.filter((line) => line.id !== button.dataset.lineId);
    } else {
      bill.lines = bill.lines.filter((line) => line.id !== button.dataset.lineId);
    }
    state.dmdReturns[0] = bill;
    saveState();
    render();
    return;
  }
  if (button.dataset.lineScope === "dmd-wholesale") {
    const bill = normalizeDmdWholesaleBill(state.dmdWholesales[0]);
    if (button.dataset.lineSection === "dmdStone") {
      bill.diamondLines = bill.diamondLines.filter((line) => line.id !== button.dataset.lineId);
    } else if (button.dataset.lineSection === "dmdWholeSales") {
      bill.lines = bill.lines.filter((line) => line.id !== button.dataset.lineId);
    } else {
      bill.ornamentLines = bill.ornamentLines.filter((line) => line.id !== button.dataset.lineId);
    }
    state.dmdWholesales[0] = bill;
    saveState();
    render();
    return;
  }
  const bill = button.dataset.lineScope === "purchase" ? purchaseBill() : button.dataset.lineScope === "order" ? salesOrderBill() : state.bills[0];
  const section = button.dataset.lineSection;
  if (!bill?.sections?.[section]) return;
  bill.sections[section] = bill.sections[section].filter((line) => line.id !== button.dataset.lineId);
  applyBillFinancials(bill);
  state.audit.unshift(audit(`Deleted item from ${section} bill`));
  saveState();
  render();
}

function removeDiscount(button) {
  const bill = state.bills[0];
  if (!bill) return;
  const field = button.dataset.discountField;
  if (field === "coupon") {
    bill.adjustments = { ...bill.adjustments, coupon: 0 };
  }
  if (field === "flatDiscount") {
    bill.totals = { ...bill.totals, flatDiscount: 0 };
    bill.discount = 0;
  }
  applyBillFinancials(bill);
  state.audit.unshift(audit(`Removed ${field} from bill calculation`));
  saveState();
  render();
  toast("Discount removed from calculation.");
}

function handleAction(action, source) {
  if (sharedWorkspace && action === "logout") return lockSharedWorkspace();
  if (sharedWorkspace && !sharedScreenConnected()) return;
  if (sharedWorkspace && sharedOrderScreen()) {
    if (sharedOrderPending && sharedOrderPending.action !== action) return toast("Retry the pending order action first.");
    if (["save-current-bill", "finish-sales-order", "save-order-advance", "save-order-refund", "delete-order-advance", "delete-order-refund"].includes(action)) {
      return writeSharedOrder(action);
    }
    if (action === "refresh") return refreshSharedWorkspace("Sales");
    if (action === "retrieve-order-advance" || action === "retrieve-order-refund") {
      return loadSharedOrders().then(() => retrieveOrderAdvance(action.endsWith("refund") ? "refund" : "advance"))
        .catch((error) => toast(error.message));
    }
    if (action === "print-last-bill" && salesView === "Sales Order") return openPrintModal(currentSalesRecord());
    if (action === "void-bill") return toast("Reverse order advances and refunds from their entry screens.");
  }
  if (sharedWorkspace && active === "Schemes" && sharedSchemePending) {
    if (/^(save|delete|update)-.*scheme|^add-scheme-member-line$/.test(action)) return writeSharedScheme();
    return;
  }
  if (sharedWorkspace && active === "Accounts" && accountView === "PDC Transactions") {
    if (/^(new|refresh|save|print|delete|search|load)-pdc-(?!line)/.test(action)) {
      if (!blockedByDayLock(action)) return sharedPdcAction(action, source);
      return;
    }
    if (sharedPdcPending || (pdcDraft(pdcTypeFromView(pdcView)).sharedSaved && /-pdc-line-/.test(action))) return;
  }
  if (sharedWorkspace && active === "Accounts" && accountView === "Account Ledger") {
    if (action === "open-account") {
      accountView = "Journal Voucher";
      return refreshSharedWorkspace("Accounts");
    }
    if (action === "export-report") {
      const csvText = (value) => /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
      return downloadCsv("account-ledger.csv", [accountLedgerHeaders, ...sharedAccountRegisterRows().map((row) => [
        row.date, csvText(row.vouNo), csvText(row.account), csvText(row.particular), row.debit, row.credit, row.balance,
        row.balance < 0 ? "Cr" : "Dr"
      ])]);
    }
  }
  if (sharedWorkspace && active === "Purchase" && sharedPurchaseVariantView()) {
    const canonical = { "save-dmd-stone-purchase": "save-current-bill", "edit-dmd-stone-purchase": "edit-current-bill",
      "delete-dmd-stone-purchase": "void-bill", "close-purchase": "close-billing" }[action] || action;
    if (["save-current-bill", "refresh", "edit-current-bill", "previous-bill", "next-bill", "void-bill",
      "shared-direct-remove-row", "print-last-bill", "close-billing", "print-dmd-stone-purchase",
      "barcode-dmd-stone-purchase", "open-stock"].includes(canonical)) {
      if (!blockedByDayLock(action)) return sharedPurchaseVariantAction(canonical);
      return;
    }
    if (action === "delete-line" && (currentPurchaseRecord()?.sharedSaved || sharedPurchaseVariantPending)) return;
  }
  if (sharedWorkspace && active === "Stock" && stockView === OPENING_STOCK_VIEW &&
      ["show-opening-stock", "save-opening-stock"].includes(action)) {
    if (!blockedByDayLock(action)) return sharedOpeningStockAction(action);
    return;
  }
  if (sharedWorkspace && action === "reverse-shared-barcode-edit") {
    return promptSharedBarcodeEditReversal(source?.dataset.editId);
  }
  const voucher = sharedWorkspace && active === "Accounts" ? sharedVoucherConfig() : null;
  if (voucher) {
    if (action === "search-custom-voucher") return sharedVoucherAction("edit");
    const command = ["new", "refresh", "save", "edit", "delete", "print"].find((verb) => action === `${verb}-${voucher.suffix}`);
    if (command === "print") return window.print();
    if (command) {
      if (!blockedByDayLock(action)) return sharedVoucherAction(command);
      return;
    }
    if ((voucher.draft().sharedSaved || sharedVoucherPending) && action.endsWith(voucher.suffix)) return;
    if (voucher.suffix === "custom-voucher" && (voucher.draft().sharedSaved || sharedVoucherPending) &&
        action === "add-custom-voucher-line") return;
  }
  if (sharedWorkspace && active === "Accounts" && accountView === "Journal Voucher" &&
      ["save-journal-voucher", "refresh-journal-voucher", "edit-journal-voucher", "delete-journal-voucher"].includes(action)) {
    if (!blockedByDayLock(action)) return sharedJournalAction(action);
    return;
  }
  const stockDocumentKind = sharedWorkspace && sharedStockDocumentKind();
  const sharedWork = sharedWorkConfig(stockDocumentKind);
  if (sharedWork) {
    if (["save-sample-issue", "save-sample-return", "save-polishing", "refresh-sample-issue", "refresh-sample-return",
      "refresh-polishing", "delete-sample-issue", "delete-sample-return", "delete-polishing", "edit-current-bill",
      "previous-bill", "next-bill", "print-sample", "print-polishing", "close-work-orders",
      "save-smith-work", "refresh-smith-work", "delete-smith-work", "print-smith-work",
      "save-cash-smith", "refresh-cash-smith", "delete-cash-smith", "print-cash-smith",
      "save-jeweller-work", "refresh-jeweller-work", "delete-jeweller-work", "print-jeweller-work",
      "save-cash-jeweller", "refresh-cash-jeweller", "delete-cash-jeweller", "print-cash-jeweller",
      "save-refinery-issue", "save-refinery-return", "save-refinery-final", "refresh-refinery-issue",
      "refresh-refinery-return", "refresh-refinery-final", "delete-refinery-issue", "delete-refinery-return",
      "delete-refinery-final", "find-refinery-final", "save-melting-issue", "save-melting-return",
      "refresh-melting-issue", "refresh-melting-return", "delete-melting-issue", "delete-melting-return", "find-melting-return", "save-service-new", "save-service-close",
      "refresh-service-new", "refresh-service-close", "delete-service-new", "delete-service-close", "find-service-job", "print-service-job", "save-complimentary-purchase", "save-complimentary-issue",
      "refresh-complimentary-purchase", "refresh-complimentary-issue", "edit-complimentary-purchase", "edit-complimentary-issue",
      "delete-complimentary-purchase", "delete-complimentary-issue", "print-complimentary-purchase", "print-complimentary-issue", "close-complimentary"].includes(action)) {
      if (!blockedByDayLock(action)) return sharedStockDocumentAction(stockDocumentKind, action);
      return;
    }
    if (stockDocumentKind.startsWith("complimentary-") && (sharedWork.get()?.saved || sharedStockDocumentPending) &&
        action.includes("complimentary-") && action.includes("row")) return;
    if ((sharedWork.get()?.saved || sharedStockDocumentPending) &&
        (action.startsWith("add-sample") || action.startsWith("add-polishing") ||
          action.startsWith("delete-sample") || action.startsWith("delete-polishing") ||
          ["add-smith-work-line", "delete-smith-work-line", "add-cash-smith-line", "delete-cash-smith-line", "add-jeweller-work-line", "delete-jeweller-work-line", "add-cash-jeweller-line", "delete-cash-jeweller-line", "add-refinery-issue-line", "delete-refinery-issue-line", "add-melting-issue-line", "delete-melting-issue-line", "add-service-line", "delete-service-line"].includes(action))) return;
  }
  if (sharedGoldKind(stockDocumentKind)) {
    if (["save-gold-deposit", "save-gold-withdrawal", "refresh-gold-deposit", "refresh-gold-withdrawal",
      "delete-gold-deposit", "delete-gold-withdrawal", "edit-current-bill", "print-gold-deposit", "close-gold-deposit"].includes(action)) {
      if (!blockedByDayLock(action)) return sharedStockDocumentAction(stockDocumentKind, action);
      return;
    }
    const draft = stockDocumentKind === "gold-deposit" ? goldDepositDraft : goldWithdrawalDraft;
    if ((draft?.saved || sharedStockDocumentPending) && ["add-gold-deposit-line", "delete-gold-deposit-line"].includes(action)) return;
  }
  if (stockDocumentKind === "item-transfer" &&
      ["transfer-new", "transfer-refresh", "transfer-save", "transfer-delete", "edit-current-bill",
        "transfer-previous", "transfer-next", "close-item-transfer-detail"].includes(action)) {
    if (!blockedByDayLock(action)) return sharedStockDocumentAction(stockDocumentKind, action);
    return;
  }
  if (stockDocumentKind === "item-transfer" && action === "transfer-add" &&
      (itemTransferDraft?.saved || sharedStockDocumentPending)) return;
  if (stockDocumentKind) {
    const actions = stockDocumentKind === "purchase-return"
      ? ["save-current-bill", "refresh", "shared-remove-return-row", "void-bill", "edit-current-bill",
        "previous-bill", "next-bill", "print-last-bill", "close-billing"]
      : ["save-stock-adjustment", "refresh-stock-adjustment", "delete-stock-adjustment",
        "edit-current-bill", "print-stock-adjustment", "close-stock-adjustment"];
    if (actions.includes(action)) {
      if (!blockedByDayLock(action)) return sharedStockDocumentAction(stockDocumentKind, action);
      return;
    }
    if (["delete-line", "delete-stock-adjustment-line", "add-stock-adjustment-line"].includes(action)) {
      if (sharedStockDocumentPending || (stockDocumentKind === "purchase-return" ? sharedReturnDraft : stockAdjustmentDraft)?.saved) return;
    }
  }
  if (sharedWorkspace && action === "refresh" && (active === "Stock" || active === "Management")) {
    return refreshSharedWorkspace();
  }
  if (sharedWorkspace && active === "Purchase" &&
      ["save-current-bill", "new-shared-purchase", "edit-current-bill", "void-bill", "void-shared-purchase", "previous-bill",
        "next-bill", "print-last-bill", "refresh", "close-billing", "quick-add-customer"].includes(action)) {
    return sharedPurchaseAction(action);
  }
  if (sharedWorkspace && active === "Sales" && ["DMD Sales WholeSales", "DMD Return/DMD OP"].includes(salesView) &&
      ["new-sales-bill", "save-dmd-wholesale", "save-dmd-return", "edit-current-bill", "void-bill", "previous-bill",
        "next-bill", "print-last-bill", "refresh", "close-billing"].includes(action)) {
    if (!blockedByDayLock(action)) return sharedDiamondSaleAction(action);
    return;
  }
  if (sharedWorkspace && active === "Sales" && !sharedOrderScreen() &&
      ["new-sales-bill", "save-current-bill", "edit-current-bill", "void-bill", "repost-bill", "previous-bill",
        "next-bill", "print-last-bill", "billing-settings", "billing-notes", "refresh", "close-billing",
        "quick-add-customer", "open-customer", "help", "pick-from-sales", "set-billing-return"].includes(action)) return sharedSalesAction(action, source);
  if (sharedWorkspace && active === "Sales" && (currentSalesRecord()?.saved || sharedSalePending || sharedDiamondSalePending) &&
      ["add-bill-item", "delete-line", "remove-discount"].includes(action)) return;
  if (sharedWorkspace && active === "Purchase" && (sharedPurchaseDraft?.saved || sharedPurchasePending) && action === "delete-line") return;
  if (blockedByDayLock(action)) return;
  if(action==='work-add-expense'){
    const kind=currentOperationalKind(),config=kind?operationalConfig(kind):null,draft=config?.get();
    if(config&&draft){config.set(captureOperationalPending(kind,structuredClone(draft)));expenseEntryDraft=defaultExpenseEntry();expenseEntryDraft.refNo=draft.entryNo;expenseEntryDraft.remarks='Work order '+draft.entryNo+' — '+operationalPartyName(draft);expenseEntryDraft.workSourceId=draft.id;}
    active='Accounts';expandedNavGroups.add('Accounts');accountView='Expense Entry';render();return;
  }
  if(action==='work-repost'){
    const kind=currentOperationalKind();if(!kind)return;const config=operationalConfig(kind);
    try{const record=commitOperationalRecord(kind,captureOperationalPending(kind,structuredClone(config.get()||config.fresh())));config.set(record);saveState();render();toast('Work entry reposted without duplicating stock.');}catch(error){toast(error.message);}return;
  }

  const operationalRefreshKinds={'refresh-smith-work':'smith','refresh-cash-smith':'cashSmith','refresh-jeweller-work':'jeweller','refresh-cash-jeweller':'cashJeweller','refresh-stock-adjustment':'adjustment','refresh-opening-stock':'opening','refresh-gold-deposit':'deposit','refresh-gold-withdrawal':'withdrawal','refresh-refinery-issue':'refineryIssue','refresh-refinery-return':'refineryReturn','refresh-refinery-final':'refineryFinal','refresh-melting-issue':'meltingIssue','refresh-melting-return':'meltingReturn','refresh-sample-issue':'sampleIssue','refresh-sample-return':'sampleReturn','refresh-service-new':'serviceNew','refresh-service-close':'serviceClose','refresh-polishing':'polishing'};
  if(operationalRefreshKinds[action]){const config=operationalConfig(operationalRefreshKinds[action]);config.set(freshOperationalRecord(config));render();return;}

  if(action==='previous-bill'||action==='next-bill'){if(operationalNavigate(action==='previous-bill'?'previous':'next'))return;}
  if(action==='transfer-save'){saveOperationalRecord('transfer');return;}
  if(action==='transfer-new'||action==='transfer-refresh'){itemTransferDraft=freshOperationalRecord(operationalConfig('transfer'));render();return;}
  if(action==='transfer-add'){itemTransferDraft ||= freshOperationalRecord(operationalConfig('transfer'));itemTransferDraft.lines.push(normalizeItemTransferLine({mode:'OUT'}));render();return;}
  if(action==='transfer-delete'){deleteOperationalRecord('transfer');return;}
  if(action==='transfer-previous'||action==='transfer-next'){operationalNavigate(action==='transfer-previous'?'previous':'next');return;}

  if (action === "print-page") { window.print(); return; }
  if (action === "barcode-list-back") { selectedBarcodeListItem = ""; render(); return; }
  if (action === "barcode-list-show") { barcodeListFilter.value = document.querySelector("[data-barcode-filter-value]")?.value || ""; render(); return; }
  if (action.startsWith("financial-")) {
    handleFinancialReportAction(action);
    return;
  }
  if (action === "ledger-today") { const today = formatDisplayDate(new Date()); financialReportOptions = { ...financialReportOptions, from: today, to: today, page: 0 }; render(); return; }
  if (action === "ledger-term") { const now = new Date(), year = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear(); financialReportOptions = { ...financialReportOptions, from: `01/04/${year}`, to: `31/03/${year + 1}`, page: 0 }; render(); return; }
  if (action === "ledger-open") { if (!ledgerPickerSelection) return; selectedLedgerAccount = ledgerPickerSelection; financialReportOptions = { ...financialReportOptions, shown: true, page: 0 }; render(); return; }
  if (action === "ledger-change-account") { selectedLedgerAccount = ""; render(); return; }
  if (action === "logout") {
    authenticated = false;
    sessionStorage.removeItem("goldland-authenticated");
    render();
    return;
  }
  if (action === "close-modal") return closeModal();
  if (action === "open-rate") return openRateModal();
  if (action === "delete-line") return deleteLine(source);
  if (action === "add-bill-item") {
    const row = source.closest(".classic-entry-area")?.querySelector(".classic-entry-grid tbody tr");
    if (row) appendEntryLine(row);
    return;
  }
  if (action === "remove-discount") return removeDiscount(source);
  if (action === "open-card-transactions") return openCardTransactionsModal(source);
  if (action === "save-card-transactions") return saveCardTransactions();
  if (action === "open-bill") return openBillModal();
  if (action === "open-stock") { active = "Barcode"; barcodeView = "Barcode Entry"; return render(); }
  if (action === "open-opening-stock") {
    openOpeningStockEntry();
    return;
  }
  if (action === "open-stock-adjustment") {
    active = "Stock";
    expandedNavGroups.add("Stock");
    stockView = "Stock Adjustments";
    render();
    return;
  }
  if (action === "show-opening-stock") {
    showOpeningStock();
    return;
  }
  if (action === "open-transaction-gold-deposit") {
    active = "Stock";
    expandedNavGroups.add("Stock");
    stockView = "Gold Deposit";
    render();
    return;
  }
  if (action === "open-transaction-gold-withdrawal") {
    active = "Stock";
    expandedNavGroups.add("Stock");
    stockView = "Gold Withdrawal";
    render();
    return;
  }
  if (action === "open-party" || action === "open-customer") openPartyModal("Customer");
  if (action === "quick-add-customer") return openQuickCustomerModal(source);
  if (action === "open-supplier") openPartyModal("Supplier");
  if (action === "open-smith") openPartyModal("Smith");
  if (action === "open-refiner") openPartyModal("Refiner");
  if (action === "open-staff" || action === "open-employee") openEmployeeModal();
  if (action === "open-item-master") openItemMasterModal();
  if (action === "open-account-master") openAccountMasterModal();
  if (action.startsWith("edit-party-")) openExistingPartyModal(action.replace("edit-party-", ""));
  if (action.startsWith("delete-party-")) deleteManagementRecord("party", action.replace("delete-party-", ""));
  if (action.startsWith("edit-employee-")) openEmployeeModal(action.replace("edit-employee-", ""));
  if (action.startsWith("delete-employee-")) deleteManagementRecord("employee", action.replace("delete-employee-", ""));
  if (action.startsWith("edit-item-master-")) openItemMasterModal(action.replace("edit-item-master-", ""));
  if (action.startsWith("delete-item-master-")) deleteManagementRecord("itemMaster", action.replace("delete-item-master-", ""));
  if (action.startsWith("edit-account-master-")) openAccountMasterModal(action.replace("edit-account-master-", ""));
  if (action.startsWith("delete-account-master-")) deleteManagementRecord("accountMaster", action.replace("delete-account-master-", ""));
  if (action.startsWith("open-category-")) openCategoryModal(action.replace("open-category-", ""));
  if (action.startsWith("edit-category-")) {
    const { key, id } = parseCategoryAction(action.replace("edit-category-", ""));
    openCategoryModal(key, id);
  }
  if (action.startsWith("delete-category-")) {
    const { key, id } = parseCategoryAction(action.replace("delete-category-", ""));
    deleteCategoryRecord(key, id);
  }
  if (action.startsWith("open-misc-")) openMiscModal(action.replace("open-misc-", ""));
  if (action.startsWith("delete-misc-")) {
    const { key, id } = parseMiscAction(action.replace("delete-misc-", ""));
    deleteMiscRecord(key, id);
  }
  if (action === "new-scheme-master") { selectedSchemeMasterId = ""; render(); return; }
  if (action === "update-scheme-master") { saveSchemeMaster(); return; }
  if (action === "refresh-scheme-master") { selectedSchemeMasterId = (state.schemeMasters || [])[0]?.schemeId || ""; schemeMasterSearch = ""; return sharedWorkspace ? renderScreen() : render(); }
  if (action === "delete-scheme-master") { deleteSchemeMaster(); return; }
  if (action === "close-scheme-master") { active = "Dashboard"; expandedNavGroups.delete("Schemes"); renderScreen(); return; }
  if (action === "new-scheme-member") { selectedSchemeMemberId = ""; render(); return; }
  if (action === "save-scheme-member") { saveSchemeMember(); return; }
  if (action === "add-scheme-member-line") { saveSchemeMember(true); return; }
  if (action === "refresh-scheme-members") { selectedSchemeMemberId = (state.schemes || [])[0]?.memberId || ""; schemeMemberSearch = ""; return sharedWorkspace ? renderScreen() : render(); }
  if (action === "delete-scheme-member") { deleteSchemeMember(); return; }
  if (action === "close-scheme-members") { active = "Dashboard"; expandedNavGroups.delete("Schemes"); renderScreen(); return; }
  if (action === "export-scheme-members") { exportSchemeMembers(); return; }
  if (action === "add-scheme-collection-line") { addSchemeCollectionLine(); return; }
  if (action === "remove-scheme-collection-line") { const record = captureSchemeCollectionHeader(); record.lines.splice(Number(source.dataset.index), 1); schemeCollectionDraft = record; render(); return; }
  if (action === "save-scheme-collection") { saveSchemeCollection(false); return; }
  if (action === "save-separate-scheme-voucher") { saveSchemeCollection(true); return; }
  if (action === "refresh-scheme-collection") { schemeCollectionDraft = sharedWorkspace ? null : defaultSchemeCollection(); return sharedWorkspace ? renderScreen() : render(); }
  if (action === "edit-scheme-collection") { openSchemeCollectionPicker(); return; }
  if (action === "delete-scheme-collection") { deleteSchemeCollection(); return; }
  if (action === "print-scheme-collection") { window.print(); return; }
  if (action === "import-scheme-collection") { document.querySelector("[data-scheme-collection-import]")?.click(); return; }
  if (action === "device-scheme-collection") { toast("Collection device is ready."); return; }
  if (action === "close-scheme-collection") { active = "Dashboard"; expandedNavGroups.delete("Schemes"); renderScreen(); return; }
  if (action === "add-scheme-close-line") { addSchemeClosureLine(); return; }
  if (action === "remove-scheme-close-line") { const record = captureSchemeClosureHeader(); record.lines.splice(Number(source.dataset.index), 1); schemeClosureDraft = record; render(); return; }
  if (action === "save-scheme-close") { saveSchemeClosure(); return; }
  if (action === "refresh-scheme-close") { schemeClosureDraft = sharedWorkspace ? null : defaultSchemeClosure(); return sharedWorkspace ? renderScreen() : render(); }
  if (action === "edit-scheme-close") { openSchemeClosurePicker(); return; }
  if (action === "delete-scheme-close") { deleteSchemeClosure(); return; }
  if (action === "print-scheme-close") { window.print(); return; }
  if (action === "close-scheme-close") { active = "Dashboard"; expandedNavGroups.delete("Schemes"); renderScreen(); return; }
  if (action === "show-scheme-report") { schemeReportOptions.page = 0; return sharedWorkspace ? renderScreen() : render(); }
  if (action === "print-scheme-report") { window.print(); return; }
  if (action === "excel-scheme-report" || action === "save-scheme-report") { if (schemeCollectionReportView === "Scheme Collection Report") exportSchemeTransactionReport(); else if (schemeCollectionReportView === "New Schemes By Agent-By Date") exportNewSchemesByAgentReport(); else if (schemeCollectionReportView === "Collection Paid/Unpaid") exportCollectionPaidUnpaidReport(); else exportSchemeMemberReport(); return; }
  if (action === "date-scheme-report") { schemeReportOptions.dateOpen = !schemeReportOptions.dateOpen; render(); return; }
  if (action === "apply-scheme-report-date") { schemeReportOptions.from = document.querySelector('[data-scheme-report-date="from"]')?.value || schemeReportOptions.from; schemeReportOptions.to = document.querySelector('[data-scheme-report-date="to"]')?.value || schemeReportOptions.to; schemeReportOptions.dateOpen = false; schemeReportOptions.page = 0; render(); return; }
  if (action === "first-scheme-report") { schemeReportOptions.page = 0; render(); return; }
  if (action === "prev-scheme-report") { schemeReportOptions.page = Math.max(0, schemeReportOptions.page - 1); render(); return; }
  if (action === "next-scheme-report") { const pages = Math.max(1, Math.ceil(activeSchemeReportRowCount() / schemeReportOptions.pageSize)); schemeReportOptions.page = Math.min(pages - 1, schemeReportOptions.page + 1); render(); return; }
  if (action === "last-scheme-report") { schemeReportOptions.page = Math.max(0, Math.ceil(activeSchemeReportRowCount() / schemeReportOptions.pageSize) - 1); render(); return; }
  if (action === "toggle-scheme-report") { document.querySelector(".scheme-report-paper")?.classList.toggle("hide-header"); return; }
  if (action === "zoom-in-scheme-report") { schemeReportOptions.zoom = Math.min(1.5, schemeReportOptions.zoom + 0.1); render(); return; }
  if (action === "default-zoom-scheme-report") { schemeReportOptions.zoom = 1; render(); return; }
  if (action === "zoom-out-scheme-report") { schemeReportOptions.zoom = Math.max(0.7, schemeReportOptions.zoom - 0.1); render(); return; }
  if (action === "close-scheme-report") { active = "Dashboard"; expandedNavGroups.delete("Schemes"); renderScreen(); return; }
  if (action === "back-scheme-ledger") { selectedSchemeLedgerMemberId = ""; render(); return; }
  if (action === "scheme-ledger-today") { const today = new Date().toISOString().slice(0, 10); schemeLedgerOptions.from = today; schemeLedgerOptions.to = today; render(); return; }
  if (action === "scheme-ledger-term") { schemeLedgerOptions.from = "2023-01-01"; schemeLedgerOptions.to = new Date().toISOString().slice(0, 10); render(); return; }
  if (action === "close-scheme-ledger") { active = "Dashboard"; expandedNavGroups.delete("Schemes"); renderScreen(); return; }
  if (action === "open-scheme") openSchemeModal();
  if (action.startsWith("open-billwise-")) openBillwiseAction(action.replace("open-billwise-", ""));
  if (action === "open-transaction-complimentary-purchase") {
    openComplimentaryPurchase();
    return;
  }
  if (action === "open-transaction-complimentary-sales") {
    openComplimentaryIssue();
    return;
  }
  if (action === "close-complimentary") {
    workOrderView = "Smith";
    complimentaryView = "Complimentary Item Purchase";
    complimentaryPurchaseDraft = null;
    complimentaryIssueDraft = null;
    render();
    return;
  }
  if (action === "load-complimentary-purchase") {
    loadComplimentaryPurchase(source?.dataset.recordId);
    return;
  }
  if (action === "load-complimentary-issue") {
    loadComplimentaryIssue(source?.dataset.recordId);
    return;
  }
  if (action === "refresh-complimentary-purchase") {
    complimentaryPurchaseDraft = defaultComplimentaryPurchase();
    render();
    return;
  }
  if (action === "refresh-complimentary-issue") {
    complimentaryIssueDraft = defaultComplimentaryIssue();
    render();
    return;
  }
  if (action === "save-complimentary-purchase") {
    saveComplimentaryPurchase();
    return;
  }
  if (action === "save-complimentary-issue") {
    saveComplimentaryIssue();
    return;
  }
  if (action === "delete-complimentary-purchase") {
    deleteComplimentaryPurchase();
    return;
  }
  if (action === "delete-complimentary-issue") {
    deleteComplimentaryIssue();
    return;
  }
  if (action === "edit-complimentary-purchase" || action === "edit-complimentary-issue") {
    openExistingRecordPicker();
    return;
  }
  if (action === "print-complimentary-purchase" || action === "print-complimentary-issue") {
    state.audit.unshift(audit(`Printed ${complimentaryView || "complimentary entry"}`));
    saveState();
    window.print();
    return;
  }
  if (action === "add-complimentary-purchase-row") {
    addComplimentaryPurchaseRow();
    return;
  }
  if (action === "insert-complimentary-purchase-row") {
    addComplimentaryPurchaseRow(0);
    return;
  }
  if (action === "delete-complimentary-purchase-row" || action === "delete-selected-complimentary-purchase-row") {
    deleteComplimentaryPurchaseRow(source?.dataset.index);
    return;
  }
  if (action === "delete-all-complimentary-purchase-rows") {
    complimentaryPurchaseDraft = normalizeComplimentaryPurchase({ ...(complimentaryPurchaseDraft || defaultComplimentaryPurchase()), lines: [defaultComplimentaryPurchaseLine()] });
    render();
    return;
  }
  if (action === "add-complimentary-issue-row") {
    addComplimentaryIssueRow();
    return;
  }
  if (action === "insert-complimentary-issue-row") {
    addComplimentaryIssueRow(0);
    return;
  }
  if (action === "delete-complimentary-issue-row" || action === "delete-selected-complimentary-issue-row") {
    deleteComplimentaryIssueRow(source?.dataset.index);
    return;
  }
  if (action === "delete-all-complimentary-issue-rows") {
    complimentaryIssueDraft = normalizeComplimentaryIssue({ ...(complimentaryIssueDraft || defaultComplimentaryIssue()), lines: [defaultComplimentaryIssueLine()] });
    render();
    return;
  }
  if (action.startsWith("new-billwise-")) resetBillwiseAction(action.replace("new-billwise-", ""));
  if (action.startsWith("refresh-billwise-")) refreshBillwiseAction(action.replace("refresh-billwise-", ""));
  if (action.startsWith("save-billwise-")) saveBillwiseAction(action.replace("save-billwise-", ""));
  if (action.startsWith("delete-billwise-")) deleteBillwiseAction(action.replace("delete-billwise-", ""));
  if (action.startsWith("print-billwise-")) printBillwiseAction(action.replace("print-billwise-", ""));
  if (action.startsWith("ledger-billwise-")) toast("Ledger view will open with this party's bill history.");
  if (action.startsWith("edit-billwise-")) toast("Editable fields are active. Change values directly in the table.");
  if (action.startsWith("add-billwise-row-")) addBillwiseRow(action.replace("add-billwise-row-", ""));
  if (action.startsWith("delete-billwise-row-")) deleteBillwiseRow(action.replace("delete-billwise-row-", ""), source.dataset.index);
  if (action.startsWith("auto-allocate-billwise-")) autoAllocateBillwise(action.replace("auto-allocate-billwise-", ""));
  if (action.startsWith("new-bank-transaction-")) resetBankTransactionAction(action.replace("new-bank-transaction-", ""));
  if (action.startsWith("refresh-bank-transaction-")) refreshBankTransactionAction(action.replace("refresh-bank-transaction-", ""));
  if (action.startsWith("save-bank-transaction-")) saveBankTransactionAction(action.replace("save-bank-transaction-", ""));
  if (action.startsWith("delete-bank-transaction-line-")) deleteBankTransactionLine(action.replace("delete-bank-transaction-line-", ""), source.dataset.index);
  if (action.startsWith("delete-bank-transaction-")) deleteBankTransactionAction(action.replace("delete-bank-transaction-", ""));
  if (action.startsWith("print-bank-transaction-")) printBankTransactionAction(action.replace("print-bank-transaction-", ""));
  if (action.startsWith("edit-bank-transaction-")) toast("Fields are editable. Change values directly in the bank entry screen.");
  if (action.startsWith("add-bank-transaction-line-")) addBankTransactionLine(action.replace("add-bank-transaction-line-", ""));
  if (action.startsWith("new-pdc-")) return resetPdcAction(action.replace("new-pdc-", ""));
  if (action.startsWith("refresh-pdc-")) return refreshPdcAction(action.replace("refresh-pdc-", ""));
  if (action.startsWith("save-pdc-")) return savePdcAction(action.replace("save-pdc-", ""));
  if (action.startsWith("delete-pdc-line-")) return deletePdcLine(action.replace("delete-pdc-line-", ""), source?.dataset.index);
  if (action.startsWith("delete-pdc-")) return deletePdcAction(action.replace("delete-pdc-", ""));
  if (action.startsWith("print-pdc-")) return printPdcAction(action.replace("print-pdc-", ""));
  if (action.startsWith("add-pdc-line-")) return addPdcLine(action.replace("add-pdc-line-", ""));
  if (action === "load-pdc-receipt") return loadPdcReceipt(source?.dataset.recordId);
  if (action === "search-pdc-receipt") return searchPdcReceiptAction();
  if (action === "refresh-journal-voucher") return refreshJournalVoucherAction();
  if (action === "save-journal-voucher") return saveJournalVoucherAction();
  if (action === "delete-journal-voucher-line") return deleteJournalVoucherLine(source?.dataset.index);
  if (action === "delete-journal-voucher") return deleteJournalVoucherAction();
  if (action === "print-journal-voucher") return printJournalVoucherAction();
  if (action === "edit-journal-voucher") {
    toast("Fields are editable. Change values directly in the journal voucher screen.");
    return;
  }
  if (action === "add-journal-voucher-line") return addJournalVoucherLine();
  if (action.startsWith("new-cash-voucher-")) return resetCashVoucherAction(action.replace("new-cash-voucher-", ""));
  if (action.startsWith("refresh-cash-voucher-")) return refreshCashVoucherAction(action.replace("refresh-cash-voucher-", ""));
  if (action.startsWith("save-cash-voucher-")) return saveCashVoucherAction(action.replace("save-cash-voucher-", ""));
  if (action.startsWith("delete-cash-voucher-line-")) return deleteCashVoucherLine(action.replace("delete-cash-voucher-line-", ""), source.dataset.index);
  if (action.startsWith("delete-cash-voucher-")) return deleteCashVoucherAction(action.replace("delete-cash-voucher-", ""));
  if (action.startsWith("print-cash-voucher-")) return printCashVoucherAction(action.replace("print-cash-voucher-", ""));
  if (action.startsWith("edit-cash-voucher-")) {
    toast("Fields are editable. Change values directly in the cash voucher screen.");
    return;
  }
  if (action.startsWith("add-cash-voucher-line-")) return addCashVoucherLine(action.replace("add-cash-voucher-line-", ""));
  if (action === "new-direct-entry") return resetDirectEntryAction();
  if (action === "refresh-direct-entry") return refreshDirectEntryAction();
  if (action === "save-direct-entry") return saveDirectEntryAction();
  if (action === "add-direct-entry-line") return addDirectEntryLine();
  if (action === "delete-direct-entry-line") return deleteDirectEntryLine(source?.dataset.index);
  if (action === "print-direct-entry") {
    state.audit.unshift(audit("Printed Direct Entry"));
    saveState();
    window.print();
    return;
  }
  if (action === "refresh-expense-entry") return refreshExpenseEntryAction();
  if (action === "save-expense-entry") return saveExpenseEntryAction();
  if (action === "edit-expense-entry") {
    toast("Fields are editable. Change values directly in the expense entry screen.");
    return;
  }
  if (action === "delete-expense-entry-line") return deleteExpenseEntryLine(source?.dataset.index);
  if (action === "delete-expense-entry") return deleteExpenseEntryAction();
  if (action === "add-expense-entry-line") return addExpenseEntryLine();
  if (action === "close-account-action") {
    accountView = "Account Ledger";
    render();
  }
  if (action === "open-custom-voucher") {
    openCustomVoucher();
    return;
  }
  if (action === "new-custom-voucher") {
    newCustomVoucher();
    return;
  }
  if (action === "save-custom-voucher") {
    saveCustomVoucher();
    return;
  }
  if (action === "refresh-custom-voucher") {
    refreshCustomVoucher();
    return;
  }
  if (action === "search-custom-voucher") {
    searchCustomVoucher();
    return;
  }
  if (action === "delete-custom-voucher") {
    deleteCustomVoucher();
    return;
  }
  if (action === "add-custom-voucher-line") {
    addCustomVoucherLine();
    return;
  }
  if (action === "load-custom-voucher") {
    loadCustomVoucher(source?.dataset.recordId);
    closeModal();
    return;
  }
  if (action === "open-account") openAccountModal();
  if (action === "open-work-smith") {
    active = "Work Orders";
    workOrderView = "Smith";
    smithWorkView = "Smith";
    render();
  } else if (action === "open-work-cash-smith") {
    active = "Work Orders";
    workOrderView = "Smith";
    smithWorkView = "Cash for Weight Smith";
    render();
  } else if (action === "open-work-jeweller") {
    active = "Work Orders";
    workOrderView = "Jeweller";
    smithWorkView = "Jeweller";
    render();
  } else if (action === "open-work-cash-jeweller") {
    active = "Work Orders";
    workOrderView = "Jeweller";
    smithWorkView = "Cash for Weight Jeweller";
    render();
  } else if (action === "open-work-refiner") {
    active = "Work Orders";
    workOrderView = "Refining";
    refineryView = "Refinery Issue";
    render();
  } else if (action === "open-work-sample") {
    active = "Work Orders";
    workOrderView = "Sample";
    sampleWorkView = "Sample Issue";
    render();
  } else if (action === "open-work-polishing") {
    active = "Work Orders";
    workOrderView = "Polishing";
    render();
  } else if (action === "open-service-new") {
    active = "Work Orders";
    workOrderView = "Service / Job";
    serviceWorkView = "New Service / Job";
    render();
  } else if (action === "open-service-close") {
    active = "Work Orders";
    workOrderView = "Service / Job";
    serviceWorkView = "Close Service / Job";
    render();
  } else if (action.startsWith("open-work-")) {
    openWorkModal(action.replace("open-work-", ""));
  }
  if (action === "add-smith-work-line") appendEntryLine(source.closest("tr"));
  if (action === "add-cash-smith-line") appendEntryLine(source.closest("tr"));
  if (action === "add-jeweller-work-line") appendEntryLine(source.closest("tr"));
  if (action === "add-cash-jeweller-line") appendEntryLine(source.closest("tr"));
  if (action === "add-stock-adjustment-line") appendEntryLine(source.closest("tr"));
  if (action === "add-gold-deposit-line") appendEntryLine(source.closest("tr"));
  if (action === "add-refinery-issue-line") appendEntryLine(source.closest("tr"));
  if (action === "add-melting-issue-line") appendEntryLine(source.closest("tr"));
  if (action === "add-sample-line") appendEntryLine(source.closest("tr"));
  if (action === "add-service-line") appendEntryLine(source.closest("tr"));
  if (action === "add-polishing-line") appendEntryLine(source.closest("tr"));
  if (action === "add-polishing-stone") appendEntryLine(source.closest("tr"));
  if (action === "delete-smith-work-line") deleteSmithWorkLine(source.dataset.index);
  if (action === "delete-cash-smith-line") deleteCashWeightSmithLine(source.dataset.index);
  if (action === "delete-jeweller-work-line") deleteJewellerWorkLine(source.dataset.index);
  if (action === "delete-cash-jeweller-line") deleteCashWeightJewellerLine(source.dataset.index);
  if (action === "delete-stock-adjustment-line") deleteStockAdjustmentLine(source.dataset.index);
  if (action === "delete-gold-deposit-line") deleteGoldDepositLine(source.dataset.index);
  if (action === "delete-refinery-issue-line") deleteRefineryIssueLine(source.dataset.index);
  if (action === "delete-melting-issue-line") deleteMeltingIssueLine(source.dataset.index);
  if (action === "delete-sample-issue-line") deleteSampleLine("Issue", source.dataset.index);
  if (action === "delete-sample-return-line") deleteSampleLine("Return", source.dataset.index);
  if (action === "delete-service-line") deleteServiceLine(currentServiceType(), source.dataset.index);
  if (action === "delete-polishing-line") deletePolishingLine(source.dataset.index);
  if (action === "delete-polishing-stone") deletePolishingStone(source.dataset.index);
  if (action === "save-smith-work") saveSmithWork();
  if (action === "save-cash-smith") saveCashWeightSmith();
  if (action === "save-jeweller-work") saveJewellerWork();
  if (action === "save-cash-jeweller") saveCashWeightJeweller();
  if (action === "save-stock-adjustment") saveStockAdjustment();
  if (action === "save-opening-stock") saveOpeningStock();
  if (action === "save-gold-deposit") saveGoldDeposit("Deposit");
  if (action === "save-gold-withdrawal") saveGoldDeposit("Withdrawal");
  if (action === "save-refinery-issue") saveRefineryIssue();
  if (action === "save-refinery-return") saveRefineryReturn();
  if (action === "save-refinery-final") saveRefineryFinalReturn();
  if (action === "save-melting-issue") saveMeltingIssue();
  if (action === "save-melting-return") saveMeltingReturn();
  if (action === "save-sample-issue") saveSample("Issue");
  if (action === "save-sample-return") saveSample("Return");
  if (action === "save-service-new") saveServiceJob("New");
  if (action === "save-service-close") saveServiceJob("Close");
  if (action === "save-polishing") savePolishing();
  if (action === "refresh-smith-work") resetSmithWork();
  if (action === "refresh-cash-smith") resetCashWeightSmith();
  if (action === "refresh-jeweller-work") resetJewellerWork();
  if (action === "refresh-cash-jeweller") resetCashWeightJeweller();
  if (action === "refresh-stock-adjustment") {
    stockAdjustmentDraft = defaultStockAdjustment();
    render();
  }
  if (action === "refresh-opening-stock") {
    openingStockDraft = defaultOpeningStockEntry();
    render();
  }
  if (action === "refresh-gold-deposit") {
    goldDepositDraft = defaultGoldDeposit("Deposit");
    render();
  }
  if (action === "refresh-gold-withdrawal") {
    goldWithdrawalDraft = defaultGoldDeposit("Withdrawal");
    render();
  }
  if (action === "refresh-refinery-issue") {
    refineryIssueDraft = defaultRefineryIssue();
    render();
  }
  if (action === "refresh-refinery-return") {
    refineryReturnDraft = defaultRefineryReturn();
    render();
  }
  if (action === "refresh-refinery-final") {
    refineryFinalDraft = defaultRefineryFinalReturn();
    render();
  }
  if (action === "refresh-melting-issue") {
    meltingIssueDraft = defaultMeltingIssue();
    render();
  }
  if (action === "refresh-melting-return") {
    meltingReturnDraft = defaultMeltingReturn();
    render();
  }
  if (action === "refresh-sample-issue") {
    sampleIssueDraft = defaultSample("Issue");
    render();
  }
  if (action === "refresh-sample-return") {
    sampleReturnDraft = defaultSample("Return");
    render();
  }
  if (action === "refresh-service-new") {
    resetServiceJob("New");
  }
  if (action === "refresh-service-close") {
    resetServiceJob("Close");
  }
  if (action === "refresh-polishing") {
    polishingDraft = defaultPolishingEntry();
    render();
  }
  const operationalDeleteKinds = {'delete-smith-work':'smith','delete-cash-smith':'cashSmith','delete-jeweller-work':'jeweller','delete-cash-jeweller':'cashJeweller','delete-stock-adjustment':'adjustment','delete-opening-stock':'opening','delete-gold-deposit':'deposit','delete-gold-withdrawal':'withdrawal','delete-refinery-issue':'refineryIssue','delete-refinery-return':'refineryReturn','delete-refinery-final':'refineryFinal','delete-melting-issue':'meltingIssue','delete-melting-return':'meltingReturn','delete-sample-issue':'sampleIssue','delete-sample-return':'sampleReturn','delete-service-new':'serviceNew','delete-service-close':'serviceClose','delete-polishing':'polishing'};
  if (operationalDeleteKinds[action]) { deleteOperationalRecord(operationalDeleteKinds[action]); return; }
  if (action === "find-service-job") { openExistingRecordPicker(); return; }
  if (action === "find-refinery-final") { openExistingRecordPicker(); return; }
  if (action === "find-melting-return") { openExistingRecordPicker(); return; }
  if (action === "print-smith-work" || action === "print-cash-smith" || action === "print-jeweller-work" || action === "print-cash-jeweller" || action === "print-stock-adjustment" || action === "print-opening-stock" || action === "print-gold-deposit" || action === "print-sample" || action === "print-service-job" || action === "print-polishing") {
    window.print();
    const printLabel = action === "print-sample" ? sampleWorkView : action === "print-service-job" ? serviceWorkView : action === "print-polishing" ? "Polishing" : (stockView === "Gold Deposit" || stockView === "Gold Withdrawal" ? stockView : smithWorkView);
    state.audit.unshift(audit(`Printed ${printLabel}`));
    saveState();
  }
  if (action === "close-stock-adjustment" || action === "close-opening-stock" || action === "close-gold-deposit") {
    stockView = "Stock Register";
    render();
  }
  if (action === "close-work-orders") {
    active = "Dashboard";
    render();
  }
  if (action === "print-last-bill") openPrintModal();
  if (action === "set-billing-return") {
    active = "Sales";
    salesView = "Sales Invoice";
    billingView = "Return";
    render();
  }
  if (action === "set-billing-exchange") {
    active = "Sales";
    salesView = "Sales Invoice";
    billingView = "Exchange";
    render();
  }
  if (action === "new-order-advance") {
    orderAdvanceDraft = defaultOrderAdvanceDraft("advance");
    render();
  }
  if (action === "new-order-refund") {
    orderAdvanceRefundDraft = defaultOrderAdvanceDraft("refund");
    render();
  }
  if (action === "retrieve-order-advance") {
    retrieveOrderAdvance("advance");
  }
  if (action === "retrieve-order-refund") {
    retrieveOrderAdvance("refund");
  }
  if (action === "save-order-advance") {
    saveOrderAdvance("advance");
  }
  if (action === "save-order-refund") {
    saveOrderAdvance("refund");
  }
  if (action === "delete-order-advance") {
    deleteLatestOrderAdvance("advance");
  }
  if (action === "delete-order-refund") {
    deleteLatestOrderAdvance("refund");
  }
  if (action === "print-order-advance") {
    window.print();
    state.audit.unshift(audit(`Printed ${salesView}`));
    saveState();
  }
  if (action === "close-order-advance") {
    salesView = "Sales Order";
    render();
  }
  if (action.startsWith("open-transaction-") && !["open-transaction-gold-deposit", "open-transaction-gold-withdrawal", "open-transaction-complimentary-purchase", "open-transaction-complimentary-sales"].includes(action)) {
    toast("Transaction window ready. Detailed entry screen can be expanded from this action.");
  }
  if (action === "save-dmd-stone-purchase" || (action === "save-current-bill" && active === "Purchase" && ["Diamond Purchase", "Diamond Purchase Return"].includes(purchaseView))) {
    const bill = currentPurchaseRecord();
    if (!bill) return;
    try {
      let candidate = structuredClone(bill);
      document.querySelectorAll("[data-header-field]").forEach(field => candidate[field.dataset.headerField] = field.value);
      if (purchaseView === "Diamond Purchase") candidate = diamondPurchaseWithPending(candidate, diamondPurchasePendingEntries());
      if (purchaseView === "DMD Stone Purchase") candidate = dmdStonePurchaseWithPending(candidate);
      saveDmdPurchaseStock(candidate, purchaseView === "Diamond Purchase Return");
      Object.assign(bill, candidate);
    } catch (error) { toast(error.message); return; }
    bill.saved = true; bill.updatedAt = new Date().toISOString();
    saveState(); resetSavedBillEntry(); saveState(); render(); toast("Purchase saved. New entry ready."); return;
  }
  if (["save-current-bill", "save-dmd-return", "save-dmd-wholesale"].includes(action)) {
    const bill = active === "Purchase" ? currentPurchaseRecord() : captureSalesHeaderFields();
    if (!bill) return;
    document.querySelectorAll("[data-header-field]").forEach(field => bill[field.dataset.headerField] = field.value);
    try { const candidate=structuredClone(bill); capturePendingStockEntry(candidate); postBillStock(candidate,{purchase:active==='Purchase',view:active==='Purchase'?purchaseView:salesView}); Object.assign(bill,candidate); }
    catch(error){toast(error.message);return;}
    bill.saved = true; bill.updatedAt = new Date().toISOString();
    saveState(); resetSavedBillEntry(); saveState(); render(); toast("Bill saved. Stock updated. New entry ready."); return;
  }
  if (action === "new-sales-bill") { newSalesRecord(); return; }
  if (action === "previous-bill") { navigateSalesRecord("previous"); return; }
  if (action === "next-bill") { navigateSalesRecord("next"); return; }
  if (action === "void-bill" || action === "delete-dmd-stone-purchase") {
    const records = currentSalesRecordCollection(), bill = active==='Purchase'?currentPurchaseRecord():records?.[0];
    if (!bill) return toast("No bill is selected.");
    if (!window.confirm(`Delete bill ${bill.billNo || bill.entryNo || "current"}?`)) return;
    try{reverseBillStock(bill);}catch(error){toast(error.message);return;}
    const billIndex=records.findIndex(record=>record.id===bill.id);if(billIndex>=0)records.splice(billIndex,1);
    state.audit.unshift(audit(`Deleted sales bill ${bill.billNo || bill.entryNo || bill.id}`));
    if (!records.length) newSalesRecord(); else { saveState(); render(); toast("Bill deleted."); }
    return;
  }
  if (action === "repost-bill") {
    const bill = captureSalesHeaderFields();
    if (!bill) return toast("No bill is selected.");
    bill.repostedAt = new Date().toISOString();
    state.audit.unshift(audit(`Reposted sales bill ${bill.billNo || bill.entryNo || bill.id}`));
    saveState(); render(); toast("Bill reposted successfully."); return;
  }
  if (action === "refresh") { captureSalesHeaderFields(); render(); toast("Bill refreshed."); return; }
  if (action === "close-billing") { active = "Dashboard"; expandedNavGroups.delete("Sales"); render(); return; }
  if (action === "billing-notes") {
    const bill = currentSalesRecord(); if (!bill) return toast("No bill is selected.");
    const note = window.prompt("Bill notes", bill.notes || ""); if (note === null) return;
    bill.notes = note; saveState(); render(); toast("Bill notes saved."); return;
  }
  if (action === "billing-settings") {
    const bill = currentSalesRecord(); if (!bill) return toast("No bill is selected.");
    const mode = window.prompt("Payment mode: Cash, Credit or Bank", bill.paymentMode || "Cash"); if (mode === null) return;
    const clean = ["Cash", "Credit", "Bank"].find((item) => item.toLowerCase() === mode.trim().toLowerCase());
    if (!clean) return toast("Use Cash, Credit or Bank.");
    bill.paymentMode = clean; saveState(); render(); toast("Billing setting updated."); return;
  }
  if (action === "help") { window.alert("Sales billing: choose Staff and Agent, enter items, Save the bill, click New for another bill, and use Previous/Next to browse saved bills."); return; }
  if (action === "edit-current-bill" || action === "edit-dmd-stone-purchase") {
    openExistingRecordPicker();
    return;
  }
  if (action === "pick-from-sales") {
    openExistingRecordPicker("sales-only");
    return;
  }
  if (action === "finish-sales-order") {
    const order = salesOrderBill();
    order.status = "Finished";
    order.finished = true;
    order.closedDate = new Date().toLocaleDateString("en-GB");
    state.audit.unshift(audit(`Finished Sales Order ${order.entryNo || order.id}`));
    saveState();
    render();
    toast(`Sales Order ${order.entryNo || order.id} marked Finished.`);
    return;
  }
  if (action === "print-now") {
    window.print();
    state.audit.unshift(audit(`Printed customer copy for ${state.bills[0]?.id || "bill"}`));
    saveState();
  }
  if (action === "export-report") {
    if (selectedReport === "Sales Profit") {
      exportSalesProfitCsv();
      toast("Sales Profit report exported for Excel.");
      state.audit.unshift(audit("Exported Sales Profit report"));
      saveState();
      return;
    }
    if (selectedReport === "Sales Return") {
      exportSalesReturnReportCsv();
      toast(`${salesReportOptions.returnReportOption} exported for Excel.`);
      state.audit.unshift(audit(`Exported ${salesReportOptions.returnReportOption}`));
      saveState();
      return;
    }
    if (selectedReport === "Exchange") {
      exportExchangeReportCsv();
      toast(`Exchange ${salesReportOptions.exchangeReportOption} exported for Excel.`);
      return;
    }
    if (selectedReport === "Purchase") {
      exportPurchaseReportCsv();
      toast(`${salesReportOptions.purchaseReportOption} exported for Excel.`);
      return;
    }
    if (selectedReport === "Purchase Return") {
      exportPurchaseReturnReportCsv();
      toast(`${salesReportOptions.purchaseReturnReportOption} exported for Excel.`);
      return;
    }
    if (selectedReport === "Direct Gold Purchase") {
      exportDirectGoldPurchaseReportCsv();
      toast(`Direct Gold Purchase ${salesReportOptions.directGoldPurchaseReportOption} exported for Excel.`);
      return;
    }
    if (selectedReport === "Direct Gold Purchase Return") {
      exportDirectGoldPurchaseReturnReportCsv();
      toast(`Direct Gold Purchase Return ${salesReportOptions.directGoldPurchaseReturnReportOption} exported for Excel.`);
      return;
    }
    if (selectedReport === "Diamond Purchase") {
      exportDiamondPurchaseReportCsv();
      toast(`Diamond Purchase ${salesReportOptions.diamondPurchaseReportOption} exported for Excel.`);
      return;
    }
    if (selectedReport === "Diamond Sales") {
      exportDiamondSalesReportCsv();
      toast(`Diamond Sales ${salesReportOptions.diamondSalesMode} report exported for Excel.`);
      return;
    }
    if (selectedReport === "Stock Adjustment") {
      exportStockAdjustmentReportCsv();
      toast("Stock Adjustment report exported for Excel.");
      state.audit.unshift(audit("Exported Stock Adjustment report"));
      saveState();
      return;
    }
    if (selectedReport === "Smith Transfer") {
      exportSmithTransferReportCsv();
      toast("Smith Transfer report exported for Excel.");
      state.audit.unshift(audit("Exported Smith Transfer report"));
      saveState();
      return;
    }
    if (selectedReport === "Jeweller Transfer") {
      exportJewellerTransferReportCsv();
      toast(`Jeweller Transfer ${salesReportOptions.jewellerTransferFilter} exported for Excel.`);
      return;
    }
    if (selectedReport === "Smith Ledger" && smithLedgerOptions.detailed && selectedSmithLedgerParty) {
      exportSmithWeightLedgerCsv();
      toast("Smith Weight Ledger exported for Excel.");
      return;
    }
    if (selectedReport === "Ledger" && jewellerLedgerOptions.detailed && selectedJewellerLedgerParty) {
      exportJewellerWeightLedgerCsv();
      toast("Jeweller Weight Ledger exported for Excel.");
      return;
    }
    if (selectedReport === "Ledger Detailed" && jewellerDetailedLedgerOptions.detailed && selectedJewellerDetailedLedgerParty) {
      exportJewellerDetailedLedgerCsv();
      toast("Detailed Jeweller Ledger exported for Excel.");
      return;
    }
    if (selectedReport === "Smith Ledger Detailed" && smithDetailedLedgerOptions.detailed && selectedSmithDetailedLedgerParty) {
      exportSmithDetailedLedgerCsv();
      toast("Detailed Smith Ledger exported for Excel.");
      return;
    }
    if (selectedReport === "Smith Reconciliation") {
      exportSmithReconciliationCsv();
      toast(`Smith Reconciliation ${salesReportOptions.smithReconciliationOption} exported for Excel.`);
      return;
    }
    if (selectedReport === "Reconciliation") {
      exportJewellerReconciliationCsv();
      toast(`Jeweller Reconciliation ${salesReportOptions.jewellerReconciliationOption} exported for Excel.`);
      return;
    }
    if (selectedReport === "Item Transfer Report") {
      exportItemTransferReportCsv();
      toast(`Item Transfer Format ${salesReportOptions.itemTransferFormat} exported for Excel.`);
      return;
    }
    if (selectedReport === "Sales Order Report") {
      exportSalesOrderReportCsv();
      toast(`Sales Order ${salesReportOptions.salesOrderFormat} exported for Excel.`);
      return;
    }
    if (selectedReport === "Additional Order Advance Report") {
      exportAdditionalOrderAdvanceReportCsv();
      toast("Additional Order Advance report exported for Excel.");
      return;
    }
    if (selectedReport === "Order Advance Refund Report") {
      exportOrderAdvanceRefundReportCsv();
      toast("Order Advance Refund report exported for Excel.");
      return;
    }
    if (selectedReport === "Gold Deposit Ledger") {
      exportGoldDepositLedgerCsv();
      toast("Deposit Weight Ledger exported for Excel.");
      return;
    }
    if (selectedReport === "Gold Deposit Summary") {
      exportGoldDepositSummaryCsv();
      toast("Gold Deposit Summary exported for Excel.");
      return;
    }
    if (selectedReport === "Gold Deposit Transactions") {
      exportGoldDepositTransactionsCsv();
      toast(`Gold Deposit Transactions ${goldDepositTransactionFilter} exported for Excel.`);
      return;
    }
    if (selectedReport === "Order Due") {
      exportOrderDueReportCsv();
      toast("Order Due report exported for Excel.");
      return;
    }
    if (selectedReport === "Collection Due") {
      exportCollectionDueReportCsv();
      toast("Collection Due report exported for Excel.");
      return;
    }
    if (selectedReport === "Payment Due") {
      exportPaymentDueReportCsv();
      toast("Payment Due report exported for Excel.");
      return;
    }
    if (selectedReport === "Refiner Transfer") {
      exportRefinerReportCsv();
      toast("Refinery report exported for Excel.");
      return;
    }
    if (selectedReport === "Reconciliation Crosstab") {
      exportReconciliationCrosstabCsv();
      toast("Reconciliation Crosstab exported for Excel.");
      state.audit.unshift(audit("Exported Reconciliation Crosstab"));
      saveState();
      return;
    }
    const config = {
      "Tax Sales HSN Summary": taxSalesHsnReportConfig,
      "Bill Customer Receivable": customerReceivableViewConfig,
      "Complimentary Items Report": complimentaryItemsReportConfig,
      "Discount Voucher": discountVoucherReportConfig
    }[selectedReport];
    if (config) return exportConfiguredReportCsv(selectedReport, config());
    toast("Report export queued and recorded in audit trail.");
    state.audit.unshift(audit("Exported report"));
    saveState();
  }
  if (action === "sales-report-show") {
    salesReportOptions = { ...salesReportOptions, shown: true, dateOpen: false, from: normalizeSalesDateInput(salesReportOptions.from), to: normalizeSalesDateInput(salesReportOptions.to) };
    return sharedWorkspace ? refreshSharedWorkspace() : render();
  }
  if (action === "gold-ledger-today") {
    goldDepositLedgerOptions = { ...goldDepositLedgerOptions, from: "06/08/2026", to: "06/08/2026" };
    render();
  }
  if (action === "gold-ledger-term") {
    goldDepositLedgerOptions = { ...goldDepositLedgerOptions, from: "01/04/2026", to: "31/03/2027" };
    render();
  }
  if (action === "gold-ledger-open") {
    const party = goldDepositLedgerPickerSelection || goldDepositLedgerParties()[0]?.id || goldDepositLedgerParties()[0]?.name || "";
    if (!party) toast("Select an account to open its Deposit Weight Ledger.");
    else { selectedGoldDepositLedgerParty = party; render(); }
  }
  if (action === "gold-ledger-date") {
    selectedGoldDepositLedgerParty = "";
    render();
  }
  if (action === "gold-ledger-close") {
    selectedGoldDepositLedgerParty = "";
    selectedReport = "";
    render();
  }
  if (action === "gold-summary-date") {
    goldDepositLedgerOptions = { ...goldDepositLedgerOptions, dateOpen: !goldDepositLedgerOptions.dateOpen };
    render();
  }
  if (action === "gold-summary-date-set") {
    goldDepositLedgerOptions = { ...goldDepositLedgerOptions, dateOpen: false };
    render();
  }
  if (action === "gold-summary-close") {
    selectedReport = "";
    render();
  }
  if (action === "order-due-date") {
    orderDueOptions = { ...orderDueOptions, dateOpen: !orderDueOptions.dateOpen };
    render();
  }
  if (action === "order-due-date-set") {
    orderDueOptions = { ...orderDueOptions, dateOpen: false };
    render();
  }
  if (action === "order-due-close") {
    selectedReport = "";
    render();
  }
  if (action === "collection-due-date") {
    collectionDueOptions = { ...collectionDueOptions, dateOpen: !collectionDueOptions.dateOpen };
    render();
  }
  if (action === "collection-due-date-set") {
    collectionDueOptions = { ...collectionDueOptions, dateOpen: false };
    render();
  }
  if (action === "collection-due-close") {
    selectedReport = "";
    render();
  }
  if (action === "payment-due-date") {
    paymentDueOptions = { ...paymentDueOptions, dateOpen: !paymentDueOptions.dateOpen };
    render();
  }
  if (action === "payment-due-date-set") {
    paymentDueOptions = { ...paymentDueOptions, dateOpen: false };
    render();
  }
  if (action === "payment-due-close") {
    selectedReport = "";
    render();
  }
  if (action === "day-summary-run") {
    if (!dayEndSummaryOptions.categories.length) { toast("Select at least one category for the Day Summary."); return; }
    if (toDateInputValue(dayEndSummaryOptions.from) > toDateInputValue(dayEndSummaryOptions.to)) { toast("Day Summary From date cannot be after To date."); return; }
    dayEndSummaryOptions = { ...dayEndSummaryOptions, ready: true };
    render();
  }
  if (action === "day-summary-back") {
    dayEndSummaryOptions = { ...dayEndSummaryOptions, ready: false };
    render();
  }
  if (action === "day-summary-close") {
    dayEndSummaryOptions = { ...dayEndSummaryOptions, ready: false };
    selectedReport = "";
    render();
  }
  if (action === "day-book-run") {
    if (toDateInputValue(dayEndBookOptions.from) > toDateInputValue(dayEndBookOptions.to)) { toast("Day Book From date cannot be after To date."); return; }
    dayEndBookOptions = { ...dayEndBookOptions, ready: true };
    render();
  }
  if (action === "day-book-back") { dayEndBookOptions = { ...dayEndBookOptions, ready: false }; render(); }
  if (action === "day-book-today") {
    const today = formatDisplayDate(new Date().toISOString().slice(0, 10));
    dayEndBookOptions = { ...dayEndBookOptions, from: today, to: today };
    render();
  }
  if (action === "day-book-fin") { dayEndBookOptions = { ...dayEndBookOptions, from: "01/04/2026", to: "31/03/2027" }; render(); }
  if (action === "day-book-close") { dayEndBookOptions = { ...dayEndBookOptions, ready: false }; selectedReport = ""; render(); }
  if (action === "tax-report-close") { selectedReport = ""; render(); }
  if (action === "bill-report-close") { selectedReport = ""; render(); }
  if (action === "complimentary-report-close") { selectedReport = ""; render(); }
  if (action === "discount-voucher-report-close") { selectedReport = ""; render(); }
  if (action === "complimentary-movement-ok") {
    const from = normalizeSalesDateInput(complimentaryMovementOptions.from || salesReportOptions.from), to = normalizeSalesDateInput(complimentaryMovementOptions.to || salesReportOptions.to);
    if (toDateInputValue(from) > toDateInputValue(to)) { toast("From date cannot be after To date."); return; }
    complimentaryMovementOptions = { ...complimentaryMovementOptions, from, to, ready: true };
    salesReportOptions = { ...salesReportOptions, from, to, shown: true };
    render();
  }
  if (action === "complimentary-movement-cancel") { complimentaryReportType = "Stock"; complimentaryMovementOptions = { ...complimentaryMovementOptions, ready: false }; render(); }
  if (action === "sales-report-date") {
    salesReportOptions = { ...salesReportOptions, dateOpen: !salesReportOptions.dateOpen };
    render();
  }
  if (action === "sales-date-set") {
    salesReportOptions = { ...salesReportOptions, dateOpen: false, shown: false, from: normalizeSalesDateInput(salesReportOptions.from), to: normalizeSalesDateInput(salesReportOptions.to) };
    toast("Sales report date range set. Click SHOW to load data.");
    render();
  }
  if (action === "sales-date-today") {
    const today = "16/07/2026";
    salesReportOptions = { ...salesReportOptions, from: today, to: today, shown: false };
    render();
  }
  if (action === "sales-date-prev") {
    salesReportOptions = { ...salesReportOptions, from: "01/01/2025", shown: false };
    render();
  }
  if (action === "sales-report-close") {
    selectedReport = "Sales";
    render();
  }
  if (action === "exchange-report-close") {
    selectedReport = "Sales";
    render();
  }
  if (action === "purchase-report-close") {
    selectedReport = "Sales";
    render();
  }
  if (action === "purchase-return-report-close") {
    selectedReport = "Purchase";
    render();
  }
  if (action === "direct-gold-purchase-report-close") {
    selectedReport = "Purchase";
    render();
  }
  if (action === "direct-gold-purchase-return-report-close") {
    selectedReport = "Purchase";
    render();
  }
  if (action === "diamond-purchase-report-close") {
    selectedReport = "Diamond Purchase";
    render();
  }
  if (action === "diamond-sales-report-close") {
    selectedReport = "Diamond Purchase";
    render();
  }
  if (action === "stock-adjustment-report-close") {
    selectedReport = "Stock Adjustment";
    render();
  }
  if (action === "smith-transfer-report-close") {
    selectedReport = "Transfers";
    render();
  }
  if (action === "open-smith-weight-ledger") {
    if (!selectedSmithLedgerParty) return toast("Select a Smith account first.");
    smithLedgerOptions = { ...smithLedgerOptions, detailed: true };
    render();
  }
  if (action === "smith-ledger-back") {
    smithLedgerOptions = { ...smithLedgerOptions, detailed: false };
    render();
  }
  if (action === "smith-ledger-today") {
    const today = new Date().toISOString().slice(0, 10);
    smithLedgerOptions = { ...smithLedgerOptions, from: today, to: today };
    render();
  }
  if (action === "smith-ledger-term") {
    smithLedgerOptions = { ...smithLedgerOptions, from: "2025-04-01", to: new Date().toISOString().slice(0, 10) };
    render();
  }
  if (action === "open-jeweller-weight-ledger") {
    if (!selectedJewellerLedgerParty) return toast("Select a Jeweller account first.");
    jewellerLedgerOptions = { ...jewellerLedgerOptions, detailed: true };
    render();
  }
  if (action === "jeweller-ledger-back") {
    jewellerLedgerOptions = { ...jewellerLedgerOptions, detailed: false };
    render();
  }
  if (action === "jeweller-ledger-today") {
    const today = new Date().toISOString().slice(0, 10);
    jewellerLedgerOptions = { ...jewellerLedgerOptions, from: today, to: today };
    render();
  }
  if (action === "jeweller-ledger-term") {
    jewellerLedgerOptions = { ...jewellerLedgerOptions, from: "2025-04-01", to: new Date().toISOString().slice(0, 10) };
    render();
  }
  if (action === "open-jeweller-detailed-ledger") {
    if (!selectedJewellerDetailedLedgerParty) return toast("Select a Jeweller account first.");
    jewellerDetailedLedgerOptions = { ...jewellerDetailedLedgerOptions, detailed: true };
    render();
  }
  if (action === "jeweller-detailed-back") {
    jewellerDetailedLedgerOptions = { ...jewellerDetailedLedgerOptions, detailed: false };
    render();
  }
  if (action === "jeweller-detailed-today") {
    const today = new Date().toISOString().slice(0, 10);
    jewellerDetailedLedgerOptions = { ...jewellerDetailedLedgerOptions, from: today, to: today };
    render();
  }
  if (action === "jeweller-detailed-term") {
    jewellerDetailedLedgerOptions = { ...jewellerDetailedLedgerOptions, from: "2025-04-01", to: new Date().toISOString().slice(0, 10) };
    render();
  }
  if (action === "open-smith-detailed-ledger") {
    if (!selectedSmithDetailedLedgerParty) return toast("Select a Smith account first.");
    smithDetailedLedgerOptions = { ...smithDetailedLedgerOptions, detailed: true };
    render();
  }
  if (action === "smith-detailed-back") {
    smithDetailedLedgerOptions = { ...smithDetailedLedgerOptions, detailed: false };
    render();
  }
  if (action === "smith-detailed-today") {
    const today = new Date().toISOString().slice(0, 10);
    smithDetailedLedgerOptions = { ...smithDetailedLedgerOptions, from: today, to: today };
    render();
  }
  if (action === "smith-detailed-term") {
    smithDetailedLedgerOptions = { ...smithDetailedLedgerOptions, from: "2025-04-01", to: new Date().toISOString().slice(0, 10) };
    render();
  }
  if (action === "smith-reconciliation-close") {
    selectedReport = "Transfers";
    render();
  }
  if (action === "jeweller-reconciliation-close") {
    selectedReport = "Transfers";
    render();
  }
  if (action === "jeweller-transfer-report-close") {
    selectedReport = "Transfers";
    render();
  }
  if (action === "item-transfer-report-close") {
    selectedReport = "Transfers";
    render();
  }
  if (action === "sales-order-report-close") {
    selectedReport = "";
    active = "Reports";
    render();
  }
  if (action === "refiner-report-close") {
    selectedReport = "Transfers";
    render();
  }
  if (action === "close-item-transfer-detail") {
    stockView = "Stock Register";
    render();
  }
  if (["profit-first", "profit-prev", "profit-next", "profit-last"].includes(action)) {
    const scroller = document.querySelector(".sales-profit-report .sales-report-grid-wrap");
    if (scroller) {
      const step = Math.max(300, scroller.clientWidth * 0.75);
      const positions = { "profit-first": 0, "profit-prev": scroller.scrollLeft - step, "profit-next": scroller.scrollLeft + step, "profit-last": scroller.scrollWidth };
      scroller.scrollTo({ left: positions[action], behavior: "smooth" });
    }
  }
  if (action === "profit-view-hide") {
    salesReportOptions = { ...salesReportOptions, profitCompact: !salesReportOptions.profitCompact };
    render();
  }
  if (["profit-zoom-in", "profit-zoom-default", "profit-zoom-out"].includes(action)) {
    const delta = action === "profit-zoom-in" ? 0.1 : action === "profit-zoom-out" ? -0.1 : 0;
    salesReportOptions = { ...salesReportOptions, profitZoom: action === "profit-zoom-default" ? 1 : Math.min(1.5, Math.max(0.7, salesReportOptions.profitZoom + delta)) };
    render();
  }
  if (action === "stock-report-date") {
    stockReportOptions = { ...stockReportOptions, reportDateOpen: !stockReportOptions.reportDateOpen };
    render();
  }
  if (action === "refresh-shared-stock-report" && sharedWorkspace) return refreshSharedWorkspace();
  if (action === "stock-date-set") {
    const reportFrom = normalizeSalesDateInput(stockReportOptions.reportFrom);
    const reportTo = normalizeSalesDateInput(stockReportOptions.reportTo);
    stockReportOptions = { ...stockReportOptions, reportDateOpen: false, reportFrom, reportTo, stockLedgerFrom: reportFrom, stockLedgerTo: reportTo };
    toast("Stock report date range applied.");
    render();
  }
  if (action === "stock-date-today") {
    const today = sharedWorkspace ? new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }) : "13/07/2026";
    stockReportOptions = { ...stockReportOptions, reportFrom: today, reportTo: today, stockLedgerFrom: today, stockLedgerTo: today };
    render();
  }
  if (action === "stock-date-prev") {
    const from = financialYearOpeningDate();
    const reportFrom = formatDisplayDate(from);
    stockReportOptions = { ...stockReportOptions, reportFrom, stockLedgerFrom: reportFrom };
    render();
  }
  if (action === "stock-ledger-fin-year") {
    const from = financialYearOpeningDate();
    stockReportOptions = { ...stockReportOptions, stockLedgerFrom: formatDisplayDate(from), stockLedgerTo: "13/07/2026" };
    render();
  }
  if (action === "stock-ledger-today") {
    stockReportOptions = { ...stockReportOptions, stockLedgerFrom: "13/07/2026", stockLedgerTo: "13/07/2026" };
    render();
  }
  if (action === "stock-ledger-ok") {
    const item = stockLedgerSelectedItem();
    stockReportOptions = { ...stockReportOptions, stockLedgerItem: item?.name || stockReportOptions.stockLedgerItem };
    toast(`Stock ledger loaded for ${item?.name || "selected item"}.`);
    render();
  }
  if (action === "stock-ledger-close") {
    selectedReport = "CurrentStock";
    render();
  }
}

function retrieveOrderAdvance(type) {
  const draft = type === "refund" ? orderAdvanceRefundDraft : orderAdvanceDraft;
  const order = findSalesOrderForAdvance(draft.pickOrder);
  if (!order) {
    toast("Sales order not found.");
    return;
  }
  draft.pickOrder = order.entryNo || order.refNo || "";
  toast(`Loaded sales order ${draft.pickOrder}.`);
  render();
}

function saveOrderAdvance(type) {
  const isRefund = type === "refund";
  const draft = isRefund ? orderAdvanceRefundDraft : orderAdvanceDraft;
  const order = findSalesOrderForAdvance(draft.pickOrder);
  if (!order) {
    toast("Select a sales order before saving.");
    return;
  }
  const record = normalizeOrderAdvanceRecord({
    ...draft,
    type,
    orderId: order.id,
    orderEntryNo: order.entryNo,
    orderRefNo: order.refNo,
    totalAmount: Number(draft.advanceAmount || 0),
    totalWeight: 0
  }, type);
  const availableBeforeRefund = orderAdvanceSummary(order, {}, "advance").netAdvance;
  if (isRefund && record.refundAmount <= 0) {
    toast("Enter refund amount before saving.");
    return;
  }
  if (isRefund && record.refundAmount > availableBeforeRefund) {
    toast(`Refund cannot exceed available advance ${money(availableBeforeRefund)}.`);
    return;
  }
  if (!isRefund && record.totalAmount <= 0) {
    toast("Enter additional advance amount before saving.");
    return;
  }
  if (isRefund) {
    state.orderAdvanceRefunds.unshift(record);
  } else {
    state.orderAdvances.unshift(record);
  }
  state.audit.unshift(audit(`${isRefund ? "Saved advance refund" : "Saved additional advance"} for sales order ${order.entryNo}`));
  saveState();
  if (isRefund) orderAdvanceRefundDraft = defaultOrderAdvanceDraft("refund");
  else orderAdvanceDraft = defaultOrderAdvanceDraft("advance");
  render();
  toast(isRefund ? "Order advance refund saved." : "Additional order advance saved.");
}

function deleteLatestOrderAdvance(type) {
  const isRefund = type === "refund";
  const draft = isRefund ? orderAdvanceRefundDraft : orderAdvanceDraft;
  const order = findSalesOrderForAdvance(draft.pickOrder);
  if (!order) return;
  const collection = isRefund ? state.orderAdvanceRefunds : state.orderAdvances;
  const index = collection.findIndex((item) => orderAdvanceRecordMatchesOrder(item, order));
  if (index < 0) {
    toast("No saved record found for this order.");
    return;
  }
  if (!window.confirm(`Delete latest ${isRefund ? "advance refund" : "additional advance"} for order ${order.entryNo}?`)) return;
  collection.splice(index, 1);
  state.audit.unshift(audit(`Deleted ${isRefund ? "advance refund" : "additional advance"} for sales order ${order.entryNo}`));
  saveState();
  render();
  toast("Record deleted.");
}

function parseCategoryAction(value) {
  const keys = ["subGroups", "products", "brands", "models", "prefixes", "units"];
  const key = keys.find((candidate) => value.startsWith(`${candidate}-`)) || "products";
  return { key, id: value.slice(key.length + 1) };
}

function parseMiscAction(value) {
  const keys = Object.keys(state.miscellaneous || seed.miscellaneous);
  const key = keys.find((candidate) => value.startsWith(`${candidate}-`)) || "agents";
  return { key, id: value.slice(key.length + 1) };
}

