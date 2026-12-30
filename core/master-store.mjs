import { DatabaseSync } from "node:sqlite";
import { readToken, reply } from "./staff-auth-http.mjs";

const lists = ["parties", "staffs", "itemMasters", "accountMasters"];
const groups = {
  itemCategories: ["products", "brands", "models", "units", "subGroups", "prefixes"],
  miscellaneous: ["agents", "areas", "costCenters", "discountCoupons", "stockLocations", "cards", "counters", "taxSchedules", "nonTradeSuppliers"]
};
const empty = Object.fromEntries([
  ...lists.map((key) => [key, []]),
  ...Object.entries(groups).map(([key, names]) => [key, Object.fromEntries(names.map((name) => [name, []]))])
]);

function validList(rows, keys) {
  const ids = new Set();
  return Array.isArray(rows) && rows.every((row) => {
    if (!row || Array.isArray(row) || typeof row !== "object" ||
        Object.values(row).some((value) => !["string", "number", "boolean"].includes(typeof value) && value !== null)) return false;
    const rowIds = [...new Set(keys.map((key) => String(row[key] ?? "").trim().toUpperCase()).filter(Boolean))];
    if (!String(row[keys[0]] ?? "").trim() || rowIds.some((id) => ids.has(id))) return false;
    rowIds.forEach((id) => ids.add(id));
    return true;
  });
}

function validMasters(data) {
  if (!data || Object.keys(data).length !== 6) return false;
  const keys = [["id", "customerCode"], ["staffId", "employeeId"], ["itemId"], ["accountId"]];
  return lists.every((list, index) => validList(data[list], keys[index])) &&
    data.parties.every(({ type }) => ["Customer", "Supplier", "Smith", "Refiner", "Jeweller"].includes(type)) &&
    Object.entries(groups).every(([group, names]) => data[group] && Object.keys(data[group]).length === names.length &&
      names.every((name) => validList(data[group][name], ["id"])));
}

export function openMasterStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS shared_masters (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1), revision INTEGER NOT NULL,
      data TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL
    ) STRICT;`);
  db.prepare("INSERT OR IGNORE INTO shared_masters VALUES (1, 0, ?, '', '')").run(JSON.stringify(empty));
  const read = db.prepare("SELECT revision, data, updated_by AS updatedBy, updated_at AS updatedAt FROM shared_masters WHERE singleton = 1");
  const update = db.prepare("UPDATE shared_masters SET revision = revision + 1, data = ?, updated_by = ?, updated_at = ? WHERE singleton = 1 AND revision = ? RETURNING revision, data, updated_by AS updatedBy, updated_at AS updatedAt");
  const decode = (row) => ({ ...row, data: JSON.parse(row.data) });
  return {
    read: () => decode(read.get()),
    save({ revision, data, actor }) {
      if (!Number.isSafeInteger(revision) || revision < 0 || !validMasters(data)) throw new TypeError("Invalid master records.");
      const row = update.get(JSON.stringify(data), actor, new Date().toISOString(), revision);
      return row ? decode(row) : null;
    },
    close: () => db.close()
  };
}

export function createMasterRoutes({ auth, masters, origin }) {
  return async (req, res, pathname) => {
    if (pathname !== "/api/pilot/masters" && pathname !== "/api/pilot/customers") return false;
    const token = readToken(req);
    const staff = auth.getStaff(token);
    const customers = pathname === "/api/pilot/customers";
    if (!staff) reply(res, 401, { error: "Sign in to continue." });
    else if (customers && req.method === "GET") {
      reply(res, 200, { customers: masters.read().data.parties.filter(({ type }) => type === "Customer").map(
        ({ id, customerCode, name, type, phone, mobile, address }) => ({ id, customerCode, name, type, phone, mobile, address })) });
    } else if (!customers && staff.role !== "admin") reply(res, 403, { error: "Administrator access is required." });
    else if (req.method === "GET") reply(res, 200, masters.read());
    else if (req.method !== (customers ? "POST" : "PUT")) {
      res.setHeader("Allow", customers ? "GET, POST" : "GET, PUT");
      reply(res, 405, { error: "Method not allowed." });
    } else if (req.headers.origin !== origin) reply(res, 403, { error: "Request origin is invalid." });
    else {
      const size = Number(req.headers["content-length"]);
      if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json" ||
          !Number.isSafeInteger(size) || size < 1 || size > (customers ? 8192 : 2_000_000)) {
        reply(res, 400, { error: "Invalid master request." });
        return true;
      }
      try {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = Buffer.concat(chunks);
        if (body.length !== size) throw new TypeError("Invalid master request.");
        const input = JSON.parse(body);
        if (auth.getStaff(token)?.username !== staff.username) reply(res, 401, { error: "Sign in again." });
        else if (customers) {
          const fields = ["customerCode", "name", "phone", "address", "place", "city", "state", "panGst"];
          if (!input || Object.keys(input).some((key) => !fields.includes(key)) ||
              fields.some((key) => typeof input[key] !== "string" || input[key].length > (key === "address" ? 500 : 120)) ||
              !input.customerCode.trim() || !input.name.trim() || !input.phone.trim()) throw new TypeError("Invalid customer request.");
          const { revision, data } = masters.read();
          const code = input.customerCode.trim();
          const index = data.parties.findIndex(({ id, customerCode }) =>
            [id, customerCode].some((value) => String(value ?? "").trim().toUpperCase() === code.toUpperCase()));
          if (index >= 0 && data.parties[index].type !== "Customer") {
            reply(res, 409, { error: "That ID belongs to another party. Choose a new customer ID." });
            return true;
          }
          const existing = data.parties[index];
          const customer = { ...existing, ...input, id: existing?.id ?? code, customerCode: existing?.customerCode || code,
            type: "Customer", mobile: input.phone, country: existing?.country || "INDIA", status: existing?.status || "Active" };
          if (existing) data.parties[index] = customer;
          else data.parties.unshift(customer);
          const saved = masters.save({ revision, data, actor: staff.username });
          if (saved) reply(res, 200, { customer });
          else reply(res, 409, { error: "Another counter changed the masters. Refresh and try again." });
        }
        else {
          const { revision, data } = input;
          const saved = masters.save({ revision, data, actor: staff.username });
          if (saved) reply(res, 200, saved);
          else reply(res, 409, { error: "Another counter changed the masters. Refresh and try again." });
        }
      } catch (error) {
        if (!(error instanceof SyntaxError || error instanceof TypeError)) throw error;
        reply(res, 400, { error: "Invalid master records." });
      }
    }
    return true;
  };
}
