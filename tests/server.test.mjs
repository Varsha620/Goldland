import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("local server serves only public application assets", { timeout: 10000 }, async () => {
  const child = spawn(process.execPath, ["--preserve-symlinks-main", fileURLToPath(new URL("../server.mjs", import.meta.url))], {
    env: { ...process.env, PORT: "0", GOLDLAND_PILOT_DB: "" },
    stdio: ["ignore", "pipe", "inherit"]
  });
  const exited = once(child, "exit");
  try {
    const origin = await Promise.race([
      once(child.stdout, "data").then(([message]) => message.toString().trim().split(" ").at(-1)),
      exited.then(() => assert.fail("Local server exited before startup"))
    ]);
    assert.equal(new URL(origin).hostname, "127.0.0.1");
    for (const [path, contentType] of [
      ["/", "text/html"],
      ["/index.html", "text/html"],
      ["/src/app.js?version=1", "text/javascript"],
      ["/src/shared/invoice-calculations.js", "text/javascript"],
      ["/src/shared/voucher-calculations.js", "text/javascript"],
      ["/src/shared/scheme-calculations.js", "text/javascript"],
      ["/src/shared/invoice-copy.js", "text/javascript"],
      ["/src/styles.css", "text/css"],
      ["/src/barcode.css", "text/css"]
    ]) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get("content-type"), new RegExp(`^${contentType}`));
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.equal(response.headers.get("x-frame-options"), "DENY");
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.ok((await response.text()).length > 0);
    }
    for (const path of ["/goldland.db", "/.git/config", "/server.out.log", "/src/schema.sql", "/README.md", "/src/sections/core/storage.js", "/scripts/app-source.mjs", "/pilot/sign-in.js", "/pilot/sales.js", "/pilot/stock.js", "/pilot/pilot.css", "/api/staff/session", "/api/pilot/sales/invoice-1", "/api/pilot/stock-intakes/stock-1"]) {
      assert.equal((await fetch(origin + path)).status, 404, path);
    }
    for (const path of ["/pilot/workspace", "/api/pilot/masters", "/api/pilot/stock-register"]) {
      assert.equal((await fetch(origin + path)).status, 404, path);
    }
    const head = await fetch(origin + "/", { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    assert.equal((await fetch(origin + "/", { method: "POST" })).status, 405);
  } finally {
    child.kill();
    await exited;
  }
});
