# Goldland Production Build Roadmap And Agent Handoff

Use this file as the master prompt/handoff for continuing the Goldland jewellery ERP project in Codex, Cursor, or any agentic IDE. The current codebase is a working browser prototype, not yet production software.

## Project Summary

### Month-long shop pilot

Use the development laptop to build and verify the pilot. The office computer is the selected shop host. Keep it on and awake during business hours, with the database on its local disk. The shop needs browser access from two to three computers, with one or two actively billing. All counters connect to the same server over the shop network, with an individual staff sign-in. Enable shop network access after authentication, role checks and encrypted connections are in place. Run the pilot alongside the shop's current records, with daily checks of invoice counts, totals and stock movements. Confirm opening stock and test a backup restore before the first shop day.

The client is in another district, so the rollout does not depend on the developer visiting the shop. Rehearse with sample data on the development laptop first, covering two staff sessions, a tagged sale, reversal and database recovery. Prepare the office-host installer or setup package and a short operator checklist. Once the rehearsal passes and the shop authorizes access, hold one remote session with a designated staff member at the office computer. Use that session to confirm installation, trusted HTTPS, connectivity from a billing computer, restart and restore. Keep the pilot on the shop network and use the current billing system during the rehearsal.

**Typed barcode workflow across screens.** When stock comes in, staff type the barcode and enter the item details. Later workflows load the current item details from the stock record when staff type that barcode. Use typed-entry wording and ordinary keyboard input. Saved stock corrections must appear wherever that barcode is looked up for a new transaction. A posted invoice or receipt keeps its original item details and weights. Verify these rules as each screen moves to the shared backend. The pilot already looks up stocked item names and weights by typed barcode. The administrator API can correct and reverse available-tag weights. The regular Stock Adjustments screen posts tagged changes and reversals to SQLite. Stock Register barcode lookup shows the movement history.

The first database slice is `core/sales-store.mjs`. It posts standard sales of whole tagged items with money stored in paise and weights in units of 0.0001 g. The server reads tag weights and configured pricing from the pilot database and runs the same calculation functions as the existing browser app. The database stores calculated lines with the invoice so reopening or reversing a sale preserves the original figures. Pilot readiness also requires backups with a verified restore and reconciliation for the workflows the shop will use.

