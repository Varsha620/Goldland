# Goldland accuracy audit

This pass reviewed shared data initialization, sidebar coverage, financial inputs, posting, reopening, printing, and recovery. Automated coverage and client acceptance are tracked separately.

## Corrected

- Sales Invoice updates payment totals, payment status, and change due while typing. The preview includes the pending item row and uses the same calculation and rounding functions as Save. Existing edit controls keep focus.
- The shared workspace starts with empty collections. Prototype customer, stock, account, rate and staff records no longer populate it at startup. Shared transaction headers load the SQLite gold rate, and billing can read only its value. Rate changes remain office-only.
- Shared draft defaults no longer copy prototype staff names when the employee master is empty. The shared Dashboard removes the sample growth percentage and uses blanks for metrics without a verified source.

## Coverage and open verification

| Area | Automated evidence | Pending |
| --- | --- | --- |
| Sales | Browser checks for live overpayment, split payment, field reset, barcode rejection, reopening and customer-copy figures. Store and route tests cover coupons, advances, revisions and returns. | Match the client's approved discounted return and split-payment label. |
| Purchase, Stock and Barcode | Shared purchase revision, supplier balance, barcode lookup, duplicate claims, movement history and posting reversals. | Shop opening counts, printers, and mixed stock transfer rules. |
| Work Orders | Sample, polishing, smith, jeweller, refining, melting, service and complimentary workflows covered by runtime or posting fixtures. | Reconcile end-to-end against client job records. |
| Accounts, PDC and Schemes | Voucher and invoice-ledger postings, reversals, retry handling, cheque bounce and scheme fixtures. | Approved mappings, historical reconciliation and source vouchers. |
| Management | Nine master screens covered by create, edit, search, delete and reload checks. | Shop master review. |
| Reports and Financial Reports | Shared reports use source snapshots, stock movements or journal rows. Automated examples cover dates, totals, CSV, Excel and browser printing. | Placeholder layouts, financial statement mappings, valuation, and a filter-by-filter and print-by-print client comparison. |
| Utilities and recovery | SQLite diagnostics, audit events, Day Lock, reconciliation and encrypted restore checks. | Physical printing, three-computer acceptance and trusted shop HTTPS. |
| Dashboard | Shared view displays the available tagged-stock count. | Business KPIs and staff-performance rows still need verified sources. |

See [client decisions and outstanding checks](PILOT_GAPS_AND_QUESTIONS.md) and the [sidebar data-source audit](SIDEBAR_SQLITE_AUDIT.md). An automated pass does not establish correctness for every possible client dataset or action sequence.
