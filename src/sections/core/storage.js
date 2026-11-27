function loadState() {
  const stored = localStorage.getItem(STAFF_TEST_STATE_KEY);
  const parsed = stored ? JSON.parse(stored) : structuredClone(seed);
  return {
    ...structuredClone(seed),
    ...parsed,
    bills: (parsed.bills || seed.bills).map(normalizeBill),
    salesOrders: (parsed.salesOrders || seed.salesOrders).map(normalizeBill),
    stock: (parsed.stock || seed.stock).map(normalizeStock),
    parties: (parsed.parties || seed.parties).map(normalizeParty),
    staffs: (parsed.staffs || seed.staffs).map(normalizeStaff),
    workLogs: (parsed.workLogs || seed.workLogs).map(normalizeWorkLog),
    itemTransfers: (parsed.itemTransfers || seed.itemTransfers || []).map(normalizeItemTransfer),
    schemes: (parsed.schemes || seed.schemes).map(normalizeScheme),
    schemeMasters: (parsed.schemeMasters || seed.schemeMasters).map(normalizeSchemeMaster),
    schemeCollections: (parsed.schemeCollections || seed.schemeCollections).map(normalizeSchemeCollection),
    schemeClosures: (parsed.schemeClosures || seed.schemeClosures).map(normalizeSchemeClosure),
    accounts: (parsed.accounts || seed.accounts).map(normalizeAccount),
    accountMasters: (parsed.accountMasters || seed.accountMasters).map(normalizeAccountMaster),
    itemMasters: (parsed.itemMasters || seed.itemMasters).map(normalizeItemMaster),
    dmdReturns: (parsed.dmdReturns || seed.dmdReturns).map(normalizeDmdReturnBill),
    dmdWholesales: (parsed.dmdWholesales || seed.dmdWholesales).map(normalizeDmdWholesaleBill),
    dmdStonePurchases: (parsed.dmdStonePurchases || []).map(normalizeDmdStonePurchaseBill),
    diamondPurchases: (parsed.diamondPurchases || []).map(normalizeDiamondPurchaseBill),
    directPurchases: (parsed.directPurchases || []).map(normalizeDirectPurchaseBill),
    directPurchaseReturns: (parsed.directPurchaseReturns || []).map(normalizeDirectPurchaseReturnBill),
    diamondPurchaseReturns: (parsed.diamondPurchaseReturns || []).map(normalizeDiamondPurchaseReturnBill),
    orderAdvances: (parsed.orderAdvances || []).map((item) => normalizeOrderAdvanceRecord(item, "advance")),
    orderAdvanceRefunds: (parsed.orderAdvanceRefunds || []).map((item) => normalizeOrderAdvanceRecord(item, "refund")),
    smithWorkOrders: (parsed.smithWorkOrders || []).map(normalizeSmithWorkOrder),
    cashWeightSmiths: (parsed.cashWeightSmiths || []).map(normalizeCashWeightSmith),
    jewellerWorkOrders: (parsed.jewellerWorkOrders || []).map(normalizeJewellerWorkOrder),
    cashWeightJewellers: (parsed.cashWeightJewellers || []).map(normalizeCashWeightJeweller),
    stockAdjustments: (parsed.stockAdjustments || []).map(normalizeStockAdjustment),
    openingStockEntries: (parsed.openingStockEntries || []).map(normalizeOpeningStockEntry),
    goldDeposits: (parsed.goldDeposits || []).map((item) => normalizeGoldDeposit(item, "Deposit")),
    goldWithdrawals: (parsed.goldWithdrawals || []).map((item) => normalizeGoldDeposit(item, "Withdrawal")),
    sampleIssues: (parsed.sampleIssues || []).map((item) => normalizeSample(item, "Issue")),
    sampleReturns: (parsed.sampleReturns || []).map((item) => normalizeSample(item, "Return")),
    polishingEntries: (parsed.polishingEntries || []).map(normalizePolishingEntry),
    serviceJobs: (parsed.serviceJobs || []).map((item) => normalizeServiceJob(item, "New")),
    serviceClosures: (parsed.serviceClosures || []).map((item) => normalizeServiceJob(item, "Close")),
    refineryIssues: (parsed.refineryIssues || []).map(normalizeRefineryIssue),
    refineryReturns: (parsed.refineryReturns || []).map(normalizeRefineryReturn),
    refineryFinalReturns: (parsed.refineryFinalReturns || []).map(normalizeRefineryFinalReturn),
    meltingIssues: (parsed.meltingIssues || []).map(normalizeMeltingIssue),
    meltingReturns: (parsed.meltingReturns || []).map(normalizeMeltingReturn),
    complimentaryStock: (parsed.complimentaryStock || seed.complimentaryStock).map(normalizeComplimentaryStock),
    complimentaryPurchases: (parsed.complimentaryPurchases || []).map(normalizeComplimentaryPurchase),
    complimentaryIssues: (parsed.complimentaryIssues || []).map(normalizeComplimentaryIssue),
    billwiseCollections: (parsed.billwiseCollections || []).map((item) => normalizeBillwiseTransaction(item, "collection")),
    billwisePayments: (parsed.billwisePayments || []).map((item) => normalizeBillwiseTransaction(item, "payment")),
    billwiseCreditDiscounts: (parsed.billwiseCreditDiscounts || []).map((item) => normalizeBillwiseTransaction(item, "credit")),
    billwiseDebitDiscounts: (parsed.billwiseDebitDiscounts || []).map((item) => normalizeBillwiseTransaction(item, "debit")),
    bankDeposits: (parsed.bankDeposits || []).map((item) => normalizeBankTransaction(item, "deposit")),
    bankWithdrawals: (parsed.bankWithdrawals || []).map((item) => normalizeBankTransaction(item, "withdrawal")),
    pdcBankSubmissions: (parsed.pdcBankSubmissions || []).map((item) => normalizePdcRecord(item, "submission")),
    pdcIssues: (parsed.pdcIssues || []).map((item) => normalizePdcRecord(item, "issue")),
    pdcRequests: (parsed.pdcRequests || []).map((item) => normalizePdcRecord(item, "pdcRequest")),
    pdcReceipts: (parsed.pdcReceipts || []).map((item) => normalizePdcRecord(item, "receipt")),
    pdcChequeBounces: (parsed.pdcChequeBounces || []).map((item) => normalizePdcRecord(item, "bounce")),
    pdcChequeRequests: (parsed.pdcChequeRequests || []).map((item) => normalizePdcRecord(item, "request")),
    cashReceipts: (parsed.cashReceipts || []).map((item) => normalizeCashVoucher(item, "receipt")),
    cashPayments: (parsed.cashPayments || []).map((item) => normalizeCashVoucher(item, "payment")),
    journalVouchers: (parsed.journalVouchers || []).map(normalizeJournalVoucher),
    directEntries: (parsed.directEntries || []).map(normalizeDirectEntry),
    expenseEntries: (parsed.expenseEntries || []).map(normalizeExpenseEntry),
    customVouchers: (parsed.customVouchers || []).map(normalizeCustomVoucher),
    utilities: { ...(parsed.utilities || {}), dayLock: { locked: false, from: "", to: "", user: "", lockedAt: "", ...(parsed.utilities?.dayLock || {}) } },
    itemCategories: normalizeItemCategories(parsed.itemCategories || seed.itemCategories),
    miscellaneous: normalizeMiscellaneous(parsed.miscellaneous || seed.miscellaneous)
  };
}

