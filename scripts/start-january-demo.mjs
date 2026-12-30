import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openStaffAuth } from "../core/staff-auth.mjs";
import { openSalesStore } from "../core/sales-store.mjs";
import { openMasterStore } from "../core/master-store.mjs";

const folder = resolve(process.env.GOLDLAND_JANUARY_DATA || join(process.env.LOCALAPPDATA || homedir(), "Goldland", "JanuaryDemo"));
const database = join(folder, "sample.sqlite");
const port = process.env.PORT || "4183";
const prepareOnly = process.argv.includes("--prepare-only");
const hosted = process.env.GOLDLAND_RENDER_HTTPS === "1";
const reset = process.argv.includes("--reset-passwords");
const demoAccounts = [
  { username: "demo-office", role: "admin" },
  { username: "demo-billing-1", role: "billing" },
  { username: "demo-billing-2", role: "billing" }
];
if (reset) {
  if (hosted) throw new Error("Password reset is available only on the local demo.");
  await import("node:fs/promises").then(({ access }) => access(database));
  const auth = openStaffAuth(database);
  try {
    for (const { username } of demoAccounts) {
      const password = randomBytes(18).toString("base64url");
      await auth.resetPassword(username, password);
      console.log(`${username}  ${password}`);
    }
    console.log("Save these passwords privately. Previous passwords and sessions no longer work.");
  } finally {
    auth.close();
  }
  process.exit(0);
}
if (hosted && (!prepareOnly || resolve(process.env.GOLDLAND_PILOT_DB || ".") !== database)) {
  throw new Error("For Render, prepare the sample database at the configured persistent path.");
}
const hostedPasswords = ["OFFICE", "BILLING_1", "BILLING_2"].map((role) => process.env[`GOLDLAND_DEMO_PASSWORD_${role}`]);
if (hosted && !await import("node:fs/promises").then(({ access }) => access(database).then(() => true, () => false)) &&
    (hostedPasswords.some((password) => !password || Buffer.byteLength(password) < 15) || new Set(hostedPasswords).size !== 3)) {
  throw new Error("Set three distinct initial demo passwords of at least 15 bytes in Render secrets.");
}
await mkdir(folder, { recursive: true, mode: 0o700 });
const created = await open(database, "wx", 0o600).catch((error) => {
  if (error.code !== "EEXIST") throw error;
  return null;
});

if (created) {
  await created.close();
  const auth = openStaffAuth(database);
  const masters = openMasterStore(database);
  const sales = openSalesStore(database);
  const accounts = demoAccounts.map((account, index) => ({
    ...account, password: hosted ? hostedPasswords[index] : randomBytes(18).toString("base64url")
  }));
  try {
    for (const account of accounts) await auth.createAccount(account);
    const snapshot = masters.read();
    snapshot.data.parties.push(
      { id: "TRAINING-CUSTOMER", customerCode: "TRAINING-CUSTOMER", type: "Customer", name: "Training Customer" },
      { id: "TRAINING-SUPPLIER", customerCode: "TRAINING-SUPPLIER", type: "Supplier", name: "Training Supplier" }
    );
    const actor = "demo-office";
    masters.save({ ...snapshot, actor });
    sales.setSharedRate({ ratePaise: 500000, postedBy: actor });
    const tags = JSON.parse(await readFile(new URL("../pilot/opening-stock-sample.json", import.meta.url), "utf8"));
    sales.recordStockIntake({ id: "january-opening-sample", kind: "opening", reference: "January training stock", postedBy: actor, tags });
    if (!hosted) {
      console.log("Save these sample sign-ins in a password manager. They are displayed once.");
      for (const { username, password } of accounts) console.log(`${username}  ${password}`);
    }
  } finally {
    sales.close();
    masters.close();
    auth.close();
  }
}

if (!prepareOnly) {
  if (!created) {
    console.log(`Demo usernames: ${demoAccounts.map(({ username }) => username).join(", ")}`);
    console.log("Use your existing demo password. If forgotten, close Goldland and run Reset Demo Passwords.");
  }
  const env = { ...process.env, PORT: port, GOLDLAND_LOCAL_DEMO: "1", GOLDLAND_LOCAL_DEMO_DB: database };
  delete env.GOLDLAND_RECOVERY_DIR;
  delete env.GOLDLAND_RECOVERY_KEY;
  const openBrowser = process.argv.includes("--open-browser") && process.platform === "win32";
  const child = spawn(process.execPath, ["--preserve-symlinks-main", fileURLToPath(new URL("../server.mjs", import.meta.url))],
    { env, stdio: ["inherit", openBrowser ? "pipe" : "inherit", "inherit"], windowsHide: true });
  if (openBrowser) {
    child.stdout.pipe(process.stdout);
    child.stdout.once("data", () => {
      execFile("explorer.exe", [`http://localhost:${port}`], { windowsHide: true });
    });
  }
  child.on("exit", (code) => { process.exitCode = code ?? 1; });
}
