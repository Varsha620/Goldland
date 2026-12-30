# Goldland sidebar SQLite audit

This is a route and data-source audit with automated workflow evidence. A shared classification confirms the route and source. It does not certify each screen’s physical print output or every combination of filters. Client decisions are tracked in [PILOT_GAPS_AND_QUESTIONS.md](PILOT_GAPS_AND_QUESTIONS.md).

| Sidebar | Shared access and coverage | Integration gaps |
| --- | --- | --- |
| Dashboard | Shared workspace landing page. | Dashboard cards still need a source-by-source audit before using them as operational totals. |
| Sales | Billing and office. Sales Invoice, Sales Return, DMD Return/DMD OP, and DMD Sales WholeSales. Posting, retries, reopening, stock claims, and saved invoice figures covered by pilot tests. | Sales Order, Additional Order Advance, and Order Advance Refund are preview paths. |
| Purchase | Office. Purchase Invoice, Purchase Return, Diamond Purchase, Diamond Purchase Return, Direct Purchase, Direct Purchase Return, DMD Stone Purchase. Posting, reopening, reversals and stock checked with sample records. | Verify source documents and physical print outputs in acceptance. |
| Stock | Stock Register for billing and office. Office only for Opening Stock Account Entry, Stock Adjustments, Item Transfer, Gold Deposit, Gold Withdrawal. Sample stock and movement tests exist. | Shop opening-stock reconciliation and mixed-stock transfer decision are separate. |
| Barcode | Office. Barcode Entry, Barcode List, Barcode Printing, Barcode Edit. Shared register, typed lookup, test label generation, and access checks. | List deletion is unavailable for shared records. Receipt reversal and stock adjustments handle corrections. Physical label printer remains unverified. |
| Work Orders | Office. Smith and Cash for Weight Smith. Jeweller and Cash for Weight Jeweller. Refinery Issue, Refinery Return, Refinery Final Return, Melting Issue, Melting Return. Sample Issue and Sample Return. Polishing. New Service / Job and Close Service / Job. Complimentary Item Purchase and Issue. | Reconcile with approved shop jobs and verify handoffs and printouts screen by screen. |
| Accounts | Office. Account Ledger, Cash Receipt, Cash Payment, Bank Deposit, Bank Withdrawal, Journal Voucher, Expense Entry, and PDC Transactions. PDC tabs include Issue, Request, Receipt, Bank Submission, Cheque Bounce, and Cheque Represent. | Direct Entry, Bill Wise Collection, Bill Wise Payment, Discount in Credit Note, Discount in Debit Note, and Custom Voucher are preview paths. PDC Normal bounce is pending. |
| Management | Office. Customers, Suppliers, Smiths, Refiners, Employees, Item Category, Miscellaneous, Item Creation, Account Creation. Miscellaneous includes Agent, Area, Cost Center, Discount Coupon Master, StockPlace / Location, Card Master, Counter, Tax Schedule, and Non Trade Supplier. Item Category shares products, brands, models, units, subgroups, and prefixes. | Existing automated master checks cover create, edit, search, delete, and reload. Complete client sample and acceptance checks separately. |
| Financial Reports | Office. Cash Book, Bank Book, Ledger, Trial Balance, Opening Balance, Sundry Debtors and Creditors, and Voucher Reports for Day Book, Account List, Receipts / Payments, Journal Register, and Chart Of Accounts. All eight Day Account Transactions views use shared postings or source records. | Trading Account, Trading & Profit and Loss, Profit or Loss Account, and Balance Sheet have placeholder layouts. Historical postings without staff or payment metadata and Business Report bank and cost-center classifications still need client verification. |
| Reports | Office. Sales, Sales Profit, Sales Return, Exchange, Purchase and Purchase Return, Direct Gold Purchase and Return, Diamond Purchase and Sales, Stock Adjustment, current stock, stock reconciliation, crosstab and ledger, plus the shared specialist reports below. | Opening Stock, Smith/Jeweller Stock, Diamond Purchase Return, and Advance Booking lack implemented report layouts. |
| Scheme / Chitty | Office. Scheme Master, Scheme Members, Scheme Collection, Scheme Refund/Close, Scheme Member Ledger, and Scheme Collection Report. Its views include Members List, Collection Report, Members Balance, New Schemes By Agent-By Date, and Collection Paid/Unpaid. | Client book and statement reconciliation remains pending. |
| Utilities | Office. Barcode Checking and Barcode Verification use shared stock. Day Lock and Backup & Restore use the shared server. System Diagnostics reads SQLite checks and counts. Audit & Event Logs shows recent shared events. Data Integrity Check reconciles shared invoices, payments, tagged stock, transfers and journals. Print Setup opens a sample in the existing customer-copy layout and uses the browser print dialog. | Verify printer, paper and scale on each shop computer with a physical test print. |

## Specialist reports using shared SQLite

- Transfers. Smith Transfer, Smith Ledger, Smith Ledger Detailed, Smith Reconciliation, Jeweller Transfer, Ledger, Ledger Detailed, Reconciliation, Refiner Transfer, Item Transfer Report.
- Gold Deposit. Ledger, Summary, Transactions.
- Today’s Dues. Collection Due, Payment Due.
- Day End. Day Summary and Day Book.
- Tax and bills. Sales With HSN Summary and Bill Customer Receivable.
- Complimentary Items Report and Discount Voucher.
- Barcode Entry and both barcode reconciliation views.

The Day Book cash columns use posted ledger entries and the selected cash account. Consistent cost-center and weight metadata still needs verification across posting types. Customer receivable and dues require approved historical examples covering reversals, credit notes and round-off. The Discount Voucher report retains the existing value-matching rule when the source invoice has no coupon ID. Confirm those attributions against the client's vouchers.

## Acceptance checklist for each shared screen

Sales Order Report, Additional Order Advance Report, Order Advance Refund Report, Advance Booking Report, and Order Due now load the shared SQLite order records. The automated checks open all five routes and reconcile a sample order to ₹350 after an additional advance and refund.

1. Open from its normal sidebar path as office staff and repeat as billing staff where permitted. Check that restricted actions cannot post through the API.
2. Save sample data, repeat the submission, reopen it from the usual picker or lookup, then inspect it from a second authorized session.
3. Check search, filters, date cutoffs, and the records behind totals. Where the screen changes stock or ledger balances, verify posting and reversal against those sources.
4. Compare export, print preview, and physical print output to the approved reference where the screen has those controls. Record unavailable controls as inapplicable for read-only screens.