| Pilot implementation | Status |
| --- | --- |
| Office host and shared database | Office computer selected. Build and test on the development laptop before installation at the shop. |
| Tagged-sale database | Storage module records who posted each sale. Tested rollback, restart, retries, two counters competing for one tag, and reversals that release tags while preserving the original sale, actor, timestamp and reason. |
| Tagged stock intake | The pilot supports administrator posting of opening stock and receipts with one or more tags, one reference per intake type, four-decimal weights and explicit pricing. The batch and audit record commit together, and retrying uses the same intake ID. A billing session can use the tags immediately. The regular Stock Register, Barcode Entry and whole-tag Purchase Invoice screens use the shared records. |
| Staff sign-in | Account storage, session routes and the pilot browser sign-in page are implemented for optional loopback HTTPS testing. The API uses a secure cookie, checks request origin for sign-in and logout, and shares an in-process sign-in attempt limit across accounts. The pilot page checks the server session and confirms sign-out. |
| Sales Invoice integration | The existing Sales Invoice screen posts and reopens standard whole-tag sales. Shared customer selection, flat discounts, split and partial payments, and customer-copy printing are connected. The database freezes prices and customer details at posting. Exchanges and customer returns still require shared transaction support. |
| Inventory administration | Administrator JSON opening-stock import validates before confirming and rechecks the full batch on posting. The shared rate applies to tags configured for it. Explicit-rate tags retain their own rate. Administrators can post and reopen whole-tag receipts from the existing Purchase Invoice screen with a shared supplier. Purchase Return posts whole tags from a shared invoice for the selected supplier. Stock Adjustments posts changes and removals for existing individual tags. Both preserve posted documents, audit reversals with staff and reasons, and retry without moving stock twice. |
| Work orders and custody | The shared pilot supports Sample and Polishing issue and partial return of whole tags. It reconciles issued, returned and pending count and weights by work order. Tags in custody are unavailable for sale. Smith, Jeweller, Refining, Melting, Service, other departmental workflows and the regular Work Orders screens still use the prototype. |
| Accounts | An administrator can post and reopen balanced Journal Vouchers through `/api/pilot/journal` and view shared voucher totals by account in Pilot Reconciliation. Journal amounts are stored in paise and retries keep the original voucher. The original Accounts screens, integrated sales-to-ledger posting, PDC and Schemes still use prototype data. |
| Management | All nine existing Management submenus use SQLite from the original signed-in Goldland sidebar. Administrators edit shared records. Other administrators see changes when opening the screen or refreshing shared data. A conflicting stale revision is rejected. The regular localhost demo remains browser-local. Other downstream screens need their own shared integrations. |
| Barcode Entry and Stock Register | The existing layouts are available in the shared workspace. Administrators post new whole-tag receipts at the configured shared metal rate. Administrators and billing staff can look up the current tagged stock from separate sessions. The pilot Sales form loads the same barcode data. Shared receipt edits, deletion and transfer workflows are pending. |
| Reconciliation reports | The pilot reports posted and reversed sales, receipts by payment mode, balances due and stock availability. It checks amounts against saved invoice lines and payment breakdowns, stock weights against sale and work-order records, and shows the shared manual journal balances separately. The regular report screens still use prototype data. |
| Backup and restore | Encrypted backup and fresh-file restore verified with staff accounts, posted and reversed invoices, and stock availability. Restored staff sign in again. Pending the recovery rehearsal on the office host. |
| Shop readiness | Pending opening stock rehearsal, office-host restart and recovery checks, and approval to start the parallel pilot. |

#### Two-session development laptop rehearsal on 4 December 2026

Run `npm.cmd run pilot:rehearse` to repeat the automated loopback rehearsal with a temporary SQLite database. Two independent staff sessions posted opening stock and issued two tags totalling 4.0000 g net. One tag came back and was sold for ₹2,000.00 with ₹500.00 cash and ₹750.00 card, leaving ₹750.00 due. The other tag remained pending at 2.0000 g net. An attempted mixed valid/invalid return rolled back. A separate manual journal confirmed a ₹250.00 debit and matching credit, and an unbalanced voucher was rejected. The test dropped the successful sale response, retried the same ID, stopped and reopened the server, and restored an encrypted backup to a fresh database. Reopened figures, journal balances and work-order custody agreed after restore. Old staff cookies were rejected. This rehearsal used the production route handlers with a local test HTTP transport. The interactive browser and the office-host HTTPS checks are still pending.

For local development, the optional staff API requires `GOLDLAND_PILOT_DB`, `GOLDLAND_PILOT_ORIGIN`, `GOLDLAND_TLS_CERT`, and `GOLDLAND_TLS_KEY`. Use a separate pilot database and a certificate trusted by the test machine. The default local server still serves the existing browser prototype. Both modes bind to loopback.

Run `npm.cmd run pilot:check` from the project folder for the automated pilot checks. They use temporary or in-memory SQLite test data and cover staff access, tagged intake, billing, concurrent stock claims and recovery. These checks leave the regular localhost data alone. The interactive HTTPS rehearsal is a separate acceptance check.

Pilot checklist as of 2 December 2026. Five of ten workstreams are implemented and automated-tested: staff access, tagged stock intake, standard tagged sales and reversals, encrypted recovery, and payments and printing. The five open workstreams are remaining Sales Invoice cases, purchases and inventory administration, work orders and accounts and schemes, shared reports and reconciliation, and the two-counter rehearsal and office rollout. Count each workstream once. This is a checklist count, not an estimate of effort or a shop sign-off.

The staff route tests pass. The development laptop's Avast HTTPS inspection presented its own certificate during the direct HTTPS check. Verify the certificate and browser session on the pilot host before enabling shop-network access.

