function setupOrderAdvanceScreens() {
  document.querySelectorAll("[data-order-advance-field]").forEach((field) => {
    field.addEventListener("input", () => {
      updateOrderAdvanceDraft(orderAdvanceDraft, field.dataset.orderAdvanceField, field.value);
      updateOrderAdvanceLive("advance");
    });
    field.addEventListener("change", () => {
      updateOrderAdvanceDraft(orderAdvanceDraft, field.dataset.orderAdvanceField, field.value);
      render();
    });
  });
  document.querySelectorAll("[data-order-refund-field]").forEach((field) => {
    field.addEventListener("input", () => {
      updateOrderAdvanceDraft(orderAdvanceRefundDraft, field.dataset.orderRefundField, field.value);
      updateOrderAdvanceLive("refund");
    });
    field.addEventListener("change", () => {
      updateOrderAdvanceDraft(orderAdvanceRefundDraft, field.dataset.orderRefundField, field.value);
      render();
    });
  });
}

function setupDmdReturnScreens() {
  document.querySelectorAll("[data-dmd-return-field]").forEach((field) => {
    field.addEventListener("change", () => {
      state.dmdReturns ||= [normalizeDmdReturnBill()];
      const bill = normalizeDmdReturnBill({ ...state.dmdReturns[0], [field.dataset.dmdReturnField]: field.value });
      state.dmdReturns[0] = bill;
      render();
    });
  });
}

function setupBillCustomerLookup() {
  document.querySelectorAll("[data-party-lookup-toggle]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      const bill = currentCustomerBill(checkbox.closest(".classic-billing-shell, .transaction-entry-header"));
      if (!bill) return;
      bill.partyChecked = checkbox.checked;
      saveState();
      render();
    });
  });
  document.querySelectorAll("[data-customer-field]").forEach((field) => {
    field.addEventListener("input", () => updateCurrentCustomerField(field));
    field.addEventListener("change", () => {
      updateCurrentCustomerField(field);
      const bill = currentCustomerBill(field.closest(".classic-billing-shell, .transaction-entry-header"));
      const match = findCustomerLookupMatch(field.value, Boolean(bill?.partyChecked), partyLookupTypes(field));
      if (match) {
        applyCustomerToCurrentBill(match, field.closest(".classic-billing-shell, .transaction-entry-header"));
        render();
      }
    });
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      const bill = currentCustomerBill(field.closest(".classic-billing-shell, .transaction-entry-header"));
      const match = findCustomerLookupMatch(field.value, Boolean(bill?.partyChecked), partyLookupTypes(field));
      if (!match) return;
      event.preventDefault();
      applyCustomerToCurrentBill(match, field.closest(".classic-billing-shell, .transaction-entry-header"));
      render();
    });
  });
}

function setupSalesHeaderFields() {
  document.querySelectorAll("[data-header-field]").forEach((field) => field.addEventListener("change", () => {
    const record = captureSalesHeaderFields();
    if (record) render();
  }));
  document.querySelectorAll("[data-sales-payment-field]").forEach((field) => field.addEventListener(sharedWorkspace ? "input" : "change", () => {
    const bill = state.bills?.[0];
    if (!bill) return;
    const key = field.dataset.salesPaymentField;
    const value = Math.max(0, parseEntryNumber(field.value));
    if (key === "flatDiscount") {
      bill.discount = value;
      bill.totals = { ...bill.totals, flatDiscount: value };
    } else {
      bill.paymentBreakup = { ...normalizePaymentBreakup(bill.paymentBreakup), [key]: value };
      bill.paid = 0;
      bill.totals = { ...bill.totals, cashReceived: 0 };
    }
    applyBillFinancials(bill);
    saveState();
    if (sharedWorkspace) return refreshLiveSalesTotals(field.closest(".classic-billing-shell"));
    render();
  }));
}

function refreshLiveSalesTotals(shell) {
  const bottom = shell?.querySelector(".billing-bottom");
  const bill = state.bills[0];
  if (!bottom || !bill || bill.saved || salesView !== "Sales Invoice") return;
  const preview = structuredClone(bill);
  capturePendingStockEntry(preview, { allowEmpty: true });
  const template = document.createElement("template");
  template.innerHTML = billingTotals(preview);
  const replacement = template.content.firstElementChild;
  const readouts = (root) => [...root.querySelectorAll(".readout")].filter((row) => row.querySelector("strong"));
  const oldRows = readouts(bottom);
  const newRows = readouts(replacement);
  const balance = oldRows.pop();
  const newBalance = newRows.pop();
  const refund = (row) => row?.querySelector("span").textContent === "Refund Amount";
  if (refund(oldRows.at(-1))) oldRows.pop().remove();
  if (refund(newRows.at(-1))) balance.before(newRows.pop());
  oldRows.forEach((row, index) => {
    row.querySelector("strong").textContent = newRows[index].querySelector("strong").textContent;
  });
  balance.querySelector("span").textContent = newBalance.querySelector("span").textContent;
  balance.querySelector("strong").textContent = newBalance.querySelector("strong").textContent;
}

function updateCurrentCustomerField(field) {
  const bill = currentCustomerBill(field.closest(".classic-billing-shell, .transaction-entry-header"));
  if (!bill) return;
  const key = field.dataset.customerField;
  const value = field.value;
  if (key === "customer") {
    bill.customer = value;
    bill.partyName = value;
    if (field.closest(".diamond-purchase-shell, .dmd-stone-purchase-shell")) bill.supplierSmith = value;
  } else if (key === "customerId") {
    bill.customerId = value;
    bill.customerCode = value;
    bill.partyId = value;
  } else {
    bill[key] = value;
  }
}

function findCustomerLookupMatch(value = "", includeAll = false, types = ["Customer"]) {
  const key = String(value || "").trim().toLowerCase();
  if (!key) return null;
  return (state.parties || []).find((party) => {
    if (!includeAll && !types.includes(party.type)) return false;
    return [party.customerCode, party.id, party.name, party.phone, party.mobile].some((candidate) => String(candidate || "").trim().toLowerCase() === key);
  }) || null;
}

function currentCustomerBill(scope) {
  if (scope?.closest?.(".sales-order-shell") || scope?.classList?.contains("sales-order-header")) return salesOrderBill();
  if (scope?.closest?.(".diamond-purchase-return-shell")) return state.diamondPurchaseReturns?.[0];
  if (scope?.closest?.(".diamond-purchase-shell")) return state.diamondPurchases?.[0];
  if (scope?.closest?.(".dmd-stone-purchase-shell")) return state.dmdStonePurchases?.[0];
  if (scope?.closest?.(".direct-purchase-return-shell")) return state.directPurchaseReturns?.[0];
  if (scope?.closest?.(".direct-purchase-shell")) return state.directPurchases?.[0];
  if (scope?.closest?.(".dmd-return-shell")) return state.dmdReturns?.[0];
  if (scope?.closest?.(".dmd-wholesale-shell")) return state.dmdWholesales?.[0];
  if (scope?.closest?.(".purchase-entry-shell")) return purchaseBill();
  if (scope?.closest?.(".gold-deposit-shell")) return stockView === "Gold Withdrawal" ? goldWithdrawalDraft : goldDepositDraft;
  if (scope?.closest?.(".service-job-shell")) return activeServiceDraft();
  if (scope?.closest?.(".cash-weight-smith-shell")) return cashWeightSmithDraft;
  if (scope?.closest?.(".cash-weight-jeweller-shell")) return cashWeightJewellerDraft;
  if (scope?.closest?.(".jeweller-work-shell")) return jewellerWorkDraft;
  if (scope?.closest?.(".smith-work-shell")) return smithWorkDraft;
  return state.bills?.[0] || null;
}

function applyCustomerToCurrentBill(customer, scope) {
  const bill = currentCustomerBill(scope);
  if (!bill) return;
  const code = customer.customerCode || customer.customerId || customer.id || "";
  bill.customerId = code;
  bill.customerCode = code;
  bill.partyId = code;
  bill.customer = customer.name || "";
  bill.partyName = customer.name || "";
  if (scope?.closest?.(".diamond-purchase-shell, .dmd-stone-purchase-shell")) bill.supplierSmith = customer.name || "";
  bill.address = customer.address || "";
  bill.phone = customer.phone || customer.mobile || "";
  bill.customerMobile = customer.mobile || customer.phone || "";
  bill.customerEmail = customer.email || "";
  bill.customerPlace = customer.place || "";
  bill.customerCity = customer.city || "";
  bill.customerState = customer.state || bill.customerState || "KERALA";
  bill.customerCountry = customer.country || bill.customerCountry || "INDIA";
  bill.customerPanGst = customer.panGst || customer.gstin || "";
  bill.customerPinCode = customer.pinCode || "";
  state.audit.unshift(audit(`Loaded customer ${customer.name || code}`));
  saveState();
}

function updateOrderAdvanceDraft(draft, field, value) {
  const numericFields = ["goldRateGram", "goldRateEightGram", "advanceAmount", "refundAmount"];
  draft[field] = numericFields.includes(field) ? parseEntryNumber(value) : value;
}

function updateOrderAdvanceLive(type) {
  const draft = type === "refund" ? orderAdvanceRefundDraft : orderAdvanceDraft;
  const order = findSalesOrderForAdvance(draft.pickOrder);
  const summary = orderAdvanceSummary(order, draft, type);
  document.querySelectorAll("[data-order-live]").forEach((target) => {
    const key = target.dataset.orderLive;
    if (key === "draftTotalAmount") target.value = moneyValue(summary.draftTotalAmount);
    if (key === "balance") target.value = moneyValue(summary.balance);
    if (key === "netAdvance") target.value = moneyValue(summary.netAdvance);
  });
}

