import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { installSharedAudit } from "./shared-utilities.mjs";

const deriveKey = promisify(scrypt);
const sessionLifetimeMs = 8 * 60 * 60 * 1000;
const roles = new Set(["admin", "billing"]);

function tokenDigest(token) {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeUsername(username) {
  return typeof username === "string" ? username.trim().toLowerCase() : "";
}

function passwordLength(password) {
  return typeof password === "string" ? Buffer.byteLength(password, "utf8") : 0;
}

export function openStaffAuth(path) {
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS staff_accounts (
        username TEXT PRIMARY KEY,
        role TEXT NOT NULL CHECK (role IN ('admin', 'billing')),
        salt BLOB NOT NULL,
        password_hash BLOB NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS staff_sessions (
        token_digest TEXT PRIMARY KEY,
        username TEXT NOT NULL REFERENCES staff_accounts (username) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      ) STRICT;
    `);
  } catch (error) {
    db.close();
    throw error;
  }

  const createAccount = db.prepare("INSERT INTO staff_accounts VALUES (?, ?, ?, ?)");
  const accountByName = db.prepare("SELECT * FROM staff_accounts WHERE username = ?");
  const createSession = db.prepare("INSERT INTO staff_sessions VALUES (?, ?, ?)");
  const deleteSession = db.prepare("DELETE FROM staff_sessions WHERE token_digest = ?");
  const deleteExpired = db.prepare("DELETE FROM staff_sessions WHERE expires_at <= ?");
  const sessionByDigest = db.prepare(`
    SELECT username, role FROM staff_sessions JOIN staff_accounts USING (username)
    WHERE token_digest = ? AND expires_at > ?
  `);
  const dummySalt = randomBytes(16);
  const dummyHash = randomBytes(64);
  const audit = installSharedAudit(db);

  return {
    async createAccount({ username, password, role }) {
      const name = normalizeUsername(username);
      if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(name) || !roles.has(role)) {
        throw new TypeError("Invalid staff username or role.");
      }
      if (passwordLength(password) < 15 || passwordLength(password) > 256) {
        throw new RangeError("Use a password from 15 to 256 bytes.");
      }
      const salt = randomBytes(16);
      const hash = await deriveKey(password, salt, 64);
      createAccount.run(name, role, salt, hash);
    },
    async resetPassword(username, password) {
      const name = normalizeUsername(username);
      if (passwordLength(password) < 15 || passwordLength(password) > 256) throw new RangeError("Use a password from 15 to 256 bytes.");
      const salt = randomBytes(16);
      const hash = await deriveKey(password, salt, 64);
      db.exec("BEGIN IMMEDIATE");
      try {
        if (!db.prepare("UPDATE staff_accounts SET salt = ?, password_hash = ? WHERE username = ?").run(salt, hash, name).changes) {
          throw new Error("Demo account not found.");
        }
        db.prepare("DELETE FROM staff_sessions WHERE username = ?").run(name);
        audit(name, "Local staff password reset");
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    async signIn({ username, password }) {
      const name = normalizeUsername(username);
      if (!name || name.length > 64 || passwordLength(password) === 0 || passwordLength(password) > 256) return null;
      const account = accountByName.get(name);
      const hash = await deriveKey(password, account?.salt ?? dummySalt, 64);
      if (!timingSafeEqual(hash, account?.password_hash ?? dummyHash) || !account) return null;
      const token = randomBytes(32).toString("base64url");
      const now = Date.now();
      deleteExpired.run(now);
      createSession.run(tokenDigest(token), name, now + sessionLifetimeMs);
      audit(name, "Staff signed in");
      return token;
    },
    getStaff(token) {
      if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) return null;
      const staff = sessionByDigest.get(tokenDigest(token), Date.now());
      return staff ? { ...staff } : null;
    },
    signOut(token) {
      if (typeof token === "string" && /^[\w-]{43}$/.test(token)) {
        const digest = tokenDigest(token);
        const staff = sessionByDigest.get(digest, Date.now());
        deleteSession.run(digest);
        if (staff) audit(staff.username, "Staff signed out");
      }
    },
    close() {
      db.close();
    }
  };
}
