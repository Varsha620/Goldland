import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [version] = process.argv.slice(2);
const portable = process.argv.includes("--portable");
if (!/^\d+\.\d+\.\d+$/.test(version || "")) throw new Error("Provide a release version, for example 0.1.0.");
const project = fileURLToPath(new URL("../", import.meta.url));
const output = join(project, "dist", "releases");
const name = `Goldland-January-Demo-${version}`;
const staging = join(output, name);
await mkdir(output, { recursive: true });
await mkdir(staging);

const files = [
  "package.json", "server.mjs", "index.html", "JANUARY_DEMO_RELEASE.md", "GOLDLAND_DEMO_SETUP.md",
  "SHOP_PILOT_RUNBOOK.md", "SHOP_PILOT_ACCEPTANCE.md", "SHOP_DEMO_HANDOFF.md", "ACCURACY_AUDIT.md", "PILOT_GAPS_AND_QUESTIONS.md",
  "scripts/app-source.mjs", "scripts/build.mjs", "scripts/start-january-demo.mjs",
  "scripts/pilot-create-staff.mjs", "scripts/pilot-recovery.mjs"
];
for (const folder of ["src", "core", "pilot"]) {
  const entries = await readdir(join(project, folder), { recursive: true, withFileTypes: true });
  for (const file of entries) {
    if (file.isFile() && [".mjs", ".js", ".css", ".html", ".json"].includes(extname(file.name))) {
      files.push(join(file.parentPath.slice(project.length), file.name));
    }
  }
}
for (const file of files) {
  const target = join(staging, file);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(join(project, file), target);
}
await writeFile(join(staging, "RELEASE.txt"), `${name}\n`, { flag: "wx" });
if (portable) {
  if (process.platform !== "win32" || process.arch !== "x64") throw new Error("Use the official Windows x64 Node runtime.");
  await mkdir(join(staging, "runtime"));
  await copyFile(process.execPath, join(staging, "runtime", "node.exe"));
  await copyFile(join(project, "dist", "runtime-license", "NODE-LICENSE.txt"), join(staging, "runtime", "NODE-LICENSE.txt"));
  await writeFile(join(staging, "Start Goldland Demo.cmd"), [
    "@echo off", "setlocal", 'cd /d "%~dp0"', 'set "GOLDLAND_RENDER_HTTPS="', 'set "PORT=4183"',
    String.raw`"%~dp0runtime\node.exe" --preserve-symlinks-main scripts\start-january-demo.mjs --open-browser`,
    'if errorlevel 1 pause', ""
  ].join("\r\n"));
  await writeFile(join(staging, "Reset Demo Passwords.cmd"), [
    "@echo off", "setlocal", 'cd /d "%~dp0"', 'set "GOLDLAND_RENDER_HTTPS="',
    'choice /M "Reset all three local demo passwords. Close Goldland before continuing. Proceed"',
    'if errorlevel 2 exit /b 0',
    String.raw`"%~dp0runtime\node.exe" --preserve-symlinks-main scripts\start-january-demo.mjs --reset-passwords`,
    "pause", ""
  ].join("\r\n"));
  await writeFile(join(staging, "READ ME FIRST.txt"), [
    "GOLDLAND SAMPLE DEMO - Windows x64",
    "", "1. Extract the entire ZIP. Open the extracted folder.",
    "2. Double-click Start Goldland Demo.cmd. Keep its window open.",
    "3. Goldland opens in your default browser at http://localhost:4183.",
    "4. The first launch shows sample usernames and passwords. Save them privately.",
    "5. Use demo-office for the office screens. Try TRAINING-RING-01 in Sales Invoice.",
    "", "To stop the demo, press Ctrl+C in its window.",
    "To restart, double-click the launcher and reuse the same login.",
    "If you forgot the passwords, close Goldland and double-click Reset Demo Passwords.",
    "The reset replaces all three demo passwords and signs out those accounts. Bills and stock stay in place.",
    String.raw`The demo stores sample data separately under %LOCALAPPDATA%\Goldland\JanuaryDemo.`,
    "", "UPDATING AN EXISTING DEMO",
    "1. Stop Goldland and use the same PC and Windows account.",
    String.raw`2. In File Explorer, open %LOCALAPPDATA%\Goldland and copy JanuaryDemo to a safe place. Leave the original in place.`,
    "3. Extract this ZIP to a new folder alongside the old release.",
    "4. Double-click Start Goldland Demo in the new folder and use your existing login.",
    "5. Reopen an older invoice and check Stock Register. If anything is missing, stop and contact support.",
    "", "For a Purchase Invoice, leave the barcode blank for an automatic PI-000001 style code, or type your own.",
    "Use only sample records. The shared shop trial is configured separately.", ""
  ].join("\r\n"));
}
const archive = join(output, `${name}.zip`);
execFileSync("tar.exe", ["-a", "-cf", archive, "-C", output, name], { windowsHide: true });
console.log(archive);