The pilot API contract is `POST /api/pilot/sale-preview` with `{ barcodes }`, `POST /api/pilot/sales` with `{ id, barcodes, quote, payment }`, `GET /api/pilot/sales/{id}`, `GET /api/pilot/sales/{id}/print` and `POST /api/pilot/sales/{id}/reverse` with `{ reason }`. Payment mode amounts are integer paise and the optional reference is text. Posting rechecks availability and the quote fingerprint before committing. Administrators validate stock through `POST /api/pilot/stock-intake-preview`, post the same batch through `POST /api/pilot/stock-intakes` with `{ id, kind, reference, tags }`, and reopen through `GET /api/pilot/stock-intakes/{id}`. The shared metal rate is managed through `/api/pilot/shared-rate`. Tagged-weight corrections use `POST /api/pilot/stock-weight-corrections` and `POST /api/pilot/stock-weight-corrections/{id}/reverse`.

Opening-stock files contain a JSON array of up to 500 tags. Weights are integers in 0.0001 g units, rates and stone charges in paise, and percentages in basis points. For example:

```json
[
  {"barcode":"OPEN-01","itemName":"Ring","grossUnits":20001,"stoneUnits":2500,"sharedRate":true,"vaBasisPoints":500,"taxBasisPoints":300}
]
```

Use `ratePaise` in place of `sharedRate` for an explicitly priced tag. Load the file in the staff pilot, enter an opening-stock reference, select **Validate opening stock**, then confirm the validated batch. A duplicate or invalid tag prevents the whole posting.

#### Office host recovery rehearsal

Use existing, access-restricted folders on the office computer's NTFS volume. The tool stages the SQLite copy locally and publishes only after it has been checked. Keep the recovery key in restricted storage separate from the backup copies. Replace these example paths with the actual pilot paths:

```powershell
npm.cmd run pilot:recovery -- key "C:\GoldlandKeys\office.recovery-key"
npm.cmd run pilot:recovery -- backup "C:\GoldlandData\pilot.sqlite" "C:\GoldlandBackups\pilot-2026-12-01.glbk" "C:\GoldlandKeys\office.recovery-key"
npm.cmd run pilot:recovery -- restore "C:\GoldlandBackups\pilot-2026-12-01.glbk" "C:\GoldlandData\rehearsal.sqlite" "C:\GoldlandKeys\office.recovery-key"
```

Copy the encrypted backup to separate storage. Open the restored copy in an isolated server instance and confirm invoice counts, sampled invoice totals, reversal history, stock availability and a fresh staff sign-in. Record the date and result. For an actual recovery, stop the affected server and point `GOLDLAND_PILOT_DB` at the verified restored file. Retain the original file for reconciliation.

### Client trial target for 28 December 2026

| Dates | Delivery milestone | Evidence required |
| --- | --- | --- |
| 28 Nov–4 Dec | Establish shop acceptance cases and build the protected trial foundation | Agreed workflows, sanitized reference bills and balances, separate trial database, server-side sign-in and role checks |
| 5–11 Dec | Make daily billing and inventory persistent | Create, reopen, print and reverse sales and purchases. Verify barcode and stock movements, duplicate-save handling and concurrent updates against the database |
| 12–18 Dec | Complete remaining client workflows and reconcile results | Verify DMD, work orders, stock transfers and adjustments, accounts, PDC, schemes and reports with shop examples. Check money to the paise and weights at the required precision |
| 19–25 Dec | Rehearse with shop staff on the trial environment | Validate roles and separation from live data, reconcile invoice, stock and ledger totals, check prints and exports, and restore a backup into a fresh database |
| 26–28 Dec | Resolve release blockers and repeat sign-off checks | Staff and accountant accept the workflows and reconciliations. Access controls, recovery and the critical journeys pass on the release build |

Before sharing the trial link, verify HTTPS, server-enforced permissions, secure sessions, sign-in throttling, and audit history for material changes. Use trial accounts and sanitized data. Treat unauthorized access, lost or duplicate postings, incorrect amounts or weights, failed restores and broken agreed workflows as release blockers. Keep the client link private until those checks pass.

