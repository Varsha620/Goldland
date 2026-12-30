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
    dropNextSaleResponse() {
      dropSaleResponse = true;
    },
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

test("two billing counters and one office reconcile concurrent sales after recovery", { timeout: 45000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "goldland-multi-counter-"));
  const database = join(folder, "office.sqlite");
  const restored = join(folder, "restored.sqlite");
  const archive = join(folder, "pilot.glbk");
  const keyFile = join(folder, "pilot.recovery-key");
  const accounts = [["billing-a", "billing"], ["billing-b", "billing"], ["office", "admin"]];
  let app;
  const signIn = async ([username]) => {
    const result = await app.call("/api/staff/sign-in", { body: { username, password } });
    assert.equal(result.status, 204);
    assert.ok(result.cookie);
    return result.cookie;
  };
  const call = (cookie, path, body) => app.call(`${api}/${path}`, { cookie, body });
  const snapshot = async (office) => {
    const paths = ["reconciliation", "sales", "account-ledger", "stock-register"];
    const results = await Promise.all(paths.map((path) => call(office, path)));
    for (const result of results) assert.equal(result.status, 200);
    return Object.fromEntries(paths.map((path, index) => [path, results[index].body]));
  };
  try {
    app = await startRehearsal(database);
    for (const [username, role] of accounts) await app.auth.createAccount({ username, password, role });
    const [billingA, billingB, office] = await Promise.all(accounts.map(signIn));
    const tag = { itemName: "Rehearsal ring", grossUnits: 10000, stoneUnits: 0, ratePaise: 100000 };
    const barcodes = ["QA-A", "QA-B", "QA-SHARED", "QA-DROP"];
    const intake = { id: "opening", kind: "opening", reference: "Counter rehearsal", tags: barcodes.map((barcode) => ({ ...tag, barcode })) };
    assert.equal((await call(office, "stock-intakes", intake)).status, 200);
    assert.equal((await call(office, "stock-intakes", { ...intake, id: "duplicate-intake" })).status, 409);

    const quote = async (cookie, id, barcode) => {
      const selection = { barcodes: [barcode] };
      const result = await call(cookie, "sale-preview", selection);
      assert.equal(result.status, 200);
      assert.equal(result.body.preview.totalPaise, 100000);
      return { ...selection, id, quote: result.body.preview.quote, payment: { cash: 60000, card: 40000 } };
    };
    const postPair = (first, second) => Promise.all([call(billingA, "sales", first), call(billingB, "sales", second)]);
    const ownSales = await Promise.all([quote(billingA, "sale-a", "QA-A"), quote(billingB, "sale-b", "QA-B")]);
    const ownResults = await postPair(...ownSales);
    assert.deepEqual(ownResults.map(({ status }) => status), [200, 200]);
    assert.deepEqual(await postPair(...ownSales), ownResults);

    const competingSales = await Promise.all([quote(billingA, "claim-a", "QA-SHARED"), quote(billingB, "claim-b", "qa-shared")]);
    const claims = await postPair(...competingSales);
    assert.deepEqual(claims.map(({ status }) => status).sort(), [200, 409]);
    assert.deepEqual(await postPair(...competingSales), claims);

    const dropped = await quote(billingB, "sale-drop", "QA-DROP");
    app.dropNextSaleResponse();
    await assert.rejects(call(billingB, "sales", dropped), { code: "ECONNRESET" });
    const recovered = await call(office, "sales/sale-drop");
    assert.equal(recovered.status, 200);
    assert.deepEqual(await call(billingB, "sales", dropped), recovered);
    const print = await call(billingB, "sales/sale-drop/print");
    assert.equal(print.status, 200);
    const before = await snapshot(office);
    const { sales, stock, paymentTotalsPaise } = before.reconciliation.reconciliation;
    assert.deepEqual(sales, { posted: 4, reversed: 0, invoicedPaise: 400000, receivedPaise: 400000, duePaise: 0, refundDuePaise: 0 });
    assert.deepEqual(paymentTotalsPaise, { cash: 240000, gpay: 0, card: 160000, bank: 0, other: 0 });
    assert.equal(stock.soldTags, 4);
    assert.equal(stock.availableTags, 0);
    assert.deepEqual(before["stock-register"].stock.map(({ closing }) => closing), [0, 0, 0, 0]);
    for (const invoice of before.sales.sales) {
      const rows = before["account-ledger"].rows.filter(({ reference }) => reference === invoice.id);
      const netByAccount = {};
      for (const { account, debitPaise, creditPaise } of rows) {
        netByAccount[account] = (netByAccount[account] || 0) + debitPaise - creditPaise;
      }
      assert.equal(rows.reduce((sum, row) => sum + row.debitPaise, 0), 200000);
      assert.equal(rows.reduce((sum, row) => sum + row.creditPaise, 0), 200000);
      assert.deepEqual(netByAccount, { "Walk-in Customer Settlements": 0, Sales: -100000, "Cash in Hand": 60000, "Card Clearing": 40000 });
    }

    await app.stop();
    app = null;
    app = await startRehearsal(database);
    assert.deepEqual(await snapshot(office), before);
    assert.deepEqual(await call(billingA, "sales", ownSales[0]), ownResults[0]);
    assert.deepEqual(await call(billingB, "sales", dropped), recovered);
    await createRecoveryKey(keyFile);
    await backUpPilot({ source: database, destination: archive, keyFile });
    await app.stop();
    app = null;
    await restorePilot({ source: archive, destination: restored, keyFile });

    app = await startRehearsal(restored);
    for (const cookie of [billingA, billingB, office]) assert.equal((await call(cookie, "sales")).status, 401);
    const [newBillingA, newBillingB, newOffice] = await Promise.all(accounts.map(signIn));
    assert.deepEqual(await call(newBillingA, "sales", ownSales[0]), ownResults[0]);
    assert.deepEqual(await call(newBillingB, "sales", dropped), recovered);
    assert.deepEqual(await call(newBillingB, "sales/sale-drop/print"), print);
    assert.deepEqual(await snapshot(newOffice), before);
  } finally {
    if (app) await app.stop();
    await rm(folder, { recursive: true, force: true });
  }
});

