# Goldland regression differences and approval log

| Item | Reference or expected result | Observed result | Status |
| --- | --- | --- | --- |
| Barcode Printing input prompt | Repository capture says “Scan barcode and press Enter.” | Current template says “Type barcode and press Enter.” | Matches the prior instruction to use typed barcodes. Recorded for traceability. [Capture](artifacts/barcode-printing-layout.png) · [Template](src/sections/barcode/list-and-edit.js#L87) |
| Full return of a discounted sale | The fixture posts a 100.00 discount and takes 1,960.00 in cash. An approved bill and refund voucher for this case are needed to establish the expected refund. | Current fixture and print show 2,060.00 refund due, 100.00 above cash received, with 60.00 printed tax. | Confirm the approved refund and discount treatment before any change. [Fixture](tests/pilot-rehearsal.test.mjs#L440) |
| Sales Invoice after Save | The previous screen saves, clears the entry, and presents a fresh bill. | Shared Save now opens a fresh entry and keeps the posted bill available for reopening or printing. | Restored and covered by the shared runtime suite. [Shared handler](src/sections/core/shared-workspace.js) |
| Sales Invoice toolbar actions | The previous screen provides Notes, Settings, Repost and customer shortcuts. | Shared Notes and Settings save invoice details, Repost records a timestamp, and customer shortcuts use the shared customer master. | Sales Invoice actions restored. Broader toolbar check across other screens remains pending. [Shared handler](src/sections/core/shared-workspace.js) |
| Sales Invoice Return (F6) | The Return tab is available from under the bill. | F6 and the Return tab open the original-invoice picker and load the linked return under Sales Invoice. The current shared posting path handles a linked return as its own document. | Covered by the shared runtime suite. Combined sale and return in one submission is still outside the shared flow. |

## Evidence still needed for sign-off

- Approved screen captures and customer-facing print samples by menu and submenu. The repository captures cover selected screens and have no recorded approval provenance. Current pixel layout, page breaks, label alignment and physical print scaling remain unverified.
- Approved shop invoices, discounted and exchange returns, stock movement samples, job records, ledgers, cheque and scheme statements, and report outputs. The automated test values cannot establish the shop’s intended figures on their own.
- Financial statement references for a closed period, including approved account mappings and stock valuation. Remaining preview paths, placeholder reports and per-route coverage are tracked in the [sidebar audit](SIDEBAR_SQLITE_AUDIT.md) and [pilot gaps log](PILOT_GAPS_AND_QUESTIONS.md).

No application change was made in response to these findings.
