import { openStaffAuth } from "../core/staff-auth.mjs";

const [database, username, role, ...extra] = process.argv.slice(2);
if (!database || !username || !["admin", "billing"].includes(role) || extra.length || process.stdin.isTTY) {
  console.error("Usage: provide one password line on stdin to node scripts/pilot-create-staff.mjs <database> <username> <admin|billing>");
  process.exitCode = 1;
} else {
  let auth;
  try {
    process.stdin.setEncoding("utf8");
    let password = "";
    for await (const chunk of process.stdin) {
      password += chunk;
      if (Buffer.byteLength(password) > 258) throw new Error("Password input is too long.");
    }
    password = password.replace(/\r?\n$/, "");
    if (/[\r\n]/.test(password)) throw new Error("Provide a single password line.");
    auth = openStaffAuth(database);
    await auth.createAccount({ username, role, password });
    console.log("Goldland staff account created.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    auth?.close();
  }
}