test("two-session pilot rehearsal survives a lost response, restart and encrypted restore", { timeout: 45000 }, async () => {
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
    for (const type of ["Customer", "Supplier", "Smith", "Refiner", "Jeweller"]) {
      data.parties.push({ id: type, customerCode: type, type, name: type + " Sample" });
    }
    data.staffs.push({ staffId: "EMP-1", name: "Sample Employee" });
    data.itemMasters.push({ itemId: "RING", itemName: "Gold ring" });
    data.itemCategories.products.push({ id: "Gold", name: "Gold" });
    data.miscellaneous.areas.push({ id: "AREA-1", name: "Sample Area" });
    data.accountMasters.push({ accountId: "CASH", accountName: "Cash" });
    data.accountMasters.push({ accountId: "CASH-HAND", accountName: "Cash in Hand" },
      { accountId: "322", accountName: "Canara Bank Edakkara" });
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
    assert.deepEqual(expected.journalBalances.filter(({ account }) => ["Cash", "Suspense"].includes(account)), [
      { account: "Cash", debitPaise: 25000, creditPaise: 0, balancePaise: 25000 },
      { account: "Suspense", debitPaise: 0, creditPaise: 25000, balancePaise: -25000 }
    ]);
    const initialLedger = (await app.call(`${api}/account-ledger`, { cookie: admin })).body.rows;
    const invoiceNet = (rows) => rows.reduce((balances, { account, debitPaise, creditPaise }) => {
      balances[account] = (balances[account] || 0) + debitPaise - creditPaise;
      return balances;
    }, {});
    assert.deepEqual(invoiceNet(initialLedger.filter(({ reference }) => reference === sale.id)), {
      "Customer Sample edited": 65000, Discount: 10000, Sales: -200000, "Cash in Hand": 50000, "Card Clearing": 75000
    });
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
    const invoiceRows = async (reference) => (await adminCall(`${api}/account-ledger`)).body.rows.filter((row) => row.reference === reference);
    const assertInvoiceReversed = async (reference, rowCount) => {
      const rows = await invoiceRows(reference);
      assert.equal(rows.filter(({ reversal }) => reversal).length, rowCount);
      assert.equal(rows.length, rowCount * 2);
      assert.ok(Object.values(invoiceNet(rows)).every((balance) => balance === 0));
    };
    const purchaseEntries = await invoiceRows(supplierPurchase.reference);
    assert.deepEqual(invoiceNet(purchaseEntries), { "Supplier Sample edited": -140000, Purchase: 190000, "Cash in Hand": -50000 });
    assert.equal(new Set(purchaseEntries.map(({ id }) => id)).size, 1);
    assert.equal((await adminCall(`${api}/journal/${purchaseEntries[0].id}/reverse`, { reason: "Bypass attempt" })).status, 409);
    const independentPurchase = { ...supplierPurchase, id: "purchase-ledger-undo", reference: "Purchase ledger undo",
      lines: [{ ...supplierPurchase.lines[0], barcode: "LEDGER-UNDO" }] };
    assert.equal((await adminCall(`${api}/purchases`, independentPurchase)).status, 200);
    const independentCount = (await invoiceRows(independentPurchase.reference)).length;
    const undoPurchase = `${api}/purchases/${independentPurchase.id}/reverse`;
    const undoPurchaseReason = { reason: "Purchase ledger rehearsal" };
    const reversedIndependent = await adminCall(undoPurchase, undoPurchaseReason);
    assert.equal(reversedIndependent.status, 200);
    assert.deepEqual(await adminCall(undoPurchase, undoPurchaseReason), reversedIndependent);
    await assertInvoiceReversed(independentPurchase.reference, independentCount);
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
    const returnJournal = await invoiceRows("Return 1");
    assert.equal(invoiceNet(returnJournal)["Cash in Hand"], Math.round(returned.body.document.financials.invoiceTotal * 100));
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
    assert.equal((await adminCall(`${api}/reconciliation`)).body.reconciliation.stock.removedTags, 2);
    const reversedReturn = await adminCall(`${purchaseReturnPath}/return-1/reverse`, { reason: "Supplier cancelled" });
    assert.equal(reversedReturn.status, 200);
    assert.deepEqual(await adminCall(`${purchaseReturnPath}/return-1/reverse`, { reason: "Supplier cancelled" }), reversedReturn);
    assert.deepEqual(await adminCall(purchaseReturnPath, purchaseReturn), reversedReturn);
    await assertInvoiceReversed("Return 1", returnJournal.length);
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
    const barcodeListPath = `${api}/stock-register?barcodeDetails=1`;
    const officeBarcodeRows = (await adminCall(barcodeListPath)).body.stock;
    const counterBarcodeRows = (await counterCall(barcodeListPath)).body.stock;
    assert.ok(officeBarcodeRows.find(({ barcode }) => barcode === "PUR-1").barcodeDetails);
    assert.equal(counterBarcodeRows.find(({ barcode }) => barcode === "PUR-1").barcodeDetails, undefined);
    assert.equal((await history("PUR-1")).length, 7);
    assert.equal((await counterCall(`${api}/report-sources/business`)).status, 403);
    const businessReport = (await adminCall(`${api}/report-sources/business`)).body;
    const ledgerReport = (await adminCall(`${api}/report-sources/financial`)).body;
    const stockReport = (await adminCall(`${api}/report-sources/stock`)).body;
    const audited = (await adminCall(`${api}/reconciliation`)).body.reconciliation;
    assert.deepEqual(businessReport.sales.find(({ id }) => id === "sale-1"), recovered.body.sale);
    const sourceSales = businessReport.sales.filter(({ reversal }) => !reversal);
    assert.equal(sourceSales.reduce((sum, row) => sum + row.totalPaise, 0), audited.sales.invoicedPaise);
    assert.equal(sourceSales.reduce((sum, row) => sum + row.payment.receivedPaise, 0), audited.sales.receivedPaise);
    assert.deepEqual(sourceSales.reduce((totals, { payment }) => {
      for (const mode of Object.keys(totals)) totals[mode] += payment.breakup[mode];
      return totals;
    }, { cash: 0, gpay: 0, card: 0, bank: 0, other: 0 }), audited.paymentTotalsPaise);
    assert.deepEqual(businessReport.purchases.find(({ id }) => id === supplierPurchase.id), purchased.body.purchase);
    assert.equal(audited.purchases.invoicedPaise, 190000);
    assert.equal(audited.purchases.paidPaise, 50000);
    assert.equal(audited.purchases.balancePaise, 140000);
    assert.deepEqual(businessReport.purchaseReturns.find(({ id }) => id === purchaseReturn.id), reversedReturn.body.document);
    const reportStockTag = stockReport.stock.find(({ barcode }) => barcode === "PUR-1");
    assert.ok(stockReport.purchaseReceipts.includes(supplierPurchase.id));
    assert.deepEqual(reportStockTag.history, await history("PUR-1"));
    assert.deepEqual({ ...reportStockTag, history: undefined }, { ...await stock("PUR-1"), history: undefined });
    assert.deepEqual(invoiceNet(ledgerReport.ledger), Object.fromEntries(audited.journalBalances
      .map(({ account, balancePaise }) => [account, balancePaise])));
    const ledgerClosingBalances = Object.values(invoiceNet(ledgerReport.ledger));
    assert.equal(ledgerClosingBalances.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0),
      -ledgerClosingBalances.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0));
    assert.deepEqual(audited.exceptions, []);

    const journalBaseline = (await adminCall(`${api}/reconciliation`)).body.reconciliation.journalBalances;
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
    assert.notDeepEqual(beforeReversal.body.reconciliation.journalBalances, journalBaseline);
    assert.equal((await counterCall(reverseVoucher, { reason: "Test reversal" })).status, 403);
    const reversedVoucher = await adminCall(reverseVoucher, { reason: "Test reversal" });
    assert.equal(reversedVoucher.status, 200);
    assert.deepEqual(await adminCall(reverseVoucher, { reason: "Test reversal" }), reversedVoucher);
    assert.deepEqual(reversedVoucher.body.journal.lines, voucherPosted.body.journal.lines);
    const afterReversal = await adminCall(`${api}/reconciliation`);
    assert.deepEqual(afterReversal.body.reconciliation.journalBalances.map(({ account, balancePaise }) => [account, balancePaise]),
      journalBaseline.map(({ account, balancePaise }) => [account, balancePaise]));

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
    assert.deepEqual(invoiceNet(await invoiceRows("trade-bill")), {
      "Walk-in Customer Settlements": 136000, "Exchange Stock": 20000, Sales: -200000, "Output Tax": -6000, "Cash in Hand": 50000
    });
    assert.deepEqual(invoiceNet(await invoiceRows("trade-partial")), {
      "Walk-in Customer Settlements": -103000, Sales: 100000, "Output Tax": 3000
    });
    assert.deepEqual(invoiceNet(await invoiceRows("full-return")), {
      "Walk-in Customer Settlements": -206000, Sales: 200000, "Output Tax": 6000
    });
    const tradeReverseReason = { reason: "Invoice ledger rehearsal" };
    assert.equal((await adminCall(`${api}/sales/trade-bill/reverse`, tradeReverseReason)).status, 409);
    for (const id of ["trade-partial", "trade-bill", "full-return", "full-sale"]) {
      const lineCount = (await invoiceRows(id)).length;
      const path = `${api}/sales/${id}/reverse`;
      const reversed = await adminCall(path, tradeReverseReason);
      assert.equal(reversed.status, 200, JSON.stringify(reversed.body));
      assert.deepEqual(await adminCall(path, tradeReverseReason), reversed);
      await assertInvoiceReversed(id, lineCount);
    }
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
    const invalidDirect = { ...directRequest, id: "direct-bad-ledger-date", reference: "Invalid date",
      header: { ...directHeader, date: "2026-02-31" } };
    assert.equal((await adminCall(`${api}/purchases`, invalidDirect)).status, 400);
    assert.equal(await stock("DP-DIRECT-BAD-LEDGER-DATE-1"), undefined);
    assert.deepEqual(await invoiceRows(invalidDirect.reference), []);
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
    assert.deepEqual(invoiceNet(await invoiceRows(directHeader.refNo)), {
      "Supplier Sample edited": -166300, Purchase: 210000, "Input Tax": 6300, "Cash in Hand": -50000
    });
    const directReturnLines = await invoiceRows(directHeader.entryNo);
    await assertInvoiceReversed(directHeader.entryNo, directReturnLines.length / 2);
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
      const reversal = { reason: "Work order correction rehearsal" };
      const undoIssue = `${issuePath}/${issue.id}/reverse`;
      const undoPartial = `${returnPath}/${partial.id}/reverse`;
      const undoFinal = `${returnPath}/${workflow}-screen-final/reverse`;
      assert.equal((await counterCall(undoFinal, reversal)).status, 403);
      assert.equal((await adminCall(undoIssue, reversal)).status, 409);
      const later = { ...issue, id: `${workflow}-screen-later`, lines: [lines[1]], stones: [] };
      assert.equal((await adminCall(issuePath, later)).status, 200);
      assert.equal((await adminCall(undoFinal, reversal)).status, 409);
      assert.equal((await adminCall(`${issuePath}/${later.id}/reverse`, reversal)).status, 200);
      const finalReversal = await adminCall(undoFinal, reversal);
      assert.equal(finalReversal.status, 200);
      assert.deepEqual(await adminCall(undoFinal, reversal), finalReversal);
      assert.equal(finalReversal.body.document.orders[0].reconciliation.pending.netUnits, 23000);
      assert.equal((await stock(tags[1])).closing, 0);
      assert.equal((await adminCall(undoIssue, reversal)).status, 409);
      const partialReversal = await adminCall(undoPartial, reversal);
      assert.equal(partialReversal.status, 200);
      assert.deepEqual(await adminCall(undoPartial, reversal), partialReversal);
      assert.equal(partialReversal.body.document.orders[0].reconciliation.pending.netUnits, 46000);
      assert.equal((await stock(tags[0])).closing, 0);
      const issueReversal = await adminCall(undoIssue, reversal);
      assert.equal(issueReversal.status, 200);
      assert.deepEqual(await adminCall(undoIssue, reversal), issueReversal);
      assert.equal((await adminCall(undoIssue, { reason: "Different retry" })).status, 409);
      assert.equal(issueReversal.body.document.orders[0].reconciliation.pending.netUnits, 0);
      assert.equal(issueReversal.body.document.amount, issued.body.document.amount);
      assert.equal((await stock(tags[0])).closing, 2.3);
      assert.equal((await stock(tags[1])).closing, 2.3);
      assert.deepEqual((await history(tags[0])).map(({ kind }) => kind),
        ["receipt", "work-issue", "work-return", "work-return-reversal", "work-issue-reversal"]);
    }
    const smithPath = `${api}/stock-documents/smith-work`;
    const smithTags = ["SMITH-JOB-A", "SMITH-JOB-B", "SMITH-JOB-C"];
    assert.equal((await adminCall(`${api}/stock-intakes`, { id: "smith-job-stock", kind: "receipt", reference: "Smith job stock",
      tags: smithTags.map((barcode) => ({ barcode, itemName: "Smith ring", grossUnits: 25000, stoneUnits: 2000,
        ratePaise: 100000, taxBasisPoints: 300 })) })).status, 200);
    const smithLine = (barcode, mode) => ({ barcode, mode, itemName: "Smith ring", qty: 1, gross: 2.5, stone: 0.2,
      rate: 100, mcGram: 10, hmc: 2, stoneCharge: 5 });
    const smithWorkHeader = { date: "10/12/2026", smithCode: "Smith", postOnlyMc: true, taxable: true, gstPct: 3,
      addition: 2, discount: 1, cashPayment: 10, transType: "Issue", paymentMode: "Cash" };
    const smithIssue = { id: "smith-job-issue", header: smithWorkHeader, lines: smithTags.slice(0, 2).map((code) => smithLine(code, "OUT")), stones: [] };
    assert.equal((await counterCall(smithPath, smithIssue)).status, 403);
    const smithIssued = await adminCall(smithPath, smithIssue);
    assert.equal(smithIssued.status, 200, JSON.stringify(smithIssued.body));
    assert.deepEqual(await adminCall(smithPath, smithIssue), smithIssued);
    assert.equal(smithIssued.body.document.orders[0].kind, "smith");
    assert.equal(smithIssued.body.document.orders[0].reconciliation.pending.netUnits, 46000);
    const smithFigures = smithIssued.body.document.financials;
    assert.deepEqual([smithFigures.opening, smithFigures.closing, smithFigures.smithMc, smithFigures.netTotal, smithFigures.balance],
      [0, 4.6, 46, 62.83, 52.83]);
    assert.equal((await stock(smithTags[0])).closing, 0);
    assert.deepEqual((await adminCall(smithPath)).body.pendingTags.map(({ barcode }) => barcode), smithTags.slice(0, 2));
    const smithPartial = { ...smithIssue, id: "smith-job-partial", header: { ...smithWorkHeader, transType: "Return" },
      lines: [smithLine(smithTags[0], "IN")] };
    const smithReturned = await adminCall(smithPath, smithPartial);
    assert.equal(smithReturned.status, 200, JSON.stringify(smithReturned.body));
    assert.equal(smithReturned.body.document.orders[0].reconciliation.pending.netUnits, 23000);
    assert.equal(smithReturned.body.document.financials.closing, 2.3);
    const smithFinal = { ...smithPartial, id: "smith-job-final", header: { ...smithWorkHeader, transType: "Final Return" },
      lines: [smithLine(smithTags[1], "IN")] };
    const smithClosed = await adminCall(smithPath, smithFinal);
    assert.equal(smithClosed.status, 200);
    assert.equal(smithClosed.body.document.orders[0].reconciliation.pending.netUnits, 0);
    assert.equal(smithClosed.body.document.financials.closing, 0);
    assert.deepEqual(await adminCall(smithPath, smithFinal), smithClosed);
    const smithUndo = { reason: "Smith rehearsal correction" };
    assert.equal((await adminCall(`${smithPath}/${smithIssue.id}/reverse`, smithUndo)).status, 409);
    for (const [id, pendingNet] of [[smithFinal.id, 23000], [smithPartial.id, 46000]]) {
      const reversal = await adminCall(`${smithPath}/${id}/reverse`, smithUndo);
      assert.equal(reversal.status, 200);
      assert.equal(reversal.body.document.orders[0].reconciliation.pending.netUnits, pendingNet);
      assert.deepEqual(await adminCall(`${smithPath}/${id}/reverse`, smithUndo), reversal);
    }
    const smithMix = { ...smithIssue, id: "smith-job-mixed", header: { ...smithWorkHeader, transType: "Normal" },
      lines: [smithLine(smithTags[0], "IN"), smithLine(smithTags[2], "OUT")] };
    assert.equal((await adminCall(smithPath, smithMix)).status, 200);
    assert.equal((await stock(smithTags[2])).closing, 0);
    assert.equal((await adminCall(`${smithPath}/${smithMix.id}/reverse`, smithUndo)).status, 200);
    assert.equal((await stock(smithTags[2])).closing, 2.3);
    const smithUnissued = await adminCall(`${smithPath}/${smithIssue.id}/reverse`, smithUndo);
    assert.equal(smithUnissued.status, 200);
    assert.deepEqual(await adminCall(`${smithPath}/${smithIssue.id}/reverse`, smithUndo), smithUnissued);
    assert.equal(smithUnissued.body.document.orders[0].reconciliation.pending.netUnits, 0);
    assert.deepEqual(smithUnissued.body.document.financials, smithFigures);
    assert.equal((await stock(smithTags[0])).closing, 2.3);
    assert.deepEqual((await history(smithTags[1])).map(({ kind }) => kind),
      ["receipt", "work-issue", "work-return", "work-return-reversal", "work-issue-reversal"]);

    const jewellerPath = `${api}/stock-documents/jeweller-work`;
    const jewellerTags = ["JW-QA-A", "JW-QA-B"];
    assert.equal((await adminCall(`${api}/stock-intakes`, { id: "jeweller-job-stock", kind: "receipt", reference: "Jeweller job stock",
      tags: jewellerTags.map((barcode) => ({ barcode, itemName: "Jeweller ring", grossUnits: 25000, stoneUnits: 2000,
        ratePaise: 100000, taxBasisPoints: 300 })) })).status, 200);
    const jewellerLine = (barcode, mode) => ({ barcode, mode, itemName: "Jeweller ring", qty: 1, gross: 2.5, stone: 0.2,
      rate: 100, mcGram: 10, hmc: 2, stoneCharge: 5, touch: 90, vaPercent: 5 });
    const jewellerHeader = { date: "10/12/2026", jewellerCode: "Jeweller", gstPct: 3, addition: 2, discount: 1,
      cashPayment: 10, transType: "Issue", paymentMode: "Cash", ledgerPost: true };
    const jewellerIssue = { id: "jeweller-job-issue", header: jewellerHeader,
      lines: jewellerTags.map((code) => jewellerLine(code, "OUT")), stones: [] };
    assert.equal((await counterCall(jewellerPath, jewellerIssue)).status, 403);
    const jewellerIssued = await adminCall(jewellerPath, jewellerIssue);
    assert.equal(jewellerIssued.status, 200, JSON.stringify(jewellerIssued.body));
    assert.deepEqual(await adminCall(jewellerPath, jewellerIssue), jewellerIssued);
    assert.equal(jewellerIssued.body.document.orders[0].kind, "jeweller");
    assert.equal(jewellerIssued.body.document.orders[0].reconciliation.pending.netUnits, 46000);
    const jwFigures = jewellerIssued.body.document.financials;
    assert.deepEqual([jwFigures.opening, jwFigures.closing, jwFigures.jewellerMc, jwFigures.gst, jwFigures.netTotal, jwFigures.balance],
      [0, 4.6, 69, 16.32, 560.32, 550.32]);
    assert.equal((await stock(jewellerTags[0])).closing, 0);
    assert.deepEqual((await adminCall(jewellerPath)).body.pendingTags.map(({ barcode }) => barcode), jewellerTags);
    const jwPartial = { ...jewellerIssue, id: "jeweller-job-partial", header: { ...jewellerHeader, transType: "Return" },
      lines: [jewellerLine(jewellerTags[0], "IN")] };
    const jwReturned = await adminCall(jewellerPath, jwPartial);
    assert.equal(jwReturned.status, 200);
    assert.deepEqual(await adminCall(jewellerPath, jwPartial), jwReturned);
    assert.equal(jwReturned.body.document.financials.closing, 2.3);
    assert.equal(jwReturned.body.document.orders[0].reconciliation.pending.netUnits, 23000);
    assert.equal((await stock(jewellerTags[0])).closing, 2.3);
    assert.equal((await stock(jewellerTags[1])).closing, 0);
    const jwFinal = { ...jwPartial, id: "jeweller-job-final", header: { ...jewellerHeader, transType: "Final Return" },
      lines: [jewellerLine(jewellerTags[1], "IN")] };
    const jewellerClosed = await adminCall(jewellerPath, jwFinal);
    assert.equal(jewellerClosed.status, 200);
    assert.deepEqual(await adminCall(jewellerPath, jwFinal), jewellerClosed);
    assert.equal(jewellerClosed.body.document.financials.closing, 0);
    assert.equal(jewellerClosed.body.document.orders[0].reconciliation.pending.netUnits, 0);
    const reverseJeweller = (id) => `${jewellerPath}/${id}/reverse`;
    assert.equal((await adminCall(reverseJeweller(jewellerIssue.id), smithUndo)).status, 409);
    for (const [id, pendingNet] of [[jwFinal.id, 23000], [jwPartial.id, 46000], [jewellerIssue.id, 0]]) {
      const reversal = await adminCall(reverseJeweller(id), smithUndo);
      assert.equal(reversal.status, 200);
      assert.equal(reversal.body.document.orders[0].reconciliation.pending.netUnits, pendingNet);
      assert.deepEqual(await adminCall(reverseJeweller(id), smithUndo), reversal);
    }
    assert.deepEqual((await adminCall(`${jewellerPath}/${jewellerIssue.id}`)).body.document.financials, jwFigures);
    for (const barcode of jewellerTags) {
      assert.equal((await stock(barcode)).closing, 2.3);
      assert.deepEqual((await history(barcode)).map(({ kind }) => kind),
        ["receipt", "work-issue", "work-return", "work-return-reversal", "work-issue-reversal"]);
    }

    const originalSettlementCash = (await adminCall(`${api}/reconciliation`)).body.reconciliation.journalBalances
      .find(({ account }) => account === "Cash in Hand")?.balancePaise || 0;
    const smithCashPath = `${api}/stock-documents/cash-weight-smith`;
    const cashWeight = { id: "smith-weight-receipt", header: { date: "10/12/2026", partyCode: "Smith",
      mode: "Receipt", cashBank: "Cash in Hand", onAccount: true },
    lines: [{ amount: 1000, rate: 500, touch: 90, convert: 100 }], stones: [] };
    assert.equal((await counterCall(smithCashPath, cashWeight)).status, 403);
    const cashReceived = await adminCall(smithCashPath, cashWeight);
    assert.equal(cashReceived.status, 200, JSON.stringify(cashReceived.body));
    assert.deepEqual(cashReceived.body.document.financials, { amount: 1000, weight: 2, netWeight: 1.8, opening: 0, closing: 1.8 });
    assert.equal(cashReceived.body.document.header.onAccount, true);
    assert.deepEqual(await adminCall(smithCashPath, cashWeight), cashReceived);
    const linkedJournal = `${api}/journal/${cashReceived.body.document.journalId}`;
    assert.equal((await adminCall(`${linkedJournal}/reverse`, smithUndo)).status, 409);
    const cashPaid = { ...cashWeight, id: "smith-weight-payment", header: { ...cashWeight.header, mode: "Payment" },
      lines: [{ ...cashWeight.lines[0], amount: 500 }] };
    const cashPayment = await adminCall(smithCashPath, cashPaid);
    assert.equal(cashPayment.status, 200);
    assert.equal(cashPayment.body.document.currentWeight, 0.9);
    assert.deepEqual(await adminCall(smithCashPath, cashPaid), cashPayment);
    const bankPaid = { ...cashPaid, id: "smith-weight-bank", header: { ...cashPaid.header, cashBank: "Canara Bank Edakkara" },
      lines: [{ ...cashPaid.lines[0], amount: 250 }] };
    assert.equal((await adminCall(smithCashPath, bankPaid)).body.document.currentWeight, 0.45);
    const flows = async (id) => (await adminCall(`${api}/cash-ledger`)).body.rows
      .filter((row) => row.reference === id).sort((a, b) => a.reversal - b.reversal)
      .map(({ debitPaise, creditPaise }) => [debitPaise, creditPaise]);
    assert.deepEqual(await flows(cashWeight.id), [[100000, 0]]);
    assert.deepEqual(await flows(cashPaid.id), [[0, 50000]]);
    assert.deepEqual(await flows(bankPaid.id), []);
    const cashBalances = async () => Object.fromEntries((await adminCall(`${api}/reconciliation`)).body.reconciliation.journalBalances
      .map(({ account, balancePaise }) => [account, balancePaise - (account === "Cash in Hand" ? originalSettlementCash : 0)]));
    let settlementBalances = await cashBalances();
    assert.equal(settlementBalances["Cash in Hand"], 50000);
    assert.equal(settlementBalances["Canara Bank Edakkara"], -25000);
    assert.equal(settlementBalances["Smith Weight Settlements: Smith"], -25000);
    const relatedSmith = { ...smithIssue, id: "smith-after-cash", lines: [smithLine(smithTags[0], "OUT")] };
    const smithAfterCash = await adminCall(smithPath, relatedSmith);
    assert.equal(smithAfterCash.body.document.financials.opening, 0.45);
    assert.equal((await adminCall(`${smithPath}/${relatedSmith.id}/reverse`, smithUndo)).status, 200);
    for (const [id, weight] of [[bankPaid.id, 0.9], [cashPaid.id, 1.8], [cashWeight.id, 0]]) {
      const url = `${smithCashPath}/${id}/reverse`;
      const reversed = await adminCall(url, smithUndo);
      assert.equal(reversed.status, 200);
      assert.equal(reversed.body.document.currentWeight, weight);
      assert.deepEqual(await adminCall(url, smithUndo), reversed);
    }
    assert.deepEqual(await flows(cashWeight.id), [[100000, 0], [0, 100000]]);
    assert.deepEqual(await flows(cashPaid.id), [[0, 50000], [50000, 0]]);
    assert.deepEqual((await adminCall(`${smithCashPath}/${cashWeight.id}`)).body.document.financials, cashReceived.body.document.financials);
    settlementBalances = await cashBalances();
    for (const account of ["Cash in Hand", "Canara Bank Edakkara", "Smith Weight Settlements: Smith"]) {
      assert.equal(settlementBalances[account], 0);
    }

    const jewellerCashPath = `${api}/stock-documents/cash-weight-jeweller`;
    const jwReceipt = { id: "jw-weight-receipt", header: { date: "10/12/2026", partyCode: "Jeweller",
      mode: "Receipt", cashBank: "Cash in Hand", onAccount: true },
    lines: [{ amount: 2500, rate: 1000, touch: 90, convert: 100 }], stones: [] };
    assert.equal((await counterCall(jewellerCashPath, jwReceipt)).status, 403);
    const jwReceived = await adminCall(jewellerCashPath, jwReceipt);
    assert.equal(jwReceived.status, 200, JSON.stringify(jwReceived.body));
    assert.deepEqual(jwReceived.body.document.financials, { amount: 2500, weight: 2.5, netWeight: 2.25, opening: 0, closing: 2.25 });
    assert.deepEqual(await adminCall(jewellerCashPath, jwReceipt), jwReceived);
    assert.equal((await adminCall(`${api}/journal/${jwReceived.body.document.journalId}/reverse`, smithUndo)).status, 409);
    const jwPayment = { ...jwReceipt, id: "jw-weight-payment", header: { ...jwReceipt.header, mode: "Payment" },
      lines: [{ ...jwReceipt.lines[0], amount: 1000 }] };
    const jwPaid = await adminCall(jewellerCashPath, jwPayment);
    assert.equal(jwPaid.body.document.currentWeight, 1.35);
    assert.deepEqual(await adminCall(jewellerCashPath, jwPayment), jwPaid);
    assert.equal((await adminCall(jewellerCashPath, { ...jwPayment, lines: [{ ...jwPayment.lines[0], amount: 900 }] })).status, 409);
    const jwBankPayment = { ...jwPayment, id: "jw-weight-bank", header: { ...jwPayment.header, cashBank: "Canara Bank Edakkara" },
      lines: [{ ...jwPayment.lines[0], amount: 500 }] };
    assert.equal((await adminCall(jewellerCashPath, jwBankPayment)).body.document.currentWeight, 0.9);
    assert.deepEqual(await flows(jwReceipt.id), [[250000, 0]]);
    assert.deepEqual(await flows(jwPayment.id), [[0, 100000]]);
    assert.deepEqual(await flows(jwBankPayment.id), []);
    settlementBalances = await cashBalances();
    assert.equal(settlementBalances["Cash in Hand"], 150000);
    assert.equal(settlementBalances["Canara Bank Edakkara"], -50000);
    assert.equal(settlementBalances["Jeweller Weight Settlements: Jeweller"], -100000);
    assert.equal(settlementBalances["Smith Weight Settlements: Smith"], 0);
    const jwAfterCash = { ...jewellerIssue, id: "jw-after-cash", lines: [jewellerLine(jewellerTags[0], "OUT")] };
    const relatedJeweller = await adminCall(jewellerPath, jwAfterCash);
    assert.equal(relatedJeweller.body.document.financials.opening, 0.9);
    assert.equal((await adminCall(reverseJeweller(jwAfterCash.id), smithUndo)).status, 200);
    for (const [id, expectedWeight] of [[jwBankPayment.id, 1.35], [jwPayment.id, 2.25], [jwReceipt.id, 0]]) {
      const url = `${jewellerCashPath}/${id}/reverse`;
      const reversed = await adminCall(url, smithUndo);
      assert.equal(reversed.status, 200);
      assert.equal(reversed.body.document.currentWeight, expectedWeight);
      assert.deepEqual(await adminCall(url, smithUndo), reversed);
      assert.equal((await adminCall(url, { reason: "Changed reversal" })).status, 409);
    }
    assert.deepEqual(await flows(jwReceipt.id), [[250000, 0], [0, 250000]]);
    assert.deepEqual(await flows(jwPayment.id), [[0, 100000], [100000, 0]]);
    assert.deepEqual((await adminCall(`${jewellerCashPath}/${jwReceipt.id}`)).body.document.financials, jwReceived.body.document.financials);
    settlementBalances = await cashBalances();
    for (const account of ["Cash in Hand", "Canara Bank Edakkara", "Jeweller Weight Settlements: Jeweller"]) {
      assert.equal(settlementBalances[account], 0);
    }

    const refineryIssuePath = `${api}/stock-documents/refinery-issue`;
    const refineryTestPath = `${api}/stock-documents/refinery-return`;
    const refineryFinalPath = `${api}/stock-documents/refinery-final`;
    const refineryBarcode = "REF-QA-1";
    assert.equal((await adminCall(`${api}/stock-intakes`, { id: "refinery-qa-intake", kind: "receipt", reference: "Refinery QA",
      tags: [{ barcode: refineryBarcode, itemName: "Refinery gold", grossUnits: 100000, stoneUnits: 0,
        ratePaise: 100000, taxBasisPoints: 300 }] })).status, 200);
    const refineryHeader = { date: "2026-12-10", refinerName: "Refiner Sample edited", metalType: "Gold", expectedTouch: 99.5 };
    const refIssue = { id: "refinery-qa-issue", header: refineryHeader,
      lines: [{ barcode: refineryBarcode, itemName: "Refinery gold", qty: 1, gross: 10, stone: 0, rate: 100 }], stones: [] };
    assert.equal((await counterCall(refineryIssuePath, refIssue)).status, 403);
    const refIssued = await adminCall(refineryIssuePath, refIssue);
    assert.equal(refIssued.status, 200, JSON.stringify(refIssued.body));
    assert.equal(refIssued.body.document.pendingWeight, 10);
    assert.deepEqual(await adminCall(refineryIssuePath, refIssue), refIssued);
    assert.equal((await stock(refineryBarcode)).closing, 0);
    const refTest = { id: "refinery-qa-test", header: { ...refineryHeader, pendingIssueId: refIssue.id },
      lines: [{ issuedWeight: 10, meltingLoss: 0.5, receivedWeight: 9.5, bottleStockWeight: 0, testWeight: 0.1, reissueWeight: 0 }], stones: [] };
    const refFinal = { id: "refinery-qa-final", header: { ...refTest.header, refinerCharge: 10, addition: 2, discount: 1, cashPaid: 100 },
      lines: [{ receivedWeight: 9.5, acidingLoss: 0.1, testWeight: 9.4, bottleStockWeight: 0, touch: 99.5, rate: 100 }], stones: [] };
    assert.equal((await adminCall(refineryFinalPath, refFinal)).status, 409);
    assert.equal((await adminCall(refineryTestPath, { ...refTest, lines: [{ ...refTest.lines[0], meltingLoss: 0.4 }] })).status, 409);
    const tested = await adminCall(refineryTestPath, refTest);
    assert.equal(tested.status, 200, JSON.stringify(tested.body));
    assert.deepEqual(await adminCall(refineryTestPath, refTest), tested);
    assert.equal(tested.body.document.pendingWeight, 10);
    assert.equal((await stock(refineryBarcode)).closing, 0);
    assert.equal((await adminCall(refineryFinalPath, { ...refFinal, lines: [{ ...refFinal.lines[0], testWeight: 9.5 }] })).status, 409);
    const finalized = await adminCall(refineryFinalPath, refFinal);
    assert.equal(finalized.status, 200, JSON.stringify(finalized.body));
    assert.deepEqual(await adminCall(refineryFinalPath, refFinal), finalized);
    const output = finalized.body.document.outputs[0].barcode;
    assert.deepEqual([finalized.body.document.pendingWeight, finalized.body.document.financials.balance], [0, 851]);
    assert.equal((await stock(output)).closing, 9.4);
    assert.equal((await stock(refineryBarcode)).status, "Refined Out");
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: [refineryBarcode] })).status, 409);
    const refineryUndo = { reason: "Refinery rehearsal correction" };
    assert.equal((await adminCall(`${refineryIssuePath}/${refIssue.id}/reverse`, refineryUndo)).status, 409);
    assert.equal((await adminCall(`${refineryTestPath}/${refTest.id}/reverse`, refineryUndo)).status, 409);
    for (const [path, posted, pending] of [[refineryFinalPath, refFinal, 10], [refineryTestPath, refTest, 10], [refineryIssuePath, refIssue, 0]]) {
      const url = `${path}/${posted.id}/reverse`;
      const result = await adminCall(url, refineryUndo);
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.equal(result.body.document.pendingWeight, pending);
      assert.deepEqual(await adminCall(url, refineryUndo), result);
    }
    assert.equal((await stock(output)).closing, 0);
    assert.equal((await stock(refineryBarcode)).closing, 10);
    assert.deepEqual((await history(output)).map(({ kind }) => kind), ["refinery-output", "refinery-output-reversal"]);
    assert.deepEqual((await history(refineryBarcode)).map(({ kind }) => kind), ["receipt", "refinery-issue", "refinery-issue-reversal"]);

    const meltingIssuePath = `${api}/stock-documents/melting-issue`;
    const meltingReturnPath = `${api}/stock-documents/melting-return`;
    const meltingBarcode = "MELT-QA-1";
    assert.equal((await adminCall(`${api}/stock-intakes`, { id: "melting-qa-intake", kind: "receipt", reference: "Melting QA",
      tags: [{ barcode: meltingBarcode, itemName: "Melting gold", grossUnits: 125000, stoneUnits: 5000,
        ratePaise: 100000, taxBasisPoints: 300 }] })).status, 200);
    const meltIssue = { id: "melting-qa-issue", header: { ...refineryHeader, issueType: "Melting" },
      lines: [{ barcode: meltingBarcode, itemName: "Melting gold", qty: 1, gross: 12.5, stone: 0.5, rate: 100 }], stones: [] };
    assert.equal((await counterCall(meltingIssuePath, meltIssue)).status, 403);
    const meltingIssued = await adminCall(meltingIssuePath, meltIssue);
    assert.equal(meltingIssued.status, 200, JSON.stringify(meltingIssued.body));
    assert.deepEqual(await adminCall(meltingIssuePath, meltIssue), meltingIssued);
    assert.equal((await stock(meltingBarcode)).closing, 0);
    assert.deepEqual([meltingIssued.body.document.pendingWeight, meltingIssued.body.document.returnedWeight], [12, 0]);
    const meltReturn = { id: "melting-qa-return", header: { ...refineryHeader, pendingIssueId: meltIssue.id,
      refinerCharge: 10, addition: 2, discount: 1, cashPaid: 100 }, stones: [],
    lines: [{ issuedWeight: 12, receivedWeight: 11.4, meltingLoss: 0.4, bottleStockWeight: 0.2, testWeight: 0.1, touch: 99, rate: 100 }] };
    assert.equal((await adminCall(meltingReturnPath, { ...meltReturn, header: { ...meltReturn.header, pendingIssueId: refIssue.id } })).status, 409);
    assert.equal((await adminCall(meltingReturnPath, { ...meltReturn, lines: [{ ...meltReturn.lines[0], receivedWeight: 11.5 }] })).status, 409);
    const melted = await adminCall(meltingReturnPath, meltReturn);
    assert.equal(melted.status, 200, JSON.stringify(melted.body));
    assert.deepEqual(await adminCall(meltingReturnPath, meltReturn), melted);
    assert.equal((await adminCall(meltingReturnPath, { ...meltReturn, id: "melting-second-return" })).status, 409);
    const meltOutput = melted.body.document.outputs[0].barcode;
    assert.deepEqual([melted.body.document.pendingWeight, melted.body.document.returnedWeight, melted.body.document.financials.balance], [0, 11.4, 1051]);
    assert.equal((await stock(meltOutput)).closing, 11.4);
    assert.equal((await counterCall(`${api}/sale-preview`, { barcodes: [meltingBarcode] })).status, 409);
    const balanceAfterReturn = (await adminCall(`${meltingIssuePath}/${meltIssue.id}`)).body.document;
    assert.deepEqual([balanceAfterReturn.pendingWeight, balanceAfterReturn.returnedWeight], [0, 11.4]);
    const reverseMeltingReturn = `${meltingReturnPath}/${meltReturn.id}/reverse`;
    const reverseMeltingIssue = `${meltingIssuePath}/${meltIssue.id}/reverse`;
    assert.equal((await adminCall(reverseMeltingIssue, refineryUndo)).status, 409);
    const undoneMeltingReturn = await adminCall(reverseMeltingReturn, refineryUndo);
    assert.equal(undoneMeltingReturn.status, 200);
    assert.deepEqual(await adminCall(reverseMeltingReturn, refineryUndo), undoneMeltingReturn);
    assert.deepEqual([undoneMeltingReturn.body.document.pendingWeight, undoneMeltingReturn.body.document.returnedWeight], [12, 0]);
    assert.equal((await stock(meltOutput)).closing, 0);
    const undoneMeltingIssue = await adminCall(reverseMeltingIssue, refineryUndo);
    assert.equal(undoneMeltingIssue.status, 200);
    assert.deepEqual(await adminCall(reverseMeltingIssue, refineryUndo), undoneMeltingIssue);
    assert.deepEqual([undoneMeltingIssue.body.document.pendingWeight, undoneMeltingIssue.body.document.returnedWeight], [0, 0]);
    assert.equal((await stock(meltingBarcode)).closing, 12);
    assert.deepEqual((await history(meltOutput)).map(({ kind }) => kind), ["melting-output", "melting-output-reversal"]);
    assert.deepEqual((await history(meltingBarcode)).map(({ kind }) => kind), ["receipt", "melting-issue", "melting-issue-reversal"]);

    const serviceNewPath = `${api}/stock-documents/service-new`;
    const serviceClosePath = `${api}/stock-documents/service-close`;
    const serviceHeader = { date: "2026-12-10", dueDate: "2026-12-15", dueDays: 5, jobStatus: "Ready",
      partyName: "Repair Customer", partyAccount: "CUSTOMER-QA", approxAmount: 800, advance: 200 };
    const repair = { id: "service-intake-qa", header: serviceHeader,
      lines: [{ itemName: "Ring", description: "Gold ring", complaint: "Repair clasp", nos: 1, gross: 2.5, stone: 0.3 }], stones: [] };
    assert.equal((await counterCall(serviceNewPath, repair)).status, 403);
    const receivedJob = await adminCall(serviceNewPath, repair);
    assert.equal(receivedJob.status, 200, JSON.stringify(receivedJob.body));
    assert.deepEqual(receivedJob.body.document.pending, { jobs: 1, nos: 1, net: 2.2, balance: 600 });
    assert.deepEqual(await adminCall(serviceNewPath, repair), receivedJob);
    assert.equal((await adminCall(serviceNewPath, { ...repair, header: { ...serviceHeader, advance: 201 } })).status, 409);
    const repaired = { ...repair, id: "service-close-qa", header: { ...serviceHeader, date: "2026-12-12",
      sourceJobId: repair.id, approxAmount: 900, cashPayment: 500 } };
    for (const invalid of [{ advance: 201 }, { partyAccount: "OTHER" }, { date: "2026-12-09" }]) {
      assert.equal((await adminCall(serviceClosePath, { ...repaired, header: { ...repaired.header, ...invalid } })).status, 409);
    }
    const jobClosed = await adminCall(serviceClosePath, repaired);
    assert.equal(jobClosed.status, 200, JSON.stringify(jobClosed.body));
    assert.deepEqual(await adminCall(serviceClosePath, repaired), jobClosed);
    assert.equal(jobClosed.body.document.financials.balance, 200);
    assert.equal(jobClosed.body.document.jobStatus, "Closed");
    assert.deepEqual(jobClosed.body.document.pending, { jobs: 0, nos: 0, net: 0, balance: 0 });
    assert.equal((await adminCall(`${serviceNewPath}/${repair.id}`)).body.document.currentBalance, 200);
    assert.equal((await adminCall(serviceClosePath, { ...repaired, id: "service-extra-qa" })).status, 409);
    const serviceUndo = { reason: "Service closeout rehearsal" };
    const undoClose = `${serviceClosePath}/${repaired.id}/reverse`;
    const undoIntake = `${serviceNewPath}/${repair.id}/reverse`;
    assert.equal((await adminCall(undoIntake, serviceUndo)).status, 409);
    const reopened = await adminCall(undoClose, serviceUndo);
    assert.equal(reopened.status, 200);
    assert.deepEqual(await adminCall(undoClose, serviceUndo), reopened);
    assert.equal(reopened.body.document.jobStatus, "Ready");
    assert.equal(reopened.body.document.financials.balance, 200);
    assert.equal(reopened.body.document.currentBalance, 600);
    assert.deepEqual(reopened.body.document.pending, receivedJob.body.document.pending);
    const reversedIntake = await adminCall(undoIntake, serviceUndo);
    assert.equal(reversedIntake.status, 200);
    assert.deepEqual(await adminCall(undoIntake, serviceUndo), reversedIntake);
    assert.equal(reversedIntake.body.document.currentBalance, 0);
    assert.equal(reversedIntake.body.document.pending.jobs, 0);
    assert.equal((await adminCall(serviceClosePath, { ...repaired, id: "service-after-reversal-qa" })).status, 409);

    const giftPurchasePath = `${api}/stock-documents/complimentary-purchase`;
    const giftIssuePath = `${api}/stock-documents/complimentary-issue`;
    const giftHeader = { date: "10-Dec-26", addition: 10, discount: 5 };
    const giftLine = { itemId: "GB", itemName: "Gift Box QA", unit: "Nos", quantity: 10, foc: 2, price: 25 };
    const giftPurchase = { id: "gift-purchase-qa", header: giftHeader, lines: [giftLine], stones: [] };
    const giftIssue = { id: "gift-issue-qa", header: { date: giftHeader.date, issueType: "Gift Issue" },
      lines: [{ itemId: giftLine.itemId, itemName: giftLine.itemName, unit: "Nos", quantity: 4 }], stones: [] };
    assert.equal((await counterCall(giftPurchasePath, giftPurchase)).status, 403);
    const giftReceived = await adminCall(giftPurchasePath, giftPurchase);
    assert.equal(giftReceived.status, 200, JSON.stringify(giftReceived.body));
    assert.equal(giftReceived.body.document.lines[0].total, 200);
    assert.equal(giftReceived.body.document.financials.invoiceTotal, 205);
    assert.equal(giftReceived.body.document.stockBalances[0].balance, 10);
    assert.deepEqual(await adminCall(giftPurchasePath, giftPurchase), giftReceived);
    assert.deepEqual(await adminCall(`${giftPurchasePath}/${giftPurchase.id}`), giftReceived);
    const giftIssued = await adminCall(giftIssuePath, giftIssue);
    assert.equal(giftIssued.status, 200, JSON.stringify(giftIssued.body));
    assert.equal(giftIssued.body.document.stockBalances[0].balance, 6);
    assert.deepEqual(await adminCall(giftIssuePath, giftIssue), giftIssued);
    const excessiveIssue = { ...giftIssue, lines: [...giftIssue.lines, ...giftIssue.lines] };
    assert.equal((await adminCall(giftIssuePath, excessiveIssue)).status, 409);
    assert.equal((await adminCall(giftIssuePath, { ...excessiveIssue, id: "gift-extra-qa" })).status, 409);
    const giftReversal = { reason: "Complimentary rehearsal reversal" };
    const undoGiftPurchase = `${giftPurchasePath}/${giftPurchase.id}/reverse`;
    const undoGiftIssue = `${giftIssuePath}/${giftIssue.id}/reverse`;
    assert.equal((await adminCall(undoGiftPurchase, giftReversal)).status, 409);
    const giftStock = async () => (await adminCall(giftIssuePath)).body.complimentaryStock
      .find(({ itemName }) => itemName === giftLine.itemName);
    assert.equal((await giftStock()).balance, 6);
    const giftIssueReversed = await adminCall(undoGiftIssue, giftReversal);
    assert.equal(giftIssueReversed.body.document.stockBalances[0].balance, 10);
    assert.deepEqual(await adminCall(undoGiftIssue, giftReversal), giftIssueReversed);
    const giftPurchaseReversed = await adminCall(undoGiftPurchase, giftReversal);
    assert.equal(giftPurchaseReversed.body.document.stockBalances[0].balance, 0);
    assert.deepEqual(await adminCall(undoGiftPurchase, giftReversal), giftPurchaseReversed);
    assert.deepEqual(await adminCall(giftPurchasePath, giftPurchase), giftPurchaseReversed);
    assert.equal(await giftStock(), undefined);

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
    const accountBalances = async () => Object.fromEntries((await adminCall(`${api}/reconciliation`))
      .body.reconciliation.journalBalances.map(({ account, balancePaise }) => [account, balancePaise]));
    const originalDiamondCash = (await accountBalances())["Cash in Hand"] || 0;
    const voucherBaseline = await accountBalances();
    const voucherCases = [
      ["cash-receipt", "Cash in Hand", "QA Customer", 8000, { amount: 100, discount: 20 }],
      ["cash-payment", "Cash in Hand", "QA Supplier", -3000, { amount: 30 }],
      ["bank-deposit", "QA Bank", "Cash in Hand", 5000, { amount: 50 }],
      ["bank-withdrawal", "QA Bank", "Cash in Hand", -1500, { amount: 15 }]
    ];
    const expectedVoucherBalances = { ...voucherBaseline };
    const savedVoucherCases = [];
    for (const [kind, account, counterpart, delta, line] of voucherCases) {
      const path = `${api}/vouchers/${kind}`;
      const id = `qa-${kind}`;
      const field = kind.startsWith("cash-") ? "cashAccount" : "bankAccount";
      const voucher = { id, header: { date: "2026-12-10", voucherNo: id, [field]: account },
        lines: [{ accountHead: counterpart, ...line }] };
      assert.equal((await counterCall(path, voucher)).status, 403);
      const posted = await adminCall(path, voucher);
      assert.equal(posted.status, 200, JSON.stringify(posted.body));
      assert.deepEqual(await adminCall(path, voucher), posted);
      assert.deepEqual(await adminCall(`${path}/${id}`), posted);
      assert.equal((await adminCall(path)).body.vouchers.filter((record) => record.id === id).length, 1);
      assert.equal((await adminCall(path, { ...voucher, lines: [{ accountHead: counterpart, amount: 120 }] })).status, 409);
      expectedVoucherBalances[account] = (expectedVoucherBalances[account] || 0) + delta;
      expectedVoucherBalances[counterpart] = (expectedVoucherBalances[counterpart] || 0) - delta;
      assert.deepEqual(await accountBalances(), expectedVoucherBalances);
      savedVoucherCases.push({ path, voucher });
    }
    for (const { path, voucher } of savedVoucherCases) {
      const reversalPath = `${path}/${voucher.id}/reverse`;
      const audit = { reason: "Voucher rehearsal reversal" };
      const reversed = await adminCall(reversalPath, audit);
      assert.equal(reversed.status, 200, JSON.stringify(reversed.body));
      assert.deepEqual(await adminCall(reversalPath, audit), reversed);
      assert.deepEqual(await adminCall(path, voucher), reversed);
      assert.equal((await adminCall(reversalPath, { reason: "Different reversal" })).status, 409);
    }
    const restoredBalances = await accountBalances();
    for (const [account, balance] of Object.entries(restoredBalances)) assert.equal(balance, voucherBaseline[account] || 0);
    const voucherCashRows = (await adminCall(cashLedgerPath)).body.rows.filter((row) => row.reference === "qa-cash-receipt");
    assert.deepEqual(voucherCashRows.sort((a, b) => a.reversal - b.reversal)
      .map(({ debitPaise, creditPaise }) => [debitPaise, creditPaise]), [[8000, 0], [0, 8000]]);
    const expensePath = `${api}/vouchers/expense`;
    const accountLedgerPath = `${api}/account-ledger`;
    assert.equal((await counterCall(accountLedgerPath)).status, 403);
    const expenseBaseline = await accountBalances();
    const expenseHeader = { date: "2026-12-10", entryNo: "", supplierType: "Local", paymentMode: "Cash",
      cashAccount: "Cash in Hand", supplier: "QA Expense Supplier" };
    const cashExpense = { id: "qa-expense-cash", header: expenseHeader, lines: [
      { ledgerHead: "QA Utility Expense", billNo: "UTIL-1", billDate: "2026-12-09", taxable: 1000, gst: 180, tdsPercent: 10 },
      { ledgerHead: "QA Maintenance Expense", taxable: 200, gst: 36, tdsPercent: 10, tds: 5 }
    ] };
    assert.equal((await counterCall(expensePath, cashExpense)).status, 403);
    const suggestedExpenseNumber = (await adminCall(expensePath)).body.nextEntryNo;
    const cashExpenseSaved = await adminCall(expensePath, cashExpense);
    assert.equal(cashExpenseSaved.status, 200, JSON.stringify(cashExpenseSaved.body));
    assert.equal(cashExpenseSaved.body.voucher.entryNo, suggestedExpenseNumber);
    assert.deepEqual(cashExpenseSaved.body.voucher.lines.map(({ tds, total }) => [tds, total]), [[100, 1080], [5, 231]]);
    assert.deepEqual(await adminCall(expensePath, cashExpense), cashExpenseSaved);
    assert.deepEqual(await adminCall(`${expensePath}/${cashExpense.id}`), cashExpenseSaved);
    assert.equal((await adminCall(expensePath, { ...cashExpense, id: "other-expense-number",
      header: { ...expenseHeader, entryNo: suggestedExpenseNumber.toLowerCase() } })).status, 409);
    assert.equal((await adminCall(expensePath, { ...cashExpense, header: { ...expenseHeader, remarks: "Different" } })).status, 409);
    const creditExpense = { id: "qa-expense-credit", header: { ...expenseHeader, paymentMode: "Credit" },
      lines: [{ ledgerHead: "QA Utility Expense", taxable: 50, gst: 9 }] };
    const bankExpense = { id: "qa-expense-bank", header: { ...expenseHeader, cashAccount: "QA Bank" },
      lines: [{ ledgerHead: "QA Utility Expense", taxable: 0.015 }, { ledgerHead: "QA Maintenance Expense", taxable: 0.015 }] };
    const creditSaved = await adminCall(expensePath, creditExpense);
    const bankSaved = await adminCall(expensePath, bankExpense);
    assert.equal(creditSaved.status, 200, JSON.stringify(creditSaved.body));
    assert.equal(bankSaved.status, 200, JSON.stringify(bankSaved.body));
    assert.equal(new Set([cashExpenseSaved, creditSaved, bankSaved].map(({ body }) => body.voucher.entryNo)).size, 3);
    const expenseBalances = await accountBalances();
    assert.equal(expenseBalances["Cash in Hand"] - expenseBaseline["Cash in Hand"], -131100);
    assert.equal(expenseBalances["QA Expense Supplier"], -5900);
    assert.equal(expenseBalances["QA Bank"] - expenseBaseline["QA Bank"], -3);
    assert.equal(expenseBalances["QA Utility Expense"] + expenseBalances["QA Maintenance Expense"], 147503);
    assert.equal(expenseBalances["TDS Payable"], -10500);
    assert.equal((await adminCall(expensePath)).body.vouchers.length, 3);
    const beforeExpenseReversal = (await adminCall(accountLedgerPath)).body.rows;
    assert.deepEqual(beforeExpenseReversal.filter(({ id }) => id === cashExpense.id)
      .map(({ account, debitPaise, creditPaise, reversal }) => [account, debitPaise, creditPaise, reversal]), [
      ["QA Utility Expense", 118000, 0, 0], ["QA Maintenance Expense", 23600, 0, 0],
      ["Cash in Hand", 0, 131100, 0], ["TDS Payable", 0, 10500, 0]
    ]);
    for (const expense of [cashExpense, bankExpense, creditExpense]) {
      const reverse = `${expensePath}/${expense.id}/reverse`;
      const reason = { reason: "Expense rehearsal reversal" };
      const reversed = await adminCall(reverse, reason);
      assert.equal(reversed.status, 200, JSON.stringify(reversed.body));
      assert.deepEqual(await adminCall(reverse, reason), reversed);
      assert.deepEqual(await adminCall(expensePath, expense), reversed);
    }
    const reversedExpenseBalances = await accountBalances();
    for (const [account, balance] of Object.entries(reversedExpenseBalances)) assert.equal(balance, expenseBaseline[account] || 0);
    const expenseCashRows = (await adminCall(cashLedgerPath)).body.rows.filter(({ id }) => id === cashExpense.id);
    assert.deepEqual(expenseCashRows.sort((a, b) => a.reversal - b.reversal)
      .map(({ debitPaise, creditPaise }) => [debitPaise, creditPaise]), [[0, 131100], [131100, 0]]);
    const pdcPath = `${api}/pdc`;
    const pdcOffice = await signIn("office");
    const pdcHeader = { date: "2026-12-01", chequeDate: "2026-12-10", chequeNo: "QA-101",
      chequeAmount: 1000, partyName: "QA Cheque Customer", entryNo: "PDC-QA" };
    const pdcReceipt = { id: "pdc-qa-receipt", header: pdcHeader,
      lines: [{ invoiceNo: "QA-INV", invoiceDate: "2026-12-01", billAmount: 1200, paid: 100, received: 900 }] };
    assert.equal((await counterCall(`${pdcPath}/receipt`, pdcReceipt)).status, 403);
    const pdcBaseline = await accountBalances();
    const postPdc = async (type, body) => {
      const result = await adminCall(`${pdcPath}/${type}`, body);
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.deepEqual(await adminCall(`${pdcPath}/${type}`, body), result);
      return result.body.document;
    };
    const pdcStatus = async (id = pdcReceipt.id) => (await app.call(`${pdcPath}/receipt`, { cookie: pdcOffice }))
      .body.cheques.find((cheque) => cheque.id === id)?.status;
    const undoPdc = async (type, id, code = 200) => {
      const path = `${pdcPath}/${type}/${id}/reverse`;
      const reason = { reason: "Cheque rehearsal reversal" };
      const result = await adminCall(path, reason);
      assert.equal(result.status, code, JSON.stringify(result.body));
      if (code === 200) assert.deepEqual(await adminCall(path, reason), result);
    };
    const receipt = await postPdc("receipt", pdcReceipt);
    assert.equal(receipt.lines[0].balance, 200);
    assert.equal(receipt.totalAmount, 900);
    assert.equal(await pdcStatus(), "Pending");
    assert.deepEqual(await accountBalances(), pdcBaseline);
    assert.equal((await adminCall(`${pdcPath}/receipt`, { ...pdcReceipt, id: "pdc-qa-duplicate" })).status, 409);
    const pdcBank = "QA Cheque Bank";
    const pdcLine = { chequeNo: pdcHeader.chequeNo, chequeDate: pdcHeader.chequeDate, amount: pdcHeader.chequeAmount,
      partyName: pdcHeader.partyName };
    const submission = { id: "pdc-qa-submission", header: { date: "2026-12-08", bankAccount: pdcBank }, lines: [pdcLine] };
    await postPdc("submission", submission);
    assert.equal(await pdcStatus(), "Submitted");
    assert.deepEqual(await accountBalances(), pdcBaseline);
    const clearance = { id: "pdc-qa-clearance", header: { date: "2026-12-10" },
      lines: [{ chequeId: receipt.id, submissionId: submission.id }] };
    assert.equal((await adminCall(`${pdcPath}/clearance`, { ...clearance, header: { date: "2026-12-09" } })).status, 400);
    assert.equal((await postPdc("clearance", clearance)).totalAmount, 1000);
    assert.equal(await pdcStatus(), "Cleared");
    assert.deepEqual(invoiceNet(await invoiceRows(clearance.id)), { [pdcBank]: 100000, [pdcHeader.partyName]: -100000 });
    await undoPdc("receipt", receipt.id, 409);
    const bounce = { id: "pdc-qa-bounce", header: { date: "2026-12-11", bankAccount: pdcBank },
      lines: [{ ...pdcLine, entryNo: pdcHeader.entryNo, type: "PDC", serviceChargeBank: 3, serviceChargeParty: 5 }] };
    assert.equal((await adminCall(`${pdcPath}/bounce`, { ...bounce, header: { ...bounce.header, bankAccount: "Other Bank" } })).status, 409);
    const bounced = await postPdc("bounce", bounce);
    assert.equal(await pdcStatus(), "Bounced");
    assert.deepEqual(invoiceNet(await invoiceRows(bounce.id)), {
      [pdcBank]: -100300, [pdcHeader.partyName]: 100500, "Bank Charges": 300, "Cheque Bounce Charges": -500
    });
    const represent = { id: "pdc-qa-represent", header: { date: "2026-12-12", bankAccount: pdcBank,
      bouncedChequeId: `${bounced.id}:${bounced.lines[0].id}` }, lines: [] };
    await postPdc("request", represent);
    assert.equal(await pdcStatus(), "Represented");
    await undoPdc("bounce", bounce.id, 409);
    const resubmission = { ...submission, id: "pdc-qa-resubmit", header: { ...submission.header, date: "2026-12-12" } };
    await postPdc("submission", resubmission);
    const secondClearance = { ...clearance, id: "pdc-qa-reclear", header: { date: "2026-12-13" } };
    assert.equal((await adminCall(`${pdcPath}/clearance`, secondClearance)).status, 409);
    secondClearance.lines = [{ chequeId: receipt.id, submissionId: resubmission.id }];
    await postPdc("clearance", secondClearance);
    assert.equal(await pdcStatus(), "Cleared");
    await undoPdc("clearance", secondClearance.id);
    await undoPdc("submission", resubmission.id);
    await undoPdc("request", represent.id);
    await undoPdc("bounce", bounce.id);
    assert.equal(await pdcStatus(), "Cleared");
    await undoPdc("clearance", clearance.id);
    assert.equal(await pdcStatus(), "Submitted");
    await undoPdc("submission", submission.id);
    assert.equal(await pdcStatus(), "Pending");
    await undoPdc("receipt", receipt.id);
    assert.equal(await pdcStatus(), undefined);
    await assertInvoiceReversed(clearance.id, 2);
    await assertInvoiceReversed(bounce.id, 6);
    const issuedCheque = { ...pdcReceipt, id: "pdc-qa-issued", header: { ...pdcHeader, chequeNo: "QA-102",
      partyName: "QA Cheque Supplier", entryNo: "PDC-OUT", bankAccount: pdcBank } };
    await postPdc("pdcRequest", { ...issuedCheque, id: "pdc-qa-request" });
    assert.equal(await pdcStatus("pdc-qa-request"), undefined);
    await postPdc("issue", issuedCheque);
    const outgoingLine = { ...pdcLine, partyName: issuedCheque.header.partyName, chequeNo: issuedCheque.header.chequeNo };
    const outgoingSubmission = { ...submission, id: "pdc-qa-out-submit", lines: [outgoingLine] };
    await postPdc("submission", outgoingSubmission);
    const preClearBounce = { ...bounce, id: "pdc-qa-uncleared-bounce", lines: [outgoingLine] };
    await postPdc("bounce", preClearBounce);
    assert.deepEqual(await invoiceRows(preClearBounce.id), []);
    await undoPdc("bounce", preClearBounce.id);
    const outgoingClear = { ...clearance, id: "pdc-qa-out-clear",
      lines: [{ chequeId: issuedCheque.id, submissionId: outgoingSubmission.id }] };
    await postPdc("clearance", outgoingClear);
    assert.deepEqual(invoiceNet(await invoiceRows(outgoingClear.id)), { [pdcBank]: -100000, [outgoingLine.partyName]: 100000 });
    await undoPdc("clearance", outgoingClear.id);
    for (const [account, balance] of Object.entries(await accountBalances())) assert.equal(balance, pdcBaseline[account] || 0);
    const schemesPath = `${api}/schemes`;
    const schemeBaseline = await accountBalances();
    const schemeMaster = { id: "scheme-qa-master", kind: "master", record: {
      schemeId: "QA", schemeName: "QA Monthly Gold", periodFrom: "2026-01-01", periodTo: "2027-01-01",
      schemeHead: "Scheme Cash", schemeCash: "Cash in Hand", amount: 3000, noOfEmi: 6, emiAmount: 500
    } };
    const schemeMember = { id: "scheme-qa-enrollment", kind: "member", record: { memberId: "H-REC", member: "QA Scheme Customer",
      schemeLines: [{ scheme: schemeMaster.record.schemeName, book: "QA00001", qty: 1,
        joinDate: "2026-12-01", endDate: "2027-01-01", opDate: "2026-12-01", opAmount: 100, opWeight: 0.01 }] } };
    const postScheme = async (body) => {
      const result = await adminCall(schemesPath, body);
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.deepEqual(await adminCall(schemesPath, body), result);
      return result.body.record;
    };
    const memberSnapshot = async () => (await app.call(schemesPath, { cookie: pdcOffice })).body.members
      .find(({ memberId }) => memberId === schemeMember.record.memberId);
    assert.equal((await counterCall(schemesPath)).status, 403);
    await postScheme(schemeMaster);
    await postScheme(schemeMember);
    const openedScheme = await memberSnapshot();
    assert.deepEqual([openedScheme.investedAmount, openedScheme.accumulatedWeight], [100, 0.01]);
    const installment = { id: "scheme-qa-pay-1", kind: "collection", record: {
      date: "2026-12-05", cashBank: "Cash in Hand", goldRate: 10000, autoVoucher: true,
      lines: [{ headId: openedScheme.memberId, book: openedScheme.book, amount: 500, goldRate: 10000, weight: 999 }]
    } };
    const secondInstallment = { ...installment, id: "scheme-qa-pay-2", record: { ...installment.record, date: "2026-12-06",
      cashBank: "QA Scheme Bank", lines: [{ ...installment.record.lines[0], amount: 600, goldRate: 12000 }] } };
    const savedInstallment = await postScheme(installment);
    const savedSecond = await postScheme(secondInstallment);
    assert.equal(savedInstallment.lines[0].weight, 0.05);
    assert.notEqual(savedInstallment.voucherNo, savedSecond.voucherNo);
    const invested = await memberSnapshot();
    assert.equal(invested.investedAmount, 1200);
    assert.ok(Math.abs(invested.accumulatedWeight - 0.11) < 1e-10);
    const redeem = { id: "scheme-qa-redeem", kind: "closure", record: {
      date: "2026-12-10", cashBank: "QA Scheme Bank", averageGoldRate: invested.averageRate, goldRate: 10000,
      lines: [{ headId: invested.memberId, book: invested.book, amount: 1200, weight: 0.11, mode: "Close" }]
    } };
    const schemeRefund = { ...redeem, id: "scheme-qa-refund", record: { ...redeem.record, date: "2026-12-09",
      lines: [{ ...redeem.record.lines[0], amount: 200, weight: 0.02, mode: "Refund" }] } };
    await postScheme(schemeRefund);
    assert.equal((await memberSnapshot()).investedAmount, 1000);
    assert.equal((await adminCall(schemesPath, redeem)).status, 409);
    redeem.record.lines[0].amount = 1000;
    redeem.record.lines[0].weight = 0.09;
    await postScheme(redeem);
    const redeemed = await memberSnapshot();
    assert.equal(redeemed.investedAmount, 0);
    assert.ok(redeemed.accumulatedWeight < 1e-10);
    assert.equal(redeemed.schemeStatus, "Closed");
    const settledScheme = await accountBalances();
    assert.equal(settledScheme[schemeMember.record.member], 0);
    assert.equal(settledScheme["Cash in Hand"] - schemeBaseline["Cash in Hand"], 50000);
    assert.equal(settledScheme["QA Scheme Bank"], -60000);
    const undoScheme = (voucher) => ({ id: `${voucher.id}-undo`, kind: voucher.kind, target: voucher.id, reason: "Scheme reimbursement rehearsal" });
    assert.equal((await adminCall(schemesPath, undoScheme(installment))).status, 409);
    await postScheme(undoScheme(redeem));
    assert.equal((await memberSnapshot()).schemeStatus, "Active");
    assert.equal((await memberSnapshot()).investedAmount, 1000);
    await postScheme(undoScheme(schemeRefund));
    await postScheme(undoScheme(secondInstallment));
    await postScheme(undoScheme(installment));
    const restoredEnrollment = await memberSnapshot();
    assert.equal(restoredEnrollment.investedAmount, 100);
    assert.equal((await accountBalances())[schemeMember.record.member], -10000);
    await postScheme({ id: "scheme-qa-enrollment-undo", kind: "member", target: restoredEnrollment.memberId,
      version: restoredEnrollment.version, reason: "Enrollment rehearsal completed" });
    assert.equal(await memberSnapshot(), undefined);
    for (const [account, balance] of Object.entries(await accountBalances())) assert.equal(balance, schemeBaseline[account] || 0);
    const sharedLedgerRows = (await adminCall(accountLedgerPath)).body.rows;
    const expenseSettlement = sharedLedgerRows.filter(({ id, account }) => id === cashExpense.id && account === "Cash in Hand");
    assert.equal(expenseSettlement.length, 2);
    assert.deepEqual(expenseSettlement.find(({ reversal }) => reversal === 0), { ...expenseCashRows[0], account: "Cash in Hand" });
    assert.deepEqual(expenseSettlement.find(({ reversal }) => reversal === 1), { ...expenseCashRows[1], account: "Cash in Hand" });
    const ledgerNet = new Map();
    for (const { account, debitPaise, creditPaise } of sharedLedgerRows) {
      ledgerNet.set(account, (ledgerNet.get(account) || 0) + debitPaise - creditPaise);
    }
    assert.deepEqual(Object.fromEntries(ledgerNet), await accountBalances());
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
      .find(({ account }) => account === "Cash in Hand").balancePaise, originalDiamondCash + 62100);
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
      ["Cash in Hand", originalDiamondCash], ["Diamond Customer Settlements", 0]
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
    const crosstabStock = (await adminCall(`${api}/report-sources/stock`)).body.stock;
    assert.deepEqual(crosstabStock.find(({ barcode }) => barcode === "FULL-A").history
      .filter(({ kind }) => kind.startsWith("item-transfer")), transfers);
    assert.ok(transfers.every(({ before, after }) => before.qty === after.qty && before.gross === after.gross));
    assert.equal(crosstabStock.find(({ barcode }) => barcode === "EX-TRADE-BILL-1").history[0].kind, "exchange-receipt");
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
