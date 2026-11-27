const REPORT_MENU_GROUPS = [
  { title: "Stock", items: ["CurrentStock", ...STOCK_CURRENT_REPORTS, "Opening Stock", "Stock Reconciliation", "Reconciliation Crosstab", "Stock Ledger", "Smith/Jeweller Stock"] },
  { title: "Sales", items: ["Sales", "Sales Profit", "Sales Return", "Exchange", "Sales Order"] },
  { title: "Purchase", items: ["Purchase", "Purchase Return", "Direct Gold Purchase", "Direct Gold Purchase Return"] },
  { title: "Diamond", items: ["Diamond", "Diamond Purchase", "Diamond Purchase Return", "Diamond Sales"] },
  { title: "Stock Adjustments", items: ["Stock Adjustment"] },
  { title: "Transfers", items: ["Transfers", "Smith Transfer", "Smith Ledger", "Smith Ledger Detailed", "Smith Reconciliation", "Jeweller Transfer", "Refiner Transfer", "Item Transfer Report"] },
  { title: "Barcode", items: ["Barcode Entry", "Barcode/HUID Stock Report"] },
  { title: "Tax", items: ["Tax Reports", "GST Invoice Export"] },
  { title: "Bills", items: ["Bills Reports", "Bills Payables", "Today's Dues"] },
  { title: "Cash/Accounts", items: ["Cash Point", "Discount Voucher", "Party Ledger"] },
  { title: "Service/Job", items: ["Service / Job", "Complementary Items"] },
  { title: "Day End", items: ["Day end Report", "Day Summary", "Audit Trail", "Rate History", "Scheme Member Ledger"] }
];
const PINNED_REPORTS = ["Day Summary", "Stock", "Sales", "Bills Reports", "Tax Reports", "Day end Report"];
const DEMO_DATA_VERSION = 2;

