function openPrintModal(bill = state.bills[0]) {
  if (!bill) {
    toast("No bill available to print.");
    return;
  }
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop print-modal-backdrop">
      <section class="modal print-modal">
        <div class="panel-head">
          <div>
            <h2>Print Customer Copy</h2>
            <p>This is the bill format the customer can take after purchase.</p>
          </div>
          <div class="button-row no-print">
            <button type="button" class="secondary" data-action="close-modal">Cancel</button>
            <button type="button" class="primary" data-action="print-now">Print</button>
          </div>
        </div>
        ${invoicePreview(bill)}
      </section>
    </div>
  `);
  document.querySelector("[data-action='close-modal']").addEventListener("click", closeModal);
  document.querySelector("[data-action='print-now']").addEventListener("click", () => handleAction("print-now"));
}

function openCardTransactionsModal(source) {
  const scope = source?.dataset?.cardScope || "sales";
  const bill = scope === "order" ? salesOrderBill() : state.bills[0] || {};
  const breakup = normalizePaymentBreakup(bill.paymentBreakup);
  const cardMasters = sharedWorkspace ? [
    { name: state.miscellaneous?.cards?.[0]?.name || "UPI" },
    { name: state.miscellaneous?.cards?.[1]?.name || "Debit Card" },
    { name: state.miscellaneous?.cards?.[2]?.name || "Credit Card" },
    { name: state.miscellaneous?.cards?.[3]?.name || "Other" }
  ] : state.miscellaneous?.cards?.length ? state.miscellaneous.cards : normalizeMiscellaneous(seed.miscellaneous).cards;
  const rows = cardMasters.map((card, index) => [
    String(index + 1),
    card.name,
    editCell(index === 0 ? "cardUpi" : index === 1 ? "cardDebit" : index === 2 ? "cardCredit" : "cardOther", moneyValue(index === 0 ? breakup.gpay : index === 1 ? breakup.card : index === 2 ? 0 : breakup.other), "decimal"),
    editCell(index === 0 ? "upiRef" : index === 1 ? "debitCardNo" : index === 2 ? "creditCardNo" : "otherCardNo", index === 0 ? breakup.reference || "" : ""),
    editCell(index === 0 ? "upiHolder" : index === 1 ? "debitHolder" : index === 2 ? "creditHolder" : "otherHolder", bill.customer || "")
  ]);
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop card-modal-backdrop">
      <section class="modal card-modal" data-card-scope="${scope}">
        <div class="card-modal-title">
          <h2>Card Transactions</h2>
          <button type="button" class="icon-close" data-action="close-modal">x</button>
        </div>
        ${table(["#", "Card Name", "Amount", "Card Number", "Card Holder Name"], rows)}
        <div class="card-modal-footer">
          <output class="card-total">${money(breakup.gpay + breakup.card + breakup.other)}</output>
          <button type="button" class="primary dark-action" data-action="save-card-transactions">OK</button>
          <button type="button" class="secondary dark-action" data-action="close-modal">Close</button>
        </div>
      </section>
    </div>
  `);
  document.querySelectorAll(".card-modal [data-line-field]").forEach((input) => {
    input.addEventListener("input", updateCardModalTotal);
  });
  document.querySelectorAll(".card-modal [data-action]").forEach((button) => {
    button.addEventListener("click", () => handleAction(button.dataset.action, button));
  });
  updateCardModalTotal();
}

function updateCardModalTotal() {
  const modal = document.querySelector(".card-modal");
  if (!modal) return;
  const total = ["cardUpi", "cardDebit", "cardCredit", "cardOther"].reduce((sum, field) => {
    const value = modal.querySelector(`[data-line-field="${field}"]`)?.value || "0";
    return sum + parseEntryNumber(value);
  }, 0);
  modal.querySelector(".card-total").textContent = money(total);
}

function saveCardTransactions() {
  const modal = document.querySelector(".card-modal");
  if (!modal) return;
  const bill = modal.dataset.cardScope === "order" ? salesOrderBill() : state.bills[0];
  if (!bill) return;
  const read = (field) => parseEntryNumber(modal.querySelector(`[data-line-field="${field}"]`)?.value);
  const readText = (field) => modal.querySelector(`[data-line-field="${field}"]`)?.value || "";
  const card = read("cardDebit") + read("cardCredit");
  const gpay = read("cardUpi");
  const other = read("cardOther");
  bill.paymentBreakup = {
    ...bill.paymentBreakup,
    gpay,
    card,
    other,
    reference: readText("upiRef") || readText("debitCardNo") || readText("creditCardNo")
  };
  bill.adjustments = {
    ...bill.adjustments,
    card: card + gpay + other
  };
  applyBillFinancials(bill);
  state.audit.unshift(audit("Updated card transaction split"));
  saveState();
  closeModal();
  render();
  toast("Card transactions updated.");
}

