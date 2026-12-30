import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { backUpPilot, createRecoveryKey, restorePilot } from "../core/pilot-recovery.mjs";
import { openSalesStore } from "../core/sales-store.mjs";
import { openStaffAuth } from "../core/staff-auth.mjs";

test("encrypted pilot recovery preserves sales, stock and staff accounts and clears sessions", async () => {
  const directory = await mkdtemp(join(tmpdir(), "goldland-recovery-test-"));
  const source = join(directory, "pilot.sqlite");
  const archive = join(directory, "backup.glbk");
  const destination = join(directory, "restored.sqlite");
  const keyFile = join(directory, "recovery.key");
  const wrongKey = join(directory, "other.key");
  const tampered = join(directory, "tampered.glbk");
  const rejected = join(directory, "rejected.sqlite");
  const sales = openSalesStore(source);
  const staff = openStaffAuth(source);
  try {
    const credentials = { username: "counter1", password: "backup test staff passphrase" };
    await staff.createAccount({ ...credentials, role: "billing" });
    const session = await staff.signIn(credentials);
    const intake = sales.recordStockIntake({
      id: "intake-1", kind: "receipt", reference: "Receipt 1", postedBy: "manager",
      tags: [{ barcode: "TAG-SOLD", grossUnits: 12345, stoneUnits: 10, ratePaise: 100000 }]
    });
    sales.addTag({ barcode: "TAG-RETURNED", grossUnits: 54321, stoneUnits: 0, ratePaise: 200000 });
    const posted = sales.postSale({ id: "invoice-1", barcodes: ["TAG-SOLD"], postedBy: "counter1" });
    sales.postSale({ id: "invoice-2", barcodes: ["TAG-RETURNED"], postedBy: "counter1" });
    const reversed = sales.reverseSale({ id: "invoice-2", reversedBy: "manager", reason: "Rehearsal correction" });
    const lock = sales.setDayLock({ command: "lock", from: "2026-12-22", to: "2026-12-23" }, "manager");
    const ledger = sales.listLedgerRows();

    await createRecoveryKey(keyFile);
    await createRecoveryKey(wrongKey);
    await assert.rejects(createRecoveryKey(keyFile), { code: "EEXIST" });
    await backUpPilot({ source, destination: archive, keyFile });
    const payload = await readFile(archive);
    assert.equal(payload.subarray(0, 8).toString(), "GLBK0001");
    assert.equal(payload.includes("SQLite format"), false);
    assert.equal(payload.includes("TAG-SOLD"), false);
    assert.deepEqual(staff.getStaff(session), { username: "counter1", role: "billing" });
    await assert.rejects(backUpPilot({ source, destination: archive, keyFile }), { code: "EEXIST" });
    assert.deepEqual(await readFile(archive), payload);

    await assert.rejects(restorePilot({ source: archive, destination: rejected, keyFile: wrongKey }));
    payload[32] ^= 1;
    await writeFile(tampered, payload);
    await assert.rejects(restorePilot({ source: tampered, destination: rejected, keyFile }));
    assert.equal((await readdir(directory)).includes("rejected.sqlite"), false);
    await assert.rejects(restorePilot({ source: archive, destination: source, keyFile }), { code: "EEXIST" });

    await restorePilot({ source: archive, destination, keyFile });
    const restoredSales = openSalesStore(destination);
    const restoredStaff = openStaffAuth(destination);
    try {
      assert.deepEqual(restoredSales.getSale(posted.id), posted);
      assert.deepEqual(restoredSales.getStockIntake(intake.id), intake);
      assert.deepEqual(restoredSales.getSale(reversed.id), reversed);
      assert.deepEqual(restoredSales.getDayLock(), lock);
      assert.deepEqual(restoredSales.listLedgerRows(), ledger);
      assert.equal(restoredSales.getTag("TAG-SOLD").available, false);
      assert.equal(restoredSales.getTag("TAG-RETURNED").available, true);
      assert.equal(restoredStaff.getStaff(session), null);
      assert.ok(await restoredStaff.signIn(credentials));
    } finally {
      restoredStaff.close();
      restoredSales.close();
    }
    assert.equal((await readdir(directory)).some((entry) => entry.startsWith(".goldland-recovery-")), false);
  } finally {
    staff.close();
    sales.close();
    await rm(directory, { recursive: true, force: true });
  }
});
