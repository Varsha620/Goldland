import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPilotSalesRoutes } from "../core/pilot-sales-http.mjs";
import { openSalesStore } from "../core/sales-store.mjs";
import { openStaffAuth } from "../core/staff-auth.mjs";
import { openMasterStore } from "../core/master-store.mjs";

test("pilot routes post a server-priced sale, enforce staff permissions and audit reversal", async () => {
  const folder = mkdtempSync(join(tmpdir(), "goldland-order-route-"));
  const dbPath = join(folder, "sales.sqlite");
  const auth = openStaffAuth(dbPath);
  const sales = openSalesStore(dbPath);
  const masters = openMasterStore(dbPath);
  const origin = "https://127.0.0.1:4173";
  const routes = createPilotSalesRoutes({ auth, sales, origin });
  async function request(path, { token, body, source = origin } = {}) {
    const bytes = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = Readable.from(bytes ? [bytes] : []);
    req.method = bytes ? "POST" : "GET";
    req.headers = { origin: source };
    if (token) req.headers.cookie = `__Host-goldland-session=${token}`;
    if (bytes) {
      req.headers["content-type"] = "application/json";
      req.headers["content-length"] = String(bytes.length);
    }
    const response = {};
    req.url = path;
    const handled = await routes(req, {
      setHeader() {},
      writeHead(status) { response.status = status; },
      end(value) { response.body = value.startsWith("<!doctype") ? value : JSON.parse(value); }
    }, new URL(path, origin).pathname);
    assert.equal(handled, true);
    return response;
  }
  try {
    const password = "staff pilot test passphrase";
    await auth.createAccount({ username: "counter1", password, role: "billing" });
    await auth.createAccount({ username: "manager", password, role: "admin" });
    const billing = await auth.signIn({ username: "counter1", password });
    const admin = await auth.signIn({ username: "manager", password });
    const tag = {
      barcode: "TAG-A", itemName: "Gold ring", grossUnits: 20001, stoneUnits: 2500,
      sharedRate: true, vaBasisPoints: 500, stoneChargePaise: 2500, taxBasisPoints: 300
    };
    const ratePath = "/api/pilot/shared-rate";
    assert.equal((await request(ratePath, { token: billing, body: { ratePaise: 100000 } })).status, 403);
    assert.equal((await request(ratePath, { token: admin, body: { ratePaise: 100000 } })).status, 200);
    assert.deepEqual((await request(ratePath, { token: billing })).body, { rate: { ratePaise: 100000 } });
    const intakePath = "/api/pilot/stock-intakes";
    const intake = { id: "stock-1", kind: "opening", reference: "Opening count 1", tags: [tag] };
    assert.equal((await request(intakePath, { token: billing, body: intake })).status, 403);
    const intakePreview = "/api/pilot/stock-intake-preview";
    assert.equal((await request(intakePreview, { token: admin, body: { ...intake, tags: [tag, tag] } })).status, 400);
    assert.deepEqual((await request(intakePreview, { token: admin, body: intake })).body, { preview: { count: 1 } });
    assert.equal(sales.getTag("TAG-A"), null);
    const received = await request(intakePath, { token: admin, body: intake });
    assert.equal(received.status, 200);
    assert.equal(received.body.intake.postedBy, "manager");
    assert.deepEqual(await request(intakePath, { token: admin, body: intake }), received);
    assert.deepEqual(await request(`${intakePath}/stock-1`, { token: admin }), received);
    assert.equal((await request(intakePath, {
      token: admin,
      body: { id: "stock-2", kind: "receipt", reference: "Receipt 1", tags: [{ ...tag, barcode: "TAG-B" }, tag] }
    })).status, 409);
    assert.equal(sales.getTag("TAG-B"), null);
    assert.equal(sales.getStockIntake("stock-2"), null);
    const path = "/api/pilot/sales";
    const barcodes = ["tag-a"];
    assert.equal((await request("/api/pilot/sale-preview", { body: { barcodes } })).status, 401);
    const previewed = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes } });
    assert.equal(previewed.status, 200);
    assert.equal(previewed.body.preview.totalPaise, 191800);
    assert.equal(previewed.body.preview.lines[0].itemName, "Gold ring");
    assert.equal(sales.getTag("tag-a").available, true);
    const invoice = { id: "invoice-1", barcodes, quote: previewed.body.preview.quote,
      payment: { cash: 50025, card: 20000, reference: "<PAY-1>" } };
    const savedPath = `${path}/${invoice.id}`;
    assert.equal((await request(path, { body: invoice })).status, 401);
    assert.equal((await request(savedPath, { token: billing })).status, 404);
    assert.equal((await request(path, { token: billing, body: invoice, source: "https://unrelated.test" })).status, 403);
    assert.equal((await request(path, { token: billing, body: { ...invoice, totalPaise: 1 } })).status, 400);
    assert.equal((await request(path, { token: billing, body: { ...invoice, quote: "0".repeat(64) } })).status, 409);
    assert.equal(sales.getTag("tag-a").available, true);

    const posted = await request(path, { token: billing, body: invoice });
    assert.equal(posted.status, 200);
    assert.equal(posted.body.sale.totalPaise, 191800);
    assert.equal(posted.body.sale.lines[0].makingCharge, 87.51);
    assert.deepEqual(posted.body.sale.lines, previewed.body.preview.lines);
    assert.equal(posted.body.sale.postedBy, "counter1");
    assert.equal(posted.body.sale.payment.receivedPaise, 70025);
    assert.equal(posted.body.sale.payment.balancePaise, 121775);
    assert.equal(posted.body.sale.payment.refundPaise, 0);
    assert.equal((await request(`${savedPath}/print`)).status, 401);
    const printed = await request(`${savedPath}/print`, { token: billing });
    assert.equal(printed.status, 200);
    assert.match(printed.body, /id="printableInvoice"/);
    assert.match(printed.body, /₹1,918\.00/);
    assert.match(printed.body, /₹700\.25/);
    assert.match(printed.body, /₹1,217\.75/);
    assert.match(printed.body, /&lt;PAY-1&gt;/);
    assert.equal((await request(ratePath, { token: admin, body: { ratePaise: 120000 } })).status, 200);
    assert.deepEqual(await request(`${savedPath}/print`, { token: admin }), printed);
    assert.deepEqual(await request(intakePath, { token: admin, body: intake }), received);
    assert.deepEqual(await request(savedPath, { token: admin }), posted);
    assert.deepEqual(await request(path, { token: billing, body: invoice }), posted);
    assert.equal((await request(path, { token: billing, body: { ...invoice, payment: { cash: 1 } } })).status, 409);
    assert.equal((await request(path, { token: billing, body: { ...invoice, id: "invoice-2" } })).status, 409);
    assert.equal(sales.getTag("tag-a").available, false);

    const toolbarPath = `${savedPath}/toolbar`;
    assert.equal((await request(toolbarPath, { token: billing, body: { notes: "Sample note" }, source: "https://unrelated.test" })).status, 403);
    const noted = await request(toolbarPath, { token: billing, body: { notes: "Sample note" } });
    assert.equal(noted.status, 200);
    assert.equal(noted.body.sale.notes, "Sample note");
    assert.deepEqual(noted.body.sale.payment, posted.body.sale.payment);
    const settings = await request(toolbarPath, { token: admin, body: { paymentMode: "Bank" } });
    assert.equal(settings.body.sale.paymentMode, "Bank");
    const repost = await request(toolbarPath, { token: billing, body: { repost: true } });
    assert.ok(repost.body.sale.repostedAt);
    assert.deepEqual(await request(`${savedPath}/print`, { token: admin }), printed);
    assert.equal(sales.getTag("tag-a").available, false);

    const reversePath = `${savedPath}/reverse`;
    const reversal = { reason: "Duplicate entry" };
    assert.equal((await request(reversePath, { token: billing, body: reversal })).status, 403);
    assert.equal(sales.getTag("tag-a").available, false);
    const reversed = await request(reversePath, { token: admin, body: reversal });
    assert.equal(reversed.status, 200);
    assert.equal(reversed.body.sale.reversal.reversedBy, "manager");
    assert.equal(reversed.body.sale.reversal.reason, reversal.reason);
    assert.deepEqual(reversed.body.sale.lines, posted.body.sale.lines);
    assert.equal(sales.getTag("tag-a").available, true);
    assert.equal((await request(path, { token: billing, body: { ...invoice, id: "invoice-3" } })).status, 409);
    const latest = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes } });
    assert.equal(latest.body.preview.lines[0].rate, 1200);
    const corrections = "/api/pilot/stock-weight-corrections";
    const correction = { id: "correction-1", barcode: "tag-a", reason: "Reweighed",
      expectedGrossUnits: 20001, expectedStoneUnits: 2500, grossUnits: 21002, stoneUnits: 2500 };
    assert.equal((await request(corrections, { token: billing, body: correction })).status, 403);
    const corrected = await request(corrections, { token: admin, body: correction });
    assert.equal(corrected.status, 200);
    assert.deepEqual(await request(corrections, { token: admin, body: correction }), corrected);
    const refreshed = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes } });
    assert.equal(refreshed.body.preview.lines[0].gross, 2.1002);
    assert.equal(sales.getStockIntake("stock-1").tags[0].grossUnits, 20001);
    assert.equal(sales.getSale(invoice.id).lines[0].gross, 2.0001);
    const correctedReverse = `${corrections}/correction-1/reverse`;
    const undone = await request(correctedReverse, { token: admin, body: { reason: "Scale correction" } });
    assert.equal(undone.status, 200);
    assert.equal(sales.getTag("TAG-A").grossUnits, 20001);
    assert.deepEqual(await request(correctedReverse, { token: admin, body: { reason: "Scale correction" } }), undone);
    const binding = { id: "revision-source", barcodes, pricingEdits: { "TAG-A": { rate: 1250, discount: 20 } },
      couponPaise: 3000, roundOffPaise: -25, header: { billNo: "EDITOR-1" } };
    const bindingPreview = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes, pricingEdits: binding.pricingEdits } });
    assert.equal(bindingPreview.status, 200);
    const original = await request(path, { token: billing, body: { ...binding, quote: bindingPreview.body.preview.quote } });
    assert.equal(original.status, 200);
    const snapshot = masters.read();
    snapshot.data.parties.push({ id: "C-ORDER", customerCode: "C-ORDER", type: "Customer", name: "Advance Customer" });
    snapshot.data.parties.push({ id: "SUP-PARITY", customerCode: "SUP-PARITY", type: "Supplier", name: "Purchase Supplier", address: "Sample address" });
    masters.save({ ...snapshot, actor: "manager" });
    const regularPurchase = { id: "purchase-parity-01", supplierId: "SUP-PARITY", reference: "REF-724",
      header: { entryNo: "724", refNo: "REF-724", date: "2026-12-22", time: "11:45", paymentMode: "Credit", itemCategory: "B2B", bankAccount: "", preparedBy: "Office" },
      lines: [{ barcode: "PI-PARITY-01", item: "OG", itemName: "Old gold", qty: 1, gross: 2, stone: 0.25, rate: 1000, taxPct: 3 }],
      amounts: { addition: 50, discount: 20, cess: 5, tdsTcs: -3, roundOff: -0.25, cashPayment: 500 } };
    const purchasePath = "/api/pilot/purchases";
    const purchaseSaved = await request(purchasePath, { token: admin, body: regularPurchase });
    assert.equal(purchaseSaved.status, 200);
    assert.equal(purchaseSaved.body.purchase.financials.invoiceTotal, 1834.75);
    assert.equal(purchaseSaved.body.purchase.financials.accountBalance, 1334.75);
    assert.equal(purchaseSaved.body.purchase.financials.gstVat, 52.5);
    assert.deepEqual(purchaseSaved.body.purchase.header, regularPurchase.header);
    assert.deepEqual(await request(purchasePath, { token: admin, body: regularPurchase }), purchaseSaved);
    assert.deepEqual(await request(`${purchasePath}/${regularPurchase.id}`, { token: admin }), purchaseSaved);
    assert.deepEqual((await request(`${purchasePath}?kind=regular`, { token: admin })).body.purchases, [purchaseSaved.body.purchase]);
    assert.equal(sales.getTag("PI-PARITY-01").available, true);
    const revisedPurchase = { ...regularPurchase, id: "purchase-parity-02",
      lines: [{ ...regularPurchase.lines[0], barcode: "PI-PARITY-02", gross: 3 }] };
    const replacePath = `${purchasePath}/${regularPurchase.id}/replace`;
    assert.equal((await request(replacePath, { token: admin, body: { ...revisedPurchase, lines: regularPurchase.lines } })).status, 409);
    assert.equal(sales.getTag("PI-PARITY-01").available, true);
    const revised = await request(replacePath, { token: admin, body: revisedPurchase });
    assert.equal(revised.status, 200);
    assert.equal(revised.body.purchase.financials.accountBalance, 2364.75);
    assert.equal(sales.getTag("PI-PARITY-01").available, false);
    assert.equal(sales.getTag("PI-PARITY-02").grossUnits, 30000);
    assert.deepEqual(await request(replacePath, { token: admin, body: revisedPurchase }), revised);
    const ledger = (await request("/api/pilot/account-ledger", { token: admin })).body.rows;
    assert.equal(ledger.filter(row => row.account === "Purchase Supplier")
      .reduce((sum, row) => sum + row.creditPaise - row.debitPaise, 0), 236475);
    const advancePath = "/api/pilot/order-advances";
    const availablePath = `${advancePath}?customerId=C-ORDER`;
    const credit = { id: "order-1", reference: "ORDER-001", customerId: "C-ORDER", amountPaise: 10000 };
    assert.equal((await request(advancePath, { token: billing, body: credit })).status, 403);
    assert.equal((await request(advancePath, { token: admin, body: credit })).status, 200);
    assert.equal((await request(advancePath, { token: admin, body: { ...credit, id: "different-id" } })).status, 409);
    assert.deepEqual((await request(availablePath, { token: billing })).body.advances, [{ id: credit.id, reference: credit.reference, amountPaise: 10000 }]);
    const edit = { ...binding, id: "revision-result", roundOffPaise: 50, customerId: credit.customerId, orderAdvanceId: credit.id,
      adjustmentsPaise: { salesOrder: 10000, addition: 2000, rateDifference: -500, dmdAmount: 700, kfcGstAmount: 300, ledgerBalance: 2000 } };
    const editPath = `${path}/${binding.id}/replace`;
    assert.equal((await request(editPath, { token: billing, body: { ...edit, orderAdvanceId: undefined } })).status, 409);
    const savedEdit = await request(editPath, { token: billing, body: edit });
    assert.equal(savedEdit.status, 200);
    assert.deepEqual(savedEdit.body.sale.adjustmentsPaise, edit.adjustmentsPaise);
    assert.deepEqual(savedEdit.body.sale.orderAdvance, credit);
    assert.equal(savedEdit.body.sale.totalPaise, original.body.sale.totalPaise - 7500);
    assert.equal(savedEdit.body.sale.payment.balancePaise, original.body.sale.payment.balancePaise - 5425);
    assert.deepEqual(await request(editPath, { token: billing, body: edit }), savedEdit);
    assert.deepEqual(await request(`${path}/${edit.id}`, { token: admin }), savedEdit);
    assert.match((await request(`${path}/${edit.id}/print`, { token: admin })).body, /EDITOR-1/);
    const reconciliationPath = "/api/pilot/reconciliation";
    assert.equal((await request(reconciliationPath, { token: billing })).status, 403);
    const reconciliation = (await request(reconciliationPath, { token: admin })).body.reconciliation;
    assert.deepEqual(reconciliation.exceptions, []);
    assert.deepEqual(reconciliation.sales, { posted: 1, reversed: 2, invoicedPaise: savedEdit.body.sale.totalPaise,
      receivedPaise: 0, duePaise: savedEdit.body.sale.payment.balancePaise, refundDuePaise: 0 });
    assert.deepEqual(reconciliation.purchases, { posted: 1, reversed: 1, invoicedPaise: 286475,
      paidPaise: 50000, balancePaise: 236475 });
    assert.equal(reconciliation.stock.soldTags, 1);
    assert.equal(reconciliation.journalBalances.find(({ account }) => account === "Purchase Supplier").balancePaise, -236475);
    const testPrintPath = "/api/pilot/test-print";
    assert.equal((await request(testPrintPath)).status, 401);
    assert.equal((await request(testPrintPath, { token: billing })).status, 403);
    assert.equal((await request(testPrintPath, { token: admin, body: {} })).status, 405);
    const testCopy = await request(testPrintPath, { token: admin });
    assert.equal(testCopy.status, 200);
    assert.match(testCopy.body, /id="printableInvoice"/);
    assert.match(testCopy.body, /TEST PRINT/);
    assert.match(testCopy.body, /₹1,030\.00/);
    assert.match(testCopy.body, /href="\/src\/styles.css"/);
    assert.match(testCopy.body, /src="\/pilot\/print.js"/);
    assert.deepEqual((await request(reconciliationPath, { token: admin })).body.reconciliation, reconciliation);
    const transferPath = "/api/pilot/stock-documents/item-transfer";
    const transfer = { id: "integrity-transfer", header: { entryNo: "T1", date: "2026-12-22", time: "12:00",
      salesman: "Manager", stockLocation: "Showcase", remark: "Integrity fixture" },
      lines: [{ barcode: "PI-PARITY-02", mode: "OUT", qty: 1, gross: 3, stone: 0.25 }] };
    assert.equal((await request(transferPath, { token: admin, body: transfer })).status, 200);
    const operationsPath = "/api/pilot/report-sources/operations?history=1";
    assert.equal((await request(operationsPath, { token: billing })).status, 403);
    const operations = async () => {
      const result = await request(operationsPath, { token: admin });
      assert.equal(result.status, 200);
      return result.body;
    };
    const beforeTransferReversal = await operations();
    assert.equal(beforeTransferReversal.transfers.find(({ id }) => id === transfer.id).lines[0].toLocation, "Showcase");
    assert.equal(beforeTransferReversal.stock.find(({ barcode }) => barcode === "PI-PARITY-02").stockLocation, "Showcase");
    assert.ok(beforeTransferReversal.stock.find(({ barcode }) => barcode === "PI-PARITY-02").history.some(({ id }) => id === transfer.id));
    assert.equal(beforeTransferReversal.sales.find(({ id }) => id === edit.id).totalPaise, savedEdit.body.sale.totalPaise);
    const dayAccountPath = "/api/pilot/report-sources/day-account";
    assert.equal((await request(dayAccountPath, { token: billing })).status, 403);
    const dayAccount = await request(dayAccountPath, { token: admin });
    assert.equal(dayAccount.status, 200);
    const dayRows = dayAccount.body.ledger.filter(({ sourceId }) => sourceId === edit.id);
    assert.ok(dayRows.length >= 2);
    assert.ok(dayRows.every(({ postedBy, sourceKind }) => postedBy === "counter1" && sourceKind === "sale"));
    assert.equal(dayRows.reduce((total, row) => total + row.debitPaise - row.creditPaise, 0), 0);
    const reversedDayRows = dayAccount.body.ledger.filter(({ sourceId }) => sourceId === invoice.id);
    assert.ok(reversedDayRows.some(({ reversal }) => reversal));
    assert.equal(reversedDayRows.filter(({ account }) => account === "Cash in Hand")
      .reduce((total, row) => total + row.debitPaise - row.creditPaise, 0), 0);
    const reconcile = async () => (await request(reconciliationPath, { token: admin })).body.reconciliation;
    assert.deepEqual((await reconcile()).exceptions, []);
    const fixture = new DatabaseSync(dbPath);
    try {
      const location = fixture.prepare("UPDATE pilot_stock_locations SET location = ? WHERE barcode = ?");
      location.run("Wrong location", "PI-PARITY-02");
      assert.deepEqual((await reconcile()).exceptions, [{ source: transfer.id,
        issue: "Tag PI-PARITY-02 location differs from its active transfer history." }]);
      assert.equal(fixture.prepare("SELECT location FROM pilot_stock_locations WHERE barcode = ?").get("PI-PARITY-02").location, "Wrong location");
      location.run("Showcase", "PI-PARITY-02");
    } finally {
      fixture.close();
    }
    assert.equal((await request(`${transferPath}/${transfer.id}/reverse`, { token: admin, body: { reason: "Undo fixture transfer" } })).status, 200);
    const afterTransferReversal = await operations();
    assert.ok(afterTransferReversal.transfers.find(({ id }) => id === transfer.id).reversal);
    assert.equal(afterTransferReversal.stock.find(({ barcode }) => barcode === "PI-PARITY-02").stockLocation, undefined);
    assert.deepEqual(await reconcile(), reconciliation);
    assert.deepEqual((await request(availablePath, { token: billing })).body.advances, []);
    sales.addTag({ barcode: "SECOND-TAG", grossUnits: 20000, stoneUnits: 0, ratePaise: 100000 });
    const other = { id: "redeem-again", barcodes: ["SECOND-TAG"], customerId: credit.customerId, orderAdvanceId: credit.id };
    const otherQuote = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes: other.barcodes } });
    const otherPost = { ...other, quote: otherQuote.body.preview.quote };
    assert.match((await request(path, { token: billing, body: otherPost })).body.error, /already been redeemed/);
    assert.equal(sales.getTag("SECOND-TAG").available, true);
    assert.equal((await request(`${path}/${edit.id}/reverse`, { token: admin, body: { reason: "Test cancellation" } })).status, 200);
    assert.equal((await request(path, { token: billing, body: otherPost })).status, 200);
    const ordersPath = "/api/pilot/sales-orders";
    const order = { id: "order-workflow", entryNo: "WORK-ORDER-1", customerId: credit.customerId,
      paymentBreakup: { cash: 250 }, adjustments: { card: 50 }, sections: { sales: [], exchange: [], return: [] } };
    const saveOrder = { action: "save", requestId: "order-request-1", order };
    const savedOrder = await request(ordersPath, { token: admin, body: saveOrder });
    assert.equal(savedOrder.status, 200);
    assert.deepEqual(await request(ordersPath, { token: admin, body: saveOrder }), savedOrder);
    const topUp = { action: "movement", id: "advance-top-up", orderId: order.id, type: "advance", draft: { advanceAmount: 120 } };
    const refund = { action: "movement", id: "advance-refund", orderId: order.id, type: "refund", draft: { refundAmount: 70 } };
    const savedTopUp = await request(ordersPath, { token: admin, body: topUp });
    assert.equal(savedTopUp.status, 200);
    assert.deepEqual(await request(ordersPath, { token: admin, body: topUp }), savedTopUp);
    const savedRefund = await request(ordersPath, { token: admin, body: refund });
    assert.equal(savedRefund.status, 200);
    assert.deepEqual(await request(ordersPath, { token: admin, body: refund }), savedRefund);
    assert.equal((await request(ordersPath, { token: admin, body: { ...refund, id: "over-refund", draft: { refundAmount: 351 } } })).status, 409);
    const restoredOrders = (await request(ordersPath, { token: admin })).body;
    assert.equal(restoredOrders.orders[0].entryNo, order.entryNo);
    assert.equal(restoredOrders.movements.length, 2);
    assert.equal((await request(availablePath, { token: billing })).body.advances.find(({ id }) => id === order.id).amountPaise, 35000);
    sales.addTag({ barcode: "ORDER-STOCK", grossUnits: 10000, stoneUnits: 0, ratePaise: 100000 });
    const orderBill = { id: "order-invoice", barcodes: ["ORDER-STOCK"], customerId: credit.customerId, orderAdvanceId: order.id };
    const orderQuote = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes: orderBill.barcodes } });
    const redemption = await request(path, { token: billing, body: { ...orderBill, quote: orderQuote.body.preview.quote } });
    assert.equal(redemption.status, 200);
    assert.equal(redemption.body.sale.totalPaise, 65000);
    assert.equal((await request(ordersPath, { token: admin, body: { ...refund, id: "refund-after-redemption" } })).status, 409);
    assert.deepEqual((await request(availablePath, { token: billing })).body.advances, []);
    const printPath = `${path}/order-invoice/print`;
    const originalCopy = await request(printPath, { token: admin });
    assert.match(originalCopy.body, /₹650\.00/);
    assert.equal((await request(`${path}/order-invoice/reverse`, { token: admin, body: { reason: "Restore order funds" } })).status, 200);
    assert.equal((await request(ordersPath, { token: admin, body: { action: "reverse", id: refund.id } })).status, 200);
    assert.equal((await request(availablePath, { token: billing })).body.advances[0].amountPaise, 42000);
    assert.equal((await request(`${path}/order-invoice`, { token: admin })).body.sale.orderAdvance.amountPaise, 35000);
    const voucherPath = "/api/pilot/vouchers";
    const direct = { id: "qa-direct-entry", header: { entryNo: "DE-QA", cashBank: "Cash in Hand" },
      lines: [{ accountHead: "Direct Test Ledger", date: "2026-12-22", receipt: 90, payment: 0 },
        { accountHead: "Direct Test Ledger", date: "2026-12-23", receipt: 0, payment: 20 }] };
    const collection = { id: "qa-billwise-collection", header: { date: "2026-12-22", partyName: "Advance Customer", cashAccount: "Cash in Hand" },
      lines: [{ invoiceNo: other.id, received: 100, discount: 10 }] };
    const payment = { id: "qa-billwise-payment", header: { date: "2026-12-22", partyName: "Purchase Supplier", cashAccount: "Cash in Hand" },
      lines: [{ invoiceNo: revisedPurchase.id, paid: 300 }] };
    const net = async (account) => (await request("/api/pilot/account-ledger", { token: admin })).body.rows
      .filter((row) => row.account === account).reduce((total, row) => total + row.debitPaise - row.creditPaise, 0);
    const creditNote = { id: "qa-credit-note", header: { ...collection.header, discountAccount: "Discount Allowed" },
      lines: [{ invoiceNo: other.id, received: 40 }] };
    const debit = { id: "qa-debit-note", header: { ...payment.header, discountAccount: "Discount Received" },
      lines: [{ invoiceNo: revisedPurchase.id, received: 55 }] };
    const custom = { id: "qa-custom-voucher", header: { date: "2026-12-22", periodFrom: "2026-12-01",
      periodTo: "2026-12-31", accountType: "Payable", partyName: "Purchase Supplier" },
      lines: [{ amount: 60, paymentDate: "2026-12-23" }, { amount: 25, paymentDate: "2026-12-30" }] };
    for (const [kind, body, account, delta] of [
      ["direct-entry", direct, "Direct Test Ledger", -7000],
      ["billwise-collection", collection, "Advance Customer", -11000],
      ["billwise-payment", payment, "Purchase Supplier", 30000],
      ["billwise-credit", creditNote, "Advance Customer", -4000],
      ["billwise-debit", debit, "Purchase Supplier", 5500],
      ["custom-voucher", custom, "Purchase Supplier", 8500],
      ["custom-voucher", { ...custom, id: "qa-custom-receivable",
        header: { ...custom.header, accountType: "Receivable", partyName: "Advance Customer" } }, "Advance Customer", -8500]
    ]) {
      const before = await net(account);
      const cashBefore = await net("Cash in Hand");
      const route = `${voucherPath}/${kind}`;
      const posted = await request(route, { token: admin, body });
      assert.equal(posted.status, 200, JSON.stringify(posted.body));
      assert.deepEqual(await request(route, { token: admin, body }), posted);
      assert.equal(await net(account), before + delta);
      if (["billwise-credit", "billwise-debit", "custom-voucher"].includes(kind)) {
        assert.equal(await net("Cash in Hand"), cashBefore);
      }
      if (kind === "billwise-payment") {
        assert.equal((await request(route, { token: admin, body: { ...body, id: "overpaid", lines: [{ invoiceNo: revisedPurchase.id, paid: 2300 }] } })).status, 409);
      }
      const reverse = `${route}/${body.id}/reverse`;
      const reversal = { reason: "Rehearsal reversal" };
      const reversed = await request(reverse, { token: admin, body: reversal });
      assert.equal(reversed.status, 200);
      assert.deepEqual(await request(reverse, { token: admin, body: reversal }), reversed);
      assert.equal(await net(account), before);
    }
    for (const [kind, sign] of [["bank-deposit", 1], ["bank-withdrawal", -1]]) {
      const id = `normal-${kind}`;
      const bankAccount = "Normal Cheque Test Bank";
      const partyName = "Normal Cheque Test Party";
      const chequeNo = `CH-${kind}`;
      const voucher = { id, header: { voucherNo: id, date: "2026-12-20", bankAccount },
        lines: [{ accountHead: partyName, amount: 500, voucherNo: chequeNo }] };
      const bankRoute = `/api/pilot/vouchers/${kind}`;
      const before = await Promise.all([bankAccount, partyName, "Bank Charges", "Cheque Bounce Charges"].map(net));
      assert.equal((await request(bankRoute, { token: admin, body: voucher })).status, 200);
      const bouncePath = "/api/pilot/pdc/bounce";
      const bounce = { id: `${id}-bounce`, header: { date: "2026-12-22", bankAccount },
        lines: [{ type: "Normal", entryNo: id, chequeNo, partyName, amount: 500, chequeDate: "2026-12-19",
          serviceChargeBank: 25, serviceChargeParty: 10 }] };
      const wrong = { ...bounce, lines: [{ ...bounce.lines[0], chequeNo: "WRONG" }] };
      assert.equal((await request(bouncePath, { token: admin, body: wrong })).status, 409);
      const savedBounce = await request(bouncePath, { token: admin, body: bounce });
      assert.equal(savedBounce.status, 200, JSON.stringify(savedBounce.body));
      assert.equal(savedBounce.body.document.lines[0].type, "Normal");
      assert.deepEqual(await request(bouncePath, { token: admin, body: bounce }), savedBounce);
      assert.equal((await request(bouncePath, { token: admin, body: { ...bounce, id: `${id}-duplicate` } })).status, 409);
      assert.equal((await request(`${bankRoute}/${id}/reverse`, { token: admin, body: { reason: "Blocked by bounce" } })).status, 409);
      assert.deepEqual(await Promise.all([bankAccount, partyName, "Bank Charges", "Cheque Bounce Charges"].map(net)),
        [before[0] - 2500, before[1] + 1000, before[2] + 2500, before[3] - 1000]);
      const reversal = { reason: "Rehearsal reversal" };
      const reversed = await request(`${bouncePath}/${bounce.id}/reverse`, { token: admin, body: reversal });
      assert.equal(reversed.status, 200);
      assert.deepEqual(await request(`${bouncePath}/${bounce.id}/reverse`, { token: admin, body: reversal }), reversed);
      assert.deepEqual(await Promise.all([bankAccount, partyName, "Bank Charges", "Cheque Bounce Charges"].map(net)),
        [before[0] + sign * 50000, before[1] - sign * 50000, before[2], before[3]]);
      assert.equal((await request(`${bankRoute}/${id}/reverse`, { token: admin, body: reversal })).status, 200);
    }
    const dayLockPath = "/api/pilot/day-lock";
    const lock = { command: "lock", from: "2026-12-22", to: "2026-12-22" };
    assert.equal((await request(dayLockPath, { token: billing, body: lock })).status, 403);
    assert.equal((await request(dayLockPath, { token: admin, body: lock })).status, 200);
    assert.equal((await request(dayLockPath, { token: admin })).body.lock.user, "manager");
    assert.equal((await request(`${purchasePath}/${revisedPurchase.id}/reverse`, {
      token: admin, body: { reason: "Attempt against locked date" } })).status, 409);
    sales.addTag({ barcode: "LOCK-DATE-TAG", grossUnits: 10000, stoneUnits: 0, ratePaise: 100000 });
    const lockTags = ["LOCK-DATE-TAG"];
    const lockPreview = (await request("/api/pilot/sale-preview", { token: billing, body: { barcodes: lockTags } })).body.preview;
    const lockedSale = { id: "locked-date-sale", barcodes: lockTags, quote: lockPreview.quote, header: { date: "22/12/2026" } };
    assert.match((await request(path, { token: billing, body: lockedSale })).body.error, /Accounting date.*locked/);
    assert.equal(sales.getTag(lockTags[0]).available, true);
    assert.equal((await request(path, { token: billing, body: { ...lockedSale, header: { date: "2026-12-23" } } })).status, 200);
    assert.equal((await request(dayLockPath, { token: admin, body: { command: "unlock" } })).status, 200);
    assert.equal((await request(`${purchasePath}/${revisedPurchase.id}/reverse`, {
      token: admin, body: { reason: "Rehearsal after unlock" } })).status, 200);
    assert.equal((await request("/api/pilot/backup-restore", { token: billing, body: { command: "backup" } })).status, 403);
    assert.equal((await request("/api/pilot/backup-restore", { token: admin })).body.configured, false);
    auth.signOut(billing);
    assert.equal((await request(savedPath, { token: billing })).status, 401);
    const diagnosticsPath = "/api/pilot/diagnostics";
    const auditPath = "/api/pilot/audit-events";
    const otherCounter = await auth.signIn({ username: "counter1", password });
    for (const endpoint of [diagnosticsPath, auditPath]) {
      assert.equal((await request(endpoint)).status, 401);
      assert.equal((await request(endpoint, { token: otherCounter })).status, 403);
      assert.equal((await request(endpoint, { token: admin, body: {} })).status, 405);
    }
    const diagnostics = await request(diagnosticsPath, { token: admin });
    assert.equal(diagnostics.status, 200);
    const { integrity, missingReferences, invalidTotals, sales: saleCount, purchases, stockTags, journals } = diagnostics.body.diagnostics;
    assert.deepEqual({ integrity, missingReferences, invalidTotals }, { integrity: true, missingReferences: 0, invalidTotals: 0 });
    assert.equal(diagnostics.body.diagnostics.duplicateBarcodes, 0);
    const receipt = { ...regularPurchase, id: "short-barcode-purchase", reference: "SHORT-CODES",
      header: { ...regularPurchase.header, entryNo: "SHORT-CODES" },
      lines: [{ ...regularPurchase.lines[0], barcode: "" }, { ...regularPurchase.lines[0], barcode: "my-bangle-01" }] };
    const short = await request(purchasePath, { token: admin, body: receipt });
    assert.equal(short.status, 200);
    assert.match(short.body.purchase.lines[0].barcode, /^PI-\d{6}$/);
    assert.equal(short.body.purchase.lines[1].barcode, "MY-BANGLE-01");
    assert.deepEqual(await request(purchasePath, { token: admin, body: receipt }), short);
    assert.equal((await request(purchasePath, { token: admin, body: {
      ...receipt, id: "duplicate-custom-code", reference: "OTHER-CODES"
    } })).status, 409);
    assert.ok(saleCount > 0 && purchases > 0 && stockTags > 0 && journals > 0);
    const audit = await request(auditPath, { token: admin });
    assert.equal(audit.status, 200);
    const { events } = audit.body;
    const matching = (actor, action, reference) => events.filter((event) =>
      event.actor === actor && event.action === action && (reference === undefined || event.reference === reference));
    assert.equal(matching("counter1", "Staff signed out").length, 1);
    assert.equal(matching("manager", "Staff signed in").length, 1);
    assert.equal(matching("manager", "Accounting days locked", "2026-12-22 to 2026-12-22").length, 1);
    assert.equal(matching("manager", "Accounting days unlocked", "2026-12-22 to 2026-12-22").length, 1);
    assert.equal(matching("manager", "Stock intake posted", intake.reference).length, 1);
    assert.equal(matching("manager", "Purchase invoice revised", revisedPurchase.id).length, 1);
    assert.equal(matching("counter1", "Sale posted", lockedSale.id).length, 1);
    assert.ok(matching("manager", "Journal reversed").length > 0);
    assert.ok(events.every(({ at }, index) => Number.isFinite(Date.parse(at)) && (!index || at <= events[index - 1].at)));
  } finally {
    masters.close();
    sales.close();
    auth.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