Goldland is a jewellery ERP/POS system intended to replace an existing desktop jewellery accounting application. The current implementation is a dependency-free browser prototype with many old-software-style screens already built.

Workspace:

```text
C:\Users\stuvs\OneDrive\Documents\Goldland
```

Run:

```powershell
npm.cmd start
```

Open:

```text
http://localhost:4173
```

Test:

```powershell
npm.cmd test
```

Prototype password:

```text
goldland2026
```

## Current Status

The prototype currently includes:

- Sales, Purchase, Stock, Work Orders, Accounts, PDC, Management, Schemes, Reports navigation.
- Many old-software-style data entry screens.
- Sales invoice, sales return, sales order, purchase invoice, purchase return, direct purchase, direct purchase return, diamond purchase, DMD sales/return, DMD stone purchase screens.
- PDC issue, request, receipt, bank submission, cheque bounce, cheque represent screens.
- Stock register, stock adjustment, opening stock, gold deposit, gold withdrawal screens.
- Work order screens for smith, jeweller, cash-for-weight, refinery, melting, sample, polishing, service/job, complimentary items.
- Account screens for cash, bank, journal, direct entry, expense, bill-wise, custom voucher.
- Master windows for customer, supplier, smith, refiner, employee, item, account, miscellaneous.
- Basic live calculations in many entry rows.
- Local prototype state and a large planned SQL schema in `src/schema.sql`.
- Smoke tests in `tests/smoke.test.mjs`.

Important limitation:

The app is currently a prototype with mostly local/in-memory style behavior. It is not yet a production database-backed ERP.

## Important Existing Files

```text
src/sections/     Application logic and screen rendering by workflow
src/styles.css    All UI styling
src/schema.sql    Planned production database schema
tests/smoke.test.mjs
server.mjs
README.md
CURSOR_AGENT_HANDOFF.md
```

## Development Rules For Future Agents

Follow these rules strictly:

- Do not rewrite the whole app unless explicitly asked.
- Prefer small, module-by-module production work.
- Keep old-software screen familiarity where the user has provided screenshots.
- Preserve existing menu names unless the user asks to rename them.
- Avoid breaking already working prototype flows.
- Run `npm.cmd run build` and `node --check dist\src\app.js` after JS edits.
- Run `npm.cmd test` after meaningful edits.
- If changing UI, inspect existing CSS patterns before adding new ones.
- Fix shared layout problems with shared classes when possible.
- Use focused screen-specific classes when a shared fix would damage other screens.
- Keep the app usable at `http://localhost:4173`.
- Treat client-facing demo work separately from production hardening.

## Final Product Requirements

### 1. Production Foundation

Required:

- Real database persistence.
- Migration/versioning system.
- Branch and financial year handling.
- User login.
- Role-based permissions.
- Audit logs for save, edit, delete, print, rate change, ledger repost.
- Backup and restore.
- Error logging.
- Production deployment plan.

Recommended production stack:

- Frontend: React + TypeScript or keep current prototype only as reference.
- Desktop shell: Tauri or Electron if Windows desktop app is required.
- Backend: .NET 8, NestJS, or another stable local API.
- Database: PostgreSQL or SQLite for single-shop local deployment.
- Backups: encrypted local backup plus optional cloud sync.

### 2. Sales Module

Required:

- Sales invoice.
- Sales return.
- Sales order.
- Additional order advance.
- Order advance refund.
- DMD return / DMD OP.
- DMD sales wholesale.
- Card/cash/UPI split payment.
- Discount handling.
- Refund handling.
- GST/cess/round-off.
- Print format.
- Search and edit old bills.
- Cancel/delete with reason and audit.
- Ledger posting.
- Stock posting.

### 3. Purchase Module

Required:

