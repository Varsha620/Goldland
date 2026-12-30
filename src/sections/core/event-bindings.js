function bindEvents() {
  if (sharedWorkspace) {
    if (active === "Schemes" && (sharedSchemePending || (schemeView === "Scheme Collection" && schemeCollectionDraft?.postedAt) ||
      (schemeView === "Scheme Refund/Close" && schemeClosureDraft?.postedAt))) {
      document.querySelectorAll("form[data-scheme-collection-form] :is(input, select, textarea, button), form[data-scheme-close-form] :is(input, select, textarea, button), [form='schemeCloseForm'], [form='schemeCollectionForm'], [data-scheme-collection-import]")
        .forEach((field) => { field.disabled = true; });
    }
    if (active === "Accounts" && accountView === "PDC Transactions" &&
        (sharedPdcPending || pdcDraft(pdcTypeFromView(pdcView)).sharedSaved)) {
      document.querySelectorAll(".pdc-shell input, .pdc-shell select, .pdc-shell textarea, .pdc-shell .line-delete, .pdc-shell [data-action^='add-pdc-line-']")
        .forEach((field) => { field.disabled = true; });
    }
    if (active === "Purchase" && sharedPurchaseVariantView()) setupSharedPurchaseVariantFields();
    if (sharedOpeningPending && active === "Stock" && stockView === OPENING_STOCK_VIEW) {
      document.querySelectorAll("[data-opening-stock-date], [data-opening-stock-row]")
        .forEach((field) => { field.disabled = true; });
    }
    if (active === "Barcode" && barcodeView === "Barcode Entry" && barcodeEntryDraft?.sharedReceipt) {
      document.querySelectorAll("[data-be-header], [data-be-line], [data-be-cell], [data-be-remove], [data-be-command='add']")
        .forEach((field) => { field.disabled = true; });
    }
    if (active === "Sales" && salesView === "Sales Return") {
      document.querySelectorAll(".sales-return .classic-entry-grid input, .sales-return .classic-entry-grid select")
        .forEach((field) => { field.disabled = true; });
    }
    if (active === "Accounts" && accountView === "Journal Voucher" && (sharedJournalSaved || sharedJournalPending)) {
      document.querySelectorAll(".journal-voucher-shell input, .journal-voucher-shell select, .journal-voucher-shell textarea, .journal-voucher-shell .line-delete, .journal-voucher-shell .compact-action")
        .forEach((field) => { field.disabled = true; });
    }
    const voucher = active === "Accounts" && sharedVoucherConfig();
    if (voucher && (voucher.draft().sharedSaved || sharedVoucherPending)) {
      document.querySelectorAll(`${voucher.shell} input, ${voucher.shell} select, ${voucher.shell} textarea, ${voucher.shell} .line-delete, ${voucher.shell} .compact-action, ${voucher.shell} [data-action="add-expense-entry-line"]`)
        .forEach((field) => { field.disabled = true; });
    }
    const documentKind = sharedStockDocumentKind();
    if (documentKind) setupSharedStockDocumentFields(documentKind);
    if (active === "Barcode" || active === "Stock" || active === "Utilities") {
      const lookup = document.querySelector("[data-bi-barcode], [data-bm-barcode], [data-shared-barcode], [data-barcode-checking-input], [data-barcode-verification-input]");
      bindBarcodeSuggestions(lookup, () => sharedStock);
    }
    if (active === "Sales" && salesView === "DMD Sales WholeSales") {
      document.querySelectorAll('input[name="dmdReturnMode"]').forEach((field) => field.addEventListener("change", () => {
        if (field.checked) currentSalesRecord().paymentMode = field.parentElement.textContent.trim();
      }));
    }
    if (active === "Sales" && salesView === "DMD Return/DMD OP") setupSharedDiamondReturnFields();
    if ((active === "Sales" && (currentSalesRecord()?.saved || sharedSalePending || sharedDiamondSalePending)) ||
        (active === "Purchase" && !documentKind && (sharedPurchaseDraft?.saved || sharedPurchasePending))) {
      document.querySelectorAll(".classic-billing-shell input, .classic-billing-shell select, .classic-billing-shell textarea").forEach((control) => {
        control.disabled = true;
      });
      if (active === "Sales" && ["DMD Sales WholeSales", "DMD Return/DMD OP"].includes(salesView)) {
        const shell = document.querySelector(".dmd-wholesale-shell, .dmd-return-shell");
        shell?.querySelectorAll(".grid-add-button, .grid-delete").forEach((button) => { button.disabled = true; });
        shell?.addEventListener("dblclick", (event) => event.stopImmediatePropagation(), true);
      }
    }
    const lookup = document.querySelector("[data-shared-barcode]");
    const find = () => {
      sharedBarcodeQuery = lookup.value;
      refreshSharedWorkspace("Stock");
    };
    lookup?.addEventListener("change", find);
    lookup?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); find(); }
    });
  }
  setupWeightEntryFormatting();
  bindDraggableSalesDatePopup();
  document.querySelector(".content")?.addEventListener("submit", (event) => {
    if (sharedWorkspace) return;
    if (event.target.matches("[data-day-lock-login], [data-day-lock-form], [data-financial-save-form]")) return;
    const dateField = event.target.querySelector('input[name="date"], input[name="entryDate"], input[data-entry-date], input[type="date"]');
    if (!dateField?.value || !isTransactionDateLocked(dateField.value)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    toast(`Day locked: transactions dated ${displaySalesDate(dateField.value)} cannot be saved.`);
  }, true);
  document.querySelector("[data-day-lock-login]")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget), userId = String(data.get("userId") || "").trim(), password = data.get("password");
    if (!userId || password !== ACCESS_PASSWORD) { toast("Invalid administrator credentials."); return; }
    utilityAdminAuthenticated = true; dayLockDraft = { ...dayLockDraft, user: userId };
    dayLockAudit("Authenticated for Day Lock utility", userId); saveState(); render();
  });
  document.querySelectorAll("[data-day-lock-command]").forEach((button) => button.addEventListener("click", () => {
    const command = button.dataset.dayLockCommand;
    if (command === "close") { utilityAdminAuthenticated = false; active = "Dashboard"; renderScreen(); return; }
    const data = new FormData(document.querySelector("[data-day-lock-form]")), current = state.utilities.dayLock;
    if (sharedWorkspace) return sharedUtilityAction("day-lock", { command, from: data.get("from"), to: data.get("to") });
    if (command === "lock") {
      const from = String(data.get("from") || ""), to = String(data.get("to") || ""), user = String(data.get("user") || dayLockDraft.user || "Administrator");
      if (!from || !to) { toast("Select both lock dates."); return; }
      if (toDateInputValue(from) > toDateInputValue(to)) { toast("From date cannot be after To date."); return; }
      dayLockDraft = { from, to, user }; state.utilities.dayLock = { locked: true, from, to, user, lockedAt: `${new Date().toLocaleDateString("en-GB")} ${new Date().toLocaleTimeString("en-GB")}` };
      dayLockAudit(`Locked transactions from ${displaySalesDate(from)} to ${displaySalesDate(to)}`, user); saveState(); render(); toast("Accounting days locked."); return;
    }
    if (command === "unlock" && current.locked) {
      dayLockAudit(`Unlocked transactions from ${displaySalesDate(current.from)} to ${displaySalesDate(current.to)}`, dayLockDraft.user || current.user);
      state.utilities.dayLock = { locked: false, from: "", to: "", user: "", lockedAt: "" }; saveState(); render(); toast("Accounting days unlocked.");
    }
  }));
  document.querySelectorAll("[data-recovery-command]").forEach((button) => button.addEventListener("click", () => {
    const command = button.dataset.recoveryCommand;
    const file = command === "restore" ? window.prompt("Enter the encrypted Goldland backup filename.")?.trim() : undefined;
    if (command === "restore" && !file) return;
    return sharedUtilityAction("backup-restore", { command, file });
  }));
  document.querySelector("[data-barcode-checking-input]")?.addEventListener("input", (event) => {
    if (sharedWorkspace) return lookupSharedBarcodeCheck(event.currentTarget.value);
    barcodeCheckingQuery = event.currentTarget.value;
    renderAndFocus("[data-barcode-checking-input]");
  });
  document.querySelectorAll("[data-barcode-verification-option]").forEach((input) => input.addEventListener("change", () => { barcodeVerification[input.dataset.barcodeVerificationOption] = input.checked; render(); }));
  document.querySelector("[data-barcode-verification-location]")?.addEventListener("change", (event) => { barcodeVerification.location = event.currentTarget.value; });
  document.querySelector("[data-barcode-verification-weight]")?.addEventListener("input", (event) => { barcodeVerification.tagWeight = Number(event.currentTarget.value || 0); });
  document.querySelector("[data-barcode-verification-input]")?.addEventListener("input", (event) => { barcodeVerification.input = event.currentTarget.value; });
  document.querySelector("[data-barcode-verification-input]")?.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); barcodeVerificationAttach(); } });
  document.querySelectorAll("[data-barcode-verification-command]").forEach((button) => button.addEventListener("click", () => handleBarcodeVerificationCommand(button.dataset.barcodeVerificationCommand)));
  document.getElementById("loginForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    if (password !== ACCESS_PASSWORD) {
      toast("Wrong password.");
      return;
    }
    authenticated = true;
    sessionStorage.setItem("goldland-authenticated", "true");
    state.audit.unshift(audit("Unlocked Goldland system"));
    saveState();
    render();
  });

  document.querySelector("[data-global-menu-search]")?.addEventListener("input", (event) => {
    globalMenuSearch = event.currentTarget.value;
    renderAndFocus("[data-global-menu-search]");
  });

  document.querySelector("[data-global-menu-search]")?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const first = filteredMenuItems(globalMenuSearch, 1)[0];
    if (!first) return;
    event.preventDefault();
    openMenuTarget(first.target);
  });

  document.querySelectorAll("[data-menu-target]").forEach((button) => {
    button.addEventListener("click", () => openMenuTarget(button.dataset.menuTarget));
  });

  document.querySelector("[data-report-search]")?.addEventListener("input", (event) => {
    reportSearch = event.currentTarget.value;
    renderAndFocus("[data-report-search]");
  });

  document.querySelectorAll("[data-report-item]").forEach((button) => {
    button.addEventListener("click", () => {
      selectReport(button.dataset.reportItem);
      if (sharedWorkspace) return renderScreen();
      render();
    });
  });

  document.querySelectorAll("[data-financial-report]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Financial Reports";
      expandedNavGroups.add("Financial Reports");
      selectedFinancialReport = button.dataset.financialReport;
      if (selectedFinancialReport === "Ledger") { selectedLedgerAccount = ""; ledgerPickerSelection = ""; }
      if (selectedFinancialReport === "Voucher Reports") selectedVoucherReport = "";
      renderScreen();
    });
  });
  document.querySelectorAll("[data-voucher-report]").forEach((button) => {
    button.addEventListener("click", () => { active = "Financial Reports"; selectedFinancialReport = "Voucher Reports"; selectedVoucherReport = button.dataset.voucherReport; expandedNavGroups.add("Financial Reports"); renderScreen(); });
  });
  document.querySelectorAll("[data-voucher-report-home]").forEach((button) => {
    button.addEventListener("click", () => { selectedVoucherReport = ""; renderScreen(); });
  });
  document.querySelector("[data-day-account-view]")?.addEventListener("change", (event) => { dayAccountView = event.currentTarget.value; financialReportOptions = { ...financialReportOptions, page: 0, shown: true }; render(); });
  document.querySelector("[data-account-list-search]")?.addEventListener("input", (event) => { accountListOptions = { ...accountListOptions, search: event.currentTarget.value }; financialReportOptions = { ...financialReportOptions, page: 0 }; renderAndFocus("[data-account-list-search]"); });
  document.querySelector("[data-account-list-group]")?.addEventListener("change", (event) => { accountListOptions = { ...accountListOptions, group: event.currentTarget.value }; financialReportOptions = { ...financialReportOptions, page: 0 }; render(); });
  document.querySelector("[data-account-list-hide-zero]")?.addEventListener("change", (event) => { accountListOptions = { ...accountListOptions, hideZero: event.currentTarget.checked }; financialReportOptions = { ...financialReportOptions, page: 0 }; render(); });
  document.querySelector("[data-receipt-payment-view]")?.addEventListener("change", (event) => { receiptPaymentView = event.currentTarget.value; financialReportOptions = { ...financialReportOptions, page: 0, shown: true }; render(); });
  document.querySelector("[data-chart-account-search]")?.addEventListener("input", (event) => { chartAccountOptions = { ...chartAccountOptions, search: event.currentTarget.value }; financialReportOptions = { ...financialReportOptions, page: 0 }; renderAndFocus("[data-chart-account-search]"); });
  document.querySelector("[data-chart-final-account]")?.addEventListener("change", (event) => { chartAccountOptions = { ...chartAccountOptions, finalAccount: event.currentTarget.value }; financialReportOptions = { ...financialReportOptions, page: 0 }; render(); });
  document.querySelector("[data-chart-hide-zero]")?.addEventListener("change", (event) => { chartAccountOptions = { ...chartAccountOptions, hideZero: event.currentTarget.checked }; financialReportOptions = { ...financialReportOptions, page: 0 }; render(); });
  document.querySelector("[data-trial-balance-view]")?.addEventListener("change", (event) => { trialBalanceView = event.currentTarget.value; financialReportOptions = { ...financialReportOptions, page: 0, shown: true }; render(); });
  document.querySelector("[data-sundry-debtors-view]")?.addEventListener("change", (event) => { sundryDebtorsView = event.currentTarget.value; financialReportOptions = { ...financialReportOptions, page: 0, shown: true }; render(); });
  document.querySelectorAll("[data-trial-balance-measure]").forEach((input) => input.addEventListener("change", (event) => { trialBalanceMeasure = event.currentTarget.value; financialReportOptions = { ...financialReportOptions, page: 0 }; render(); }));
  document.querySelector("[data-trial-balance-22ct]")?.addEventListener("change", (event) => { trialBalance22Ct = event.currentTarget.checked; financialReportOptions = { ...financialReportOptions, page: 0 }; render(); });
  document.querySelectorAll("[data-financial-report-home]").forEach((button) => {
    button.addEventListener("click", () => { selectedFinancialReport = ""; renderScreen(); });
  });
  document.querySelectorAll("[data-financial-date-field]").forEach((input) => {
    input.addEventListener("change", () => { financialReportOptions = { ...financialReportOptions, [input.dataset.financialDateField]: formatDisplayDate(input.value), shown: false, page: 0 }; render(); });
  });
  document.querySelector("[data-financial-a4]")?.addEventListener("change", (event) => {
    financialReportOptions = { ...financialReportOptions, a4: event.currentTarget.checked };
    render();
  });
  document.querySelector("[data-ledger-account-search]")?.addEventListener("input", (event) => {
    ledgerAccountSearch = event.currentTarget.value;
    renderAndFocus("[data-ledger-account-search]");
  });
  document.querySelectorAll("[data-ledger-date-field]").forEach((input) => input.addEventListener("change", () => {
    financialReportOptions = { ...financialReportOptions, [input.dataset.ledgerDateField]: formatDisplayDate(input.value), page: 0 };
    render();
  }));
  document.querySelectorAll("[data-ledger-account]").forEach((row) => {
    row.addEventListener("click", () => { ledgerPickerSelection = row.dataset.ledgerAccount; render(); });
    row.addEventListener("dblclick", () => { selectedLedgerAccount = row.dataset.ledgerAccount; financialReportOptions = { ...financialReportOptions, shown: true, page: 0 }; render(); });
  });

  document.querySelectorAll("[data-stock-report-option]").forEach((input) => {
    input.addEventListener("change", () => {
      const option = input.dataset.stockReportOption;
      stockReportOptions = { ...stockReportOptions, [option]: input.checked };
      render();
    });
  });

  document.querySelectorAll("[data-stock-report-select]").forEach((select) => {
    select.addEventListener("change", () => {
      const option = select.dataset.stockReportSelect;
      stockReportOptions = { ...stockReportOptions, [option]: select.value };
      render();
    });
  });

  document.querySelector("[data-sales-report-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, option: event.currentTarget.value, shown: false };
    render();
  });

  document.querySelector("[data-sales-return-report-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, returnReportOption: event.currentTarget.value, shown: true };
    render();
  });

  document.querySelector("[data-exchange-report-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, exchangeReportOption: event.currentTarget.value, shown: true };
    render();
  });

  document.querySelector("[data-purchase-report-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, purchaseReportOption: event.currentTarget.value, shown: true };
    render();
  });

  document.querySelector("[data-purchase-return-report-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, purchaseReturnReportOption: event.currentTarget.value, shown: true };
    render();
  });

  document.querySelector("[data-direct-gold-purchase-report-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, directGoldPurchaseReportOption: event.currentTarget.value, shown: true };
    render();
  });
  document.querySelector("[data-direct-gold-purchase-return-report-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, directGoldPurchaseReturnReportOption: event.currentTarget.value, shown: true };
    render();
  });
  document.querySelector("[data-diamond-purchase-report-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, diamondPurchaseReportOption: event.currentTarget.value, shown: true };
    render();
  });
  document.querySelectorAll("[data-diamond-sales-mode]").forEach((input) => input.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, diamondSalesMode: event.currentTarget.value, shown: true };
    render();
  }));
  document.querySelector("[data-smith-transfer-party]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, smithTransferParty: event.currentTarget.value, shown: true };
    render();
  });
  document.querySelectorAll("[data-smith-ledger-option]").forEach((input) => input.addEventListener("change", (event) => {
    smithLedgerOptions = { ...smithLedgerOptions, [event.currentTarget.dataset.smithLedgerOption]: event.currentTarget.value };
    render();
  }));
  document.querySelector("[data-smith-ledger-search]")?.addEventListener("input", (event) => {
    smithLedgerOptions = { ...smithLedgerOptions, search: event.currentTarget.value };
    renderAndFocus("[data-smith-ledger-search]");
  });
  document.querySelectorAll("[data-smith-ledger-party]").forEach((row) => {
    row.addEventListener("click", () => { selectedSmithLedgerParty = row.dataset.smithLedgerParty; render(); });
    row.addEventListener("dblclick", () => { selectedSmithLedgerParty = row.dataset.smithLedgerParty; smithLedgerOptions = { ...smithLedgerOptions, detailed: true }; render(); });
  });
  document.querySelectorAll("[data-jeweller-ledger-option]").forEach((input) => input.addEventListener("change", (event) => {
    jewellerLedgerOptions = { ...jewellerLedgerOptions, [event.currentTarget.dataset.jewellerLedgerOption]: event.currentTarget.value };
    render();
  }));
  document.querySelector("[data-jeweller-ledger-search]")?.addEventListener("input", (event) => {
    jewellerLedgerOptions = { ...jewellerLedgerOptions, search: event.currentTarget.value };
    renderAndFocus("[data-jeweller-ledger-search]");
  });
  document.querySelectorAll("[data-jeweller-ledger-party]").forEach((row) => {
    row.addEventListener("click", () => { selectedJewellerLedgerParty = row.dataset.jewellerLedgerParty; render(); });
    row.addEventListener("dblclick", () => { selectedJewellerLedgerParty = row.dataset.jewellerLedgerParty; jewellerLedgerOptions = { ...jewellerLedgerOptions, detailed: true }; render(); });
  });
  document.querySelectorAll("[data-jeweller-detailed-option]").forEach((input) => input.addEventListener("change", (event) => {
    jewellerDetailedLedgerOptions = { ...jewellerDetailedLedgerOptions, [event.currentTarget.dataset.jewellerDetailedOption]: event.currentTarget.value };
    render();
  }));
  document.querySelector("[data-jeweller-detailed-search]")?.addEventListener("input", (event) => {
    jewellerDetailedLedgerOptions = { ...jewellerDetailedLedgerOptions, search: event.currentTarget.value };
    renderAndFocus("[data-jeweller-detailed-search]");
  });
  document.querySelectorAll("[data-jeweller-detailed-party]").forEach((row) => {
    row.addEventListener("click", () => { selectedJewellerDetailedLedgerParty = row.dataset.jewellerDetailedParty; render(); });
    row.addEventListener("dblclick", () => { selectedJewellerDetailedLedgerParty = row.dataset.jewellerDetailedParty; jewellerDetailedLedgerOptions = { ...jewellerDetailedLedgerOptions, detailed: true }; render(); });
  });
  document.querySelectorAll("[data-smith-detailed-option]").forEach((input) => input.addEventListener("change", (event) => {
    smithDetailedLedgerOptions = { ...smithDetailedLedgerOptions, [event.currentTarget.dataset.smithDetailedOption]: event.currentTarget.value };
    render();
  }));
  document.querySelector("[data-smith-detailed-search]")?.addEventListener("input", (event) => {
    smithDetailedLedgerOptions = { ...smithDetailedLedgerOptions, search: event.currentTarget.value };
    renderAndFocus("[data-smith-detailed-search]");
  });
  document.querySelectorAll("[data-smith-detailed-party]").forEach((row) => {
    row.addEventListener("click", () => { selectedSmithDetailedLedgerParty = row.dataset.smithDetailedParty; render(); });
    row.addEventListener("dblclick", () => { selectedSmithDetailedLedgerParty = row.dataset.smithDetailedParty; smithDetailedLedgerOptions = { ...smithDetailedLedgerOptions, detailed: true }; render(); });
  });
  document.querySelector("[data-smith-reconciliation-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, smithReconciliationOption: event.currentTarget.value, shown: true };
    render();
  });
  document.querySelector("[data-jeweller-reconciliation-option]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, jewellerReconciliationOption: event.currentTarget.value, shown: true };
    render();
  });
  document.querySelector("[data-jeweller-transfer-filter]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, jewellerTransferFilter: event.currentTarget.value, shown: true };
    render();
  });
  document.querySelectorAll("[data-item-transfer-format]").forEach((input) => input.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, itemTransferFormat: event.currentTarget.value, shown: true };
    render();
  }));
  document.querySelector("[data-sales-order-status]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, salesOrderStatus: event.currentTarget.value, shown: true };
    render();
  });
  document.querySelector("[data-sales-order-format]")?.addEventListener("change", (event) => {
    salesReportOptions = { ...salesReportOptions, salesOrderFormat: event.currentTarget.value, shown: true };
    render();
  });

  document.querySelectorAll("[data-sales-profit-option]").forEach((input) => {
    input.addEventListener("change", () => {
      salesReportOptions = { ...salesReportOptions, [input.dataset.salesProfitOption]: input.value, shown: true };
      render();
    });
  });

  document.querySelectorAll("[data-sales-date-field]").forEach((field) => {
    field.addEventListener("input", () => {
      salesReportOptions = { ...salesReportOptions, [field.dataset.salesDateField]: field.value, shown: false };
    });
    field.addEventListener("change", () => {
      salesReportOptions = { ...salesReportOptions, [field.dataset.salesDateField]: normalizeSalesDateInput(field.value), shown: false };
      render();
    });
  });

  document.querySelectorAll("[data-stock-date-field]").forEach((field) => {
    field.addEventListener("input", () => {
      stockReportOptions = { ...stockReportOptions, [field.dataset.stockDateField]: field.value };
    });
    field.addEventListener("change", () => {
      stockReportOptions = { ...stockReportOptions, [field.dataset.stockDateField]: normalizeSalesDateInput(field.value) };
      render();
    });
  });

  document.querySelectorAll("[data-stock-ledger-field]").forEach((field) => {
    const update = () => {
      stockReportOptions = { ...stockReportOptions, [field.dataset.stockLedgerField]: field.value };
      renderAndFocus(`[data-stock-ledger-field="${field.dataset.stockLedgerField}"]`);
    };
    field.addEventListener("change", update);
    if (field.dataset.stockLedgerField === "stockLedgerItem") field.addEventListener("input", update);
  });

  document.querySelectorAll("[data-stock-ledger-check]").forEach((field) => {
    field.addEventListener("change", () => {
      stockReportOptions = { ...stockReportOptions, [field.dataset.stockLedgerCheck]: field.checked };
      render();
    });
  });

  document.querySelectorAll("[data-stock-ledger-item]").forEach((row) => {
    row.addEventListener("click", () => {
      stockReportOptions = { ...stockReportOptions, stockLedgerItem: row.dataset.stockLedgerItem || "" };
      render();
    });
  });

  document.querySelectorAll("[data-classic-filter-button]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const nextMenu = { reportKey: button.dataset.reportKey, columnKey: button.dataset.columnKey };
      const isSame = classicColumnMenu?.reportKey === nextMenu.reportKey && classicColumnMenu?.columnKey === nextMenu.columnKey;
      classicColumnMenu = isSame ? null : nextMenu;
      render();
    });
  });

  document.querySelectorAll("[data-classic-filter-menu]").forEach((menu) => {
    menu.addEventListener("click", (event) => event.stopPropagation());
  });

  document.querySelectorAll("[data-classic-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      classicColumnSorts = { ...classicColumnSorts, [button.dataset.reportKey]: { columnKey: button.dataset.columnKey, direction: button.dataset.classicSort } };
      classicColumnMenu = null;
      render();
    });
  });

  document.querySelectorAll("[data-classic-clear-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextSorts = { ...classicColumnSorts };
      delete nextSorts[button.dataset.reportKey];
      classicColumnSorts = nextSorts;
      render();
    });
  });

  document.querySelectorAll("[data-classic-filter-clear]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextFilters = { ...classicColumnFilters };
      delete nextFilters[classicFilterKey(button.dataset.reportKey, button.dataset.columnKey)];
      classicColumnFilters = nextFilters;
      render();
    });
  });

  document.querySelectorAll("[data-classic-filter-all]").forEach((input) => {
    input.addEventListener("change", () => {
      const key = classicFilterKey(input.dataset.reportKey, input.dataset.columnKey);
      const nextFilters = { ...classicColumnFilters };
      if (input.checked) {
        delete nextFilters[key];
      } else {
        nextFilters[key] = [];
      }
      classicColumnFilters = nextFilters;
      render();
    });
  });

  document.querySelectorAll("[data-classic-filter-value]").forEach((input) => {
    input.addEventListener("change", () => {
      const key = classicFilterKey(input.dataset.reportKey, input.dataset.columnKey);
      const nextFilters = { ...classicColumnFilters };
      const current = new Set(Array.isArray(nextFilters[key]) ? nextFilters[key] : classicColumnValuesForFilter(input.dataset.reportKey, input.dataset.columnKey));
      if (input.checked) {
        current.add(input.value);
      } else {
        current.delete(input.value);
      }
      nextFilters[key] = [...current];
      classicColumnFilters = nextFilters;
      render();
    });
  });

  document.querySelectorAll("[data-classic-filter-close]").forEach((button) => {
    button.addEventListener("click", () => {
      classicColumnMenu = null;
      render();
    });
  });

  document.querySelectorAll("[data-nav]").forEach((button) => {
    button.addEventListener("click", () => {
      const clicked = button.dataset.nav;
      if (EXPANDABLE_NAVS.has(clicked)) {
        if (expandedNavGroups.has(clicked)) {
          expandedNavGroups.delete(clicked);
        } else {
          expandedNavGroups.add(clicked);
        }
      }
      if (clicked === "Reports") {
        reportSearch = "";
        if (!selectedReport) selectedReport = "Sales";
      }
      if (clicked === "Financial Reports" && active !== "Financial Reports") selectedFinancialReport = "";
      active = clicked;
      renderScreen();
    });
  });
  document.querySelectorAll("[data-utility-section]").forEach((button) => button.addEventListener("click", () => { active = "Utilities"; expandedNavGroups.add("Utilities"); utilityView = button.dataset.utilitySection; if (utilityView !== "Day Lock") utilityAdminAuthenticated = false; renderScreen(); }));

  document.querySelectorAll("[data-management]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Management";
      expandedNavGroups.add("Management");
      managementView = button.dataset.management;
      renderScreen();
    });
  });

  document.querySelectorAll("[data-scheme-section]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Schemes";
      expandedNavGroups.add("Schemes");
      schemeView = button.dataset.schemeSection;
      renderScreen();
    });
  });
  document.querySelectorAll("[data-scheme-ledger-filter]").forEach((field) => field.addEventListener(field.tagName === "INPUT" && field.dataset.schemeLedgerFilter === "accountHead" ? "input" : "change", (event) => { schemeLedgerOptions[event.currentTarget.dataset.schemeLedgerFilter] = event.currentTarget.value; render(); }));
  document.querySelectorAll("[data-scheme-ledger-member]").forEach((row) => row.addEventListener("dblclick", () => { selectedSchemeLedgerMemberId = row.dataset.schemeLedgerMember; render(); }));

  document.querySelectorAll("[data-scheme-master-id]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedSchemeMasterId = button.dataset.schemeMasterId;
      render();
    });
  });

  document.querySelector("[data-scheme-master-search]")?.addEventListener("input", (event) => {
    schemeMasterSearch = event.currentTarget.value;
    renderAndFocus("[data-scheme-master-search]");
  });

  document.querySelectorAll("[data-scheme-member-id]").forEach((button) => {
    button.addEventListener("click", () => { selectedSchemeMemberId = button.dataset.schemeMemberId; render(); });
  });
  document.querySelector("[data-scheme-member-search]")?.addEventListener("input", (event) => {
    schemeMemberSearch = event.currentTarget.value; renderAndFocus("[data-scheme-member-search]");
  });
  document.querySelector("[data-member-scheme]")?.addEventListener("change", (event) => {
    if (selectedSchemeMemberId) return;
    const book = event.currentTarget.form?.elements?.book;
    if (book) book.value = nextSchemeBookNo(event.currentTarget.value);
  });
  document.querySelectorAll("[data-remove-scheme-line]").forEach((button) => {
    button.addEventListener("click", () => {
      const member = (state.schemes || []).find((item) => item.memberId === selectedSchemeMemberId); if (!member) return;
      if (sharedWorkspace) {
        const schemeLines = member.schemeLines.filter((_, index) => index !== Number(button.dataset.removeSchemeLine));
        if (!schemeLines.length) return promptSharedSchemeReversal("member", member.memberId, member.version);
        return saveSharedSchemeDirectory("member", { ...member, active: member.enrollmentActive, schemeLines }, selectedSchemeMemberId);
      }
      member.schemeLines.splice(Number(button.dataset.removeSchemeLine), 1); saveState(); render(); toast("Scheme enrollment removed.");
    });
  });

  document.querySelector("[data-scheme-cash-bank]")?.addEventListener("change", () => { schemeCollectionDraft = captureSchemeCollectionHeader(); render(); });
  document.querySelector('[data-scheme-collection-form] input[name="autoVoucher"]')?.addEventListener("change", () => { schemeCollectionDraft = captureSchemeCollectionHeader(); render(); });
  document.querySelector('[data-scheme-collection-form] input[name="headId"]')?.addEventListener("input", (event) => {
    const form = event.currentTarget.form, value = event.currentTarget.value.trim().toUpperCase();
    const member = sharedWorkspace ? sharedSchemeBook(value) : (state.schemes || []).find((item) => item.memberId.toUpperCase() === value || item.book.toUpperCase() === value); if (!member) return;
    form.elements.headId.value = member.memberId; form.elements.book.value = member.book; form.elements.memberName.value = member.member;
    form.elements.schemeId.value = (state.schemeMasters || []).find((item) => item.schemeName.toLowerCase() === String(member.scheme).toLowerCase())?.schemeId || (String(member.scheme).toUpperCase().includes("DIAMOND") ? "DMT" : "MT");
  });
  document.querySelector("[data-scheme-collection-import]")?.addEventListener("change", async (event) => {
    const file = event.currentTarget.files?.[0]; if (!file) return; const text = await file.text(); const record = captureSchemeCollectionHeader();
    for (const row of text.split(/\r?\n/).slice(1)) { const [headId, amount, remark = ""] = row.split(",").map((value) => value.replace(/^"|"$/g, "").trim()); const member = (state.schemes || []).find((item) => item.memberId === headId), rate = Number(record.goldRate || 0); if (member && Number(amount) > 0) record.lines.push(normalizeSchemeCollectionLine({ headId, book: member.book, accountHead: member.member, schemeId: String(member.scheme).toUpperCase().includes("DIAMOND") ? "DMT" : "MT", amount, goldRate: rate, weight: rate > 0 ? Number(amount) / rate : 0, remark, voucherNo: record.voucherNo, opAmount: member.investedAmount ?? member.opAmount, opWeight: member.accumulatedWeight ?? member.opWeight, closingBalance: Number(member.investedAmount ?? member.balance ?? 0) + Number(amount) })); }
    schemeCollectionDraft = record; render(); toast("Scheme collection file imported.");
  });
  document.querySelector("[data-scheme-close-cash-bank]")?.addEventListener("change", () => { schemeClosureDraft = captureSchemeClosureHeader(); render(); });
  document.querySelector('[data-scheme-close-form] input[name="headId"]')?.addEventListener("input", (event) => {
    const form = event.currentTarget.form, value = event.currentTarget.value.trim().toUpperCase(), member = sharedWorkspace ? sharedSchemeBook(value) : (state.schemes || []).find((item) => item.memberId.toUpperCase() === value || item.book.toUpperCase() === value); if (!member) return;
    form.elements.headId.value = member.memberId; form.elements.book.value = member.book; form.elements.memberName.value = member.member; form.elements.schemeId.value = (state.schemeMasters || []).find((item) => item.schemeName.toLowerCase() === String(member.scheme).toLowerCase())?.schemeId || (String(member.scheme).toUpperCase().includes("DIAMOND") ? "DMT" : "MT"); form.elements.amount.value = numericValue(member.investedAmount ?? member.balance ?? member.collection ?? 0); form.elements.weight.value = numericValue(member.accumulatedWeight ?? member.opWeight ?? 0, 3); form.elements.averageGoldRate.value = numericValue(member.averageRate || 0, 3);
  });
  document.querySelector("[data-scheme-report-view]")?.addEventListener("change", (event) => { schemeCollectionReportView = event.currentTarget.value; schemeReportOptions.page = 0; if (schemeCollectionReportView === "Collection Paid/Unpaid") { schemeReportOptions.from = "2025-12-01"; schemeReportOptions.to = "2026-08-06"; } render(); });
  document.querySelector("[data-scheme-report-scheme]")?.addEventListener("change", (event) => { schemeReportOptions.scheme = event.currentTarget.value; schemeReportOptions.page = 0; render(); });
  document.querySelector("[data-scheme-report-agent]")?.addEventListener("change", (event) => { schemeReportOptions.agent = event.currentTarget.value; schemeReportOptions.page = 0; render(); });
  document.querySelector("[data-scheme-report-paid]")?.addEventListener("change", (event) => { schemeReportOptions.paidStatus = event.currentTarget.value; schemeReportOptions.page = 0; render(); });
  document.querySelector("[data-scheme-report-search]")?.addEventListener("input", (event) => { const query = event.currentTarget.value.toLowerCase(); document.querySelectorAll("[data-scheme-report-member], [data-scheme-collection-report-id], [data-scheme-agent-member], [data-scheme-paid-member]").forEach((row) => row.hidden = !row.textContent.toLowerCase().includes(query)); });
  document.querySelectorAll("[data-scheme-report-member]").forEach((row) => row.addEventListener("dblclick", () => { selectedSchemeMemberId = row.dataset.schemeReportMember; schemeView = "Scheme Members"; renderScreen(); }));
  document.querySelectorAll("[data-scheme-collection-report-id]").forEach((row) => row.addEventListener("dblclick", () => { const voucher = (state.schemeCollections || []).find((item) => item.id === row.dataset.schemeCollectionReportId); if (!voucher) return; schemeCollectionDraft = sharedWorkspace ? voucher : normalizeSchemeCollection(voucher); schemeView = "Scheme Collection"; renderScreen(); }));
  document.querySelectorAll("[data-scheme-agent-member]").forEach((row) => row.addEventListener("dblclick", () => { selectedSchemeMemberId = row.dataset.schemeAgentMember; schemeView = "Scheme Members"; renderScreen(); }));
  document.querySelectorAll("[data-scheme-paid-member]").forEach((row) => row.addEventListener("dblclick", () => { selectedSchemeMemberId = row.dataset.schemePaidMember; schemeView = "Scheme Members"; renderScreen(); }));

  document.querySelectorAll("[data-item-category]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Management";
      expandedNavGroups.add("Management");
      managementView = "Item Category";
      itemCategoryView = button.dataset.itemCategory;
      render();
    });
  });

  document.querySelectorAll("[data-miscellaneous]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Management";
      expandedNavGroups.add("Management");
      managementView = "Miscellaneous";
      miscellaneousView = button.dataset.miscellaneous;
      render();
    });
  });

  document.querySelectorAll("[data-sales-section]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Sales";
      expandedNavGroups.add("Sales");
      salesView = button.dataset.salesSection;
      renderScreen();
    });
  });

  document.querySelectorAll("[data-purchase-section]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Purchase";
      expandedNavGroups.add("Purchase");
      purchaseView = button.dataset.purchaseSection;
      renderScreen();
    });
  });

  document.querySelectorAll("[data-stock-section]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.stockSection === OPENING_STOCK_VIEW) {
        openOpeningStockEntry();
        return;
      }
      active = "Stock";
      expandedNavGroups.add("Stock");
      stockView = button.dataset.stockSection;
      renderScreen();
    });
  });

  document.querySelectorAll("[data-barcode-section]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Barcode";
      expandedNavGroups.add("Barcode");
      barcodeView = button.dataset.barcodeSection;
      if (barcodeView !== "Barcode List") selectedBarcodeListItem = "";
      renderScreen();
    });
  });
  document.querySelectorAll("[data-barcode-list-item]").forEach((row) => row.addEventListener("dblclick", () => {
    selectedBarcodeListItem = row.dataset.barcodeListItem;
    barcodeListFilter = { type: "Code", value: "" };
    renderScreen();
  }));
  document.querySelector("[data-barcode-filter-type]")?.addEventListener("change", (event) => {
    barcodeListFilter = { type: event.currentTarget.value, value: "" };
    renderScreen();
  });
  document.querySelector("[data-barcode-filter-value]")?.addEventListener("input", (event) => { barcodeListFilter.value = event.currentTarget.value; });
  document.querySelector("[data-barcode-filter-value]")?.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); renderScreen(); } });

  document.querySelectorAll("[data-barcode-section]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Barcode";
      expandedNavGroups.add("Barcode");
      barcodeView = button.dataset.barcodeSection;
      renderScreen();
    });
  });

  document.querySelectorAll("[data-work-section]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Work Orders";
      expandedNavGroups.add("Work Orders");
      workOrderView = button.dataset.workSection;
      if (workOrderView === "Smith") smithWorkView = "Smith";
      if (workOrderView === "Jeweller") smithWorkView = "Jeweller";
      if (workOrderView === "Sample") sampleWorkView = "Sample Issue";
      if (workOrderView === "Complimentary Item" && !["Complimentary Item Purchase", "Complimentary Item Issue"].includes(complimentaryView)) {
        complimentaryView = "Complimentary Item Purchase";
      }
      if (sharedWorkspace) renderScreen();
      else render();
    });
  });

  document.querySelectorAll("[data-account-section]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Accounts";
      expandedNavGroups.add("Accounts");
      accountView = button.dataset.accountSection;
      render();
    });
  });

  document.querySelectorAll("[data-complimentary-section]").forEach((button) => {
    button.addEventListener("click", () => {
      active = "Work Orders";
      expandedNavGroups.add("Work Orders");
      workOrderView = "Complimentary Item";
      complimentaryView = button.dataset.complimentarySection;
      if (sharedWorkspace) renderScreen();
      else render();
    });
  });

  document.querySelectorAll("[data-billing-view]").forEach((button) => {
    button.addEventListener("click", () => {
      if (sharedWorkspace && button.dataset.billingView === "Return") return sharedSalesAction("set-billing-return");
      billingView = button.dataset.billingView;
      render();
    });
  });

  document.querySelectorAll("[data-order-view]").forEach((button) => {
    button.addEventListener("click", () => {
      salesOrderView = button.dataset.orderView;
      render();
    });
  });

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => handleAction(button.dataset.action, button));
  });

  document.querySelectorAll(".management-panel .master-search input").forEach(bindMasterSearch);
  document.querySelectorAll("[data-master-kind]").forEach((target) => {
    target.addEventListener("dblclick", () => {
      selectManagementRecord(target.dataset.masterKind, target.dataset.masterId, target.dataset.masterGroup);
    });
  });

  document.querySelectorAll(".sales-report-grid tbody tr[data-report-bill-id], .sales-report-grid tbody tr[data-report-entry-no], .sales-report-grid tbody tr[data-report-bill-no]").forEach((row) => {
    row.addEventListener("dblclick", () => openReportBillDetail(row));
  });
  document.querySelectorAll("[data-gold-ledger-party]").forEach((row) => {
    row.addEventListener("click", () => {
      goldDepositLedgerPickerSelection = row.dataset.goldLedgerParty || "";
      document.querySelectorAll("[data-gold-ledger-party]").forEach((item) => item.classList.toggle("selected", item === row));
    });
    row.addEventListener("dblclick", () => {
      selectedGoldDepositLedgerParty = row.dataset.goldLedgerParty || "";
      render();
    });
  });
  document.querySelectorAll("[data-gold-ledger-field]").forEach((field) => field.addEventListener(field.tagName === "SELECT" ? "change" : "input", () => {
    const key = field.dataset.goldLedgerField;
    goldDepositLedgerOptions = { ...goldDepositLedgerOptions, [key]: key === "from" || key === "to" ? formatDisplayDate(field.value) : field.value };
    if (key === "search") renderAndFocus('[data-gold-ledger-field="search"]');
  }));
  document.querySelector("[data-gold-transaction-filter]")?.addEventListener("change", (event) => {
    goldDepositTransactionFilter = event.target.value;
    render();
  });
  document.querySelector("[data-order-due-date]")?.addEventListener("input", (event) => { orderDueOptions = { ...orderDueOptions, date: formatDisplayDate(event.target.value) }; });
  document.querySelector("[data-order-due-startup]")?.addEventListener("change", (event) => { orderDueOptions = { ...orderDueOptions, showAtStartup: event.target.checked }; });
  document.querySelector("[data-collection-due-date]")?.addEventListener("input", (event) => { collectionDueOptions = { ...collectionDueOptions, date: formatDisplayDate(event.target.value) }; });
  document.querySelector("[data-collection-due-startup]")?.addEventListener("change", (event) => { collectionDueOptions = { ...collectionDueOptions, showAtStartup: event.target.checked }; });
  document.querySelector("[data-collection-due-zero]")?.addEventListener("change", (event) => { collectionDueOptions = { ...collectionDueOptions, withZero: event.target.checked }; render(); });
  document.querySelector("[data-payment-due-date]")?.addEventListener("input", (event) => { paymentDueOptions = { ...paymentDueOptions, date: formatDisplayDate(event.target.value) }; });
  document.querySelector("[data-payment-due-startup]")?.addEventListener("change", (event) => { paymentDueOptions = { ...paymentDueOptions, showAtStartup: event.target.checked }; });
  document.querySelectorAll("[data-day-end-date]").forEach((field) => field.addEventListener("input", () => { dayEndSummaryOptions = { ...dayEndSummaryOptions, [field.dataset.dayEndDate]: formatDisplayDate(field.value) }; }));
  document.querySelector("[data-day-end-sales-only]")?.addEventListener("change", (event) => { dayEndSummaryOptions = { ...dayEndSummaryOptions, salesOnly: event.target.checked }; });
  document.querySelectorAll("[data-day-end-category]").forEach((field) => field.addEventListener("change", () => {
    const category = field.dataset.dayEndCategory, categories = new Set(dayEndSummaryOptions.categories);
    if (field.checked) categories.add(category); else categories.delete(category);
    dayEndSummaryOptions = { ...dayEndSummaryOptions, categories: [...categories] };
  }));
  document.querySelectorAll("[data-day-book-field]").forEach((field) => field.addEventListener(field.tagName === "SELECT" ? "change" : "input", () => {
    const key = field.dataset.dayBookField;
    dayEndBookOptions = { ...dayEndBookOptions, [key]: key === "from" || key === "to" ? formatDisplayDate(field.value) : field.value };
  }));
  document.querySelector("[data-tax-report-type]")?.addEventListener("change", (event) => { taxReportType = event.target.value; render(); });
  document.querySelector("[data-bill-report-type]")?.addEventListener("change", (event) => { billReportType = event.target.value; render(); });
  document.querySelector("[data-complimentary-report-type]")?.addEventListener("change", (event) => {
    complimentaryReportType = event.target.value;
    if (complimentaryReportType === "Stock Movement") complimentaryMovementOptions = { ...complimentaryMovementOptions, from: complimentaryMovementOptions.from || salesReportOptions.from, to: complimentaryMovementOptions.to || salesReportOptions.to, ready: false };
    render();
  });
  document.querySelector("[data-discount-voucher-filter]")?.addEventListener("change", (event) => { discountVoucherReportFilter = event.target.value; render(); });
  document.querySelectorAll("[data-complimentary-movement-field]").forEach((field) => field.addEventListener("change", () => {
    const key = field.dataset.complimentaryMovementField;
    complimentaryMovementOptions = { ...complimentaryMovementOptions, [key]: key === "from" || key === "to" ? formatDisplayDate(field.value) : field.value };
  }));
  document.querySelectorAll("[data-bill-report-filter]").forEach((field) => field.addEventListener("change", () => { billReportFilters = { ...billReportFilters, [field.dataset.billReportFilter]: field.value }; render(); }));

  document.querySelectorAll(".inline-master-form").forEach((form) => {
    form.addEventListener("submit", (event) => {
      if (sharedWorkspace && (sharedBusy || !sharedMasterSnapshot)) {
        event.preventDefault();
        return;
      }
      formHandlers[form.dataset.form](event);
    });
  });

  document.querySelectorAll("[data-card-transactions]").forEach((target) => {
    target.addEventListener("dblclick", () => openCardTransactionsModal(target));
  });

  document.querySelectorAll("[data-classic-subtab]").forEach((button) => {
    button.addEventListener("click", () => {
      const area = button.closest(".classic-entry-area");
      const panel = button.dataset.classicSubtab;
      area?.querySelectorAll("[data-classic-subtab]").forEach((item) => item.classList.toggle("active", item === button));
      area?.querySelectorAll("[data-classic-panel]").forEach((target) => {
        target.classList.toggle("is-hidden", target.dataset.classicPanel !== panel);
      });
    });
  });

  setupItemMasterModal();
  setupEntryGridCalculations();
  setupSavedLineEditing();
  setupBillEnterNavigation();
  enhanceUniversalPartyLookups();
  setupBillCustomerLookup();
  setupSalesHeaderFields();
  setupDmdReturnScreens();
  setupDmdPurchaseControls();
  setupBillAdjustmentFields();
  setupOrderAdvanceScreens();
  setupSmithWorkScreens();
  setupOpeningStockScreen();
  setupStockAdjustmentScreen();
  setupGoldDepositScreens();
  setupSampleScreens();
  setupServiceScreens();
  setupPolishingScreen();
  setupRefineryScreens();
  setupComplimentaryScreens();
  setupCustomVoucherScreen();
  setupBillwiseScreens();
  setupBankTransactionScreens();
  setupPdcScreens();
  setupCashVoucherScreens();
  setupJournalVoucherScreen();
  setupDirectEntryScreen();
  setupExpenseEntryScreen();
  applyPendingDiamondHandoff();

  document.onkeydown = (event) => {
    if (sharedWorkspace && active === "Sales" && salesView === "Sales Invoice" && ["F4", "F5", "F6", "F7"].includes(event.key) &&
        !event.altKey && !event.ctrlKey && !event.metaKey && !document.querySelector(".modal-backdrop")) {
      event.preventDefault();
      if (event.key === "F5") return openSharedOrderAdvancePicker();
      if (event.key === "F6") return sharedSalesAction("set-billing-return");
      if (sharedBusy || sharedSalePending) return;
      billingView = event.key === "F4" ? "Sales" : "Exchange";
      return render();
    }
    if (sharedWorkspace && sharedScreenConnected() && active === "Accounts" && accountView === "PDC Transactions" && event.key === "F9") {
      event.preventDefault();
      return handleAction(`save-pdc-${pdcTypeFromView(pdcView)}`);
    }
    if (sharedWorkspace && active === "Accounts" && sharedScreenConnected() && sharedVoucherConfig() && event.key === "F9") {
      event.preventDefault();
      return handleAction(`save-${sharedVoucherConfig().suffix}`);
    }
    if (sharedWorkspace && active === "Accounts" && ["Direct Entry", "Custom Voucher"].includes(accountView) && sharedVoucherConfig().draft().sharedSaved &&
        event.ctrlKey && event.key === "Delete" && !document.querySelector(".modal-backdrop")) {
      event.preventDefault();
      return sharedVoucherAction("delete");
    }
    if (sharedWorkspace && sharedScreenConnected() && ["refinery-final", "melting-issue"].includes(sharedStockDocumentKind()) && event.key === "F9") {
      event.preventDefault();
      return handleAction(`save-${sharedStockDocumentKind()}`);
    }
    if (sharedWorkspace && sharedScreenConnected() && sharedGoldKind(sharedStockDocumentKind()) && event.key === "F9") {
      event.preventDefault();
      return handleAction(stockView === "Gold Deposit" ? "save-gold-deposit" : "save-gold-withdrawal");
    }
    if (sharedWorkspace && sharedScreenConnected() && active === "Sales" && event.key === "F9") {
      event.preventDefault();
      if (salesView === "DMD Sales WholeSales") handleAction("save-dmd-wholesale");
      else if (salesView === "DMD Return/DMD OP") handleAction("save-dmd-return");
      else if (sharedOrderScreen()) handleAction(salesView === "Sales Order" ? "save-current-bill" :
        salesView === "Additional Order Advance" ? "save-order-advance" : "save-order-refund");
      else saveSharedSale();
      return;
    }
    if (sharedWorkspace && sharedScreenConnected() && active === "Purchase" && event.key === "F9") {
      event.preventDefault();
      handleAction("save-current-bill");
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      document.getElementById("search")?.focus();
    }
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "s") {
      event.preventDefault();
      active = "Schemes";
      schemeView = "Scheme Collection";
      expandedNavGroups.add("Schemes");
      renderScreen();
    }
  };
}

