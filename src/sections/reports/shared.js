const sharedStockReports = ["CurrentStock", ...STOCK_CURRENT_REPORTS, "Stock Reconciliation", "Stock Ledger", "Reconciliation Crosstab"];
const sharedBusinessReports = ["Sales", "Sales Profit", "Sales Return", "Exchange", "Purchase", "Purchase Return",
  "Direct Gold Purchase", "Direct Gold Purchase Return", "Diamond Purchase", "Diamond Sales", "Stock Adjustment"];
const sharedOperationsReports = ["Smith Transfer", "Smith Ledger", "Smith Ledger Detailed", "Smith Reconciliation",
  "Jeweller Transfer", "Ledger", "Ledger Detailed", "Reconciliation", "Refiner Transfer", "Item Transfer Report",
  "Gold Deposit Ledger", "Gold Deposit Summary", "Gold Deposit Transactions", "Collection Due", "Payment Due",
  "Barcode Entry", "Day End Day Summary", "Day End Day Book", "Tax Sales HSN Summary", "Bill Customer Receivable", "Complimentary Items Report", "Discount Voucher"];
const sharedFinancialReports = ["Bank Book", "Voucher Reports", "Trial Balance", "Opening Balance", "Sundry Debtors", "Sundry Creditors"];
const sharedVoucherReports = ["", "Day Book", "Account List", "Receipts / Payments", "Journal Register", "Chart Of Accounts"];
let sharedReportRecords = {};
let sharedReportStock = [];
let sharedPurchaseReceipts = new Set();
let sharedReportLedger = [];

function sharedReportScope(view = active) {
  if (view === "Reports" && ["Sales Order", "Sales Order Report", "Additional Order Advance Report",
    "Order Advance Refund Report", "Advance Booking Report", "Order Due"].includes(selectedReport)) return "orders";
  if (view === "Reports" && sharedStockReports.includes(selectedReport)) return "stock";
  if (view === "Reports" && sharedBusinessReports.includes(selectedReport)) return "business";
  if (view === "Reports" && sharedOperationsReports.includes(selectedReport)) return "operations";
  if (view === "Financial Reports" && selectedFinancialReport === "Voucher Reports" &&
      selectedVoucherReport === "Day Account Transactions") return "day-account";
  if (view === "Financial Reports" && sharedFinancialReports.includes(selectedFinancialReport) &&
      (selectedFinancialReport !== "Voucher Reports" || sharedVoucherReports.includes(selectedVoucherReport))) return "financial";
  return "";
}

function reportRecords(key) {
  const scope = sharedWorkspace && sharedReportScope();
  return (scope ? sharedReportRecords[key] : state[key]) || [];
}

function sharedReportPurchase(record, returning = false) {
  const header = record.header || {};
  const amounts = record.amounts || header.amounts || {};
  const direct = record.kind === "direct" || record.kind === "direct-purchase-return";
  const date = header.date || new Date(record.postedAt).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" });
  const paid = returning && !direct ? (header.paymentMode === "Cash" ? record.financials.invoiceTotal : 0) : record.financials.payment;
  const kind = returning ? "Purchase Return" : "Purchase Invoice";
  const lines = record.lines;
  return { ...header, ...amounts, id: record.id, entryNo: header.entryNo || record.id, billNo: record.id,
    refNo: header.refNo || header.reference || record.reference, date, type: kind,
    customerId: record.supplierId || header.supplierId, customer: record.supplier, partyName: record.supplier,
    address: record.address, line: lines[0], lines, sections: { sales: [], exchange: lines, return: [] },
    totals: { ...record.financials, payment: paid, cashPaid: paid, accountBalance: record.financials.invoiceTotal - paid },
    reportFinancials: { ...record.financials, payment: paid, accountBalance: record.financials.invoiceTotal - paid },
    saved: true };
}

