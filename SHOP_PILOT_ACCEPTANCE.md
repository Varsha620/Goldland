# Three-computer shop pilot acceptance

Run this checklist on the actual shop network with the office host and both billing computers online. Use the [runbook](SHOP_PILOT_RUNBOOK.md), a rehearsal database and sample data. Record Pass or Fail with evidence for each row. The [automated rehearsal](MULTI_COUNTER_REHEARSAL.md) provides a baseline for posting and recovery.

| Check | Operator and action | Pass condition | Result / evidence |
| --- | --- | --- | --- |
| Trusted connection | On Office, Billing 1 and Billing 2, open the same HTTPS URL in Edge or Chrome. | Valid certificate for the hostname, no warning, regular workspace opens. | Pending |
| Staff access | Sign in separately on all three PCs. Office opens stock intake and Accounts. Each billing user opens Sales Invoice and Stock Register and tries to open office-only functions. Sign out on one counter. | Correct permissions, and signing out on one PC leaves the other sessions working. | Pending |
| Opening stock and typed lookup | Office validates and posts the sample file, then repeats validation. Each counter types one barcode into Sales Invoice. | Duplicate import rejected and both counters see correct item, pieces and weights. | Pending |
| Simultaneous billing | Both counters post different barcodes together. Use a split payment on one invoice. | Two unique invoices and one stock movement per sale. Office sees both payments and invoices. | Pending |
| Same barcode conflict | Prepare the same available test barcode at both counters, then submit both sales. | Exactly one invoice posts and the other counter gets a clear conflict. | Pending |
| Connection drop and retry | Interrupt one counter's LAN connection during a test sale. Reconnect, check the stock and invoice from the office, and use the counter's existing retry or recovery action. | Exactly one completed posting for the intended sale. The office and counter agree on the invoice, payment and stock. | Pending |
| Reopen and print | Reopen a saved sale from the other counter and print the customer copy. Print a label from the office if labels are in pilot scope. | Figures match the posted sale and the output fits the approved paper or label format. | Pending |
| Office restart | Reboot the office PC and check from all three computers. | The scheduled host starts, HTTPS works, and saved records are visible. | Pending |
| Encrypted backup and restore | Back up the rehearsal database and restore to a new path. Validate against the original ledger, payment totals, invoices and stock. Sign in again on all three computers. | Data and printed figures reconcile and pre-restore sessions are invalid. | Pending |
| Live opening and approval | Switch to a fresh pilot database, provision staff, import approved opening stock, and reconcile and back it up. | Shop lead approves opening balances and enabled workflows. All trial-critical rows above pass. | Pending |

Record date, release ID, host name, operator initials, invoice and batch references, evidence location, and any exception owner. Keep out-of-scope workflows and the discounted-return question in the [client gaps log](PILOT_GAPS_AND_QUESTIONS.md) and [regression differences log](UI_CALCULATION_REGRESSION_DIFFERENCES.md). Resolve the ₹100 refund difference with the client before using that discounted full-return workflow with real customers.