function ensureDemoData(current) {
  if (Number(current.demoDataVersion || 0) >= DEMO_DATA_VERSION) return current;
  const addMissing = (collection, records, normalizer) => {
    current[collection] ||= [];
    records.forEach((record) => {
      if (!current[collection].some((item) => item.id === record.id || (record.entryNo && item.entryNo === record.entryNo))) {
        current[collection].push(normalizer(record));
      }
    });
  };

  addMissing("smithWorkOrders", [{
    id: "DEMO-SMITH-001",
    entryNo: "NR00006",
    refNo: "DEMO-SMITH",
    date: "24-06-2026",
    time: "10:15",
    paymentMode: "Credit",
    transType: "Issue",
    smithCode: "M0001",
    smithName: "Ravi Smith",
    preparedBy: "Akhil",
    postOnlyMc: true,
    skipStone: true,
    remarks: "Demo chain work issued to smith",
    lines: [
      { id: "DEMO-SMITH-L1", barcode: "GL22-1042", itemName: "Chain", mode: "OUT", qty: 2, gross: 18.72, stone: 0, touch: 91.6, wastage: 0.45, smWeight: 18.72, mcGram: 780, rate: 9075 },
      { id: "DEMO-SMITH-L2", barcode: "HUID-7K81", itemName: "Baby Ring", mode: "OUT", qty: 3, gross: 6.45, stone: 0.18, touch: 91.6, wastage: 0.3, smWeight: 6.27, mcGram: 650, rate: 9075 }
    ]
  }], normalizeSmithWorkOrder);

  addMissing("itemTransfers", [{ id: "DEMO-ITEM-TRANSFER-001", entryNo: "261", date: "16/06/2026", refNo: "243", salesman: "AJITH", smCode: "AH", time: "02:11:38 PM", stockLocation: "Main Stock", remark: "243", lines: [{ id: "DEMO-IT-L1", barcode: "L001387", itemId: "L", itemName: "LOCKET", mode: "OUT", qty: 0, gross: 0.010, stone: 0, barcodeWeight: 0 }, { id: "DEMO-IT-L2", barcode: "", itemId: "L", itemName: "LOCKET", mode: "IN", qty: 0, gross: 0.010, stone: 0, barcodeWeight: 0 }] }], normalizeItemTransfer);

  addMissing("jewellerWorkOrders", [{
    id: "DEMO-JEWELLER-001",
    entryNo: "AR00001",
    refNo: "DEMO-JW",
    date: "24-06-2026",
    time: "10:35",
    paymentMode: "Credit",
    transType: "Normal Work",
    jewellerCode: "",
    jewellerName: "Babu Jeweller",
    preparedBy: "Sajitha",
    skipStone: true,
    showRate: true,
    remarks: "Demo bangle finishing work",
    lines: [
      { id: "DEMO-JW-L1", barcode: "HUID-1M22", itemName: "Bangle", mode: "OUT", qty: 4, gross: 42.5, stone: 0, touch: 91.6, wastage: 0.5, jwWeight: 42.5, mcGram: 720, vaPercent: 3.5, rate: 9075 }
    ]
  }], normalizeJewellerWorkOrder);

  addMissing("refineryIssues", [{
    id: "DEMO-REF-ISSUE-001",
    entryNo: "NR00021",
    refNo: "DEMO-RF",
    date: "24-06-2026",
    time: "11:00",
    expectedTouch: 91.6,
    metalType: "Gold",
    refinerName: "Metro Refiner",
    preparedBy: "Akhil",
    remark: "Mixed old gold sent for refining",
    lines: [
      { id: "DEMO-RFI-L1", itemId: "OLD-GOLD", itemName: "Old Gold Lot A", qty: 12, gross: 37.1, stone: 1.2, net: 35.9, rate: 9075 },
      { id: "DEMO-RFI-L2", itemId: "SCRAP", itemName: "Gold Scrap", qty: 8, gross: 18.65, stone: 0.35, net: 18.3, rate: 9075 }
    ]
  }], normalizeRefineryIssue);

  addMissing("refineryReturns", [{
    id: "DEMO-REF-RETURN-001",
    entryNo: "RR00009",
    refNo: "DEMO-RF-TEST",
    date: "24-06-2026",
    time: "14:10",
    pendingIssueId: "DEMO-REF-ISSUE-001",
    preparedBy: "Sajitha",
    remark: "Test return received from Metro Refiner",
    lines: [
      { id: "DEMO-RFR-L1", itemName: "Old Gold Lot A", issuedWeight: 35.9, meltingLoss: 0.22, receivedWeight: 35.15, bottleStockWeight: 0.18, testWeight: 0.15, reissueWeight: 0.35 },
      { id: "DEMO-RFR-L2", itemName: "Gold Scrap", issuedWeight: 18.3, meltingLoss: 0.12, receivedWeight: 17.91, bottleStockWeight: 0.08, testWeight: 0.09, reissueWeight: 0.19 }
    ]
  }], normalizeRefineryReturn);

  addMissing("refineryFinalReturns", [{
    id: "DEMO-REF-FINAL-001",
    entryNo: "FR00004",
    refNo: "DEMO-RF-FINAL",
    date: "24-06-2026",
    time: "16:05",
    pendingIssueId: "DEMO-REF-ISSUE-001",
    expectedTouch: 91.6,
    preparedBy: "Nishad",
    remark: "Final refined gold received",
    refinerCharge: 1800,
    addition: 0,
    discount: 100,
    cashPaid: 250000,
    lines: [
      { id: "DEMO-RFF-L1", itemName: "Refined Gold Bar A", receivedWeight: 35.15, acidingLoss: 0.12, testWeight: 35.03, touch: 99.5, bottleStockWeight: 0.18, rate: 9840 },
      { id: "DEMO-RFF-L2", itemName: "Refined Gold Bar B", receivedWeight: 17.91, acidingLoss: 0.08, testWeight: 17.83, touch: 99.4, bottleStockWeight: 0.08, rate: 9840 }
    ]
  }], normalizeRefineryFinalReturn);

  addMissing("meltingIssues", [{
    id: "DEMO-MELT-ISSUE-001",
    entryNo: "MI00005",
    refNo: "DEMO-MELT",
    date: "24-06-2026",
    time: "11:30",
    issueType: "Melting",
    refinerName: "Metro Refiner",
    preparedBy: "Akhil",
    lines: [
      { id: "DEMO-MI-L1", itemId: "22K-SCRAP", itemName: "22K Gold Scrap", qty: 15, gross: 28.4, stone: 0.6, net: 27.8, rate: 9075 }
    ]
  }], normalizeMeltingIssue);

  addMissing("meltingReturns", [{
    id: "DEMO-MELT-RETURN-001",
    entryNo: "MR00001",
    refNo: "DEMO-MELT-RET",
    date: "24-06-2026",
    time: "15:00",
    pendingIssueId: "DEMO-MELT-ISSUE-001",
    preparedBy: "Sajitha",
    remark: "Melted bar received and tested",
    refinerCharge: 950,
    discount: 50,
    cashPaid: 150000,
    lines: [
      { id: "DEMO-MR-L1", itemName: "Melted Gold Bar", issuedWeight: 27.8, meltingLoss: 0.18, testWeight: 27.5, receivedWeight: 27.62, touch: 91.7, rate: 9075, bottleStockWeight: 0.12 }
    ]
  }], normalizeMeltingReturn);

  addMissing("sampleIssues", [{
    id: "DEMO-SAMPLE-ISSUE-001",
    type: "Issue",
    entryNo: "SI00003",
    refNo: "DEMO-SAMPLE",
    date: "24-06-2026",
    time: "12:05",
    sampleCode: "SMP-CHAIN",
    sampleLabel: "Sample Issue",
    selectJeweller: true,
    jewellerName: "Babu Jeweller",
    preparedBy: "Sajitha",
    remarks: "Customer selection samples",
    showRate: true,
    lines: [
      { id: "DEMO-SI-L1", itemId: "R", barcode: "HUID-7K81", itemName: "Baby Ring", qty: 2, gross: 4.25, stone: 0.15, rate: 9075, hmc: 900, taxPct: 3 }
    ]
  }], (item) => normalizeSample(item, "Issue"));

  addMissing("sampleReturns", [{
    id: "DEMO-SAMPLE-RETURN-001",
    type: "Return",
    entryNo: "SR00002",
    refNo: "DEMO-SAMPLE-RET",
    date: "24-06-2026",
    time: "17:10",
    sampleCode: "SMP-CHAIN",
    sampleLabel: "Sample Return",
    selectJeweller: true,
    jewellerName: "Babu Jeweller",
    preparedBy: "Nishad",
    remarks: "Samples returned in good condition",
    lines: [
      { id: "DEMO-SR-L1", itemId: "R", barcode: "HUID-7K81", itemName: "Baby Ring", qty: 2, gross: 4.25, stone: 0.15, rate: 9075, hmc: 900, taxPct: 3 }
    ]
  }], (item) => normalizeSample(item, "Return"));

  addMissing("polishingEntries", [{
    id: "DEMO-POLISH-001",
    entryNo: "PL00002",
    refNo: "DEMO-POLISH",
    date: "24-06-2026",
    time: "12:30",
    hasParty: true,
    partyName: "Babu Jeweller",
    preparedBy: "Nishad",
    remarks: "Diamond ring polishing and stone inspection",
    lines: [
      { id: "DEMO-PL-L1", itemId: "DBR", barcode: "DIA-4431", itemName: "Diamond Ring", qty: 1, gross: 5.85, stone: 0.42 }
    ],
    stones: [
      { id: "DEMO-PL-S1", code: "DIA", barcode: "DIA-4431", colorType: "Diamond", colorScale: "EF", shape: "Round", cut: "Excellent", clarity: "VVS", sieveSize: "1.5 mm", caratCent: 0.32, ct: "Ct", pcs: 7, purchaseRate: 58000, sellingRate: 64000 }
    ]
  }], normalizePolishingEntry);

  addMissing("serviceJobs", [{
    id: "DEMO-SERVICE-001",
    type: "New",
    entryNo: "JB00005",
    refNo: "DEMO-SERVICE",
    date: "24-06-2026",
    time: "13:00",
    dueDays: 1,
    dueDate: "25-06-2026",
    salesMan: "Akhil",
    jobStatus: "Pending",
    partyAccount: "C0001",
    partyName: "Rahul U M",
    place: "Valikad",
    contactNo: "8281900323",
    remarks: "Resize ring and tighten stones",
    approxAmount: 1800,
    advance: 500,
    lines: [
      { id: "DEMO-SVC-L1", itemName: "Diamond Ring", description: "18K customer ring", nos: 1, gross: 5.85, stone: 0.42, complaint: "Ring size tight; one stone loose" }
    ]
  }], (item) => normalizeServiceJob(item, "New"));

  addMissing("serviceClosures", [{
    id: "DEMO-SERVICE-CLOSE-001",
    type: "Close",
    entryNo: "JBC00002",
    refNo: "JB00005",
    date: "25-06-2026",
    time: "09:30",
    dueDays: 0,
    dueDate: "25-06-2026",
    salesMan: "Akhil",
    jobStatus: "Closed",
    partyAccount: "C0001",
    partyName: "Rahul U M",
    place: "Valikad",
    contactNo: "8281900323",
    remarks: "Resized and stones secured",
    approxAmount: 1800,
    advance: 500,
    lines: [
      { id: "DEMO-SVCC-L1", itemName: "Diamond Ring", description: "18K customer ring", nos: 1, gross: 5.84, stone: 0.42, complaint: "Completed" }
    ]
  }], (item) => normalizeServiceJob(item, "Close"));

  addMissing("complimentaryPurchases", [{
    id: "DEMO-COMP-PURCHASE-001",
    entryNo: "CP00003",
    refNo: "DEMO-GIFT",
    date: "24-06-2026",
    time: "13:20:00",
    mode: "Credit",
    partyId: "S0014",
    partyName: "AJAYA KUMAR",
    address: "PADIKKAL [H]",
    preparedBy: "ABDUL SALAM AP",
    addition: 100,
    discount: 50,
    lines: [
      { id: "DEMO-CP-L1", itemId: "GBX", itemName: "Gift Box", quantity: 25, unit: "Nos", foc: 2, price: 65 },
      { id: "DEMO-CP-L2", itemId: "CBG", itemName: "Carry Bag", quantity: 50, unit: "Nos", foc: 5, price: 18 }
    ]
  }], normalizeComplimentaryPurchase);

  addMissing("complimentaryIssues", [{
    id: "DEMO-COMP-ISSUE-001",
    entryNo: "CI00004",
    refNo: "DEMO-GIFT-OUT",
    date: "24-06-2026",
    time: "14:00:00",
    issueType: "Sales / Issue",
    invoiceNo: "C02033",
    preparedBy: "Akhil",
    remarks: "Packing issued with demo invoice",
    lines: [
      { id: "DEMO-CI-L1", itemId: "GBX", itemName: "Gift Box", quantity: 1, unit: "Nos" },
      { id: "DEMO-CI-L2", itemId: "CBG", itemName: "Carry Bag", quantity: 1, unit: "Nos" }
    ]
  }], normalizeComplimentaryIssue);

  addMissing("bankDeposits", [{
    id: "DEMO-BANK-DEPOSIT-001",
    type: "deposit",
    voucherNo: "BD00018",
    refNo: "DEMO-BANK",
    date: "2026-06-24",
    time: "15:20:00",
    preparedBy: "ABDUL SALAM AP",
    costCenter: "cost1",
    bankAccount: "Canara Bank Edakkara",
    handledBy: "Akhil",
    narration: "Daily cash deposited to bank",
    lines: [
      { id: "DEMO-BD-L1", headId: "G0087", accountHead: "SHOP CASH", amount: 125000, remarks: "Counter collection", voucherNo: "CASH-24", voucherDate: "2026-06-24" }
    ]
  }], (item) => normalizeBankTransaction(item, "deposit"));

  addMissing("pdcReceipts", [{
    id: "DEMO-PDC-RECEIPT-001",
    type: "receipt",
    entryNo: "PR00012",
    refNo: "DEMO-PDC",
    date: "2026-06-24",
    time: "15:40:00",
    preparedBy: "ABDUL SALAM AP",
    receivedBy: "Akhil",
    partyCode: "C0001",
    partyName: "Rahul U M",
    chequeNo: "458921",
    chequeDate: "2026-06-28",
    chequeAmount: 28540,
    bankName: "Canara Bank Edakkara",
    remark: "Balance cheque against invoice C02033",
    lines: [
      { id: "DEMO-PDC-L1", invoiceNo: "C02033", invoiceType: "Sales", invoiceDate: "2025-08-30", billAmount: 128540, paid: 100000, received: 28540, remark: "Full balance", cvRid: "C02033" }
    ]
  }], (item) => normalizePdcRecord(item, "receipt"));

  addMissing("cashReceipts", [{
    id: "DEMO-CASH-RECEIPT-001",
    type: "receipt",
    voucherNo: "CR00031",
    refNo: "DEMO-CASH",
    date: "2026-06-24",
    time: "16:00:00",
    preparedBy: "ABDUL SALAM AP",
    costCenter: "cost1",
    cashAccount: "SHOP CASH",
    handledBy: "Sajitha",
    narration: "Scheme collection received",
    lines: [
      { id: "DEMO-CR-L1", headId: "H1910", accountHead: "Anaida - MT Suvarna", amount: 5000, discount: 0, remarks: "June installment", voucherNo: "SC-24430", voucherDate: "2026-06-24" }
    ]
  }], (item) => normalizeCashVoucher(item, "receipt"));

  addMissing("journalVouchers", [{
    id: "DEMO-JOURNAL-001",
    voucherNo: "JV00008",
    refNo: "DEMO-JV",
    date: "2026-06-24",
    time: "16:20:00",
    costCenter: "cost1",
    preparedBy: "ABDUL SALAM AP",
    narration: "Demo refiner charge posting",
    lines: [
      { id: "DEMO-JV-L1", accountId: "REF-CHG", accountHead: "Refining Charges", debit: 1800, credit: 0, remark: "Metro Refiner charge" },
      { id: "DEMO-JV-L2", accountId: "CNRB", accountHead: "Canara Bank Edakkara", debit: 0, credit: 1800, remark: "Payment adjustment" }
    ]
  }], normalizeJournalVoucher);

  current.demoDataVersion = DEMO_DATA_VERSION;
  rebuildComplimentaryStockForState(current);
  localStorage.setItem(STAFF_TEST_STATE_KEY, JSON.stringify(current));
  return current;
}

function rebuildComplimentaryStockForState(targetState) {
  const previousState = state;
  state = targetState;
  rebuildComplimentaryStock();
  targetState.complimentaryStock = state.complimentaryStock;
  state = previousState;
}

