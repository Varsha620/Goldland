import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

test("pilot sign-in follows the server session and confirms sign-out", async () => {
  const browserModule = await readFile(new URL("../pilot/sign-in.js", import.meta.url), "utf8");
  assert.match(browserModule, /^import \{ setSalesStaff \} from "\.\/sales\.js";/);
  assert.match(browserModule, /^import \{ setStockStaff \} from "\.\/stock\.js";/m);
  const source = browserModule.replace(/^import \{ set(?:Sales|Stock)Staff \} from "\.\/\w+\.js";\r?\n/gm, "");
  const element = () => ({
    hidden: true,
    handlers: {},
    addEventListener(name, handler) { this.handlers[name] = handler; }
  });
  const status = element();
  const form = element();
  const submit = element();
  const logout = element();
  const retry = element();
  form.querySelector = () => submit;
  form.elements = { username: { value: "" }, password: { value: "" } };
  form.reset = () => { form.elements.username.value = ""; form.elements.password.value = ""; };
  const elements = { "staff-status": status, "staff-login": form, "staff-logout": logout, "staff-retry": retry };
  const calls = [];
  const replies = [];
  const salesSessions = [];
  const fetch = async (path, options) => {
    calls.push({ path, options });
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return { status: reply.status, ok: reply.status < 400, json: async () => reply.body };
  };
  const submitForm = () => form.handlers.submit({ preventDefault() {} });
  const enterCredentials = () => {
    form.elements.username.value = "counter1";
    form.elements.password.value = "test passphrase";
  };

  replies.push(new Error("Offline"));
  await vm.runInNewContext(source, {
    document: { getElementById: (id) => elements[id] },
    setSalesStaff: (staff) => salesSessions.push(staff?.username ?? null),
    setStockStaff() {},
    fetch,
    FormData: class {
      constructor(input) { this.fields = Object.fromEntries(Object.entries(input.elements).map(([name, { value }]) => [name, value])); }
      get(name) { return this.fields[name]; }
    }
  });
  assert.equal(form.hidden, true);
  assert.equal(retry.hidden, false);

  replies.push({ status: 401 });
  await retry.handlers.click();
  assert.equal(form.hidden, false);
  replies.push({ status: 401 });
  enterCredentials();
  await submitForm();
  assert.match(status.textContent, /incorrect/);
  assert.equal(form.elements.password.value, "");
  assert.equal(logout.hidden, true);

  replies.push({ status: 204 }, { status: 200, body: { staff: { username: "counter1" } } });
  enterCredentials();
  await submitForm();
  assert.deepEqual(JSON.parse(calls[3].options.body), { username: "counter1", password: "test passphrase" });
  assert.equal(form.hidden, true);
  assert.equal(logout.hidden, false);
  assert.match(status.textContent, /Signed in as counter1/);

  replies.push(new Error("Offline"), { status: 204 });
  await logout.handlers.click();
  assert.equal(logout.hidden, false);
  assert.match(status.textContent, /could not be confirmed/);
  await logout.handlers.click();
  assert.equal(logout.hidden, true);
  assert.equal(form.hidden, false);
  assert.match(status.textContent, /signed out/);
  assert.deepEqual(salesSessions, [null, null, "counter1", null]);
  assert.deepEqual(calls.map(({ path }) => path), [
    "/api/staff/session", "/api/staff/session", "/api/staff/sign-in", "/api/staff/sign-in",
    "/api/staff/session", "/api/staff/sign-out", "/api/staff/sign-out"
  ]);
});
