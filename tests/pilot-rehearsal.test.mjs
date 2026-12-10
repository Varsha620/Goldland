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
  } finally {
    if (app) await app.stop();
    await rm(folder, { recursive: true, force: true });
  }
});