async function loadSharedReportSources(scope) {
  sharedReportRecords = {};
  sharedReportStock = [];
  sharedReportLedger = [];
  if (scope === "orders") {
    const { orders, movements } = await sharedRequest("/api/pilot/sales-orders");
    sharedReportRecords.salesOrders = orders.map(normalizeBill);
    sharedReportRecords.orderAdvances = movements.filter(({ type }) => type === "advance");
    sharedReportRecords.orderAdvanceRefunds = movements.filter(({ type }) => type === "refund");
    return;
  }
  const history = scope === "operations" && ["Barcode Entry", "Day End Day Summary"].includes(selectedReport) ? "?history=1" : "";
  const sources = await sharedRequest(`/api/pilot/report-sources/${scope}${history}`);
  for (const key of sharedMasterKeys) if (sources.masters[key]) state[key] = structuredClone(sources.masters[key]);
  if (scope === "stock") {
    sharedReportStock = sources.stock;
    sharedPurchaseReceipts = new Set(sources.purchaseReceipts);
    return;
  }
  if (scope === "business" || scope === "operations") sharedReportStock = sources.stock || [];
  const activeRecords = (records) => (records || []).filter((record) => !record.reversal);
  const purchaseBills = activeRecords(sources.purchases).filter((record) => record.kind !== "direct").map((record) => sharedReportPurchase(record));
  const returns = activeRecords(sources.purchaseReturns);
  const sales = activeRecords(sources.sales).map((sale) => {
    const bill = sharedBillFromSale(sale);
    bill.reportFinancials = { ...billFinancials(bill), invoiceTotal: sale.totalPaise / 100,
      cashReceived: (sale.payment?.receivedPaise || 0) / 100,
      balance: (sale.payment?.balancePaise ?? Math.abs(sale.totalPaise)) / 100 };
    bill.returnBalance = (sale.payment?.refundPaise || 0) / 100;
    return bill;
  });
  sharedReportRecords = {
    bills: [...sales, ...purchaseBills, ...returns.filter((record) => record.kind === "purchase-return").map((record) => sharedReportPurchase(record, true))],
    exchanges: sales.filter((bill) => bill.sections.exchange.length),
    directPurchases: activeRecords(sources.purchases).filter((record) => record.kind === "direct").map((record) => sharedReportPurchase(record)),
    directPurchaseReturns: returns.filter((record) => record.kind === "direct-purchase-return").map((record) => sharedReportPurchase(record, true)),
    cashReceipts: activeRecords(sources.receipts),
    cashPayments: activeRecords(sources.payments),
    expenseEntries: activeRecords(sources.expenses),
    schemeCollections: activeRecords(sources.schemeCollections),
    bankDeposits: activeRecords(sources.deposits).map((record) => ({ ...record, ...bankTransactionFinancials(record) })),
    bankWithdrawals: activeRecords(sources.withdrawals).map((record) => ({ ...record, ...bankTransactionFinancials(record) })),
    stockAdjustments: activeRecords(sources.adjustments).map((record) => normalizeStockAdjustment({ ...record.header,
      id: record.id, refNo: record.header.reference, lines: record.lines, saved: true }))
  };
  if (scope === "operations") {
    const records = (documents) => activeRecords(documents).map(({ id, header, lines, postedAt }) =>
      ({ ...header, id, lines, createdAt: postedAt, saved: true }));
    Object.assign(sharedReportRecords, {
      smithWorkOrders: records(sources.work?.["smith-work"]), jewellerWorkOrders: records(sources.work?.["jeweller-work"]),
      cashWeightSmiths: records(sources.work?.["cash-weight-smith"]), cashWeightJewellers: records(sources.work?.["cash-weight-jeweller"]),
      refineryIssues: records(sources.refinery?.["refinery-issue"]), refineryReturns: records(sources.refinery?.["refinery-return"]),
      refineryFinalReturns: records(sources.refinery?.["refinery-final"]), meltingIssues: records(sources.refinery?.["melting-issue"]),
      meltingReturns: records(sources.refinery?.["melting-return"]), itemTransfers: records(sources.transfers),
      goldDeposits: records(sources.goldDeposits), goldWithdrawals: records(sources.goldWithdrawals),
      complimentaryPurchases: records(sources.complimentaryPurchases), complimentaryIssues: records(sources.complimentaryIssues),
      complimentaryStock: sources.complimentaryStock || [], barcodeEntries: activeRecords(sources.barcodeReceipts).map(sharedReceiptRecord),
      billwiseCollections: activeRecords(sources.billwiseCollections), billwisePayments: activeRecords(sources.billwisePayments),
      salesOrders: (sources.salesOrders || []).map(normalizeBill),
      stock: sharedReportStock
    });
  }
  if (scope === "day-account") {
    const records = (documents) => activeRecords(documents).map(({ id, header, lines }) => ({ ...header, id, lines }));
    const schemeLines = (vouchers) => activeRecords(vouchers).flatMap((voucher) => voucher.lines.map((line) => ({
      ...voucher, memberId: line.headId, member: line.accountHead, book: line.book, collection: line.amount,
      amount: line.amount, mode: line.mode, paymentMode: voucher.bankCardType || (voucher.cashBank === "Cash in Hand" ? "Cash" : "Bank"),
      bankAccount: voucher.cashBank === "Cash in Hand" ? "" : voucher.cashBank
    })));
    const settlements = schemeLines(sources.schemeSettlements);
    const orders = sources.orders || [];
    const advances = orders.flatMap((order) => [
      { ...order, amount: Number(order.paymentBreakup?.cash || 0), paymentMode: "Cash", orderNo: order.entryNo },
      { ...order, amount: Number(order.adjustments?.card || 0), paymentMode: "Card", orderNo: order.entryNo }
    ].filter(({ amount }) => amount > 0));
    const orderParties = new Map(orders.map((order) => [order.id, order]));
    const movements = (sources.movements || []).map((movement) => {
      const order = orderParties.get(movement.orderId);
      return { ...movement, customerId: order?.customerId, customer: order?.customer, orderNo: order?.entryNo };
    });
    Object.assign(sharedReportRecords, {
      schemes: schemeLines(sources.schemeCollections),
      schemeRefunds: settlements.filter(({ mode }) => mode === "Refund"),
      schemeClosures: settlements.filter(({ mode }) => mode === "Close"),
      orderAdvances: [...advances, ...movements.filter(({ type }) => type === "advance")],
      orderAdvanceRefunds: movements.filter(({ type }) => type === "refund"),
      billwiseCollections: activeRecords(sources.billwiseCollections),
      smithWorkOrders: records(sources.work?.["smith-work"]), jewellerWorkOrders: records(sources.work?.["jeweller-work"]),
      refineryFinalReturns: records(sources.refineryFinals),
      serviceJobs: [...activeRecords(sources.serviceJobs), ...activeRecords(sources.serviceClosures)]
        .map(({ header, financials, kind }) => ({ ...header,
          receivedAmount: kind === "service-close" ? financials.cashPayment : financials.advance }))
    });
  }
  for (const [kind, key, normalize] of [
    ["Diamond Purchase", "diamondPurchases", normalizeDiamondPurchaseBill],
    ["Diamond Purchase Return", "diamondPurchaseReturns", normalizeDiamondPurchaseReturnBill],
    ["DMD Stone Purchase", "dmdStonePurchases", normalizeDmdStonePurchaseBill],
    ["DMD Sales WholeSales", "dmdWholesales", normalizeDmdWholesaleBill],
    ["DMD Sales Return", "dmdReturns", normalizeDmdReturnBill]
  ]) {
    sharedReportRecords[key] = activeRecords(sources.diamonds?.[kind]).map((record) => ({
      ...normalize({ ...record.header, id: record.id, ornamentLines: record.ornamentLines || record.lines, diamondLines: record.diamondLines,
        lines: kind === "DMD Stone Purchase" ? record.diamondLines : record.lines || record.ornamentLines, stones: record.diamondLines }),
      ...(record.lines && { lines: record.lines }), reportFinancials: record.financials, saved: true
    }));
  }
  const salesById = new Map(sales.map((sale) => [sale.id, sale]));
  sharedReportLedger = (sources.ledger || []).map((row) => {
    const invoice = row.sourceKind === "sale" ? salesById.get(row.sourceId) : null;
    const modes = Object.entries(invoice?.paymentBreakup || {}).filter(([mode, amount]) =>
      mode !== "reference" && Number(amount) > 0).map(([mode]) => mode);
    return {
    id: row.id, account: row.account, date: formatDisplayDate(row.date), sortDate: row.date, vouNo: row.reference,
    particular: row.particular, time: row.at.slice(11, 19), lineOrder: row.lineNo, voucherType: row.particular,
    debit: row.debitPaise / 100, credit: row.creditPaise / 100, drWeight: 0, crWeight: 0, reversal: row.reversal,
    invoiceNo: row.invoiceNo || invoice?.billNo || row.reference,
    paymentMode: row.paymentMode || modes.join(" / "), paymentRef: row.paymentRef || invoice?.paymentBreakup?.reference || "",
    staffName: row.preparedBy || invoice?.staffName || row.postedBy || "", costCenter: row.costCenter || ""
    };
  });
}

