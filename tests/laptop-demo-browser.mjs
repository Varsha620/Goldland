import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { openStaffAuth } from "../core/staff-auth.mjs";

const chrome = process.argv[2] || "C:/Program Files/Google/Chrome/Application/chrome.exe";
await mkdir("dist", { recursive: true });
const folder = await mkdtemp(join(process.cwd(), "dist/.laptop-check-"));
const db = join(folder, "sample.sqlite");
const password = randomUUID();
const roles = [["office", "admin"], ["billing-1", "billing"], ["billing-2", "billing"]];
const auth = openStaffAuth(db);
try {
  for (const [username, role] of roles) await auth.createAccount({ username, password, role });
} finally {
  auth.close();
}

async function waitFor(operation, label) {
  let last;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      last = await operation();
      if (last) return last;
    } catch (error) {
      last = error.message;
    }
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${label}: ${last}`);
}

const listener = createServer().listen(0, "127.0.0.1");
await once(listener, "listening");
const { port } = listener.address();
await new Promise((resolve) => listener.close(resolve));
const origin = `http://localhost:${port}`;
const children = [];
const launch = (command, args, options = {}) => {
  const child = spawn(command, args, { stdio: "ignore", windowsHide: true, ...options });
  children.push(child);
  return child;
};
const goldland = launch(process.execPath, ["--preserve-symlinks-main", "server.mjs"], { env: {
  ...process.env, PORT: String(port), GOLDLAND_LOCAL_DEMO: "1", GOLDLAND_LOCAL_DEMO_DB: db
} });
const profile = join(folder, "chrome");
launch(chrome, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"]);
let socket;

try {
  await waitFor(async () => (await fetch(origin)).ok, "Goldland server");
  const debuggerPort = await waitFor(async () =>
    (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(/\r?\n/)[0], "Chrome");
  const info = await (await fetch(`http://127.0.0.1:${debuggerPort}/json/version`)).json();
  socket = new WebSocket(info.webSocketDebuggerUrl);
  await once(socket, "open");
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener("message", ({ data }) => {
    const response = JSON.parse(data);
    pending.get(response.id)?.(response);
  });
  async function send(method, params = {}, sessionId) {
    const id = ++sequence;
    try {
      return await Promise.race([
        new Promise((resolve, reject) => {
          pending.set(id, ({ result, error }) => error ? reject(new Error(error.message)) : resolve(result));
          socket.send(JSON.stringify({ id, method, params, sessionId }));
        }),
        delay(15000, null, { ref: false }).then(() => { throw new Error(`Chrome command timed out: ${method}`); })
      ]);
    } finally {
      pending.delete(id);
    }
  }
  async function browser(username) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const command = (method, params) => send(method, params, sessionId);
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await command("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    };
    const go = (path) => command("Page.navigate", { url: origin + path });
    const has = (selector) => evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
    const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const set = (selector, value, event = "change") => evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true }));
    })()`);
    const api = (path, body, method = "POST") => evaluate(`(async () => {
      const body = ${JSON.stringify(body) ?? "undefined"};
      const response = await fetch(${JSON.stringify(path)}, body === undefined ? {} : {
        method: ${JSON.stringify(method)}, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      return { status: response.status, data: await response.json() };
    })()`);
    await go("/");
    await waitFor(() => has("#staff-login:not([hidden])"), `${username} sign-in`);
    await set('#staff-login [name="username"]', username);
    await set('#staff-login [name="password"]', password);
    await click("#staff-login button");
    await waitFor(() => has(".sidebar"), `${username} workspace`);
    assert.equal((await api("/api/staff/session")).data.staff.username, username);
    return { command, evaluate, go, has, click, set, api };
  }

  const [office, first, second] = await Promise.all(roles.map(([username]) => browser(username)));
  const master = (await office.api("/api/pilot/masters")).data;
  master.data.parties.push({ id: "DEMO-SUPPLIER", customerCode: "DEMO-SUPPLIER", type: "Supplier", name: "Training Supplier" });
  const savedMaster = await office.api("/api/pilot/masters", { revision: master.revision, data: master.data }, "PUT");
  assert.equal(savedMaster.status, 200, JSON.stringify(savedMaster.data));
  assert.equal((await office.api("/api/pilot/shared-rate", { ratePaise: 500000 })).status, 200);
  const barcode = "LAPTOP-REHEARSAL-01";
  const purchase = { id: "training-purchase", supplierId: "DEMO-SUPPLIER", reference: "TRAINING-REF",
    header: { entryNo: "TRAINING-PURCHASE", refNo: "TRAINING-REF", date: "2026-12-22", time: "11:45", paymentMode: "Credit",
      itemCategory: "B2B", bankAccount: "", preparedBy: "Office" },
    lines: [{ barcode: "LAPTOP-ORIGINAL", item: "OG", itemName: "Training Gold", qty: 1, gross: 2, stone: 0.25, rate: 1000, taxPct: 3 }],
    amounts: { addition: 50, discount: 20, cess: 5, tdsTcs: -3, roundOff: -0.25, cashPayment: 500 } };
  const original = await office.api("/api/pilot/purchases", purchase);
  assert.equal(original.status, 200, JSON.stringify(original.data));
  const revision = { ...purchase, id: "training-revision", lines: [{ ...purchase.lines[0], barcode, gross: 3 }] };
  const revised = await office.api("/api/pilot/purchases/training-purchase/replace", revision);
  assert.equal(revised.status, 200);
  assert.equal(revised.data.purchase.financials.accountBalance, 2364.75);

  for (const [menu, submenu, shell] of [
    ["Purchase", "data-purchase-section", ".purchase-entry-shell"],
    ["Stock", "data-stock-section", ".stock-adjustment-shell"]
  ]) {
    const view = menu === "Purchase" ? "Purchase Return" : "Stock Adjustments";
    await office.click(`[data-nav="${menu}"]`);
    await waitFor(() => office.has(menu === "Purchase" ? ".purchase-entry-shell" : "[data-shared-barcode]"), `${menu} workspace`);
    const target = `[${submenu}="${view}"]`;
    await waitFor(() => office.has(target), view);
    await office.click(target);
    const field = `${shell} [data-line-field="barcode"]`;
    await waitFor(() => office.evaluate(`document.querySelector(${JSON.stringify(field)})?.list?.id.startsWith("barcode-suggestions-")`), `${view} suggestions`);
    await office.set(field, "laptop-reh", "input");
    assert.ok(await office.evaluate(`Array.from(document.querySelector(${JSON.stringify(field)}).list.options, option => option.value).includes("${barcode}")`));
    await office.set(field, barcode, "change");
    assert.equal(await office.evaluate(`Number(document.querySelector('${shell} [data-line-field="gross"]').value)`), 3);
    assert.equal(await office.evaluate(`Number(document.querySelector('${shell} [data-line-field="stone"]').value)`), 0.25);
  }

  const barcodeField = '.classic-billing-shell [data-line-field="barcode"]';
  const saleEntry = async (counter) => {
    await counter.click('[data-nav="Sales"]');
    await waitFor(() => counter.has(barcodeField), "Sales Invoice");
    await counter.set(barcodeField, barcode, "input");
    await counter.evaluate(`document.querySelector(${JSON.stringify(barcodeField)}).dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))`);
    await waitFor(() => counter.evaluate(`Number(document.querySelector('.classic-billing-shell [data-line-field="gross"]')?.value) === 3
      || document.querySelector('.classic-billing-shell [data-line-field="itemName"]')?.value === "Training Gold"`), "typed barcode autofill");
  };
  await Promise.all([saleEntry(first), saleEntry(second)]);
  await first.evaluate('document.querySelector("[data-sales-payment-field=cash]").focus()');
  await first.set('[data-sales-payment-field="cash"]', "15000", "input");
  const liveTotals = await first.evaluate('document.querySelector(".billing-bottom .total-block").innerText');
  assert.match(liveTotals, /Total Received\s+Rs\.15,000/);
  assert.match(liveTotals, /Change \/ Refund Due\s+Rs\.837/);
  assert.equal(await first.evaluate('document.activeElement.dataset.salesPaymentField'), "cash");
  await first.set('[data-sales-payment-field="cash"]', "500", "input");
  await first.set('[data-sales-payment-field="card"]', "500", "input");
  await first.click('[data-action="save-current-bill"]');
  const saleId = await waitFor(() => first.evaluate(`document.body.innerText.match(/Shared invoice saved[.] Invoice ID ([a-zA-Z0-9_-]+)/)?.[1]`), "Billing 1 save");
  assert.equal(await first.evaluate(`document.querySelector(${JSON.stringify(barcodeField)}).value`), "");
  await second.click('[data-action="save-current-bill"]');
  await waitFor(() => second.evaluate('document.body.innerText.includes("is unavailable")'), "Billing 2 duplicate rejection");
  const sale = (await office.api(`/api/pilot/sales/${saleId}`)).data.sale;
  assert.equal(sale.payment.breakup.cash, 50000);
  assert.equal(sale.payment.breakup.card, 50000);
  const stock = (await office.api("/api/pilot/stock-register")).data.stock.find((row) => row.barcode === barcode);
  assert.equal(stock.qty, 0);
  await office.click('[data-nav="Sales"]');
  await waitFor(() => office.has('[data-sales-payment-field="cash"]'), "office Sales Invoice");
  await office.click('[data-action="edit-current-bill"]');
  const savedRow = `[data-load-existing-record*="${saleId}"]`;
  await waitFor(() => office.has(savedRow), "office invoice picker");
  await office.click(savedRow);
  await waitFor(() => office.evaluate('!document.querySelector(".record-picker-modal") && Number(document.querySelector("[data-sales-payment-field=cash]")?.value) === 500'), "reopened office invoice");
  await office.click('[data-action="print-last-bill"]');
  const printText = await waitFor(() => office.evaluate('document.querySelector(".print-modal #printableInvoice")?.textContent'), "invoice print preview");
  assert.ok(printText.includes(sale.lines[0].itemName), printText);
  const printedAmounts = await office.evaluate('[...document.querySelectorAll(".print-modal #printableInvoice footer strong")].map((cell) => cell.textContent)');
  assert.deepEqual(printedAmounts.slice(-3).map((value) => Number(value.replace(/[^0-9.-]/g, "").replace(/^\./, ""))),
    [sale.totalPaise, sale.payment.receivedPaise, sale.payment.balancePaise].map((value) => value / 100));
  await office.command("Emulation.setEmulatedMedia", { media: "print" });
  assert.deepEqual(await office.evaluate(`[getComputedStyle(document.querySelector("#app")).display,
    getComputedStyle(document.querySelector("#printableInvoice footer strong")).visibility]`), ["none", "visible"]);
  const pdf = await office.command("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
  assert.match(Buffer.from(pdf.data, "base64").subarray(0, 5).toString(), /^%PDF-/);
  await writeFile(join(folder, "sample-customer-copy.pdf"), Buffer.from(pdf.data, "base64"));
  console.log(JSON.stringify({ folder, saleId, totalPaise: sale.totalPaise, receivedPaise: sale.payment.receivedPaise,
    balancePaise: sale.payment.balancePaise, stockQty: stock.qty, duplicateRejected: true, officePrint: true }));
} finally {
  socket?.close();
  for (const child of children.reverse()) {
    if (child.exitCode === null) child.kill();
  }
}
