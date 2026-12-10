import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { link, mkdtemp, open, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { backup, DatabaseSync } from "node:sqlite";

const magic = Buffer.from("GLBK0001");
const nonceLength = 12;
const tagLength = 16;
const headerLength = magic.length + nonceLength;
const requiredTables = [
  "staff_accounts", "staff_sessions", "tagged_stock", "tag_pricing", "sales",
  "sale_tags", "sale_posters", "sale_invoice_details", "sale_reversals", "reversed_sale_tags"
];

function checkDatabase(db) {
  const tables = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map(({ name }) => name));
  if (requiredTables.some((table) => !tables.has(table))) throw new Error("This file is not an initialized Goldland pilot database.");
  if (db.prepare("PRAGMA integrity_check").all().some((row) => row.integrity_check !== "ok") ||
      db.prepare("PRAGMA foreign_key_check").get()) {
    throw new Error("The pilot database failed its integrity check.");
  }
}

function prepareRecoveryCopy(path) {
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON;");
    checkDatabase(db);
    db.exec("PRAGMA journal_mode = DELETE; PRAGMA secure_delete = ON; DELETE FROM staff_sessions; VACUUM;");
    checkDatabase(db);
  } finally {
    db.close();
  }
}

async function readKey(path) {
  const key = await readFile(path);
  if (key.length !== 32) throw new Error("The recovery key must be a 32-byte Goldland key file.");
  return key;
}

export async function createRecoveryKey(path) {
  await writeFile(resolve(path), randomBytes(32), { flag: "wx", mode: 0o600, flush: true });
}

async function stagingDirectory(path, operation) {
  const directory = await mkdtemp(join(dirname(path), ".goldland-recovery-"));
  try {
    return await operation(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function seal(source, target, key) {
  const nonce = randomBytes(nonceLength);
  const header = Buffer.concat([magic, nonce]);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(header);
  await writeFile(target, header, { flag: "wx", mode: 0o600 });
  await pipeline(createReadStream(source), cipher, createWriteStream(target, { flags: "a" }));
  const file = await open(target, "a");
  try {
    await file.writeFile(cipher.getAuthTag());
    await file.sync();
  } finally {
    await file.close();
  }
}

async function unseal(source, target, key) {
  const file = await open(source, "r");
  try {
    const { size } = await file.stat();
    if (size <= headerLength + tagLength) throw new Error("The Goldland backup is incomplete.");
    const header = Buffer.alloc(headerLength);
    const tag = Buffer.alloc(tagLength);
    const headerRead = await file.read(header, 0, header.length, 0);
    const tagRead = await file.read(tag, 0, tag.length, size - tagLength);
    if (headerRead.bytesRead !== header.length || tagRead.bytesRead !== tag.length ||
        !header.subarray(0, magic.length).equals(magic)) {
      throw new Error("This file is not a supported Goldland backup.");
    }
    const decipher = createDecipheriv("aes-256-gcm", key, header.subarray(magic.length));
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    await pipeline(
      file.createReadStream({ start: headerLength, end: size - tagLength - 1, autoClose: false }),
      decipher,
      createWriteStream(target, { flags: "wx", mode: 0o600 })
    );
  } finally {
    await file.close();
  }
}

export async function backUpPilot({ source, destination, keyFile }) {
  const sourcePath = resolve(source);
  const target = resolve(destination);
  const key = await readKey(keyFile);
  await stagingDirectory(sourcePath, async (workspace) => {
    const snapshot = join(workspace, "snapshot.sqlite");
    const db = new DatabaseSync(sourcePath, { readOnly: true });
    try {
      await backup(db, snapshot);
    } finally {
      db.close();
    }
    prepareRecoveryCopy(snapshot);
    await stagingDirectory(target, async (output) => {
      const sealed = join(output, "sealed");
      await seal(snapshot, sealed, key);
      await link(sealed, target);
    });
  });
}

export async function restorePilot({ source, destination, keyFile }) {
  const target = resolve(destination);
  const key = await readKey(keyFile);
  await stagingDirectory(target, async (workspace) => {
    const snapshot = join(workspace, "restored.sqlite");
    await unseal(resolve(source), snapshot, key);
    prepareRecoveryCopy(snapshot);
    await link(snapshot, target);
  });
}
