import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { createStaffAuthRoutes } from "../core/staff-auth-http.mjs";
import { openStaffAuth } from "../core/staff-auth.mjs";

const origin = "https://127.0.0.1:4173";

function request(routes, path, { method = "GET", source = origin, body, cookie } = {}) {
  const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
  const req = Readable.from(payload ? [payload] : []);
  req.method = method;
  req.headers = { origin: source, cookie };
  if (payload) {
    req.headers["content-type"] = "application/json";
    req.headers["content-length"] = String(payload.length);
  }
  const response = { headers: {} };
  const res = {
    setHeader(name, value) { response.headers[name.toLowerCase()] = value; },
    writeHead(status) { response.status = status; },
    end(body) { response.body = body && JSON.parse(body); }
  };
  return routes(req, res, path).then((handled) => ({ handled, ...response }));
}

test("staff routes require a same-origin sign-in and issue a secure session cookie", async () => {
  const auth = openStaffAuth(":memory:");
  try {
    const credentials = { username: "counter1", password: "a staff passphrase for testing" };
    await auth.createAccount({ ...credentials, role: "billing" });
    const routes = createStaffAuthRoutes(auth, origin);
    const signIn = "/api/staff/sign-in";
    const session = "/api/staff/session";
    const signOut = "/api/staff/sign-out";
    assert.equal((await request(routes, "/api/unknown")).handled, false);
    assert.equal((await request(routes, session)).status, 401);
    assert.equal((await request(routes, signIn)).headers.allow, "POST");
    assert.equal((await request(routes, signIn, { method: "POST", body: credentials, source: "https://other.test" })).status, 403);
    assert.equal((await request(routes, signIn, { method: "POST", body: { password: "a".repeat(4096) } })).status, 400);

    const login = await request(routes, signIn, { method: "POST", body: credentials });
    assert.equal(login.status, 204);
    assert.equal(login.body, undefined);
    assert.equal(login.headers["cache-control"], "no-store");
    assert.match(login.headers["set-cookie"], /^__Host-goldland-session=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
    const cookie = login.headers["set-cookie"].split(";")[0];
    assert.deepEqual((await request(routes, session, { cookie })).body, {
      staff: { username: "counter1", role: "billing" }
    });
    assert.equal((await request(routes, session, { cookie: `${cookie}; ${cookie}` })).status, 401);
    assert.equal((await request(routes, signOut, { method: "POST", cookie, source: "https://other.test" })).status, 403);
    assert.equal((await request(routes, session, { cookie })).status, 200);
    const logout = await request(routes, signOut, { method: "POST", cookie });
    assert.equal(logout.status, 204);
    assert.match(logout.headers["set-cookie"], /Max-Age=0/);
    assert.equal((await request(routes, session, { cookie })).status, 401);
  } finally {
    auth.close();
  }
});

test("failed sign-in attempts are throttled across accounts", async () => {
  const auth = openStaffAuth(":memory:");
  try {
    const routes = createStaffAuthRoutes(auth, origin);
    const signIn = (username) => request(routes, "/api/staff/sign-in", {
      method: "POST", body: { username, password: "incorrect" }
    });
    for (let attempt = 0; attempt < 12; attempt++) {
      assert.equal((await signIn(`staff${attempt}`)).status, 401);
    }
    const limited = await signIn("another-staff");
    assert.equal(limited.status, 429);
    assert.ok(limited.headers["retry-after"] > 0);
  } finally {
    auth.close();
  }
});
