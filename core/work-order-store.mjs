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
  `);
  const insertOrder = db.prepare("INSERT INTO pilot_work_orders VALUES (?, ?, ?, ?, ?)");
  const insertTag = db.prepare("INSERT INTO pilot_work_tags (order_id, barcode, gross_units, stone_units) VALUES (?, ?, ?, ?)");
  const insertReturn = db.prepare("INSERT INTO pilot_work_returns VALUES (?, ?, ?, ?)");
  const returned = db.prepare("SELECT order_id AS orderId, posted_by AS postedBy FROM pilot_work_returns WHERE id = ?");
  const markReturned = db.prepare("UPDATE pilot_work_tags SET return_id = ? WHERE order_id = ? AND barcode = ? AND return_id IS NULL");
  const normalize = (barcodes) => [...new Set(barcodes.map((code) => code.trim().toUpperCase()))].sort();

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

  return {
    getWorkOrder,
    issueWorkOrder({ id, kind, party, barcodes, postedBy }) {
      const codes = normalize(barcodes);
      if (!codes.length || codes.length !== barcodes.length || codes.some((code) => !code)) throw new TypeError("Enter distinct barcodes.");
      return transaction(() => {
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
    returnWorkOrderTags({ id, orderId, barcodes, postedBy }) {
      const codes = normalize(barcodes);
      if (!codes.length || codes.length !== barcodes.length || codes.some((code) => !code)) throw new TypeError("Enter distinct barcodes.");
      return transaction(() => {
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
    }
  };
}
