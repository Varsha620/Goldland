import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { openSalesStore } from "../core/sales-store.mjs";
import { printPilotInvoice } from "../core/pilot-invoice-print.mjs";
import { openMasterStore } from "../core/master-store.mjs";
import { planLegacyOrderImport } from "../core/legacy-order-import.mjs";

test("browser order import preserves net advances, can be rerun, and rolls back conflicts", () => {
  const folder = mkdtempSync(join(tmpdir(), "goldland-legacy-orders-"));
  const path = join(folder, "orders.sqlite");
  const masters = openMasterStore(path);
  const store = openSalesStore(path);
  try {
    const snapshot = masters.read();
    snapshot.data.parties.push({ id: "NEW-C", customerCode: "NEW-C", name: "Shop sample", type: "Customer" });
    masters.save({ ...snapshot, actor: "office" });
    const source = { customerMap: { "OLD-C": "NEW-C" }, state: {
      salesOrders: [{ id: "browser-id-1", entryNo: "LEGACY-40", customerId: "OLD-C", paymentBreakup: { cash: 350 },
        adjustments: { card: 100 }, sections: { sales: [], exchange: [], return: [] } }],
      orderAdvances: [{ id: "browser-a", orderEntryNo: "LEGACY-40", totalAmount: 200 }],
      orderAdvanceRefunds: [{ id: "browser-r", orderId: "browser-id-1", refundAmount: 75 }]
    } };
    const plan = planLegacyOrderImport(source);
    const run = (apply, batch = plan) => store.importLegacyOrders({ ...batch, apply, actor: "office-import" });
    const expected = { orders: 1, advances: 1, refunds: 1, skipped: 0,
      balances: [{ reference: "LEGACY-40", netPaise: 57500, availablePaise: 57500 }] };
    assert.deepEqual(run(false), expected);
    assert.deepEqual(store.listOrderAdvances("NEW-C"), []);
    assert.deepEqual(run(true), expected);
    assert.deepEqual(run(true), { ...expected, orders: 0, advances: 0, refunds: 0, skipped: 3 });
    assert.deepEqual(store.listOrderAdvances("NEW-C"), [{ id: plan.orders[0].order.id, reference: "LEGACY-40", amountPaise: 57500 }]);
    const altered = structuredClone(source);
    altered.state.salesOrders.push({ ...altered.state.salesOrders[0], id: "another-order", entryNo: "LEGACY-41" });
    altered.state.orderAdvanceRefunds[0].refundAmount = 80;
    assert.throws(() => run(true, planLegacyOrderImport(altered)), /differs from its earlier import/);
    assert.equal(store.listSalesOrders().orders.length, 1);
    assert.equal(store.listSalesOrders().movements.length, 2);
    store.addTag({ barcode: "LEGACY-SALE-TAG", grossUnits: 10000, stoneUnits: 0, ratePaise: 100000 });
    const sale = store.postSale({ id: "legacy-redemption", barcodes: ["LEGACY-SALE-TAG"], postedBy: "billing",
      customerId: "NEW-C", orderAdvanceId: plan.orders[0].order.id });
    assert.equal(sale.totalPaise, 42500);
    assert.deepEqual(run(true).balances, [{ reference: "LEGACY-40", netPaise: 57500, availablePaise: 0 }]);
    assert.deepEqual(store.listOrderAdvances("NEW-C"), []);
  } finally {
    store.close();
    masters.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test("edited pricing, coupon and round-off survive an atomic posted bill revision", () => {
  const directory = mkdtempSync(join(tmpdir(), "goldland-sale-revision-"));
  const path = join(directory, "sales.sqlite");
  let store = openSalesStore(path);
  try {
    store.addTag({ barcode: "EDIT-1", grossUnits: 10000, stoneUnits: 0, ratePaise: 100000 });
    const barcodes = ["EDIT-1"];
    const pricingEdits = { "EDIT-1": { qty: 1, rate: 1400, discount: 100 } };
    const quote = store.previewSale(barcodes, [], "", [], pricingEdits).quote;
    const terms = { barcodes, pricingEdits, header: { billNo: "OLD-FORM-1" }, couponPaise: 5000,
      discountPaise: 2500, roundOffPaise: -25, payment: { cash: 100000 } };
    const first = store.postSale({ ...terms, id: "sale-before", postedBy: "billing", quote });
    assert.equal(first.lines[0].amount, 1300);
    assert.equal(first.totalPaise, 122500);
    assert.equal(first.payment.balancePaise, 22475);
    const replacement = { ...terms, id: "sale-after", pricingEdits: { "EDIT-1": { qty: 1, rate: 1500, discount: 100 } } };
    assert.throws(() => store.replaceSale(first.id, replacement, { actor: "other-counter" }), /cannot be edited/);
    assert.throws(() => store.replaceSale(first.id, { ...replacement, pricingEdits: { "EDIT-1": { qty: 2 } } },
      { actor: "billing" }), /full tagged quantity/);
    assert.deepEqual(store.getSale(first.id), first);
    assert.equal(store.getTag("EDIT-1").available, false);
    const saved = store.replaceSale(first.id, replacement, { actor: "billing" });
    assert.equal(saved.lines[0].rate, 1500);
    assert.equal(saved.totalPaise, 132500);
    assert.equal(saved.payment.balancePaise, 32475);
    assert.equal(store.getSale(first.id).supersededBy, saved.id);
    assert.deepEqual(store.replaceSale(first.id, replacement, { actor: "billing" }), saved);
    assert.throws(() => store.replaceSale(first.id, { ...replacement, id: "stale-edit" }, { actor: "billing" }), /has changed/);
    const print = printPilotInvoice(saved);
    for (const value of [/OLD-FORM-1/, /₹1,325\.00/, /₹324\.75/, /₹75\.00/]) assert.match(print, value);
    store.close();
    store = openSalesStore(path);
    assert.deepEqual(store.getSale(saved.id), saved);
    assert.equal(printPilotInvoice(store.getSale(saved.id)), print);
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("one invoice sells, exchanges and returns, then reopens and prints after restart", () => {
  const directory = mkdtempSync(join(tmpdir(), "goldland-mixed-sale-"));
  const path = join(directory, "sales.sqlite");
  let store = openSalesStore(path);
  try {
    store.addTag({ barcode: "OLD-1", grossUnits: 10000, stoneUnits: 0, ratePaise: 100000 });
    store.addTag({ barcode: "NEW-1", grossUnits: 20000, stoneUnits: 0, ratePaise: 100000 });
    store.postSale({ id: "original", barcodes: ["OLD-1"], postedBy: "billing" });
    const exchange = [{ itemName: "Old gold", qty: 1, gross: 0.2, stone: 0, mudLess: 0, lessPct: 0,
      lessWeight: 0, touchPct: 0, touchLess: 0, stoneCharge: 0, rateLessPct: 0, rate: 1000 }];
    const barcodes = ["NEW-1"];
    const returnBarcodes = ["OLD-1"];
    const preview = store.previewSale(barcodes, exchange, undefined, returnBarcodes);
    const header = { billNo: "SHOP-042", entryNo: "042", date: "22/12/2026", staffName: "Counter 1", prepareEinvoice: true };
    const request = { id: "mixed", barcodes, exchange, returnBarcodes, postedBy: "billing", quote: preview.quote,
      header, payment: { cash: 30000, card: 20000 } };
    const posted = store.postSale(request);
    assert.equal(posted.totalPaise, 80000);
    assert.equal(posted.payment.balancePaise, 30000);
    assert.equal(posted.originalSaleId, "original");
    assert.deepEqual(posted.header, header);
    assert.deepEqual(store.postSale(request), posted);
    assert.equal(store.getTag("NEW-1").available, false);
    assert.equal(store.getTag("OLD-1").available, true);
    assert.equal(store.getTag("EX-MIXED-1").available, true);
    assert.throws(() => store.previewSale([], [], undefined, returnBarcodes), /original invoice/);
    const print = printPilotInvoice(posted);
    for (const value of [/SHOP-042/, /Exchange · Old gold/, /Return ·/, /₹800\.00/, /₹300\.00/]) assert.match(print, value);
    store.close();
    store = openSalesStore(path);
    assert.deepEqual(store.getSale("mixed"), posted);
    assert.equal(printPilotInvoice(store.getSale("mixed")), print);
    store.reverseSale({ id: "mixed", reversedBy: "office", reason: "Rehearsal reversal" });
    assert.equal(store.getTag("NEW-1").available, true);
    assert.equal(store.getTag("OLD-1").available, false);
    assert.deepEqual(store.getSale("original").returnedBarcodes, undefined);
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("tagged sales commit atomically, survive reopening, and can be retried", () => {
  const directory = mkdtempSync(join(tmpdir(), "goldland-sales-"));
  const path = join(directory, "sales.sqlite");
  const invoice = { id: "sale-1", barcodes: ["tag-a"], postedBy: "counter1" };
  let store = openSalesStore(path);
  try {
    store.addTag({ barcode: "TAG-A", grossUnits: 20001, stoneUnits: 2500, ratePaise: 100000 });
    store.addTag({ barcode: "TAG-B", grossUnits: 10000, stoneUnits: 0, ratePaise: 100000 });

    assert.throws(() => store.postSale({ ...invoice, barcodes: ["tag-a", "tag-z"] }), /unavailable/);
    assert.equal(store.getSale(invoice.id), null);
    assert.deepEqual(store.getTag("TAG-A"), {
      barcode: "TAG-A", grossUnits: 20001, stoneUnits: 2500, netUnits: 17501, available: true
    });

    const posted = store.postSale(invoice);
    assert.equal(posted.postedBy, "counter1");
    assert.equal(posted.totalPaise, 175000);
    assert.equal(posted.payment.receivedPaise, 0);
    assert.equal(posted.payment.balancePaise, 175000);
    store.close();
    store = null;
    store = openSalesStore(path);
    assert.deepEqual(store.getSale(invoice.id), posted);
    assert.deepEqual(store.postSale(invoice), posted);
    assert.equal(store.getTag("tag-a").available, false);
    assert.throws(() => store.postSale({ ...invoice, barcodes: ["TAG-B"] }), /different posting/);
    assert.throws(() => store.postSale({ ...invoice, postedBy: "counter2" }), /different posting/);
    assert.throws(() => store.postSale({ ...invoice, id: "sale-2" }), /unavailable/);
    assert.equal(store.getSale("sale-2"), null);
    assert.equal(store.getTag("tag-b").available, true);
  } finally {
    store?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a reversal releases stock and preserves the original audited sale through resale", () => {
  const store = openSalesStore(":memory:");
  try {
    store.addTag({ barcode: "TAG-A", grossUnits: 20001, stoneUnits: 2500, ratePaise: 100000 });
    const invoice = { id: "sale-1", barcodes: ["TAG-A"], postedBy: "counter1" };
    const posted = store.postSale(invoice);
    const correction = { id: posted.id, reversedBy: "manager", reason: "Duplicate entry" };
    assert.throws(() => store.reverseSale({ ...correction, reason: " " }), /reason is required/);
    assert.equal(store.getTag("TAG-A").available, false);
    const reversed = store.reverseSale(correction);
    assert.deepEqual(reversed, {
      ...posted,
      reversal: { reversedBy: "manager", reason: correction.reason, reversedAt: reversed.reversal.reversedAt }
    });
    assert.ok(Number.isFinite(Date.parse(reversed.reversal.reversedAt)));
    assert.equal(store.getTag("TAG-A").available, true);
    assert.deepEqual(store.reverseSale(correction), reversed);
    assert.throws(() => store.reverseSale({ ...correction, reason: "Different reason" }), /already been reversed/);
    assert.throws(() => store.postSale(invoice), /already been reversed/);

    const resale = store.postSale({ ...invoice, id: "sale-2", postedBy: "counter2", payment: { bank: 175123 } });
    assert.equal(resale.postedBy, "counter2");
    assert.equal(resale.payment.balancePaise, 123);
    assert.equal(resale.payment.refundPaise, 123);
    assert.equal(store.getTag("TAG-A").available, false);
    assert.deepEqual(store.reverseSale(correction), reversed);
    assert.equal(store.getTag("TAG-A").available, false);
    assert.deepEqual(store.getSale("sale-1"), reversed);
  } finally {
    store.close();
  }
});

test("two billing counters cannot sell the same tag concurrently", { timeout: 15000 }, async () => {
  const directory = mkdtempSync(join(tmpdir(), "goldland-counters-"));
  const path = join(directory, "sales.sqlite");
  const store = openSalesStore(path);
  const gate = new Int32Array(new SharedArrayBuffer(4));
  const workers = [];
  try {
    store.addTag({ barcode: "TAG-A", grossUnits: 20001, stoneUnits: 2500, ratePaise: 100000 });
    const counters = ["counter-1", "counter-2"].map((id) => {
      const worker = new Worker(`
        const { parentPort, workerData } = require("node:worker_threads");
        const gate = new Int32Array(workerData.gate);
        import(workerData.module).then(({ openSalesStore }) => {
          const store = openSalesStore(workerData.path);
          parentPort.postMessage("ready");
          if (Atomics.wait(gate, 0, 0, 8000) === "timed-out") throw new Error("Second counter did not arrive");
          try {
            const sale = store.postSale({ id: workerData.id, barcodes: ["TAG-A"], postedBy: workerData.id });
            parentPort.postMessage({ id: sale.id, posted: true });
          } catch (error) {
            parentPort.postMessage({ id: workerData.id, posted: false, error: error.message });
          } finally {
            store.close();
          }
        }).catch((error) => { throw error; });
      `, { eval: true, workerData: { gate: gate.buffer, id, path, module: new URL("../core/sales-store.mjs", import.meta.url).href } });
      workers.push(worker);
      const ready = once(worker, "message").then(([message]) => assert.equal(message, "ready"));
      const result = ready.then(() => once(worker, "message")).then(([message]) => message);
      return { ready, result };
    });
    const results = Promise.all(counters.map(({ result }) => result));
    const release = Promise.all(counters.map(({ ready }) => ready)).then(() => {
      Atomics.store(gate, 0, 1);
      Atomics.notify(gate, 0);
    });
    const [postings] = await Promise.all([results, release]);
    assert.equal(postings.filter(({ posted }) => posted).length, 1);
    const winner = postings.find(({ posted }) => posted);
    const rejected = postings.find(({ posted }) => !posted);
    assert.match(rejected.error, /TAG-A is unavailable/);
    assert.equal(store.getSale(winner.id).totalPaise, 175000);
    assert.equal(store.getSale(rejected.id), null);
    assert.equal(store.getTag("TAG-A").available, false);
  } finally {
    await Promise.all(workers.map((worker) => worker.terminate()));
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
