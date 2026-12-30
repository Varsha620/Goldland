# Goldland multi-counter rehearsal

`npm.cmd run pilot:rehearse` exercises two separately signed-in billing accounts and one signed-in office account against one temporary shared SQLite database over loopback HTTP. The rehearsal uses the application's staff authentication, posting and reporting routes with sample stock. It injects a connection reset after a successful sale commit and restores an encrypted backup into a separate database.

| Check | Observed result |
| --- | --- |
| Simultaneous billing | Both counters posted successfully for different barcodes. Repeating both requests returned the original postings. |
| Duplicate barcode | A second intake for the existing barcodes was rejected. Concurrent claims for the same barcode with different capitalization produced one successful invoice and one HTTP 409. Retrying preserved both outcomes. |
| Disconnect and retry | Billing received a connection reset after commit. The office found the saved invoice, and billing's retry returned the same posting. |
| Office reconciliation | Four invoices totaled ₹4,000, fully received as ₹2,400 cash and ₹1,600 card. Each invoice ledger balanced, with zero net walk-in settlement. All four barcodes were sold and closed at zero stock. |
| Restart and encrypted restore | Sales, payments, ledger rows and stock matched the original snapshot. Restoring invalidated all three old sessions. Fresh sign-ins, posting retries, and the recovered invoice print passed. |

Browser interaction on three shop computers, trusted HTTPS on the shop network, printer output, and a physical connectivity interruption remain to be checked. The ₹100 discounted-return difference remains open for client approval in the [regression differences log](UI_CALCULATION_REGRESSION_DIFFERENCES.md).

## January release laptop browser test

`node --preserve-symlinks-main tests/laptop-demo-browser.mjs` started the actual laptop server with a fresh sample SQLite database and three isolated Chrome contexts. The test posted and revised a purchase through the shared API, then used the regular browser screens for typed barcode entry, split payment, duplicate barcode rejection, reopening and printing.

| Check | Result |
| --- | --- |
| Revised purchase | Supplier balance ₹2,364.75, with the replacement tag available at both counters. |
| Billing 1 | ₹14,163.00 invoice, ₹500.00 cash, ₹500.00 card, ₹13,163.00 due. Save cleared the fields. |
| Billing 2 | Posting the same prepared barcode was rejected. The shared Stock Register reported zero pieces. |
| Office | Reopened the invoice with the original split payment. The approved customer copy showed the saved bill, payment and balance figures and rendered to PDF. |

The browser test is one complete stock-to-sale scenario. The separate API rehearsal covers concurrent posting, a dropped response and retry, restart, and encrypted restore. The shop's three physical PCs and printers still require acceptance.

The existing customer copy shows “Cash” in the Payment field for this split-payment invoice. SQLite retains both ₹500 components and the printed received total is ₹1,000. Confirm how the client wants split modes shown on the customer copy before changing that field.