- Purchase invoice.
- Purchase return.
- Diamond purchase.
- Diamond purchase return.
- Direct purchase.
- Direct purchase return.
- DMD stone purchase.
- Supplier ledger posting.
- Stock posting.
- Tax handling.
- Search/edit/delete.
- Print/export.

### 4. Stock Module

Required:

- Stock register.
- Barcode entry.
- Opening stock account entry.
- Stock adjustments.
- Item transfer.
- Gold deposit.
- Gold withdrawal.
- HUID/BIS tracking.
- Item-wise and barcode-wise movement.
- Negative-stock rules.
- Stock ledger.
- Stock valuation.
- Gold/diamond/stone stock reports.

### 5. PDC Module

Required:

- PDC issue.
- PDC request.
- PDC receipt.
- Bank submission.
- Cheque bounce.
- Cheque represent.
- Status flow:
  - received
  - issued/requested
  - submitted
  - cleared
  - bounced
  - represented
- Party ledger connection.
- Bill-wise outstanding connection.
- PDC pending report.
- PDC print formats.

### 6. Accounts Module

Required:

- Account ledger.
- Cash receipt.
- Cash payment.
- Bank deposit.
- Bank withdrawal.
- Journal voucher.
- Direct entry.
- Expense entry.
- Bill-wise collection.
- Bill-wise payment.
- Discount credit note.
- Discount debit note.
- Custom voucher.
- Cash book.
- Bank book.
- Day book.
- Trial balance if required.
- Ledger report.
- Outstanding report.

### 7. Work Orders

Required:

- Smith work.
- Cash for weight smith.
- Jeweller work.
- Cash for weight jeweller.
- Refinery issue/return/final return.
- Melting issue/return.
- Sample issue/return.
- Polishing.
- Service/job.
- Complimentary item purchase/issue.
- Pending work reports.
- Weight reconciliation.
- Ledger posting where relevant.
- Stock posting.

### 8. Management / Masters

Required:

- Customer master.
- Supplier master.
- Smith master.
- Refiner master.
- Employee master.
- Item category.
- Miscellaneous.
- Item creation.
- Account creation.
- Import/export of masters.
- Duplicate prevention.
- Search/filter.

### 9. Reports

Minimum reports:

- Day summary.
- Sales report.
- Purchase report.
- Sales return report.
- Purchase return report.
- Stock report.
- Barcode/HUID stock report.
- Party ledger.
- Staff sales report.
- GST report.
- Outstanding report.
- PDC pending report.
- Cash book.
- Bank book.
- Work order pending report.
- Smith/jeweller/refinery balance reports.
- Scheme report.
- Audit report.

### 10. Printing And Export

Required:

- Sales invoice print.
- Purchase print.
- PDC receipt print.
- Ledger print.
- Stock report print.
- PDF export.
- Excel export.
- Browser print support at minimum.
- Thermal/normal printer support if client requires it.

### 11. Data Import

Required before go-live:

- Customer master import.
- Supplier/smith/refiner import.
- Employee import.
- Item master import.
- Account master import.
- Opening stock import.
- Opening ledger balance import.
- Pending PDC import.
- Scheme member import if used.
- Old bill history import if required.

## Recommended Build Phases

### Phase 0: Demo Stabilization

Goal:

Make the current prototype presentable to client.

Tasks:

- Fix visible layout overlap issues.
- Prepare realistic demo data.
- Hide or label unfinished flows.
- Confirm main menu/submenu structure.
- Prepare demo script.

Time estimate:

```text
2-5 days
```

### Phase 1: Production Architecture Decision

Goal:

Decide how this becomes real software.

Tasks:

- Choose final stack.
- Decide local desktop vs browser app.
- Decide database.
- Create persistence layer.
- Add migration system.
- Add logging and backup plan.

Time estimate:

```text
1-2 weeks
```

### Phase 2: Daily Billing MVP

Goal:

Make the first shop-usable version.

Priority modules:

- Sales invoice.
- Customer master.
- Item master.
- Rate update.
- Stock posting.
- Ledger posting.
- Invoice print.
- Basic sales report.

Time estimate:

```text
4-8 weeks
```