function setupEntryGridCalculations() {
  document.querySelectorAll(".classic-entry-grid table tbody tr").forEach((row) => {
    if (row.closest(".service-job-entry")) return;
    const section = entrySectionForRow(row);
    const recalc = () => {
      if (row.closest(".smith-work-entry")) {
        updateSmithWorkPreview(row, readSmithWorkEntryLine(row));
        return;
      }
      if (row.closest(".cash-smith-entry")) {
        updateCashWeightSmithPreview(row, readCashWeightSmithEntryLine(row));
        return;
      }
      if (row.closest(".jeweller-work-entry")) {
        updateJewellerWorkPreview(row, readJewellerWorkEntryLine(row));
        return;
      }
      if (row.closest(".cash-jeweller-entry")) {
        updateCashWeightJewellerPreview(row, readCashWeightJewellerEntryLine(row));
        return;
      }
      if (row.closest(".stock-adjustment-entry")) {
        updateStockAdjustmentPreview(row, readStockAdjustmentEntryLine(row));
        return;
      }
      if (row.closest(".gold-deposit-entry")) {
        updateGoldDepositPreview(row, readGoldDepositEntryLine(row));
        return;
      }
      if (row.closest(".polishing-item-entry")) {
        updatePolishingPreview(row, readPolishingEntryLine(row));
        return;
      }
      if (row.closest(".polishing-stone-entry")) {
        updatePolishingStonePreview(row, readPolishingStoneEntryLine(row));
        return;
      }
      if (row.closest(".sample-entry")) {
        updateSamplePreview(row, readSampleEntryLine(row));
        return;
      }
      if (row.closest(".refinery-issue-entry")) {
        updateRefineryIssuePreview(row, readRefineryIssueEntryLine(row));
        return;
      }
      if (row.closest(".melting-issue-entry")) {
        updateMeltingIssuePreview(row, readMeltingIssueEntryLine(row));
        return;
      }
      if (row.closest(".dmd-return-entry")) {
        updateDmdReturnPreview(row, readDmdReturnEntryLine(row));
        return;
      }
      if (row.closest(".dmd-return-ornament")) {
        updateDmdWholesalePreview(row, readDmdWholesaleEntryLine(row));
        return;
      }
      if (row.closest(".dmd-return-stone")) {
        updateDmdStonePreview(row, readDmdStoneEntryLine(row));
        return;
      }
      if (row.closest(".dmd-wholesale-ornament")) {
        updateDmdWholesalePreview(row, readDmdWholesaleEntryLine(row));
        return;
      }
      if (row.closest(".dmd-wholesale-entry")) {
        updateDmdReturnPreview(row, readDmdReturnEntryLine(row));
        return;
      }
      if (row.closest(".dmd-wholesale-stone")) {
        updateDmdStonePreview(row, readDmdStoneEntryLine(row));
        return;
      }
      if (row.closest(".diamond-purchase-ornament")) {
        updateDmdWholesalePreview(row, readDmdWholesaleEntryLine(row));
        updateDiamondPurchaseInvoicePreview();
        return;
      }
      if (row.closest(".diamond-purchase-stone")) {
        updateDmdStonePreview(row, readDmdPurchaseStoneEntryLine(row));
        updateDiamondPurchaseInvoicePreview();
        return;
      }
      if (row.closest(".diamond-purchase-return-ornament")) {
        updateDiamondPurchaseReturnPreview(row, readDiamondPurchaseReturnEntryLine(row));
        return;
      }
      if (row.closest(".diamond-purchase-return-stone")) {
        updateDmdStonePreview(row, readDmdPurchaseStoneEntryLine(row));
        return;
      }
      if (row.closest(".dmd-stone-purchase")) {
        updateDmdStonePreview(row, readDmdStonePurchaseEntryLine(row));
        updateDmdStonePurchaseInvoicePreview();
        return;
      }
      if (row.closest(".direct-purchase-return")) {
        updateDirectPurchasePreview(row, readDirectPurchaseEntryLine(row));
        return;
      }
      if (row.closest(".direct-purchase")) {
        updateDirectPurchasePreview(row, readDirectPurchaseEntryLine(row));
        return;
      }
      const line = readEntryLine(row, section);
      const outputs = {
        net: grams(line.net),
        totalMc: money(line.totalMc),
        makingCharge: money(line.makingCharge),
        tax: money(line.tax),
        itemTotal: money(line.itemTotal),
        amount: money(line.amount || line.itemTotal)
      };
      Object.entries(outputs).forEach(([field, value]) => {
        const output = row.querySelector(`[data-line-output="${field}"]`);
        if (output) output.textContent = value;
      });
      
      const inputsToUpdate = {
        item: line.item || "",
        itemCode: line.itemCode || line.item || "",
        itemName: line.itemName || "",
        va: numericValue(line.va, 2),
        lessWeight: numericValue(line.lessWeight),
        touchLess: numericValue(line.touchLess),
        mcPerGm: numericValue(line.mcPerGm, 2),
        totalMc: moneyValue(line.totalMc),
        makingCharge: moneyValue(line.makingCharge)
      };
      Object.entries(inputsToUpdate).forEach(([field, value]) => {
        const input = row.querySelector(`[data-line-field="${field}"]`);
        if (input && document.activeElement !== input) {
          input.value = value;
        }
      });
      
      updateEntryPreviewTotals(row, line, section);
    };
    row.querySelectorAll("[data-line-field]").forEach((input) => {
      input.addEventListener("input", recalc);
      input.addEventListener("change", recalc);
    });
    row.querySelectorAll("[data-line-field]").forEach((input) => {
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        const rowFields = [...row.querySelectorAll("[data-line-field]")].filter((field) => !field.disabled && !field.readOnly);
        const fieldIndex = rowFields.indexOf(input);
        const nextField = rowFields[fieldIndex + 1];
        if (nextField) {
          nextField.focus();
          nextField.select?.();
        } else {
          appendEntryLine(row);
        }
      });
    });
    recalc();
  });
}

function setupBillEnterNavigation() {
  document.querySelectorAll(".classic-billing-shell, .transaction-entry-header").forEach((scope) => {
    scope.querySelectorAll("input, select, textarea").forEach((field) => {
      if (field.dataset.lineField || field.readOnly || field.disabled) return;
      field.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.shiftKey) return;
        event.preventDefault();
        moveToNextBillField(field);
      });
    });
  });
}

function billEntryFields(scope) {
  return [...scope.querySelectorAll("input, select, textarea")]
    .filter((field) => !field.disabled && !field.readOnly && field.type !== "hidden" && field.offsetParent !== null);
}

function moveToNextBillField(currentField, onLastField) {
  const scope = currentField.closest(".classic-billing-shell") || currentField.closest(".modal") || document;
  const fields = billEntryFields(scope);
  const index = fields.indexOf(currentField);
  const next = fields[index + 1];
  if (next) {
    next.focus();
    next.select?.();
    return true;
  }
  onLastField?.();
  return false;
}

function updateEntryPreviewTotals(row, line, section) {
  const area = row.closest(".classic-entry-area");
  const shell = row.closest(".classic-billing-shell");
  const strip = area?.nextElementSibling?.classList?.contains("classic-total-strip") ? area.nextElementSibling : null;
  const baseRows = entryRowsForTotals(row, section);
  const previewRows = [...baseRows, line].filter(Boolean);
  if (strip) {
    const setTotal = (label, value) => {
      const input = strip.querySelector(`[data-total-value="${label}"]`);
      if (input) input.value = value;
    };
    setTotal("Total", numericValue(sumField(previewRows, "qty"), 0));
    setTotal("Gross", grams(sumField(previewRows, "gross")));
    setTotal("Stone", grams(sumField(previewRows, "stone")));
    setTotal("Wastage", grams(sumField(previewRows, "wastage")));
    setTotal("Net", grams(sumField(previewRows, "net")));
    
    const labelKey = row.closest(".purchase-return") 
      ? "Purchase Return Total" 
      : row.closest(".purchase-entry") 
        ? "Purchase Total" 
        : row.closest(".sales-order-shell") && section === "order"
          ? "Sales Order Total"
          : `${capitalize(section)} Total`;
        
    setTotal(labelKey, money(sumLines(previewRows)));
  }
  const returnTotal = shell?.querySelector(".return-bottom .total-block .readout strong");
  if (returnTotal && section === "return") returnTotal.textContent = money(sumLines(previewRows));
  if (sharedWorkspace && active === "Sales") refreshLiveSalesTotals(shell);
}

function entryRowsForTotals(row, section) {
  const bill = row.closest(".sales-order-shell") ? salesOrderBill() : row.closest(".purchase-entry, .purchase-return") ? purchaseBill() : state.bills[0] || {};
  let sectionKey = section;
  if (row.closest(".purchase-entry, .purchase-return")) sectionKey = "exchange";
  if (row.closest(".sales-order-shell") && section === "order") sectionKey = "sales";
  const rows = bill.sections?.[sectionKey] || [];
  return rows.map((item) => normalizeBillLine(item, 0, bill, section === "purchase" ? "purchase" : sectionKey));
}

function capitalize(value) {
  return String(value || "").charAt(0).toUpperCase() + String(value || "").slice(1);
}

function entrySectionForRow(row) {
  if (row.closest(".dmd-return-entry")) return "dmd-return";
  if (row.closest(".dmd-return-ornament")) return "dmd-return-ornament";
  if (row.closest(".dmd-return-stone")) return "dmd-return-stone";
  if (row.closest(".dmd-wholesale-entry")) return "dmd-wholesale-entry";
  if (row.closest(".dmd-wholesale-ornament")) return "dmd-wholesale";
  if (row.closest(".dmd-wholesale-stone")) return "dmd-stone";
  if (row.closest(".diamond-purchase-ornament")) return "diamond-purchase-ornament";
  if (row.closest(".diamond-purchase-stone")) return "diamond-purchase-stone";
  if (row.closest(".diamond-purchase-return-ornament")) return "diamond-purchase-return-ornament";
  if (row.closest(".diamond-purchase-return-stone")) return "diamond-purchase-return-stone";
  if (row.closest(".dmd-stone-purchase")) return "dmd-stone-purchase";
  if (row.closest(".direct-purchase-return")) return "direct-purchase-return";
  if (row.closest(".direct-purchase")) return "direct-purchase";
  if (row.closest(".purchase-entry, .purchase-return")) return "purchase";
  if (row.closest(".sales-order-shell")) {
    if (salesOrderView === "Exchange") return "exchange";
    if (salesOrderView === "Return") return "return";
    return "order";
  }
  if (row.closest(".sales-return")) return "return";
  return billingView.toLowerCase();
}

function setupSavedLineEditing() {
  document.querySelectorAll("[data-edit-line-scope]").forEach((row) => {
    row.addEventListener("dblclick", () => loadSavedLineIntoEntry(row));
  });
}

