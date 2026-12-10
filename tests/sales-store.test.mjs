import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { openSalesStore } from "../core/sales-store.mjs";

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
