function masterSaveIndex(records, recordId, identity, getIdentity) {
  const normalize = (value) => String(value ?? "").trim().toUpperCase();
  const existing = recordId ? records.findIndex((record) => String(getIdentity(record)[0]) === recordId) : -1;
  if (recordId && existing < 0) {
    toast("This record no longer exists. Reopen the master list.");
    return null;
  }
  const keys = getIdentity(identity).map(normalize).filter(Boolean);
  if (records.some((record, index) => index !== existing && getIdentity(record).some((value) => keys.includes(normalize(value))))) {
    toast("This ID is already used by another record.");
    return null;
  }
  return existing;
}

const formHandlers = {
  pickSharedOrderAdvance(event) {
    event.preventDefault();
    const bill = currentSalesRecord();
    if (sharedBusy || sharedSalePending || !bill || bill.saved) return;
    const option = event.currentTarget.elements.orderAdvance.selectedOptions[0];
    bill.sharedOrderAdvance = option.value ? { id: option.value, amountPaise: Number(option.dataset.amount), customerId: bill.customerId } : undefined;
    bill.adjustments.salesOrder = (bill.sharedOrderAdvance?.amountPaise ?? 0) / 100;
    applyBillFinancials(bill);
    closeModal();
    render();
  },
  openSharedDiamondSale(event) {
    event.preventDefault();
    const id = new FormData(event.currentTarget).get("documentId");
    closeModal();
    return sharedDiamondSaleAction("open", id);
  },
  reverseSharedDiamondSale(event) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
    if (!reason) return;
    closeModal();
    return sharedDiamondSaleAction("void-bill", reason);
  },
  noop(event) {
    event.preventDefault();
    closeModal();
  },
  rate(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = form.get("date") || new Date().toLocaleDateString("en-GB");
    const time = form.get("time") || nowTime();
    const updates = [
      ["Gold", "24K", form.get("gold24")],
      ["Gold", "22K", form.get("gold22")],
      ["Gold", "21K", form.get("gold21")],
      ["Gold", "18K", form.get("gold18")],
      ["Gold", "Old Gold", form.get("oldGold")],
      ["Silver", "New", form.get("silverNew")],
      ["Silver", "Old", form.get("silverOld")]
    ].filter(([, , value]) => value !== null && value !== "" && !Number.isNaN(Number(value)));
    updates.forEach(([type, grade, value]) => {
      const next = {
        id: crypto.randomUUID(),
        type,
        grade,
        price: Number(value),
        reason: "Manual shop rate update",
        user: "Goldland",
        time,
        date
      };
      state.rates.push(next);
    });
    state.audit.unshift(audit(`Updated ${updates.length} shop rate rows`, time));
    saveAndClose("Shop rates updated.");
  },
  bill(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const rateValue = Number(form.get("rate"));
    const gross = Number(form.get("gross"));
    const stone = Number(form.get("stone"));
    const wastage = Number(form.get("wastage"));
    const net = Math.max(0, gross - stone);
    const making = Number(form.get("making"));
    const stoneCharge = Number(form.get("stoneCharge"));
    const discount = 0;
    const sectionKey = form.get("billSection").toLowerCase();
    const calculatedLine = calculateBillLine({
      barcode: form.get("barcode"),
      item: form.get("item") === "OLD GOLD" ? "OG" : form.get("item"),
      itemName: form.get("item"),
      description: form.get("description"),
      qty: Number(form.get("qty")),
      gross,
      stone,
      mudLess: Number(form.get("mudLess")),
      lessPct: Number(form.get("lessPct")),
      lessWeight: Number(form.get("lessWeight")),
      touchPct: Number(form.get("touchPct")),
      touchLess: Number(form.get("touchLess")),
      wastage,
      net,
      stoneCharge,
      rateLessPct: Number(form.get("rateLessPct") || 0),
      ratePct: 0,
      rate: rateValue,
      va: Number(form.get("va")),
      totalMc: making,
      makingCharge: making,
      taxPct: Number(form.get("taxPct")),
      cessPct: Number(form.get("cessPct")),
      huid: "",
      itemDescription: form.get("description")
    }, sectionKey);
    const taxAmount = Math.round(calculatedLine.tax);
    const total = calculatedLine.amount;
    const paymentMode = form.get("payment");
    const paymentBreakup = {
      cash: Number(form.get("cashPaid") || 0),
      gpay: Number(form.get("gpayPaid") || 0),
      card: Number(form.get("cardPaid") || 0),
      bank: Number(form.get("bankPaid") || 0),
      other: Number(form.get("otherPaid") || 0),
      reference: form.get("transactionRef") || ""
    };
    const mixedPaid = paymentBreakup.cash + paymentBreakup.gpay + paymentBreakup.card + paymentBreakup.bank + paymentBreakup.other;
    const paid = paymentMode === "Mixed" ? mixedPaid : Number(form.get("paid"));
    const customerCode = form.get("customerId") || nextCustomerId();
    const bill = {
      id: `GL-S-2026-${String(state.bills.length + 20).padStart(4, "0")}`,
      entryNo: form.get("entryNo"),
      refNo: form.get("entryNo"),
      billNo: form.get("billNo"),
      prepareEinvoice: form.get("prepareEinvoice") === "Yes",
      date: new Date().toLocaleDateString("en-GB"),
      time: nowTime(),
      customer: form.get("customer"),
      customerId: customerCode,
      customerCode,
      customerCity: form.get("city"),
      customerPlace: form.get("place"),
      customerState: form.get("state"),
      customerCountry: form.get("country"),
      customerPanGst: form.get("panGst"),
      customerPinCode: form.get("pinCode"),
      customerMobile: form.get("mobile"),
      customerEmail: form.get("email"),
      customerAadhaar: form.get("aadhaar"),
      customerAgent: form.get("agent"),
      customerOpeningBalance: Number(form.get("openingBalance") || 0),
      customerBalanceType: form.get("balanceType"),
      customerOpeningWeight: Number(form.get("openingWeight") || 0),
      customerWeightType: form.get("weightType"),
      customerBirthDate: form.get("birthDate"),
      customerJoinDate: form.get("joinDate"),
      staffId: form.get("staffId"),
      staffName: form.get("staffName"),
      address: form.get("address"),
      phone: form.get("phone"),
      type: form.get("billSection"),
      itemCategory: form.get("category"),
      amount: total,
      paid,
      paymentMode,
      paymentBreakup,
      discount,
      taxAmount,
      balance: total - paid,
      rateSnapshot: `22K ${money(rateValue)}/g`,
      sections: { sales: [], exchange: [], return: [] },
      line: calculatedLine
    };
    bill.sections[sectionKey].push(bill.line);
    bill.adjustments = {
      salesReturn: sectionKey === "return" ? total : 0,
      exchange: sectionKey === "exchange" ? total : 0,
      salesOrder: 0,
      coupon: 0,
      card: 0,
      totalAdjustments: sectionKey === "sales" ? 0 : total
    };
    bill.totals = {
      salesTotal: sectionKey === "sales" ? total : 0,
      dmdAmount: 0,
      kfcGstAmount: 0,
      addition: 0,
      flatDiscount: discount,
      rateDifference: 0,
      invoiceTotal: sectionKey === "sales" ? total : 0,
      ledgerBalance: 0,
      billAmountRoundOff: 0,
      cashReceived: paid,
      balance: (sectionKey === "sales" ? total : 0) - paid
    };
    upsertCustomerFromBill(bill);
    state.bills.unshift(bill);
    const staff = state.staffs.find((item) => item.staffId === bill.staffId || item.name === bill.staffName);
    if (staff) {
      staff.handled += 1;
      staff.sales += total;
    }
    state.audit.unshift(audit(`Created invoice ${bill.id} with frozen rate ${bill.rateSnapshot}`));
    saveAndClose("Bill saved with frozen rate snapshot.");
  },
  stock(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    state.stock.unshift({
      item: form.get("item"),
      purity: form.get("purity"),
      huid: form.get("huid") || "Pending HUID",
      qty: Number(form.get("qty")),
      gross: Number(form.get("gross")),
      opening: Number(form.get("opening") || form.get("gross")),
      addition: Number(form.get("addition")),
      deduction: Number(form.get("deduction")),
      closing: Number(form.get("opening") || form.get("gross")) + Number(form.get("addition")) - Number(form.get("deduction")),
      location: form.get("location"),
      status: form.get("status")
    });
    state.audit.unshift(audit(`Added stock item ${form.get("item")}`));
    saveAndClose("Stock item saved.");
  },
  async openSharedStockDocument(event) {
    event.preventDefault();
    if (sharedBusy) return;
    const id = new FormData(event.currentTarget).get("documentId");
    const kind = sharedStockDocumentKind();
    if (!kind || !id) return;
    sharedBusy = true;
    try {
      const result = await sharedRequest(`/api/pilot/stock-documents/${kind}/${encodeURIComponent(id)}`);
      showSharedStockDocument(result.document);
      closeModal();
    } catch (error) {
      sharedStatus = error.message;
      closeModal();
    } finally {
      sharedBusy = false;
      render();
    }
  },
  sharedStockDocumentReversal(event) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
    const kind = sharedStockDocumentKind();
    if (!kind || !reason) return;
    closeModal();
    const action = { "purchase-return": "void-bill", "stock-adjustment": "delete-stock-adjustment",
      "item-transfer": "transfer-delete", "gold-deposit": "delete-gold-deposit", "gold-withdrawal": "delete-gold-withdrawal",
      "sample-issue": "delete-sample-issue", "sample-return": "delete-sample-return", "polishing-work": "delete-polishing",
      "smith-work": "delete-smith-work", "cash-weight-smith": "delete-cash-smith", "jeweller-work": "delete-jeweller-work",
      "cash-weight-jeweller": "delete-cash-jeweller", "refinery-issue": "delete-refinery-issue",
      "refinery-return": "delete-refinery-return", "refinery-final": "delete-refinery-final",
      "melting-issue": "delete-melting-issue", "melting-return": "delete-melting-return",
      "service-new": "delete-service-new", "service-close": "delete-service-close",
      "complimentary-purchase": "delete-complimentary-purchase", "complimentary-issue": "delete-complimentary-issue" }[kind];
    return sharedStockDocumentAction(kind, action, reason);
  },
  openSharedPurchaseVariant(event) {
    event.preventDefault();
    const id = new FormData(event.currentTarget).get("id");
    closeModal();
    if (id) return sharedPurchaseVariantAction("edit-current-bill", id);
  },
  reverseSharedPurchaseVariant(event) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
    if (!reason) return;
    closeModal();
    return sharedPurchaseVariantAction("void-bill", reason);
  },
  reverseSharedRegularPurchase(event) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
    if (!reason) return;
    closeModal();
    return reverseSharedRegularPurchase(reason);
  },
  reverseSharedBarcodeReceipt(event) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
    if (!reason) return;
    closeModal();
    return sharedBarcodeReceiptCommand("delete", reason);
  },
  reverseSharedSale(event) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
    if (!reason) return;
    closeModal();
    return reverseSharedSale(reason);
  },
  reverseSharedBarcodeEdit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const id = form.get("id");
    const reason = String(form.get("reason") || "").trim();
    if (!id || !reason) return;
    closeModal();
    return reverseSharedBarcodeEdit(id, reason);
  },
  openSharedJournal(event) {
    event.preventDefault();
    const id = new FormData(event.currentTarget).get("id");
    closeModal();
    if (id) return sharedJournalAction("edit-journal-voucher", id);
  },
  openSharedVoucher(event) {
    event.preventDefault();
    const id = new FormData(event.currentTarget).get("id");
    closeModal();
    if (id) return sharedVoucherAction("edit", id);
  },
  reverseSharedScheme(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const reason = String(data.get("reason") || "").trim();
    if (!reason) return;
    closeModal();
    return writeSharedScheme({ id: crypto.randomUUID(), kind: data.get("kind"), target: data.get("target"),
      version: Number(data.get("version") || 0), reason });
  },
  openSharedSchemeVoucher(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget), kind = data.get("kind");
    const record = sharedSchemeVoucherHistory[kind]?.find((item) => item.id === data.get("id"));
    if (!record) return;
    if (kind === "collection") schemeCollectionDraft = record;
    else schemeClosureDraft = record;
    closeModal();
    sharedStatus = record.reversal ? "Scheme entry reversed." : "";
    render();
  },
  async openSharedPdc(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [type, id] = String(form.get("target") || "").split(":");
    if (!id) return;
    closeModal();
    try {
      const { document: record } = await sharedRequest(`/api/pilot/pdc/${encodeURIComponent(type)}/${encodeURIComponent(id)}`);
      if (form.get("command") === "reverse" && !record.reversal) return promptSharedPdcReverse(type, id);
      if (form.get("command") === "clear" && type === "submission" && !record.reversal) return promptSharedPdcClearance(record);
      showSharedPdc(record);
    } catch (error) {
      sharedStatus = error.message;
    }
    render();
  },
  reverseSharedPdc(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [type, id] = String(form.get("target") || "").split(":");
    const reason = String(form.get("reason") || "").trim();
    if (!id || !reason) return;
    closeModal();
    return postSharedPdc(type, { reason }, id);
  },
  clearSharedPdc(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const chequeId = form.get("chequeId"), submissionId = form.get("submissionId"), date = form.get("date");
    if (!chequeId || !submissionId || !date) return;
    closeModal();
    return postSharedPdc("clearance", { id: crypto.randomUUID(), header: { date }, lines: [{ chequeId, submissionId }] });
  },
  sharedVoucherReversal(event) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
    if (!reason) return;
    closeModal();
    return sharedVoucherAction("delete", reason);
  },
  sharedJournalReversal(event) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
    if (!reason) return;
    closeModal();
    return sharedJournalAction("delete-journal-voucher", reason);
  },
  itemMaster(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const recordId = form.get("recordId");
    const openingGross = Number(form.get("openingGross") || 0);
    const openingStone = Number(form.get("openingStone") || 0);
    const closingGross = Number(form.get("closingGross") || openingGross);
    const closingStone = Number(form.get("closingStone") || openingStone);
    const item = normalizeItemMaster({
      itemId: form.get("itemId"),
      itemName: form.get("itemName"),
      regionalName: form.get("regionalName"),
      subGroup: form.get("subGroup") || form.get("subGroupCode"),
      product: form.get("product") || form.get("itemGroup"),
      brand: form.get("brand"),
      model: form.get("model"),
      description1: form.get("description1"),
      description2: form.get("description2"),
      hsnTax: form.get("hsnTax"),
      typeWastage: form.get("typeWastage"),
      wastage: Number(form.get("wastage") || 0),
      va: Number(form.get("va") || 0),
      mcGram: Number(form.get("mcGram") || 0),
      openingNos: Number(form.get("openingNos") || 0),
      openingGross,
      openingStone,
      openingNet: Math.max(0, openingGross - openingStone),
      openingDate: form.get("openingDate"),
      itemStockTouch: Number(form.get("itemStockTouch") || 0),
      closingNos: Number(form.get("closingNos") || 0),
      closingGross,
      closingStone,
      closingNet: Math.max(0, closingGross - closingStone),
      closingStockTouch: Number(form.get("closingStockTouch") || 0),
      ornament: form.get("ornament") === "on",
      barcodeCompulsory: form.get("barcodeCompulsory") === "on",
      reservedItem: form.get("reservedItem") === "on",
      hideInStockReports: form.get("hideInStockReports") === "on"
    });
    const existingIndex = masterSaveIndex(state.itemMasters, recordId, item, (master) => [master.itemId]);
    if (existingIndex === null) return;
    if (existingIndex >= 0) {
      state.itemMasters[existingIndex] = item;
      state.audit.unshift(audit(`Updated item master ${item.itemId} - ${item.itemName}`));
    } else {
      state.itemMasters.unshift(item);
      state.audit.unshift(audit(`Created item master ${item.itemId} - ${item.itemName}`));
    }
    managementSelection.itemMaster = item.itemId;
    return saveAndClose(existingIndex >= 0 ? "Item master updated." : "Item master saved.");
  },
  async quickCustomer(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (sharedWorkspace) {
      if (sharedBusy) return;
      sharedBusy = true;
      try {
        const fields = ["customerCode", "name", "phone", "address", "place", "city", "state", "panGst"];
        const { customer } = await sharedRequest("/api/pilot/customers", "POST",
          Object.fromEntries(fields.map((key) => [key, String(form.get(key) ?? "")])));
        state.parties = [customer, ...state.parties.filter(({ id }) => id !== customer.id)];
        if (!currentSalesRecord()?.saved) {
          applyCustomerToCurrentBill(customer, document.querySelector(".classic-billing-shell, .transaction-entry-header"));
        }
        closeModal();
        render();
        toast("Customer saved and loaded.");
      } catch (error) {
        toast(error.message);
      } finally {
        sharedBusy = false;
      }
      return;
    }
    const customer = normalizeParty({
      id: form.get("customerCode") || nextCustomerId(),
      customerCode: form.get("customerCode") || nextCustomerId(),
      type: "Customer",
      name: form.get("name"),
      phone: form.get("phone"),
      mobile: form.get("phone"),
      address: form.get("address"),
      place: form.get("place"),
      city: form.get("city"),
      state: form.get("state") || "KERALA",
      country: "INDIA",
      panGst: form.get("panGst"),
      status: "Active"
    });
    const existingIndex = state.parties.findIndex((party) => party.type === "Customer" && (
      party.customerCode === customer.customerCode ||
      party.id === customer.id ||
      (customer.phone && (party.phone === customer.phone || party.mobile === customer.phone)) ||
      party.name === customer.name
    ));
    if (existingIndex >= 0) state.parties[existingIndex] = normalizeParty({ ...state.parties[existingIndex], ...customer });
    else state.parties.unshift(customer);
    applyCustomerToCurrentBill(customer, document.querySelector(".classic-billing-shell, .transaction-entry-header"));
    closeModal();
    saveState();
    render();
    toast(existingIndex >= 0 ? "Customer updated and loaded." : "Customer added and loaded.");
  },
  party(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const recordId = form.get("recordId");
    const party = normalizeParty({
      customerCode: form.get("customerCode"),
      name: form.get("name"),
      type: form.get("type"),
      openingBalance: form.get("openingBalance"),
      balanceType: form.get("balanceType"),
      openingWeight: form.get("openingWeight"),
      weightType: form.get("weightType"),
      opDate: form.get("opDate"),
      address: form.get("address"),
      city: form.get("city"),
      place: form.get("place"),
      state: form.get("state"),
      country: form.get("country"),
      panGst: form.get("panGst"),
      gstin: form.get("gstin"),
      fax: form.get("fax"),
      website: form.get("website"),
      pinCode: form.get("pinCode"),
      phone: form.get("phone"),
      mobile: form.get("mobile"),
      email: form.get("email"),
      aadhaar: form.get("aadhaar"),
      agent: form.get("agent"),
      status: form.get("status") || "Active",
      birthDate: form.get("birthDate"),
      joinDate: form.get("joinDate"),
      touch: form.get("touch"),
      convTouch: form.get("convTouch"),
      wastage: form.get("wastage")
    });
    const existingIndex = masterSaveIndex(state.parties, recordId, party, (item) => [item.id, item.customerCode]);
    if (existingIndex === null) return;
    if (existingIndex >= 0) {
      state.parties[existingIndex] = normalizeParty({ ...state.parties[existingIndex], ...party, id: state.parties[existingIndex].id });
      state.audit.unshift(audit(`Updated ${form.get("type")} ${form.get("name")}`));
      managementSelection.parties[form.get("type")] = state.parties[existingIndex].id;
    } else {
      state.parties.unshift(party);
      state.audit.unshift(audit(`Added ${form.get("type")} ${form.get("name")}`));
      managementSelection.parties[form.get("type")] = party.id;
    }
    return saveAndClose(existingIndex >= 0 ? "Master record updated." : "Party saved.");
  },
  staff(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const recordId = form.get("recordId");
    const staff = normalizeStaff({
      staffId: form.get("staffId"),
      employeeId: form.get("employeeId"),
      name: form.get("name"),
      designation: form.get("designation"),
      openingBalance: form.get("openingBalance"),
      balanceType: form.get("balanceType"),
      opDate: form.get("opDate"),
      address: form.get("address"),
      city: form.get("city"),
      place: form.get("place"),
      state: form.get("state"),
      country: form.get("country"),
      phone: form.get("mobile"),
      mobile: form.get("mobile"),
      pointCardNo: form.get("pointCardNo"),
      basicSalary: form.get("basicSalary"),
      ta: form.get("ta"),
      da: form.get("da"),
      hra: form.get("hra"),
      status: form.get("status"),
      birthDate: form.get("birthDate"),
      joinDate: form.get("joinDate"),
      handled: 0,
      sales: 0
    });
    const existingIndex = masterSaveIndex(state.staffs, recordId, staff, (item) => [item.staffId, item.employeeId]);
    if (existingIndex === null) return;
    if (existingIndex >= 0) {
      state.staffs[existingIndex] = normalizeStaff({ ...state.staffs[existingIndex], ...staff, handled: state.staffs[existingIndex].handled, sales: state.staffs[existingIndex].sales });
      state.audit.unshift(audit(`Updated employee ${form.get("name")}`));
    } else {
      state.staffs.unshift(staff);
      state.audit.unshift(audit(`Added employee ${form.get("name")}`));
    }
    managementSelection.employee = staff.staffId;
    return saveAndClose(existingIndex >= 0 ? "Employee updated." : "Employee saved.");
  },
  work(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const issue = Number(form.get("issue"));
    const receive = Number(form.get("receive"));
    state.workLogs.unshift({
      refNo: form.get("refNo"),
      date: form.get("date"),
      workflow: event.currentTarget.dataset.workflow,
      action: form.get("action"),
      party: form.get("party"),
      item: form.get("item"),
      qty: Number(form.get("qty")),
      gross: Number(form.get("gross")),
      issue,
      receive,
      balance: issue - receive,
      status: form.get("status")
    });
    state.audit.unshift(audit(`Added ${event.currentTarget.dataset.workflow} ${form.get("action")} entry`));
    saveAndClose("Stock workflow entry saved.");
  },
  scheme(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const member = form.get("member");
    const amount = Number(form.get("amount"));
    const record = state.schemes.find((scheme) => scheme.member === member);
    if (record) {
      record.due = Math.max(0, Number(record.due) - amount);
      record.balance = Number(record.balance) + amount;
      record.book = form.get("book") || record.book;
      record.memberId = form.get("memberId") || record.memberId;
      record.opWeight = Number(form.get("opWeight") || record.opWeight);
      record.collection = Number(record.collection || 0) + amount;
      state.audit.unshift(audit(`Collected ${money(amount)} from ${member}`));
    }
    saveAndClose("Scheme collection posted.");
  },
  account(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const debit = Number(form.get("debit"));
    const credit = Number(form.get("credit"));
    state.accounts.unshift({
      date: form.get("date"),
      vouNo: form.get("vouNo"),
      ledger: form.get("ledger"),
      particular: form.get("narration"),
      debit,
      credit,
      balance: debit - credit,
      crdr: debit >= credit ? "Dr" : "Cr"
    });
    state.audit.unshift(audit(`Added account entry for ${form.get("ledger")}`));
    saveAndClose("Account entry saved.");
  },
  accountMaster(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const recordId = form.get("recordId");
    const account = normalizeAccountMaster({
      accountId: form.get("accountId"),
      accountName: form.get("accountName"),
      aliasName: form.get("aliasName"),
      subSchedule: form.get("subSchedule"),
      openingBalance: form.get("openingBalance"),
      balanceType: form.get("balanceType"),
      opDate: form.get("opDate"),
      status: form.get("status"),
      costCenter: form.get("costCenter"),
      mobile: form.get("mobile"),
      adminOnly: form.get("adminOnly") === "Yes"
    });
    const existingIndex = masterSaveIndex(state.accountMasters, recordId, account, (item) => [item.accountId]);
    if (existingIndex === null) return;
    if (existingIndex >= 0) {
      state.accountMasters[existingIndex] = account;
      state.audit.unshift(audit(`Updated account master ${form.get("accountName")}`));
    } else {
      state.accountMasters.unshift(account);
      state.audit.unshift(audit(`Created account master ${form.get("accountName")}`));
    }
    managementSelection.accountMaster = account.accountId;
    return saveAndClose(existingIndex >= 0 ? "Account master updated." : "Account master saved.");
  },
  itemCategory(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const key = form.get("key");
    const recordId = form.get("recordId");
    const record = normalizeCategoryForm(key, form);
    const list = state.itemCategories[key] || [];
    const existingIndex = masterSaveIndex(list, recordId, record, (item) => [item.id]);
    if (existingIndex === null) return;
    if (existingIndex >= 0) {
      list[existingIndex] = record;
      state.audit.unshift(audit(`Updated ${categoryTitle(key)} ${record.id}`));
    } else {
      list.unshift(record);
      state.audit.unshift(audit(`Created ${categoryTitle(key)} ${record.id}`));
    }
    state.itemCategories[key] = list;
    managementSelection.categories[key] = record.id;
    return saveAndClose(existingIndex >= 0 ? "Category record updated." : "Category record saved.");
  },
  miscellaneous(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const key = form.get("key");
    const recordId = form.get("recordId");
    const record = normalizeMiscForm(key, form);
    const list = state.miscellaneous[key] || [];
    const existingIndex = masterSaveIndex(list, recordId, record, (item) => [miscRecordId(item)]);
    if (existingIndex === null) return;
    if (existingIndex >= 0) {
      list[existingIndex] = record;
      state.audit.unshift(audit(`Updated ${miscellaneousTitle(key)} ${miscRecordId(record)}`));
    } else {
      list.unshift(record);
      state.audit.unshift(audit(`Created ${miscellaneousTitle(key)} ${miscRecordId(record)}`));
    }
    state.miscellaneous[key] = list;
    managementSelection.miscellaneous[key] = miscRecordId(record);
    return saveAndClose(existingIndex >= 0 ? "Miscellaneous record updated." : "Miscellaneous record saved.");
  }
};

