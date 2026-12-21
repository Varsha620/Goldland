import { createHash } from "node:crypto";
import { normalizeSampleLineValues, normalizePolishingLineValues, normalizePolishingStoneLineValues,
  dmdMoneySum } from "../src/shared/invoice-calculations.js";

export class WorkOrderConflict extends Error {}

export function installWorkOrders(db, transaction) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_work_orders (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('sample', 'polishing')),
      party TEXT NOT NULL,
      posted_by TEXT NOT NULL,
      posted_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_work_returns (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES pilot_work_orders(id),
      posted_by TEXT NOT NULL,
      posted_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_work_tags (
      order_id TEXT NOT NULL REFERENCES pilot_work_orders(id),
      barcode TEXT NOT NULL REFERENCES tagged_stock(barcode),
      gross_units INTEGER NOT NULL,
      stone_units INTEGER NOT NULL,
      return_id TEXT REFERENCES pilot_work_returns(id),
      PRIMARY KEY (order_id, barcode)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS pilot_work_open_tag ON pilot_work_tags(barcode) WHERE return_id IS NULL;
    CREATE TABLE IF NOT EXISTS pilot_work_screen_documents (
      id TEXT PRIMARY KEY, screen TEXT NOT NULL, entry_no TEXT NOT NULL, request TEXT NOT NULL, snapshot TEXT NOT NULL,
      UNIQUE (screen, entry_no)
    ) STRICT;
  `);
  const order = db.prepare("SELECT id, kind, party, posted_by AS postedBy, posted_at AS postedAt FROM pilot_work_orders WHERE id = ?");
  const listTags = db.prepare(`
    SELECT t.barcode, t.gross_units AS grossUnits, t.stone_units AS stoneUnits, t.return_id AS returnId,
           r.posted_by AS returnedBy, r.posted_at AS returnedAt
    FROM pilot_work_tags t LEFT JOIN pilot_work_returns r ON r.id = t.return_id WHERE t.order_id = ? ORDER BY t.barcode
  `);
  const available = db.prepare(`
    SELECT gross_units AS grossUnits, stone_units AS stoneUnits FROM tagged_stock s
    WHERE barcode = ? AND NOT EXISTS (SELECT 1 FROM sale_tags WHERE barcode = s.barcode)
      AND NOT EXISTS (SELECT 1 FROM pilot_work_tags WHERE barcode = s.barcode AND return_id IS NULL)
      AND NOT EXISTS (SELECT 1 FROM pilot_stock_holds WHERE barcode = s.barcode)
      AND NOT EXISTS (SELECT 1 FROM pilot_stock_locations WHERE barcode = s.barcode)
      AND NOT EXISTS (SELECT 1 FROM pilot_stock_pairs WHERE barcode = s.barcode)
      AND NOT EXISTS (SELECT 1 FROM stock_intake_tags t JOIN pilot_intake_reversals r USING (intake_id) WHERE t.barcode = s.barcode)
  `);
  const insertOrder = db.prepare("INSERT INTO pilot_work_orders VALUES (?, ?, ?, ?, ?)");
  const insertTag = db.prepare("INSERT INTO pilot_work_tags (order_id, barcode, gross_units, stone_units) VALUES (?, ?, ?, ?)");
  const insertReturn = db.prepare("INSERT INTO pilot_work_returns VALUES (?, ?, ?, ?)");
  const returned = db.prepare("SELECT order_id AS orderId, posted_by AS postedBy FROM pilot_work_returns WHERE id = ?");
  const markReturned = db.prepare("UPDATE pilot_work_tags SET return_id = ? WHERE order_id = ? AND barcode = ? AND return_id IS NULL");
  const normalize = (barcodes) => [...new Set(barcodes.map((code) => code.trim().toUpperCase()))].sort();
  const screenRow = db.prepare("SELECT request, snapshot FROM pilot_work_screen_documents WHERE id = ?");
  const screenRows = db.prepare("SELECT snapshot FROM pilot_work_screen_documents WHERE screen = ? ORDER BY rowid DESC LIMIT 100");
  const screenNumber = db.prepare("SELECT entry_no AS entryNo FROM pilot_work_screen_documents WHERE screen = ?");
  const saveScreen = db.prepare("INSERT INTO pilot_work_screen_documents VALUES (?, ?, ?, ?, ?)");
  const pending = db.prepare(`SELECT t.barcode, t.order_id AS orderId, o.party, t.gross_units AS grossUnits,
    t.stone_units AS stoneUnits, d.snapshot FROM pilot_work_tags t JOIN pilot_work_orders o ON o.id = t.order_id
    LEFT JOIN pilot_work_screen_documents d ON d.id = o.id WHERE t.return_id IS NULL AND o.kind = ? ORDER BY t.barcode`);
  const nextScreenNumber = (screen) => {
    const prefix = { "sample-issue": "SI", "sample-return": "SR", "polishing-work": "PL" }[screen];
    const max = screenNumber.all(screen).reduce((n, { entryNo }) =>
      /^\d{1,12}$/.test(entryNo.slice(2)) && entryNo.startsWith(prefix) ? Math.max(n, Number(entryNo.slice(2))) : n, 0);
    return prefix + String(max + 1).padStart(5, "0");
  };

  function getWorkOrder(id) {
    const document = order.get(id);
    if (!document) return null;
    const tags = listTags.all(id).map((tag) => ({ ...tag }));
    const reconciliation = Object.fromEntries(["issued", "returned", "pending"].map((key) =>
      [key, { count: 0, grossUnits: 0, stoneUnits: 0, netUnits: 0 }]));
    for (const tag of tags) {
      for (const key of ["issued", tag.returnId ? "returned" : "pending"]) {
        const totals = reconciliation[key];
        totals.count += 1;
        totals.grossUnits += tag.grossUnits;
        totals.stoneUnits += tag.stoneUnits;
        totals.netUnits += tag.grossUnits - tag.stoneUnits;
        if (!Number.isSafeInteger(totals.grossUnits)) throw new RangeError("Work order weight exceeds the supported range.");
      }
    }
    return { ...document, tags, reconciliation };
  }

  const store = {
    getWorkOrder,
    issueWorkOrder({ id, kind, party, barcodes, postedBy }, run = transaction) {
      const codes = normalize(barcodes);
      if (!codes.length || codes.length !== barcodes.length || codes.some((code) => !code)) throw new TypeError("Enter distinct barcodes.");
      return run(() => {
        const existing = getWorkOrder(id);
        if (existing) {
          if (existing.kind !== kind || existing.party !== party || existing.postedBy !== postedBy ||
              JSON.stringify(existing.tags.map(({ barcode }) => barcode).sort()) !== JSON.stringify(codes)) {
            throw new WorkOrderConflict("Work order ID already belongs to a different posting.");
          }
          return existing;
        }
        insertOrder.run(id, kind, party, postedBy, new Date().toISOString());
        for (const barcode of codes) {
          const stock = available.get(barcode);
          if (!stock) throw new WorkOrderConflict(`Barcode ${barcode} is unavailable.`);
          insertTag.run(id, barcode, stock.grossUnits, stock.stoneUnits);
        }
        return getWorkOrder(id);
      });
    },
    returnWorkOrderTags({ id, orderId, barcodes, postedBy }, run = transaction) {
      const codes = normalize(barcodes);
      if (!codes.length || codes.length !== barcodes.length || codes.some((code) => !code)) throw new TypeError("Enter distinct barcodes.");
      return run(() => {
        const existing = getWorkOrder(orderId);
        if (!existing) return null;
        const previous = returned.get(id);
        if (previous) {
          const tags = existing.tags.filter((tag) => tag.returnId === id).map(({ barcode }) => barcode).sort();
          if (previous.orderId !== orderId || previous.postedBy !== postedBy || JSON.stringify(tags) !== JSON.stringify(codes)) {
            throw new WorkOrderConflict("Return ID already belongs to a different posting.");
          }
          return existing;
        }
        insertReturn.run(id, orderId, postedBy, new Date().toISOString());
        for (const barcode of codes) {
          if (!markReturned.run(id, orderId, barcode).changes) throw new WorkOrderConflict(`Barcode ${barcode} is not pending on this work order.`);
        }
        return getWorkOrder(orderId);
      });
    },
    listWorkScreens: (screen) => screenRows.all(screen).map(({ snapshot }) => JSON.parse(snapshot)),
    getWorkScreen(screen, id) {
      const row = screenRow.get(id);
      const saved = row && JSON.parse(row.snapshot);
      if (!saved || saved.kind !== screen) return null;
      return { ...saved, orders: saved.orderIds.map(getWorkOrder) };
    },
    nextScreenNumber,
    pendingWorkTags(kind) {
      return pending.all(kind).map(({ snapshot, ...tag }) => {
        const issue = JSON.parse(snapshot ?? "null");
        const line = issue?.lines.find(({ barcode }) => barcode === tag.barcode);
        return { ...tag, itemId: line?.itemId || "", itemName: line?.itemName || tag.barcode, entryNo: issue?.header.entryNo };
      });
    },
    postWorkScreen(screen, { id, header, lines, stones = [], postedBy }) {
      const request = JSON.stringify({ screen, header, lines, stones, postedBy });
      return transaction(() => {
        const existing = screenRow.get(id);
        if (existing) {
          if (existing.request !== request) throw new WorkOrderConflict("Work entry ID already belongs to another posting.");
          return store.getWorkScreen(screen, id);
        }
        const polishing = screen === "polishing-work";
        const kind = polishing ? "polishing" : "sample";
        const movement = polishing ? header.movement : screen === "sample-return" ? "Return" : "Issue";
        if (!["Issue", "Return"].includes(movement)) throw new TypeError("Choose Issue or Return.");
        const clean = {};
        for (const key of ["entryNo", "refNo", "date", "time", "remarks", "jewellerName", "jewellerCode",
          "preparedBy", "sampleCode", "partyName"]) {
          const value = header[key] ?? "";
          if (typeof value !== "string" || value.length > 500) throw new TypeError("Invalid work order header.");
          clean[key] = value.trim();
        }
        const party = (polishing ? (header.hasParty ? clean.partyName : "SHOP") : clean.jewellerName).toUpperCase();
        if (!party || !clean.date) throw new TypeError("Enter a date and select the work order party.");
        const entryNo = clean.entryNo || nextScreenNumber(screen);
        if (screenNumber.all(screen).some((row) => row.entryNo === entryNo)) throw new WorkOrderConflict("Entry number already exists.");
        const pendingTags = movement === "Return" ? new Map(store.pendingWorkTags(kind).map((tag) => [tag.barcode, tag])) : null;
        const groups = new Map();
        const barcodes = new Set();
        const cleanLines = lines.map((line, index) => {
          const barcode = typeof line?.barcode === "string" ? line.barcode.trim().toUpperCase() : "";
          if (!barcode || barcode.length > 100 || barcodes.has(barcode)) throw new TypeError("Enter distinct work order barcodes.");
          barcodes.add(barcode);
          const source = pendingTags ? pendingTags.get(barcode) : available.get(barcode);
          if (!source || (pendingTags && source.party.toUpperCase() !== party)) {
            throw new WorkOrderConflict(`Barcode ${barcode} is unavailable for this work order and party.`);
          }
          if (line.qty !== 1 || line.gross !== source.grossUnits / 10000 || line.stone !== source.stoneUnits / 10000) {
            throw new WorkOrderConflict(`Use the complete stock quantity and weight for ${barcode}.`);
          }
          if (pendingTags) {
            const tags = groups.get(source.orderId) || [];
            tags.push(barcode);
            groups.set(source.orderId, tags);
          }
          const { itemId = "", itemName = "", gross, stone, qty } = line;
          if ([itemId, itemName].some((value) => typeof value !== "string" || value.length > 200)) throw new TypeError("Invalid item description.");
          const values = { id: `${id}-${index + 1}`, barcode, itemId, itemName, gross, stone, qty };
          if (polishing) return normalizePolishingLineValues(values);
          const { rate, hmc, taxPct } = line;
          if ([rate, hmc, taxPct].some((value) => !Number.isFinite(value) || value < 0 || value > 1000000000) || taxPct > 100) {
            throw new TypeError("Invalid Sample pricing or tax.");
          }
          return normalizeSampleLineValues({ ...values, rate, hmc, taxPct });
        });
        const cleanStones = stones.map((line, index) => {
          const values = { id: `${id}-stone-${index + 1}` };
          for (const key of ["code", "barcode", "colorType", "colorScale", "shape", "cut", "clarity", "sieveSize", "ct"]) {
            if (typeof (line?.[key] ?? "") !== "string" || (line?.[key] ?? "").length > 200) throw new TypeError("Invalid Polishing stone details.");
            values[key] = line?.[key] ?? "";
          }
          for (const key of ["caratCent", "pcs", "purchaseRate", "sellingRate"]) {
            const value = line?.[key];
            if (!Number.isFinite(value) || value < 0 || value > 1000000000) throw new TypeError("Invalid Polishing stone amounts.");
            values[key] = value;
          }
          if (!Number.isInteger(values.pcs) || !["Ct", "Cnt"].includes(values.ct)) throw new TypeError("Invalid stone unit or piece count.");
          return normalizePolishingStoneLineValues(values);
        });
        const inline = (work) => work();
        const orderIds = movement === "Issue" ? [store.issueWorkOrder({ id, kind, party, barcodes: [...barcodes], postedBy }, inline).id] :
          [...groups].map(([orderId, codes]) => {
            const returnId = "screen-" + createHash("sha256").update(JSON.stringify([id, orderId])).digest("hex").slice(0, 48);
            return store.returnWorkOrderTags({ id: returnId, orderId, barcodes: codes, postedBy }, inline).id;
          });
        const saved = { id, kind: screen, header: { ...clean, movement, entryNo, hasParty: header.hasParty === true,
          selectJeweller: header.selectJeweller === true, showRate: header.showRate === true },
        lines: cleanLines, stones: cleanStones, orderIds, postedBy, postedAt: new Date().toISOString(),
        amount: dmdMoneySum((polishing ? cleanStones : cleanLines).map((line) => polishing ? line.amount : line.total)) };
        saveScreen.run(id, screen, entryNo, request, JSON.stringify(saved));
        return store.getWorkScreen(screen, id);
      });
    }
  };
  return store;
}
