# Goldland UI and calculation regression audit

The automated regression pass is complete for the current working tree. Final visual and client-figure sign-off remains pending. Both `npm.cmd test` and `npm.cmd run pilot:rehearse` exited successfully. This pass changed only the audit documents. Existing application changes in the working tree were preserved.

## Screen and print coverage

| Area | Reference and comparison | Result |
| --- | --- | --- |
| Barcode List | Visually reviewed the repository [layout capture](artifacts/barcode-list-layout.png). The runtime suite exercised the current list, edit and printing routes, selection, and entry isolation. | Functional checks passed. Current pixel layout and approved reference provenance remain open. |
| Barcode Printing | Compared the prompt in the repository [layout capture](artifacts/barcode-printing-layout.png) with the current template. The runtime suite exercised typed barcode lookup, label generation, and pair quantities. | Prompt difference recorded in the [differences log](UI_CALCULATION_REGRESSION_DIFFERENCES.md). Physical label layout remains open. |
| Sales Invoice and Sales Return | Checked generated print output against tested invoice, tax, balance and refund figures. The saved split-payment invoice returned identical print output across authorized sessions, restart and encrypted restore. The original exchange invoice output remained identical after a partial return. | Saved print figures passed. Approved customer-copy layout, pagination and physical printer output remain open. |
| Purchase, Stock, Work Orders, Accounts, PDC, Schemes, and Reports | Existing runtime and shared rehearsal cases exercised representative posting, reopening, reversals and reconciliation. The [sidebar audit](SIDEBAR_SQLITE_AUDIT.md) lists the routes and their coverage. | Automated cases passed. Route-by-route visual comparison, print and export comparison, and client source-document reconciliation remain open. |
| Dashboard, Management and Utilities | Automated smoke and runtime checks exercised the shell, all nine Management submenus, and barcode verification and history. | Automated cases passed. Approved visual comparisons and pending utility routes remain open. |

Additional repository references include [Barcode Entry](artifacts/barcode-entry-layout.png), [Barcode Edit](artifacts/barcode-edit-layout.png), [four-decimal entry](artifacts/weight-four-decimal-entry.png), [barcode reconciliation](artifacts/barcode-reconciliation-report.png) and [Service / Job](artifacts/work-orders-service-verified.png). These captures remain candidates for a visual comparison once their approval and the current rendered screens can be confirmed.

## Expected vs actual figures

These are reproducible test records. Actuals are the application outputs asserted by the passing suites. Values are in rupees unless a unit is shown.

| Case | Expected | Actual | Evidence |
| --- | --- | --- | --- |
| Tagged sale with partial split payment | Invoice 1,900.00. Cash 500.00 + card 750.00 = 1,250.00 paid. Balance 650.00. One posting, barcode closing stock 0. | Invoice 1,900.00, paid 1,250.00, balance 650.00. One posting, closing stock 0. The saved print shows 1,900.00 and 650.00. | [Pilot rehearsal](tests/pilot-rehearsal.test.mjs#L167) |
| Sale with exchange | Exchange deduction 200.00, tax 60.00, invoice 1,860.00, balance 1,360.00 after 500.00 payment. Exchange stock 0.2 g. | Printed deduction 200.00, tax 60.00, invoice 1,860.00 and balance 1,360.00. Exchange stock 0.2 g. | [Pilot rehearsal](tests/pilot-rehearsal.test.mjs#L410) |
| Partial customer return | Refund due 1,030.00. Returned item stock 1, unreturned item stock 0. | Printed refund due 1,030.00. Stock 1 and 0. Repeat submission returned the same posting and a new claim for the returned barcode was rejected. | [Pilot rehearsal](tests/pilot-rehearsal.test.mjs#L423) |
| Full return of a discounted sale | Current regression fixture expects refund due 2,060.00 and printed tax 60.00, with both items restored to stock. | Printed refund due 2,060.00 and tax 60.00. Both items returned to stock, one piece each. The 100.00 difference from the 1,960.00 payment is flagged for client reconciliation. | [Pilot rehearsal](tests/pilot-rehearsal.test.mjs#L440) |
| Diamond purchase half-paise and balance | 12.5 Cnt × 80.25 = 1,003.125, rounded to 1,003.13. Add 100.00 and subtract 25.00 for 1,078.13. After paying 200.00, balance 878.13. | Line 1,003.13, invoice 1,078.13, balance 878.13, one stock record after duplicate save. | [Runtime suite](tests/runtime.test.mjs#L1812) |
| Loose stone purchase | 1,003.13 + 10.00 − 5.00 = 1,008.13. Balance after paying 100.00 is 908.13. | Invoice 1,008.13 and balance 908.13. | [Runtime suite](tests/runtime.test.mjs#L2212) |

The runtime suite also passed 500 independently calculated diamond purchase cases and 300 Work Orders cases covering rounding, tax, making charges, cash-to-weight and weighted touch. The full suite passed four-decimal weight entry, barcode history and stock lifecycle tests. These checks supplement the recorded figures and leave client sample reconciliation open.

See the [differences and approval log](UI_CALCULATION_REGRESSION_DIFFERENCES.md) for the observed wording change, the discounted-return question, and the evidence still needed.