### Phase 3: Purchase And Stock MVP

Goal:

Make purchase and stock reliable.

Tasks:

- Purchase invoice.
- Purchase return.
- Direct purchase.
- Opening stock.
- Stock adjustments.
- Stock register.
- Stock ledger.
- Supplier ledger.

Time estimate:

```text
4-6 weeks
```

### Phase 4: Accounts And PDC

Goal:

Make accountant workflows usable.

Tasks:

- Cash/bank/journal.
- Bill-wise collection/payment.
- Custom voucher.
- Party ledger.
- PDC full lifecycle.
- Outstanding reports.

Time estimate:

```text
4-8 weeks
```

### Phase 5: Jewellery Workflows

Goal:

Complete jewellery-specific operations.

Tasks:

- Smith.
- Jeweller.
- Refinery.
- Melting.
- Sample.
- Polishing.
- Service/job.
- Diamond/DMD workflows.
- Gold deposit/withdrawal.

Time estimate:

```text
6-12 weeks
```

### Phase 6: Reports, Import, Hardening

Goal:

Prepare for go-live.

Tasks:

- All required reports.
- Print/export polish.
- Old data import.
- Permissions.
- Audit.
- Backup/restore.
- Performance.
- User acceptance testing.
- Bug fixing.

Time estimate:

```text
4-8 weeks
```

## Overall Time Estimate

For one developer:

```text
Client-demo prototype polish: 2-5 days
First daily-use MVP: 6-10 weeks
Solid shop-ready version: 3-5 months
Full old-software replacement: 6-12 months
```

Timeline depends heavily on:

- Number of final reports.
- Accuracy needed in accounting.
- Old data import complexity.
- Print format requirements.
- Number of client feedback cycles.
- Whether production architecture is a rewrite or incremental hardening.

## Suggested Client Communication

Use this wording:

```text
This is a working prototype to confirm screen structure, workflows, and module priority.
It is not yet the final production system.
After your feedback, we will convert it module by module into a database-backed production application.
The first daily-use version should focus on sales, purchase, stock, accounts, and printing.
```

Do not promise:

```text
Everything is almost finished.
All old software features are complete.
Reports are ready.
Production deployment is ready.
```

Better wording:

```text
This module is at prototype level.
This screen is ready for layout and workflow review.
This workflow needs production persistence and accounting posting next.
```

## Exact Next Agent Prompt

Use this prompt to continue safely:

```text
You are continuing the Goldland jewellery ERP project in C:\Users\stuvs\OneDrive\Documents\Goldland.
Read PRODUCTION_BUILD_ROADMAP.md, README.md, the relevant files under src/sections/, src/styles.css, src/schema.sql, and tests/smoke.test.mjs.

Do not rewrite the whole app.
Work module by module.
Preserve existing screen names and old-software familiarity.
Run npm.cmd run build, node --check dist\src\app.js, and npm.cmd test after meaningful edits.

Current goal:
[REPLACE THIS WITH THE MODULE TASK]

Before editing, inspect existing patterns for this module.
After editing, summarize changed files and verification.
```

## Recommended Next Tasks

Recommended order from here:

1. Finish client-demo polish and remove obvious layout issues.
2. Prepare sample demo data.
3. Decide production stack.
4. Implement real persistence for Sales Invoice first.
5. Add customer/item master database save/load.
6. Add stock posting for Sales Invoice.
7. Add ledger posting for Sales Invoice.
8. Add invoice print format.
9. Expand to Purchase Invoice.
10. Expand to Accounts/PDC/Stock/Work Orders.

## Production Acceptance Checklist

Before calling this final:

- All core transactions save to database.
- All core transactions can be searched and reloaded.
- Edit/delete/cancel are audited.
- Stock posting is correct.
- Ledger posting is correct.
- Reports match accountant expectations.
- Print formats approved by client.
- User roles tested.
- Backup/restore tested.
- Old data imported or opening balances entered.
- Client has tested real scenarios.
- App can run on client machine without developer assistance.

