import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createPilotSalesRoutes } from "../core/pilot-sales-http.mjs";
import { backUpPilot, createRecoveryKey, restorePilot } from "../core/pilot-recovery.mjs";
import { openSalesStore } from "../core/sales-store.mjs";
import { OPENING_STOCK_DESCRIPTIONS } from "../src/shared/invoice-calculations.js";
import { createStaffAuthRoutes } from "../core/staff-auth-http.mjs";
import { openStaffAuth } from "../core/staff-auth.mjs";
import { createMasterRoutes, openMasterStore } from "../core/master-store.mjs";

const appOrigin = "https://goldland-rehearsal.test";
const password = "two-counter rehearsal test password";
const api = "/api/pilot";

async function startRehearsal(path, dropSaleResponse = false) {
  const auth = openStaffAuth(path);
  const sales = openSalesStore(path);
  const masters = openMasterStore(path);
  const staffRoutes = createStaffAuthRoutes(auth, appOrigin);
  const pilotRoutes = createPilotSalesRoutes({ auth, sales, origin: appOrigin });
  const masterRoutes = createMasterRoutes({ auth, masters, origin: appOrigin });
  const server = createServer(async (req, res) => {
    if (dropSaleResponse && req.url === `${api}/sales` && req.method === "POST") {
      const end = res.end.bind(res);
      res.end = (...args) => {
        if (res.statusCode !== 200) return end(...args);
        dropSaleResponse = false;
        // Drop only after the route has committed and tried to send its success response.
        res.destroy();
        return res;
      };
    }
    try {
      const { pathname } = new URL(req.url, appOrigin);
      if (await staffRoutes(req, res, pathname) || await masterRoutes(req, res, pathname) || await pilotRoutes(req, res, pathname)) return;
      res.writeHead(404).end();
    } catch {
      res.writeHead(500).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    auth,
    async stop() {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      sales.close();
      masters.close();
      auth.close();
    },
    call(pathname, { cookie, body, method } = {}) {
      const data = body && JSON.stringify(body);
      const headers = { origin: appOrigin };
      if (cookie) headers.cookie = cookie;
      if (data) {
        headers["content-type"] = "application/json";
        headers["content-length"] = Buffer.byteLength(data);
      }
      return new Promise((resolve, reject) => {
        const req = request({ hostname: "127.0.0.1", port: server.address().port, path: pathname,
          method: method ?? (data ? "POST" : "GET"), headers, agent: false }, (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("error", reject);
          res.on("end", () => {
            const text = Buffer.concat(chunks).toString();
            try {
              resolve({ status: res.statusCode, body: text ? (res.headers["content-type"]?.startsWith("text/html") ? text : JSON.parse(text)) : null,
                cookie: res.headers["set-cookie"]?.[0].split(";")[0] });
            } catch (error) {
              reject(error);
            }
          });
        });
        req.setTimeout(5000, () => req.destroy(new Error("Rehearsal request timed out.")));
        req.on("error", reject);
        req.end(data);
      });
    }
  };
}

test("two-session pilot rehearsal survives a lost response, restart and encrypted restore", { timeout: 20000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "goldland-rehearsal-"));
  const path = join(folder, "office.sqlite");
  const restored = join(folder, "restored.sqlite");
  const archive = join(folder, "pilot.glbk");
  const keyFile = join(folder, "pilot.recovery-key");
  let app;
  const signIn = async (username) => {
    const result = await app.call("/api/staff/sign-in", { body: { username, password } });
    assert.equal(result.status, 204);
    assert.ok(result.cookie);
    return result.cookie;
  };
  try {
    app = await startRehearsal(path, true);
    await app.auth.createAccount({ username: "manager", password, role: "admin" });
    await app.auth.createAccount({ username: "counter", password, role: "billing" });
    await app.auth.createAccount({ username: "office", password, role: "admin" });
    const admin = await signIn("manager");
    const counter = await signIn("counter");
    const office = await signIn("office");
    const initial = (await app.call(`${api}/masters`, { cookie: office })).body;
    const data = initial.data;
    for (const type of ["Customer", "Supplier", "Smith", "Refiner"]) {
      data.parties.push({ id: type, customerCode: type, type, name: type + " Sample" });
    }
    data.staffs.push({ staffId: "EMP-1", name: "Sample Employee" });
    data.itemMasters.push({ itemId: "RING", itemName: "Gold ring" });
    data.itemCategories.products.push({ id: "Gold", name: "Gold" });
    data.miscellaneous.areas.push({ id: "AREA-1", name: "Sample Area" });
    data.accountMasters.push({ accountId: "CASH", accountName: "Cash" });
    assert.equal((await app.call(`${api}/masters`, { cookie: counter })).status, 403);
    const postedMasters = await app.call(`${api}/masters`, { cookie: admin, method: "PUT", body: { revision: initial.revision, data } });
    assert.equal(postedMasters.status, 200);
    assert.deepEqual((await app.call(`${api}/masters`, { cookie: office })).body.data, data);
    assert.equal((await app.call(`${api}/masters`, { cookie: office, method: "PUT", body: { revision: initial.revision, data } })).status, 409);
    for (const party of data.parties) party.name += " edited";
    data.staffs[0].name = "Edited Employee";
    data.itemMasters[0].itemName = "Edited Gold Ring";
    data.itemCategories.products[0].name = "Edited Gold Category";
    data.miscellaneous.areas[0].name = "Edited Area";
    data.accountMasters[0].accountName = "Edited Cash Account";
    const updatedMasters = await app.call(`${api}/masters`, { cookie: office, method: "PUT", body: { revision: postedMasters.body.revision, data } });
    assert.equal(updatedMasters.status, 200);
    assert.deepEqual((await app.call(`${api}/masters`, { cookie: admin })).body.data, data);
    const tag = { itemName: data.itemMasters[0].itemName, grossUnits: 22500, stoneUnits: 2500, ratePaise: 100000,
      details: { itemId: "RING", description: "Sample ring" } };
    const intake = await app.call(`${api}/stock-intakes`, { cookie: admin, body: {
      id: "intake-1", kind: "opening", reference: "Rehearsal opening",
      tags: [{ ...tag, barcode: "WORK-1" }, { ...tag, barcode: "WORK-2" }]
    } });
    assert.equal(intake.status, 200);
    const register = await app.call(`${api}/stock-register`, { cookie: counter });
    assert.equal(register.body.stock[0].itemName, "Edited Gold Ring");
    assert.equal(register.body.stock[0].itemId, "RING");
    assert.equal(register.body.stock[0].gross, 2.25);
    const work = { id: "work-1", kind: "sample", party: "Rehearsal party", barcodes: ["work-1", "work-2"] };
    assert.equal((await app.call(`${api}/work-orders`, { cookie: admin, body: work })).body.workOrder.reconciliation.pending.netUnits, 40000);
    assert.equal((await app.call(`${api}/sale-preview`, { cookie: counter, body: { barcodes: ["work-1"] } })).status, 409);
    const returnPath = `${api}/work-orders/work-1/return`;
    const result = await app.call(returnPath, { cookie: admin, body: { id: "return-1", barcodes: ["work-1"] } });
    assert.deepEqual(result.body.workOrder.reconciliation, {
      issued: { count: 2, grossUnits: 45000, stoneUnits: 5000, netUnits: 40000 },
      returned: { count: 1, grossUnits: 22500, stoneUnits: 2500, netUnits: 20000 },
      pending: { count: 1, grossUnits: 22500, stoneUnits: 2500, netUnits: 20000 }
    });
    assert.equal((await app.call(returnPath, { cookie: admin, body: { id: "return-2", barcodes: ["work-2", "unrelated"] } })).status, 409);
    const preview = await app.call(`${api}/sale-preview`, { cookie: counter, body: { barcodes: ["work-1"] } });
    assert.equal(preview.body.preview.totalPaise, 200000);
    assert.equal(preview.body.preview.lines[0].itemName, "Edited Gold Ring");
    assert.equal(preview.body.preview.lines[0].itemId, "RING");
    const customers = (await app.call(`${api}/customers`, { cookie: counter })).body.customers;
    assert.equal(customers[0].name, "Customer Sample edited");
    const sale = { id: "sale-1", barcodes: ["work-1"], quote: preview.body.preview.quote,
      customerId: customers[0].id, discountPaise: 10000, payment: { cash: 50000, card: 75000 } };
    await assert.rejects(app.call(`${api}/sales`, { cookie: counter, body: sale }), { code: "ECONNRESET" });
    const recovered = await app.call(`${api}/sales/sale-1`, { cookie: admin });
    assert.equal(recovered.body.sale.payment.balancePaise, 65000);
    assert.equal(recovered.body.sale.totalPaise, 190000);
    assert.equal(recovered.body.sale.customer.name, "Customer Sample edited");
    assert.deepEqual((await app.call(`${api}/sales`, { cookie: admin })).body.sales, [recovered.body.sale]);
    const afterSale = (await app.call(`${api}/stock-register`, { cookie: admin })).body.stock.find(({ barcode }) => barcode === "WORK-1");
    assert.equal(afterSale.status, "Sold Out");
    assert.equal(afterSale.closing, 0);
    const print = await app.call(`${api}/sales/sale-1/print`, { cookie: counter });
    assert.equal(print.status, 200);
    assert.match(print.body, /Customer Sample edited/);
    assert.match(print.body, /₹1,900\.00/);
    assert.match(print.body, /₹650\.00/);
    const customerRevision = (await app.call(`${api}/masters`, { cookie: admin })).body;
    data.parties.find(({ type }) => type === "Customer").name = "Customer renamed after posting";
    assert.equal((await app.call(`${api}/masters`, { cookie: admin, method: "PUT",
      body: { revision: customerRevision.revision, data } })).status, 200);
    assert.deepEqual(await app.call(`${api}/sales/sale-1/print`, { cookie: admin }), print);
    assert.deepEqual(await app.call(`${api}/sales`, { cookie: counter, body: sale }), recovered);
    const journal = { id: "JV-1", date: "2026-12-04", reference: "Independent sample journal",
      lines: [{ account: "Cash", debitPaise: 25000 }, { account: "Suspense", creditPaise: 25000 }] };
    assert.equal((await app.call(`${api}/journal`, { cookie: counter, body: journal })).status, 403);
    assert.equal((await app.call(`${api}/journal`, { cookie: admin,
      body: { ...journal, lines: [journal.lines[0], { account: "Suspense", creditPaise: 24000 }] } })).status, 400);
    const voucher = await app.call(`${api}/journal`, { cookie: admin, body: journal });
    assert.equal(voucher.status, 200);
    assert.deepEqual(await app.call(`${api}/journal`, { cookie: admin, body: journal }), voucher);
    await app.stop();
    app = null;

    app = await startRehearsal(path);
    assert.deepEqual(await app.call(`${api}/sales/sale-1`, { cookie: counter }), recovered);
    assert.deepEqual(await app.call(`${api}/sales/sale-1/print`, { cookie: counter }), print);
    const expected = (await app.call(`${api}/reconciliation`, { cookie: admin })).body.reconciliation;
    assert.deepEqual(expected.sales, { posted: 1, reversed: 0, invoicedPaise: 190000, receivedPaise: 125000, duePaise: 65000, refundDuePaise: 0 });
    assert.deepEqual(expected.paymentTotalsPaise, { cash: 50000, gpay: 0, card: 75000, bank: 0, other: 0 });
    assert.equal(expected.stock.soldTags, 1);
    assert.equal(expected.stock.pendingWorkTags, 1);
    assert.equal(expected.stock.availableTags, 0);
    assert.deepEqual(expected.exceptions, []);
    assert.deepEqual(expected.journalBalances, [
      { account: "Cash", debitPaise: 25000, creditPaise: 0, balancePaise: 25000 },
      { account: "Suspense", debitPaise: 0, creditPaise: 25000, balancePaise: -25000 }
    ]);
    await createRecoveryKey(keyFile);
    await backUpPilot({ source: path, destination: archive, keyFile });
    await restorePilot({ source: archive, destination: restored, keyFile });
    await app.stop();
    app = null;

    app = await startRehearsal(restored);
    assert.equal((await app.call(`${api}/sales/sale-1`, { cookie: counter })).status, 401);
    const restoredAdmin = await signIn("manager");
    assert.deepEqual((await app.call(`${api}/reconciliation`, { cookie: restoredAdmin })).body.reconciliation, expected);
    assert.deepEqual((await app.call(`${api}/work-orders/work-1`, { cookie: restoredAdmin })).body.workOrder, result.body.workOrder);
    assert.deepEqual(await app.call(`${api}/journal/JV-1`, { cookie: restoredAdmin }), voucher);
    assert.deepEqual((await app.call(`${api}/masters`, { cookie: restoredAdmin })).body.data, data);
    const restoredCounter = await signIn("counter");
    assert.equal((await app.call(`${api}/shared-rate`, { cookie: restoredAdmin, body: { ratePaise: 150000 } })).status, 200);
    const supplierPurchase = {
      id: "purchase-1", supplierId: "Supplier", reference: "Supplier reference",
      lines: [{ barcode: "PUR-1", itemName: "Purchased ring", qty: 1, gross: 2.25, stone: 0.25, rate: 1000 }],
      amounts: { discount: 100, cashPayment: 500 }
    };
    const purchased = await app.call(`${api}/purchases`, { cookie: restoredAdmin, body: supplierPurchase });
    assert.equal(purchased.status, 200);
    assert.equal(purchased.body.purchase.financials.invoiceTotal, 1900);
    assert.equal(purchased.body.purchase.financials.accountBalance, 1400);
    assert.deepEqual(await app.call(`${api}/purchases/purchase-1`, { cookie: restoredAdmin }), purchased);
    assert.deepEqual(await app.call(`${api}/purchases`, { cookie: restoredAdmin, body: supplierPurchase }), purchased);
    const purchasedTag = await app.call(`${api}/sale-preview`, { cookie: restoredCounter, body: { barcodes: ["PUR-1"] } });
    assert.equal(purchasedTag.status, 200);
    assert.equal(purchasedTag.body.preview.lines[0].itemName, "Purchased ring");

    const adjustmentPath = `${api}/stock-documents/stock-adjustment`;
    const purchaseReturnPath = `${api}/stock-documents/purchase-return`;
    const adminCall = (path, body) => app.call(path, { cookie: restoredAdmin, body });
    const counterCall = (path, body) => app.call(path, { cookie: restoredCounter, body });
    const stock = async (barcode) => (await counterCall(`${api}/stock-register`)).body.stock.find((row) => row.barcode === barcode);
    const history = async (barcode) => (await counterCall(`${api}/stock-history?barcode=${barcode}`)).body.history;
    const adjustment = {
      id: "adjustment-1",
      header: { reference: "", date: "10/12/2026", entryNo: "SA1", time: "09:00", preparedBy: "manager", reason: "Reweigh" },
      lines: [{ barcode: "pur-1", type: "Barcode Only", nos: 1, gross: 2.25, stone: 0.25,
        nosAdd: 0, nosLess: 0, grossAdd: 0.0001, grossLess: 0, stoneAdd: 0.02, stoneLess: 0 }]
    };
    assert.equal((await counterCall(adjustmentPath, adjustment)).status, 403);
    assert.equal((await adminCall(adjustmentPath, { ...adjustment, lines: [adjustment.lines[0], { ...adjustment.lines[0], barcode: "UNKNOWN" }] })).status, 409);
    assert.equal((await stock("PUR-1")).gross, 2.25);
    const [adjusted, duplicate] = await Promise.all([adminCall(adjustmentPath, adjustment), adminCall(adjustmentPath, adjustment)]);
    assert.equal(adjusted.status, 200);
    assert.deepEqual(duplicate, adjusted);
    assert.equal((await stock("PUR-1")).gross, 2.2501);
    assert.equal((await stock("PUR-1")).stone, 0.27);
    assert.equal((await stock("PUR-1")).closing, 1.9801);
    assert.equal((await stock("PUR-1")).addition, 2);
    assert.equal((await stock("PUR-1")).deduction, 0.0199);
    assert.equal((await adminCall(adjustmentPath, { ...adjustment, header: { ...adjustment.header, reason: "A different request" } })).status, 409);
    assert.equal((await adminCall(adjustmentPath, { ...adjustment, id: "stale-adjustment" })).status, 409);

    const purchaseReturn = {
      id: "return-1",
      header: { reference: "Return 1", date: "10/12/2026", supplierId: "Supplier", paymentMode: "Cash", location: "LK1" },
      lines: [{ barcode: "PUR-1", item: "GLD", qty: 1, gross: 2.2501, stone: 0.27,
        mudLess: 0, lessPct: 0, lessWeight: 0, touchPct: 0, touchLess: 0, stoneCharge: 0, rate: 1000 }]
    };
    assert.equal((await adminCall(purchaseReturnPath, { ...purchaseReturn, lines: [purchaseReturn.lines[0], purchaseReturn.lines[0]] })).status, 400);
    const returned = await adminCall(purchaseReturnPath, purchaseReturn);
    assert.equal(returned.status, 200);
    assert.equal(returned.body.document.lines[0].purchaseId, supplierPurchase.id);
    assert.equal(returned.body.document.financials.invoiceTotal, 1980);
    assert.deepEqual(await adminCall(purchaseReturnPath, purchaseReturn), returned);
    assert.deepEqual(await adminCall(`${purchaseReturnPath}/return-1`), returned);
    assert.equal((await stock("PUR-1")).status, "Returned to Supplier");
    assert.equal((await stock("PUR-1")).closing, 0);
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: ["PUR-1"] })).status, 409);
    assert.equal((await adminCall(`${api}/work-orders`, { id: "hold-work", kind: "sample", party: "Smith", barcodes: ["PUR-1"] })).status, 409);
    assert.equal((await adminCall(`${adjustmentPath}/adjustment-1/reverse`, { reason: "Undo" })).status, 409);
    assert.equal((await adminCall(`${api}/reconciliation`)).body.reconciliation.stock.removedTags, 1);
    const reversedReturn = await adminCall(`${purchaseReturnPath}/return-1/reverse`, { reason: "Supplier cancelled" });
    assert.equal(reversedReturn.status, 200);
    assert.deepEqual(await adminCall(`${purchaseReturnPath}/return-1/reverse`, { reason: "Supplier cancelled" }), reversedReturn);
    assert.deepEqual(await adminCall(purchaseReturnPath, purchaseReturn), reversedReturn);
    assert.equal((await adminCall(`${purchaseReturnPath}/return-1/reverse`, { reason: "Changed reason" })).status, 409);
    assert.equal((await stock("PUR-1")).closing, 1.9801);
    const reversedAdjustment = await adminCall(`${adjustmentPath}/adjustment-1/reverse`, { reason: "Original weights confirmed" });
    assert.equal(reversedAdjustment.status, 200);
    assert.deepEqual(await adminCall(`${adjustmentPath}/adjustment-1/reverse`, { reason: "Original weights confirmed" }), reversedAdjustment);
    assert.equal((await stock("PUR-1")).closing, 2);
    assert.equal((await stock("PUR-1")).addition, 4);
    assert.equal((await stock("PUR-1")).deduction, 2);
    const events = await history("pur-1");
    assert.deepEqual(events.map(({ kind }) => kind), ["receipt", "stock-adjustment", "purchase-return", "purchase-return-reversal", "stock-adjustment-reversal"]);
    assert.deepEqual(events.map(({ after }) => after.qty), [1, 1, 0, 1, 1]);
    assert.deepEqual(events.map(({ after }) => after.gross), [2.25, 2.2501, 0, 2.2501, 2.25]);
    assert.ok(events.every(({ by }) => by === "manager"));
    const removed = { ...adjustment, id: "adjustment-remove", lines: [{ ...adjustment.lines[0],
      grossAdd: 0, stoneAdd: 0, nosLess: 1, grossLess: 2.25, stoneLess: 0.25 }] };
    assert.equal((await adminCall(adjustmentPath, removed)).status, 200);
    assert.equal((await stock("PUR-1")).status, "Adjusted Out");
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: ["PUR-1"] })).status, 409);
    assert.equal((await adminCall(`${adjustmentPath}/adjustment-remove/reverse`, { reason: "Tag found" })).status, 200);
    assert.equal((await stock("PUR-1")).qty, 1);
    assert.equal((await history("PUR-1")).length, 7);

    const sharedJournal = { ...journal, id: "JV-UI", reference: "Voucher QA", details: {
      voucherNo: "QA", refNo: "source-1", time: "10:15", costCenter: "Shop", preparedBy: "Manager",
      narration: "Sample test", rateFixed: true, ignoreReverseAccount: false,
      rows: journal.lines.map(() => ({ accountId: "", remark: "Original row" }))
    } };
    const voucherPosted = await adminCall(`${api}/journal`, sharedJournal);
    assert.equal(voucherPosted.status, 200);
    assert.deepEqual(voucherPosted.body.journal.details, sharedJournal.details);
    assert.deepEqual(await adminCall(`${api}/journal`, sharedJournal), voucherPosted);
    const listed = await adminCall(`${api}/journal`);
    assert.equal(listed.body.journals.filter(({ id }) => id === "JV-UI").length, 1);
    const reverseVoucher = `${api}/journal/JV-UI/reverse`;
    const beforeReversal = await adminCall(`${api}/reconciliation`);
    assert.notDeepEqual(beforeReversal.body.reconciliation.journalBalances, expected.journalBalances);
    assert.equal((await counterCall(reverseVoucher, { reason: "Test reversal" })).status, 403);
    const reversedVoucher = await adminCall(reverseVoucher, { reason: "Test reversal" });
    assert.equal(reversedVoucher.status, 200);
    assert.deepEqual(await adminCall(reverseVoucher, { reason: "Test reversal" }), reversedVoucher);
    assert.deepEqual(reversedVoucher.body.journal.lines, voucherPosted.body.journal.lines);
    const afterReversal = await adminCall(`${api}/reconciliation`);
    assert.deepEqual(afterReversal.body.reconciliation.journalBalances.map(({ account, balancePaise }) => [account, balancePaise]),
      expected.journalBalances.map(({ account, balancePaise }) => [account, balancePaise]));

    const tags = ["TRADE-A", "TRADE-B", "FULL-A", "FULL-B"].map((barcode) => ({
      barcode, itemName: barcode, grossUnits: 10000, stoneUnits: 0, ratePaise: 100000, taxBasisPoints: 300
    }));
    assert.equal((await adminCall(`${api}/stock-intakes`, {
      id: "trade-fixture", kind: "receipt", reference: "Trade rehearsal", tags
    })).status, 200);
    const trade = { barcodes: ["TRADE-A", "TRADE-B"], exchange: [{
      itemName: "Old gold", qty: 1, gross: 0.2, stone: 0, mudLess: 0, lessPct: 0, lessWeight: 0,
      touchPct: 0, touchLess: 0, stoneCharge: 0, rateLessPct: 0, rate: 1000
    }] };
    const previewTrade = await counterCall(`${api}/sale-preview`, trade);
    assert.equal(previewTrade.status, 200);
    assert.equal(previewTrade.body.preview.totalPaise, 186000);
    const requestTrade = { ...trade, id: "trade-bill", quote: previewTrade.body.preview.quote, payment: { cash: 50000 } };
    const postedTrade = await counterCall(`${api}/sales`, requestTrade);
    assert.equal(postedTrade.status, 200);
    assert.equal(postedTrade.body.sale.payment.balancePaise, 136000);
    assert.deepEqual(await counterCall(`${api}/sales`, requestTrade), postedTrade);
    assert.equal((await stock("TRADE-A")).qty, 0);
    assert.equal((await stock("EX-TRADE-BILL-1")).closing, 0.2);
    assert.deepEqual((await history("EX-TRADE-BILL-1")).map(({ kind }) => kind), ["exchange-receipt"]);
    const tradePrint = (await counterCall(`${api}/sales/trade-bill/print`)).body;
    for (const figure of ["-.?₹200\\.00", "₹60\\.00", "₹1,860\\.00", "₹1,360\\.00"]) {
      assert.match(tradePrint, new RegExp(figure));
    }
    const postReturn = async (id, originalSaleId, returnBarcodes) => {
      const selection = { barcodes: [], originalSaleId, returnBarcodes };
      const priced = await counterCall(`${api}/sale-preview`, selection);
      assert.equal(priced.status, 200);
      const payload = { ...selection, id, quote: priced.body.preview.quote };
      const posted = await counterCall(`${api}/sales`, payload);
      assert.equal(posted.status, 200);
      assert.deepEqual(await counterCall(`${api}/sales`, payload), posted);
      return posted.body.sale;
    };
    const partial = await postReturn("trade-partial", "trade-bill", ["TRADE-A"]);
    assert.equal(partial.payment.refundPaise, 103000);
    assert.equal((await stock("TRADE-A")).qty, 1);
    assert.equal((await stock("TRADE-B")).qty, 0);
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: [], originalSaleId: "trade-bill", returnBarcodes: ["TRADE-A"] })).status, 409);
    assert.deepEqual((await history("TRADE-A")).map(({ kind }) => kind), ["receipt", "sale", "customer-return"]);
    assert.equal((await counterCall(`${api}/sales/trade-bill/print`)).body, tradePrint);
    assert.match((await counterCall(`${api}/sales/trade-partial/print`)).body, /Refund due[\s\S]*₹1,030\.00/);

    const fullSelection = { barcodes: ["FULL-A", "FULL-B"] };
    const fullQuote = (await counterCall(`${api}/sale-preview`, fullSelection)).body.preview.quote;
    assert.equal((await counterCall(`${api}/sales`, { ...fullSelection, id: "full-sale", quote: fullQuote,
      discountPaise: 10000, payment: { cash: 196000 } })).status, 200);
    const fullReturn = await postReturn("full-return", "full-sale", fullSelection.barcodes);
    assert.equal(fullReturn.payment.refundPaise, 206000);
    assert.equal((await stock("FULL-A")).qty, 1);
    assert.equal((await stock("FULL-B")).qty, 1);
    const returnPrint = (await counterCall(`${api}/sales/full-return/print`)).body;
    assert.match(returnPrint, /Original invoice full-sale/);
    assert.match(returnPrint, /₹60\.00/);
    assert.match(returnPrint, /Refund due[\s\S]*₹2,060\.00/);
    assert.deepEqual((await adminCall(`${api}/reconciliation`)).body.reconciliation.exceptions, []);
    const openingDate = "2026-04-01";
    const openingPath = `${api}/opening-stock`;
    const balances = { id: "opening-balances-1", openingDate, revision: 0,
      lines: OPENING_STOCK_DESCRIPTIONS.map((description, index) => ({
        description, weight: index === 0 ? 12.5 : 0, stone: index === 0 ? 0.5 : 0,
        rate: index === 0 ? 1500 : 0, percent: index === 0 ? 91.6 : 0
      })) };
    assert.equal((await counterCall(openingPath, balances)).status, 403);
    const savedBalances = await adminCall(openingPath, balances);
    assert.equal(savedBalances.status, 200);
    const openingLine = savedBalances.body.opening.lines[0];
    assert.equal(openingLine.netWeight, 12);
    assert.equal(openingLine.amount, 18000);
    assert.equal(openingLine.pureWeight.toFixed(3), "10.992");
    assert.deepEqual(await adminCall(`${openingPath}?date=${openingDate}`), savedBalances);
    assert.deepEqual(await adminCall(openingPath, balances), savedBalances);
    assert.equal((await adminCall(openingPath, { ...balances, id: "stale-opening" })).status, 409);
    const openingImport = { id: "open-import", kind: "opening", reference: "FY 2026 tags", tags: [{
      barcode: "OPEN-PAIR", qty: 2, itemName: "Opening earrings", grossUnits: 125000, stoneUnits: 5000,
      ratePaise: 150000, taxBasisPoints: 300, details: { entryDate: openingDate }
    }] };
    const openingPreview = `${api}/stock-intake-preview`;
    assert.equal((await adminCall(openingPreview, openingImport)).status, 200);
    assert.equal(await stock("OPEN-PAIR"), undefined);
    const duplicateTag = { ...openingImport.tags[0], barcode: "open-pair" };
    assert.equal((await adminCall(openingPreview, {
      ...openingImport, tags: [...openingImport.tags, duplicateTag]
    })).status, 400);
    const openingPosted = await adminCall(`${api}/stock-intakes`, openingImport);
    assert.equal(openingPosted.status, 200);
    assert.deepEqual(await adminCall(`${api}/stock-intakes`, openingImport), openingPosted);
    assert.equal((await adminCall(`${api}/stock-intakes`, { ...openingImport, id: "duplicate-ref" })).status, 409);
    assert.equal((await adminCall(`${api}/stock-intakes`, {
      ...openingImport, id: "duplicate-barcode", reference: "Another reference",
      tags: [{ ...openingImport.tags[0], barcode: "OPEN-UNPOSTED" }, duplicateTag]
    })).status, 409);
    assert.equal(await stock("OPEN-UNPOSTED"), undefined);
    const openingTag = await stock("OPEN-PAIR");
    assert.deepEqual([openingTag.qty, openingTag.opening, openingTag.addition, openingTag.deduction, openingTag.closing],
      [2, 12, 0, 0, 12]);
    assert.deepEqual((await history("OPEN-PAIR")).map(({ kind, before, after }) => [kind, before.qty, after.qty]),
      [["opening", 0, 2]]);
    const openingQuote = (await counterCall(`${api}/sale-preview`, { barcodes: ["OPEN-PAIR"] })).body.preview.quote;
    assert.equal((await counterCall(`${api}/sales`, { id: "sold-opening", barcodes: ["OPEN-PAIR"], quote: openingQuote })).status, 200);
    const soldOpening = await stock("OPEN-PAIR");
    assert.deepEqual([soldOpening.opening, soldOpening.addition, soldOpening.deduction, soldOpening.closing], [12, 0, 12, 0]);
    assert.equal((await adminCall(`${api}/sales/sold-opening/reverse`, { reason: "Cancel test sale" })).status, 200);
    assert.deepEqual(await stock("OPEN-PAIR"), openingTag);

    const directHeader = { entryNo: "DP1", refNo: "Direct supplier sample", date: "2026-12-10", time: "10:00",
      paymentMode: "Cash", itemCategory: "B2B", bankAccount: "Cash in Hand", preparedBy: "manager" };
    const directAmounts = { addition: 0, discount: 0, cess: 0, roundOff: 0, cashPayment: 500 };
    const directLine = { itemId: "GLD", itemName: "Direct ring", qty: 1, gross: 2.25, stone: 0.25,
      rate: 1000, stoneCharge: 0, mcPerGm: 50, totalMc: 100, taxPct: 3, cessPct: 0 };
    const directRequest = { id: "direct-1", kind: "direct", header: directHeader, supplierId: "Supplier",
      reference: directHeader.refNo, amounts: directAmounts, lines: [directLine] };
    const direct = await adminCall(`${api}/purchases`, directRequest);
    assert.equal(direct.status, 200);
    assert.equal(direct.body.purchase.financials.invoiceTotal, 2163);
    assert.equal(direct.body.purchase.financials.gstVat, 63);
    assert.equal(direct.body.purchase.financials.accountBalance, 1663);
    assert.deepEqual(await adminCall(`${api}/purchases`, directRequest), direct);
    const directBarcode = direct.body.purchase.lines[0].barcode;
    assert.equal((await stock(directBarcode)).closing, 2);
    assert.equal((await stock(directBarcode)).qty, 1);
    const directReturnPath = `${api}/stock-documents/direct-purchase-return`;
    const directReturn = {
      id: "direct-return-1", header: { ...directHeader, supplierId: "Supplier", amounts: directAmounts },
      lines: [{ ...directLine, barcode: directBarcode }]
    };
    const returnedDirect = await adminCall(directReturnPath, directReturn);
    assert.equal(returnedDirect.status, 200);
    assert.deepEqual(returnedDirect.body.document.financials, direct.body.purchase.financials);
    assert.deepEqual(await adminCall(directReturnPath, directReturn), returnedDirect);
    assert.equal((await stock(directBarcode)).closing, 0);
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: [directBarcode] })).status, 409);
    const directReverse = `${api}/purchases/direct-1/reverse`;
    assert.equal((await adminCall(directReverse, { reason: "Later return" })).status, 409);
    const returnedDirectReverse = `${directReturnPath}/direct-return-1/reverse`;
    const restoredDirect = await adminCall(returnedDirectReverse, { reason: "Return cancelled" });
    assert.equal(restoredDirect.status, 200);
    assert.deepEqual(await adminCall(returnedDirectReverse, { reason: "Return cancelled" }), restoredDirect);
    assert.equal((await stock(directBarcode)).closing, 2);
    assert.deepEqual((await history(directBarcode)).map(({ kind, after }) => [kind, after.qty]),
      [["receipt", 1], ["direct-purchase-return", 0], ["direct-purchase-return-reversal", 1]]);
    const unusedDirect = await adminCall(`${api}/purchases`, { ...directRequest, id: "direct-2", reference: "Unused direct purchase" });
    assert.equal(unusedDirect.status, 200);
    const unusedBarcode = unusedDirect.body.purchase.lines[0].barcode;
    const reverseUnused = `${api}/purchases/direct-2/reverse`;
    const undoneDirect = await adminCall(reverseUnused, { reason: "Wrong supplier invoice" });
    assert.equal(undoneDirect.status, 200);
    assert.deepEqual(await adminCall(reverseUnused, { reason: "Wrong supplier invoice" }), undoneDirect);
    assert.equal((await stock(unusedBarcode)).closing, 0);
    assert.deepEqual((await history(unusedBarcode)).map(({ kind }) => kind), ["receipt", "receipt-reversal"]);
    for (const workflow of ["sample", "polishing"]) {
      const tags = ["A", "B"].map((suffix) => `${workflow.toUpperCase()}-SCREEN-${suffix}`);
      const received = await adminCall(`${api}/stock-intakes`, { id: `${workflow}-screen-stock`, kind: "receipt", reference: `${workflow} screen stock`,
        tags: tags.map((barcode) => ({ barcode, itemName: "Work ring", grossUnits: 25000, stoneUnits: 2000,
          ratePaise: 100000, taxBasisPoints: 300 })) });
      assert.equal(received.status, 200);
      const issuePath = `${api}/stock-documents/${workflow === "sample" ? "sample-issue" : "polishing-work"}`;
      const returnPath = workflow === "sample" ? `${api}/stock-documents/sample-return` : issuePath;
      const lines = tags.map((barcode) => ({ barcode, itemId: "RING", itemName: "Work ring", qty: 1, gross: 2.5, stone: 0.2,
        rate: 100, hmc: 10, taxPct: 3 }));
      const stones = workflow === "polishing" ? [{ barcode: tags[0], ct: "Ct", caratCent: 0.5, pcs: 2,
        purchaseRate: 30, sellingRate: 40 }] : [];
      const issue = { id: `${workflow}-screen-issue`, header: { date: "10/12/2026", movement: "Issue",
        jewellerName: "Sample Jeweller", partyName: "Polishing Party", hasParty: true }, lines, stones };
      assert.equal((await counterCall(issuePath, issue)).status, 403);
      const issued = await adminCall(issuePath, issue);
      assert.equal(issued.status, 200);
      assert.equal(issued.body.document.amount, workflow === "sample" ? 494.4 : 20);
      assert.deepEqual(await adminCall(issuePath, issue), issued);
      assert.equal(issued.body.document.orders[0].reconciliation.pending.netUnits, 46000);
      assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: [tags[0]] })).status, 409);
      const partial = { ...issue, id: `${workflow}-screen-partial`, header: { ...issue.header, movement: "Return" }, lines: [lines[0]] };
      const firstReturn = await adminCall(returnPath, partial);
      assert.equal(firstReturn.status, 200);
      assert.equal(firstReturn.body.document.orders[0].reconciliation.pending.netUnits, 23000);
      assert.deepEqual(await adminCall(returnPath, partial), firstReturn);
      assert.equal((await adminCall(returnPath, { ...partial, id: `${workflow}-screen-extra` })).status, 409);
      assert.equal((await stock(tags[0])).closing, 2.3);
      assert.equal((await stock(tags[1])).closing, 0);
      const final = await adminCall(returnPath, { ...partial, id: `${workflow}-screen-final`, lines: [lines[1]], stones: [] });
      assert.equal(final.status, 200);
      assert.deepEqual(final.body.document.orders[0].reconciliation.pending, { count: 0, grossUnits: 0, stoneUnits: 0, netUnits: 0 });
      assert.equal((await adminCall(`${issuePath}/${issue.id}`)).body.document.orders[0].reconciliation.returned.netUnits, 46000);
      for (const barcode of tags) assert.deepEqual((await history(barcode)).map(({ kind }) => kind), ["receipt", "work-issue", "work-return"]);
    }
    const depositPath = `${api}/stock-documents/gold-deposit`;
    const withdrawalPath = `${api}/stock-documents/gold-withdrawal`;
    const goldHeader = { entryNo: "", refNo: "Gold QA", date: "2026-12-10", time: "10:00",
      partyName: "Customer", preparedBy: "Manager", remarks: "", dueDate: "2026-12-20", byAmount: false };
    const goldLine = { itemId: "OG", itemName: "Old gold", gross: 10, stone: 1, mudless: 0.5, touch: 90, rate: 100 };
    const deposit = { id: "qa-gold-deposit", header: goldHeader, lines: [goldLine] };
    assert.equal((await counterCall(depositPath, deposit)).status, 403);
    const deposited = await adminCall(depositPath, deposit);
    assert.equal(deposited.status, 200);
    assert.deepEqual(await adminCall(depositPath, deposit), deposited);
    assert.deepEqual(await adminCall(`${depositPath}/${deposit.id}`), deposited);
    const depositRecord = deposited.body.document;
    assert.deepEqual([depositRecord.financials.totalWeight, depositRecord.financials.totalAmount, depositRecord.balance.net],
      [7.65, 765, 8.5]);
    const depositBarcode = depositRecord.stock[0].barcode;
    assert.equal((await stock(depositBarcode)).closing, 8.5);
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: [depositBarcode] })).status, 409);
    const withdrawal = { id: "qa-gold-withdrawal", header: goldHeader,
      lines: [{ ...goldLine, gross: 4, stone: 0.4, mudless: 0.1 }] };
    assert.equal((await adminCall(withdrawalPath, { ...withdrawal, header: { ...goldHeader, partyName: "Supplier" } })).status, 409);
    assert.equal((await adminCall(withdrawalPath, { ...withdrawal, lines: [{ ...goldLine, gross: 15 }] })).status, 409);
    const withdrawn = await adminCall(withdrawalPath, withdrawal);
    assert.equal(withdrawn.status, 200);
    assert.deepEqual(await adminCall(withdrawalPath, withdrawal), withdrawn);
    assert.equal((await adminCall(withdrawalPath, { ...withdrawal, lines: [{ ...goldLine, gross: 7 }] })).status, 409);
    const { balance } = withdrawn.body.document;
    assert.deepEqual([balance.gross, balance.stone, balance.net, balance.partyWeight, balance.amount], [6, 0.6, 5, 4.5, 450]);
    assert.equal((await stock(depositBarcode)).closing, 5);
    const undoDeposit = `${depositPath}/${deposit.id}/reverse`;
    const undoWithdrawal = `${withdrawalPath}/${withdrawal.id}/reverse`;
    const goldReversal = { reason: "Gold balance rehearsal" };
    assert.equal((await adminCall(undoDeposit, goldReversal)).status, 409);
    const reversedWithdrawal = await adminCall(undoWithdrawal, goldReversal);
    assert.equal(reversedWithdrawal.status, 200);
    assert.deepEqual(await adminCall(undoWithdrawal, goldReversal), reversedWithdrawal);
    assert.equal((await stock(depositBarcode)).closing, 8.5);
    const reversedDeposit = await adminCall(undoDeposit, goldReversal);
    assert.equal(reversedDeposit.status, 200);
    assert.deepEqual(await adminCall(undoDeposit, goldReversal), reversedDeposit);
    assert.equal((await stock(depositBarcode)).closing, 0);
    assert.deepEqual((await history(depositBarcode)).map(({ kind, after }) => [kind, after.net, after.partyWeight]), [
      ["gold-deposit", 8.5, 7.65], ["gold-withdrawal", 5, 4.5],
      ["gold-withdrawal-reversal", 8.5, 7.65], ["gold-deposit-reversal", 0, 0]
    ]);
    const amountDeposit = await adminCall(depositPath, { ...deposit, id: "qa-gold-by-amount",
      header: { ...goldHeader, byAmount: true }, lines: [{ ...goldLine, gross: 0, stone: 0, mudless: 0, amount: 900 }] });
    assert.equal(amountDeposit.status, 200);
    assert.deepEqual([amountDeposit.body.document.balance.net, amountDeposit.body.document.financials.totalWeight,
      amountDeposit.body.document.financials.totalAmount], [10, 9, 900]);

    const diamondPath = `${api}/diamond-purchases`;
    const diamondHeader = { date: "2026-12-10", partyId: "Supplier", invoiceNo: "DMD-QA",
      gstPct: 3, cashPayment: 500 };
    const ornament = { barcode: "DMD-ORM-QA", itemName: "Sample ornament", nos: 1, gross: 2.5, stone: 0.25,
      goldRate: 1000, stonePrice: 100, va: 0, purMc: 0, salesType: "Weight" };
    const linkedDiamond = { barcode: ornament.barcode, caratCent: 40, ct: "Cnt", pcs: 2, purchaseRate: 10 };
    const diamondReceipt = { id: "diamond-qa", header: diamondHeader, ornaments: [ornament], stones: [linkedDiamond] };
    assert.equal((await counterCall(`${diamondPath}/diamond`, diamondReceipt)).status, 403);
    const diamondPosted = await adminCall(`${diamondPath}/diamond`, diamondReceipt);
    assert.equal(diamondPosted.status, 200);
    assert.equal(diamondPosted.body.document.financials.invoiceTotal, 2755.25);
    assert.equal(diamondPosted.body.document.financials.gst, 80.25);
    assert.deepEqual(await adminCall(`${diamondPath}/diamond`, diamondReceipt), diamondPosted);
    assert.deepEqual(await adminCall(`${diamondPath}/diamond/diamond-qa`), diamondPosted);
    const ornamentStock = await stock(ornament.barcode);
    assert.deepEqual([ornamentStock.closing, ornamentStock.carats, ornamentStock.pieces], [2.25, 0.4, 2]);
    const stoneOnly = { id: "stone-qa", header: { ...diamondHeader, cashPayment: 0 },
      ornaments: [], stones: [{ barcode: "DMD-LOOSE-QA", itemName: "Loose diamonds", nos: 1,
        ct: "Ct", caratCent: 0.35, pcs: 3, purchaseRate: 1000 }] };
    const stonePosted = await adminCall(`${diamondPath}/stone`, stoneOnly);
    assert.equal(stonePosted.status, 200);
    assert.equal(stonePosted.body.document.financials.invoiceTotal, 350);
    assert.deepEqual(await adminCall(`${diamondPath}/stone`, stoneOnly), stonePosted);
    const loose = await stock("DMD-LOOSE-QA");
    assert.deepEqual([loose.gross, loose.carats, loose.pieces], [0, 0.35, 3]);
    assert.equal((await adminCall(`${api}/stock-intakes`, { id: "colliding", kind: "receipt", reference: "Wrong stock",
      tags: [{ ...tags[0], barcode: "DMD-LOOSE-QA" }] })).status, 409);
    const diamondSalePath = `${diamondPath}/sale`;
    const cashLedgerPath = `${api}/cash-ledger`;
    const cashRowsFor = async (id) => (await adminCall(cashLedgerPath)).body.rows.filter((row) => row.reference === id);
    const cashMovements = async (id) => (await cashRowsFor(id)).sort((a, b) => a.reversal - b.reversal)
      .map(({ debitPaise, creditPaise, reversal }) => [debitPaise, creditPaise, reversal]);
    const diamondSale = { id: "diamond-sale-qa", header: { date: diamondHeader.date, customerId: "Customer",
      gstPct: 3, cash: 100, discount: 5, paymentMode: "Credit" },
    ornaments: [{ barcode: "dmd-loose-qa", qty: 1, gross: 0, diamondWtCent: 35, crtCentRate: 10 }], stones: [] };
    assert.equal((await counterCall(diamondSalePath, { ...diamondSale, id: "partial-diamond-sale",
      ornaments: [{ ...diamondSale.ornaments[0], diamondWtCent: 30 }] })).status, 409);
    assert.equal((await counterCall(diamondSalePath, { ...diamondSale, id: "bad-cash-date",
      header: { ...diamondSale.header, date: "31/02/2026" } })).status, 400);
    assert.deepEqual(await cashRowsFor("bad-cash-date"), []);
    assert.equal((await counterCall(`${diamondSalePath}/bad-cash-date`)).status, 404);
    assert.deepEqual(await stock("DMD-LOOSE-QA"), loose);
    const postedDiamondSale = await counterCall(diamondSalePath, diamondSale);
    assert.equal(postedDiamondSale.status, 200);
    const { financials: saleTotals } = postedDiamondSale.body.document;
    assert.deepEqual([saleTotals.salesTotal, saleTotals.gstAmount, saleTotals.billAmount, saleTotals.balance], [350, 10.5, 355.5, 255.5]);
    assert.deepEqual(await adminCall(`${diamondSalePath}/diamond-sale-qa`), postedDiamondSale);
    assert.deepEqual(await counterCall(diamondSalePath, diamondSale), postedDiamondSale);
    assert.equal((await counterCall(cashLedgerPath)).status, 403);
    assert.deepEqual(await cashMovements(diamondSale.id), [[10000, 0, 0]]);
    const saleJournalId = postedDiamondSale.body.document.cashJournalId;
    assert.equal(typeof saleJournalId, "string");
    const saleJournal = (await adminCall(`${api}/journal/${saleJournalId}`)).body.journal;
    assert.deepEqual(saleJournal.lines.map(({ account, debitPaise, creditPaise }) => [account, debitPaise, creditPaise]), [
      ["Cash in Hand", 10000, 0], ["Diamond Customer Settlements", 0, 10000]
    ]);
    assert.equal((await adminCall(`${api}/journal/${saleJournalId}/reverse`, { reason: "Use source document" })).status, 409);
    assert.equal((await counterCall(diamondSalePath, { ...diamondSale, id: "double-diamond-sale" })).status, 409);
    const soldDiamond = await stock("DMD-LOOSE-QA");
    assert.deepEqual([soldDiamond.status, soldDiamond.carats, soldDiamond.pieces], ["Sold", 0, 0]);
    const reverseDiamondSale = `${diamondSalePath}/diamond-sale-qa/reverse`;
    const diamondReversal = { reason: "Diamond sale rehearsal" };
    assert.equal((await counterCall(reverseDiamondSale, diamondReversal)).status, 403);
    const reversedDiamondSale = await adminCall(reverseDiamondSale, diamondReversal);
    assert.equal(reversedDiamondSale.status, 200);
    assert.deepEqual(await adminCall(reverseDiamondSale, diamondReversal), reversedDiamondSale);
    assert.deepEqual(reversedDiamondSale.body.document.financials, saleTotals);
    assert.deepEqual(await cashMovements(diamondSale.id), [[10000, 0, 0], [0, 10000, 1]]);
    assert.deepEqual(await stock("DMD-LOOSE-QA"), loose);

    const refundTag = "DMD-REFUND-QA";
    const secondRefundTag = "DMD-REFUND-B";
    assert.equal((await adminCall(`${diamondPath}/stone`, { ...stoneOnly, id: "refund-receipt",
      stones: [refundTag, secondRefundTag].map((barcode) => ({ ...stoneOnly.stones[0], barcode }))
    })).status, 200);
    const refundSale = { ...diamondSale, id: "refundable-diamond-sale",
      header: { ...diamondSale.header, discount: 0, cash: 721, paymentMode: "Cash" },
      ornaments: [refundTag, secondRefundTag].map((barcode) => ({ ...diamondSale.ornaments[0], barcode })) };
    assert.equal((await counterCall(diamondSalePath, refundSale)).status, 200);
    const refundPath = `${diamondPath}/sale-return`;
    const refund = { id: "diamond-refund", header: { date: diamondHeader.date, invoiceNo: refundSale.id,
      returnType: "Sales Return", addToStock: true, gstPct: 0, taxPct: 3, cashPayment: 100 },
    ornaments: [{ barcode: refundTag, nos: 1, gross: 0, stone: 0, dmdWgt: 35, stnSPrice: 10 }], stones: [] };
    const postedRefund = await counterCall(refundPath, refund);
    assert.equal(postedRefund.status, 200);
    const refundTotals = postedRefund.body.document.financials;
    assert.deepEqual([refundTotals.invoiceTotal, refundTotals.gst, refundTotals.cashPayment, refundTotals.balance],
      [360.5, 10.5, 100, 260.5]);
    assert.deepEqual(await adminCall(`${refundPath}/${refund.id}`), postedRefund);
    assert.deepEqual(await counterCall(refundPath, refund), postedRefund);
    assert.deepEqual(await cashMovements(refund.id), [[0, 10000, 0]]);
    assert.equal((await adminCall(`${api}/reconciliation`)).body.reconciliation.journalBalances
      .find(({ account }) => account === "Cash in Hand").balancePaise, 62100);
    const returnedDiamond = await stock(refundTag);
    assert.deepEqual([returnedDiamond.status, returnedDiamond.carats, returnedDiamond.pieces], ["Available", 0.35, 3]);
    assert.equal((await counterCall(refundPath, { ...refund, id: "duplicate-refund" })).status, 409);
    assert.equal((await adminCall(`${diamondSalePath}/${refundSale.id}/reverse`, diamondReversal)).status, 409);
    assert.deepEqual(await cashMovements(refundSale.id), [[72100, 0, 0]]);
    const heldRefund = { ...refund, id: "diamond-refund-no-intake",
      header: { ...refund.header, cashPayment: 360.5, addToStock: false },
      ornaments: [{ ...refund.ornaments[0], barcode: secondRefundTag }] };
    assert.equal((await counterCall(refundPath, { ...heldRefund, header: { ...heldRefund.header, cashPayment: 400 } })).status, 400);
    assert.equal((await counterCall(refundPath, heldRefund)).body.document.financials.balance, 0);
    const keptOut = await stock(secondRefundTag);
    assert.deepEqual([keptOut.status, keptOut.carats, keptOut.pieces], ["Sold", 0, 0]);
    const reverseRefund = `${refundPath}/${refund.id}/reverse`;
    assert.equal((await counterCall(reverseRefund, diamondReversal)).status, 403);
    const resale = { ...refundSale, id: "resold-returned-diamond", ornaments: [refundSale.ornaments[0]],
      header: { ...refundSale.header, paymentMode: "Bank" } };
    assert.equal((await counterCall(diamondSalePath, resale)).status, 200);
    assert.deepEqual(await cashRowsFor(resale.id), []);
    assert.equal((await adminCall(reverseRefund, diamondReversal)).status, 409);
    assert.equal((await adminCall(`${diamondSalePath}/${resale.id}/reverse`, diamondReversal)).status, 200);
    const reversedRefund = await adminCall(reverseRefund, diamondReversal);
    assert.equal(reversedRefund.status, 200);
    assert.deepEqual(await adminCall(reverseRefund, diamondReversal), reversedRefund);
    assert.deepEqual(reversedRefund.body.document.financials, refundTotals);
    assert.deepEqual(await cashMovements(refund.id), [[0, 10000, 0], [10000, 0, 1]]);
    const undoneRefundStock = await stock(refundTag);
    assert.deepEqual([undoneRefundStock.status, undoneRefundStock.carats, undoneRefundStock.pieces], ["Sold", 0, 0]);
    assert.equal((await adminCall(`${refundPath}/${heldRefund.id}/reverse`, diamondReversal)).status, 200);
    assert.deepEqual(await cashMovements(heldRefund.id), [[0, 36050, 0], [36050, 0, 1]]);
    assert.equal((await adminCall(`${diamondSalePath}/${refundSale.id}/reverse`, diamondReversal)).status, 200);
    const noCashSale = { ...refundSale, id: "diamond-sale-no-cash",
      header: { ...refundSale.header, cash: 0, paymentMode: "Credit" } };
    assert.equal((await counterCall(diamondSalePath, noCashSale)).status, 200);
    assert.deepEqual(await cashRowsFor(noCashSale.id), []);
    assert.equal((await adminCall(`${diamondSalePath}/${noCashSale.id}/reverse`, diamondReversal)).status, 200);
    const reconciledCash = (await adminCall(`${api}/reconciliation`)).body.reconciliation.journalBalances;
    assert.deepEqual(reconciledCash.filter(({ account }) => ["Cash in Hand", "Diamond Customer Settlements"].includes(account))
      .map(({ account, balancePaise }) => [account, balancePaise]), [
      ["Cash in Hand", 0], ["Diamond Customer Settlements", 0]
    ]);
    assert.deepEqual((await history(refundTag)).filter(({ kind }) => kind.startsWith("diamond-sale-return"))
      .map(({ kind, after }) => [kind, after.carats, after.pieces]),
    [["diamond-sale-return", 0.35, 3], ["diamond-sale-return-reversal", 0, 0]]);
    assert.deepEqual((await history(secondRefundTag)).filter(({ kind }) => kind.startsWith("diamond-sale-return"))
      .map(({ kind, after }) => [kind, after.carats, after.pieces]),
    [["diamond-sale-return", 0, 0], ["diamond-sale-return-reversal", 0, 0]]);

    const smithBarcode = "DMD-SMITH-QA";
    const smithReceipt = { ...stoneOnly, id: "smith-diamond-receipt",
      header: { ...stoneOnly.header, partyId: "Smith", postToSmith: true },
      stones: [{ ...stoneOnly.stones[0], barcode: smithBarcode }] };
    const smithPosted = await adminCall(`${diamondPath}/stone`, smithReceipt);
    assert.equal(smithPosted.status, 200);
    assert.deepEqual(await adminCall(`${diamondPath}/stone`, smithReceipt), smithPosted);
    const heldDiamond = await stock(smithBarcode);
    assert.deepEqual([heldDiamond.stockLocation, heldDiamond.carats, heldDiamond.pieces], ["Smith Sample edited", 0.35, 3]);
    assert.equal((await counterCall(diamondSalePath, { ...diamondSale, id: "sale-while-held",
      ornaments: [{ ...diamondSale.ornaments[0], barcode: smithBarcode }] })).status, 409);
    const smithTransferPath = `${api}/stock-documents/item-transfer`;
    const releaseSmith = { id: "smith-diamond-in", header: { entryNo: "S1", date: diamondHeader.date, time: "10:00",
      salesman: "Manager", stockLocation: "Smith", remark: "Back from Smith" },
    lines: [{ barcode: smithBarcode, mode: "IN", qty: 1, gross: 0, stone: 0 }] };
    assert.equal((await adminCall(smithTransferPath, { ...releaseSmith, id: "wrong-smith",
      header: { ...releaseSmith.header, stockLocation: "Other Smith" } })).status, 409);
    const released = await adminCall(smithTransferPath, releaseSmith);
    assert.equal(released.status, 200);
    assert.deepEqual(await adminCall(smithTransferPath, releaseSmith), released);
    const releasedDiamond = await stock(smithBarcode);
    assert.deepEqual([releasedDiamond.stockLocation, releasedDiamond.carats, releasedDiamond.pieces], ["Main Stock", 0.35, 3]);
    const smithOut = { ...releaseSmith, id: "smith-diamond-out",
      lines: [{ ...releaseSmith.lines[0], mode: "OUT" }] };
    const sentToSmith = await adminCall(smithTransferPath, smithOut);
    assert.equal(sentToSmith.status, 200);
    assert.deepEqual(await stock(smithBarcode), heldDiamond);
    assert.deepEqual(await adminCall(`${smithTransferPath}/smith-diamond-out`), sentToSmith);
    assert.equal((await adminCall(`${smithTransferPath}/smith-diamond-in/reverse`, diamondReversal)).status, 409);
    assert.equal((await adminCall(`${smithTransferPath}/smith-diamond-out/reverse`, diamondReversal)).status, 200);
    const reverseSmithReceipt = `${diamondPath}/stone/smith-diamond-receipt/reverse`;
    assert.equal((await adminCall(reverseSmithReceipt, diamondReversal)).status, 409);
    const reverseSmithTransfer = `${smithTransferPath}/smith-diamond-in/reverse`;
    const revertedSmithTransfer = await adminCall(reverseSmithTransfer, diamondReversal);
    assert.equal(revertedSmithTransfer.status, 200);
    assert.deepEqual(await adminCall(reverseSmithTransfer, diamondReversal), revertedSmithTransfer);
    assert.deepEqual(await stock(smithBarcode), heldDiamond);
    assert.equal((await adminCall(reverseSmithReceipt, diamondReversal)).status, 200);
    assert.deepEqual((await history(smithBarcode)).map(({ kind, after }) => [kind, after.carats, after.pieces]), [
      ["diamond-purchase-receipt", 0.35, 3], ["smith-transfer-out", 0.35, 3], ["smith-transfer-in", 0.35, 3],
      ["smith-transfer-out", 0.35, 3], ["smith-transfer-out-reversal", 0.35, 3],
      ["smith-transfer-in-reversal", 0.35, 3], ["smith-transfer-out-reversal", 0.35, 3], ["diamond-purchase-receipt-reversal", 0, 0]
    ]);
    const diamondReturn = { id: "diamond-return-qa", header: { ...diamondHeader, cashPayment: 0 },
      ornaments: [ornament], stones: [linkedDiamond, ...stoneOnly.stones] };
    assert.equal((await adminCall(`${diamondPath}/diamond-return`, {
      ...diamondReturn, id: "partial-diamond-qa", stones: [{ ...linkedDiamond, pcs: 1 }]
    })).status, 409);
    const diamondReturned = await adminCall(`${diamondPath}/diamond-return`, diamondReturn);
    assert.equal(diamondReturned.status, 200);
    assert.equal(diamondReturned.body.document.financials.invoiceTotal, 3115.75);
    assert.deepEqual(await adminCall(`${diamondPath}/diamond-return`, diamondReturn), diamondReturned);
    for (const barcode of [ornament.barcode, "DMD-LOOSE-QA"]) {
      const state = await stock(barcode);
      assert.deepEqual([state.closing, state.carats, state.pieces], [0, 0, 0]);
    }
    assert.equal((await adminCall(`${diamondPath}/diamond/diamond-qa/reverse`, { reason: "Return still active" })).status, 409);
    for (const [kind, id] of [["diamond-return", "diamond-return-qa"], ["stone", "stone-qa"], ["diamond", "diamond-qa"]]) {
      const route = `${diamondPath}/${kind}/${id}/reverse`;
      const reversed = await adminCall(route, { reason: "Test reversal" });
      assert.equal(reversed.status, 200);
      assert.deepEqual(await adminCall(route, { reason: "Test reversal" }), reversed);
      if (kind === "diamond-return") {
        assert.deepEqual(await stock(ornament.barcode), ornamentStock);
        assert.deepEqual(await stock("DMD-LOOSE-QA"), loose);
      }
    }
    assert.deepEqual((await history("DMD-LOOSE-QA")).map(({ kind, after }) => [kind, after.carats, after.pieces]), [
      ["diamond-purchase-receipt", 0.35, 3], ["diamond-sale", 0, 0], ["diamond-sale-reversal", 0.35, 3],
      ["diamond-purchase-return", 0, 0],
      ["diamond-purchase-return-reversal", 0.35, 3], ["diamond-purchase-receipt-reversal", 0, 0]
    ]);
    const transferPath = `${api}/stock-documents/item-transfer`;
    const transfer = { id: "out-transfer", header: { entryNo: "T1", date: "10/12/2026", time: "10:00",
      salesman: "Manager", stockLocation: "Showcase", remark: "Move display stock" },
      lines: [{ barcode: "FULL-A", mode: "OUT", qty: 1, gross: 1, stone: 0 }] };
    const baseline = await stock("FULL-A");
    const moved = await adminCall(transferPath, transfer);
    assert.equal(moved.status, 200);
    assert.deepEqual(await adminCall(transferPath, transfer), moved);
    assert.deepEqual(await stock("FULL-A"), { ...baseline, stockLocation: "Showcase" });
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: ["FULL-A"] })).status, 409);
    const incoming = { ...transfer, id: "in-transfer", lines: [{ ...transfer.lines[0], mode: "IN" }] };
    assert.equal((await adminCall(transferPath, incoming)).status, 200);
    assert.deepEqual(await stock("FULL-A"), baseline);
    assert.equal((await adminCall(`${transferPath}/out-transfer/reverse`, { reason: "Undo" })).status, 409);
    for (const id of ["in-transfer", "out-transfer"]) {
      const reversePath = `${transferPath}/${id}/reverse`;
      const reversal = await adminCall(reversePath, { reason: "Undo" });
      assert.equal(reversal.status, 200);
      assert.deepEqual(await adminCall(reversePath, { reason: "Undo" }), reversal);
    }
    assert.deepEqual(await stock("FULL-A"), baseline);
    const transfers = (await history("FULL-A")).filter(({ kind }) => kind.startsWith("item-transfer"));
    assert.deepEqual(transfers.map(({ before, after }) => [before.location, after.location]), [
      ["Main Stock", "Showcase"], ["Showcase", "Main Stock"], ["Main Stock", "Showcase"], ["Showcase", "Main Stock"]
    ]);
    const lookupEdit = `${api}/barcode-edit?barcode=FULL-A`;
    const edits = `${api}/stock-documents/barcode-edit`;
    assert.equal((await counterCall(lookupEdit)).status, 403);
    const sourceEdit = (await adminCall(lookupEdit)).body.edit;
    const { barcode, revision, correction, available, itemName, itemId, qty, gross, stone, ...details } = sourceEdit;
    const edit = { id: "barcode-edit-1", header: { date: "10/12/2026" }, lines: [{
      barcode, revision, correction, qty, expectedGross: gross, expectedStone: stone, gross: 1.0251, stone: 0.02,
      details: { ...details, description: "Reweighed", va: 2, stoneCharge: 5 }
    }] };
    const edited = await adminCall(edits, edit);
    assert.equal(edited.status, 200);
    assert.deepEqual(await adminCall(edits, edit), edited);
    assert.equal((await adminCall(edits, { ...edit, id: "stale-edit" })).status, 409);
    const editedStock = await stock(barcode);
    assert.equal(editedStock.closing, 1.0051);
    assert.equal(editedStock.description, "Reweighed");
    assert.equal(editedStock.va, 2);
    assert.equal(editedStock.stoneCharge, 5);
    const repriced = (await counterCall(`${api}/sale-preview`, { barcodes: [barcode] })).body.preview.lines[0];
    assert.equal(repriced.gross, 1.0251);
    assert.equal(repriced.stoneCharge, 5);
    const reverseEdit = `${edits}/barcode-edit-1/reverse`;
    const restoredEdit = await adminCall(reverseEdit, { reason: "Reweigh cancelled" });
    assert.equal(restoredEdit.status, 200);
    assert.deepEqual(await adminCall(reverseEdit, { reason: "Reweigh cancelled" }), restoredEdit);
    const revertedStock = await stock(barcode);
    assert.equal(revertedStock.closing, 1);
    assert.equal(revertedStock.description, baseline.description);
    assert.equal(revertedStock.va, baseline.va);
    assert.equal(revertedStock.stoneCharge, baseline.stoneCharge);
    assert.equal(revertedStock.addition - revertedStock.deduction, 1);
    const auditEdits = (await history(barcode)).filter(({ kind }) => kind.startsWith("barcode-edit"));
    assert.deepEqual(auditEdits.map(({ kind, before, after }) => [kind, before.gross, after.gross]),
      [["barcode-edit", 1, 1.0251], ["barcode-edit-reversal", 1.0251, 1]]);
    assert.ok(auditEdits[0].fields.includes("description"));

    const pairTag = { barcode: "PAIR-1", qty: 2, itemName: "Pair of earrings", grossUnits: 20500, stoneUnits: 500,
      ratePaise: 100000, taxBasisPoints: 300, details: { entryDate: "2026-12-10" } };
    const pairReceipt = { id: "receipt-pair", reference: "Pair rehearsal", kind: "receipt", tags: [pairTag] };
    const pairIntake = await adminCall(`${api}/stock-intakes`, pairReceipt);
    assert.equal(pairIntake.status, 200);
    assert.deepEqual(await adminCall(`${api}/stock-intakes`, pairReceipt), pairIntake);
    assert.equal((await stock("PAIR-1")).qty, 2);
    assert.equal((await stock("PAIR-1")).closing, 2);
    const pairSource = (await adminCall(`${api}/barcode-edit?barcode=PAIR-1`)).body.edit;
    const pairDetails = Object.fromEntries(Object.keys(details).map((key) => [key, pairSource[key]]));
    const pairEdit = { id: "edit-pair", header: { date: "10/12/2026" }, lines: [{
      barcode: "PAIR-1", revision: pairSource.revision, correction: pairSource.correction, qty: 2,
      expectedGross: 2.05, expectedStone: 0.05, gross: 2.15, stone: 0.05, details: pairDetails
    }] };
    assert.equal((await adminCall(edits, { ...pairEdit, lines: [{ ...pairEdit.lines[0], qty: 1 }] })).status, 400);
    const editedPair = await adminCall(edits, pairEdit);
    assert.equal(editedPair.status, 200);
    assert.deepEqual(await adminCall(edits, pairEdit), editedPair);
    assert.equal((await stock("PAIR-1")).qty, 2);
    assert.equal((await stock("PAIR-1")).closing, 2.1);
    const pairQuote = (await counterCall(`${api}/sale-preview`, { barcodes: ["PAIR-1"] })).body.preview;
    assert.equal(pairQuote.lines[0].qty, 2);
    assert.equal(pairQuote.totalPaise, 216300);
    const pairSale = { id: "sale-pair", barcodes: ["PAIR-1"], quote: pairQuote.quote };
    const soldPair = await counterCall(`${api}/sales`, pairSale);
    assert.equal(soldPair.status, 200);
    assert.deepEqual(await counterCall(`${api}/sales`, pairSale), soldPair);
    assert.equal((await stock("PAIR-1")).qty, 0);
    assert.equal((await stock("PAIR-1")).closing, 0);
    const printPair = (await counterCall(`${api}/sales/sale-pair/print`)).body;
    assert.match(printPair, /Pair of earrings · PAIR-1<\/td><td>2<\/td>/);
    assert.match(printPair, /₹2,163\.00/);
    assert.equal((await adminCall(`${edits}/edit-pair/reverse`, { reason: "Undo pair edit" })).status, 409);
    const pairSaleReverse = `${api}/sales/sale-pair/reverse`;
    const reversedPair = await adminCall(pairSaleReverse, { reason: "Sale cancelled" });
    assert.equal(reversedPair.status, 200);
    assert.deepEqual(await adminCall(pairSaleReverse, { reason: "Sale cancelled" }), reversedPair);
    assert.equal((await stock("PAIR-1")).qty, 2);
    assert.equal((await stock("PAIR-1")).closing, 2.1);
    assert.equal((await adminCall(`${edits}/edit-pair/reverse`, { reason: "Undo pair edit" })).status, 200);
    assert.equal((await stock("PAIR-1")).qty, 2);
    assert.equal((await stock("PAIR-1")).closing, 2);
    assert.deepEqual((await history("PAIR-1")).map(({ kind, after }) => [kind, after.qty]), [
      ["receipt", 2], ["barcode-edit", 2], ["sale", 0], ["sale-reversal", 2], ["barcode-edit-reversal", 2]
    ]);
    assert.equal((await adminCall(`${api}/stock-intakes/receipt-pair/reverse`, { reason: "Later sale exists" })).status, 409);
    const sparePair = { ...pairReceipt, id: "spare-pair", reference: "Unused pair", tags: [{
      ...pairTag, barcode: "PAIR-2", details: { entryDate: "2026-12-10" }
    }] };
    assert.equal((await adminCall(`${api}/stock-intakes`, sparePair)).status, 200);
    const spareReverse = `${api}/stock-intakes/spare-pair/reverse`;
    const removedPair = await adminCall(spareReverse, { reason: "Incorrect receipt" });
    assert.equal(removedPair.status, 200);
    assert.deepEqual(await adminCall(spareReverse, { reason: "Incorrect receipt" }), removedPair);
    assert.equal((await stock("PAIR-2")).qty, 0);
    assert.equal((await stock("PAIR-2")).closing, 0);
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: ["PAIR-2"] })).status, 409);
    assert.deepEqual((await history("PAIR-2")).map(({ kind, before, after }) => [kind, before.qty, after.qty]),
      [["receipt", 0, 2], ["receipt-reversal", 2, 0]]);
    assert.deepEqual((await adminCall(`${api}/reconciliation`)).body.reconciliation.exceptions, []);
  } finally {
    if (app) await app.stop();
    await rm(folder, { recursive: true, force: true });
  }
});
