import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

test("pilot stock form preserves four-decimal weight and retries the same intake", async () => {
  const source = await readFile(new URL("../pilot/stock.js", import.meta.url), "utf8");
  const ids = new Map();
  const element = () => ({
    handlers: {},
    replaceChildren() {},
    addEventListener(name, handler) { this.handlers[name] = handler; }
  });
  function getElementById(id) {
    if (!ids.has(id)) ids.set(id, element());
    return ids.get(id);
  }
  const get = (id) => getElementById(`pilot-stock${id ? "-" + id : ""}`);
  const form = get("form");
  form.elements = { kind: { value: "receipt" }, reference: { value: "" } };
  form.reset = () => { form.elements.reference.value = ""; };
  const importForm = get("import");
  const imported = [{ barcode: "OPEN-01", itemName: "Pair of earrings", qty: 2, grossUnits: 20001, stoneUnits: 0, sharedRate: true }];
  const file = { size: 500, text: async () => JSON.stringify(imported) };
  importForm.elements = { reference: { value: "" }, file: { files: [file] } };
  get("rate").elements = { rate: { value: "9500.25" } };
  const work = get("work");
  work.reset = () => {};
  work.elements = {
    action: { value: "issue" }, order: { value: "work-1" }, kind: { value: "sample" },
    party: { value: "Workshop" }, barcodes: { value: " TAG-001 " }
  };
  const list = get("tags");
  list.replaceChildren = () => { list.children = []; };
  list.append = (item) => list.children.push(item);
  const remove = element();
  const values = {
    barcode: " TAG-001 ", itemName: " Gold ring ", grossUnits: "2.0001", stoneUnits: ".25", ratePaise: "1000.05",
    vaBasisPoints: "5", stoneChargePaise: "25", taxBasisPoints: "3", cessBasisPoints: "0"
  };
  get("tag").content = { cloneNode: () => ({
    querySelector(name) {
      if (name === "[data-remove-tag]") return remove;
      return { value: values[/^\[name="(.+)"\]$/.exec(name)[1]] };
    }
  }) };
  const calls = [];
  const context = vm.createContext({
    document: { getElementById, createElement: element },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    crypto: { randomUUID: () => "intake-1" },
    fetch: async (path, options) => {
      calls.push({ path, body: options?.body ? JSON.parse(options.body) : undefined });
      if (calls.length === 1) throw new Error("Disconnected");
      if (path.endsWith("/shared-rate")) return { ok: true, status: 200, json: async () => ({ rate: { ratePaise: 950025 } }) };
      if (path.endsWith("/stock-intake-preview")) return { ok: true, status: 200, json: async () => ({ preview: { count: 1 } }) };
      if (path.endsWith("/work-orders")) return { ok: true, status: 200, json: async () => ({ workOrder: {
        id: "work-1", party: "Workshop", reconciliation: {
          issued: { count: 1, netUnits: 20000 }, returned: { count: 0, netUnits: 0 }, pending: { count: 1, netUnits: 20000 }
        }
      } }) };
      if (path.endsWith("/reconciliation")) return { ok: true, status: 200, json: async () => ({ reconciliation: {
        sales: { posted: 1, reversed: 0, invoicedPaise: 200000, receivedPaise: 125000, duePaise: 75000, refundDuePaise: 0 },
        stock: { tags: 2, availableTags: 0, soldTags: 1, pendingWorkTags: 1 },
        paymentTotalsPaise: { cash: 50000, gpay: 0, card: 75000, bank: 0, other: 0 }, exceptions: []
      } }) };
      return { ok: true, status: 200, json: async () => ({ intake: { reference: "Receipt 1", tags: [{}] } }) };
    }
  });
  const mount = vm.runInContext(source.replace(/^export /m, "") + "\nsetStockStaff;", context);
  mount({ username: "counter1", role: "billing" });
  assert.equal(get("").hidden, true);
  mount({ username: "manager", role: "admin" });
  assert.equal(get("").hidden, false);
  form.elements.reference.value = "Receipt 1";
  await form.handlers.submit({ preventDefault() {} });
  assert.equal(get("retry").hidden, false);
  assert.match(get("status").textContent, /not confirmed/);
  await get("retry").handlers.click();
  assert.deepEqual(calls[1], calls[0]);
  assert.deepEqual(calls[0], {
    path: "/api/pilot/stock-intakes",
    body: {
      id: "intake-1", kind: "receipt", reference: "Receipt 1",
      tags: [{ barcode: "TAG-001", itemName: "Gold ring", grossUnits: 20001, stoneUnits: 2500, ratePaise: 100005,
        vaBasisPoints: 500, stoneChargePaise: 2500, taxBasisPoints: 300, cessBasisPoints: 0 }]
    }
  });
  assert.equal(get("retry").hidden, true);
  assert.match(get("status").textContent, /Receipt 1 posted/);
  await get("rate").handlers.submit({ preventDefault() {} });
  assert.equal(calls[2].body.ratePaise, 950025);
  importForm.elements.reference.value = "Opening count";
  await importForm.handlers.submit({ preventDefault() {} });
  assert.equal(calls[3].path, "/api/pilot/stock-intake-preview");
  assert.equal(get("import-post").hidden, false);
  await get("import-post").handlers.click();
  assert.equal(calls[4].path, "/api/pilot/stock-intakes");
  assert.deepEqual(calls[3].body, calls[4].body);
  await work.handlers.submit({ preventDefault() {} });
  assert.deepEqual(calls[5].body, { id: "work-1", kind: "sample", party: "Workshop", barcodes: ["TAG-001"] });
  assert.match(get("work-summary").textContent, /Pending 1 tag\(s\), 2\.0000 g net/);
  await get("reconcile").handlers.click();
  assert.equal(calls[6].path, "/api/pilot/reconciliation");
  assert.equal(calls[6].body, undefined);
});
