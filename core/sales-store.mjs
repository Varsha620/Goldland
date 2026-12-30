import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { billFinancials, calculateBillLine, calculatePurchaseFinancials, calculateDirectPurchaseLine, directPurchaseFinancials } from "../src/shared/invoice-calculations.js";
import { installWorkOrders } from "./work-order-store.mjs";
import { readPilotReconciliation } from "./pilot-reconciliation.mjs";
import { installJournal, cashDocumentDate, validJournalDate } from "./journal-store.mjs";
import { installStockDocuments } from "./stock-document-store.mjs";
import { installOpeningStock } from "./opening-stock-store.mjs";
import { installDiamondStock } from "./diamond-stock-store.mjs";
import { installGoldDeposits } from "./gold-deposit-store.mjs";
import { installRefinery } from "./refinery-store.mjs";
import { installServiceJobs } from "./service-job-store.mjs";
import { installComplimentary } from "./complimentary-store.mjs";
import { purchaseLedgerEntries, saleLedgerEntries } from "./invoice-ledger.mjs";
import { installPdc } from "./pdc-store.mjs";
import { installSharedAudit, readSharedAudit, readSharedDiagnostics } from "./shared-utilities.mjs";
import { installSchemes } from "./scheme-store.mjs";

export class SaleConflict extends Error {}

function requiredText(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(`${label} is required.`);
  return value.trim();
}

function nonNegativeInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`Invalid ${label}.`);
  return value;
}

