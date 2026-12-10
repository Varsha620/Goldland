import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { billFinancials, calculateBillLine, calculatePurchaseFinancials } from "../src/shared/invoice-calculations.js";
import { installWorkOrders } from "./work-order-store.mjs";
import { readPilotReconciliation } from "./pilot-reconciliation.mjs";
import { installJournal } from "./journal-store.mjs";
import { installStockDocuments } from "./stock-document-store.mjs";

export class SaleConflict extends Error {}

function requiredText(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(`${label} is required.`);
  return value.trim();
}

function nonNegativeInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`Invalid ${label}.`);
  return value;
}

function normalizedTags(barcodes) {
  if (!Array.isArray(barcodes) || !barcodes.length) throw new TypeError("At least one barcode is required.");
  const tags = new Set(Array.from(barcodes, (barcode) => requiredText(barcode, "Barcode").toUpperCase()));
  if (tags.size !== barcodes.length) throw new RangeError("Each barcode can only appear once.");
  return tags;
}

function quoteHash(lines) {
  return createHash("sha256").update(JSON.stringify(lines)).digest("hex");
}

const paymentModes = ["cash", "gpay", "card", "bank", "other"];

function normalizePayment(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some((key) => !paymentModes.includes(key) && key !== "reference")) {
    throw new TypeError("Invalid payment details.");
  }
  const reference = input.reference ?? "";
  if (typeof reference !== "string" || reference.length > 120) throw new TypeError("Invalid payment reference.");
  const amounts = Object.fromEntries(paymentModes.map((mode) => [mode, nonNegativeInteger(input[mode] ?? 0, mode + " payment")]));
  nonNegativeInteger(Object.values(amounts).reduce((total, value) => total + value, 0), "total payment");
  return { ...amounts, reference: reference.trim() };
}

function normalizeStockTag({ barcode, itemName = "", details, grossUnits, stoneUnits, ratePaise, vaBasisPoints = 0, stoneChargePaise = 0, taxBasisPoints = 0, cessBasisPoints = 0, sharedRate = false }, currentRate) {
  const code = requiredText(barcode, "Barcode").toUpperCase();
  nonNegativeInteger(grossUnits, "gross weight");
  nonNegativeInteger(stoneUnits, "stone weight");
  if (grossUnits === 0 || stoneUnits > grossUnits) throw new RangeError("Invalid tagged stock weight.");
  if (typeof sharedRate !== "boolean") throw new TypeError("Invalid shared-rate selection.");
  if (sharedRate && ratePaise !== undefined) throw new TypeError("Choose either the shared rate or an explicit rate.");
  ratePaise = sharedRate ? currentRate : ratePaise;
  nonNegativeInteger(ratePaise, sharedRate ? "shared metal rate (set it before intake)" : "rate in paise");
  nonNegativeInteger(vaBasisPoints, "VA basis points");
  nonNegativeInteger(stoneChargePaise, "stone charge in paise");
  nonNegativeInteger(taxBasisPoints, "tax basis points");
  nonNegativeInteger(cessBasisPoints, "cess basis points");
  if (!ratePaise || taxBasisPoints > 10000 || cessBasisPoints > 10000) throw new RangeError("Invalid tagged stock pricing.");
  if (typeof itemName !== "string" || itemName.length > 120) throw new TypeError("Invalid item name.");
  if (details !== undefined && (!details || typeof details !== "object" || Array.isArray(details) ||
      Object.keys(details).length > 40 || Object.values(details).some((value) =>
        !(typeof value === "string" && value.length <= 500) && !(typeof value === "number" && Number.isFinite(value))))) {
    throw new TypeError("Invalid barcode details.");
  }
  return { barcode: code, ...(itemName.trim() ? { itemName: itemName.trim() } : {}),
    ...(sharedRate ? { sharedRate: true } : {}), ...(details ? { details } : {}), grossUnits, stoneUnits, ratePaise, vaBasisPoints, stoneChargePaise, taxBasisPoints, cessBasisPoints };
}

