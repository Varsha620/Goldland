# Goldland demo walkthrough

Goldland connects the office and two billing counters to a shared SQLite database. This walkthrough follows one training item from a revised Purchase Invoice through billing and a second counter’s attempt to sell the same barcode.

## 1. Office revises the purchase

Open **Purchase → Purchase Invoice → Edit** and find `DEMO-PUR-01`. The office corrected the gross weight from **2.0000 g to 3.0000 g**. Save kept the displayed invoice number and posted the stock and supplier changes together. Reopen and print the invoice to show the revised figures.

| Purchase figures | Original | Revised |
| --- | ---: | ---: |
| Invoice total | ₹1,834.75 | ₹2,864.75 |
| Payment | ₹500.00 | ₹500.00 |
| Supplier balance | ₹1,334.75 | ₹2,364.75 |

## 2. Billing 1 posts the sale

At the counter, open **Sales → Sales Invoice** and type `PI-DEMO-REVISION-01` to load the item. The sale used **₹500 cash and ₹500 card**. Reopen `DEMO-SALE-SUBMIT-01` to show **₹14,163 total, ₹1,000 received, and ₹13,163 due**. A retry returned the same saved invoice. [Laptop sample customer copy](http://localhost:4183/api/pilot/sales/submission-walkthrough-sale-01/print)

## 3. The office and Billing 2 see the same stock

The office Stock Register went from **1 piece available to 0, Sold Out**. Billing 2 had prepared the same item before Billing 1 saved. Its later submission was rejected with “Barcode PI-DEMO-REVISION-01 is unavailable.” Only one sale posted.

## Replay for a recording

Use a fresh training purchase, revise it before its stock is used, and copy the replacement barcode from **Stock Register**. Preview that barcode independently at both counters, save at Billing 1, then submit from Billing 2 and refresh the office register. The completed sample above is available to reopen and review. A fresh barcode is required to replay a successful sale.
