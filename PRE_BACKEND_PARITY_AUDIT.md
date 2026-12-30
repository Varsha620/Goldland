# Goldland pre-backend parity baseline

The main application reference is Git commit `375c3dc`. The first shared SQLite commit, `2517e4a`, names it as its direct parent. The staff testing branch is a separate variant with its own navigation and demo behavior. The reference for this audit is the main application, which is available at `http://localhost:4184` from an unmodified Git archive. The current laptop pilot is on `http://localhost:4183`. They use separate storage.

## Confirmed differences

| Area | Original main application | Shared pilot |
| --- | --- | --- |
| Top bar | Displays the rate strip and Rate Update with its original dialog. | Replaces both with Pilot tools. Rate setup is reached through the separate tools page. |
| Navigation and screen behavior | The normal page router runs existing screen handlers. | Some routes are wrapped in an inert container with a preview message. See the [sidebar audit](SIDEBAR_SQLITE_AUDIT.md) for known workflows. |
| Sales Invoice and F6 | Sales, Exchange and Return rows participate in the bill. Coupon, order advance, additions, rate differences, round-off and related fields feed the original bill calculation. | F6 can create a linked return from the invoice screen. The backend requires the return to be its own document and the save handler rejects several original adjustment fields. The visible layout can therefore accept a field that shared Save rejects. |
| Header and document storage | The original screens capture and reopen their own document models, including entry and reference numbers. | The shared Sales Invoice adapter builds a reduced request and reconstructs entry and bill number from its internal ID. Compare every header value on save and reopen as part of parity testing. |
| Save, shortcuts and customer copy | Save clears entry fields. The original print handler opens the existing customer-copy preview. | The reset was restored in the last pass. The shared Print handler still opens a server-generated page through a different interaction. Saved figure stability passed, while print presentation and shortcut parity need comparison with the reference. |
| Purchase and Stock | Purchase Invoice has the original toolbar. Stock Register has its original controls. | Shared Purchase Invoice adds a New button. Shared Stock Register adds barcode search and history outside the original route markup. |

## Calculation comparison

### Sales Invoice restoration progress

The existing Return (F6) tab now stays on the current invoice and keeps its sale rows. In shared mode the existing Item Name field accepts a returned barcode and autofills the original sold row. SQLite posts sales, exchange and return movements together, and restores all three on reversal. The original customer-copy modal opens from Print. The runtime suite exercises the F6 transition, mixed Save and reopened preview. The SQLite test covers a ₹2,000 sale, ₹200 exchange and ₹1,000 return for an ₹800 invoice, with ₹500 paid and ₹300 due. It verifies a single posting on retry and identical print output after restart.

Shared Save now stores the original coupon amount, signed round-off, and editable sale-line pricing. A saved invoice opened through Edit can be saved as a replacement under the same displayed bill number. SQLite reverses and replaces the stock and ledger postings in one transaction. The prior version remains in the audit history. A failed replacement rolls back, and stale edits or later linked returns can block replacement. The existing Discount account receives coupon discounts and the signed rounding difference posts separately to Round Off.

The tested bill repriced from ₹1,225.00 to ₹1,325.00, with ₹50 coupon, ₹25 flat discount, −₹0.25 round-off and ₹1,000 paid. The revised balance of ₹324.75 persisted through SQLite restart and print. The original screen has a coupon readout and a remove action. No coupon-entry action was found on the original Sales Invoice screen. Linked return rows still resolve to one original invoice and use its saved barcode quantities and prices. Physical print comparison with the original remains pending.

Shared Save now carries the original order advance, addition, rate difference, diamond amount, KFC/GST amount and ledger balance fields through SQLite. The signed rate difference and carried balance keep their original placement in the formula. The carried ledger balance affects the figure shown due without creating a second ledger posting for the existing balance. The adjustment entries use Customer Advances, Sales Additions, Sales Rate Difference, Diamond Sales and Output Tax. The laptop sample `DEMO-ADJ-01` saved and retried once, reopened from the office account, and printed ₹1,825.00 total, ₹800.00 received and ₹1,040.00 due with a balanced journal.

The existing SalesORD (F5) readout now has a linked selection action. After choosing the invoice customer, F5 lists that customer's unredeemed office-registered order balances. The invoice uses the registered amount and records the source ID with stock and ledger entries in the same SQLite transaction. A second invoice cannot claim the same balance. A retry returns the existing invoice, and reversal releases the advance. An existing document revision can carry the same link forward atomically.

The office registration endpoint `POST /api/pilot/order-advances` remains available for verified, already-recorded balances. Newly saved Sales Orders, Additional Order Advances, and Order Advance Refunds now share SQLite with F5 directly. F5 uses base cash plus base card plus additional advances less refunds. The office screens post the associated cash, card or selected bank movement against Customer Advances. Order edits and movement reversals guard against negative or already-redeemed balances. Existing browser-local orders require a verified transfer before appearing in shared records.

The laptop demo order `DEMO-SO-03` for Advance Demo Customer reconciled ₹300 base advance plus ₹120 received less ₹70 refunded to ₹350 available. Redemption produced a ₹1,650 invoice from ₹2,000 tagged stock. The print copy was checked, a refund after redemption was rejected, and a rehearsal reversal left the ₹350 order balance and `TRAINING-SO-03` available to use from the browser.

The original checkout's full `npm test` suite passed. A direct comparison of the original and current `billFinancials` functions also passed for the same test record. The inputs were ₹2,000 sales, ₹200 exchange, ₹500 return, ₹100 order advance, ₹25 coupon, ₹75 flat discount, ₹20 addition, ₹5 rate difference, ₹20 ledger balance, −₹5 round-off and a ₹300 cash plus ₹500 card payment. Both calculators produced ₹1,125 invoice total, ₹800 paid and ₹340 due. The current shared posting flow rejects this combination. This comparison verifies one calculation and demonstrates why passing calculation tests alone does not establish application parity.

The separate [differences log](UI_CALCULATION_REGRESSION_DIFFERENCES.md) still records the ₹100 discounted-return question. This audit did not change that rule or the application code.

## Criteria for restoring parity

Use the reference screens and their actual interactions as the acceptance tests. Start with a complete Sales Invoice round trip, including original header fields, tab and keyboard behavior, combined rows, adjustments, payment allocation, clearing on Save, lookup, reopen, and customer copy. Compare the pre-save, reopened and printed figures on the same inputs. Persist the original document fields through shared SQLite, with atomic stock and ledger posting, role checks and retry protection. Apply the same comparison screen by screen, including Rate Update, the existing Tools actions, and report filters and outputs. Keep deliberate shop instructions such as typed barcodes in the approval log so they remain traceable against the historical baseline.
