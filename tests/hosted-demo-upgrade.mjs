import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile } from "node:fs/promises";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const [previous, next, certArg, keyArg] = process.argv.slice(2);
const localHttp = certArg === "--local-http";
if (!keyArg && !localHttp) throw new Error("Provide previous release, next release, and localhost certificate and key, or --local-http.");
const cert = localHttp ? "" : resolve(certArg), key = localHttp ? "" : resolve(keyArg);
const ca = localHttp ? undefined : await readFile(cert);
const request = localHttp ? httpRequest : httpsRequest;
const folder = await mkdtemp(resolve("dist/.hosted-upgrade-"));
const database = join(folder, "sample.sqlite");
const setup = execFileSync(process.execPath, ["--preserve-symlinks-main", "scripts/start-january-demo.mjs", "--prepare-only"],
  { cwd: resolve(previous), env: { ...process.env, GOLDLAND_JANUARY_DATA: folder }, encoding: "utf8" });
const passwords = new Map(setup.split(/\r?\n/).filter((line) => line.startsWith("demo-")).map((line) => line.split(/\s+/)));
assert.equal(passwords.size, 3);

let port, origin;
let server;
function call(path, { cookie, body } = {}) {
  return new Promise((done, reject) => {
    const data = body && JSON.stringify(body);
    const headers = { origin, host: `localhost:${port}`, ...(cookie && { cookie }),
      ...(data && { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) }) };
    const req = request({ hostname: "127.0.0.1", servername: "localhost", port, path, ca, agent: false,
      method: data ? "POST" : "GET", headers }, (res) => {
      res.setEncoding("utf8");
      let payload = "";
      res.on("data", (chunk) => { payload += chunk; });
      res.on("end", () => done({ status: res.statusCode, data: payload && JSON.parse(payload),
        cookie: res.headers["set-cookie"]?.[0] }));
    });
    req.on("error", reject);
    req.setTimeout(3000, () => req.destroy(new Error("HTTPS rehearsal request timed out.")));
    req.end(data);
  });
}
async function start(release) {
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  ({ port } = listener.address());
  await new Promise((done) => listener.close(done));
  origin = `${localHttp ? "http" : "https"}://localhost:${port}`;
  const env = { ...process.env, PORT: String(port), GOLDLAND_PILOT_ORIGIN: origin,
    GOLDLAND_PILOT_DB: database, GOLDLAND_TLS_CERT: cert, GOLDLAND_TLS_KEY: key };
  if (localHttp) {
    env.GOLDLAND_LOCAL_DEMO = "1";
    env.GOLDLAND_LOCAL_DEMO_DB = database;
  } else delete env.GOLDLAND_LOCAL_DEMO;
  server = spawn(process.execPath, ["--preserve-symlinks-main", "server.mjs"],
    { cwd: resolve(release), env, stdio: "ignore", windowsHide: true });
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      assert.equal((await call("/api/staff/session")).status, 401);
      return;
    } catch (error) {
      if (!["ECONNREFUSED", "ECONNRESET"].includes(error.code)) throw error;
    }
    await delay(100);
  }
  throw new Error("HTTPS server did not start.");
}
async function stop() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}
async function signIn(username) {
  const login = await call("/api/staff/sign-in", { body: { username, password: passwords.get(username) } });
  assert.equal(login.status, 204);
  assert.match(login.cookie, /; Secure; HttpOnly; SameSite=Strict/);
  return login.cookie.split(";")[0];
}
try {
  await start(previous);
  const billing = await signIn("demo-billing-1");
  const barcodes = ["TRAINING-RING-01"];
  const preview = await call("/api/pilot/sale-preview", { cookie: billing, body: { barcodes } });
  assert.equal(preview.status, 200);
  const posted = await call("/api/pilot/sales", { cookie: billing,
    body: { id: "https-upgrade-sale", barcodes, quote: preview.data.preview.quote, payment: { cash: 10000 } } });
  assert.equal(posted.status, 200);
  await stop();
  await start(next);
  const office = await signIn("demo-office");
  await signIn("demo-billing-1");
  await signIn("demo-billing-2");
  const reopened = await call("/api/pilot/sales/https-upgrade-sale", { cookie: office });
  assert.deepEqual(reopened.data, posted.data);
  const stock = await call("/api/pilot/stock-register", { cookie: office });
  assert.equal(stock.data.stock.find(({ barcode }) => barcode === barcodes[0]).qty, 0);
  if (process.argv.includes("--test-reset")) {
    const output = execFileSync(process.execPath, ["--preserve-symlinks-main", "scripts/start-january-demo.mjs", "--reset-passwords"],
      { cwd: resolve(next), env: { ...process.env, GOLDLAND_JANUARY_DATA: folder }, encoding: "utf8" });
    assert.equal((await call("/api/staff/session", { cookie: office })).status, 401);
    assert.equal((await call("/api/staff/sign-in", { body: { username: "demo-office", password: passwords.get("demo-office") } })).status, 401);
    for (const line of output.split(/\r?\n/).filter((line) => line.startsWith("demo-"))) {
      const [username, password] = line.split(/\s+/);
      passwords.set(username, password);
    }
    const resetOffice = await signIn("demo-office");
    await signIn("demo-billing-1");
    await signIn("demo-billing-2");
    assert.deepEqual((await call("/api/pilot/sales/https-upgrade-sale", { cookie: resetOffice })).data, posted.data);
    assert.deepEqual((await call("/api/pilot/stock-register", { cookie: resetOffice })).data, stock.data);
    console.log("All three reset logins passed; previous password and session rejected; invoice and stock preserved.");
  }
  console.log(`${localHttp ? "Laptop" : "HTTPS"} upgrade passed. Three original logins, invoice, payment and stock persisted across releases.`);
} finally {
  await stop();
}
