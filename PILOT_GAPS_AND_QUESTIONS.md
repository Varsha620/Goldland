# Goldland pilot gaps and client questions

This is the separate list for end-of-build review. Independent implementation and automated verification can continue while these items are open.

| Area | Open item | Evidence or decision needed |
| --- | --- | --- |
| Financial statements | Trading Account, Trading & Profit and Loss, Profit or Loss Account, and Balance Sheet are placeholders. | Approved screens and print samples from one closed period, Trial Balance, account-to-row mappings, closing adjustments, and worked stock valuations. |
| Sales and refunds | Client figures and the real payout workflow still need sign-off. | Approved sale, exchange, partial return, full return, and refund payout examples with original invoices and receipts. |
| Purchases and stock | Mixed diamond and other stock currently use separate transfer documents. Shop stock still needs reconciliation. | Client opening-stock file and sample barcode histories. Confirm whether mixed transfers are required for the pilot. |
| Barcode | Barcode List and Barcode Printing use shared stock. The list’s remove-row action is unavailable for shared records. | Client label-printer check. Use the existing receipt reversal or stock adjustment workflow for stock corrections. |
| Work Orders | Shared sample flows passed. Client job balances still need sign-off. | Job records showing issued, returned, charged, and pending material. |
| Accounts | Client account mappings and older postings still need reconciliation. | Approved ledgers and source vouchers before any historical backfill. |
| Accounts voucher sign-off | Direct Entry, bill-wise collections and payments, discount notes, and Custom Voucher post and reverse in SQLite. | Reconcile against approved vouchers and confirm the Custom Voucher Clearing account mapping. Bill-wise allocations require a uniquely identified active regular invoice for the selected party. |
| Utilities | Day Lock and several administrative sidebar utilities still need decisions before rollout. | Confirm which roles may lock and unlock accounting dates, which documents the lock covers, and the shop’s approved print setup. |
| PDC and Schemes | Normal cheque bounce now links to a posted bank voucher. Charges and scheme balances need client verification. | Reconcile a posted Normal cheque, bank bounce record, and the related ledger entries. Also obtain sample scheme books and ledgers. |
| Reports | Opening Stock, Smith/Jeweller Stock, Diamond Purchase Return and Advance Booking are placeholders. Day Account Transactions uses shared data, with historical metadata and client reconciliation pending. | Approved layouts and source references, plus examples for dated dues after reversals or credit notes, Day Book cost-center and weight classifications, Day Account bank and cost-center mappings, and Discount Voucher rows with duplicate face values. Full output comparison and physical report prints remain pending. |
| Acceptance and rollout | Full regular-screen rehearsal and shop sign-off remain pending. | Test two billing sessions and one office session. Verify office-host setup, trusted HTTPS, staff permissions, encrypted recovery, and daily reconciliation on the shop computers. |

## Independent work

- Keep Purchase Invoice automatic barcodes in the current `PI-000001` sequence pending client review. Confirm whether they want item-code prefixes, one barcode per piece, and how staff record individual weights when receiving several pieces on one purchase line. Keep existing labels and the approved pair workflow until that decision is made.

- At the end of development, make the Dashboard functional using verified shared SQLite records. Reconcile each displayed figure against its source report and confirm date filters and staff permissions before rollout.

- Audit each sidebar entry for shared data, permissions, save, reopening, search, print, and cross-session visibility where applicable.
- Continue connecting screens with an established layout and a known SQLite source.
- Record demonstrated discrepancies with expected and actual values for approval before altering a layout or calculation.
