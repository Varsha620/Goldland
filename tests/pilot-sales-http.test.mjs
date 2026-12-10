import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { createPilotSalesRoutes } from "../core/pilot-sales-http.mjs";
import { openSalesStore } from "../core/sales-store.mjs";
import { openStaffAuth } from "../core/staff-auth.mjs";

test("pilot routes post a server-priced sale, enforce staff permissions and audit reversal", async () => {
  const auth = openStaffAuth(":memory:");
  const sales = openSalesStore(":memory:");
  const origin = "https://127.0.0.1:4173";
  const routes = createPilotSalesRoutes({ auth, sales, origin });
  async function request(path, { token, body, source = origin } = {}) {
    const bytes = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = Readable.from(bytes ? [bytes] : []);
    req.method = bytes ? "POST" : "GET";
    req.headers = { origin: source };
    if (token) req.headers.cookie = `__Host-goldland-session=${token}`;
    if (bytes) {
      req.headers["content-type"] = "application/json";
      req.headers["content-length"] = String(bytes.length);
    }
    const response = {};
    const handled = await routes(req, {
      setHeader() {},
      writeHead(status) { response.status = status; },
      end(value) { response.body = value.startsWith("<!doctype") ? value : JSON.parse(value); }
    }, path);
    assert.equal(handled, true);
    return response;
  }
  try {
    const password = "staff pilot test passphrase";
    await auth.createAccount({ username: "counter1", password, role: "billing" });
    await auth.createAccount({ username: "manager", password, role: "admin" });
    const billing = await auth.signIn({ username: "counter1", password });
    const admin = await auth.signIn({ username: "manager", password });
    const tag = {
      barcode: "TAG-A", itemName: "Gold ring", grossUnits: 20001, stoneUnits: 2500,
      sharedRate: true, vaBasisPoints: 500, stoneChargePaise: 2500, taxBasisPoints: 300
    };
    const ratePath = "/api/pilot/shared-rate";
    assert.equal((await request(ratePath, { token: billing, body: { ratePaise: 100000 } })).status, 403);
    assert.equal((await request(ratePath, { token: admin, body: { ratePaise: 100000 } })).status, 200);
    const intakePath = "/api/pilot/stock-intakes";
    const intake = { id: "stock-1", kind: "opening", reference: "Opening count 1", tags: [tag] };
    assert.equal((await request(intakePath, { token: billing, body: intake })).status, 403);
    const intakePreview = "/api/pilot/stock-intake-preview";
    assert.equal((await request(intakePreview, { token: admin, body: { ...intake, tags: [tag, tag] } })).status, 400);
    assert.deepEqual((await request(intakePreview, { token: admin, body: intake })).body, { preview: { count: 1 } });
    assert.equal(sales.getTag("TAG-A"), null);
    const received = await request(intakePath, { token: admin, body: intake });
    assert.equal(received.status, 200);
    assert.equal(received.body.intake.postedBy, "manager");
    assert.deepEqual(await request(intakePath, { token: admin, body: intake }), received);
    assert.deepEqual(await request(`${intakePath}/stock-1`, { token: admin }), received);
    assert.equal((await request(intakePath, {
      token: admin,
      body: { id: "stock-2", kind: "receipt", reference: "Receipt 1", tags: [{ ...tag, barcode: "TAG-B" }, tag] }
    })).status, 409);
    assert.equal(sales.getTag("TAG-B"), null);
    assert.equal(sales.getStockIntake("stock-2"), null);
    const path = "/api/pilot/sales";
    const barcodes = ["tag-a"];
    assert.equal((await request("/api/pilot/sale-preview", { body: { barcodes } })).status, 401);
    const previewed = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes } });
    assert.equal(previewed.status, 200);
    assert.equal(previewed.body.preview.totalPaise, 191800);
    assert.equal(previewed.body.preview.lines[0].itemName, "Gold ring");
    assert.equal(sales.getTag("tag-a").available, true);
    const invoice = { id: "invoice-1", barcodes, quote: previewed.body.preview.quote,
      payment: { cash: 50025, card: 20000, reference: "<PAY-1>" } };
    const savedPath = `${path}/${invoice.id}`;
    assert.equal((await request(path, { body: invoice })).status, 401);
    assert.equal((await request(savedPath, { token: billing })).status, 404);
    assert.equal((await request(path, { token: billing, body: invoice, source: "https://unrelated.test" })).status, 403);
    assert.equal((await request(path, { token: billing, body: { ...invoice, totalPaise: 1 } })).status, 400);
    assert.equal((await request(path, { token: billing, body: { ...invoice, quote: "0".repeat(64) } })).status, 409);
    assert.equal(sales.getTag("tag-a").available, true);

    const posted = await request(path, { token: billing, body: invoice });
    assert.equal(posted.status, 200);
    assert.equal(posted.body.sale.totalPaise, 191800);
    assert.equal(posted.body.sale.lines[0].makingCharge, 87.51);
    assert.deepEqual(posted.body.sale.lines, previewed.body.preview.lines);
    assert.equal(posted.body.sale.postedBy, "counter1");
    assert.equal(posted.body.sale.payment.receivedPaise, 70025);
    assert.equal(posted.body.sale.payment.balancePaise, 121775);
    assert.equal(posted.body.sale.payment.refundPaise, 0);
    assert.equal((await request(`${savedPath}/print`)).status, 401);
    const printed = await request(`${savedPath}/print`, { token: billing });
    assert.equal(printed.status, 200);
    assert.match(printed.body, /id="printableInvoice"/);
    assert.match(printed.body, /₹1,918\.00/);
    assert.match(printed.body, /₹700\.25/);
    assert.match(printed.body, /₹1,217\.75/);
    assert.match(printed.body, /&lt;PAY-1&gt;/);
    assert.equal((await request(ratePath, { token: admin, body: { ratePaise: 120000 } })).status, 200);
    assert.deepEqual(await request(`${savedPath}/print`, { token: admin }), printed);
    assert.deepEqual(await request(intakePath, { token: admin, body: intake }), received);
    assert.deepEqual(await request(savedPath, { token: admin }), posted);
    assert.deepEqual(await request(path, { token: billing, body: invoice }), posted);
    assert.equal((await request(path, { token: billing, body: { ...invoice, payment: { cash: 1 } } })).status, 409);
    assert.equal((await request(path, { token: billing, body: { ...invoice, id: "invoice-2" } })).status, 409);
    assert.equal(sales.getTag("tag-a").available, false);

    const reversePath = `${savedPath}/reverse`;
    const reversal = { reason: "Duplicate entry" };
    assert.equal((await request(reversePath, { token: billing, body: reversal })).status, 403);
    assert.equal(sales.getTag("tag-a").available, false);
    const reversed = await request(reversePath, { token: admin, body: reversal });
    assert.equal(reversed.status, 200);
    assert.equal(reversed.body.sale.reversal.reversedBy, "manager");
    assert.equal(reversed.body.sale.reversal.reason, reversal.reason);
    assert.deepEqual(reversed.body.sale.lines, posted.body.sale.lines);
    assert.equal(sales.getTag("tag-a").available, true);
    assert.equal((await request(path, { token: billing, body: { ...invoice, id: "invoice-3" } })).status, 409);
    const latest = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes } });
    assert.equal(latest.body.preview.lines[0].rate, 1200);
    const corrections = "/api/pilot/stock-weight-corrections";
    const correction = { id: "correction-1", barcode: "tag-a", reason: "Reweighed",
      expectedGrossUnits: 20001, expectedStoneUnits: 2500, grossUnits: 21002, stoneUnits: 2500 };
    assert.equal((await request(corrections, { token: billing, body: correction })).status, 403);
    const corrected = await request(corrections, { token: admin, body: correction });
    assert.equal(corrected.status, 200);
    assert.deepEqual(await request(corrections, { token: admin, body: correction }), corrected);
    const refreshed = await request("/api/pilot/sale-preview", { token: billing, body: { barcodes } });
    assert.equal(refreshed.body.preview.lines[0].gross, 2.1002);
    assert.equal(sales.getStockIntake("stock-1").tags[0].grossUnits, 20001);
    assert.equal(sales.getSale(invoice.id).lines[0].gross, 2.0001);
    const correctedReverse = `${corrections}/correction-1/reverse`;
    const undone = await request(correctedReverse, { token: admin, body: { reason: "Scale correction" } });
    assert.equal(undone.status, 200);
    assert.equal(sales.getTag("TAG-A").grossUnits, 20001);
    assert.deepEqual(await request(correctedReverse, { token: admin, body: { reason: "Scale correction" } }), undone);
    auth.signOut(billing);
    assert.equal((await request(savedPath, { token: billing })).status, 401);
  } finally {
    sales.close();
    auth.close();
  }
});