function normalizeMiscForm(key, form) {
  if (key === "agents" || key === "nonTradeSuppliers") {
    return normalizeMiscParty({
      id: form.get("id"),
      name: form.get("name"),
      subSchedule: form.get("subSchedule"),
      openingBalance: form.get("openingBalance"),
      balanceType: form.get("balanceType"),
      opDate: form.get("opDate"),
      openingWeight: form.get("openingWeight"),
      weightType: form.get("weightType"),
      address: form.get("address"),
      city: form.get("city"),
      place: form.get("place"),
      state: form.get("state"),
      country: form.get("country"),
      gstin: form.get("gstin"),
      fax: form.get("fax"),
      phone: form.get("phone"),
      mobile: form.get("mobile"),
      email: form.get("email"),
      website: form.get("website"),
      status: form.get("status"),
      birthDate: form.get("birthDate"),
      joinDate: form.get("joinDate")
    }, key === "agents" ? "A" : "N");
  }
  if (key === "areas" || key === "counters") return normalizeSimpleMisc({ id: form.get("id"), name: form.get("name"), description: form.get("description") });
  if (key === "costCenters") return { id: form.get("id"), name: form.get("name"), controlAccount: form.get("controlAccount"), isDefault: form.get("isDefault") === "Yes" };
  if (key === "discountCoupons") return { id: form.get("couponNo"), couponNo: form.get("couponNo"), value: Number(form.get("value") || 0), active: form.get("active") !== "No" };
  if (key === "stockLocations") return { id: form.get("id"), name: form.get("name"), isDefault: form.get("isDefault") === "Yes" };
  if (key === "cards") return { id: form.get("id"), code: form.get("code"), name: form.get("name"), bank: form.get("bank"), bankChargeId: form.get("bankChargeId"), commissionPct: Number(form.get("commissionPct") || 0) };
  if (key === "taxSchedules") return { id: form.get("id"), value: Number(form.get("value") || 0), description: form.get("description"), purchaseTax: Number(form.get("purchaseTax") || 0), salesTax: Number(form.get("salesTax") || 0), cess: Number(form.get("cess") || 0), inputVat: form.get("inputVat") };
  return normalizeSimpleMisc({ id: form.get("id"), name: form.get("name"), description: form.get("description") });
}