function openRateModal() {
  const workflowLabel = "Update Shop Rate";
  const gold22 = latestRateValue("Gold", "22K", 14450);
  const gold24 = latestRateValue("Gold", "24K", Math.round((gold22 / 22) * 24));
  const gold21 = latestRateValue("Gold", "21K", Number(((gold22 / 22) * 21).toFixed(3)));
  const gold18 = latestRateValue("Gold", "18K", Number(((gold22 / 22) * 18).toFixed(3)));
  const oldGold = latestRateValue("Gold", "Old Gold", gold22);
  const silverNew = latestRateValue("Silver", "New", latestRateValue("Silver", "999", 200));
  const silverOld = latestRateValue("Silver", "Old", 60);
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop rate-modal-backdrop">
      <form class="rate-update-window" data-form="rate">
        <header class="rate-window-title">
          <span>Rate Update</span>
          <button type="button" data-action="close-modal">x</button>
        </header>
        <div class="rate-date-row">
          <label><span>Date</span><input name="date" value="${new Date().toLocaleDateString("en-GB")}" /></label>
          <label><span>Time</span><input name="time" value="${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true })}" /></label>
        </div>
        <section class="rate-grid-section">
          <h3>Gold Rate</h3>
          <div class="rate-grid rate-grid-head"><span></span><span>1 Gram</span><span>8 Gram</span></div>
          ${rateInputRow("24 Ct", "gold24", gold24, 8)}
          ${rateInputRow("22 Ct", "gold22", gold22, 8)}
          ${rateInputRow("21 Ct", "gold21", gold21, 8)}
          ${rateInputRow("18 Ct", "gold18", gold18, 8)}
          ${rateInputRow("Old Gold", "oldGold", oldGold, 8)}
        </section>
        <section class="rate-grid-section silver-section">
          <h3>Silver Rate</h3>
          <div class="rate-grid rate-grid-head"><span></span><span>1 Gram</span><span>10 Gram</span></div>
          ${rateInputRow("New", "silverNew", silverNew, 10, "silver")}
          ${rateInputRow("Old", "silverOld", silverOld, 10, "silver")}
        </section>
        <div class="rate-window-rule"></div>
        <footer class="rate-window-actions">
          <button class="classic-blue-button">Update</button>
          <button type="button" class="classic-blue-button" data-action="show-rate-history">Show History</button>
          <button type="button" class="classic-next-button" data-action="close-modal">&gt;&gt;</button>
        </footer>
      </form>
    </div>
  `);
  const modal = document.querySelector(".rate-update-window");
  modal.addEventListener("submit", formHandlers.rate);
  modal.querySelectorAll("[data-action='close-modal']").forEach((button) => button.addEventListener("click", closeModal));
  modal.querySelector("[data-action='show-rate-history']").addEventListener("click", openRateHistoryModal);
  setupRateUpdateGrid(modal);
}

function rateInputRow(label, name, value, multiplier, variant = "gold") {
  return `<div class="rate-grid rate-input-row ${variant}">
    <strong>${label}</strong>
    <input name="${name}" data-rate-source="${name}" data-rate-multiplier="${multiplier}" type="number" min="0" step="0.001" value="${moneyValue(value)}" />
    <input data-rate-total="${name}" value="${moneyValue(Number(value || 0) * multiplier)}" readonly />
  </div>`;
}

function setupRateUpdateGrid(modal) {
  modal.querySelectorAll("[data-rate-source]").forEach((inputItem) => {
    const updateTotal = () => {
      const multiplier = Number(inputItem.dataset.rateMultiplier || 1);
      const total = modal.querySelector(`[data-rate-total="${inputItem.dataset.rateSource}"]`);
      if (total) total.value = moneyValue(Number(inputItem.value || 0) * multiplier);
    };
    inputItem.addEventListener("input", updateTotal);
    updateTotal();
  });
}

function openRateHistoryModal() {
  closeModal();
  openModal(
    "Rate History",
    "Every owner-approved intraday rate change is listed here.",
    `<section class="form-section wide">${rateTimeline()}</section>`,
    "Close",
    "noop"
  );
}

function openBillModal() {
  const active22k = latestRates().find((r) => r.type === "Gold" && r.grade === "22K")?.price || 0;
  const itemOptions = ["OLD GOLD", ...state.stock.map((item) => item.item)];
  openModal(
    "Bill Entry Details",
    "Enter only the fields used in the Sales, Exchange and Return bill tables.",
    `<section class="form-section wide">
       <h3>Bill Details</h3>
       <div class="form-section-grid compact">
         ${input("entryNo", "Entry No, Ref No", `C${String(state.bills.length + 2034).padStart(5, "0")}`)}
         ${input("billNo", "Bill No", "20260521_1")}
         ${select("staffId", "Staff ID", state.staffs.map((staff) => staff.staffId))}
         ${select("staffName", "Staff, Agent", staffNameOptions())}
         ${select("category", "Item Category", ["B2C", "B2B"])}
         ${select("prepareEinvoice", "Prepare eINVOICE", ["No", "Yes"])}
       </div>
     </section>
     <section class="form-section">
       <h3>Customer Balance</h3>
       <div class="form-section-grid two">
         ${input("customerId", "Cust ID", "")}
         ${input("customer", "Customer Name", "Walk-in customer", "text", "required")}
         ${input("openingBalance", "Opening Balance", "0", "number", "min='0' step='0.01'")}
         ${select("balanceType", "Balance Type", ["Dr", "Cr"])}
         ${input("openingWeight", "Opening Weight", "0", "number", "min='0' step='0.001'")}
         ${select("weightType", "Weight Type", ["Give", "Receive"])}
       </div>
     </section>
     <section class="form-section">
       <h3>Customer Contact</h3>
       <div class="form-section-grid two">
         ${input("address", "Address", "")}
         ${input("city", "City", "")}
         ${input("place", "Place", "")}
         ${select("state", "State/Province", ["KERALA", "TAMIL NADU", "KARNATAKA", "OTHER"])}
         ${select("country", "Country", ["INDIA", "UAE", "OTHER"])}
         ${input("phone", "Phone", "")}
         ${input("mobile", "Mobile", "")}
       </div>
     </section>
     <section class="form-section">
       <h3>Customer Identity</h3>
       <div class="form-section-grid two">
         ${input("panGst", "PAN/GST", "")}
         ${input("pinCode", "PIN Code", "")}
         ${input("email", "Email Address", "", "email")}
         ${input("aadhaar", "Aadhar", "")}
         ${select("agent", "Agent", agentNameOptions())}
         ${select("customerStatus", "Status", ["Active", "Inactive"])}
         ${input("birthDate", "D-O-Birth", "26/12/2000")}
         ${input("joinDate", "Join", new Date().toLocaleDateString("en-GB"))}
       </div>
     </section>
     <section class="form-section wide compact-section">
       <h3>Section & Rate</h3>
       <div class="form-section-grid tight">
         ${select("billSection", "Billing section", ["Sales", "Exchange", "Return"])}
         ${input("rate", "Approved 22K rate", active22k, "number", "min='0' step='0.01' required")}
       </div>
     </section>
     <section class="form-section wide">
       <h3>Table Row</h3>
       <div class="form-section-grid">
         ${input("barcode", "Barcode", "GL22-NEW")}
         ${select("item", "Item / Name", itemOptions)}
         ${input("description", "Description", "22K gold chain")}
         ${input("qty", "Qty", "1", "number", "min='0' step='0.001' required")}
         ${input("gross", "Gross weight", "8.240", "number", "min='0' step='0.001' required")}
         ${input("stone", "Stone weight", "0", "number", "min='0' step='0.001'")}
         ${input("wastage", "Wastage", "0", "number", "min='0' step='0.001'")}
         ${input("mudLess", "MudLess", "0", "number", "min='0' step='0.001'")}
         ${input("lessPct", "Less%", "0", "number", "min='0' step='0.01'")}
         ${input("lessWeight", "Less Weight", "0", "number", "min='0' step='0.001'")}
         ${input("touchPct", "Touch%", "0", "number", "min='0' step='0.01'")}
         ${input("touchLess", "Touch Less", "0", "number", "min='0' step='0.001'")}
         ${input("stoneCharge", "Stone charge", "0", "number", "min='0' step='0.01'")}
         ${input("va", "VA%", "4.5", "number", "min='0' step='0.01'")}
         ${input("making", "MC auto value", "0", "number", "readonly title='Auto: Net weight * VA% * Rate'")}
         ${input("taxPct", "Tax%", "3", "number", "min='0' step='0.01'")}
         ${input("cessPct", "CessPerc", "0", "number", "min='0' step='0.01'")}
       </div>
       <div class="bill-row-previews">
         <div data-section-preview="Sales">${table(salesEntryColumns(), [salesEntryRow(normalizeBillLine({ itemName: "22K Chain", barcode: "GL22-NEW", description: "22K gold chain", qty: 1, gross: 8.24, stone: 0, wastage: 0, rate: active22k, va: 4.5, makingCharge: 6200, totalMc: 6200, taxPct: 3 }, 0, {}, "sales"))])}</div>
         <div data-section-preview="Exchange">${table(exchangeEntryColumns(), [exchangeEntryRow(normalizeBillLine({ item: "OG", itemName: "OLD GOLD", qty: 1, gross: 8.24, stone: 0, mudLess: 0, lessPct: 0, lessWeight: 0, touchPct: 0, touchLess: 0, stoneCharge: 0, rate: active22k }, 0, {}, "exchange"))])}</div>
         <div data-section-preview="Return">${table(returnEntryColumns(), [returnEntryRow(normalizeBillLine({ itemName: "22K Chain", qty: 1, gross: 8.24, stone: 0, wastage: 0, stoneCharge: 0, va: 4.5, makingCharge: 6200, rate: active22k, taxPct: 3 }, 0, {}, "return"))])}</div>
       </div>
       <div class="bill-calc-note" data-bill-calc>Net and final amount will be calculated automatically.</div>
     </section>
     <section class="form-section wide payment-section">
       <h3>Payment</h3>
       <p class="soft-note">For Mixed payment, enter the exact split below. Example: Cash notes plus GPay transfer.</p>
       <div class="form-section-grid tight">
         ${select("payment", "Payment mode", ["Cash", "GPay", "UPI", "Card", "Bank", "Mixed"])}
         ${input("paid", "Amount paid", "0", "number", "min='0' step='0.01'")}
         ${input("cashPaid", "Notes / cash", "0", "number", "min='0' step='0.01'")}
         ${input("gpayPaid", "GPay / UPI", "0", "number", "min='0' step='0.01'")}
         ${input("cardPaid", "Card", "0", "number", "min='0' step='0.01'")}
         ${input("bankPaid", "Bank transfer", "0", "number", "min='0' step='0.01'")}
         ${input("otherPaid", "Other transaction", "0", "number", "min='0' step='0.01'")}
         ${input("transactionRef", "Transaction reference", "")}
       </div>
     </section>`,
    "Save Entry",
    "bill"
  );
}

function setupBillModal() {
  const form = document.querySelector('[data-form="bill"]');
  const sectionSelect = form?.querySelector('[name="billSection"]');
  if (!form || !sectionSelect) return;

  const visibleBySection = {
    Sales: ["barcode", "item", "description", "qty", "gross", "stone", "wastage", "stoneCharge", "making", "va", "taxPct", "cessPct"],
    Exchange: ["item", "qty", "gross", "stone", "mudLess", "lessPct", "lessWeight", "touchPct", "touchLess", "stoneCharge"],
    Return: ["item", "qty", "gross", "stone", "wastage", "stoneCharge", "making", "va", "taxPct", "cessPct"]
  };
  const rowFields = ["barcode", "item", "description", "qty", "gross", "stone", "wastage", "mudLess", "lessPct", "lessWeight", "touchPct", "touchLess", "stoneCharge", "making", "va", "taxPct", "cessPct"];

  function syncSection() {
    const section = sectionSelect.value;
    form.querySelectorAll("[data-section-preview]").forEach((preview) => {
      preview.hidden = preview.dataset.sectionPreview !== section;
    });
    rowFields.forEach((name) => {
      const field = form.querySelector(`[name="${name}"]`)?.closest("label");
      if (field) field.hidden = !visibleBySection[section].includes(name);
    });
    syncCalc();
  }

  function formNumber(name) {
    return Number(form.querySelector(`[name="${name}"]`)?.value || 0);
  }

  function syncCalc() {
    const section = sectionSelect.value.toLowerCase();
    const line = calculateBillLine({
      itemName: form.querySelector('[name="item"]')?.value || "Ornament",
      qty: formNumber("qty"),
      gross: formNumber("gross"),
      stone: formNumber("stone"),
      wastage: formNumber("wastage"),
      stoneCharge: formNumber("stoneCharge"),
      rate: formNumber("rate"),
      va: formNumber("va"),
      taxPct: formNumber("taxPct"),
      cessPct: formNumber("cessPct"),
      rateLessPct: formNumber("rateLessPct")
    }, section);
    const target = form.querySelector("[data-bill-calc]");
    const makingField = form.querySelector('[name="making"]');
    if (makingField) makingField.value = moneyValue(line.makingCharge);
    if (target) {
      target.textContent = `Auto calculation: Net ${grams(line.net)} | MC weight ${grams(line.makingChargeWeight)} | MC ${money(line.makingCharge)} | Stone charge ${money(line.stoneCharge)} | Tax ${money(line.tax)} | Final ${money(line.amount)}`;
    }
  }

  sectionSelect.addEventListener("change", syncSection);
  form.querySelectorAll("input, select").forEach((field) => field.addEventListener("input", syncCalc));
  syncSection();
}

function upsertCustomerFromBill(bill) {
  const code = bill.customerId || nextCustomerId();
  const customer = {
    id: code,
    customerCode: code,
    type: "Customer",
    name: bill.customer,
    phone: bill.phone,
    mobile: bill.customerMobile || bill.phone,
    email: bill.customerEmail,
    place: bill.customerPlace,
    city: bill.customerCity,
    state: bill.customerState,
    country: bill.customerCountry,
    address: bill.address,
    panGst: bill.customerPanGst,
    pinCode: bill.customerPinCode,
    aadhaar: bill.customerAadhaar,
    agent: bill.customerAgent,
    status: "Active",
    openingBalance: bill.customerOpeningBalance,
    balanceType: bill.customerBalanceType,
    openingWeight: bill.customerOpeningWeight,
    weightType: bill.customerWeightType,
    birthDate: bill.customerBirthDate || "26/12/2000",
    joinDate: bill.customerJoinDate || new Date().toLocaleDateString("en-GB")
  };
  const existingIndex = state.parties.findIndex((party) => party.type === "Customer" && (party.customerCode === code || party.id === code || party.name === bill.customer));
  if (existingIndex >= 0) {
    state.parties[existingIndex] = normalizeParty({ ...state.parties[existingIndex], ...customer });
    return;
  }
  state.parties.unshift(normalizeParty(customer));
}

function openQuickCustomerModal(source) {
  const scope = source?.closest?.(".classic-billing-shell, .transaction-entry-header");
  const bill = currentCustomerBill(scope) || {};
  openModal(
    "Add Customer",
    "Create the customer record and fill it back into the current bill.",
    `<section class="form-section wide">
       <h3>Customer Details</h3>
       <div class="form-section-grid compact">
         ${input("customerCode", "Cust ID", bill.customerId || nextCustomerId())}
         ${input("name", "Customer Name", bill.customer || bill.partyName || "", "text", "required")}
         ${input("phone", "Phone", bill.phone || bill.customerMobile || "", "tel", "required")}
         ${input("address", "Address", bill.address || "")}
         ${input("place", "Place", bill.customerPlace || "")}
         ${input("city", "City", bill.customerCity || "")}
         ${select("state", "State", ["KERALA", "TAMIL NADU", "KARNATAKA", "OTHER"], bill.customerState || "KERALA")}
         ${input("panGst", "PAN/GST", bill.customerPanGst || "")}
       </div>
     </section>`,
    "Save Customer",
    "quickCustomer"
  );
}

function openStockModal() {
  openModal(
    "Add New Item",
    "Add manual stock with the fields needed for jewellery accounting and future barcode/HUID tracking.",
    `<section class="form-section wide">
       <h3>Item Identity</h3>
       <div class="form-section-grid compact">
         ${input("item", "Item name", "New Ornament", "text", "required")}
         ${select("purity", "Purity", ["22K", "24K", "18K", "Silver", "Diamond"])}
         ${input("huid", "HUID / BIS / barcode", "Pending HUID")}
         ${select("location", "StockPlace / Location", miscOptions("stockLocations", ["Main shop"]))}
         ${select("status", "Status", ["Ready", "Draft", "Low review", "Job work"])}
       </div>
     </section>
     <section class="form-section wide">
       <h3>Stock Weight</h3>
       <div class="form-section-grid compact">
         ${input("qty", "Qty", "1", "number", "min='0' step='0.001' required")}
         ${input("gross", "Gross weight", "8.200", "number", "min='0' step='0.001' required")}
         ${input("opening", "Opening weight", "8.200", "number", "min='0' step='0.001'")}
         ${input("addition", "Addition", "0", "number", "min='0' step='0.001'")}
         ${input("deduction", "Deduction", "0", "number", "min='0' step='0.001'")}
       </div>
     </section>`,
    "Save Item",
    "stock"
  );
}

function openPartyModal(type = "Customer", recordId = "") {
  const existing = state.parties.find((party) => party.id === recordId || party.customerCode === recordId);
  const partyCode = existing?.customerCode || (type === "Customer" ? nextCustomerId() : nextPartyCode(type));
  const isCustomer = type === "Customer";
  const isSupplier = type === "Supplier";
  const isSmith = type === "Smith";
  const isRefiner = type === "Refiner";
  const title = `${type} Master`;
  const nameLabel = `${type} Name`;
  const idLabel = isRefiner ? "Refiner ID" : `${type} ID`;
  const identityLabel = isCustomer ? "PAN/GST" : "GSTIN";
  const extraSupplierFields = (isSupplier || isSmith || isRefiner) ? `
         ${input("fax", "Fax", existing?.fax || "")}
         ${input("website", "Website", existing?.website || "")}` : "";
  const smithFields = isSmith ? `
     <section class="form-section wide">
       <h3>Smith Rates</h3>
       <div class="form-section-grid compact">
         ${input("touch", "Touch", existing?.touch ?? "100.00", "number", "min='0' step='0.01'")}
         ${input("convTouch", "Conv. Touch", existing?.convTouch ?? "100", "number", "min='0' step='0.01'")}
         ${input("wastage", "Wastage", existing?.wastage ?? "0.000", "number", "min='0' step='0.001'")}
       </div>
     </section>` : "";
  openModal(
    `${existing ? "Edit" : "Add New"} ${type}`,
    `Maintain a clean ${title.toLowerCase()} record with the fields used in the shop software.`,
    `<section class="form-section wide">
       <h3>Basic Details</h3>
       <div class="form-section-grid compact">
         <input type="hidden" name="type" value="${type}" />
         <input type="hidden" name="recordId" value="${existing?.id || ""}" />
         ${input("customerCode", idLabel, partyCode)}
         ${input("name", nameLabel, existing?.name || "", "text", "required")}
         ${select("status", "Status", ["Active", "Inactive"], existing?.status || "Active")}
       </div>
     </section>
     <section class="form-section">
       <h3>Opening Balance</h3>
       <div class="form-section-grid two">
         ${input("openingBalance", "Opening Balance", existing?.openingBalance ?? "0", "number", "min='0' step='0.01'")}
         ${select("balanceType", "Balance Type", ["Dr", "Cr"], existing?.balanceType || "Dr")}
         ${input("opDate", "Opening Date", existing?.opDate || new Date().toLocaleDateString("en-GB"))}
         ${input("openingWeight", "Opening Weight", existing?.openingWeight ?? "0", "number", "min='0' step='0.001'")}
         ${select("weightType", "Weight Type", ["Give", "Receive"], existing?.weightType || "Give")}
       </div>
     </section>
     <section class="form-section">
       <h3>Address</h3>
       <div class="form-section-grid two">
         ${input("address", "Address", existing?.address || "")}
         ${input("city", "City", existing?.city || "")}
         ${input("place", "Place", existing?.place || "")}
         ${select("state", "State/Province", ["KERALA", "TAMIL NADU", "KARNATAKA", "OTHER"], existing?.state || "KERALA")}
         ${select("country", "Country", ["INDIA", "UAE", "OTHER"], existing?.country || "INDIA")}
       </div>
     </section>
     <section class="form-section">
       <h3>Contact & Identity</h3>
       <div class="form-section-grid two">
         ${input(isCustomer ? "panGst" : "gstin", identityLabel, isCustomer ? existing?.panGst || "" : existing?.gstin || "")}
         ${isCustomer ? input("pinCode", "PIN Code", existing?.pinCode || "") : ""}
         ${input("phone", "Phone", existing?.phone || "")}
         ${input("mobile", "Mobile", existing?.mobile || "")}
         ${input("email", "Email Address", existing?.email || "", "email")}
         ${isCustomer ? input("aadhaar", "Aadhar", existing?.aadhaar || "") : ""}
         ${isCustomer ? select("agent", "Agent", agentNameOptions(), existing?.agent || "") : ""}
         ${extraSupplierFields}
         ${(isCustomer || isSupplier) ? input("birthDate", "D-O-Birth", existing?.birthDate || "26/12/2000") : ""}
         ${(isCustomer || isSupplier) ? input("joinDate", "Join", existing?.joinDate || new Date().toLocaleDateString("en-GB")) : ""}
       </div>
     </section>
     ${smithFields}`,
    existing ? `Update ${type}` : `Save ${type}`,
    "party"
  );
}

function openEmployeeModal(recordId = "") {
  const existing = state.staffs.find((staff) => staff.staffId === recordId || staff.employeeId === recordId);
  openModal(
    `${existing ? "Edit" : "Add New"} Employee`,
    "Maintain employee master details and make the employee available in billing staff selection.",
    `<section class="form-section wide">
       <h3>Employee Identity</h3>
       <div class="form-section-grid compact">
         <input type="hidden" name="recordId" value="${existing?.staffId || ""}" />
         ${input("staffId", "AccID", existing?.staffId || nextEmployeeId(), "text", "required")}
         ${input("employeeId", "Employee ID", existing?.employeeId || existing?.staffId || nextEmployeeId(), "text", "required")}
         ${input("name", "Employee Name", existing?.name || "", "text", "required")}
         ${select("designation", "Designation", ["Sales Staff", "Billing Staff", "Stock Staff", "Accountant", "Manager"], existing?.designation || "Sales Staff")}
         ${select("status", "Status", ["Active", "Inactive"], existing?.status || "Active")}
       </div>
     </section>
     <section class="form-section">
       <h3>Opening Balance</h3>
       <div class="form-section-grid two">
         ${input("openingBalance", "Opening Balance", existing?.openingBalance ?? "0", "number", "min='0' step='0.01'")}
         ${select("balanceType", "Balance Type", ["Dr", "Cr"], existing?.balanceType || "Dr")}
         ${input("opDate", "Op Date", existing?.opDate || new Date().toLocaleDateString("en-GB"))}
       </div>
     </section>
     <section class="form-section">
       <h3>Address</h3>
       <div class="form-section-grid two">
         ${input("address", "Address", existing?.address || "")}
         ${input("city", "City", existing?.city || "")}
         ${input("place", "Place", existing?.place || "")}
         ${select("state", "State/Province", ["KERALA", "TAMIL NADU", "KARNATAKA", "OTHER"], existing?.state || "KERALA")}
         ${select("country", "Country", ["INDIA", "UAE", "OTHER"], existing?.country || "INDIA")}
         ${input("mobile", "Mobile", existing?.mobile || "")}
       </div>
     </section>
     <section class="form-section wide">
       <h3>Salary & Dates</h3>
       <div class="form-section-grid compact">
         ${input("pointCardNo", "Point Card No", existing?.pointCardNo || "")}
         ${input("basicSalary", "Basic Salary", existing?.basicSalary ?? "0", "number", "min='0' step='0.01'")}
         ${input("ta", "TA", existing?.ta ?? "0", "number", "min='0' step='0.01'")}
         ${input("da", "DA", existing?.da ?? "0", "number", "min='0' step='0.01'")}
         ${input("hra", "HRA", existing?.hra ?? "0", "number", "min='0' step='0.01'")}
         ${input("birthDate", "D-O-Birth", existing?.birthDate || "26/12/2000")}
         ${input("joinDate", "D-O-Join", existing?.joinDate || new Date().toLocaleDateString("en-GB"))}
       </div>
     </section>`,
    existing ? "Update Employee" : "Save Employee",
    "staff"
  );
}

function checkbox(name, label, checked = false) {
  return `<label class="check-field"><input name="${name}" type="checkbox" ${checked ? "checked" : ""} /><span>${label}</span></label>`;
}

function openItemMasterModal(recordId = "") {
  const existing = state.itemMasters.find((item) => item.itemId === recordId);
  openModal(
    existing ? "Edit Item Creation" : "Item Creation",
    "Create item master details used by billing, stock and reports.",
    `<section class="form-section wide">
       <h3>Master Details</h3>
       <div class="form-section-grid compact">
         <input type="hidden" name="recordId" value="${existing?.itemId || ""}" />
         ${input("itemId", "Item ID", existing?.itemId || nextItemMasterId(), "text", "required")}
         ${select("itemGroup", "Item Group", ["Gold", "Diamond", "Silver", "Stone", "Other"], existing?.product || "Gold")}
         ${input("itemName", "Item Name", existing?.itemName || "", "text", "required")}
         ${input("regionalName", "Regional Name", existing?.regionalName || "")}
         ${input("subGroupCode", "Sub Group Code", "")}
         ${select("subGroup", "Sub Group", categoryOptions("subGroups", ["", "ANKLET", "BABY RING", "BANGLE", "BRACELET", "CHAIN", "CUTPIECE", "DIAMOND BRACELET", "DIAMOND CHAIN", "DIAMOND RING", "DROPS", "LOCKET", "RING", "SILVER ORNAMENTS"]), existing?.subGroup || "")}
         ${select("product", "Product", categoryOptions("products", ["Gold", "Diamond", "Silver", "Stone", "Platinum", "Other"]), existing?.product || "Gold")}
         ${select("brand", "Brand", categoryOptions("brands", ["", "Goldland", "BIS", "Local", "Supplier"]), existing?.brand || "")}
         ${select("model", "Model", categoryOptions("models", ["", "Regular", "Antique", "Light Weight", "Designer", "Kids"]), existing?.model || "")}
         ${select("hsnTax", "HSN / TAX", miscOptions("taxSchedules", ["7113 / 3%", "7108 / 3%", "7117 / 3%", "GST exempt", "Custom"]), existing?.hsnTax || "7113 / 3%")}
         ${select("typeWastage", "Type, Wastage", ["22ct", "24ct", "18ct", "Silver", "Diamond"], existing?.typeWastage || "22ct")}
         ${input("wastage", "Wastage", existing?.wastage ?? "0.000", "number", "min='0' step='0.001'")}
         ${input("va", "VA%", existing?.va ?? "0.00", "number", "min='0' step='0.01'")}
         ${input("mcGram", "MC/Gram", existing?.mcGram ?? "0.000", "number", "min='0' step='0.001'")}
       </div>
     </section>
     <section class="form-section wide">
       <h3>Item Descriptions</h3>
       <div class="form-section-grid two">
         ${input("description1", "Description 1", existing?.description1 || "")}
         ${input("description2", "Description 2", existing?.description2 || "")}
       </div>
     </section>
     <section class="form-section wide item-weight-section">
       <h3>Weight Details</h3>
       <div class="weight-matrix">
         <span></span><strong>Opening</strong><strong>Closing</strong>
         <span>Nos</span>${input("openingNos", "", existing?.openingNos ?? "0", "number", "min='0' step='1'")}${input("closingNos", "", existing?.closingNos ?? "0", "number", "min='0' step='1'")}
         <span>Gross Weight</span>${input("openingGross", "", existing?.openingGross ?? "0.000", "number", "min='0' step='0.001'")}${input("closingGross", "", existing?.closingGross ?? "0.000", "number", "min='0' step='0.001'")}
         <span>Stone Weight</span>${input("openingStone", "", existing?.openingStone ?? "0.000", "number", "min='0' step='0.001'")}${input("closingStone", "", existing?.closingStone ?? "0.000", "number", "min='0' step='0.001'")}
         <span>Net Weight</span>${input("openingNet", "", existing?.openingNet ?? "0.000", "number", "readonly")}${input("closingNet", "", existing?.closingNet ?? "0.000", "number", "readonly")}
         <span>Opening Date</span>${input("openingDate", "", existing?.openingDate || new Date().toLocaleDateString("en-GB"))}${input("closingDate", "", existing?.closingDate || new Date().toLocaleDateString("en-GB"))}
         <span>Item, Stock Touch</span>${input("itemStockTouch", "", existing?.itemStockTouch ?? "0.000", "number", "min='0' step='0.001'")}${input("closingStockTouch", "", existing?.closingStockTouch ?? "0.000", "number", "min='0' step='0.001'")}
       </div>
       <div class="check-grid">
         ${checkbox("ornament", "Ornament", existing?.ornament !== false)}
         ${checkbox("barcodeCompulsory", "Barcode Compulsory", existing?.barcodeCompulsory)}
         ${checkbox("reservedItem", "Reserved Item", existing?.reservedItem)}
         ${checkbox("hideInStockReports", "Hide in Stock Reports", existing?.hideInStockReports)}
       </div>
     </section>`,
    existing ? "Update Item" : "Save Item",
    "itemMaster"
  );
  setupItemMasterModal();
}

function setupItemMasterModal() {
  const form = document.querySelector('.modal-backdrop [data-form="itemMaster"]');
  if (!form) return;
  const recalc = () => {
    const openingGross = Number(form.querySelector('[name="openingGross"]')?.value || 0);
    const openingStone = Number(form.querySelector('[name="openingStone"]')?.value || 0);
    const closingGross = Number(form.querySelector('[name="closingGross"]')?.value || 0);
    const closingStone = Number(form.querySelector('[name="closingStone"]')?.value || 0);
    const openingNet = form.querySelector('[name="openingNet"]');
    const closingNet = form.querySelector('[name="closingNet"]');
    if (openingNet) openingNet.value = numericValue(Math.max(0, openingGross - openingStone));
    if (closingNet) closingNet.value = numericValue(Math.max(0, closingGross - closingStone));
  };
  form.querySelectorAll('[name="openingGross"], [name="openingStone"], [name="closingGross"], [name="closingStone"]').forEach((inputItem) => {
    inputItem.addEventListener("input", recalc);
  });
  recalc();
}

function openAccountMasterModal(recordId = "") {
  const existing = state.accountMasters.find((account) => account.accountId === recordId);
  openModal(
    existing ? "Edit Account Creation" : "Account Creation",
    "Create a ledger account master used by accounts, vouchers and reports.",
    `<section class="form-section wide">
       <h3>Account Identity</h3>
       <div class="form-section-grid compact">
         <input type="hidden" name="recordId" value="${existing?.accountId || ""}" />
         ${input("accountId", "ID", existing?.accountId || nextAccountMasterId(), "text", "required")}
         ${input("accountName", "Account Name", existing?.accountName || "", "text", "required")}
         ${input("aliasName", "Alias Name", existing?.aliasName || "")}
         ${select("subSchedule", "Sub Schedule", ["Agents", "Cash", "Bank", "Supplier", "Customer", "Expense", "Income"], existing?.subSchedule || "Agents")}
       </div>
     </section>
     <section class="form-section">
       <h3>Opening</h3>
       <div class="form-section-grid two">
         ${input("openingBalance", "Opening Balance", existing?.openingBalance ?? "0", "number", "min='0' step='0.01'")}
         ${select("balanceType", "Balance Type", ["Dr", "Cr"], existing?.balanceType || "Dr")}
         ${input("opDate", "Op Date, Rate", existing?.opDate || new Date().toLocaleDateString("en-GB"))}
       </div>
     </section>
     <section class="form-section">
       <h3>Status & Contact</h3>
       <div class="form-section-grid two">
         ${select("status", "Status", ["ACTIVE", "INACTIVE"], existing?.status || "ACTIVE")}
         ${select("costCenter", "Cost Center", miscOptions("costCenters", ["Main shop"]), existing?.costCenter || "Main shop")}
         ${input("mobile", "Mobile No.", existing?.mobile || "")}
         ${select("adminOnly", "Admin ONLY", ["No", "Yes"], existing?.adminOnly ? "Yes" : "No")}
       </div>
     </section>`,
    existing ? "Update Account" : "Save Account",
    "accountMaster"
  );
}

function openCategoryModal(key, recordId = "") {
  const record = (state.itemCategories[key] || []).find((item) => item.id === recordId);
  const title = categoryTitle(key);
  openModal(
    `${record ? "Edit" : "Add New"} ${title}`,
    `Maintain ${title.toLowerCase()} records used as dropdown values in Item Creation.`,
    categoryModalBody(key, record),
    record ? `Update ${title}` : `Save ${title}`,
    "itemCategory"
  );
}

function categoryTitle(key) {
  return {
    products: "Product Master",
    brands: "Brand Master",
    models: "Model Master",
    units: "Unit Creation",
    subGroups: "Sub Group Master",
    prefixes: "Entry Prefixes"
  }[key] || "Product Master";
}

function nextCategoryId(key) {
  const count = (state.itemCategories[key] || []).length + 1;
  if (key === "products") return `P${String(count).padStart(2, "0")}`;
  if (key === "brands") return `B${String(count).padStart(2, "0")}`;
  if (key === "models") return `M${String(count).padStart(2, "0")}`;
  if (key === "units") return String(count);
  if (key === "subGroups") return `SG${String(count).padStart(2, "0")}`;
  return String(count);
}

function categoryModalBody(key, record = {}) {
  const hidden = `<input type="hidden" name="key" value="${key}" /><input type="hidden" name="recordId" value="${record?.id || ""}" />`;
  if (key === "units") {
    return `${hidden}<section class="form-section wide"><h3>Unit Details</h3><div class="form-section-grid compact">
      ${input("id", "Item ID", record?.id || nextCategoryId(key), "text", "required")}
      ${input("name", "Item Name", record?.name || "", "text", "required")}
    </div></section>`;
  }
  if (key === "subGroups") {
    return `${hidden}<section class="form-section wide"><h3>Sub Group Details</h3><div class="form-section-grid compact">
      ${input("id", "ID", record?.id || nextCategoryId(key), "text", "required maxlength='5'")}
      ${input("name", "Name", record?.name || "", "text", "required")}
      ${input("remarks", "Remarks", record?.remarks || "")}
    </div><div class="master-help-lines"><p>ID - Minimum 1 Character</p><p>ID - Maximum 5 Character</p></div></section>`;
  }
  if (key === "prefixes") {
    return `${hidden}<section class="form-section wide"><h3>Prefix Details</h3><div class="form-section-grid compact">
      ${input("number", "#", record?.number || nextCategoryId(key), "number", "min='1' step='1' required")}
      ${input("description", "Description", record?.description || "", "text", "required")}
      ${input("prefix", "Prefix", record?.prefix || "")}
    </div></section>`;
  }
  return `${hidden}<section class="form-section wide"><h3>${categoryTitle(key)}</h3><div class="form-section-grid compact">
    ${input("id", "ID", record?.id || nextCategoryId(key), "text", "required")}
    ${input("name", "Name", record?.name || "", "text", "required")}
    ${select("status", "Status", ["Active", "Inactive"], record?.status || "Active")}
    ${input("description", "Description", record?.description || "")}
  </div></section>`;
}

function openWorkModal(key) {
  const config = workConfig(key);
  openModal(
    `${config.workflow} Entry`,
    "Collect the issue, return, transfer or reconciliation details used in the stock workflow reports.",
    `<section class="form-section wide">
       <h3>Workflow Details</h3>
       <div class="form-section-grid compact">
         ${input("refNo", "Ref No", `${config.workflow.slice(0, 2).toUpperCase()}-${String(state.workLogs.length + 1).padStart(3, "0")}`, "text", "required")}
         ${input("date", "Date", new Date().toLocaleDateString("en-GB"), "text", "required")}
         ${select("action", "Action", config.actions)}
         ${select("status", "Status", ["Issued", "Pending", "Received", "Closed", "Reconciled"])}
       </div>
     </section>
     <section class="form-section">
       <h3>Party & Item</h3>
       <div class="form-section-grid two">
         ${input("party", "Smith / Jeweller / Refiner / Party", config.workflow)}
         ${input("item", "Item name", "Bangle", "text", "required")}
         ${input("qty", "Qty", "1", "number", "min='0' step='0.001' required")}
         ${input("gross", "Gross weight", "0", "number", "min='0' step='0.001' required")}
       </div>
     </section>
     <section class="form-section">
       <h3>Weight Movement</h3>
       <div class="form-section-grid two">
         ${input("issue", "Issue weight", "0", "number", "min='0' step='0.001'")}
         ${input("receive", "Receive weight", "0", "number", "min='0' step='0.001'")}
       </div>
     </section>`,
    "Save Workflow Entry",
    "work"
  );
  document.querySelector('[data-form="work"]').dataset.workflow = config.workflow;
}

function openSchemeModal() {
  openModal(
    "Add New Collection",
    "Post a scheme/chitty collection and update the member balance.",
    `<section class="form-section wide">
       <h3>Member</h3>
       <div class="form-section-grid compact">
         ${select("member", "Member", state.schemes.map((scheme) => scheme.member))}
         ${input("memberId", "Member ID", state.schemes[0]?.memberId || "")}
         ${input("book", "Book no.", state.schemes[0]?.book || "")}
       </div>
     </section>
     <section class="form-section wide">
       <h3>Collection</h3>
       <div class="form-section-grid compact">
         ${input("amount", "Collection amount", "500", "number", "min='0' step='0.01' required")}
         ${input("opWeight", "Opening weight", state.schemes[0]?.opWeight || "0", "number", "min='0' step='0.001'")}
         ${select("mode", "Payment mode", ["Cash", "UPI", "Bank", "Card"])}
       </div>
     </section>`,
    "Post Collection",
    "scheme"
  );
}

function openAccountModal() {
  openModal(
    "Add New Account Entry",
    "Record a receipt, payment, bank entry, expense, or journal-style adjustment.",
    `<section class="form-section wide">
       <h3>Voucher</h3>
       <div class="form-section-grid compact">
         ${input("date", "Date", new Date().toLocaleDateString("en-GB"), "text", "required")}
         ${input("vouNo", "Voucher no.", "VOU-NEW")}
         ${select("entryType", "Entry type", ["Receipt", "Payment", "Bank deposit", "Bank withdrawal", "Expense", "Journal"])}
       </div>
     </section>
     <section class="form-section wide">
       <h3>Ledger Amount</h3>
       <div class="form-section-grid compact">
         ${input("ledger", "Ledger", "Cash in Hand", "text", "required")}
         ${input("debit", "Debit", "0", "number", "min='0' step='0.01'")}
         ${input("credit", "Credit", "0", "number", "min='0' step='0.01'")}
         ${input("narration", "Narration", "Manual account entry")}
       </div>
     </section>`,
    "Save Entry",
    "account"
  );
}

