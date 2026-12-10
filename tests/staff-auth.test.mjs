import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { openStaffAuth } from "../core/staff-auth.mjs";

test("staff credentials, roles, session expiration and logout", async () => {
  const directory = mkdtempSync(join(tmpdir(), "goldland-auth-"));
  const path = join(directory, "auth.sqlite");
  const auth = openStaffAuth(path);
  const password = "counter access test passphrase";
  try {
    await assert.rejects(auth.createAccount({ username: "counter1", password: "short", role: "billing" }), /15 to 256/);
    await auth.createAccount({ username: "Counter1", password, role: "billing" });
    assert.equal(await auth.signIn({ username: "missing", password }), null);
    assert.equal(await auth.signIn({ username: "counter1", password: "incorrect" }), null);

    const token = await auth.signIn({ username: " Counter1 ", password });
    const anotherToken = await auth.signIn({ username: "counter1", password });
    assert.notEqual(token, anotherToken);
    assert.deepEqual(auth.getStaff(token), { username: "counter1", role: "billing" });
    auth.signOut(token);
    assert.equal(auth.getStaff(token), null);
    assert.equal(auth.getStaff(anotherToken).role, "billing");

    const db = new DatabaseSync(path);
    try {
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM staff_sessions WHERE token_digest = ?").get(anotherToken).count, 0);
      db.exec("UPDATE staff_sessions SET expires_at = 0");
    } finally {
      db.close();
    }
    assert.equal(auth.getStaff(anotherToken), null);
  } finally {
    auth.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