function normalizeCategoryForm(key, form) {
  if (key === "units") {
    return { id: form.get("id"), name: form.get("name") };
  }
  if (key === "subGroups") {
    return { id: form.get("id"), name: form.get("name"), remarks: form.get("remarks") };
  }
  if (key === "prefixes") {
    const number = Number(form.get("number") || 0);
    return { id: String(number), number, description: form.get("description"), prefix: form.get("prefix") };
  }
  return {
    id: form.get("id"),
    name: form.get("name"),
    status: form.get("status"),
    description: form.get("description")
  };
}

function saveAndClose(message) {
  if (sharedWorkspace && (active === "Management" || (active === "Purchase" && purchaseView === "Purchase Invoice"))) return commitSharedMasters(message);
  saveState();
  closeModal();
  render();
  toast(message);
}

function closeModal() {
  document.querySelector(".modal-backdrop")?.remove();
}

function toast(message) {
  document.querySelector(".toast")?.remove();
  document.body.insertAdjacentHTML("beforeend", `<div class="toast">${message}</div>`);
  setTimeout(() => document.querySelector(".toast")?.remove(), 2800);
}

function icon(name) {
  const icons = {
    Dashboard: "M3 13h8V3H3v10Zm10 8h8V3h-8v18ZM3 21h8v-6H3v6Z",
    Billing: "M5 3h14v18l-2-1-2 1-2-1-2 1-2-1-2 1V3Zm4 5h6M9 12h6M9 16h4",
    Transactions: "M4 5h11M4 12h16M4 19h11M16 3l3 2-3 2M16 17l3 2-3 2",
    Stock: "M4 7 12 3l8 4-8 4-8-4Zm0 5 8 4 8-4M4 17l8 4 8-4",
    "Work Orders": "M4 6h10M4 12h16M4 18h10M17 4l3 2-3 2M17 16l3 2-3 2",
    Management: "M4 6h16M4 12h16M4 18h16M7 6v12M17 6v12",
    Customers: "M16 11a4 4 0 1 0-8 0M4 21a8 8 0 0 1 16 0",
    Staffs: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 21a5 5 0 0 1 10 0M11 21a5 5 0 0 1 10 0",
    Schemes: "M12 3v18M5 8h14M7 16h10",
    Accounts: "M4 4h16v16H4V4Zm4 4h8M8 12h8M8 16h5",
    "Financial Reports": "M4 20V10m5 10V4m5 16v-7m5 7V7M3 20h18",
    Reports: "M5 3h10l4 4v14H5V3Zm9 0v5h5",
    "Complimentary Item": "M4 7h16v10H4V7Zm2 3h5v2H6v-2Zm7 0h5v2h-5v-2ZM6 14h12"
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}" /></svg>`;
}

const sharedWorkspaceReady = sharedWorkspace ? startSharedWorkspace() : null;
if (!sharedWorkspace) render();

