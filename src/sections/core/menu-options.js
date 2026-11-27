let dmdDetailsTab = 'gold';
const ACCESS_PASSWORD = "goldland2026";
const STAFF_TEST_VERSION = "STAFF-TEST 0.3";
const STAFF_FEEDBACK_KEY = "goldland-staff-feedback";
const STAFF_CHECKLIST_KEY = "goldland-staff-checklist-v03";
const STAFF_CLEAN_DATA_VERSION = "1";
const STAFF_TEST_STATE_KEY = "goldland-staff-testing-state";
const STAFF_TEST_CHECKLIST = [
 ["Management", "Create, find and edit a demo customer and supplier"],
 ["Sales", "Scan a received barcode into a sales bill; verify details and stock deduction"],
 ["Purchase", "Purchase an item, check stock, sell it and check stock again"],
 ["Work Orders", "Issue and receive Smith/Jeweller work; check weights, charges and balances"],
 ["Work Orders", "Complete Sample and Polishing issue/return using the same barcode and party"],
 ["Work Orders", "Complete refining/melting stages and reconcile return, loss and bottle stock"],
 ["Work Orders", "Open a service job with an advance, then close it with final payment"],
 ["Work Orders", "Purchase and issue complimentary items; check available stock"],
 ["Barcode", "Create tags, browse the list, edit an unused tag and check all fields"],
 ["Barcode", "Select labels and quantities; check barcode printing"],
 ["Stock", "Check Stock Register and opening/adjustment calculations"],
 ["Stock", "Transfer a complete tag to another location and return it"],
 ["Stock", "Check party gold deposit/withdrawal, including By Amount"],
 ["All menus", "Try repeat Save, edit, delete, invalid quantities and excess returns"],
];