const seed = {
  user: { name: "Goldland Staff" },
  rates: [
    rate("Gold", "24K", 9840, "09:05", "Opening rate"),
    rate("Gold", "22K", 9020, "09:05", "Opening rate"),
    rate("Gold", "18K", 7380, "09:05", "Opening rate"),
    rate("Silver", "999", 124, "09:05", "Opening rate"),
    rate("Diamond", "VVS/ct", 64000, "10:35", "Supplier update"),
    rate("Gold", "22K", 9075, "13:20", "Market moved")
  ],
  bills: [
    {
      id: "GL-S-2026-0019",
      entryNo: "C02033",
      date: "30-08-2025",
      time: "10:42",
      customer: "Rahul U M",
      customerId: "H1910",
      staffId: "STF001",
      staffName: "Akhil",
      billNo: "20260521_1",
      prepareEinvoice: false,
      address: "Uppamoochikkal, Valikad",
      phone: "8281900323",
      type: "Sale",
      itemCategory: "B2C",
      amount: 128540,
      paid: 100000,
      discount: 0,
      taxAmount: 3744,
      balance: 28540,
      adjustments: { salesReturn: 0, exchange: 0, salesOrder: 0, coupon: 0, card: 0, totalAdjustments: 0 },
      totals: { salesTotal: 124796, dmdAmount: 0, kfcGstAmount: 0, addition: 0, vaDiscount: 0, flatDiscount: 0, rateDifference: 0, invoiceTotal: 128540, ledgerBalance: 0, billAmountRoundOff: 0, cashReceived: 100000, balance: 28540 },
      rateSnapshot: "22K Rs.9020/g",
      line: {
        barcode: "GL22-1042",
        itemName: "Chain",
        description: "22K gold chain",
        qty: 1,
        gross: 14.204,
        stone: 0,
        wastage: 0.62,
        net: 14.824,
        stoneCharge: 0,
        rate: 9020,
        va: 4.5,
        mcPerGm: 850,
        totalMc: 12074,
        taxPct: 3,
        tax: 3744,
        amount: 128540
      }
    },
    {
      id: "GL-P-2026-0041",
      entryNo: "1069",
      date: "30-08-2025",
      time: "12:18",
      customer: "Vinod Sat",
      customerId: "9998",
      staffId: "STF002",
      staffName: "Sajitha",
      billNo: "20260521_2",
      prepareEinvoice: false,
      address: "Ooty Road",
      phone: "",
      type: "Old gold purchase",
      itemCategory: "B2C",
      amount: 55790,
      paid: 55790,
      discount: 0,
      taxAmount: 0,
      balance: 0,
      adjustments: { salesReturn: 0, exchange: 55790, salesOrder: 0, coupon: 0, card: 0, totalAdjustments: 55790 },
      totals: { salesTotal: 0, dmdAmount: 0, kfcGstAmount: 0, addition: 0, vaDiscount: 0, flatDiscount: 0, rateDifference: 0, invoiceTotal: 55790, ledgerBalance: 0, billAmountRoundOff: 0, cashReceived: 55790, balance: 0 },
      rateSnapshot: "22K Rs.9075/g",
      line: {
        barcode: "OLD-0041",
        itemName: "Old Gold",
        description: "Customer old gold purchase",
        qty: 1,
        gross: 7.12,
        stone: 0,
        wastage: 0,
        net: 6.148,
        stoneCharge: 0,
        rate: 9075,
        va: 0,
        mcPerGm: 0,
        totalMc: 0,
        taxPct: 0,
        tax: 0,
        amount: 55790
      }
    }
  ],
  salesOrders: [
    {
      id: "GL-O-2026-2210",
      entryNo: "2210",
      refNo: "2210",
      billNo: "20260522_ORD",
      prepareEinvoice: false,
      date: "22-05-2026",
      time: "14:05",
      customer: "Rahul U M",
      customerId: "H1910",
      staffId: "STF001",
      staffName: "Akhil",
      address: "Uppamoochikkal, Valikad",
      phone: "8281900323",
      type: "Sales Order",
      itemCategory: "B2C",
      introducer: "",
      dueDate: "22/05/2026",
      amount: 0,
      paid: 0,
      discount: 0,
      taxAmount: 0,
      balance: 0,
      adjustments: { salesReturn: 0, exchange: 0, salesOrder: 0, coupon: 0, card: 0, totalAdjustments: 0 },
      totals: { salesTotal: 0, dmdAmount: 0, kfcGstAmount: 0, addition: 0, flatDiscount: 0, rateDifference: 0, invoiceTotal: 0, ledgerBalance: 0, billAmountRoundOff: 0, cashReceived: 0, balance: 0 },
      rateSnapshot: "22K Rs.9075/g",
      sections: { sales: [], exchange: [], return: [] },
      paymentBreakup: { cash: 0, gpay: 0, card: 0, bank: 0, other: 0, reference: "" }
    }
  ],
  dmdReturns: [
    {
      id: "DMD-RET-001",
      entryNo: "1",
      date: "30-05-2026",
      time: "11:42",
      preparedBy: "Akhil",
      customerId: "",
      customer: "",
      gstin: "",
      panCardNo: "",
      paymentMode: "Cash",
      returnType: "Sales Return",
      addition: 0,
      discount: 0,
      tdsTcs: 0,
      taxPct: 3,
      cash: 0,
      lines: []
    }
  ],
  dmdWholesales: [
    {
      id: "DMD-WHS-001",
      entryNo: "1",
      date: "30-05-2026",
      time: "12:23",
      invoiceNo: "",
      invoiceDate: "30-05-2026",
      customer: "",
      partyName: "",
      preparedBy: "Akhil",
      addToStock: true,
      addition: 0,
      discount: 0,
      gstPct: 3,
      cashPayment: 0,
      ornamentLines: [],
      diamondLines: []
    }
  ],
  stock: [
    { item: "Baby Ring", purity: "22K", huid: "HUID-7K81", qty: 73, gross: 14.204, opening: 14.204, addition: 0, deduction: 0, closing: 14.204, status: "Ready" },
    { item: "Bangle", purity: "22K", huid: "HUID-1M22", qty: 464, gross: 3129.262, opening: 3129.262, addition: 0, deduction: 0, closing: 3129.262, status: "Ready" },
    { item: "Diamond Ring", purity: "18K", huid: "DIA-4431", qty: 84, gross: 92.77, opening: 92.77, addition: 0, deduction: 0, closing: 92.77, status: "Low review" },
    { item: "Chain", purity: "22K", huid: "HUID-9Q21", qty: 236, gross: 2327.178, opening: 2327.178, addition: 0, deduction: 0, closing: 2327.178, status: "Ready" }
  ],
  complimentaryStock: [
    { itemId: "GBX", itemName: "Gift Box", unit: "Nos", purchased: 100, issued: 12, balance: 88 },
    { itemId: "CBG", itemName: "Carry Bag", unit: "Nos", purchased: 250, issued: 40, balance: 210 },
    { itemId: "CLN", itemName: "Cleaning Cloth", unit: "Nos", purchased: 75, issued: 8, balance: 67 }
  ],
  complimentaryPurchases: [],
  complimentaryIssues: [],
  itemMasters: [
    { itemId: "DBR", itemName: "DIAMOND BRACELET", regionalName: "", subGroup: "DMD", product: "Diamond", brand: "", model: "", hsnTax: "7113 / 3%", typeWastage: "22ct", va: 0, mcGram: 0, openingNos: 0, openingGross: 0, openingStone: 0, openingNet: 0, openingDate: "22/05/2026", itemStockTouch: 0, closingNos: 0, closingGross: 0, closingStone: 0, closingNet: 0, closingStockTouch: 0, ornament: true, barcodeCompulsory: false, reservedItem: false, hideInStockReports: false },
    { itemId: "R", itemName: "RING", regionalName: "", subGroup: "GLD", product: "Gold", brand: "", model: "", hsnTax: "7113 / 3%", typeWastage: "22ct", va: 4.5, mcGram: 0, openingNos: 0, openingGross: 0, openingStone: 0, openingNet: 0, openingDate: "22/05/2026", itemStockTouch: 0, closingNos: 0, closingGross: 0, closingStone: 0, closingNet: 0, closingStockTouch: 0, ornament: true, barcodeCompulsory: true, reservedItem: false, hideInStockReports: false },
    { itemId: "SIL", itemName: "SILVER ORNAMENTS", regionalName: "", subGroup: "SLV", product: "Silver", brand: "", model: "", hsnTax: "7113 / 3%", typeWastage: "Silver", va: 0, mcGram: 0, openingNos: 0, openingGross: 0, openingStone: 0, openingNet: 0, openingDate: "22/05/2026", itemStockTouch: 0, closingNos: 0, closingGross: 0, closingStone: 0, closingNet: 0, closingStockTouch: 0, ornament: true, barcodeCompulsory: false, reservedItem: false, hideInStockReports: false }
  ],
  itemCategories: {
    products: [
      { id: "DM", name: "DIAMOND", status: "Active", description: "" },
      { id: "GD", name: "GOLD", status: "Active", description: "" }
    ],
    brands: [
      { id: "TL", name: "TALIYA", status: "Active", description: "" }
    ],
    models: [],
    units: [
      { id: "1", name: "Nos" }
    ],
    subGroups: [
      { id: "SIL", name: "75%", remarks: "" },
      { id: "SC", name: "SCHAIN", remarks: "" },
      { id: "SBR", name: "SILVER BR", remarks: "" },
      { id: "SL", name: "SILVER LKT", remarks: "" }
    ],
    prefixes: [
      { id: "1", number: 1, description: "Gold", prefix: "M" },
      { id: "2", number: 2, description: "Silver", prefix: "M" },
      { id: "3", number: 3, description: "Diamond", prefix: "M" },
      { id: "4", number: 4, description: "Platinum", prefix: "M" },
      { id: "5", number: 5, description: "Birth Stones", prefix: "M" },
      { id: "6", number: 6, description: "Old Gold", prefix: "M" },
      { id: "7", number: 7, description: "Old Silver", prefix: "M" },
      { id: "9", number: 9, description: "Pure Gold", prefix: "M" },
      { id: "10", number: 10, description: "Watch", prefix: "M" },
      { id: "11", number: 11, description: "Other", prefix: "" }
    ]
  },
  miscellaneous: {
    agents: [
      { id: "A0001", name: "DN", subSchedule: "Agents", openingBalance: 0, balanceType: "Dr", opDate: "29/05/2026", address: "", city: "", place: "", state: "KERALA", country: "INDIA", gstin: "", fax: "", phone: "", mobile: "", email: "", website: "", status: "Active" },
      { id: "A0002", name: "UR", subSchedule: "Agents", openingBalance: 0, balanceType: "Dr", opDate: "29/05/2026", address: "", city: "", place: "", state: "KERALA", country: "INDIA", gstin: "", fax: "", phone: "", mobile: "", email: "", website: "", status: "Active" }
    ],
    areas: [],
    costCenters: [
      { id: "1", name: "cost1", controlAccount: "", isDefault: true }
    ],
    discountCoupons: [],
    stockLocations: [
      { id: "1", name: "LK1", isDefault: true }
    ],
    cards: [
      { id: "1", code: "1", name: "UPI", bank: "Canara Bank Edakkara", bankChargeId: "Addition", commissionPct: 0 },
      { id: "2", code: "2", name: "Debit Card", bank: "Canara Bank Edakkara", bankChargeId: "Addition", commissionPct: 0 },
      { id: "3", code: "3", name: "Credit Card", bank: "Canara Bank Edakkara", bankChargeId: "Addition", commissionPct: 0 }
    ],
    counters: [],
    taxSchedules: [
      { id: "0", value: 0, description: "0", purchaseTax: 0, salesTax: 0, cess: 0, inputVat: "Input Vat" },
      { id: "3", value: 0, description: "", purchaseTax: 1.5, salesTax: 1.5, cess: 0, inputVat: "" }
    ],
    nonTradeSuppliers: []
  },
  parties: [
    { customerCode: "C0001", name: "Rahul U M", type: "Customer", phone: "8281900323", status: "2 active bills" },
    { customerCode: "C0142", name: "ABDULLATHEEF", type: "Customer", phone: "", status: "Scheduled voucher party" },
    { customerCode: "S0014", name: "AJAYA KUMAR", type: "Supplier", address: "PADIKKAL [H]", phone: "", status: "Active supplier" },
    { customerCode: "S0001", name: "Vinod Sat", type: "Supplier", phone: "", status: "Ledger balance pending" },
    { name: "Anaida", type: "Scheme member", phone: "", status: "Due follow-up" },
    { customerCode: "M0001", name: "Ravi Smith", type: "Smith", phone: "9447000101", status: "18.720 g pending" },
    { name: "Babu Jeweller", type: "Jeweller", phone: "9447000102", status: "42.500 g issued" },
    { customerCode: "R0001", name: "Metro Refiner", type: "Refiner", phone: "9447000103", status: "Melting issue pending" }
  ],
  staffs: [
    { staffId: "329", employeeId: "329", name: "ABDUL SALAM AP", phone: "", status: "Active", handled: 0, sales: 0 },
    { staffId: "STF001", name: "Akhil", phone: "9447000001", status: "Active", handled: 18, sales: 642500 },
    { staffId: "STF002", name: "Sajitha", phone: "9447000002", status: "Active", handled: 12, sales: 388200 },
    { staffId: "STF003", name: "Nishad", phone: "9447000003", status: "Active", handled: 7, sales: 0 }
  ],
  workLogs: [
    { refNo: "JW-001", date: "01/09/2025", workflow: "Jeweller", action: "Transfer", party: "Babu Jeweller", item: "Bangle", qty: 4, gross: 42.5, issue: 42.5, receive: 0, balance: 42.5, status: "Issued" },
    { refNo: "SM-002", date: "01/09/2025", workflow: "Smith", action: "Issue", party: "Ravi Smith", item: "Chain", qty: 2, gross: 18.72, issue: 18.72, receive: 0, balance: 18.72, status: "Issued" },
    { refNo: "RF-003", date: "01/09/2025", workflow: "Refiner", action: "Melting Issue", party: "Refiner", item: "Old Gold", qty: 1, gross: 37.1, issue: 37.1, receive: 0, balance: 37.1, status: "Pending" }
  ],
  serviceJobs: [],
  serviceClosures: [],
  schemeMasters: [
    { schemeId: "MT", schemeName: "MT SUVARNA", periodFrom: "2023-08-01", periodTo: "2023-08-01", amount: 0, noOfEmi: 0, emiAmount: 0, minEmi: 0, maxEmi: 0, schemeHead: "Scheme Acc", schemeCash: "Cash in Hand", collectionDay: 0, active: true, disableAfterPeriod: false },
    { schemeId: "DMT", schemeName: "DREAM DIAMOND", periodFrom: "2025-04-30", periodTo: "2025-12-31", amount: 9000, noOfEmi: 9, emiAmount: 1000, minEmi: 0, maxEmi: 0, schemeHead: "Scheme Cash", schemeCash: "Cash in Hand", collectionDay: 0, active: true, disableAfterPeriod: false }
  ],
  itemTransfers: [],
  schemeCollections: [],
  schemeClosures: [],
  schemes: [
    { memberId: "H1910", member: "Anaida", address: "Uppamoochikkal", place: "Valikad", mobile: "8281900323", scheme: "MT Suvarna", book: "MT24430", qty: 0, joinDate: "01/09/2025", endDate: "01/09/2026", due: 500, opAmount: 1119146, opWeight: 0.269, opDate: "01/09/2025", collection: 500, balance: 1125146 },
    { memberId: "H1909", member: "Muhammed Basheer", address: "Poomthuruth", place: "Bho", mobile: "", scheme: "MT Suvarna", book: "MT2034", qty: 0, joinDate: "01/09/2025", endDate: "01/09/2026", due: 5000, opAmount: 115146, opWeight: 0, opDate: "01/09/2025", collection: 5000, balance: 120146 },
    { memberId: "H1918", member: "Aleena Reji", address: "Anilimoottil", place: "Poth", mobile: "", scheme: "MT Suvarna", book: "MT15188", qty: 0, joinDate: "01/09/2025", endDate: "01/09/2026", due: 50000, opAmount: 889586, opWeight: 0, opDate: "01/09/2025", collection: 50000, balance: 939586 }
  ],
  accounts: [
    { date: "28-08-2025", vouNo: "CP/322", ledger: "Cash in Hand", particular: "Cash in Hand tm purchase", debit: 522377, credit: 0, balance: 522377, crdr: "Dr" },
    { date: "31-03-2026", vouNo: "/", ledger: "Canara Bank Edak", particular: "Balance", debit: 0, credit: 154043, balance: -154043, crdr: "Cr" },
    { date: "03-04-2025", vouNo: "SCMR/13325", ledger: "Scheme Collection", particular: "Scheme collection receipt", debit: 0, credit: 1225233, balance: -1225233, crdr: "Cr" }
  ],
  accountMasters: [
    { accountId: "G0087", accountName: "SHOP CASH", aliasName: "", subSchedule: "Cash", openingBalance: 0, balanceType: "Dr", opDate: "21/05/2026", status: "ACTIVE", costCenter: "Main shop", mobile: "", adminOnly: false },
    { accountId: "CNRB", accountName: "Canara Bank Edakkara", aliasName: "", subSchedule: "Bank", openingBalance: 154043, balanceType: "Cr", opDate: "21/05/2026", status: "ACTIVE", costCenter: "Main shop", mobile: "", adminOnly: false }
  ],
  bankDeposits: [],
  bankWithdrawals: [],
  pdcBankSubmissions: [],
  pdcIssues: [],
  pdcRequests: [],
  pdcReceipts: [],
  pdcChequeBounces: [],
  pdcChequeRequests: [],
  cashReceipts: [],
  cashPayments: [],
  journalVouchers: [],
  directEntries: [],
  expenseEntries: [],
  customVouchers: [],
  audit: [
    audit("Updated 22K gold rate to Rs.9075/g", "13:20"),
    audit("Approved old gold purchase GL-P-2026-0041", "12:20"),
    audit("Created invoice GL-S-2026-0019", "10:43")
  ]
};