function sharedStockMovementDate(event) {
  return new Date(Date.parse(event.at) + 330 * 60000).toISOString().slice(0, 10);
}

function sharedCrosstabRows() {
  const from = toDateInputValue(stockReportOptions.reportFrom);
  const to = toDateInputValue(stockReportOptions.reportTo);
  if (!from || !to || from > to) return [];
  const groups = new Map();
  const add = (row, key, gross, nos) => {
    row[key] ||= movementPair(0, 0);
    row[key].weight += Math.round(gross * 10000);
    row[key].nos += nos;
  };
  for (const { tag, opening, additions, deductions, closing } of sharedStockReportBalances()) {
    const key = tag.itemId || tag.itemName;
    const row = groups.get(key) || {};
    groups.set(key, row);
    row.id = key;
    row.itemName = tag.itemName;
    add(row, "opening", opening.gross, opening.qty);
    add(row, "addition", additions.gross, additions.qty);
    add(row, "deduction", -deductions.gross, -deductions.qty);
    add(row, "closing", closing.gross, closing.qty);
    for (const event of tag.history || []) {
      const date = sharedStockMovementDate(event);
      if (date < from || date > to) continue;
      const { before, after, kind } = event;
      const gross = after.gross - before.gross, nos = after.qty - before.qty;
      const sourceLocation = before.location || event.from;
      const destinationLocation = after.location || event.to;
      if (/^(item-transfer|smith-transfer-(in|out))(?:-reversal)?$/.test(kind) &&
          sourceLocation && destinationLocation && sourceLocation !== destinationLocation && !gross && !nos) {
        // The crosstab covers all locations, so an internal move has both an outbound and an inbound side.
        add(row, "itemTransferIn", after.gross, after.qty);
        add(row, "itemTransferOut", before.gross, before.qty);
        add(row, "addition", after.gross, after.qty);
        add(row, "deduction", before.gross, before.qty);
      } else if (kind === "exchange-receipt") add(row, "exchangeInSales", gross, nos);
      else if ((kind === "receipt" && sharedPurchaseReceipts.has(event.id)) || kind === "diamond-purchase-receipt") {
        add(row, "purchase", Math.max(0, gross), Math.max(0, nos));
      } else if (kind === "sale" || kind === "diamond-sale") add(row, "sales", -gross, -nos);
    }
  }
  return [...groups.values()].sort((a, b) => a.itemName.localeCompare(b.itemName)).map(({ id, itemName, ...pairs }, index) => {
    const movements = Object.fromEntries(Object.entries(pairs).map(([key, pair]) => [key, movementPair(pair.weight / 10000, pair.nos)]));
    const { opening, addition, deduction, closing } = movements;
    return { sl: index + 1, id, itemName, opening: opening.weight, openingNos: opening.nos, addition: addition.weight,
      additionNos: addition.nos, deduction: deduction.weight, deductionNos: deduction.nos, closing: closing.weight,
      closingNos: closing.nos, movements };
  });
}