export function openSalesStore(path) {
  const db = new DatabaseSync(path);
  let workOrders;
  let journal;
  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS tagged_stock (
        barcode TEXT PRIMARY KEY,
        gross_units INTEGER NOT NULL CHECK (gross_units > 0),
        stone_units INTEGER NOT NULL CHECK (stone_units BETWEEN 0 AND gross_units)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sales (
        sale_id TEXT PRIMARY KEY,
        total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
        posted_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sale_tags (
        sale_id TEXT NOT NULL REFERENCES sales (sale_id),
        barcode TEXT NOT NULL UNIQUE REFERENCES tagged_stock (barcode),
        PRIMARY KEY (sale_id, barcode)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sale_posters (
        sale_id TEXT PRIMARY KEY REFERENCES sales (sale_id),
        username TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sale_reversals (
        sale_id TEXT PRIMARY KEY REFERENCES sales (sale_id),
        username TEXT NOT NULL,
        reason TEXT NOT NULL,
        reversed_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS reversed_sale_tags (
        sale_id TEXT NOT NULL REFERENCES sale_reversals (sale_id),
        barcode TEXT NOT NULL REFERENCES tagged_stock (barcode),
        PRIMARY KEY (sale_id, barcode)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS tag_pricing (
        barcode TEXT PRIMARY KEY REFERENCES tagged_stock (barcode),
        rate_paise INTEGER NOT NULL CHECK (rate_paise > 0),
        va_basis_points INTEGER NOT NULL CHECK (va_basis_points >= 0),
        stone_charge_paise INTEGER NOT NULL CHECK (stone_charge_paise >= 0),
        tax_basis_points INTEGER NOT NULL CHECK (tax_basis_points BETWEEN 0 AND 10000),
        cess_basis_points INTEGER NOT NULL CHECK (cess_basis_points BETWEEN 0 AND 10000)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sale_invoice_details (
        sale_id TEXT PRIMARY KEY REFERENCES sales (sale_id),
        lines TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sale_payments (
        sale_id TEXT PRIMARY KEY REFERENCES sales (sale_id),
        snapshot TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sale_terms (
        sale_id TEXT PRIMARY KEY REFERENCES sales (sale_id),
        discount_paise INTEGER NOT NULL,
        customer TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pilot_purchase_invoices (
        id TEXT PRIMARY KEY REFERENCES stock_intakes(intake_id),
        request TEXT NOT NULL,
        invoice TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS stock_intakes (
        intake_id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('opening', 'receipt')),
        reference TEXT NOT NULL,
        posted_by TEXT NOT NULL,
        posted_at TEXT NOT NULL,
        UNIQUE (kind, reference)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS stock_intake_tags (
        intake_id TEXT NOT NULL REFERENCES stock_intakes (intake_id),
        barcode TEXT NOT NULL UNIQUE REFERENCES tag_pricing (barcode),
        tag_data TEXT NOT NULL,
        PRIMARY KEY (intake_id, barcode)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS tag_item_details (
        barcode TEXT PRIMARY KEY REFERENCES tagged_stock (barcode),
        item_name TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS shared_metal_rate (
        singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
        rate_paise INTEGER NOT NULL CHECK (rate_paise > 0),
        updated_by TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS shared_rate_tags (
        barcode TEXT PRIMARY KEY REFERENCES tag_pricing (barcode)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS stock_weight_corrections (
        correction_sequence INTEGER PRIMARY KEY,
        correction_id TEXT UNIQUE NOT NULL,
        barcode TEXT NOT NULL REFERENCES tagged_stock (barcode),
        before_gross INTEGER NOT NULL,
        before_stone INTEGER NOT NULL,
        after_gross INTEGER NOT NULL,
        after_stone INTEGER NOT NULL,
        reason TEXT NOT NULL,
        posted_by TEXT NOT NULL,
        posted_at TEXT NOT NULL,
        reversed_by TEXT,
        reversed_at TEXT,
        reversal_reason TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pilot_stock_documents (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('purchase-return', 'stock-adjustment')),
        request TEXT NOT NULL,
        snapshot TEXT NOT NULL,
        reversal TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pilot_stock_document_tags (
        document_id TEXT NOT NULL REFERENCES pilot_stock_documents(id),
        barcode TEXT NOT NULL REFERENCES tagged_stock(barcode),
        PRIMARY KEY (document_id, barcode)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS pilot_stock_document_barcode ON pilot_stock_document_tags(barcode);
      CREATE TABLE IF NOT EXISTS pilot_stock_holds (
        barcode TEXT PRIMARY KEY REFERENCES tagged_stock(barcode),
        document_id TEXT NOT NULL REFERENCES pilot_stock_documents(id)
      ) STRICT;
      COMMIT;
    `);
    workOrders = installWorkOrders(db, transaction);
    journal = installJournal(db, transaction);
  } catch (error) {
    db.close();
    throw error;
  }

  const insertTag = db.prepare("INSERT INTO tagged_stock VALUES (?, ?, ?)");
  const insertPricing = db.prepare("INSERT INTO tag_pricing VALUES (?, ?, ?, ?, ?, ?)");
  const addSharedTag = db.prepare("INSERT INTO shared_rate_tags VALUES (?)");
  const findSharedRate = db.prepare("SELECT rate_paise AS ratePaise, updated_by AS updatedBy, updated_at AS updatedAt FROM shared_metal_rate WHERE singleton = 1");
  const saveSharedRate = db.prepare("INSERT INTO shared_metal_rate VALUES (1, ?, ?, ?) ON CONFLICT(singleton) DO UPDATE SET rate_paise = excluded.rate_paise, updated_by = excluded.updated_by, updated_at = excluded.updated_at");
  const insertItemDetails = db.prepare("INSERT INTO tag_item_details VALUES (?, ?)");
  const updateWeights = db.prepare("UPDATE tagged_stock SET gross_units = ?, stone_units = ? WHERE barcode = ?");
  const insertCorrection = db.prepare(`INSERT INTO stock_weight_corrections
    (correction_id, barcode, before_gross, before_stone, after_gross, after_stone, reason, posted_by, posted_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const findCorrection = db.prepare(`SELECT correction_id AS id, barcode,
    before_gross AS expectedGrossUnits, before_stone AS expectedStoneUnits,
    after_gross AS grossUnits, after_stone AS stoneUnits, reason, posted_by AS postedBy,
    posted_at AS postedAt, reversed_by AS reversedBy, reversed_at AS reversedAt, reversal_reason AS reversalReason
    FROM stock_weight_corrections WHERE correction_id = ?`);
  const latestCorrection = db.prepare(`SELECT correction_id AS id, posted_at AS postedAt FROM stock_weight_corrections
    WHERE barcode = ? AND reversed_at IS NULL ORDER BY correction_sequence DESC LIMIT 1`);
  const reverseCorrection = db.prepare(`UPDATE stock_weight_corrections SET reversed_by = ?, reversed_at = ?, reversal_reason = ?
    WHERE correction_id = ?`);
  const findItemDetails = db.prepare("SELECT item_name AS itemName FROM tag_item_details WHERE barcode = ?");
  const findIntakeTag = db.prepare("SELECT tag_data FROM stock_intake_tags WHERE barcode = ?");
  const stockRegister = db.prepare(`
    SELECT s.barcode, s.gross_units AS grossUnits, s.stone_units AS stoneUnits, n.item_name AS itemName,
      t.tag_data AS tagData, i.posted_at AS receivedAt,
      CASE WHEN d.kind = 'purchase-return' THEN 'Returned to Supplier'
           WHEN d.kind = 'stock-adjustment' THEN 'Adjusted Out'
           WHEN a.barcode IS NOT NULL THEN 'Sold Out'
           WHEN w.barcode IS NOT NULL THEN 'Issued for Work Order' ELSE 'Available' END AS status
    FROM tagged_stock s LEFT JOIN tag_item_details n USING (barcode)
    LEFT JOIN stock_intake_tags t USING (barcode) LEFT JOIN stock_intakes i USING (intake_id)
    LEFT JOIN sale_tags a USING (barcode)
    LEFT JOIN pilot_work_tags w ON w.barcode = s.barcode AND w.return_id IS NULL
    LEFT JOIN pilot_stock_holds h ON h.barcode = s.barcode
    LEFT JOIN pilot_stock_documents d ON d.id = h.document_id
    ORDER BY s.barcode
  `);
  const insertIntake = db.prepare("INSERT INTO stock_intakes VALUES (?, ?, ?, ?, ?)");
  const insertIntakeTag = db.prepare("INSERT INTO stock_intake_tags VALUES (?, ?, ?)");
  const findIntake = db.prepare("SELECT intake_id AS id, kind, reference, posted_by AS postedBy, posted_at AS postedAt FROM stock_intakes WHERE intake_id = ?");
  const findIntakeReference = db.prepare("SELECT intake_id FROM stock_intakes WHERE kind = ? AND reference = ?");
  const listIntakeTags = db.prepare("SELECT tag_data FROM stock_intake_tags WHERE intake_id = ? ORDER BY barcode");
  const findTag = db.prepare(`
    SELECT barcode, gross_units AS grossUnits, stone_units AS stoneUnits,
           gross_units - stone_units AS netUnits, sale_id IS NULL AND NOT EXISTS (
             SELECT 1 FROM pilot_work_tags w WHERE w.barcode = tagged_stock.barcode AND w.return_id IS NULL
           ) AND NOT EXISTS (SELECT 1 FROM pilot_stock_holds h WHERE h.barcode = tagged_stock.barcode) AS available
    FROM tagged_stock LEFT JOIN sale_tags USING (barcode)
    WHERE barcode = ?
  `);
  const findPricing = db.prepare(`
    SELECT CASE WHEN EXISTS (SELECT 1 FROM shared_rate_tags WHERE shared_rate_tags.barcode = tag_pricing.barcode)
             THEN (SELECT rate_paise FROM shared_metal_rate WHERE singleton = 1) ELSE rate_paise END AS ratePaise,
           va_basis_points AS vaBasisPoints,
           stone_charge_paise AS stoneChargePaise, tax_basis_points AS taxBasisPoints,
           cess_basis_points AS cessBasisPoints FROM tag_pricing WHERE barcode = ?
  `);
  const insertSale = db.prepare("INSERT INTO sales VALUES (?, ?, ?)");
  const insertInvoice = db.prepare("INSERT INTO sale_invoice_details VALUES (?, ?)");
  const insertTerms = db.prepare("INSERT INTO sale_terms VALUES (?, ?, ?)");
  const insertPurchase = db.prepare("INSERT INTO pilot_purchase_invoices VALUES (?, ?, ?)");
  const findPurchase = db.prepare("SELECT request, invoice FROM pilot_purchase_invoices WHERE id = ?");
  const stockDocuments = installStockDocuments(db, transaction, {
    Conflict: SaleConflict, findTag, updateWeights, findItemDetails,
    findPurchase: (id) => JSON.parse(findPurchase.get(id)?.invoice ?? "null"),
    latestCorrection: (barcode) => latestCorrection.get(barcode)
  });
  const receiptHistory = db.prepare(`SELECT intake_id AS id, kind, posted_at AS at, posted_by AS by,
    tag_data AS detail FROM stock_intake_tags JOIN stock_intakes USING (intake_id) WHERE barcode = ?`);
  const saleHistory = db.prepare(`SELECT s.sale_id AS id, s.posted_at AS at, p.username AS by,
    r.reversed_at AS reversedAt, r.username AS reversedBy, r.reason,
    json_extract(j.value, '$.gross') AS gross, json_extract(j.value, '$.stone') AS stone
    FROM (SELECT sale_id FROM sale_tags WHERE barcode = ?
          UNION SELECT sale_id FROM reversed_sale_tags WHERE barcode = ?) t
    JOIN sales s USING (sale_id) LEFT JOIN sale_posters p USING (sale_id)
    LEFT JOIN sale_reversals r USING (sale_id) LEFT JOIN sale_invoice_details d USING (sale_id)
    LEFT JOIN json_each(d.lines) j ON json_extract(j.value, '$.barcode') = ?`);
  const workHistory = db.prepare(`SELECT o.id, o.posted_at AS at, o.posted_by AS by, w.return_id AS returnId,
    r.posted_at AS returnedAt, r.posted_by AS returnedBy, w.gross_units AS grossUnits, w.stone_units AS stoneUnits
    FROM pilot_work_tags w JOIN pilot_work_orders o ON o.id = w.order_id
    LEFT JOIN pilot_work_returns r ON r.id = w.return_id WHERE w.barcode = ?`);
  const weightHistory = db.prepare(`SELECT correction_id AS id, posted_at AS at, posted_by AS by, reversed_at AS reversedAt,
    reversed_by AS reversedBy, reversal_reason AS reason, before_gross AS beforeGross, before_stone AS beforeStone,
    after_gross AS afterGross, after_stone AS afterStone
    FROM stock_weight_corrections WHERE barcode = ? ORDER BY correction_sequence`);
  const findTerms = db.prepare("SELECT discount_paise AS discountPaise, customer FROM sale_terms WHERE sale_id = ?");
  const recentSales = db.prepare("SELECT sale_id FROM sale_invoice_details JOIN sales USING (sale_id) ORDER BY posted_at DESC LIMIT 100");
  const insertPayment = db.prepare("INSERT INTO sale_payments VALUES (?, ?)");
  const findPayment = db.prepare("SELECT snapshot FROM sale_payments WHERE sale_id = ?");
  const insertPoster = db.prepare("INSERT INTO sale_posters VALUES (?, ?)");
  const insertSaleTag = db.prepare("INSERT INTO sale_tags VALUES (?, ?)");
  const findSale = db.prepare(`
    SELECT sale_id AS id, total_paise AS totalPaise, posted_at AS postedAt,
           sale_posters.username AS postedBy, sale_reversals.username AS reversedBy,
           reason, reversed_at AS reversedAt, lines
    FROM sales LEFT JOIN sale_posters USING (sale_id) LEFT JOIN sale_reversals USING (sale_id)
    LEFT JOIN sale_invoice_details USING (sale_id)
    WHERE sale_id = ?
  `);
  const findSaleTags = db.prepare(`
    SELECT barcode FROM sale_tags WHERE sale_id = ?
    UNION ALL SELECT barcode FROM reversed_sale_tags WHERE sale_id = ?
    ORDER BY barcode
  `);
  const insertReversal = db.prepare("INSERT INTO sale_reversals VALUES (?, ?, ?, ?)");
  const archiveTags = db.prepare("INSERT INTO reversed_sale_tags SELECT sale_id, barcode FROM sale_tags WHERE sale_id = ?");
  const releaseTags = db.prepare("DELETE FROM sale_tags WHERE sale_id = ?");

  function getSale(id) {
    const row = findSale.get(id);
    if (!row) return null;
    const { reversedBy, reversedAt, reason, lines, ...sale } = row;
    const terms = findTerms.get(id);
    return {
      ...sale,
      barcodes: findSaleTags.all(id, id).map(({ barcode }) => barcode),
      lines: lines === null ? null : JSON.parse(lines),
      discountPaise: terms?.discountPaise ?? 0,
      customer: JSON.parse(terms?.customer ?? "null"),
      payment: JSON.parse(findPayment.get(id)?.snapshot ?? "null"),
      reversal: reversedAt ? { reversedBy, reversedAt, reason } : null
    };
  }

  function transaction(write) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = write();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function priceTags(tags) {
    const lines = Array.from(tags, (barcode) => {
      const tag = findTag.get(barcode);
      if (!tag?.available) throw new SaleConflict(`Barcode ${barcode} is unavailable.`);
      const pricing = findPricing.get(barcode);
      if (!pricing) throw new SaleConflict(`Barcode ${barcode} has no pilot pricing.`);
      const details = JSON.parse(findIntakeTag.get(barcode)?.tag_data ?? "null")?.details;
      return calculateBillLine({
        barcode,
        ...findItemDetails.get(barcode),
        ...(details?.itemId ? { itemId: details.itemId } : {}),
        ...(details?.description ? { description: details.description } : {}),
        qty: 1,
        gross: tag.grossUnits / 10000,
        stone: tag.stoneUnits / 10000,
        rate: pricing.ratePaise / 100,
        va: pricing.vaBasisPoints / 100,
        stoneCharge: pricing.stoneChargePaise / 100,
        taxPct: pricing.taxBasisPoints / 100,
        cessPct: pricing.cessBasisPoints / 100
      });
    });
    const { invoiceTotal } = billFinancials({ sections: { sales: lines, exchange: [], return: [] } });
    const totalPaise = nonNegativeInteger(invoiceTotal * 100, "calculated invoice total");
    return { lines, totalPaise, quote: quoteHash(lines) };
  }

  function addPricedTag(tag) {
    const { barcode, itemName, grossUnits, stoneUnits, ratePaise, vaBasisPoints, stoneChargePaise, taxBasisPoints, cessBasisPoints } = tag;
    insertTag.run(barcode, grossUnits, stoneUnits);
    insertPricing.run(barcode, ratePaise, vaBasisPoints, stoneChargePaise, taxBasisPoints, cessBasisPoints);
    if (tag.sharedRate) addSharedTag.run(barcode);
    if (itemName) insertItemDetails.run(barcode, itemName);
  }

  function getStockIntake(id) {
    const intake = findIntake.get(id);
    if (!intake) return null;
    return { ...intake, tags: listIntakeTags.all(id).map(({ tag_data }) => JSON.parse(tag_data)) };
  }

  function persistStockIntake(input) {
    const { intakeId, kind, source, username, items, existing } = validateStockIntake(input);
    if (existing) return existing;
    insertIntake.run(intakeId, kind, source, username, new Date().toISOString());
    for (const tag of items) {
      addPricedTag(tag);
      insertIntakeTag.run(intakeId, tag.barcode, JSON.stringify(tag));
    }
    return getStockIntake(intakeId);
  }

  function validateStockIntake({ id, kind, reference, postedBy, tags }) {
    const intakeId = requiredText(id, "Stock intake ID");
    const source = requiredText(reference, "Stock reference");
    const username = requiredText(postedBy, "Staff username");
    if (kind !== "opening" && kind !== "receipt") throw new TypeError("Invalid stock intake type.");
    if (!Array.isArray(tags) || !tags.length) throw new TypeError("At least one tagged item is required.");
    const existing = getStockIntake(intakeId);
    const byBarcode = new Map(existing?.tags.map((tag) => [tag.barcode, tag]));
    const currentRate = findSharedRate.get()?.ratePaise;
    const items = Array.from(tags, (tag) => normalizeStockTag(tag,
      byBarcode.get(String(tag.barcode).trim().toUpperCase())?.ratePaise ?? currentRate));
    normalizedTags(items.map(({ barcode }) => barcode));
    if (existing) {
      if (existing.kind !== kind || existing.reference !== source || existing.postedBy !== username ||
          items.length !== byBarcode.size || items.some((tag) => {
            const saved = byBarcode.get(tag.barcode);
            return !saved || Object.keys(tag).length !== Object.keys(saved).length ||
              Object.keys(tag).some((key) => JSON.stringify(tag[key]) !== JSON.stringify(saved[key]));
          })) throw new SaleConflict("Stock intake ID already belongs to a different posting.");
    } else {
      if (findIntakeReference.get(kind, source)) throw new SaleConflict("This stock reference has already been posted.");
      for (const tag of items) if (findTag.get(tag.barcode)) throw new SaleConflict(`Barcode ${tag.barcode} already exists.`);
    }
    return { intakeId, kind, source, username, items, existing };
  }

  function requireCurrentWeight(barcode, grossUnits, stoneUnits) {
    const tag = findTag.get(barcode);
    if (!tag?.available) throw new SaleConflict("Only available tagged stock can be corrected.");
    if (tag.grossUnits !== grossUnits || tag.stoneUnits !== stoneUnits) {
      throw new SaleConflict("Stock weights changed. Look up the barcode again.");
    }
  }

  return {
    ...workOrders,
    postStockDocument: stockDocuments.postStockDocument,
    reverseStockDocument: stockDocuments.reverseStockDocument,
    getStockDocument: stockDocuments.getStockDocument,
    listStockDocuments: stockDocuments.listStockDocuments,
    getBarcodeHistory(value) {
      return transaction(() => {
        const barcode = requiredText(value, "Barcode").toUpperCase();
        if (!findTag.get(barcode)) return null;
        const empty = { qty: 0, gross: 0, stone: 0 };
        const weight = (gross, stone) => ({ qty: 1, gross: gross / 10000, stone: stone / 10000 });
        const receipt = receiptHistory.get(barcode);
        const events = stockDocuments.documentHistory(barcode).map(({ added, deducted, ...event }) => event);
        if (receipt) {
          const { grossUnits, stoneUnits } = JSON.parse(receipt.detail);
          const { detail, ...event } = receipt;
          events.push({ ...event, before: empty, after: weight(grossUnits, stoneUnits) });
        }
        for (const sale of saleHistory.all(barcode, barcode, barcode)) {
          const before = { qty: 1, gross: sale.gross, stone: sale.stone };
          events.push({ id: sale.id, kind: "sale", at: sale.at, by: sale.by, before, after: empty });
          if (sale.reversedAt) events.push({ id: sale.id, kind: "sale-reversal", at: sale.reversedAt,
            by: sale.reversedBy, reason: sale.reason, before: empty, after: before });
        }
        for (const work of workHistory.all(barcode)) {
          const before = weight(work.grossUnits, work.stoneUnits);
          events.push({ id: work.id, kind: "work-issue", at: work.at, by: work.by, before, after: empty });
          if (work.returnedAt) events.push({ id: work.returnId, kind: "work-return", at: work.returnedAt,
            by: work.returnedBy, before: empty, after: before });
        }
        for (const change of weightHistory.all(barcode)) {
          const before = weight(change.beforeGross, change.beforeStone);
          const after = weight(change.afterGross, change.afterStone);
          events.push({ id: change.id, kind: "weight-correction", at: change.at, by: change.by, before, after });
          if (change.reversedAt) events.push({ id: change.id, kind: "weight-correction-reversal", at: change.reversedAt,
            by: change.reversedBy, reason: change.reason, before: after, after: before });
        }
        return events.sort((a, b) => a.at.localeCompare(b.at) ||
          Number(!["opening", "receipt"].includes(a.kind)) - Number(!["opening", "receipt"].includes(b.kind)));
      });
    },
    getStockRegister() {
      return stockRegister.all().map(({ barcode, grossUnits, stoneUnits, itemName, tagData, receivedAt, status }) => {
        const details = JSON.parse(tagData ?? "null")?.details ?? {};
        const pricing = findPricing.get(barcode);
        const available = status === "Available";
        const netUnits = grossUnits - stoneUnits;
        const net = netUnits / 10000;
        const events = stockDocuments.documentHistory(barcode);
        let addition = net;
        let deduction = available ? 0 : net;
        if (events.length) {
          let added = 0;
          let deducted = status === "Sold Out" || status === "Issued for Work Order" ? netUnits : 0;
          for (const event of events) {
            added += event.added;
            deducted += event.deducted;
          }
          for (const correction of weightHistory.all(barcode)) {
            const delta = (correction.afterGross - correction.afterStone) - (correction.beforeGross - correction.beforeStone);
            added += Math.max(0, delta) + (correction.reversedAt ? Math.max(0, -delta) : 0);
            deducted += Math.max(0, -delta) + (correction.reversedAt ? Math.max(0, delta) : 0);
          }
          // Back out signed adjustments to retain the original receipt balance.
          const received = (available ? netUnits : 0) - added + deducted;
          addition = (received + added) / 10000;
          deduction = deducted / 10000;
        }
        return { id: barcode, barcode, item: itemName || barcode, itemName: itemName || barcode,
          itemId: details.itemId || "", huid: details.bisUid || "", purity: details.purity || "",
          description: details.description || "",
          ...(pricing ? { rate: pricing.ratePaise / 100, va: pricing.vaBasisPoints / 100,
            stoneCharge: pricing.stoneChargePaise / 100, saleTaxPct: pricing.taxBasisPoints / 100,
            cessPct: pricing.cessBasisPoints / 100 } : {}),
          qty: Number(available), gross: available ? grossUnits / 10000 : 0, stone: available ? stoneUnits / 10000 : 0,
          net: available ? net : 0, opening: 0, addition, deduction, closing: available ? net : 0,
          status, date: details.entryDate || receivedAt?.slice(0, 10) || "" };
      });
    },
    ...journal,
    getReconciliation() {
      return transaction(() => ({ ...readPilotReconciliation(db), journalBalances: journal.getJournalBalances() }));
    },
    addTag(input) {
      transaction(() => addPricedTag(normalizeStockTag(input, findSharedRate.get()?.ratePaise)));
    },
    getStockIntake,
    adjustStockWeight(input) {
      const id = requiredText(input.id, "Correction ID");
      const barcode = requiredText(input.barcode, "Barcode").toUpperCase();
      const postedBy = requiredText(input.postedBy, "Staff username");
      const reason = requiredText(input.reason, "Correction reason");
      const expectedGrossUnits = nonNegativeInteger(input.expectedGrossUnits, "current gross weight");
      const expectedStoneUnits = nonNegativeInteger(input.expectedStoneUnits, "current stone weight");
      const grossUnits = nonNegativeInteger(input.grossUnits, "corrected gross weight");
      const stoneUnits = nonNegativeInteger(input.stoneUnits, "corrected stone weight");
      if (!grossUnits || stoneUnits > grossUnits ||
          (grossUnits === expectedGrossUnits && stoneUnits === expectedStoneUnits)) throw new RangeError("Enter changed, valid weights.");
      return transaction(() => {
        const saved = findCorrection.get(id);
        const payload = { barcode, postedBy, reason, expectedGrossUnits, expectedStoneUnits, grossUnits, stoneUnits };
        if (saved) {
          if (Object.keys(payload).some((key) => payload[key] !== saved[key])) {
            throw new SaleConflict("Correction ID already belongs to a different posting.");
          }
          return saved;
        }
        requireCurrentWeight(barcode, expectedGrossUnits, expectedStoneUnits);
        updateWeights.run(grossUnits, stoneUnits, barcode);
        insertCorrection.run(id, barcode, expectedGrossUnits, expectedStoneUnits, grossUnits, stoneUnits, reason, postedBy, new Date().toISOString());
        return findCorrection.get(id);
      });
    },
    reverseStockWeight({ id, reversedBy, reason }) {
      const username = requiredText(reversedBy, "Staff username");
      const explanation = requiredText(reason, "Reversal reason");
      return transaction(() => {
        const saved = findCorrection.get(requiredText(id, "Correction ID"));
        if (!saved) return null;
        if (saved.reversedAt) {
          if (saved.reversedBy !== username || saved.reversalReason !== explanation) {
            throw new SaleConflict("This correction has already been reversed.");
          }
          return saved;
        }
        if (latestCorrection.get(saved.barcode)?.id !== saved.id) throw new SaleConflict("Reverse the latest stock correction first.");
        if (stockDocuments.latestDocument(saved.barcode)?.lines
          .some((line) => line.barcode === saved.barcode && line.correctionIdAtPost === saved.id)) {
          throw new SaleConflict("Reverse the latest stock adjustment first.");
        }
        requireCurrentWeight(saved.barcode, saved.grossUnits, saved.stoneUnits);
        updateWeights.run(saved.expectedGrossUnits, saved.expectedStoneUnits, saved.barcode);
        reverseCorrection.run(username, new Date().toISOString(), explanation, saved.id);
        return findCorrection.get(id);
      });
    },
    getSharedRate() {
      return findSharedRate.get() ?? null;
    },
    setSharedRate({ ratePaise, postedBy }) {
      if (!nonNegativeInteger(ratePaise, "shared rate")) throw new RangeError("The shared rate must be positive.");
      const actor = requiredText(postedBy, "Staff username");
      return transaction(() => {
        saveSharedRate.run(ratePaise, actor, new Date().toISOString());
        return findSharedRate.get();
      });
    },
    previewStockIntake(input) {
      return transaction(() => {
        const { items } = validateStockIntake(input);
        return { count: items.length };
      });
    },
    recordStockIntake(input) {
      return transaction(() => persistStockIntake(input));
    },
    getPurchase(id) {
      return JSON.parse(findPurchase.get(id)?.invoice ?? "null");
    },
    postPurchase({ id, supplierId, reference, lines, amounts, postedBy }) {
      const request = JSON.stringify({ supplierId, reference, lines, amounts, postedBy });
      return transaction(() => {
        const existing = findPurchase.get(id);
        if (existing) {
          if (existing.request !== request) throw new SaleConflict("Purchase ID already belongs to a different posting.");
          return JSON.parse(existing.invoice);
        }
        if (getStockIntake(id)) throw new SaleConflict("Purchase ID is already used by another stock intake.");
        const master = db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get();
        const supplier = JSON.parse(master?.data ?? "{}").parties?.find((party) =>
          party.type === "Supplier" && (party.customerCode || party.id) === supplierId);
        if (!supplier) throw new SaleConflict("Select a current shared supplier.");
        const numericFields = ["gross", "stone", "rate", "mudLess", "lessPct", "lessWeight", "touchPct", "touchLess",
          "rateLessPct", "stoneCharge", "va", "taxPct", "cessPct", "discount"];
        const savedLines = lines.map((line) => {
          if (!line || line.qty !== 1 || typeof line.itemName !== "string" || !line.itemName.trim() ||
              !Number.isFinite(line.gross) || !Number.isFinite(line.stone) || !Number.isFinite(line.rate) ||
              line.gross <= 0 || line.stone > line.gross || numericFields.some((key) => line[key] !== undefined &&
                (!Number.isFinite(line[key]) || line[key] < 0))) throw new TypeError("Enter valid values for one weighed item per barcode.");
          const inputs = Object.fromEntries(numericFields.filter((key) => line[key] !== undefined).map((key) => [key, line[key]]));
          return calculateBillLine({ ...inputs, qty: 1, barcode: requiredText(line.barcode, "Barcode").toUpperCase(),
            itemName: line.itemName.trim(), description: typeof line.description === "string" ? line.description : "",
            itemId: typeof line.itemId === "string" ? line.itemId : "" }, "purchase");
        });
        const financials = calculatePurchaseFinancials(savedLines, amounts);
        if (Object.values(financials).some((value) => !Number.isFinite(value))) throw new TypeError("Invalid purchase totals.");
        const intake = persistStockIntake({ id, kind: "receipt", reference, postedBy, tags: savedLines.map((line) => ({
          barcode: line.barcode, itemName: line.itemName, grossUnits: Math.round(line.gross * 10000),
          stoneUnits: Math.round(line.stone * 10000), sharedRate: true, taxBasisPoints: 300,
          details: { itemId: line.itemId, description: line.description }
        })) });
        const invoice = { id, reference: intake.reference, postedBy, postedAt: intake.postedAt, supplierId,
          supplier: String(supplier.name || ""), lines: savedLines, amounts, financials };
        insertPurchase.run(id, request, JSON.stringify(invoice));
        return invoice;
      });
    },
    getTag(barcode) {
      const row = findTag.get(requiredText(barcode, "Barcode").toUpperCase());
      return row ? { ...row, available: Boolean(row.available) } : null;
    },
    getSale,
    listSales: () => transaction(() => recentSales.all().map(({ sale_id }) => getSale(sale_id))),
    previewSale(barcodes) {
      return transaction(() => priceTags(normalizedTags(barcodes)));
    },
    postSale({ id, barcodes, postedBy, quote, payment, customerId = "", discountPaise = 0 }) {
      const saleId = requiredText(id, "Sale ID");
      const username = requiredText(postedBy, "Staff username");
      const tags = normalizedTags(barcodes);
      const breakup = normalizePayment(payment);
      nonNegativeInteger(discountPaise, "discount");
      if (typeof customerId !== "string" || customerId.length > 120) throw new TypeError("Invalid customer ID.");

      return transaction(() => {
        const existing = getSale(saleId);
        if (existing) {
          if (existing.reversal) throw new SaleConflict("This sale has already been reversed.");
          if (!existing.lines || existing.postedBy !== username || (quote && quote !== quoteHash(existing.lines)) ||
              JSON.stringify(existing.payment?.breakup ?? normalizePayment()) !== JSON.stringify(breakup) ||
              existing.discountPaise !== discountPaise || (existing.customer?.id ?? "") !== customerId ||
              existing.barcodes.length !== tags.size || existing.barcodes.some((barcode) => !tags.has(barcode))) {
            throw new SaleConflict("Sale ID already belongs to a different posting.");
          }
          return existing;
        }
        const snapshot = priceTags(tags);
        if (quote && quote !== snapshot.quote) throw new SaleConflict("Invoice details changed. Preview the sale again.");
        const { lines } = snapshot;
        if (discountPaise > snapshot.totalPaise) throw new TypeError("Discount exceeds the invoice total.");
        let customer = null;
        if (customerId) {
          const master = db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get();
          const record = JSON.parse(master?.data ?? "{}").parties?.find((party) =>
            party.type === "Customer" && (party.customerCode || party.id) === customerId);
          if (!record) throw new SaleConflict("Refresh and select a current shared customer.");
          customer = { id: customerId, name: String(record.name || ""), phone: String(record.phone || record.mobile || ""),
            address: String(record.address || "") };
        }
        // Reuse the existing flat-discount and payment formula in integer paise.
        const financials = billFinancials({ sections: { sales: [{ amount: snapshot.totalPaise }], exchange: [], return: [] },
          totals: { flatDiscount: discountPaise }, paymentBreakup: breakup });
        const totalPaise = financials.invoiceTotal;
        insertSale.run(saleId, totalPaise, new Date().toISOString());
        insertPoster.run(saleId, username);
        insertInvoice.run(saleId, JSON.stringify(lines));
        insertTerms.run(saleId, discountPaise, JSON.stringify(customer));
        insertPayment.run(saleId, JSON.stringify({
          breakup,
          receivedPaise: financials.cashReceived,
          balancePaise: financials.balance,
          refundPaise: financials.refundAmount,
          label: financials.paymentLabel
        }));
        for (const barcode of tags) insertSaleTag.run(saleId, barcode);
        return getSale(saleId);
      });
    },
    reverseSale({ id, reversedBy, reason }) {
      const saleId = requiredText(id, "Sale ID");
      const username = requiredText(reversedBy, "Staff username");
      const explanation = requiredText(reason, "Reversal reason");
      return transaction(() => {
        const sale = getSale(saleId);
        if (!sale?.lines) return null;
        if (sale.reversal) {
          if (sale.reversal.reversedBy !== username || sale.reversal.reason !== explanation) {
            throw new SaleConflict("This sale has already been reversed.");
          }
          return sale;
        }
        insertReversal.run(saleId, username, explanation, new Date().toISOString());
        archiveTags.run(saleId);
        releaseTags.run(saleId);
        return getSale(saleId);
      });
    },
    close() {
      db.close();
    }
  };
}