function loadSavedLineIntoEntry(row) {
  if (sharedWorkspace && active === "Sales" && !sharedOrderScreen() && (salesView === "Sales Return" || currentSalesRecord()?.saved || sharedSalePending)) return;
  const line = editableLineForRow(row);
  if (!line) {
    toast("Saved row not found.");
    return;
  }
  const entryRow = row.closest(".classic-entry-area")?.querySelector(".classic-entry-grid tbody tr");
  if (!entryRow) return;
  entryRow.dataset.editLineScope = row.dataset.editLineScope || "transaction";
  entryRow.dataset.editLineKind = row.dataset.editLineKind || "";
  entryRow.dataset.editLineSection = row.dataset.editLineSection || "";
  entryRow.dataset.editLineIndex = row.dataset.editLineIndex || "0";
  entryRow.dataset.linkedItemId = line.itemId || "";
  entryRow.dataset.linkedItemName = line.itemName || "";
  entryRow.dataset.linkedBarcode = line.barcode || "";
  const taggedStockDocument = sharedWorkspace && ["purchase-return", "stock-adjustment-entry"].includes(row.dataset.editLineKind);
  fillEntryRow(entryRow, line, { weightDecimals: taggedStockDocument ? 4 : 3 });
  const addButton = row.closest(".classic-entry-area")?.querySelector("[data-action='add-bill-item']");
  if (addButton) addButton.textContent = "Update Item";
  entryRow.querySelector("[data-line-field]")?.focus();
  toast("Row loaded into the entry line. Make changes and press Enter to update it.");
}

function enhanceUniversalPartyLookups() {
  const scope = document.querySelector(".classic-billing-shell");
  if (!scope) return;
  let datalist = scope.querySelector("#customer-lookup-options");
  if (!datalist) {
    scope.insertAdjacentHTML("beforeend", customerLookupDatalist());
    datalist = scope.querySelector("#customer-lookup-options");
  }
  scope.querySelectorAll(".transaction-entry-header label, .classic-bill-header label").forEach((label) => {
    const labelText = String(label.querySelector(":scope > span")?.textContent || "").trim().toLowerCase();
    const isId = /(cust|customer|party).*\bid\b/.test(labelText) || labelText === "party";
    const isName = /(customer|party).*name/.test(labelText) || labelText === "customer" || labelText === "name";
    if (!isId && !isName) return;
    const input = [...label.querySelectorAll("input")].find((field) => field.type !== "checkbox");
    if (!input) return;
    input.setAttribute("list", "customer-lookup-options");
    input.dataset.customerLookup = "";
    input.dataset.customerField ||= isId ? "customerId" : "customer";
    if ((isId || (isName && !scope.querySelector("[data-party-lookup-toggle]"))) && !label.querySelector("[data-party-lookup-toggle]")) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.dataset.partyLookupToggle = "";
      checkbox.title = "Show every party type";
      checkbox.checked = Boolean(currentCustomerBill(scope)?.partyChecked);
      input.before(checkbox);
      if (!isId) label.classList.add("party-check-field");
    }
  });
}

function editableCollectionForEntryRow(row) {
  const index = Number(row.dataset.editLineIndex);
  if (!Number.isInteger(index) || index < 0) return null;
  if (row.dataset.editLineScope === "bill") {
    return state.bills?.[0]?.sections?.[row.dataset.editLineSection || "sales"] || null;
  }
  const kind = row.dataset.editLineKind || row.closest(".classic-entry-area")?.dataset.entryKind || "";
  if (kind.startsWith("sales-order")) {
    const section = salesOrderView === "Exchange" ? "exchange" : salesOrderView === "Return" ? "return" : "sales";
    return salesOrderBill()?.sections?.[section] || null;
  }
  const collections = {
    "purchase-entry": purchaseBill()?.sections?.exchange,
    "purchase-return": purchaseBill()?.sections?.exchange,
    "direct-purchase": state.directPurchases?.[0]?.lines,
    "direct-purchase-return": state.directPurchaseReturns?.[0]?.lines,
    "diamond-purchase-ornament": state.diamondPurchases?.[0]?.ornamentLines,
    "diamond-purchase-stone": state.diamondPurchases?.[0]?.diamondLines,
    "diamond-purchase-return-ornament": state.diamondPurchaseReturns?.[0]?.ornamentLines,
    "diamond-purchase-return-stone": state.diamondPurchaseReturns?.[0]?.diamondLines,
    "dmd-stone-purchase": state.dmdStonePurchases?.[0]?.lines,
    "dmd-return-ornament": state.dmdReturns?.[0]?.ornamentLines,
    "dmd-return-stone": state.dmdReturns?.[0]?.diamondLines,
    "dmd-wholesale-entry": state.dmdWholesales?.[0]?.lines,
    "dmd-wholesale-stone": state.dmdWholesales?.[0]?.diamondLines,
    "stock-adjustment-entry": stockAdjustmentDraft?.lines,
    "gold-deposit-entry": (stockView === "Gold Withdrawal" ? goldWithdrawalDraft : goldDepositDraft)?.lines,
    "service-job-entry": activeServiceDraft()?.lines,
    "sample-entry": (sampleWorkView === "Sample Return" ? sampleReturnDraft : sampleIssueDraft)?.lines,
    "polishing-item-entry": polishingDraft?.lines,
    "polishing-stone-entry": polishingDraft?.stones,
    "refinery-issue-entry": refineryIssueDraft?.lines,
    "melting-issue-entry": meltingIssueDraft?.lines,
    "smith-work-entry": smithWorkDraft?.lines,
    "cash-smith-entry": cashWeightSmithDraft?.lines,
    "jeweller-work-entry": jewellerWorkDraft?.lines,
    "cash-jeweller-entry": cashWeightJewellerDraft?.lines
  };
  return collections[kind] || null;
}

function upsertEntryLine(row, collection, line) {
  const editingCollection = editableCollectionForEntryRow(row);
  const editingIndex = Number(row.dataset.editLineIndex);
  if (editingCollection && Number.isInteger(editingIndex) && editingIndex >= 0 && editingIndex < editingCollection.length) {
    const original = editingCollection[editingIndex];
    line.id = original.id;
    if (!line.barcode) line.barcode = original.barcode || "";
    if (!line.itemId) line.itemId = original.itemId || "";
    if (!line.itemName) line.itemName = original.itemName || "";
    collection.splice(editingIndex, 1, line);
    return "updated";
  }
  collection.push(line);
  return "added";
}

function scheduleDiamondHandoff(targetKind, sourceLine) {
  pendingDiamondHandoff = { targetKind, sourceLine: structuredClone(sourceLine) };
}

function applyPendingDiamondHandoff() {
  if (!pendingDiamondHandoff) return;
  const { targetKind, sourceLine } = pendingDiamondHandoff;
  pendingDiamondHandoff = null;
  const entryRow = document.querySelector(`.classic-entry-area.${targetKind} .classic-entry-grid tbody tr`);
  if (!entryRow) return;
  entryRow.closest(".classic-billing-shell")?.querySelector("[data-dmd-tab=diamond]")?.click();
  entryRow.dataset.linkedItemId = sourceLine.itemId || sourceLine.itemCode || "";
  entryRow.dataset.linkedItemName = sourceLine.itemDescription || sourceLine.itemName || "";
  entryRow.dataset.linkedBarcode = sourceLine.barcode || "";
  const grid = entryRow.closest(".classic-entry-grid");
  grid?.insertAdjacentHTML("afterbegin", `<div class="linked-diamond-context"><strong>Diamond details for:</strong> ${escapeHtml(entryRow.dataset.linkedItemId || "-")} — ${escapeHtml(entryRow.dataset.linkedItemName || "Item")}${entryRow.dataset.linkedBarcode ? ` · ${escapeHtml(entryRow.dataset.linkedBarcode)}` : ""}</div>`);
  fillEntryRow(entryRow, sourceLine);
  const fields = [...entryRow.querySelectorAll("[data-line-field]")].filter((field) => !field.disabled && !field.readOnly);
  const firstIncomplete = fields.find((field) => !String(field.value || "").trim() || Number(field.value) === 0) || fields[0];
  firstIncomplete?.focus();
  firstIncomplete?.select?.();
  entryRow.scrollIntoView({ behavior: "smooth", block: "center" });
  toast("Item saved. Enter its diamond details below.");
}

function editableLineForRow(row) {
  const index = Number(row.dataset.editLineIndex || 0);
  if (row.dataset.editLineScope === "bill") {
    const section = row.dataset.editLineSection || "sales";
    const bill = state.bills[0];
    return bill?.sections?.[section]?.[index] || null;
  }
  const kind = row.dataset.editLineKind || "";
  if (kind.startsWith("sales-order")) {
    const section = salesOrderView === "Exchange" ? "exchange" : salesOrderView === "Return" ? "return" : "sales";
    return salesOrderBill()?.sections?.[section]?.[index] || null;
  }
  if (kind === "purchase-entry" || kind === "purchase-return") return purchaseRows()[index] || null;
  if (kind === "direct-purchase") return state.directPurchases?.[0]?.lines?.[index] || null;
  if (kind === "direct-purchase-return") return state.directPurchaseReturns?.[0]?.lines?.[index] || null;
  if (kind === "dmd-return-ornament") return state.dmdReturns?.[0]?.ornamentLines?.[index] || null;
  if (kind === "dmd-return-stone") return state.dmdReturns?.[0]?.diamondLines?.[index] || null;
  if (kind === "dmd-wholesale-entry") return state.dmdWholesales?.[0]?.lines?.[index] || null;
  if (kind === "dmd-wholesale-stone") return state.dmdWholesales?.[0]?.diamondLines?.[index] || null;
  if (kind === "diamond-purchase-ornament") return state.diamondPurchases?.[0]?.ornamentLines?.[index] || null;
  if (kind === "diamond-purchase-stone") return state.diamondPurchases?.[0]?.diamondLines?.[index] || null;
  if (kind === "diamond-purchase-return-ornament") return state.diamondPurchaseReturns?.[0]?.ornamentLines?.[index] || null;
  if (kind === "diamond-purchase-return-stone") return state.diamondPurchaseReturns?.[0]?.diamondLines?.[index] || null;
  if (kind === "dmd-stone-purchase") return state.dmdStonePurchases?.[0]?.lines?.[index] || null;
  if (kind === "stock-adjustment-entry") return stockAdjustmentDraft?.lines?.[index] || null;
  if (kind === "gold-deposit-entry") return (stockView === "Gold Withdrawal" ? goldWithdrawalDraft : goldDepositDraft)?.lines?.[index] || null;
  if (kind === "service-job-entry") return activeServiceDraft()?.lines?.[index] || null;
  if (kind === "sample-entry") return (sampleWorkView === "Sample Return" ? sampleReturnDraft : sampleIssueDraft)?.lines?.[index] || null;
  if (kind === "polishing-item-entry") return polishingDraft?.lines?.[index] || null;
  if (kind === "polishing-stone-entry") return polishingDraft?.stones?.[index] || null;
  if (kind === "refinery-issue-entry") return refineryIssueDraft?.lines?.[index] || null;
  if (kind === "melting-issue-entry") return meltingIssueDraft?.lines?.[index] || null;
  if (kind === "smith-work-entry") return smithWorkDraft?.lines?.[index] || null;
  if (kind === "cash-smith-entry") return cashWeightSmithDraft?.lines?.[index] || null;
  if (kind === "jeweller-work-entry") return jewellerWorkDraft?.lines?.[index] || null;
  if (kind === "cash-jeweller-entry") return cashWeightJewellerDraft?.lines?.[index] || null;
  return null;
}