function sharedStockReportBalances(fromInput = stockReportOptions.reportFrom, toInput = stockReportOptions.reportTo) {
  const from = toDateInputValue(fromInput), to = toDateInputValue(toInput);
  const measures = ["qty", "gross", "stone", "carats", "pieces"];
  const factorFor = (field) => ["qty", "pieces"].includes(field) ? 1 : 10000;
  const units = (values, field) => Math.round(Number(values[field] || 0) * factorFor(field));
  return sharedReportStock.map((tag) => {
    const opening = {}, additions = {}, deductions = {}, closing = {};
    for (const field of measures) {
      let end = units(tag, field), added = 0, deducted = 0;
      for (const event of tag.history || []) {
        const when = sharedStockMovementDate(event);
        const delta = units(event.after, field) - units(event.before, field);
        if (when > to) end -= delta;
        else if (when >= from) {
          added += Math.max(0, delta);
          deducted += Math.min(0, delta);
        }
      }
      const factor = factorFor(field);
      opening[field] = (end - added - deducted) / factor;
      additions[field] = added / factor;
      deductions[field] = deducted / factor;
      closing[field] = end / factor;
    }
    const master = (state.itemMasters || []).find((item) => item.itemId === tag.itemId || item.itemName === tag.itemName);
    const itemType = tag.carats !== undefined ? "Diamond" : master?.itemType || master?.product || "";
    return { tag, opening, additions, deductions, closing, itemType, subGroup: master?.subGroup || "",
      category: master?.category || master?.itemCategory || "", product: master?.product || itemType };
  });
}

