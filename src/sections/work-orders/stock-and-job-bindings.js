function setupStockAdjustmentScreen() {
  document.querySelectorAll("[data-stock-adjust-field]").forEach((field) => {
    field.addEventListener("input", () => updateStockAdjustmentDraftField(field.dataset.stockAdjustField, field.value));
    field.addEventListener("change", () => {
      updateStockAdjustmentDraftField(field.dataset.stockAdjustField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
}

function setupOpeningStockScreen() {
  document.querySelectorAll("[data-opening-stock-date]").forEach((field) => {
    const update = () => updateOpeningStockDate(field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
  document.querySelectorAll("[data-opening-stock-row]").forEach((field) => {
    const update = () => updateOpeningStockLine(Number(field.dataset.openingStockRow), field.dataset.openingStockField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      render();
    });
  });
}

function setupGoldDepositScreens() {
  document.querySelectorAll("[data-gold-deposit-field], [data-gold-withdrawal-field]").forEach((field) => {
    const type = field.dataset.goldWithdrawalField ? "Withdrawal" : "Deposit";
    const key = field.dataset.goldWithdrawalField || field.dataset.goldDepositField;
    const update = () => updateGoldDepositDraftField(type, key, field.type === "checkbox" ? field.checked : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
}

function setupSampleScreens() {
  document.querySelectorAll("[data-sample-view]").forEach((button) => {
    button.addEventListener("click", () => {
      sampleWorkView = button.dataset.sampleView;
      if (sharedWorkspace) return refreshSharedWorkspace("Work Orders");
      renderOperationalKeepingEntry();
    });
  });
  document.querySelectorAll("[data-sample-issue-field], [data-sample-return-field]").forEach((field) => {
    const type = field.dataset.sampleReturnField ? "Return" : "Issue";
    const key = field.dataset.sampleReturnField || field.dataset.sampleIssueField;
    const update = () => updateSampleDraftField(type, key, field.type === "checkbox" ? field.checked : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
}

function setupServiceScreens() {
  document.querySelectorAll("[data-service-view]").forEach((button) => {
    button.addEventListener("click", () => {
      serviceWorkView = button.dataset.serviceView;
      if (sharedWorkspace) return renderScreen();
      renderOperationalKeepingEntry();
    });
  });
  document.querySelectorAll("[data-service-field]").forEach((field) => {
    const update = () => updateServiceDraftField(currentServiceType(), field.dataset.serviceField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll(".service-job-entry tr").forEach((row) => {
    const recalc = () => updateServicePreview(row, readServiceEntryLine(row));
    row.querySelectorAll("[data-line-field]").forEach((field) => {
      field.addEventListener("input", recalc);
      field.addEventListener("change", recalc);
      field.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        appendEntryLine(row);
      });
    });
    recalc();
  });
  document.querySelectorAll("[data-service-line-field]").forEach((field) => {
    const update = () => updateServiceLineField(currentServiceType(), Number(field.dataset.index), field.dataset.serviceLineField, field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
}

function setupPolishingScreen() {
  document.querySelectorAll("[data-polishing-field]").forEach((field) => {
    const update = () => updatePolishingDraftField(field.dataset.polishingField, field.type === "checkbox" ? field.checked : field.value);
    field.addEventListener("input", update);
    field.addEventListener("change", () => {
      update();
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
}

function setupSmithWorkScreens() {
  document.querySelectorAll("[data-smith-work-view]").forEach((button) => {
    button.addEventListener("click", () => {
      smithWorkView = button.dataset.smithWorkView;
      if (sharedWorkspace) return renderScreen();
      renderOperationalKeepingEntry();
    });
  });
  document.querySelectorAll("[data-smith-field]").forEach((field) => {
    field.addEventListener("input", () => updateSmithWorkDraftField(field.dataset.smithField, field.value));
    field.addEventListener("change", () => {
      updateSmithWorkDraftField(field.dataset.smithField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-smith-check]").forEach((field) => {
    field.addEventListener("change", () => {
      smithWorkDraft = normalizeSmithWorkOrder(smithWorkDraft || defaultSmithWorkOrder());
      smithWorkDraft[field.dataset.smithCheck] = field.checked;
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-cash-smith-field]").forEach((field) => {
    field.addEventListener("input", () => updateCashSmithDraftField(field.dataset.cashSmithField, field.value));
    field.addEventListener("change", () => {
      updateCashSmithDraftField(field.dataset.cashSmithField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-cash-smith-check]").forEach((field) => {
    field.addEventListener("change", () => {
      cashWeightSmithDraft = normalizeCashWeightSmith(cashWeightSmithDraft || defaultCashWeightSmith());
      cashWeightSmithDraft[field.dataset.cashSmithCheck] = field.checked;
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-jeweller-field]").forEach((field) => {
    field.addEventListener("input", () => updateJewellerWorkDraftField(field.dataset.jewellerField, field.value));
    field.addEventListener("change", () => {
      updateJewellerWorkDraftField(field.dataset.jewellerField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-jeweller-check]").forEach((field) => {
    field.addEventListener("change", () => {
      jewellerWorkDraft = normalizeJewellerWorkOrder(jewellerWorkDraft || defaultJewellerWorkOrder());
      jewellerWorkDraft[field.dataset.jewellerCheck] = field.checked;
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-cash-jeweller-field]").forEach((field) => {
    field.addEventListener("input", () => updateCashJewellerDraftField(field.dataset.cashJewellerField, field.value));
    field.addEventListener("change", () => {
      updateCashJewellerDraftField(field.dataset.cashJewellerField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-cash-jeweller-check]").forEach((field) => {
    field.addEventListener("change", () => {
      cashWeightJewellerDraft = normalizeCashWeightJeweller(cashWeightJewellerDraft || defaultCashWeightJeweller());
      cashWeightJewellerDraft[field.dataset.cashJewellerCheck] = field.checked;
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
}

function setupRefineryScreens() {
  document.querySelectorAll("[data-refinery-view]").forEach((button) => {
    button.addEventListener("click", () => {
      refineryView = button.dataset.refineryView;
      if (sharedWorkspace) return renderScreen();
      renderOperationalKeepingEntry();
    });
  });
  document.querySelectorAll("[data-refinery-return-view]").forEach((button) => {
    button.addEventListener("click", () => {
      refineryReturnView = button.dataset.refineryReturnView;
      renderOperationalKeepingEntry();
    });
  });
  document.querySelectorAll("[data-refinery-final-view]").forEach((button) => {
    button.addEventListener("click", () => {
      refineryFinalView = button.dataset.refineryFinalView;
      renderOperationalKeepingEntry();
    });
  });
  document.querySelectorAll("[data-melting-return-view]").forEach((button) => {
    button.addEventListener("click", () => {
      meltingReturnView = button.dataset.meltingReturnView;
      renderOperationalKeepingEntry();
    });
  });
  document.querySelectorAll("[data-refinery-issue-field]").forEach((field) => {
    field.addEventListener("input", () => updateRefineryIssueDraftField(field.dataset.refineryIssueField, field.value));
    field.addEventListener("change", () => {
      updateRefineryIssueDraftField(field.dataset.refineryIssueField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-refinery-return-field]").forEach((field) => {
    field.addEventListener("input", () => updateRefineryReturnDraftField(field.dataset.refineryReturnField, field.value));
    field.addEventListener("change", () => {
      updateRefineryReturnDraftField(field.dataset.refineryReturnField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-refinery-final-field]").forEach((field) => {
    field.addEventListener("input", () => updateRefineryFinalDraftField(field.dataset.refineryFinalField, field.value));
    field.addEventListener("change", () => {
      updateRefineryFinalDraftField(field.dataset.refineryFinalField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-refinery-return-line-field]").forEach((field) => {
    field.addEventListener("input", () => updateRefineryReturnLineField(field.dataset.index, field.dataset.refineryReturnLineField, field.value));
    field.addEventListener("change", () => {
      updateRefineryReturnLineField(field.dataset.index, field.dataset.refineryReturnLineField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-refinery-final-line-field]").forEach((field) => {
    field.addEventListener("input", () => updateRefineryFinalLineField(field.dataset.index, field.dataset.refineryFinalLineField, field.value));
    field.addEventListener("change", () => {
      updateRefineryFinalLineField(field.dataset.index, field.dataset.refineryFinalLineField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-melting-issue-field]").forEach((field) => {
    field.addEventListener("input", () => updateMeltingIssueDraftField(field.dataset.meltingIssueField, field.value));
    field.addEventListener("change", () => {
      updateMeltingIssueDraftField(field.dataset.meltingIssueField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-melting-return-field]").forEach((field) => {
    field.addEventListener("input", () => updateMeltingReturnDraftField(field.dataset.meltingReturnField, field.value));
    field.addEventListener("change", () => {
      updateMeltingReturnDraftField(field.dataset.meltingReturnField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
  document.querySelectorAll("[data-melting-return-line-field]").forEach((field) => {
    field.addEventListener("input", () => updateMeltingReturnLineField(field.dataset.index, field.dataset.meltingReturnLineField, field.value));
    field.addEventListener("change", () => {
      updateMeltingReturnLineField(field.dataset.index, field.dataset.meltingReturnLineField, field.value);
      if((field.dataset.refineryReturnField||field.dataset.refineryFinalField||field.dataset.meltingReturnField)==='pendingIssueId')render();else updateOperationalTotalsPreview();
    });
  });
}

function updateSmithWorkDraftField(field, value) {
  smithWorkDraft = normalizeSmithWorkOrder(smithWorkDraft || defaultSmithWorkOrder());
  const numericFields = ["addition", "discount", "cashPayment", "gstPct"];
  smithWorkDraft[field] = numericFields.includes(field) ? parseEntryNumber(value) : value;
  if (field === "smithName") {
    const smith = (state.parties || []).find((party) => party.type === "Smith" && party.name === value);
    if (smith) smithWorkDraft.smithCode = smith.customerCode || smith.customerId || smithWorkDraft.smithCode;
  }
}

function updateCashSmithDraftField(field, value) {
  cashWeightSmithDraft = normalizeCashWeightSmith(cashWeightSmithDraft || defaultCashWeightSmith());
  cashWeightSmithDraft[field] = value;
  if (field === "partyName") {
    const smith = (state.parties || []).find((party) => party.type === "Smith" && party.name === value);
    if (smith) cashWeightSmithDraft.partyCode = smith.customerCode || smith.customerId || cashWeightSmithDraft.partyCode;
  }
}

function updateJewellerWorkDraftField(field, value) {
  jewellerWorkDraft = normalizeJewellerWorkOrder(jewellerWorkDraft || defaultJewellerWorkOrder());
  const numericFields = ["addition", "discount", "cashPayment", "gstPct"];
  jewellerWorkDraft[field] = numericFields.includes(field) ? parseEntryNumber(value) : value;
  if (field === "jewellerName") {
    const jeweller = (state.parties || []).find((party) => party.type === "Jeweller" && party.name === value);
    if (jeweller) jewellerWorkDraft.jewellerCode = jeweller.customerCode || jeweller.customerId || jewellerWorkDraft.jewellerCode;
  }
}

function updateCashJewellerDraftField(field, value) {
  cashWeightJewellerDraft = normalizeCashWeightJeweller(cashWeightJewellerDraft || defaultCashWeightJeweller());
  cashWeightJewellerDraft[field] = value;
  if (field === "partyName") {
    const jeweller = (state.parties || []).find((party) => party.type === "Jeweller" && party.name === value);
    if (jeweller) cashWeightJewellerDraft.partyCode = jeweller.customerCode || jeweller.customerId || cashWeightJewellerDraft.partyCode;
  }
}

function updateStockAdjustmentDraftField(field, value) {
  stockAdjustmentDraft = normalizeStockAdjustment(stockAdjustmentDraft || defaultStockAdjustment());
  stockAdjustmentDraft[field] = value;
}

function updateOpeningStockDate(value) {
  openingStockDraft = normalizeOpeningStockEntry(openingStockDraft || defaultOpeningStockEntry(value));
  openingStockDraft.openingDate = value || financialYearOpeningDate();
  openingStockDraft.financialYear = financialYear(openingStockDraft.openingDate);
}

function updateOpeningStockLine(index, field, value) {
  openingStockDraft = normalizeOpeningStockEntry(openingStockDraft || defaultOpeningStockEntry());
  const line = { ...(openingStockDraft.lines[index] || {}), [field]: parseEntryNumber(value) };
  openingStockDraft.lines[index] = recalculateOpeningStockLine(line);
}

function updateGoldDepositDraftField(type, field, value) {
  const isWithdrawal = type === "Withdrawal";
  const draft = normalizeGoldDeposit((isWithdrawal ? goldWithdrawalDraft : goldDepositDraft) || defaultGoldDeposit(type), type);
  const numericFields = ["balanceWeight", "balanceAmount"];
  if (field === "byAmount") draft.byAmount = Boolean(value);
  else draft[field] = numericFields.includes(field) ? parseEntryNumber(value) : value;
  const totals = goldDepositFinancials(draft);
  draft.totalWeight = totals.totalWeight;
  draft.totalAmount = totals.totalAmount;
  draft.balanceWeight = totals.totalWeight;
  draft.balanceAmount = totals.totalAmount;
  if (isWithdrawal) goldWithdrawalDraft = draft;
  else goldDepositDraft = draft;
}

function updateSampleDraftField(type, field, value) {
  const isReturn = type === "Return";
  const draft = normalizeSample((isReturn ? sampleReturnDraft : sampleIssueDraft) || defaultSample(type), type);
  if (field === "selectJeweller" || field === "showRate") draft[field] = Boolean(value);
  else draft[field] = value;
  if (field === "jewellerName") {
    const jeweller = (state.parties || []).find((party) => party.type === "Jeweller" && party.name === value);
    if (jeweller) draft.jewellerCode = jeweller.customerCode || jeweller.customerId || draft.jewellerCode;
  }
  if (isReturn) sampleReturnDraft = draft;
  else sampleIssueDraft = draft;
}

function updatePolishingDraftField(field, value) {
  polishingDraft = normalizePolishingEntry(polishingDraft || defaultPolishingEntry());
  if (field === "hasParty") polishingDraft[field] = Boolean(value);
  else polishingDraft[field] = value;
}

function updateRefineryIssueDraftField(field, value) {
  refineryIssueDraft = normalizeRefineryIssue(refineryIssueDraft || defaultRefineryIssue());
  refineryIssueDraft[field] = ["expectedTouch"].includes(field) ? parseEntryNumber(value) : value;
}

function updateRefineryReturnDraftField(field, value) {
  if(field==="pendingIssueId"&&refineryReturnDraft?.pendingIssueId!==value&&state[operationalConfig("refineryReturn").collection]?.some(record=>record.id===refineryReturnDraft?.id))refineryReturnDraft=freshOperationalRecord(operationalConfig("refineryReturn"));
  refineryReturnDraft = normalizeRefineryReturn(refineryReturnDraft || defaultRefineryReturn());
  refineryReturnDraft[field] = value;
  if (field === "pendingIssueId") {
    const issue = selectedRefineryIssue(value);
    refineryReturnDraft.lines = issue ? issue.lines.map(defaultRefineryReturnLine) : [];
  }
}

function updateRefineryFinalDraftField(field, value) {
  if(field==="pendingIssueId"&&refineryFinalDraft?.pendingIssueId!==value&&state[operationalConfig("refineryFinal").collection]?.some(record=>record.id===refineryFinalDraft?.id))refineryFinalDraft=freshOperationalRecord(operationalConfig("refineryFinal"));
  refineryFinalDraft = normalizeRefineryFinalReturn(refineryFinalDraft || defaultRefineryFinalReturn());
  const numericFields = ["expectedTouch", "diffTouch", "refinerCharge", "addition", "discount", "cashPaid"];
  refineryFinalDraft[field] = numericFields.includes(field) ? parseEntryNumber(value) : value;
  if (field === "pendingIssueId") {
    const returnRecord = (state.refineryReturns || []).find((item) => item.pendingIssueId === value);
    const issue = selectedRefineryIssue(value);
    refineryFinalDraft.expectedTouch = issue?.expectedTouch || refineryFinalDraft.expectedTouch;
    refineryFinalDraft.lines = returnRecord?.lines?.length ? returnRecord.lines.map(defaultRefineryFinalLine) : issue?.lines?.map(defaultRefineryFinalLine) || [];
  }
}

function updateRefineryReturnLineField(index, field, value) {
  refineryReturnDraft = normalizeRefineryReturn(refineryReturnDraft || defaultRefineryReturn());
  const line = refineryReturnDraft.lines[Number(index)];
  if (!line) return;
  line[field] = field === "itemName" ? value : parseEntryNumber(value);
  refineryReturnDraft.lines[Number(index)] = normalizeRefineryReturnLine(line);
}

function updateRefineryFinalLineField(index, field, value) {
  refineryFinalDraft = normalizeRefineryFinalReturn(refineryFinalDraft || defaultRefineryFinalReturn());
  const line = refineryFinalDraft.lines[Number(index)];
  if (!line) return;
  line[field] = field === "itemName" ? value : parseEntryNumber(value);
  refineryFinalDraft.lines[Number(index)] = normalizeRefineryFinalLine(line);
  refineryFinalDraft = normalizeRefineryFinalReturn(refineryFinalDraft);
}

function updateMeltingIssueDraftField(field, value) {
  meltingIssueDraft = normalizeMeltingIssue(meltingIssueDraft || defaultMeltingIssue());
  meltingIssueDraft[field] = value;
}

function updateMeltingReturnDraftField(field, value) {
  if(field==="pendingIssueId"&&meltingReturnDraft?.pendingIssueId!==value&&state[operationalConfig("meltingReturn").collection]?.some(record=>record.id===meltingReturnDraft?.id))meltingReturnDraft=freshOperationalRecord(operationalConfig("meltingReturn"));
  meltingReturnDraft = normalizeMeltingReturn(meltingReturnDraft || defaultMeltingReturn());
  const numericFields = ["refinerCharge", "addition", "discount", "cashPaid"];
  meltingReturnDraft[field] = numericFields.includes(field) ? parseEntryNumber(value) : value;
  if (field === "pendingIssueId") {
    const issue = selectedMeltingIssue(value);
    meltingReturnDraft.lines = issue ? issue.lines.map(defaultMeltingReturnLine) : [];
  }
}

function updateMeltingReturnLineField(index, field, value) {
  meltingReturnDraft = normalizeMeltingReturn(meltingReturnDraft || defaultMeltingReturn());
  const line = meltingReturnDraft.lines[Number(index)];
  if (!line) return;
  line[field] = field === "itemName" ? value : parseEntryNumber(value);
  meltingReturnDraft.lines[Number(index)] = normalizeMeltingReturnLine(line);
}