const SALES_ITEMS = ["Sales Invoice", "Sales Return", "DMD Return/DMD OP", "DMD Sales WholeSales", "Sales Order", "Additional Order Advance", "Order Advance Refund"];
const PURCHASE_ITEMS = ["Purchase Invoice", "Purchase Return", "Diamond Purchase", "Diamond Purchase Return", "Direct Purchase", "Direct Purchase Return", "DMD Stone Purchase"];
const WORK_ORDER_ITEMS = ["Smith", "Jeweller", "Refining", "Sample", "Polishing", "Service / Job", "Complimentary Item"];
const ACCOUNT_ITEMS = ["Account Ledger", "Cash Receipt", "Cash Payment", "Bank Deposit", "Bank Withdrawal", "Journal Voucher", "PDC Transactions", "Direct Entry", "Expense Entry", "Bill Wise Collection", "Bill Wise Payment", "Discount in Credit Note", "Discount in Debit Note", "Custom Voucher"];
const MANAGEMENT_ITEMS = ["Customers", "Suppliers", "Smiths", "Refiners", "Employees", "Item Category", "Miscellaneous", "Item Creation", "Account Creation"];
const BARCODE_ITEMS = ["Barcode Entry", "Barcode List", "Barcode Printing", "Barcode Edit"];
const SCHEME_ITEMS = ["Scheme Master", "Scheme Members", "Scheme Collection", "Scheme Refund/Close", "Scheme Collection Report", "Scheme Member Ledger"];
const SCHEME_REPORT_ITEMS = ["Scheme Members List", "Scheme Collection Report", "Scheme Members Balance", "New Schemes By Agent-By Date", "Collection Paid/Unpaid"];
const UTILITY_ITEMS = ["Day Lock", "Barcode Verification", "Barcode Checking", "System Diagnostics", "Audit & Event Logs", "Backup & Restore", "Data Integrity Check", "Print Setup"];
const EXPANDABLE_NAVS = new Set(["Sales", "Purchase", "Stock", "Barcode", "Work Orders", "Accounts", "Management", "Financial Reports", "Reports", "Schemes", "Utilities"]);
const FINANCIAL_REPORT_ITEMS = [
  "Cash Book", "Bank Book", "Ledger", "Voucher Reports", "Trial Balance",
  "Trading Account", "Trading & Profit and Loss", "Profit or Loss Account",
  "Balance Sheet", "Sundry Debtors", "Sundry Creditors"
];
const VOUCHER_REPORT_ITEMS = ["Day Book", "Account List", "Receipts / Payments", "Journal Register"];
const DAY_ACCOUNT_VIEWS = ["Voucher Summary", "Voucher Summary-2", "Account Details By Voucher Type", "Account Summary", "Staff Summary", "PayMode Report-Summary", "PayMode Report-Details", "Business Report"];
const RECEIPT_PAYMENT_VIEWS = ["Receipt", "Payment", "Receipt & Payment"];
const BUSINESS_REPORT_GROUPS = [
  { id: "liquidity", label: "Cash & Bank", activities: ["Opening Cash", "Opening Bank", "Cash Receipts", "Cash Payments", "Bank Deposits", "Bank Withdrawals"] },
  { id: "trading", label: "Sales & Purchases", activities: ["Sales", "Sales Returns", "Purchases", "Purchase Returns"] },
  { id: "orders", label: "Orders & Advances", activities: ["Order Advances", "Advance Refunds"] },
  { id: "schemes", label: "Schemes", activities: ["Scheme Collections", "Scheme Refunds", "Scheme Closures"] },
  { id: "operations", label: "Workshop & Services", activities: ["Smith Transactions", "Jeweller Transactions", "Refinery Transactions", "Service / Job"] },
  { id: "utilities", label: "Utilities & Expenses", activities: ["Utilities", "Other Expenses"] }
];
const OPENING_STOCK_VIEW = "Opening Stock Account Entry";
const STOCK_ITEMS = ["Stock Register", OPENING_STOCK_VIEW, "Stock Adjustments", "Item Transfer", "Gold Deposit", "Gold Withdrawal"];
const STOCK_CURRENT_REPORTS = ["Item Wise", "Barcode Wise", "Category Wise", "Product Wise", "Diamond Stock", "Type Wise"];
const SALES_REPORT_OPTIONS = [
  "Item Wise",
  "Bill Wise",
  "Bill Wise 0 Discount",
  "Weight Report",
  "Weight Report Net",
  "Day Summary",
  "Item Wise Day Summary",
  "Item Wise Summary",
  "Month Summary",
  "Category Wise",
  "Category Summary",
  "Salesman Wise",
  "Salesman Summary",
  "Salesman Weight Summary",
  "Salesman Category Summary",
  "Salesman Category Summary - Net Wt/Amount",
  "Agent Wise",
  "Agent Summary",
  "Brand Wise",
  "Brand Summary",
  "Day Report",
  "Sold and Pending",
  "Top Moving",
  "DMD WH Sales Summary",
  "DMD WH Sales Details",
  "CASHPOINT Pending",
  "By Payment Mode",
  "By Payment Mode With Sales Amount",
  "Sales By Weight",
  "Customer Details",
  "MC Report Summary"
];
const STOCK_REPORT_MENU = [
  { title: "Stock", items: ["CurrentStock", "Opening Stock", "Stock Reconciliation", "Reconciliation Crosstab", "Stock Ledger", "Smith/Jeweller Stock"] },
  { title: "CurrentStock", items: STOCK_CURRENT_REPORTS }
];
const REPORT_ROOT_MENU_ITEMS = [
  { label: "Stock", target: "CurrentStock", hasSubmenu: true },
  { label: "Sales" },
  { label: "Sales Profit" },
  { label: "Sales Return" },
  { label: "Exchange" },
  { label: "Purchase" },
  { label: "Purchase Return" },
  { label: "Direct Gold Purchase" },
  { label: "Direct Gold Purchase Return" },
  { label: "Diamond", hasSubmenu: true, children: [
    { label: "Purchase", target: "Diamond Purchase" },
    { label: "Purchase Return", target: "Diamond Purchase Return" },
    { label: "Sales", target: "Diamond Sales" }
  ] },
  { label: "Stock Adjustment" },
  { label: "Transfers", hasSubmenu: true, children: [
    { label: "Smith", target: "Smith Transfer", children: ["Smith Transfer", "Smith Ledger", "Smith Ledger Detailed", "Smith Reconciliation"] },
    { label: "Jeweller", target: "Jeweller Transfer", children: ["Jeweller Transfer", "Ledger", "Ledger Detailed", "Reconciliation"] },
    { label: "Refiner", target: "Refiner Transfer" },
    { label: "Item Transfer", target: "Item Transfer Report" }
  ] },
  { label: "Sales Order", target: "Sales Order Report", hasSubmenu: true, children: [
    { label: "Sales Order", target: "Sales Order Report" },
    { label: "Additional Order Advance", target: "Additional Order Advance Report" },
    { label: "Order Advance Refund", target: "Order Advance Refund Report" },
    { label: "Advance Booking", target: "Advance Booking Report" }
  ] },
  { label: "Gold Deposit", target: "Gold Deposit Ledger", hasSubmenu: true, children: [
    { label: "Ledger", target: "Gold Deposit Ledger" },
    { label: "Summary", target: "Gold Deposit Summary" },
    { label: "Transactions", target: "Gold Deposit Transactions" }
  ] },
  { label: "Today's Dues", target: "Order Due", hasSubmenu: true, children: [
    { label: "Order Due", target: "Order Due" },
    { label: "Collection Due", target: "Collection Due" },
    { label: "Payment Due", target: "Payment Due" }
  ] },
  { label: "Barcode Entry" },
  { label: "Day end Report", target: "Day End Day Summary", hasSubmenu: true, children: [
    { label: "Day Summary", target: "Day End Day Summary" },
    { label: "Day Book", target: "Day End Day Book" }
  ] },
  { label: "Tax Reports", target: "Tax Sales HSN Summary", hasSubmenu: true, children: [
    { label: "Sales With HSN Summary", target: "Tax Sales HSN Summary" }
  ] },
  { label: "Bills Reports", target: "Bill Customer Receivable", hasSubmenu: true, children: [
    { label: "Customer Receivable", target: "Bill Customer Receivable" }
  ] },
  { label: "Complimentary Items", target: "Complimentary Items Report" },
  { label: "Discount Voucher" }
];