function sharedStockItemRows(reconciling = false) {
  const groups = new Map();
  for (const row of sharedStockReportBalances()) {
    const { tag, itemType, subGroup, category, product, opening, additions, deductions, closing } = row;
    const itemId = tag.itemId || "", name = tag.itemName, key = `${itemId || name}\0${itemType}`;
    const entry = groups.get(key) || { itemId, name, itemType, subGroup, category, product, nos: 0, grossWeight: 0, stoneWeight: 0, netWeight: 0,
      id: itemId || name, itemName: name };
    entry.nos += closing.qty;
    entry.grossWeight += closing.gross;
    entry.stoneWeight += closing.stone;
    entry.netWeight += closing.gross - closing.stone;
    if (reconciling) {
      for (const [prefix, values] of [["op", opening], ["add", additions], ["ded", deductions], ["cl", closing]]) {
        for (const [suffix, value] of [["Nos", values.qty], ["Gross", values.gross], ["Stone", values.stone],
          ["Net", values.gross - values.stone], ["DmdCar", values.carats], ["DmdPcs", values.pieces]]) {
          const field = prefix + suffix;
          entry[field] = (entry[field] || 0) + value;
        }
      }
      Object.assign(entry, { adNos: entry.addNos, deNos: entry.dedNos, opening: entry.opGross,
        addition: entry.addGross, deduction: entry.dedGross, closing: entry.clGross });
    }
    groups.set(key, entry);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function sharedStockBarcodeRows(from, to) {
  return sharedStockReportBalances(from, to).map(({ tag, closing, itemType, category }) => ({
    iid: tag.itemId, name: tag.itemName, description: tag.description, barcode: tag.barcode, itemCategory: category, type: itemType,
    nos: closing.qty, gross: closing.gross, stone: closing.stone, net: closing.gross - closing.stone,
    stnChr: tag.stoneCharge, mc: tag.mc, vaPerc: tag.va, model: tag.model, transDate: tag.date
  }));
}

function sharedStockLedgerRows(item) {
  const { stockLedgerFrom: from, stockLedgerTo: to } = stockReportOptions;
  const items = sharedStockReportBalances(from, to)
    .filter(({ tag }) => item.itemId ? tag.itemId === item.itemId : tag.itemName === item.name);
  const openingGross = items.reduce((sum, { opening }) => sum + Math.round(opening.gross * 10000), 0);
  const openingNos = items.reduce((sum, { opening }) => sum + opening.qty, 0);
  const history = items.flatMap(({ tag }) => tag.history || []).filter((event) => isDateWithinPeriod(sharedStockMovementDate(event), from, to))
    .sort((a, b) => a.at.localeCompare(b.at));
  let gross = openingGross, nos = openingNos;
  const rows = [{ date: from, voucher: "OP", particular: "Opening Stock", inGross: gross / 10000, inNos: nos,
    outGross: 0, outNos: 0, balanceGross: gross / 10000, balanceNos: nos }];
  for (const event of history) {
    const g = Math.round((event.after.gross - event.before.gross) * 10000);
    const q = event.after.qty - event.before.qty;
    gross += g;
    nos += q;
    rows.push({ date: formatDisplayDate(sharedStockMovementDate(event)), voucher: event.id, particular: event.kind,
      inGross: Math.max(0, g) / 10000, outGross: Math.max(0, -g) / 10000,
      inNos: Math.max(0, q), outNos: Math.max(0, -q), balanceGross: gross / 10000, balanceNos: nos });
  }
  return rows;
}

function sharedDiamondStockRows() {
  return sharedStockReportBalances().filter(({ itemType }) => itemType === "Diamond").map(({ tag, closing }) => {
    return { name: tag.itemName, barcode: tag.barcode, nos: closing.qty, gross: closing.gross, stone: closing.stone,
      net: closing.gross - closing.stone, dmdCarat: closing.carats, dmdCaratType: "Ct" };
  });
}

async function openSharedReportRecord(bill, target, storage, view) {
  const id = encodeURIComponent(bill.id);
  const stockKind = { itemTransfers: "item-transfer", goldDeposits: "gold-deposit", goldWithdrawals: "gold-withdrawal",
    smithWorkOrders: "smith-work", jewellerWorkOrders: "jeweller-work",
    complimentaryPurchases: "complimentary-purchase", complimentaryIssues: "complimentary-issue",
    refineryIssues: "refinery-issue", refineryReturns: "refinery-return", refineryFinalReturns: "refinery-final",
    meltingIssues: "melting-issue", meltingReturns: "melting-return" }[storage];
  try {
    if (["sales-order", "order-advance", "order-advance-refund"].includes(target)) {
      await loadSharedOrders();
      const orderId = target === "sales-order" ? bill.id : bill.orderId;
      const index = state.salesOrders.findIndex((order) => order.id === orderId);
      if (index < 0) throw new Error("The source sales order is unavailable.");
      const [order] = state.salesOrders.splice(index, 1);
      state.salesOrders.unshift(order);
      active = "Sales";
      salesView = target === "sales-order" ? "Sales Order" :
        target === "order-advance" ? "Additional Order Advance" : "Order Advance Refund";
      if (target === "order-advance") orderAdvanceDraft = { ...defaultOrderAdvanceDraft("advance"), pickOrder: order.entryNo };
      if (target === "order-advance-refund") orderAdvanceRefundDraft = { ...defaultOrderAdvanceDraft("refund"), pickOrder: order.entryNo };
    } else if (stockKind) {
      const { document } = await sharedRequest(`/api/pilot/stock-documents/${stockKind}/${id}`);
      if (!sharedWorkConfig(stockKind)) {
        active = "Stock";
        stockView = { "item-transfer": "Item Transfer", "gold-deposit": "Gold Deposit", "gold-withdrawal": "Gold Withdrawal" }[stockKind];
      } else {
        active = "Work Orders";
        if (stockKind.startsWith("complimentary-")) {
          workOrderView = "Complimentary Item";
          complimentaryView = view;
        } else if (stockKind === "smith-work" || stockKind === "jeweller-work") {
          workOrderView = smithWorkView = stockKind === "smith-work" ? "Smith" : "Jeweller";
        } else {
          workOrderView = "Refining";
          refineryView = view;
        }
      }
      showSharedStockDocument(document);
    } else if (target === "stock-adjustment" || view === "Purchase Return") {
      const kind = target === "stock-adjustment" ? "stock-adjustment" : "purchase-return";
      const { document: record } = await sharedRequest(`/api/pilot/stock-documents/${kind}/${id}`);
      active = target === "stock-adjustment" ? "Stock" : "Purchase";
      if (active === "Stock") stockView = "Stock Adjustments";
      else purchaseView = view;
      showSharedStockDocument(record);
    } else if (target === "purchase") {
      const variant = { "Direct Purchase": `purchases/${id}`, "Direct Purchase Return": `stock-documents/direct-purchase-return/${id}`,
        "Diamond Purchase": `diamond-purchases/diamond/${id}`, "Diamond Purchase Return": `diamond-purchases/diamond-return/${id}`,
        "DMD Stone Purchase": `diamond-purchases/stone/${id}` }[view];
      const result = await sharedRequest(`/api/pilot/${variant || `purchases/${id}`}`);
      active = "Purchase";
      purchaseView = view;
      if (variant) showSharedPurchaseVariant(result.purchase || result.document);
      else showSharedPurchase(result.purchase);
    } else if (["dmdWholesales", "dmdReturns"].includes(storage)) {
      const wholesale = storage === "dmdWholesales";
      const { document: record } = await sharedRequest(`/api/pilot/diamond-purchases/${wholesale ? "sale" : "sale-return"}/${id}`);
      active = "Sales";
      salesView = wholesale ? "DMD Sales WholeSales" : "DMD Return/DMD OP";
      showSharedDiamondSale(record);
    } else {
      const { sale } = await sharedRequest(`/api/pilot/sales/${id}`);
      active = "Sales";
      salesView = sale.originalSaleId && !sale.lines?.length ? "Sales Return" : "Sales Invoice";
      state.bills = [sharedBillFromSale(sale)];
    }
    expandedNavGroups.add(active);
  } catch (error) {
    sharedStatus = error.message;
  }
  render();
}