function fillEntryRow(entryRow, sourceLine, { weightDecimals = 3 } = {}) {
  const line = { ...sourceLine };
  const aliases = {
    barcode: ["barcode", "itemCode", "itemId"],
    itemCode: ["itemCode", "barcode", "itemId"],
    itemId: ["itemId", "itemCode", "barcode"],
    item: ["item"],
    itemName: ["itemName", "itemDescription", "colorType", "item"],
    itemDescription: ["itemDescription", "description", "itemName"],
    description: ["description", "itemDescription"],
    qty: ["qty", "nos"],
    nos: ["nos", "qty"],
    gross: ["gross"],
    stone: ["stone"],
    wastage: ["wastage"],
    mudLess: ["mudLess"],
    lessPct: ["lessPct"],
    lessWeight: ["lessWeight"],
    touchPct: ["touchPct", "touch"],
    touch: ["touch", "touchPct"],
    touchLess: ["touchLess"],
    stoneCharge: ["stoneCharge"],
    rateLessPct: ["rateLessPct", "ratePct"],
    rate: ["rate", "goldRate", "rateRtgs"],
    goldRate: ["goldRate", "rate"],
    va: ["va"],
    mcPerGm: ["mcPerGm", "mcGrm"],
    mcGrm: ["mcGrm", "mcPerGm"],
    makingCharge: ["makingCharge", "totalMc"],
    totalMc: ["totalMc", "makingCharge"],
    taxPct: ["taxPct"],
    cessPct: ["cessPct"],
    huid: ["huid"],
    length: ["length"],
    breadth: ["breadth"],
    model: ["model"],
    previousWeight: ["previousWeight"],
    diamondWtCent: ["diamondWtCent", "dmdWgt", "caratCent"],
    colourStoneWt: ["colourStoneWt"],
    crtCentRate: ["crtCentRate", "stnSPrice", "sellingRate"],
    diamondAmount: ["diamondAmount"],
    nos: ["nos", "qty"],
    stonePrice: ["stonePrice"],
    goldType: ["goldType"],
    salesType: ["salesType"],
    dmdWgt: ["dmdWgt", "diamondWtCent"],
    stnSPrice: ["stnSPrice", "crtCentRate", "sellingRate"],
    purMc: ["purMc", "purchaseMaking"],
    salesMc: ["salesMc"],
    type: ["type"],
    colorType: ["colorType", "itemName"],
    colorScale: ["colorScale"],
    shape: ["shape"],
    cut: ["cut"],
    clarity: ["clarity"],
    sieveSize: ["sieveSize"],
    caratCent: ["caratCent", "diamondWtCent"],
    ct: ["ct"],
    pcs: ["pcs"],
    purchaseRate: ["purchaseRate"],
    sellingRate: ["sellingRate"]
  };
  entryRow.querySelectorAll("[data-line-field]").forEach((field) => {
    const key = field.dataset.lineField;
    const candidates = aliases[key] || [key];
    const value = candidates.map((name) => line[name]).find((item) => item !== undefined && item !== null && item !== "");
    if (value === undefined || value === null) return;
    const decimals = String(key).toLowerCase().includes("qty") || key === "nos" || key === "pcs"
      ? 0 : isWeightEntryKey(key) ? weightDecimals : 3;
    field.value = typeof value === "number" ? numericValue(value, decimals) : value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function selectManagementRecord(kind, id, group = "") {
  if (!id) return;
  if (kind === "party") managementSelection.parties[group] = id;
  if (kind === "employee") managementSelection.employee = id;
  if (kind === "itemMaster") managementSelection.itemMaster = id;
  if (kind === "accountMaster") managementSelection.accountMaster = id;
  if (kind === "category") managementSelection.categories[group] = id;
  if (kind === "miscellaneous") managementSelection.miscellaneous[group] = id;
  render();
}

function readEntryLine(row, section) {
  const readNumber = (field) => {
    const fieldElement = row.querySelector(`[data-line-field="${field}"]`);
    return parseEntryNumber(fieldElement?.value);
  };
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  const barcodeStock=findStockByBarcode(readText("barcode"));
  const contextBill = row.closest(".sales-order-shell") ? salesOrderBill() : row.closest(".purchase-entry, .purchase-return") ? purchaseBill() : state.bills[0] || {};
  const editedField = document.activeElement?.closest?.("[data-line-field]")?.dataset?.lineField || "";
  return normalizeBillLine(enrichLineFromItemCatalog({
    id: crypto.randomUUID(),
    barcode: readText("barcode") || (sharedWorkspace && section === "return" ? row.dataset.linkedBarcode || "" : ""),
    itemCode: readText("itemCode")||barcodeStock?.itemId||"",
    itemId: barcodeStock?.itemId||"",
    item: readText("item"),
    itemName: readText("itemName") || readText("item") || "Ornament",
    description: readText("description"),
    qty: readNumber("qty") || 1,
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    wastage: readNumber("wastage"),
    mudLess: readNumber("mudLess"),
    lessPct: readNumber("lessPct"),
    lessWeight: readNumber("lessWeight"),
    touchPct: readNumber("touchPct"),
    touchLess: readNumber("touchLess"),
    stoneCharge: readNumber("stoneCharge"),
    rateLessPct: readNumber("rateLessPct"),
    rate: readNumber("rate"),
    va: readNumber("va"),
    mcPerGm: readNumber("mcPerGm"),
    vaDiscountPct: readNumber("vaDiscountPct"),
    makingCharge: readNumber("makingCharge"),
    dmdAmount: readNumber("dmdAmount"),
    discount: readNumber("discount"),
    taxPct: readNumber("taxPct"),
    cessPct: readNumber("cessPct"),
    huid: readText("huid")||barcodeStock?.bisUid||barcodeStock?.huid||"",
    itemDescription: readText("itemDescription"),
    length: readText("length"),
    breadth: readText("breadth"),
    model: readText("model")||barcodeStock?.model||"",
    _editedField: editedField
  }), 0, contextBill, section === "return" ? "return" : section);
}

function updateLineOutputs(row, outputs) {
  Object.entries(outputs).forEach(([field, value]) => {
    const output = row.querySelector(`[data-line-output="${field}"]`);
    if (output) output.textContent = value;
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readDmdReturnEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizeDmdReturnLine({
    barcode: readText("barcode"),
    itemDescription: readText("itemDescription"),
    itemName: readText("itemDescription") || "DMD Item",
    qty: readNumber("qty") || 1,
    gross: readNumber("gross"),
    previousWeight: readNumber("previousWeight"),
    diamondWtCent: readNumber("diamondWtCent"),
    colourStoneWt: readNumber("colourStoneWt"),
    touch: readNumber("touch"),
    rateRtgs: readNumber("rateRtgs"),
    crtCentRate: readNumber("crtCentRate"),
    diamondAmount: readNumber("diamondAmount"),
    mcGrm: readNumber("mcGrm")
  });
}

function updateDmdReturnPreview(row, line) {
  updateLineOutputs(row, {
    netWeight: grams(line.netWeight),
    pureWeight: grams(line.pureWeight),
    makingCharge: money(line.makingCharge),
    amount: money(line.amount)
  });
  const diamondAmount = row.querySelector(`[data-line-field="diamondAmount"]`);
  if (diamondAmount && document.activeElement !== diamondAmount) diamondAmount.value = moneyValue(line.diamondAmount);
}

function readDmdWholesaleEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  const returnMode = Boolean(row.closest(".dmd-return-ornament"));
  const returnType = row.closest(".dmd-return-shell")?.querySelector("[data-dmd-return-field='returnType']")?.value || state.dmdReturns?.[0]?.returnType || "Sales Return";
  return normalizeDmdWholesaleLine({
    ...(sharedWorkspace && returnMode && { barcode: readText("itemId").trim().toUpperCase() }),
    itemId: readText("itemId"),
    itemDescription: readText("itemDescription"),
    itemName: readText("itemId") || "DMD Wholesale",
    nos: row.querySelector(`[data-line-field="nos"]`)?.value === "" ? 1 : readNumber("nos"),
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    stonePrice: readNumber("stonePrice"),
    va: readNumber("va"),
    goldType: readText("goldType"),
    salesType: readText("salesType"),
    goldRate: readNumber("goldRate"),
    dmdWgt: readNumber("dmdWgt"),
    stnSPrice: readNumber("stnSPrice"),
    purMc: readNumber("purMc"),
    salesMc: readNumber("salesMc"),
    returnType
  }, { returnMode, returnType });
}

function updateDmdWholesalePreview(row, line) {
  updateLineOutputs(row, {
    total: money(row.closest(".diamond-purchase-ornament") ? diamondPurchaseItemTotal({...line, barcode: row.dataset.linkedBarcode || line.barcode || ""}, state.diamondPurchases?.[0]) : line.total),
    salesAmt: money(row.closest(".diamond-purchase-ornament") ? diamondPurchaseItemSaleAmount({...line,barcode:row.dataset.linkedBarcode || line.barcode || ""},state.diamondPurchases?.[0]) : line.salesAmt)
  });
}

function readDiamondPurchaseReturnEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizeDiamondPurchaseReturnLine({
    itemId: readText("itemId"),
    itemName: readText("itemName") || readText("itemId") || "Diamond Purchase Return",
    barcode: readText("barcode"),
    nos: readNumber("nos") || 1,
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    type: readText("type"),
    stonePrice: readNumber("stonePrice"),
    goldType: readText("goldType"),
    goldRate: readNumber("goldRate"),
    dmdWgt: readNumber("dmdWgt"),
    purMc: readNumber("purMc"),
    salesType: readText("type") || "Weight"
  });
}

function updateDiamondPurchaseReturnPreview(row, line) {
  updateLineOutputs(row, {
    netWeight: grams(line.netWeight),
    total: money(line.total)
  });
}

function readDirectPurchaseEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  const editedField = document.activeElement?.closest?.("[data-line-field]")?.dataset?.lineField || "";
  const barcode = sharedWorkspace && purchaseView === "Direct Purchase Return" ?
    (row.dataset.sharedDirectBarcode || readText("itemName").trim()) : "";
  return normalizeDirectPurchaseLine(enrichLineFromItemCatalog({
    barcode,
    itemId: readText("itemId"),
    itemName: readText("itemName") || readText("itemId") || "Direct Purchase",
    qty: readNumber("qty") || 1,
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    rate: readNumber("rate"),
    stoneCharge: readNumber("stoneCharge"),
    mcPerGm: readNumber("mcPerGm"),
    totalMc: readNumber("totalMc"),
    _editedField: editedField,
    taxPct: readNumber("taxPct")
  }));
}

function updateDirectPurchasePreview(row, line) {
  updateLineOutputs(row, {
    net: grams(line.net),
    mcPerGm: numericValue(line.mcPerGm, 2),
    totalMc: moneyValue(line.totalMc),
    tax: money(line.tax),
    itemTotal: money(line.itemTotal)
  });
  updateDirectPurchasePreviewTotals(row, line);
}

function updateDirectPurchasePreviewTotals(row, line) {
  const shell = row.closest(".direct-purchase-shell");
  const strip = shell?.querySelector(".direct-purchase-bottom");
  if (!strip) return;
  const savedBill = row.closest(".direct-purchase-return")
    ? normalizeDirectPurchaseReturnBill(state.directPurchaseReturns?.[0])
    : normalizeDirectPurchaseBill(state.directPurchases?.[0]);
  const totals = directPurchaseFinancials({
    ...savedBill,
    lines: [...(savedBill.lines || []), line].filter(Boolean)
  });
  const setReadout = (label, value, occurrence = 0) => {
    const readouts = [...strip.querySelectorAll(".readout")].filter((item) => item.querySelector("span")?.textContent === label);
    const target = readouts[occurrence]?.querySelector("strong");
    if (target) target.textContent = value;
  };
  setReadout("Bill Amount", money(totals.billAmount));
  setReadout("Addition", money(totals.addition));
  setReadout("Discount", money(totals.discount));
  setReadout("GST / VAT", money(totals.gstVat));
  setReadout("Cess Amt", money(totals.cess));
  setReadout("Invoice Total", money(totals.invoiceTotal));
  setReadout("Round off", money(totals.roundOff));
  setReadout("Account Balance", money(totals.accountBalance), 0);
  setReadout("Cash Payment", money(totals.payment));
  setReadout("Account Balance", money(totals.accountBalance), 1);
}

function readSmithWorkEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizeSmithWorkLine({
    barcode: readText("barcode"),
    itemName: readText("itemName"),
    mode: readText("mode") || "IN",
    qty: readNumber("qty"),
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    touch: readNumber("touch"),
    wastage: readNumber("wastage"),
    stoneCharge: readNumber("stoneCharge"),
    mcGram: readNumber("mcGram"),
    hmc: readNumber("hmc"),
    rate: readNumber("rate")
  });
}

function updateSmithWorkPreview(row, line) {
  const updates = {
    smWeight: numericValue(line.smWeight),
    mc: moneyValue(line.mc),
    total: moneyValue(line.total)
  };
  Object.entries(updates).forEach(([field, value]) => {
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readCashWeightSmithEntryLine(row) {
 const read=field=>parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
 const rate=read('rate'),activeField=document.activeElement?.dataset?.lineField;
 const amount=activeField==='weight'?dmdMoneyTerms([[read('weight'),rate]]):read('amount');
 return normalizeCashWeightSmithLine({amount,rate,weight:rate?amount/rate:0,touch:read('touch'),convert:read('convert')});
}

function updateCashWeightSmithPreview(row, line) {
  const updates = {
    amount: moneyValue(line.amount),
    weight: numericValue(line.weight),
    netWeight: numericValue(line.netWeight)
  };
  Object.entries(updates).forEach(([field, value]) => {
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readJewellerWorkEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizeJewellerWorkLine({
    barcode: readText("barcode"),
    itemName: readText("itemName"),
    mode: readText("mode") || "OUT",
    qty: readNumber("qty"),
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    wastage: readNumber("wastage"),
    touch: readNumber("touch"),
    stoneCharge: readNumber("stoneCharge"),
    mcGram: readNumber("mcGram"),
    vaPercent: readNumber("vaPercent"),
    hmc: readNumber("hmc"),
    rate: readNumber("rate")
  });
}

function updateJewellerWorkPreview(row, line) {
  const updates = {
    jwWeight: numericValue(line.jwWeight),
    mc: moneyValue(line.mc),
    total: moneyValue(line.total)
  };
  Object.entries(updates).forEach(([field, value]) => {
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readCashWeightJewellerEntryLine(row) {
  return readCashWeightSmithEntryLine(row);
}

function updateCashWeightJewellerPreview(row, line) {
  updateCashWeightSmithPreview(row, line);
}

function readStockAdjustmentEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizeStockAdjustmentLine({
    type: readText("type"),
    barcode: readText("barcode"),
    itemName: readText("itemName"),
    nos: readNumber("nos"),
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    nosAdd: readNumber("nosAdd"),
    grossAdd: readNumber("grossAdd"),
    stoneAdd: readNumber("stoneAdd"),
    nosLess: readNumber("nosLess"),
    grossLess: readNumber("grossLess"),
    stoneLess: readNumber("stoneLess")
  });
}

function updateStockAdjustmentPreview(row, line) {
  const updates = {
    net: grams(line.net),
    closingNos: numericValue(line.closingNos, 0),
    closingGross: grams(line.closingGross),
    closingStone: grams(line.closingStone),
    closingNet: grams(line.closingNet)
  };
  Object.entries(updates).forEach(([field, value]) => {
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readGoldDepositEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  const amountText = row.querySelector(`[data-line-field="amount"]`)?.value;
  const amountValue = readNumber("amount");
  const activeField = document.activeElement?.dataset?.lineField;
  const type = stockView === "Gold Withdrawal" ? "Withdrawal" : "Deposit";
  const draft = type === "Withdrawal" ? goldWithdrawalDraft : goldDepositDraft;
  const amountWasEntered = activeField === "amount" || (draft?.byAmount && amountValue > 0);
  const line = normalizeGoldDepositLine({
    itemId: readText("itemId"),
    itemName: readText("itemName") || "OLD GOLD",
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    mudless: readNumber("mudless"),
    touch: readNumber("touch"),
    rate: readNumber("rate"),
    amount: String(amountText || "").trim() && amountWasEntered ? amountValue : undefined
  });
  if (draft?.byAmount && line.amount > 0 && line.rate > 0) {
    line.partyWeight = line.amount / line.rate;
  }
  return normalizeGoldDepositLine(draft?.byAmount?goldDepositAmountWeights(line):line);
}

function updateGoldDepositPreview(row, line) {
  const updates = {
    gross: numericValue(line.gross),
    net: numericValue(line.net),
    partyWeight: numericValue(line.partyWeight),
    amount: moneyValue(line.amount)
  };
  Object.entries(updates).forEach(([field, value]) => {
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readDmdStoneEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  const line = normalizeDmdStoneLine({
    itemId: row.dataset.linkedItemId || "",
    itemName: row.dataset.linkedItemName || "",
    barcode: row.dataset.linkedBarcode || "",
    colorType: readText("colorType"),
    colorScale: readText("colorScale"),
    shape: readText("shape"),
    cut: readText("cut"),
    clarity: readText("clarity"),
    sieveSize: readText("sieveSize"),
    caratCent: readNumber("caratCent"),
    ct: readText("ct"),
    pcs: readNumber("pcs"),
    purchaseRate: readNumber("purchaseRate"),
    sellingRate: readNumber("sellingRate")
  });
  line.amount = row.closest(".dmd-return-stone") && state.dmdReturns?.[0]?.returnType === "Local Purchase" ? dmdLocalStoneAmount(line) : Math.round(Number(line.caratCent || 0) * Number(line.sellingRate || 0));
  return line;
}

function readDmdPurchaseStoneEntryLine(row) {
  const line = readDmdStoneEntryLine(row);
  line.amount = dmdMoneyTerms([[line.caratCent,line.purchaseRate]]);
  return line;
}

function readDmdStonePurchaseEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  const line = normalizeDmdPurchaseStoneLine({
    itemName: readText("itemName") || readText("colorType") || "DMD Stone",
    nos: row.querySelector(`[data-line-field="nos"]`)?.value === "" ? 1 : readNumber("nos"),
    colorType: readText("colorType"),
    colorScale: readText("colorScale"),
    shape: readText("shape"),
    cut: readText("cut"),
    clarity: readText("clarity"),
    sieveSize: readText("sieveSize"),
    caratCent: readNumber("caratCent"),
    ct: readText("ct"),
    pcs: readNumber("pcs"),
    purchaseRate: readNumber("purchaseRate"),
    sellingRate: readNumber("sellingRate")
  });
  line.amount = dmdMoneyTerms([[line.caratCent,line.purchaseRate]]);
  return line;
}

function updateDmdStonePreview(row, line) {
  updateLineOutputs(row, { amount: money(line.amount) });
}

function readRefineryIssueEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizeRefineryIssueLine({
    itemId: readText("itemId"),
    itemName: readText("itemName") || readText("itemId") || "Refinery Item",
    qty: readNumber("qty"),
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    rate: readNumber("rate")
  });
}

function updateRefineryIssuePreview(row, line) {
  updateLineOutputs(row, {
    net: grams(line.net),
    amount: money(line.amount)
  });
  const updates = {
    net: numericValue(line.net),
    amount: moneyValue(line.amount)
  };
  Object.entries(updates).forEach(([field, value]) => {
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readMeltingIssueEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizeMeltingIssueLine({
    itemId: readText("itemId"),
    itemName: readText("itemName") || readText("itemId") || "Melting Item",
    qty: readNumber("qty"),
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    rate: readNumber("rate")
  });
}

function updateMeltingIssuePreview(row, line) {
  updateLineOutputs(row, {
    net: grams(line.net),
    amount: money(line.amount)
  });
  const updates = {
    net: numericValue(line.net),
    amount: moneyValue(line.amount)
  };
  Object.entries(updates).forEach(([field, value]) => {
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readSampleEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizeSampleLine({
    itemId: readText("itemId"),
    barcode: readText("barcode"),
    itemName: readText("itemName"),
    qty: readNumber("qty") || 1,
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    rate: readNumber("rate"),
    hmc: readNumber("hmc"),
    taxPct: readNumber("taxPct")
  });
}

function updateSamplePreview(row, line) {
  updateLineOutputs(row, {
    net: grams(line.net),
    taxAmount: money(line.taxAmount),
    total: money(line.total)
  });
  const updates = {
    net: numericValue(line.net),
    taxAmount: moneyValue(line.taxAmount),
    total: moneyValue(line.total)
  };
  Object.entries(updates).forEach(([field, value]) => {
    const input = row.querySelector(`[data-line-field="${field}"]`);
    if (input && document.activeElement !== input) input.value = value;
  });
}

function readPolishingEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizePolishingLine({
    itemId: readText("itemId"),
    barcode: readText("barcode"),
    itemName: readText("itemName"),
    qty: readNumber("qty") || 1,
    gross: readNumber("gross"),
    stone: readNumber("stone")
  });
}

function updatePolishingPreview(row, line) {
  updateLineOutputs(row, { net: grams(line.net) });
  const input = row.querySelector(`[data-line-field="net"]`);
  if (input && document.activeElement !== input) input.value = numericValue(line.net);
}

function readPolishingStoneEntryLine(row) {
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value || "";
  return normalizePolishingStoneLine({
    code: readText("code"),
    barcode: readText("barcode"),
    colorType: readText("colorType"),
    colorScale: readText("colorScale"),
    shape: readText("shape"),
    cut: readText("cut"),
    clarity: readText("clarity"),
    sieveSize: readText("sieveSize"),
    caratCent: readNumber("caratCent"),
    ct: readText("ct") || "Cnt",
    pcs: readNumber("pcs"),
    purchaseRate: readNumber("purchaseRate"),
    sellingRate: readNumber("sellingRate")
  });
}

function updatePolishingStonePreview(row, line) {
  updateLineOutputs(row, { amount: money(line.amount) });
  const input = row.querySelector(`[data-line-field="amount"]`);
  if (input && document.activeElement !== input) input.value = moneyValue(line.amount);
}

function appendEntryLine(row) {
  const contentScrollTop = document.querySelector(".content")?.scrollTop ?? null;
  if (row.closest(".smith-work-entry")) {
    appendSmithWorkLine(row);
    return;
  }
  if (row.closest(".cash-smith-entry")) {
    appendCashWeightSmithLine(row);
    return;
  }
  if (row.closest(".jeweller-work-entry")) {
    appendJewellerWorkLine(row);
    return;
  }
  if (row.closest(".cash-jeweller-entry")) {
    appendCashWeightJewellerLine(row);
    return;
  }
  if (row.closest(".stock-adjustment-entry")) {
    appendStockAdjustmentLine(row);
    return;
  }
  if (row.closest(".gold-deposit-entry")) {
    appendGoldDepositLine(row);
    return;
  }
  if (row.closest(".polishing-item-entry")) {
    appendPolishingLine(row);
    return;
  }
  if (row.closest(".polishing-stone-entry")) {
    appendPolishingStone(row);
    return;
  }
  if (row.closest(".sample-entry")) {
    appendSampleLine(row);
    return;
  }
  if (row.closest(".service-job-entry")) {
    appendServiceLine(row);
    return;
  }
  if (row.closest(".refinery-issue-entry")) {
    appendRefineryIssueLine(row);
    return;
  }
  if (row.closest(".melting-issue-entry")) {
    appendMeltingIssueLine(row);
    return;
  }
  if (row.closest(".dmd-return-entry")) {
    appendDmdReturnLine(row);
    return;
  }
  if (row.closest(".dmd-return-ornament")) {
    appendDmdReturnOrnamentLine(row);
    return;
  }
  if (row.closest(".dmd-return-stone")) {
    appendDmdReturnStoneLine(row);
    return;
  }
  if (row.closest(".dmd-wholesale-entry")) {
    appendDmdWholesaleClassicLine(row);
    return;
  }
  if (row.closest(".dmd-wholesale-ornament")) {
    appendDmdWholesaleLine(row);
    return;
  }
  if (row.closest(".dmd-wholesale-stone")) {
    appendDmdStoneLine(row);
    return;
  }
  if (row.closest(".diamond-purchase-ornament")) {
    appendDiamondPurchaseOrnamentLine(row);
    return;
  }
  if (row.closest(".diamond-purchase-stone")) {
    appendDiamondPurchaseStoneLine(row);
    return;
  }
  if (row.closest(".diamond-purchase-return-ornament")) {
    appendDiamondPurchaseReturnOrnamentLine(row);
    return;
  }
  if (row.closest(".diamond-purchase-return-stone")) {
    appendDiamondPurchaseReturnStoneLine(row);
    return;
  }
  if (row.closest(".dmd-stone-purchase")) {
    appendDmdStonePurchaseLine(row);
    return;
  }
  if (row.closest(".direct-purchase")) {
    appendDirectPurchaseLine(row);
    return;
  }
  if (row.closest(".direct-purchase-return")) {
    appendDirectPurchaseReturnLine(row);
    return;
  }
  const section = entrySectionForRow(row);
  const line = readEntryLine(row, section);
  const hasTypedText = ["barcode", "itemName", "description"].some((field) => row.querySelector(`[data-line-field="${field}"]`)?.value?.trim());
  const hasUsefulValue = hasTypedText || line.gross > 0 || line.amount > 0 || line.itemTotal > 0;
  if (!hasUsefulValue) {
    toast("Enter item details before adding.");
    return;
  }
  const bill = row.closest(".purchase-entry, .purchase-return") ? purchaseBill() : row.closest(".sales-order-shell") ? salesOrderBill() : state.bills[0];
  if (!bill) return;
  const storeSection = row.closest(".purchase-entry, .purchase-return") ? "exchange" : section === "order" ? "sales" : section;
  bill.sections ||= { sales: [], exchange: [], return: [] };
  bill.sections[storeSection] ||= [];
  const result = upsertEntryLine(row, bill.sections[storeSection], line);
  bill.line = line;
  applyBillFinancials(bill);
  state.audit.unshift(audit(`Added ${line.itemName} to ${storeSection} bill`));
  saveState();
  render({ contentScrollTop });
  toast(`Item ${result} in bill.`);
}

function appendSmithWorkLine(row) {
  const line = readSmithWorkEntryLine(row);
  if (!line.itemName && !line.barcode && line.gross <= 0 && line.total <= 0 && line.mc <= 0) {
    toast("Enter Smith item details before adding.");
    return;
  }
  smithWorkDraft = normalizeSmithWorkOrder(smithWorkDraft || defaultSmithWorkOrder());
  upsertEntryLine(row, smithWorkDraft.lines, line);
  state.audit.unshift(audit(`Added ${line.itemName || "Smith item"} to Smith work order`));
  render();
  toast("Smith item added.");
}

function appendCashWeightSmithLine(row) {
  const line = readCashWeightSmithEntryLine(row);
  if (line.amount <= 0 && line.weight <= 0) {
    toast("Enter amount or weight before adding.");
    return;
  }
  cashWeightSmithDraft = normalizeCashWeightSmith(cashWeightSmithDraft || defaultCashWeightSmith());
  upsertEntryLine(row, cashWeightSmithDraft.lines, line);
  state.audit.unshift(audit("Added cash for weight Smith line"));
  render();
  toast("Cash for weight line added.");
}

function appendJewellerWorkLine(row) {
  const line = readJewellerWorkEntryLine(row);
  if (!line.itemName && !line.barcode && line.gross <= 0 && line.total <= 0 && line.mc <= 0) {
    toast("Enter Jeweller item details before adding.");
    return;
  }
  jewellerWorkDraft = normalizeJewellerWorkOrder(jewellerWorkDraft || defaultJewellerWorkOrder());
  upsertEntryLine(row, jewellerWorkDraft.lines, line);
  state.audit.unshift(audit(`Added ${line.itemName || "Jeweller item"} to Jeweller work order`));
  render();
  toast("Jeweller item added.");
}

function appendCashWeightJewellerLine(row) {
  const line = readCashWeightJewellerEntryLine(row);
  if (line.amount <= 0 && line.weight <= 0) {
    toast("Enter amount or weight before adding.");
    return;
  }
  cashWeightJewellerDraft = normalizeCashWeightJeweller(cashWeightJewellerDraft || defaultCashWeightJeweller());
  upsertEntryLine(row, cashWeightJewellerDraft.lines, line);
  state.audit.unshift(audit("Added cash for weight Jeweller line"));
  render();
  toast("Cash for weight Jeweller line added.");
}

function appendSampleLine(row) {
  const line = readSampleEntryLine(row);
  if (!line.itemName && !line.barcode && !line.itemId && line.gross <= 0 && line.total <= 0) {
    toast("Enter sample item details before adding.");
    return;
  }
  const type = sampleWorkView === "Sample Return" ? "Return" : "Issue";
  if (type === "Return") {
    sampleReturnDraft = normalizeSample(sampleReturnDraft || defaultSample("Return"), "Return");
    upsertEntryLine(row, sampleReturnDraft.lines, line);
  } else {
    sampleIssueDraft = normalizeSample(sampleIssueDraft || defaultSample("Issue"), "Issue");
    upsertEntryLine(row, sampleIssueDraft.lines, line);
  }
  state.audit.unshift(audit(`Added ${line.itemName || line.barcode || "sample item"} to Sample ${type}`));
  render();
  toast(`Sample ${type.toLowerCase()} item added.`);
}

function appendPolishingLine(row) {
  const line = readPolishingEntryLine(row);
  if (!line.itemName && !line.barcode && !line.itemId && line.gross <= 0) {
    toast("Enter polishing item details before adding.");
    return;
  }
  polishingDraft = normalizePolishingEntry(polishingDraft || defaultPolishingEntry());
  upsertEntryLine(row, polishingDraft.lines, line);
  state.audit.unshift(audit(`Added ${line.itemName || line.barcode || "polishing item"} to Polishing`));
  render();
  toast("Polishing item added.");
}

function appendPolishingStone(row) {
  const line = readPolishingStoneEntryLine(row);
  if (!line.barcode && !line.colorType && !line.shape && line.amount <= 0 && line.pcs <= 0 && line.caratCent <= 0) {
    toast("Enter polishing stone details before adding.");
    return;
  }
  polishingDraft = normalizePolishingEntry(polishingDraft || defaultPolishingEntry());
  upsertEntryLine(row, polishingDraft.stones, line);
  state.audit.unshift(audit("Added polishing stone detail"));
  render();
  toast("Polishing stone detail added.");
}

function appendStockAdjustmentLine(row) {
  const line = readStockAdjustmentEntryLine(row);
  const hasText = Boolean(line.barcode || line.itemName);
  const hasMovement = line.nosAdd > 0 || line.grossAdd > 0 || line.stoneAdd > 0 || line.nosLess > 0 || line.grossLess > 0 || line.stoneLess > 0;
  if (!hasText && !hasMovement) {
    toast("Enter stock adjustment details before adding.");
    return;
  }
  stockAdjustmentDraft = normalizeStockAdjustment(stockAdjustmentDraft || defaultStockAdjustment());
  upsertEntryLine(row, stockAdjustmentDraft.lines, line);
  state.audit.unshift(audit(`Added stock adjustment line ${line.itemName || line.barcode || ""}`.trim()));
  render();
  toast("Stock adjustment line added.");
}

function appendGoldDepositLine(row) {
  const type = stockView === "Gold Withdrawal" ? "Withdrawal" : "Deposit";
  const line = readGoldDepositEntryLine(row);
  const hasText = Boolean(line.itemId || line.itemName);
  const hasValue = line.gross > 0 || line.partyWeight > 0 || line.amount > 0;
  if (!hasText && !hasValue) {
    toast(`Enter gold ${type.toLowerCase()} details before adding.`);
    return;
  }
  if (type === "Withdrawal") {
    goldWithdrawalDraft = normalizeGoldDeposit(goldWithdrawalDraft || defaultGoldDeposit(type), type);
    upsertEntryLine(row, goldWithdrawalDraft.lines, line);
  } else {
    goldDepositDraft = normalizeGoldDeposit(goldDepositDraft || defaultGoldDeposit(type), type);
    upsertEntryLine(row, goldDepositDraft.lines, line);
  }
  state.audit.unshift(audit(`Added ${line.itemName || "gold item"} to ${type}`));
  render();
  toast(`${type} item added.`);
}

function appendRefineryIssueLine(row) {
  const line = readRefineryIssueEntryLine(row);
  const hasText = Boolean(line.itemId || line.itemName);
  const hasValue = line.qty > 0 || line.gross > 0 || line.amount > 0;
  if (!hasText && !hasValue) {
    toast("Enter refinery issue item details before adding.");
    return;
  }
  refineryIssueDraft = normalizeRefineryIssue(refineryIssueDraft || defaultRefineryIssue());
  upsertEntryLine(row, refineryIssueDraft.lines, line);
  state.audit.unshift(audit(`Added refinery issue line ${line.itemName || line.itemId || ""}`.trim()));
  render();
  toast("Refinery issue item added.");
}

function appendMeltingIssueLine(row) {
  const line = readMeltingIssueEntryLine(row);
  const hasText = Boolean(line.itemId || line.itemName);
  const hasValue = line.qty > 0 || line.gross > 0 || line.amount > 0;
  if (!hasText && !hasValue) {
    toast("Enter melting issue item details before adding.");
    return;
  }
  meltingIssueDraft = normalizeMeltingIssue(meltingIssueDraft || defaultMeltingIssue());
  upsertEntryLine(row, meltingIssueDraft.lines, line);
  state.audit.unshift(audit(`Added melting issue line ${line.itemName || line.itemId || ""}`.trim()));
  render();
  toast("Melting issue item added.");
}

function deleteSmithWorkLine(index) {
  smithWorkDraft = normalizeSmithWorkOrder(smithWorkDraft || defaultSmithWorkOrder());
  smithWorkDraft.lines.splice(Number(index), 1);
  render();
  toast("Smith item removed.");
}

function deleteCashWeightSmithLine(index) {
  cashWeightSmithDraft = normalizeCashWeightSmith(cashWeightSmithDraft || defaultCashWeightSmith());
  cashWeightSmithDraft.lines.splice(Number(index), 1);
  render();
  toast("Cash for weight line removed.");
}

function deleteJewellerWorkLine(index) {
  jewellerWorkDraft = normalizeJewellerWorkOrder(jewellerWorkDraft || defaultJewellerWorkOrder());
  jewellerWorkDraft.lines.splice(Number(index), 1);
  render();
  toast("Jeweller item removed.");
}

function deleteCashWeightJewellerLine(index) {
  cashWeightJewellerDraft = normalizeCashWeightJeweller(cashWeightJewellerDraft || defaultCashWeightJeweller());
  cashWeightJewellerDraft.lines.splice(Number(index), 1);
  render();
  toast("Cash for weight Jeweller line removed.");
}

function deleteStockAdjustmentLine(index) {
  stockAdjustmentDraft = normalizeStockAdjustment(stockAdjustmentDraft || defaultStockAdjustment());
  stockAdjustmentDraft.lines.splice(Number(index), 1);
  render();
  toast("Stock adjustment line removed.");
}

function deleteGoldDepositLine(index) {
  const type = stockView === "Gold Withdrawal" ? "Withdrawal" : "Deposit";
  if (type === "Withdrawal") {
    goldWithdrawalDraft = normalizeGoldDeposit(goldWithdrawalDraft || defaultGoldDeposit(type), type);
    goldWithdrawalDraft.lines.splice(Number(index), 1);
  } else {
    goldDepositDraft = normalizeGoldDeposit(goldDepositDraft || defaultGoldDeposit(type), type);
    goldDepositDraft.lines.splice(Number(index), 1);
  }
  render();
  toast(`${type} item removed.`);
}

function deleteSampleLine(type, index) {
  const isReturn = type === "Return";
  if (isReturn) {
    sampleReturnDraft = normalizeSample(sampleReturnDraft || defaultSample("Return"), "Return");
    sampleReturnDraft.lines.splice(Number(index), 1);
  } else {
    sampleIssueDraft = normalizeSample(sampleIssueDraft || defaultSample("Issue"), "Issue");
    sampleIssueDraft.lines.splice(Number(index), 1);
  }
  render();
  toast(`Sample ${type.toLowerCase()} item removed.`);
}

function deletePolishingLine(index) {
  polishingDraft = normalizePolishingEntry(polishingDraft || defaultPolishingEntry());
  polishingDraft.lines.splice(Number(index), 1);
  render();
  toast("Polishing item removed.");
}

function deletePolishingStone(index) {
  polishingDraft = normalizePolishingEntry(polishingDraft || defaultPolishingEntry());
  polishingDraft.stones.splice(Number(index), 1);
  render();
  toast("Polishing stone detail removed.");
}

function deleteRefineryIssueLine(index) {
  refineryIssueDraft = normalizeRefineryIssue(refineryIssueDraft || defaultRefineryIssue());
  refineryIssueDraft.lines.splice(Number(index), 1);
  render();
  toast("Refinery issue line removed.");
}

function deleteMeltingIssueLine(index) {
  meltingIssueDraft = normalizeMeltingIssue(meltingIssueDraft || defaultMeltingIssue());
  meltingIssueDraft.lines.splice(Number(index), 1);
  render();
  toast("Melting issue line removed.");
}

function saveSmithWork() { return saveOperationalRecord("smith"); }

function saveCashWeightSmith() { return saveOperationalRecord("cashSmith"); }

function saveJewellerWork() { return saveOperationalRecord("jeweller"); }

function saveCashWeightJeweller() { return saveOperationalRecord("cashJeweller"); }

function saveStockAdjustment() { return saveOperationalRecord("adjustment"); }

function saveOpeningStock() { return saveOperationalRecord("opening"); }

function showOpeningStock() {
  const selectedDate = openingStockDraft?.openingDate || financialYearOpeningDate();
  const found = (state.openingStockEntries || []).find((item) => item.openingDate === selectedDate);
  openingStockDraft = normalizeOpeningStockEntry(found || { openingDate: selectedDate });
  render();
}


function saveGoldDeposit(type = "Deposit") { return saveOperationalRecord(type==='Withdrawal'?'withdrawal':'deposit'); }

function saveSample(type = "Issue") { return saveOperationalRecord(type==='Return'?'sampleReturn':'sampleIssue'); }

function savePolishing() { return saveOperationalRecord("polishing"); }

function currentServiceType() {
  return serviceWorkView === "Close Service / Job" ? "Close" : "New";
}

function activeServiceDraft(type = currentServiceType()) {
  const draft = type === "Close" ? serviceCloseDraft : serviceNewDraft;
  return normalizeServiceJob(draft || defaultServiceJob(type), type);
}

function setServiceDraft(type, draft) {
  if (type === "Close") serviceCloseDraft = normalizeServiceJob(draft, "Close");
  else serviceNewDraft = normalizeServiceJob(draft, "New");
}

function updateServiceDraftField(type, field, value) {
  const draft = activeServiceDraft(type);
  const numericFields = ["dueDays", "approxAmount", "advance", "cashPayment"];
  draft[field] = numericFields.includes(field) ? parseEntryNumber(value) : value;
  if (field === "partyName") {
    const party = [...(state.parties || []), ...(state.customers || [])].find((item) => item.name === value || item.customerName === value);
    if (party) {
      draft.partyAccount = party.customerCode || party.customerId || party.accountId || party.id || draft.partyAccount;
      draft.place = party.place || party.city || draft.place;
      draft.contactNo = party.mobile || party.phone || draft.contactNo;
    }
  }
  setServiceDraft(type, draft);
}

function readServiceEntryLine(row) {
  const readText = (field) => row.querySelector(`[data-line-field="${field}"]`)?.value?.trim() || "";
  const readNumber = (field) => parseEntryNumber(row.querySelector(`[data-line-field="${field}"]`)?.value);
  return normalizeServiceLine({
    itemName: readText("itemName"),
    description: readText("description"),
    nos: readNumber("nos"),
    gross: readNumber("gross"),
    stone: readNumber("stone"),
    net: readNumber("gross") - readNumber("stone"),
    complaint: readText("complaint")
  });
}

function updateServicePreview(row, line) {
  const input = row.querySelector(`[data-line-field="net"]`);
  if (input && document.activeElement !== input) input.value = numericValue(line.net);
}

function appendServiceLine(row) {
  const type = currentServiceType();
  const line = readServiceEntryLine(row);
  if (!line.itemName && !line.description && !line.complaint && line.gross <= 0 && line.net <= 0) {
    toast("Enter service item details before adding.");
    return;
  }
  const draft = activeServiceDraft(type);
  upsertEntryLine(row, draft.lines, line);
  setServiceDraft(type, draft);
  state.audit.unshift(audit(`Added ${line.itemName || "service item"} to ${type.toLowerCase()} service job`));
  render();
  toast("Service item added.");
}

function updateServiceLineField(type, index, field, value) {
  const draft = activeServiceDraft(type);
  const line = draft.lines[Number(index)];
  if (!line) return;
  if (["nos", "gross", "stone", "net"].includes(field)) line[field] = parseEntryNumber(value);
  else line[field] = value;
  draft.lines[Number(index)] = normalizeServiceLine({
    ...line,
    net: field === "net" ? line.net : Number(line.gross || 0) - Number(line.stone || 0)
  });
  setServiceDraft(type, draft);
}

function deleteServiceLine(type, index) {
  const draft = activeServiceDraft(type);
  draft.lines.splice(Number(index), 1);
  setServiceDraft(type, draft);
  render();
}

function resetServiceJob(type) {
  setServiceDraft(type, defaultServiceJob(type));
  render();
}

function deleteServiceJob(type) { return deleteOperationalRecord(type==='Close'?'serviceClose':'serviceNew'); }

function saveServiceJob(type) { return saveOperationalRecord(type==='Close'?'serviceClose':'serviceNew'); }

function saveRefineryIssue() { return saveOperationalRecord("refineryIssue"); }

function saveRefineryReturn() { return saveOperationalRecord("refineryReturn"); }

function saveRefineryFinalReturn() { return saveOperationalRecord("refineryFinal"); }

function saveMeltingIssue() { return saveOperationalRecord("meltingIssue"); }

function saveMeltingReturn() { return saveOperationalRecord("meltingReturn"); }




function resetSmithWork() { const config=operationalConfig("smith");config.set(freshOperationalRecord(config));render(); }

function resetCashWeightSmith() { const config=operationalConfig("cashSmith");config.set(freshOperationalRecord(config));render(); }

function resetJewellerWork() { const config=operationalConfig("jeweller");config.set(freshOperationalRecord(config));render(); }

function resetCashWeightJeweller() { const config=operationalConfig("cashJeweller");config.set(freshOperationalRecord(config));render(); }

function appendDirectPurchaseLine(row) {
  const line = readDirectPurchaseEntryLine(row);
  if (!line.itemId && !line.itemName && line.gross <= 0 && line.itemTotal <= 0) {
    toast("Enter direct purchase item details before adding.");
    return;
  }
  state.directPurchases ||= [normalizeDirectPurchaseBill()];
  const bill = normalizeDirectPurchaseBill(state.directPurchases[0]);
  upsertEntryLine(row, bill.lines, line);
  state.directPurchases[0] = bill;
  state.audit.unshift(audit(`Added ${line.itemName} to direct purchase`));
  saveState();
  render();
  toast("Direct purchase item added.");
}

function appendDirectPurchaseReturnLine(row) {
  const line = readDirectPurchaseEntryLine(row);
  if (!line.itemId && !line.itemName && line.gross <= 0 && line.itemTotal <= 0) {
    toast("Enter direct purchase return item details before adding.");
    return;
  }
  state.directPurchaseReturns ||= [normalizeDirectPurchaseReturnBill()];
  const bill = normalizeDirectPurchaseReturnBill(state.directPurchaseReturns[0]);
  upsertEntryLine(row, bill.lines, line);
  state.directPurchaseReturns[0] = bill;
  state.audit.unshift(audit(`Added ${line.itemName} to direct purchase return`));
  saveState();
  render();
  toast("Direct purchase return item added.");
}

function appendDmdReturnLine(row) {
  const line = readDmdReturnEntryLine(row);
  if (!line.itemDescription && !line.barcode && line.gross <= 0 && line.amount <= 0) {
    toast("Enter DMD return item details before adding.");
    return;
  }
  state.dmdReturns ||= [normalizeDmdReturnBill()];
  upsertEntryLine(row, state.dmdReturns[0].lines, line);
  state.audit.unshift(audit(`Added ${line.itemName} to DMD return`));
  saveState();
  render();
  toast("DMD return item added.");
}

function appendDmdReturnOrnamentLine(row) {
  const line = readDmdWholesaleEntryLine(row);
  if (!line.itemId && !line.itemDescription && line.gross <= 0 && line.salesAmt <= 0) {
    toast("Enter DMD return item details before adding.");
    return;
  }
  state.dmdReturns ||= [normalizeDmdReturnBill()];
  const bill = normalizeDmdReturnBill(state.dmdReturns[0]);
  upsertEntryLine(row, bill.ornamentLines, line);
  state.dmdReturns[0] = bill;
  state.audit.unshift(audit(`Added ${line.itemName} to DMD return`));
  scheduleDiamondHandoff("dmd-return-stone", line);
  saveState();
  render();
  toast("DMD return item added.");
}

function appendDmdReturnStoneLine(row) {
  const line = readDmdStoneEntryLine(row);
  if (!line.colorType && !line.shape && line.caratCent <= 0 && line.pcs <= 0) {
    toast("Enter DMD return stone details before adding.");
    return;
  }
  state.dmdReturns ||= [normalizeDmdReturnBill()];
  const bill = normalizeDmdReturnBill(state.dmdReturns[0]);
  upsertEntryLine(row, bill.diamondLines, line);
  state.dmdReturns[0] = bill;
  state.audit.unshift(audit("Added diamond stone to DMD return"));
  saveState();
  render();
  toast("DMD return stone added.");
}

function appendDmdWholesaleLine(row) {
  const line = readDmdWholesaleEntryLine(row);
  if (!line.itemId && !line.itemDescription && line.gross <= 0 && line.salesAmt <= 0) {
    toast("Enter DMD wholesale item details before adding.");
    return;
  }
  state.dmdWholesales ||= [normalizeDmdWholesaleBill()];
  upsertEntryLine(row, state.dmdWholesales[0].ornamentLines, line);
  state.audit.unshift(audit(`Added ${line.itemName} to DMD wholesale`));
  scheduleDiamondHandoff("dmd-wholesale-stone", line);
  saveState();
  render();
  toast("DMD wholesale item added.");
}

function appendDmdWholesaleClassicLine(row) {
  const line = readDmdReturnEntryLine(row);
  if (!line.itemDescription && !line.barcode && line.gross <= 0 && line.amount <= 0) {
    toast("Enter DMD wholesale item details before adding.");
    return;
  }
  state.dmdWholesales ||= [normalizeDmdWholesaleBill()];
  const bill = normalizeDmdWholesaleBill(state.dmdWholesales[0]);
  upsertEntryLine(row, bill.lines, line);
  state.dmdWholesales[0] = bill;
  state.audit.unshift(audit(`Added ${line.itemName} to DMD wholesale`));
  scheduleDiamondHandoff("dmd-wholesale-stone", line);
  saveState();
  render();
  toast("DMD wholesale item added.");
}

function appendDmdStoneLine(row) {
  const line = readDmdStoneEntryLine(row);
  if (!line.colorType && !line.shape && line.caratCent <= 0 && line.pcs <= 0) {
    toast("Enter diamond stone details before adding.");
    return;
  }
  state.dmdWholesales ||= [normalizeDmdWholesaleBill()];
  upsertEntryLine(row, state.dmdWholesales[0].diamondLines, line);
  state.audit.unshift(audit("Added diamond stone to DMD wholesale"));
  saveState();
  render();
  toast("Diamond stone added.");
}

function appendDiamondPurchaseOrnamentLine(row) {
  const line = readDmdWholesaleEntryLine(row);
  if (!line.itemId && !line.itemDescription && line.gross <= 0 && line.salesAmt <= 0) {
    toast("Enter diamond purchase item details before adding.");
    return;
  }
  state.diamondPurchases ||= [normalizeDiamondPurchaseBill()];
  const bill = normalizeDiamondPurchaseBill(state.diamondPurchases[0]);
  line.barcode ||= "DMD-" + crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
  upsertEntryLine(row, bill.ornamentLines, line);
  state.diamondPurchases[0] = bill;
  state.audit.unshift(audit(`Added ${line.itemName} to diamond purchase`));
  scheduleDiamondHandoff("diamond-purchase-stone", line);
  saveState();
  render();
  toast("Diamond purchase item added.");
}

function appendDiamondPurchaseStoneLine(row) {
  const line = readDmdPurchaseStoneEntryLine(row);
  if (!line.colorType && !line.shape && line.caratCent <= 0 && line.pcs <= 0) {
    toast("Enter diamond stone details before adding.");
    return;
  }
  state.diamondPurchases ||= [normalizeDiamondPurchaseBill()];
  const bill = normalizeDiamondPurchaseBill(state.diamondPurchases[0]);
  upsertEntryLine(row, bill.diamondLines, line);
  state.diamondPurchases[0] = bill;
  state.audit.unshift(audit("Added stone to diamond purchase"));
  saveState();
  render();
  toast("Diamond purchase stone added.");
}

function appendDiamondPurchaseReturnOrnamentLine(row) {
  const line = readDiamondPurchaseReturnEntryLine(row);
  if (!line.itemId && !line.itemName && !line.barcode && line.gross <= 0 && line.total <= 0) {
    toast("Enter diamond purchase return item details before adding.");
    return;
  }
  state.diamondPurchaseReturns ||= [normalizeDiamondPurchaseReturnBill()];
  const bill = normalizeDiamondPurchaseReturnBill(state.diamondPurchaseReturns[0]);
  upsertEntryLine(row, bill.ornamentLines, line);
  state.diamondPurchaseReturns[0] = bill;
  state.audit.unshift(audit(`Added ${line.itemName} to diamond purchase return`));
  scheduleDiamondHandoff("diamond-purchase-return-stone", line);
  saveState();
  render();
  toast("Diamond purchase return item added.");
}

function appendDiamondPurchaseReturnStoneLine(row) {
  const line = readDmdPurchaseStoneEntryLine(row);
  if (!line.colorType && !line.shape && line.caratCent <= 0 && line.pcs <= 0) {
    toast("Enter diamond return stone details before adding.");
    return;
  }
  state.diamondPurchaseReturns ||= [normalizeDiamondPurchaseReturnBill()];
  const bill = normalizeDiamondPurchaseReturnBill(state.diamondPurchaseReturns[0]);
  upsertEntryLine(row, bill.diamondLines, line);
  state.diamondPurchaseReturns[0] = bill;
  state.audit.unshift(audit("Added stone to diamond purchase return"));
  saveState();
  render();
  toast("Diamond purchase return stone added.");
}

function appendDmdStonePurchaseLine(row) {
  const line = readDmdStonePurchaseEntryLine(row);
  if (!line.itemName && !line.colorType && !line.shape && line.caratCent <= 0 && line.pcs <= 0) {
    toast("Enter DMD stone purchase details before adding.");
    return;
  }
  state.dmdStonePurchases ||= [normalizeDmdStonePurchaseBill()];
  const bill = normalizeDmdStonePurchaseBill(state.dmdStonePurchases[0]);
  upsertEntryLine(row, bill.lines, line);
  state.dmdStonePurchases[0] = bill;
  state.audit.unshift(audit("Added stone to DMD stone purchase"));
  saveState();
  render();
  toast("DMD stone purchase item added.");
}