function normalizedTags(barcodes, allowEmpty = false) {
  if (!Array.isArray(barcodes) || (!allowEmpty && !barcodes.length)) throw new TypeError("At least one barcode is required.");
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

function normalizeStockTag({ barcode, itemName = "", details, qty = 1, grossUnits, stoneUnits, ratePaise, vaBasisPoints = 0, stoneChargePaise = 0, taxBasisPoints = 0, cessBasisPoints = 0, sharedRate = false }, currentRate) {
  const code = requiredText(barcode, "Barcode").toUpperCase();
  if (![1, 2].includes(qty)) throw new TypeError("Enter one item or one pair per barcode.");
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
  return { barcode: code, ...(qty === 2 && { qty }), ...(itemName.trim() ? { itemName: itemName.trim() } : {}),
    ...(sharedRate ? { sharedRate: true } : {}), ...(details ? { details } : {}), grossUnits, stoneUnits, ratePaise, vaBasisPoints, stoneChargePaise, taxBasisPoints, cessBasisPoints };
}

export function openSalesStore(path) {
  const db = new DatabaseSync(path);
  let workOrders;
  let journal;
  let pdc;
  let schemes;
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
      CREATE TABLE IF NOT EXISTS pilot_stock_pairs (
        barcode TEXT PRIMARY KEY REFERENCES tagged_stock(barcode)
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
      CREATE TABLE IF NOT EXISTS sale_toolbar_details (
        sale_id TEXT PRIMARY KEY REFERENCES sales(sale_id),
        notes TEXT NOT NULL, payment_mode TEXT NOT NULL, reposted_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sale_replacements (
        original_id TEXT PRIMARY KEY REFERENCES sales(sale_id),
        replacement_id TEXT NOT NULL UNIQUE REFERENCES sales(sale_id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS invoice_order_advances (
        order_id TEXT PRIMARY KEY, reference TEXT NOT NULL, customer_id TEXT NOT NULL,
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0), recorded_by TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS invoice_order_redemptions (
        sale_id TEXT PRIMARY KEY REFERENCES sales(sale_id), order_id TEXT NOT NULL REFERENCES invoice_order_advances(order_id)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS invoice_order_redemptions_order ON invoice_order_redemptions(order_id);
      CREATE TABLE IF NOT EXISTS pilot_sales_orders (
        id TEXT PRIMARY KEY, reference TEXT NOT NULL COLLATE NOCASE UNIQUE, customer_id TEXT NOT NULL,
        revision INTEGER NOT NULL, request_id TEXT NOT NULL, base_paise INTEGER NOT NULL, document TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pilot_order_movements (
        id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES pilot_sales_orders(id),
        amount_paise INTEGER NOT NULL, document TEXT NOT NULL, reversed INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      CREATE TABLE IF NOT EXISTS legacy_order_imports (
        kind TEXT NOT NULL, source_id TEXT NOT NULL, payload TEXT NOT NULL,
        PRIMARY KEY (kind, source_id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pilot_sale_trade (
        sale_id TEXT PRIMARY KEY REFERENCES sales(sale_id),
        snapshot TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pilot_return_claims (
        original_id TEXT NOT NULL REFERENCES sales(sale_id),
        barcode TEXT NOT NULL REFERENCES tagged_stock(barcode),
        return_id TEXT NOT NULL REFERENCES sales(sale_id),
        PRIMARY KEY (original_id, barcode)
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
      CREATE TABLE IF NOT EXISTS pilot_intake_reversals (
        intake_id TEXT PRIMARY KEY REFERENCES stock_intakes(intake_id),
        reversed_by TEXT NOT NULL,
        reversed_at TEXT NOT NULL,
        reason TEXT NOT NULL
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
      CREATE TABLE IF NOT EXISTS pilot_stock_locations (
        barcode TEXT PRIMARY KEY REFERENCES tagged_stock(barcode),
        location TEXT NOT NULL
      ) STRICT;
      COMMIT;
    `);
    journal = installJournal(db, transaction, resolveSettlementInvoice);
    pdc = installPdc(db, transaction, SaleConflict, journal);
    schemes = installSchemes(db, transaction, SaleConflict, journal);
    workOrders = installWorkOrders(db, transaction, journal);
  } catch (error) {
    db.close();
    throw error;
  }

  const insertTag = db.prepare("INSERT INTO tagged_stock VALUES (?, ?, ?)");
  const insertPair = db.prepare("INSERT INTO pilot_stock_pairs VALUES (?)");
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
  const refinery = installRefinery(db, transaction, SaleConflict, workOrders,
    (barcode) => Boolean(findTag.get(barcode)) || diamondStock.has(barcode) || goldDeposits.has(barcode));
  const serviceJobs = installServiceJobs(db, transaction, SaleConflict);
  const complimentary = installComplimentary(db, transaction, SaleConflict);
  const isComplimentary = (kind) => ["complimentary-purchase", "complimentary-issue"].includes(kind);
  const isService = (kind) => ["service-new", "service-close"].includes(kind);
  const isRefinery = (kind) => ["refinery-issue", "refinery-return", "refinery-final", "melting-issue", "melting-return"].includes(kind);
  const stockRegister = db.prepare(`
    SELECT s.barcode, s.gross_units AS grossUnits, s.stone_units AS stoneUnits, n.item_name AS itemName,
      1 + EXISTS(SELECT 1 FROM pilot_stock_pairs p WHERE p.barcode = s.barcode) AS qty,
      t.tag_data AS tagData, i.kind AS intakeKind, i.posted_at AS receivedAt, l.location AS stockLocation,
      CASE WHEN ir.intake_id IS NOT NULL THEN 'Receipt Reversed'
           WHEN d.kind = 'purchase-return' THEN 'Returned to Supplier'
           WHEN d.kind = 'stock-adjustment' THEN 'Adjusted Out'
           WHEN a.barcode IS NOT NULL THEN 'Sold Out'
           WHEN rf.barcode IS NOT NULL THEN 'Refined Out'
           WHEN w.barcode IS NOT NULL THEN 'Issued for Work Order' ELSE 'Available' END AS status
    FROM tagged_stock s LEFT JOIN tag_item_details n USING (barcode)
    LEFT JOIN stock_intake_tags t USING (barcode) LEFT JOIN stock_intakes i USING (intake_id)
    LEFT JOIN sale_tags a USING (barcode)
    LEFT JOIN pilot_work_tags w ON w.barcode = s.barcode AND w.return_id IS NULL
    LEFT JOIN pilot_refinery_closed_tags rf ON rf.barcode = s.barcode
    LEFT JOIN pilot_stock_holds h ON h.barcode = s.barcode
    LEFT JOIN pilot_stock_documents d ON d.id = h.document_id
    LEFT JOIN pilot_stock_locations l ON l.barcode = s.barcode
    LEFT JOIN pilot_intake_reversals ir ON ir.intake_id = i.intake_id
    ORDER BY s.barcode
  `);
  const insertIntake = db.prepare("INSERT INTO stock_intakes VALUES (?, ?, ?, ?, ?)");
  const insertIntakeTag = db.prepare("INSERT INTO stock_intake_tags VALUES (?, ?, ?)");
  const findIntake = db.prepare("SELECT intake_id AS id, kind, reference, posted_by AS postedBy, posted_at AS postedAt FROM stock_intakes WHERE intake_id = ?");
  const findIntakeReference = db.prepare("SELECT intake_id FROM stock_intakes WHERE kind = ? AND reference = ?");
  const listIntakeTags = db.prepare("SELECT tag_data FROM stock_intake_tags WHERE intake_id = ? ORDER BY barcode");
  const getIntakeReversal = db.prepare("SELECT reversed_by AS reversedBy, reversed_at AS reversedAt, reason FROM pilot_intake_reversals WHERE intake_id = ?");
  const reverseIntake = db.prepare("INSERT INTO pilot_intake_reversals VALUES (?, ?, ?, ?)");
  const barcodeReceipts = db.prepare(`SELECT intake_id AS id FROM stock_intakes i WHERE kind = 'receipt' AND EXISTS (
    SELECT 1 FROM stock_intake_tags t WHERE t.intake_id=i.intake_id AND json_type(t.tag_data, '$.details.entryDate') = 'text'
  ) ORDER BY posted_at DESC, rowid DESC LIMIT ?`);
  const findTag = db.prepare(`
    SELECT barcode, gross_units AS grossUnits, stone_units AS stoneUnits,
           1 + EXISTS(SELECT 1 FROM pilot_stock_pairs p WHERE p.barcode = tagged_stock.barcode) AS qty,
           gross_units - stone_units AS netUnits, sale_id IS NULL AND NOT EXISTS (
             SELECT 1 FROM pilot_work_tags w WHERE w.barcode = tagged_stock.barcode AND w.return_id IS NULL
           ) AND NOT EXISTS (SELECT 1 FROM pilot_stock_holds h WHERE h.barcode = tagged_stock.barcode)
             AND NOT EXISTS (SELECT 1 FROM stock_intake_tags t JOIN pilot_intake_reversals r USING (intake_id)
               WHERE t.barcode = tagged_stock.barcode) AS available
    FROM tagged_stock LEFT JOIN sale_tags USING (barcode)
    WHERE barcode = ?
  `);
  const findLocation = db.prepare("SELECT location FROM pilot_stock_locations WHERE barcode = ?");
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
  const directPurchases = db.prepare(`SELECT id FROM pilot_purchase_invoices WHERE json_extract(invoice, '$.kind') = 'direct'
    ORDER BY rowid DESC LIMIT 100`);
  const stockDocuments = installStockDocuments(db, transaction, {
    Conflict: SaleConflict, findTag, findLocation, updateWeights, findItemDetails, findIntakeTag, findPricing, journal,
    findPurchase: (id) => JSON.parse(findPurchase.get(id)?.invoice ?? "null"),
    latestCorrection: (barcode) => latestCorrection.get(barcode)
  });
  const openingStock = installOpeningStock(db, transaction, SaleConflict);
  const diamondStock = installDiamondStock(db, transaction, SaleConflict,
    (barcode) => Boolean(findTag.get(barcode)) || goldDeposits.has(barcode) || refinery.hasOutput(barcode), journal);
  const goldDeposits = installGoldDeposits(db, transaction, SaleConflict,
    (barcode) => Boolean(findTag.get(barcode)) || diamondStock.has(barcode) || refinery.hasOutput(barcode));
  const isGoldDeposit = (kind) => ["gold-deposit", "gold-withdrawal"].includes(kind);
  const isWorkScreen = (kind) => ["sample-issue", "sample-return", "polishing-work", "smith-work", "cash-weight-smith", "jeweller-work", "cash-weight-jeweller"].includes(kind);
  const receiptHistory = db.prepare(`SELECT intake_id AS id,
    CASE WHEN substr(intake_id, 1, 3) = 'EX-' AND EXISTS (
      SELECT 1 FROM pilot_sale_trade WHERE sale_id = substr(intake_id, 4)
    ) THEN 'exchange-receipt' ELSE kind END AS kind, posted_at AS at, posted_by AS by,
    tag_data AS detail FROM stock_intake_tags JOIN stock_intakes USING (intake_id) WHERE barcode = ?`);
  const saleHistory = db.prepare(`SELECT s.sale_id AS id, s.posted_at AS at, p.username AS by,
    r.reversed_at AS reversedAt, r.username AS reversedBy, r.reason,
    json_extract(j.value, '$.gross') AS gross, json_extract(j.value, '$.stone') AS stone,
    COALESCE(json_extract(j.value, '$.qty'), 1) AS qty
    FROM (SELECT sale_id FROM sale_tags WHERE barcode = ?
          UNION SELECT sale_id FROM reversed_sale_tags WHERE barcode = ?
          UNION SELECT sale_id FROM sale_invoice_details, json_each(lines)
            WHERE json_extract(value, '$.barcode') = ?) t
    JOIN sales s USING (sale_id) LEFT JOIN sale_posters p USING (sale_id)
    LEFT JOIN sale_reversals r USING (sale_id) LEFT JOIN sale_invoice_details d USING (sale_id)
    LEFT JOIN json_each(d.lines) j ON json_extract(j.value, '$.barcode') = ?`);
  const customerReturnHistory = db.prepare(`SELECT s.sale_id AS id, s.posted_at AS at, p.username AS by,
    r.reversed_at AS reversedAt, r.username AS reversedBy, r.reason,
    json_extract(j.value, '$.gross') AS gross, json_extract(j.value, '$.stone') AS stone,
    COALESCE(json_extract(j.value, '$.qty'), 1) AS qty
    FROM pilot_sale_trade t JOIN sales s USING (sale_id) JOIN sale_posters p USING (sale_id)
    LEFT JOIN sale_reversals r USING (sale_id), json_each(t.snapshot, '$.returnLines') j
    WHERE json_extract(j.value, '$.barcode') = ?`);
  const workHistory = db.prepare(`SELECT o.id, o.posted_at AS at, o.posted_by AS by, w.return_id AS returnId,
    r.posted_at AS returnedAt, r.posted_by AS returnedBy, w.gross_units AS grossUnits, w.stone_units AS stoneUnits
    FROM pilot_work_tags w JOIN pilot_work_orders o ON o.id = w.order_id
    LEFT JOIN pilot_work_returns r ON r.id = w.return_id WHERE w.barcode = ?
      AND NOT EXISTS (SELECT 1 FROM pilot_refinery_work_orders rf WHERE rf.order_id = o.id)
      AND NOT EXISTS (SELECT 1 FROM pilot_melting_work_orders m WHERE m.order_id = o.id)`);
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
  const findTrade = db.prepare("SELECT snapshot FROM pilot_sale_trade WHERE sale_id = ?");
  const insertTrade = db.prepare("INSERT INTO pilot_sale_trade VALUES (?, ?)");
  const claimReturn = db.prepare("INSERT INTO pilot_return_claims VALUES (?, ?, ?)");
  const claims = db.prepare("SELECT barcode FROM pilot_return_claims WHERE original_id = ? ORDER BY barcode");
  const releaseReturnClaims = db.prepare("DELETE FROM pilot_return_claims WHERE return_id = ?");
  const tagOwner = db.prepare("SELECT sale_id AS id FROM sale_tags WHERE barcode = ?");
  const toolbarDetails = db.prepare("SELECT notes, payment_mode AS paymentMode, reposted_at AS repostedAt FROM sale_toolbar_details WHERE sale_id = ?");
  const findReplacement = db.prepare("SELECT replacement_id AS id FROM sale_replacements WHERE original_id = ?");
  const advanceById = db.prepare("SELECT order_id AS id, reference, customer_id AS customerId, amount_paise AS amountPaise FROM invoice_order_advances WHERE order_id = ?");
  const advanceForSale = db.prepare("SELECT order_id AS id FROM invoice_order_redemptions WHERE sale_id = ?");
  const activeRedemption = db.prepare(`SELECT r.sale_id AS id FROM invoice_order_redemptions r
    WHERE r.order_id = ? AND NOT EXISTS (SELECT 1 FROM sale_reversals v WHERE v.sale_id = r.sale_id)`);
  const availableAdvances = db.prepare(`SELECT a.order_id AS id, a.reference, a.amount_paise AS amountPaise FROM invoice_order_advances a
    WHERE a.customer_id = ? AND NOT EXISTS (SELECT 1 FROM invoice_order_redemptions r WHERE r.order_id = a.order_id
      AND NOT EXISTS (SELECT 1 FROM sale_reversals v WHERE v.sale_id = r.sale_id)) ORDER BY a.reference`);
  const orderRow = db.prepare("SELECT * FROM pilot_sales_orders WHERE id = ?");
  const orderMovements = db.prepare("SELECT COALESCE(SUM(amount_paise),0) AS amount FROM pilot_order_movements WHERE order_id = ? AND reversed = 0");
  const orderAnchor = db.prepare("INSERT OR IGNORE INTO invoice_order_advances VALUES (?, ?, ?, ?, ?)");
  const currentAdvance = (id) => {
    const advance = advanceById.get(id);
    const order = orderRow.get(id);
    return order && advance ? { ...advance, amountPaise: order.base_paise + orderMovements.get(id).amount } : advance;
  };
  const insertReplacement = db.prepare("INSERT INTO sale_replacements VALUES (?, ?)");
  const saveToolbarDetails = db.prepare(`INSERT INTO sale_toolbar_details VALUES (?, ?, ?, ?)
    ON CONFLICT(sale_id) DO UPDATE SET notes=excluded.notes, payment_mode=excluded.payment_mode, reposted_at=excluded.reposted_at`);
  const releaseReturnedTag = db.prepare("DELETE FROM sale_tags WHERE barcode = ? AND sale_id = ?");

  function getSale(id) {
    const row = findSale.get(id);
    if (!row) return null;
    const { reversedBy, reversedAt, reason, lines, ...sale } = row;
    const terms = findTerms.get(id);
    const trade = JSON.parse(findTrade.get(id)?.snapshot ?? "null");
    const savedLines = lines === null ? null : JSON.parse(lines);
    const returnedBarcodes = claims.all(id).map(({ barcode }) => barcode);
    const supersededBy = findReplacement.get(id)?.id;
    const advanceId = advanceForSale.get(id)?.id;
    return {
      ...sale,
      barcodes: savedLines ? savedLines.map(({ barcode }) => barcode).sort() : findSaleTags.all(id, id).map(({ barcode }) => barcode),
      lines: savedLines,
      ...(trade && { totalPaise: trade.totalPaise, exchangeLines: trade.exchangeLines,
        returnLines: trade.returnLines, originalSaleId: trade.originalSaleId }),
      ...(trade?.header && { header: trade.header }),
      ...(trade?.couponPaise && { couponPaise: trade.couponPaise }),
      ...(trade?.roundOffPaise && { roundOffPaise: trade.roundOffPaise }),
      ...(trade?.adjustmentsPaise && { adjustmentsPaise: trade.adjustmentsPaise }),
      ...(returnedBarcodes.length && { returnedBarcodes }),
      ...(supersededBy && { supersededBy }),
      ...(advanceId && { orderAdvance: { ...advanceById.get(advanceId), amountPaise: trade.adjustmentsPaise.salesOrder } }),
      discountPaise: terms?.discountPaise ?? 0,
      customer: JSON.parse(terms?.customer ?? "null"),
      ...toolbarDetails.get(id),
      payment: JSON.parse(findPayment.get(id)?.snapshot ?? "null"),
      reversal: reversedAt ? { reversedBy, reversedAt, reason } : null
    };
  }

  let transactionOpen = false;
  function transaction(write, mode = "IMMEDIATE") {
    if (transactionOpen) return write();
    db.exec(mode === "DEFERRED" ? "BEGIN" : "BEGIN IMMEDIATE");
    transactionOpen = true;
    try {
      const result = write();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    } finally {
      transactionOpen = false;
    }
  }

  function priceTags(tags, pricingEdits = {}) {
    if (!pricingEdits || Array.isArray(pricingEdits) || typeof pricingEdits !== "object") throw new TypeError("Invalid sale pricing.");
    const allowed = ["qty", "rate", "va", "vaDiscountPct", "stoneCharge", "discount", "taxPct", "cessPct", "wastage", "dmdAmount"];
    for (const [barcode, edits] of Object.entries(pricingEdits)) {
      if (!tags.has(barcode) || !edits || Array.isArray(edits) || typeof edits !== "object" ||
          Object.entries(edits).some(([key, value]) => !allowed.includes(key) || !Number.isFinite(value) || value < 0 ||
            value > (key.endsWith("Pct") ? 100 : 100_000_000))) throw new TypeError("Invalid sale pricing for the selected barcode.");
    }
    const lines = Array.from(tags, (barcode) => {
      const tag = findTag.get(barcode);
      if (!tag?.available) throw new SaleConflict(`Barcode ${barcode} is unavailable.`);
      const edits = Object.hasOwn(pricingEdits, barcode) ? pricingEdits[barcode] : {};
      if (edits.qty !== undefined && edits.qty !== tag.qty) throw new SaleConflict(`Sell the full tagged quantity for ${barcode}.`);
      if (findLocation.get(barcode)) throw new SaleConflict(`Barcode ${barcode} is outside Main Stock.`);
      const pricing = findPricing.get(barcode);
      if (!pricing) throw new SaleConflict(`Barcode ${barcode} has no pilot pricing.`);
      const details = JSON.parse(findIntakeTag.get(barcode)?.tag_data ?? "null")?.details;
      const edit = stockDocuments.editDetails(barcode);
      return calculateBillLine({
        barcode,
        ...findItemDetails.get(barcode),
        ...(details?.itemId ? { itemId: details.itemId } : {}),
        ...((edit?.description ?? details?.description) ? { description: edit?.description ?? details.description } : {}),
        qty: tag.qty,
        gross: tag.grossUnits / 10000,
        stone: tag.stoneUnits / 10000,
        rate: pricing.ratePaise / 100,
        va: edit?.va ?? pricing.vaBasisPoints / 100,
        stoneCharge: edit?.stoneCharge ?? pricing.stoneChargePaise / 100,
        ...(edit && { wastage: edit.wastage, huid: edit.bisUid, model: edit.model }),
        ...(edit?.useEditedMakingCharge && { mcPerGm: edit.mcGram, makingCharge: edit.mc }),
        taxPct: pricing.taxBasisPoints / 100,
        cessPct: pricing.cessBasisPoints / 100,
        ...edits
      });
    });
    const { invoiceTotal } = billFinancials({ sections: { sales: lines, exchange: [], return: [] } });
    const totalPaise = nonNegativeInteger(Math.round(invoiceTotal * 100), "calculated invoice total");
    return { lines, totalPaise, quote: quoteHash(lines) };
  }

  function exchangeSnapshot(input) {
    const fields = ["gross", "stone", "mudLess", "lessPct", "lessWeight", "touchPct", "touchLess",
      "stoneCharge", "rateLessPct", "rate"];
    return input.map((line) => {
      if (typeof line?.itemName !== "string" || !line.itemName.trim() || line.itemName.length > 120 ||
          ![1, 2].includes(line.qty) ||
          fields.some((key) => !Number.isFinite(line[key]) || line[key] < 0) ||
          line.gross <= 0 || line.stone > line.gross || line.rate <= 0) {
        throw new TypeError("Enter valid exchange details for one item or one pair per row.");
      }
      return calculateBillLine({ itemName: line.itemName.trim(), qty: line.qty,
        ...Object.fromEntries(fields.map((key) => [key, line[key]])) }, "exchange");
    });
  }

  function tradePreview(tags, exchange, originalSaleId, returnTags, pricingEdits = {}) {
    if ((!tags.size && !returnTags.size) || (originalSaleId && !returnTags.size)) {
      throw new TypeError("Enter stock to sell or select items from one original invoice to return.");
    }
    const { lines } = priceTags(tags, pricingEdits);
    const exchangeLines = exchangeSnapshot(exchange);
    let returnLines = [];
    if (returnTags.size) {
      const owners = new Set([...returnTags].map((barcode) => tagOwner.get(barcode)?.id));
      if (!originalSaleId && owners.size === 1) originalSaleId = owners.values().next().value;
      if (!originalSaleId) throw new SaleConflict("Return barcodes must belong to one active original invoice.");
      const sales = getSale(originalSaleId);
      if (!sales?.lines?.length || sales.reversal) throw new SaleConflict("Choose an active original sales invoice.");
      returnLines = [...returnTags].map((barcode) => {
        const line = sales.lines.find((item) => item.barcode === barcode);
        if (!line || tagOwner.get(barcode)?.id !== originalSaleId) {
          throw new SaleConflict(`Barcode ${barcode} is unavailable for return on this invoice.`);
        }
        return { ...line, description: line.description || "From sales bill" };
      });
    }
    const totalPaise = Math.round(billFinancials({ sections: { sales: lines, exchange: exchangeLines, return: returnLines } }).invoiceTotal * 100);
    const quote = exchangeLines.length || returnLines.length
      ? quoteHash([{ lines, exchangeLines, returnLines, originalSaleId }]) : quoteHash(lines);
    return { lines, exchangeLines, returnLines, totalPaise, quote, originalSaleId };
  }

  function addPricedTag(tag) {
    const { barcode, itemName, qty, grossUnits, stoneUnits, ratePaise, vaBasisPoints, stoneChargePaise, taxBasisPoints, cessBasisPoints } = tag;
    insertTag.run(barcode, grossUnits, stoneUnits);
    if (qty === 2) insertPair.run(barcode);
    insertPricing.run(barcode, ratePaise, vaBasisPoints, stoneChargePaise, taxBasisPoints, cessBasisPoints);
    if (tag.sharedRate) addSharedTag.run(barcode);
    if (itemName) insertItemDetails.run(barcode, itemName);
  }

  function getStockIntake(id) {
    const intake = findIntake.get(id);
    if (!intake) return null;
    const reversal = getIntakeReversal.get(id);
    return { ...intake, tags: listIntakeTags.all(id).map(({ tag_data }) => JSON.parse(tag_data)),
      ...(reversal && { reversal }) };
  }

  function reverseIntakeStock(receipt, reason, reversedBy) {
    if (receipt.reversal) {
      if (receipt.reversal.reason !== reason || receipt.reversal.reversedBy !== reversedBy) {
        throw new SaleConflict("The receipt has already been reversed.");
      }
      return;
    }
    for (const { barcode } of receipt.tags) {
      if (!findTag.get(barcode)?.available || findLocation.get(barcode) || stockDocuments.latestDocument(barcode) ||
          latestCorrection.get(barcode) || saleHistory.get(barcode, barcode, barcode, barcode) || workHistory.get(barcode)) {
        throw new SaleConflict(`Barcode ${barcode} has subsequent transactions. The receipt cannot be reversed.`);
      }
    }
    reverseIntake.run(receipt.id, reversedBy, new Date().toISOString(), reason);
  }

  function getPurchase(id) {
    const row = findPurchase.get(id);
    if (!row) return null;
    const reversal = getIntakeReversal.get(id);
    const invoice = JSON.parse(row.invoice);
    return { ...invoice, ...(reversal && { reversal }) };
  }

  db.exec(`CREATE TABLE IF NOT EXISTS pilot_day_lock (
    id INTEGER PRIMARY KEY CHECK (id = 1), start_date TEXT NOT NULL, end_date TEXT NOT NULL,
    actor TEXT NOT NULL, locked_at TEXT NOT NULL
  ) STRICT`);
  const dayLock = db.prepare('SELECT start_date AS "from", end_date AS "to", actor AS user, locked_at AS lockedAt FROM pilot_day_lock WHERE id = 1');
  const utilityAudit = installSharedAudit(db);

  function resolveSettlementInvoice(collection, reference, party) {
    if (!reference) throw new TypeError("Enter the posted invoice number.");
    const records = collection
      ? db.prepare("SELECT sale_id AS id FROM sale_invoice_details").all().map(({ id }) => getSale(id))
      : db.prepare("SELECT id FROM pilot_purchase_invoices").all().map(({ id }) => getPurchase(id));
    const matches = records.filter((record) => !record.reversal && (collection ? record.customer?.name : record.supplier) === party &&
      [record.id, record.header?.entryNo, record.header?.billNo, record.reference].includes(reference));
    if (matches.length !== 1) throw new SaleConflict("Select a unique active invoice for this party.");
    const [invoice] = matches;
    const duePaise = collection ? (invoice.lines.length && !invoice.payment?.refundPaise ? invoice.payment?.balancePaise : 0) :
      Math.round(invoice.financials.accountBalance * 100);
    if (!(duePaise > 0)) throw new SaleConflict("This invoice has no outstanding balance.");
    return { id: invoice.id, duePaise };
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
      for (const tag of items) if (findTag.get(tag.barcode) || diamondStock.has(tag.barcode) || goldDeposits.has(tag.barcode) || refinery.hasOutput(tag.barcode)) {
        throw new SaleConflict(`Barcode ${tag.barcode} already exists.`);
      }
    }
    return { intakeId, kind, source, username, items, existing };
  }

  function requireCurrentWeight(barcode, grossUnits, stoneUnits) {
    const tag = findTag.get(barcode);
    if (!tag?.available) throw new SaleConflict("Only available tagged stock can be corrected.");
    if (findLocation.get(barcode)) throw new SaleConflict("Return this barcode to Main Stock before correcting weights.");
    if (tag.grossUnits !== grossUnits || tag.stoneUnits !== stoneUnits) {
      throw new SaleConflict("Stock weights changed. Look up the barcode again.");
    }
  }

  return {
    ...workOrders,
    ...openingStock,
    diamondStock,
    getBarcodeEdit: (barcode) => transaction(() => stockDocuments.getBarcodeEdit(barcode)),
    postStockDocument(kind, input) {
      if (isComplimentary(kind)) return complimentary.post(kind, input);
      if (isService(kind)) return serviceJobs.post(kind, input);
      if (isRefinery(kind)) return refinery.post(kind, input);
      if (isGoldDeposit(kind)) return goldDeposits.post(kind, input);
      if (isWorkScreen(kind)) return workOrders.postWorkScreen(kind, input);
      if (kind === "item-transfer") {
        const diamondLines = input.lines.filter(({ barcode }) => diamondStock.has(barcode.trim().toUpperCase()));
        if (diamondLines.length) {
          if (diamondLines.length !== input.lines.length) throw new SaleConflict("Post diamond and other barcodes on separate transfers.");
          if (stockDocuments.getStockDocument(kind, input.id)) throw new SaleConflict("Document ID already belongs to a transfer.");
          return diamondStock.postTransfer(input);
        }
        if (diamondStock.get(input.id, kind)) throw new SaleConflict("Document ID already belongs to a transfer.");
      }
      return stockDocuments.postStockDocument(kind, input);
    },
    reverseStockDocument: (kind, id, input) => isComplimentary(kind) ? complimentary.reverse(kind, id, input) : isService(kind) ? serviceJobs.reverse(kind, id, input) : isRefinery(kind) ? refinery.reverse(kind, id, input) :
      isGoldDeposit(kind) ? goldDeposits.reverse(kind, id, input) :
      isWorkScreen(kind) ? workOrders.reverseWorkScreen(kind, id, input, (barcode, returnedAt) =>
        (stockDocuments.latestDocument(barcode)?.postedAt ?? "") >= returnedAt ||
        (latestCorrection.get(barcode)?.postedAt ?? "") >= returnedAt) :
      kind === "item-transfer" && diamondStock.get(id, kind)
        ? diamondStock.reverse(kind, id, input) : stockDocuments.reverseStockDocument(kind, id, input),
    getStockDocument: (kind, id) => isComplimentary(kind) ? complimentary.get(kind, id) : isService(kind) ? serviceJobs.get(kind, id) : isRefinery(kind) ? refinery.get(kind, id) :
      isGoldDeposit(kind) ? goldDeposits.get(kind, id) : isWorkScreen(kind) ? workOrders.getWorkScreen(kind, id) :
      stockDocuments.getStockDocument(kind, id) ?? (kind === "item-transfer" ? diamondStock.get(id, kind) : null),
    listStockDocuments: (kind) => isComplimentary(kind) ? complimentary.list(kind) : isService(kind) ? serviceJobs.list(kind).slice(0, 100) : isRefinery(kind) ? refinery.list(kind).slice(0, 100) :
      isGoldDeposit(kind) ? goldDeposits.list(kind) : isWorkScreen(kind) ? workOrders.listWorkScreens(kind) : kind === "item-transfer"
      ? [...stockDocuments.listStockDocuments(kind), ...diamondStock.list(kind)]
        .sort((a, b) => b.postedAt.localeCompare(a.postedAt)).slice(0, 100)
      : stockDocuments.listStockDocuments(kind),
    nextGoldDepositNumber: goldDeposits.autoNumber,
    getComplimentaryOptions: (kind) => ({ nextEntryNo: complimentary.next(kind), complimentaryStock: complimentary.stock() }),
    getServiceOptions: (kind) => ({
      nextEntryNo: serviceJobs.next(kind),
      serviceJobs: serviceJobs.list("service-new").filter(({ reversal }) => !reversal),
      serviceClosures: serviceJobs.list("service-close").filter(({ reversal }) => !reversal)
    }),
    getRefineryOptions: (kind) => ({
      nextEntryNo: refinery.next(kind),
      refineryIssues: refinery.list("refinery-issue").filter(({ reversal }) => !reversal),
      refineryReturns: refinery.list("refinery-return").filter(({ reversal }) => !reversal),
      refineryFinals: refinery.list("refinery-final").filter(({ reversal }) => !reversal),
      meltingIssues: refinery.list("melting-issue").filter(({ reversal }) => !reversal),
      meltingReturns: refinery.list("melting-return").filter(({ reversal }) => !reversal)
    }),
    getWorkScreenOptions: (kind) => ({
      nextEntryNo: workOrders.nextScreenNumber(kind),
      pendingTags: workOrders.pendingWorkTags(["smith-work", "cash-weight-smith"].includes(kind) ? "smith" : kind === "polishing-work" ? "polishing" : ["jeweller-work", "cash-weight-jeweller"].includes(kind) ? "jeweller" : "sample"),
      ...(["jeweller-work", "cash-weight-jeweller"].includes(kind) && { jewellerRecords: workOrders.activeJewellerRecords(),
        jewellerCashRecords: workOrders.activeJewellerCashRecords() }),
      ...(["smith-work", "cash-weight-smith"].includes(kind) && { smithRecords: workOrders.activeSmithRecords(),
        smithCashRecords: workOrders.activeSmithCashRecords() })
    }),
    getBarcodeHistory(value, read = transaction) {
      return read(() => {
        const barcode = requiredText(value, "Barcode").toUpperCase();
        if (diamondStock.has(barcode)) return diamondStock.history(barcode);
        if (goldDeposits.has(barcode)) return goldDeposits.history(barcode);
        if (refinery.hasOutput(barcode)) return refinery.history(barcode);
        const tag = findTag.get(barcode);
        if (!tag) return null;
        const empty = { qty: 0, gross: 0, stone: 0 };
        const weight = (gross, stone, qty = tag.qty) => ({ qty, gross: gross / 10000, stone: stone / 10000 });
        const receipt = receiptHistory.get(barcode);
        const events = [...stockDocuments.documentHistory(barcode).map(({ added, deducted, ...event }) => event), ...refinery.history(barcode)];
        if (receipt) {
          const { grossUnits, stoneUnits, qty = 1 } = JSON.parse(receipt.detail);
          const { detail, ...event } = receipt;
          events.push({ ...event, before: empty, after: weight(grossUnits, stoneUnits, qty) });
          const reversed = getIntakeReversal.get(receipt.id);
          if (reversed) events.push({ id: receipt.id, kind: "receipt-reversal", at: reversed.reversedAt,
            by: reversed.reversedBy, reason: reversed.reason, before: weight(grossUnits, stoneUnits, qty), after: empty });
        }
        for (const sale of saleHistory.all(barcode, barcode, barcode, barcode)) {
          const before = { qty: sale.qty, gross: sale.gross, stone: sale.stone };
          events.push({ id: sale.id, kind: "sale", at: sale.at, by: sale.by, before, after: empty });
          if (sale.reversedAt) events.push({ id: sale.id, kind: "sale-reversal", at: sale.reversedAt,
            by: sale.reversedBy, reason: sale.reason, before: empty, after: before });
        }
        for (const item of customerReturnHistory.all(barcode)) {
          const received = { qty: item.qty, gross: item.gross, stone: item.stone };
          events.push({ id: item.id, kind: "customer-return", at: item.at, by: item.by, before: empty, after: received });
          if (item.reversedAt) events.push({ id: item.id, kind: "customer-return-reversal", at: item.reversedAt,
            by: item.reversedBy, reason: item.reason, before: received, after: empty });
        }
        for (const work of workHistory.all(barcode)) {
          const before = weight(work.grossUnits, work.stoneUnits);
          events.push({ id: work.id, kind: "work-issue", at: work.at, by: work.by, before, after: empty });
          if (work.returnedAt) events.push({ id: work.returnId, kind: "work-return", at: work.returnedAt,
            by: work.returnedBy, before: empty, after: before });
        }
        for (const { original, reversal, documentId } of workOrders.reversedWorkHistory(barcode)) {
          const balance = weight(original.grossUnits, original.stoneUnits);
          const issue = original.kind === "work-issue";
          const before = issue ? balance : empty;
          const after = issue ? empty : balance;
          events.push({ id: original.id, kind: original.kind, at: original.at, by: original.by, before, after },
            { id: documentId, kind: `${original.kind}-reversal`, at: reversal.reversedAt, by: reversal.reversedBy,
              reason: reversal.reason, before: after, after: before });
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
    getStockRegister({ barcodeDetails = false } = {}) {
      const gold = stockRegister.all().map(({ barcode, grossUnits, stoneUnits, qty, itemName, tagData, intakeKind, receivedAt, status, stockLocation }) => {
        const edit = stockDocuments.editDetails(barcode);
        const intake = JSON.parse(tagData ?? "null");
        const details = { ...intake?.details, ...edit };
        const pricing = findPricing.get(barcode);
        const available = status === "Available";
        const netUnits = grossUnits - stoneUnits;
        const net = netUnits / 10000;
        const openingUnits = intakeKind === "opening" ? intake.grossUnits - intake.stoneUnits : 0;
        const events = stockDocuments.documentHistory(barcode);
        let addition = Math.max(0, netUnits - openingUnits) / 10000;
        let deduction = (Math.max(0, openingUnits - netUnits) + (available ? 0 : netUnits)) / 10000;
        if (events.length) {
          let added = 0;
          let deducted = ["Sold Out", "Issued for Work Order", "Receipt Reversed"].includes(status) ? netUnits : 0;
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
          addition = (received + added - openingUnits) / 10000;
          deduction = deducted / 10000;
        }
        return { id: barcode, barcode, item: itemName || barcode, itemName: itemName || barcode,
          itemId: details.itemId || "", huid: details.bisUid || "", purity: details.purity || "",
          description: details.description || "",
          ...(barcodeDetails && { barcodeDetails: Object.fromEntries(["entryNo", "itemType", "stoneMode", "mc", "mcGram", "other", "price",
            "smith", "pmcGram", "pmc", "model", "size"].filter((field) => details[field] !== undefined)
            .map((field) => [field, details[field]])) }),
          ...(pricing ? { rate: pricing.ratePaise / 100, va: edit?.va ?? pricing.vaBasisPoints / 100,
            stoneCharge: edit?.stoneCharge ?? pricing.stoneChargePaise / 100, saleTaxPct: pricing.taxBasisPoints / 100,
            cessPct: pricing.cessBasisPoints / 100 } : {}),
          ...(edit && { model: edit.model, wastage: edit.wastage }),
          ...(edit?.useEditedMakingCharge && { mc: edit.mc, mcGram: edit.mcGram }),
          qty: available ? qty : 0, gross: available ? grossUnits / 10000 : 0, stone: available ? stoneUnits / 10000 : 0,
          net: available ? net : 0, opening: openingUnits / 10000, addition, deduction, closing: available ? net : 0,
          ...(stockLocation && { stockLocation }), status, date: details.entryDate || receivedAt?.slice(0, 10) || "" };
      });
      return [...gold, ...diamondStock.stock(), ...goldDeposits.stock(), ...refinery.stock()].sort((a, b) => a.barcode.localeCompare(b.barcode));
    },
    getReportSources(scope, { includeHistory = false } = {}) {
      return transaction(() => {
        const masters = JSON.parse(db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get()?.data ?? "{}");
        if (scope === "stock") {
          const purchaseReceipts = db.prepare("SELECT id FROM pilot_purchase_invoices").all().map(({ id }) => id);
          return { masters, purchaseReceipts, stock: this.getStockRegister().map((tag) => ({
            ...tag, history: this.getBarcodeHistory(tag.barcode, (read) => read())
          })) };
        }
        const sales = db.prepare("SELECT sale_id AS id FROM sale_invoice_details ORDER BY sale_id").all()
          .map(({ id }) => getSale(id));
        const receipts = journal.listReportVouchers("cash-receipt");
        const payments = journal.listReportVouchers("cash-payment");
        if (scope === "financial") return { masters, sales, receipts, payments, ledger: journal.listLedgerRows() };
        const purchases = db.prepare("SELECT id FROM pilot_purchase_invoices ORDER BY rowid DESC").all()
          .map(({ id }) => getPurchase(id));
        const purchaseReturns = ["purchase-return", "direct-purchase-return"].flatMap((kind) => stockDocuments.listStockDocuments(kind, -1));
        const diamonds = Object.fromEntries(["Diamond Purchase", "Diamond Purchase Return", "DMD Stone Purchase", "DMD Sales WholeSales", "DMD Sales Return"]
          .map((kind) => [kind, diamondStock.list(kind, -1)]));
        const stock = this.getStockRegister();
        return { masters, sales, purchases, purchaseReturns, diamonds, receipts, payments, stock,
          expenses: journal.listReportVouchers("expense"), schemeCollections: schemes.reportCollections(),
          deposits: journal.listReportVouchers("bank-deposit"), withdrawals: journal.listReportVouchers("bank-withdrawal"),
          adjustments: stockDocuments.listStockDocuments("stock-adjustment", -1),
          ...(scope === "operations" && {
            ledger: journal.listLedgerRows(),
            barcodeReceipts: barcodeReceipts.all(-1).map(({ id }) => getStockIntake(id)),
            billwiseCollections: journal.listReportVouchers("billwise-collection"),
            billwisePayments: journal.listReportVouchers("billwise-payment"),
            salesOrders: this.listSalesOrders().orders,
            ...(includeHistory && { stock: stock.map((tag) => ({
              ...tag, history: this.getBarcodeHistory(tag.barcode, (read) => read())
            })) }),
            work: Object.fromEntries(["smith-work", "jeweller-work", "cash-weight-smith", "cash-weight-jeweller"]
              .map((kind) => [kind, workOrders.listWorkScreens(kind, -1)])),
            refinery: Object.fromEntries(["refinery-issue", "refinery-return", "refinery-final", "melting-issue", "melting-return"]
              .map((kind) => [kind, refinery.list(kind)])),
            transfers: [...stockDocuments.listStockDocuments("item-transfer", -1), ...diamondStock.list("item-transfer", -1)],
            goldDeposits: goldDeposits.list("gold-deposit", -1), goldWithdrawals: goldDeposits.list("gold-withdrawal", -1),
            complimentaryPurchases: complimentary.list("complimentary-purchase", -1),
            complimentaryIssues: complimentary.list("complimentary-issue", -1), complimentaryStock: complimentary.stock()
          }),
          ...(scope === "day-account" && {
            ledger: journal.listDayAccountRows(),
            billwiseCollections: journal.listReportVouchers("billwise-collection"),
            ...this.listSalesOrders(),
            schemeSettlements: schemes.reportSettlements(),
            work: Object.fromEntries(["smith-work", "jeweller-work"].map((kind) => [kind, workOrders.listWorkScreens(kind, -1)])),
            refineryFinals: refinery.list("refinery-final"),
            serviceJobs: serviceJobs.list("service-new"), serviceClosures: serviceJobs.list("service-close")
          }) };
      }, "DEFERRED");
    },
    ...journal,
    getDiagnostics: () => transaction(() => readSharedDiagnostics(db), "DEFERRED"),
    getAuditEvents: () => readSharedAudit(db),
    getDayLock() {
      const row = dayLock.get();
      return row ? { locked: true, ...row } : { locked: false, from: "", to: "", user: "", lockedAt: "" };
    },
    setDayLock({ command, from, to }, actor) {
      return transaction(() => {
        if (command === "unlock") {
          const previous = dayLock.get();
          db.prepare("DELETE FROM pilot_day_lock WHERE id = 1").run();
          if (previous) utilityAudit(actor, "Accounting days unlocked", `${previous.from} to ${previous.to}`);
        }
        else {
          if (command !== "lock" || !validJournalDate(from) || !validJournalDate(to) || from > to) {
            throw new TypeError("Choose a valid accounting date range.");
          }
          const existing = dayLock.get();
          if (existing && (existing.from !== from || existing.to !== to)) throw new SaleConflict("Unlock the current date range first.");
          db.prepare("INSERT OR IGNORE INTO pilot_day_lock VALUES (1, ?, ?, ?, ?)").run(from, to, actor, new Date().toISOString());
          if (!existing) utilityAudit(actor, "Accounting days locked", `${from} to ${to}`);
        }
        return this.getDayLock();
      });
    },
    assertPostingDates(values) {
      const lock = dayLock.get();
      if (!lock) return;
      for (const value of values) {
        const day = cashDocumentDate(value);
        if (validJournalDate(day) && day >= lock.from && day <= lock.to) throw new SaleConflict(`Accounting date ${day} is locked.`);
      }
    },
    reverseVoucher(kind, id, audit) {
      return transaction(() => {
        if (pdc.hasNormalBounce(id)) throw new SaleConflict("Reverse the Normal cheque bounce before reversing its bank voucher.");
        return journal.reverseVoucher(kind, id, audit);
      });
    },
    pdc,
    schemes,
    listCashRows: journal.listCashRows,
    getReconciliation() {
      return transaction(() => ({ ...readPilotReconciliation(db), journalBalances: journal.getJournalBalances() }), "DEFERRED");
    },
    addTag(input) {
      transaction(() => {
        const tag = normalizeStockTag(input, findSharedRate.get()?.ratePaise);
        if (diamondStock.has(tag.barcode) || goldDeposits.has(tag.barcode) || refinery.hasOutput(tag.barcode)) throw new SaleConflict(`Barcode ${tag.barcode} already exists.`);
        addPricedTag(tag);
      });
    },
    getStockIntake,
    listBarcodeReceipts: () => transaction(() => barcodeReceipts.all(100).map(({ id }) => getStockIntake(id))),
    reverseBarcodeReceipt({ id, reason, reversedBy }) {
      return transaction(() => {
        const receipt = getStockIntake(id);
        if (receipt?.kind !== "receipt" || !receipt.tags.every(({ details }) => details?.entryDate)) return null;
        reverseIntakeStock(receipt, reason, reversedBy);
        return getStockIntake(id);
      });
    },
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
    getPurchase,
    listDirectPurchases: () => transaction(() => directPurchases.all().map(({ id }) => getPurchase(id))),
    listRegularPurchases: () => transaction(() => db.prepare(`SELECT id FROM pilot_purchase_invoices
      WHERE COALESCE(json_extract(invoice, '$.kind'), '') <> 'direct' ORDER BY rowid DESC`).all().map(({ id }) => getPurchase(id))),
    reversePurchase({ id, reason, reversedBy }) {
      return transaction(() => {
        if (!getPurchase(id)) return null;
        if (journal.hasActiveAllocation(id, false)) throw new SaleConflict("Reverse the bill-wise payment before reversing this purchase.");
        reverseIntakeStock(getStockIntake(id), reason, reversedBy);
        const purchase = getPurchase(id);
        journal.reverseDocumentJournalInTransaction("purchase", id, purchase.reversal);
        return purchase;
      });
    },
    replacePurchase(originalId, input) {
      return transaction(() => {
        const original = getPurchase(originalId);
        if (!original || original.kind === "direct") return null;
        if (originalId === input.id) throw new SaleConflict("Choose a new purchase revision ID.");
        const replacement = getPurchase(input.id);
        const reason = `Replaced by purchase revision ${input.id}`;
        if (original.reversal) {
          if (replacement?.revisionOf !== originalId || original.reversal.reason !== reason) {
            throw new SaleConflict("This purchase changed. Reopen the latest invoice.");
          }
          return this.postPurchase(input, originalId);
        }
        if (replacement) throw new SaleConflict("Purchase revision ID already exists.");
        this.reversePurchase({ id: originalId, reason, reversedBy: input.postedBy });
        const revised = this.postPurchase(input, originalId);
        utilityAudit(input.postedBy, "Purchase invoice revised", revised.id);
        return revised;
      });
    },
    postPurchase({ id, supplierId, reference, lines, amounts, postedBy, kind, header }, revisionOf) {
      const request = JSON.stringify({ supplierId, reference, lines, amounts, postedBy, kind, header, revisionOf });
      return transaction(() => {
        const existing = findPurchase.get(id);
        if (existing) {
          if (existing.request !== request) throw new SaleConflict("Purchase ID already belongs to a different posting.");
          return getPurchase(id);
        }
        if (getStockIntake(id)) throw new SaleConflict("Purchase ID is already used by another stock intake.");
        const master = db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get();
        const supplier = JSON.parse(master?.data ?? "{}").parties?.find((party) =>
          party.type === "Supplier" && (party.customerCode || party.id) === supplierId);
        if (!supplier) throw new SaleConflict("Select a current shared supplier.");
        const direct = kind === "direct";
        const reserved = new Set(direct ? [] : lines.map((line) => line?.barcode?.trim().toUpperCase()).filter(Boolean));
        let sequence = 1;
        if (!direct && lines.some((line) => !line?.barcode?.trim())) {
          const { next } = db.prepare(`SELECT COALESCE(MAX(CAST(SUBSTR(barcode, 4) AS INTEGER)), 0) + 1 AS next
            FROM tagged_stock WHERE barcode GLOB 'PI-[0-9]*'
              AND SUBSTR(barcode, 4) NOT GLOB '*[^0-9]*' AND LENGTH(barcode) BETWEEN 9 AND 15`).get();
          sequence = next;
        }
        const nextBarcode = () => {
          let code;
          do {
            code = `PI-${String(sequence++).padStart(6, "0")}`;
          } while (reserved.has(code) || findTag.get(code) || diamondStock.has(code) || goldDeposits.has(code) || refinery.hasOutput(code));
          reserved.add(code);
          return code;
        };
        const numericFields = direct ? ["gross", "stone", "rate", "stoneCharge", "mcPerGm", "totalMc", "taxPct", "cessPct"] :
          ["gross", "stone", "rate", "mudLess", "lessPct", "lessWeight", "touchPct", "touchLess",
            "rateLessPct", "stoneCharge", "va", "taxPct", "cessPct", "discount"];
        const savedLines = lines.map((line, index) => {
          if (!line || ![1, 2].includes(line.qty) || typeof line.itemName !== "string" || !line.itemName.trim() ||
              !Number.isFinite(line.gross) || !Number.isFinite(line.stone) || !Number.isFinite(line.rate) ||
              line.gross <= 0 || line.stone > line.gross || numericFields.some((key) => line[key] !== undefined &&
                (!Number.isFinite(line[key]) || line[key] < 0))) throw new TypeError("Enter valid values for one item or one pair per barcode.");
          const inputs = Object.fromEntries(numericFields.filter((key) => line[key] !== undefined).map((key) => [key, line[key]]));
          const item = { ...inputs, qty: line.qty, barcode: direct ? `DP-${id}-${index + 1}`.toUpperCase() :
            line.barcode?.trim() ? requiredText(line.barcode, "Barcode").toUpperCase() : nextBarcode(),
            itemName: line.itemName.trim(), description: typeof line.description === "string" ? line.description : "",
            itemId: typeof line.itemId === "string" ? line.itemId : "", ...(typeof line.item === "string" && { item: line.item }) };
          return direct ? calculateDirectPurchaseLine({ ...item, _editedField: line._editedField }) : calculateBillLine(item, "purchase");
        });
        const financials = direct ? directPurchaseFinancials({ ...amounts, lines: savedLines }) : calculatePurchaseFinancials(savedLines, amounts);
        if (Object.values(financials).some((value) => !Number.isFinite(value))) throw new TypeError("Invalid purchase totals.");
        const intake = persistStockIntake({ id, kind: "receipt", reference: revisionOf ? `Purchase revision ${id}` : reference, postedBy, tags: savedLines.map((line) => ({
          barcode: line.barcode, itemName: line.itemName, qty: line.qty, grossUnits: Math.round(line.gross * 10000),
          stoneUnits: Math.round(line.stone * 10000), sharedRate: true, taxBasisPoints: 300,
          details: { itemId: line.itemId, description: line.description }
        })) });
        const invoice = { id, reference, postedBy, postedAt: intake.postedAt, supplierId, ...(revisionOf && { revisionOf }),
          supplier: String(supplier.name || ""), lines: savedLines, amounts, financials,
          ...(direct && { kind }), ...(header && { header }),
          ...((direct || header) && { address: String(supplier.address || ""), phone: String(supplier.phone || supplier.mobile || "") }) };
        insertPurchase.run(id, request, JSON.stringify(invoice));
        journal.postDocumentJournalInTransaction({ ...invoice, kind: "purchase", label: direct ? "Direct Purchase" : "Purchase Invoice",
          date: header?.date, entries: purchaseLedgerEntries(invoice) });
        return invoice;
      });
    },
    getTag(barcode) {
      const row = findTag.get(requiredText(barcode, "Barcode").toUpperCase());
      if (!row) return null;
      const { qty, ...tag } = row;
      return { ...tag, ...(qty === 2 && { qty }), available: Boolean(tag.available) };
    },
    getSale,
    listSalesOrders() {
      return transaction(() => ({
        orders: db.prepare("SELECT document, revision FROM pilot_sales_orders ORDER BY rowid DESC").all()
          .map(({ document, revision }) => {
            const order = JSON.parse(document);
            return { ...order, revision, sharedRedeemed: Boolean(activeRedemption.get(order.id)) };
          }),
        movements: db.prepare("SELECT document FROM pilot_order_movements WHERE reversed = 0 ORDER BY rowid DESC").all()
          .map(({ document }) => JSON.parse(document))
      }));
    },
    saveSalesOrder({ order, requestId, actor }, { historical = false } = {}) {
      const id = requiredText(order?.id, "Sales order ID");
      const customerId = requiredText(order?.customerId, "Shared customer ID");
      const reference = requiredText(order.entryNo, "Sales order number");
      if (![id, requestId].every((value) => typeof value === "string" && /^[\w-]{1,64}$/.test(value)) ||
          reference.length > 120 || customerId.length > 120 || !Number.isSafeInteger(order.revision ?? 0)) throw new TypeError("Invalid sales order.");
      const cash = nonNegativeInteger(Math.round(Number(order.paymentBreakup?.cash || 0) * 100), "order cash advance");
      const card = nonNegativeInteger(Math.round(Number(order.adjustments?.card || 0) * 100), "order card advance");
      const base = nonNegativeInteger(cash + card, "order advance");
      return transaction(() => {
        const old = orderRow.get(id);
        const { revision: expected = 0, ...fields } = order;
        const document = JSON.stringify({ ...fields, id, entryNo: reference, customerId, saved: true });
        if (old?.request_id === requestId) {
          if (old.document !== document) throw new SaleConflict("Different sales order retry.");
          return { ...JSON.parse(document), revision: old.revision };
        }
        if ((old?.revision ?? 0) !== expected || activeRedemption.get(id)) throw new SaleConflict("The order changed or its advance was redeemed. Reload the order.");
        if (old && (old.reference.toUpperCase() !== reference.toUpperCase() || old.customer_id !== customerId)) throw new SaleConflict("The saved order number and customer cannot be changed.");
        const duplicates = db.prepare("SELECT 1 FROM pilot_sales_orders WHERE reference = ? AND id <> ? UNION ALL SELECT 1 FROM invoice_order_advances WHERE lower(reference) = lower(?) AND order_id <> ?");
        if (duplicates.get(reference, id, reference, id) || (!old && advanceById.get(id))) throw new SaleConflict("That sales order number is already in use.");
        const master = db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get();
        if (!JSON.parse(master?.data ?? "{}").parties?.some((party) => party.type === "Customer" && (party.customerCode || party.id) === customerId)) throw new SaleConflict("Select a current shared customer.");
        const balance = base + orderMovements.get(id).amount;
        if (!Number.isSafeInteger(balance) || balance < 0) throw new SaleConflict("Advance cannot be lower than refunds already paid.");
        const revision = expected + 1;
        const previous = old ? JSON.parse(old.document) : {};
        const cashChange = cash - Math.round(Number(previous.paymentBreakup?.cash || 0) * 100);
        const cardChange = card - Math.round(Number(previous.adjustments?.card || 0) * 100);
        const postedAt = new Date().toISOString();
        db.prepare(`INSERT INTO pilot_sales_orders VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET revision=excluded.revision, request_id=excluded.request_id, base_paise=excluded.base_paise, document=excluded.document`)
          .run(id, reference, customerId, revision, requestId, base, document);
        if (balance > 0) orderAnchor.run(id, reference, customerId, balance, actor);
        if (!historical) journal.postDocumentJournalInTransaction({ kind: "order-base", id: requestId, reference, label: "Sales Order Advance", postedAt, postedBy: actor,
          entries: [["Cash in Hand", cashChange], ["Card Clearing", cardChange], ["Customer Advances", -cashChange - cardChange]] });
        return { ...JSON.parse(document), revision };
      });
    },
    saveOrderMovement({ id, orderId, type, draft, actor }, { historical = false } = {}) {
      if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id) || typeof orderId !== "string" || !["advance", "refund"].includes(type) ||
          !draft || typeof draft !== "object" || Array.isArray(draft)) throw new TypeError("Invalid order advance movement.");
      const refund = type === "refund";
      const amount = nonNegativeInteger(Math.round(Number(refund ? draft.refundAmount : draft.advanceAmount) * 100), "advance amount");
      if (!amount) throw new TypeError("Enter an amount greater than zero.");
      return transaction(() => {
        const order = orderRow.get(orderId);
        if (!order) throw new SaleConflict("Select a saved sales order.");
        const record = { ...draft, id, orderId, type, orderEntryNo: order.reference,
          totalAmount: refund ? 0 : amount / 100, advanceAmount: refund ? 0 : amount / 100, refundAmount: refund ? amount / 100 : 0 };
        const document = JSON.stringify(record);
        const existing = db.prepare("SELECT document, reversed FROM pilot_order_movements WHERE id = ?").get(id);
        if (existing) {
          if (existing.document !== document || existing.reversed) throw new SaleConflict("Different order movement retry.");
          return record;
        }
        const signed = refund ? -amount : amount;
        const available = order.base_paise + orderMovements.get(orderId).amount + signed;
        if (activeRedemption.get(orderId) || !Number.isSafeInteger(available) || available < 0) throw new SaleConflict("The order advance was redeemed or the refund exceeds its available balance.");
        db.prepare("INSERT INTO pilot_order_movements (id, order_id, amount_paise, document) VALUES (?, ?, ?, ?)").run(id, orderId, signed, document);
        if (available > 0) orderAnchor.run(orderId, order.reference, order.customer_id, available, actor);
        const account = refund || draft.paymentMode === "Cash" ? "Cash in Hand" : draft.cashBank || "Bank Clearing";
        if (!historical) journal.postDocumentJournalInTransaction({ kind: "order-movement", id, reference: order.reference,
          label: refund ? "Order Advance Refund" : "Additional Order Advance", postedAt: new Date().toISOString(), postedBy: actor,
          entries: [[account, signed], ["Customer Advances", -signed]] });
        return record;
      });
    },
    importLegacyOrders({ orders, movements, actor, apply = false }) {
      const preview = Symbol("order import preview");
      const outcomes = { orders: 0, advances: 0, refunds: 0, skipped: 0, balances: [] };
      const prior = db.prepare("SELECT payload FROM legacy_order_imports WHERE kind = ? AND source_id = ?");
      const mark = db.prepare("INSERT INTO legacy_order_imports VALUES (?, ?, ?)");
      const importOnce = (kind, id, payload, write) => {
        const previous = prior.get(kind, id);
        if (previous) {
          if (previous.payload !== payload) throw new SaleConflict(`Legacy ${kind} ${id} differs from its earlier import.`);
          outcomes.skipped++;
          return;
        }
        write();
        mark.run(kind, id, payload);
        outcomes[kind]++;
      };
      try {
        return transaction(() => {
          for (const { sourceId, order, requestId, digest } of orders) {
            importOnce("orders", sourceId, digest, () => this.saveSalesOrder({ order, requestId, actor }, { historical: true }));
          }
          for (const { sourceId, digest, ...entry } of movements) {
            importOnce(`${entry.type}s`, sourceId, digest, () => this.saveOrderMovement({ ...entry, actor }, { historical: true }));
          }
          outcomes.balances = orders.map(({ order }) => {
            const stored = orderRow.get(order.id);
            const netPaise = stored.base_paise + orderMovements.get(order.id).amount;
            return { reference: stored.reference, netPaise, availablePaise: activeRedemption.get(order.id) ? 0 : netPaise };
          });
          if (!apply) throw preview;
          return outcomes;
        });
      } catch (error) {
        if (error === preview) return outcomes;
        throw error;
      }
    },
    reverseOrderMovement({ id, actor }) {
      return transaction(() => {
        const row = db.prepare("SELECT * FROM pilot_order_movements WHERE id = ?").get(id);
        if (!row) throw new SaleConflict("Order movement not found.");
        if (row.reversed) return;
        if (activeRedemption.get(row.order_id) || orderRow.get(row.order_id).base_paise + orderMovements.get(row.order_id).amount - row.amount_paise < 0) {
          throw new SaleConflict("Reverse the dependent refund or invoice first.");
        }
        db.prepare("UPDATE pilot_order_movements SET reversed = 1 WHERE id = ?").run(id);
        journal.reverseDocumentJournalInTransaction("order-movement", id, { reversedBy: actor, reversedAt: new Date().toISOString(), reason: "Order advance entry deleted" });
      });
    },
    listOrderAdvances(customerId) {
      return availableAdvances.all(customerId).map(({ id, reference }) => ({ id, reference, amountPaise: currentAdvance(id).amountPaise }))
        .filter(({ amountPaise }) => amountPaise > 0);
    },
    recordOrderAdvance({ id, reference, customerId, amountPaise, actor }) {
      if (typeof id !== "string" || !/^[a-z0-9_-]{1,64}$/i.test(id) || typeof reference !== "string" || !reference.trim() || reference.length > 120 ||
          typeof customerId !== "string" || !customerId.trim() || customerId.length > 120 ||
          !Number.isSafeInteger(amountPaise) || amountPaise <= 0) throw new TypeError("Enter a verified order advance.");
      return transaction(() => {
        const existing = advanceById.get(id);
        const candidate = { id, reference: reference.trim(), customerId, amountPaise };
        if (orderRow.get(id) || db.prepare("SELECT 1 FROM pilot_sales_orders WHERE reference = ?").get(candidate.reference)) {
          throw new SaleConflict("Use the shared Sales Order screens for this order balance.");
        }
        if (existing) {
          if (Object.keys(candidate).some((key) => candidate[key] !== existing[key])) throw new SaleConflict("This order ID already has a different advance.");
          return existing;
        }
        const master = db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get();
        if (!JSON.parse(master?.data ?? "{}").parties?.some((party) => party.type === "Customer" &&
            (party.customerCode || party.id) === customerId)) throw new SaleConflict("Select a current shared customer.");
        const duplicate = db.prepare("SELECT 1 FROM invoice_order_advances WHERE lower(reference) = lower(?)").get(candidate.reference);
        if (duplicate) throw new SaleConflict("This order reference is already registered.");
        db.prepare("INSERT INTO invoice_order_advances VALUES (?, ?, ?, ?, ?)").run(id, candidate.reference, customerId, amountPaise, actor);
        return candidate;
      });
    },
    listSales: () => transaction(() => recentSales.all().map(({ sale_id }) => getSale(sale_id))),
    previewSale(barcodes, exchange = [], originalSaleId = "", returnBarcodes = [], pricingEdits = {}) {
      return transaction(() => tradePreview(normalizedTags(barcodes, Boolean(returnBarcodes.length)), exchange, originalSaleId, normalizedTags(returnBarcodes, true), pricingEdits));
    },
    updateSaleToolbar({ id, actor, admin, notes, paymentMode, repost }) {
      return transaction(() => {
        const sale = getSale(id);
        if (!sale) return null;
        if ((!admin && sale.postedBy !== actor) || sale.reversal) throw new SaleConflict("Only the posting counter or office can update an active invoice.");
        const nextNotes = notes ?? sale.notes ?? "";
        const nextPaymentMode = paymentMode ?? sale.paymentMode ?? "Cash";
        saveToolbarDetails.run(id, nextNotes, nextPaymentMode,
          repost ? new Date().toISOString() : sale.repostedAt ?? "");
        if (repost || nextNotes !== (sale.notes ?? "") || nextPaymentMode !== (sale.paymentMode ?? "Cash")) {
          utilityAudit(actor, repost ? "Sale reposted" : "Sale details edited", id);
        }
        return getSale(id);
      });
    },
    postSale({ id, barcodes, postedBy, quote, payment, customerId = "", discountPaise = 0, notes = "", paymentMode = "Cash",
      exchange = [], originalSaleId = "", returnBarcodes = [], header, couponPaise = 0, roundOffPaise = 0, pricingEdits = {}, adjustmentsPaise = {}, orderAdvanceId = "" }) {
      const saleId = requiredText(id, "Sale ID");
      const username = requiredText(postedBy, "Staff username");
      const tags = normalizedTags(barcodes, Boolean(returnBarcodes.length));
      const returnTags = normalizedTags(returnBarcodes, true);
      const breakup = normalizePayment(payment);
      nonNegativeInteger(discountPaise, "discount");
      nonNegativeInteger(couponPaise, "coupon");
      if (!Number.isSafeInteger(roundOffPaise)) throw new TypeError("Invalid round-off.");
      const adjustmentKeys = ["salesOrder", "addition", "rateDifference", "dmdAmount", "kfcGstAmount", "ledgerBalance"];
      if (!adjustmentsPaise || typeof adjustmentsPaise !== "object" || Array.isArray(adjustmentsPaise) ||
          Object.entries(adjustmentsPaise).some(([key, value]) => !adjustmentKeys.includes(key) || !Number.isSafeInteger(value) ||
            (value < 0 && !["rateDifference", "ledgerBalance"].includes(key)))) throw new TypeError("Invalid invoice adjustment.");
      if (typeof orderAdvanceId !== "string" || orderAdvanceId.length > 64) throw new TypeError("Invalid order advance ID.");
      const postingRequest = JSON.stringify({ exchange, originalSaleId, returnBarcodes: [...returnTags].sort(), customerId,
        ...(Object.keys(pricingEdits).length && { pricingEdits }) });
      if (typeof customerId !== "string" || customerId.length > 120) throw new TypeError("Invalid customer ID.");

      return transaction(() => {
        const advance = orderAdvanceId ? currentAdvance(orderAdvanceId) : null;
        if (orderAdvanceId && (!advance || advance.amountPaise <= 0 || advance.customerId !== customerId)) throw new SaleConflict("Select an available advance for the invoice customer.");
        if (!advance && adjustmentsPaise.salesOrder) throw new SaleConflict("Use SalesORD (F5) to link the order advance.");
        if (advance && adjustmentsPaise.salesOrder && adjustmentsPaise.salesOrder !== advance.amountPaise) throw new SaleConflict("The order advance does not match the saved balance.");
        const amounts = { ...adjustmentsPaise, salesOrder: advance?.amountPaise ?? 0 };
        const savedAdjustments = Object.fromEntries(adjustmentKeys.filter((key) => amounts[key]).map((key) => [key, amounts[key]]));
        const hasAdjustments = Object.keys(savedAdjustments).length > 0;
        const existing = getSale(saleId);
        if (existing) {
          const trade = JSON.parse(findTrade.get(saleId)?.snapshot ?? "null");
          if (existing.reversal) throw new SaleConflict("This sale has already been reversed.");
          if (!existing.lines || existing.postedBy !== username || (quote && quote !== (trade?.quote ?? quoteHash(existing.lines))) ||
              postingRequest !==
                (trade?.request ?? JSON.stringify({ exchange: [], originalSaleId: "", returnBarcodes: [], customerId })) ||
              JSON.stringify(existing.payment?.breakup ?? normalizePayment()) !== JSON.stringify(breakup) ||
              existing.discountPaise !== discountPaise || (existing.couponPaise ?? 0) !== couponPaise ||
              (existing.roundOffPaise ?? 0) !== roundOffPaise || JSON.stringify(existing.header) !== JSON.stringify(header) ||
              JSON.stringify(existing.adjustmentsPaise ?? {}) !== JSON.stringify(savedAdjustments) ||
              (existing.orderAdvance?.id ?? "") !== orderAdvanceId ||
              (!returnTags.size && (existing.customer?.id ?? "") !== customerId) ||
              existing.barcodes.length !== tags.size || existing.barcodes.some((barcode) => !tags.has(barcode))) {
            throw new SaleConflict("Sale ID already belongs to a different posting.");
          }
          return existing;
        }
        if (advance && activeRedemption.get(advance.id)) throw new SaleConflict("This order advance has already been redeemed.");
        const snapshot = tradePreview(tags, exchange, originalSaleId, returnTags, pricingEdits);
        if (quote && quote !== snapshot.quote) throw new SaleConflict("Invoice details changed. Preview the sale again.");
        const { lines, exchangeLines, returnLines } = snapshot;
        const grossSalePaise = lines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
        if (discountPaise + couponPaise > grossSalePaise) throw new TypeError("Discount and coupon exceed the sales total.");
        const returnSource = snapshot.originalSaleId;
        let customer = returnSource ? getSale(returnSource).customer : null;
        if (returnSource && customerId && customerId !== customer?.id) throw new SaleConflict("Use the customer from the original invoice.");
        if (!returnSource && customerId) {
          const master = db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get();
          const record = JSON.parse(master?.data ?? "{}").parties?.find((party) =>
            party.type === "Customer" && (party.customerCode || party.id) === customerId);
          if (!record) throw new SaleConflict("Refresh and select a current shared customer.");
          customer = { id: customerId, name: String(record.name || ""), phone: String(record.phone || record.mobile || ""),
            address: String(record.address || "") };
        }
        // Reuse the existing flat-discount and payment formula in integer paise.
        const financials = billFinancials({ sections: { sales: [{ amount: snapshot.totalPaise }], exchange: [], return: [] },
          adjustments: { coupon: couponPaise, salesOrder: savedAdjustments.salesOrder },
          totals: { ...savedAdjustments, flatDiscount: discountPaise, billAmountRoundOff: roundOffPaise }, paymentBreakup: breakup });
        const totalPaise = financials.invoiceTotal;
        if (advance && (!lines.length || totalPaise < 0)) throw new SaleConflict("The advance exceeds the eligible invoice total.");
        if (!Number.isSafeInteger(totalPaise) || !Number.isSafeInteger(financials.balance)) throw new TypeError("Invoice total exceeds the supported range.");
        const postedAt = new Date().toISOString();
        insertSale.run(saleId, Math.max(totalPaise, 0), postedAt);
        if (advance) db.prepare("INSERT INTO invoice_order_redemptions VALUES (?, ?)").run(saleId, advance.id);
        insertPoster.run(saleId, username);
        insertInvoice.run(saleId, JSON.stringify(lines));
        insertTerms.run(saleId, discountPaise, JSON.stringify(customer));
        if (notes || paymentMode !== "Cash") saveToolbarDetails.run(saleId, notes, paymentMode, "");
        insertPayment.run(saleId, JSON.stringify({
          breakup,
          receivedPaise: financials.cashReceived,
          balancePaise: financials.balance,
          refundPaise: financials.refundAmount,
          label: financials.paymentLabel
        }));
        for (const barcode of tags) insertSaleTag.run(saleId, barcode);
        if (exchangeLines.length) {
          persistStockIntake({ id: `EX-${saleId}`, kind: "receipt", reference: `Exchange ${saleId}`,
            postedBy: username, tags: exchangeLines.map((line, index) => ({
              barcode: `EX-${saleId}-${index + 1}`, itemName: line.itemName, qty: line.qty,
              grossUnits: Math.round(line.gross * 10000), stoneUnits: Math.round(line.stone * 10000),
              ratePaise: Math.round(line.rate * 100)
            })) });
          for (const [index, line] of exchangeLines.entries()) line.barcode = `EX-${saleId}-${index + 1}`.toUpperCase();
        }
        for (const barcode of returnTags) {
          claimReturn.run(returnSource, barcode, saleId);
          releaseReturnedTag.run(barcode, returnSource);
        }
        if (exchangeLines.length || returnLines.length || header || couponPaise || roundOffPaise || hasAdjustments || Object.keys(pricingEdits).length) insertTrade.run(saleId, JSON.stringify({
          totalPaise, exchangeLines, returnLines, originalSaleId: returnSource, quote: snapshot.quote, header,
          couponPaise, roundOffPaise, ...(hasAdjustments && { adjustmentsPaise: savedAdjustments }), request: postingRequest
        }));
        journal.postDocumentJournalInTransaction({ kind: "sale", id: saleId, reference: saleId, postedBy: username, postedAt,
          label: lines.length ? "Sales Invoice" : "Sales Return",
          entries: saleLedgerEntries({ lines, returnLines, exchangeLines, customer, discountPaise: discountPaise + couponPaise,
            roundOffPaise, totalPaise, adjustmentsPaise: savedAdjustments, breakup }) });
        return getSale(saleId);
      });
    },
    replaceSale(id, request, { actor, admin }) {
      return transaction(() => {
        const original = getSale(id);
        if (!original?.lines?.length) return null;
        if ((!admin && original.postedBy !== actor) || id === request.id) throw new SaleConflict("This invoice cannot be edited by this counter.");
        const reason = `Replaced by invoice revision ${request.id}`;
        const previousReplacement = getSale(request.id);
        if (original.reversal) {
          if (original.supersededBy !== request.id || original.reversal.reversedBy !== actor || !previousReplacement) {
            throw new SaleConflict("This invoice has changed. Reopen the current invoice before editing.");
          }
        } else {
          if (previousReplacement) throw new SaleConflict("The revision ID already belongs to another invoice.");
          this.reverseSale({ id, reversedBy: actor, reason });
        }
        const replacement = this.postSale({ ...request, postedBy: actor });
        if (!original.reversal) {
          insertReplacement.run(id, replacement.id);
          utilityAudit(actor, "Sales invoice revised", replacement.id);
        }
        return replacement;
      });
    },
    reverseSale({ id, reversedBy, reason }) {
      const saleId = requiredText(id, "Sale ID");
      const username = requiredText(reversedBy, "Staff username");
      const explanation = requiredText(reason, "Reversal reason");
      return transaction(() => {
        const sale = getSale(saleId);
        if (journal.hasActiveAllocation(saleId, true)) throw new SaleConflict("Reverse the bill-wise collection before reversing this sale.");
        if (!sale?.lines) return null;
        if (sale.reversal) {
          if (sale.reversal.reversedBy !== username || sale.reversal.reason !== explanation) {
            throw new SaleConflict("This sale has already been reversed.");
          }
          return sale;
        }
        if (sale.returnedBarcodes?.length) throw new SaleConflict("Reverse linked customer returns before reversing this invoice.");
        if (sale.exchangeLines?.length) reverseIntakeStock(getStockIntake(`EX-${saleId}`), explanation, username);
        for (const line of sale.returnLines ?? []) {
          if (!findTag.get(line.barcode)?.available || findLocation.get(line.barcode)) throw new SaleConflict(`Barcode ${line.barcode} has a later stock movement.`);
          insertSaleTag.run(sale.originalSaleId, line.barcode);
        }
        if (sale.returnLines?.length) releaseReturnClaims.run(saleId);
        const reversedAt = new Date().toISOString();
        insertReversal.run(saleId, username, explanation, reversedAt);
        journal.reverseDocumentJournalInTransaction("sale", saleId, { reason: explanation, reversedBy: username, reversedAt });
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
