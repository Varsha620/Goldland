import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

test("pilot invoice previews, recovers a pending post and restricts reversal controls", async () => {
  const source = await readFile(new URL("../pilot/sales.js", import.meta.url), "utf8");
  const elements = new Map();
  function element() {
    return {
      hidden: true,
      handlers: {},
      addEventListener(name, handler) { this.handlers[name] = handler; },
      replaceChildren(...children) { this.children = children; }
    };
  }
  function getElementById(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  function form(id, name) {
    const input = element();
    const target = getElementById(`pilot-sales-${id}`);
    target.elements = { [name]: input };
    target.reset = () => { input.value = ""; };
    return target;
  }
  const preview = form("preview", "barcodes");
  const reopen = form("reopen", "invoiceId");
  const reverse = form("reverse", "reason");
  const post = getElementById("pilot-sales-post");
  const paymentFields = [{ name: "cash", value: "" }, { name: "card", value: "" }];
  getElementById("pilot-sales-payment").querySelectorAll = () => paymentFields;
  const status = getElementById("pilot-sales-status");
  const calls = [];
  const replies = [];
  const pending = new Map();
  const context = vm.createContext({
    document: { getElementById, createElement: element },
    sessionStorage: {
      getItem: (key) => pending.get(key), setItem: (key, value) => pending.set(key, value),
      removeItem: (key) => pending.delete(key)
    },
    crypto: { randomUUID: () => "invoice-01" },
    fetch: async (path, options) => {
      calls.push({ path, body: options ? JSON.parse(options.body) : undefined });
      const next = replies.shift();
      if (next instanceof Error) throw next;
      return { status: next.status, ok: next.status < 400, json: async () => next.body };
    }
  });
  const mount = vm.runInContext(source.replace(/^export /m, "") + "\nsetSalesStaff;", context);
  const attempt = (target) => target.handlers.submit({ preventDefault() {} });
  const billing = { username: "counter1", role: "billing" };
  const admin = { username: "manager", role: "admin" };
  const priced = { lines: [{ barcode: "TAG-A", itemName: "Gold ring", gross: 2.0001, stone: 0.25, net: 1.7501, amount: 1918 }], totalPaise: 191800 };
  const invoice = { id: "invoice-01", ...priced, postedBy: "counter1", reversal: null };

  mount(billing);
  preview.elements.barcodes.value = " TAG-A\n";
  replies.push({ status: 200, body: { preview: { ...priced, quote: "test-quote" } } });
  await preview.elements.barcodes.handlers.change();
  assert.deepEqual(calls[0], { path: "/api/pilot/sale-preview", body: { barcodes: ["TAG-A"] } });
  assert.equal(post.hidden, false);
  paymentFields[0].value = "500.25";
  paymentFields[1].value = "200";
  assert.match(getElementById("pilot-sales-total").textContent, /1,918\.00/);
  assert.match(getElementById("pilot-sales-lines").children[0].textContent, /Gold ring \(TAG-A\).*2\.0001 g.*0\.2500 g.*1\.7501 g/);

  replies.push(new Error("Connection lost"));
  await post.handlers.click();
  assert.match(status.textContent, /Posting was not confirmed for invoice invoice-01/);
  assert.equal(pending.size, 1);
  mount(null);
  assert.equal(getElementById("pilot-sales").hidden, true);
  mount(billing);
  assert.equal(reopen.elements.invoiceId.value, "invoice-01");
  replies.push({ status: 200, body: { sale: invoice } });
  await post.handlers.click();
  assert.deepEqual(calls[2], calls[1]);
  assert.deepEqual(calls[1].body.payment, { cash: 50025, card: 20000 });
  assert.equal(pending.size, 0);
  assert.equal(reverse.hidden, true);

  mount(admin);
  reopen.elements.invoiceId.value = invoice.id;
  replies.push({ status: 200, body: { sale: invoice } });
  await attempt(reopen);
  assert.equal(reverse.hidden, false);
  reverse.elements.reason.value = "Duplicate";
  replies.push({ status: 200, body: { sale: { ...invoice, reversal: { reversedBy: "manager", reason: "Duplicate" } } } });
  await attempt(reverse);
  assert.deepEqual(calls[4], { path: "/api/pilot/sales/invoice-01/reverse", body: { reason: "Duplicate" } });
  assert.equal(reverse.hidden, true);
  assert.match(getElementById("pilot-sales-audit").textContent, /Reversed by manager/);
});
