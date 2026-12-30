import { createHash } from "node:crypto";
import { normalizeSampleLineValues, normalizePolishingLineValues, normalizePolishingStoneLineValues,
  dmdMoneySum, normalizeSmithWorkLineValues, calculateSmithWorkFinancials, workflowRound,
  normalizeCashWeightSmithLineValues, calculateCashWeightSmithFinancials, normalizeJewellerWorkLineValues,
  calculateJewellerWorkFinancials } from "../src/shared/invoice-calculations.js";
import { cashDocumentDate, validJournalDate } from "./journal-store.mjs";

export class WorkOrderConflict extends Error {}

const isWeightSettlement = (screen) => ["cash-weight-smith", "cash-weight-jeweller"].includes(screen);

export function installWorkOrders(db, transaction, journal) {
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
    CREATE TABLE IF NOT EXISTS pilot_work_screen_reversals (
      document_id TEXT PRIMARY KEY REFERENCES pilot_work_screen_documents(id), reversal TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_work_reversed_movements (
      document_id TEXT NOT NULL REFERENCES pilot_work_screen_reversals(document_id),
      barcode TEXT NOT NULL, original TEXT NOT NULL, PRIMARY KEY (document_id, barcode)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS pilot_work_reversed_barcode ON pilot_work_reversed_movements(barcode);
    CREATE TABLE IF NOT EXISTS pilot_smith_work_orders (
      order_id TEXT PRIMARY KEY REFERENCES pilot_work_orders(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_jeweller_work_orders (
      order_id TEXT PRIMARY KEY REFERENCES pilot_work_orders(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_refinery_work_orders (
      order_id TEXT PRIMARY KEY REFERENCES pilot_work_orders(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_melting_work_orders (
      order_id TEXT PRIMARY KEY REFERENCES pilot_work_orders(id)
    ) STRICT;
  `);
  const family = `CASE WHEN s.order_id IS NOT NULL THEN 'smith' WHEN jw.order_id IS NOT NULL THEN 'jeweller'
    WHEN rf.order_id IS NOT NULL THEN 'refinery' WHEN m.order_id IS NOT NULL THEN 'melting' ELSE o.kind END`;
  const order = db.prepare(`SELECT o.id, ${family} AS kind,
    o.party, o.posted_by AS postedBy, o.posted_at AS postedAt FROM pilot_work_orders o
    LEFT JOIN pilot_smith_work_orders s ON s.order_id = o.id
    LEFT JOIN pilot_jeweller_work_orders jw ON jw.order_id = o.id
    LEFT JOIN pilot_refinery_work_orders rf ON rf.order_id = o.id
    LEFT JOIN pilot_melting_work_orders m ON m.order_id = o.id WHERE o.id = ?`);
  const registerSmith = db.prepare("INSERT INTO pilot_smith_work_orders VALUES (?)");
  const registerJeweller = db.prepare("INSERT INTO pilot_jeweller_work_orders VALUES (?)");
  const registerRefinery = db.prepare("INSERT INTO pilot_refinery_work_orders VALUES (?)");
  const registerMelting = db.prepare("INSERT INTO pilot_melting_work_orders VALUES (?)");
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
  const screenRows = db.prepare("SELECT snapshot FROM pilot_work_screen_documents WHERE screen = ? ORDER BY rowid DESC LIMIT ?");
  const activeSmithRows = db.prepare(`SELECT d.snapshot FROM pilot_work_screen_documents d
    LEFT JOIN pilot_work_screen_reversals r ON r.document_id = d.id
    WHERE d.screen = ? AND r.document_id IS NULL ORDER BY d.rowid`);
  const screenNumber = db.prepare("SELECT entry_no AS entryNo FROM pilot_work_screen_documents WHERE screen = ?");
  const saveScreen = db.prepare("INSERT INTO pilot_work_screen_documents VALUES (?, ?, ?, ?, ?)");
  const reversalRow = db.prepare("SELECT reversal FROM pilot_work_screen_reversals WHERE document_id = ?");
  const saveReversal = db.prepare("INSERT INTO pilot_work_screen_reversals VALUES (?, ?)");
  const saveReversedMovement = db.prepare("INSERT INTO pilot_work_reversed_movements VALUES (?, ?, ?)");
  const reversedMovements = db.prepare(`SELECT m.original, r.reversal, m.document_id AS documentId
    FROM pilot_work_reversed_movements m JOIN pilot_work_screen_reversals r USING (document_id) WHERE m.barcode = ?`);
  const releaseIssue = db.prepare("DELETE FROM pilot_work_tags WHERE order_id = ? AND return_id IS NULL");
  const reopenTag = db.prepare("UPDATE pilot_work_tags SET return_id = NULL WHERE order_id = ? AND barcode = ? AND return_id = ?");
  const laterIssue = db.prepare(`SELECT 1 FROM pilot_work_tags t JOIN pilot_work_orders o ON o.id = t.order_id
    WHERE t.barcode = ? AND o.rowid > (SELECT rowid FROM pilot_work_orders WHERE id = ?)`);
  const screenReversal = (id) => JSON.parse(reversalRow.get(id)?.reversal ?? "null");
  const screenReturnId = (id, orderId) =>
    "screen-" + createHash("sha256").update(JSON.stringify([id, orderId])).digest("hex").slice(0, 48);
  const pending = db.prepare(`SELECT t.barcode, t.order_id AS orderId, o.party, t.gross_units AS grossUnits,
    t.stone_units AS stoneUnits, d.snapshot FROM pilot_work_tags t JOIN pilot_work_orders o ON o.id = t.order_id
    LEFT JOIN pilot_smith_work_orders s ON s.order_id = o.id
    LEFT JOIN pilot_jeweller_work_orders jw ON jw.order_id = o.id
    LEFT JOIN pilot_refinery_work_orders rf ON rf.order_id = o.id
    LEFT JOIN pilot_melting_work_orders m ON m.order_id = o.id
    LEFT JOIN pilot_work_screen_documents d ON d.id = o.id
    WHERE t.return_id IS NULL AND (${family}) = ? ORDER BY t.barcode`);
  const nextScreenNumber = (screen) => {
    const prefix = { "sample-issue": "SI", "sample-return": "SR", "polishing-work": "PL", "smith-work": "NR",
      "cash-weight-smith": "CF", "cash-weight-jeweller": "CF", "jeweller-work": "AR" }[screen];
    const max = screenNumber.all(screen).reduce((n, { entryNo }) =>
      /^\d{1,12}$/.test(entryNo.slice(2)) && entryNo.startsWith(prefix) ? Math.max(n, Number(entryNo.slice(2))) : n, screen === "smith-work" ? 5 : 0);
    return prefix + String(max + 1).padStart(5, "0");
  };
  const masters = () => JSON.parse(db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get()?.data || "{}");
  const smithCode = (party) => party.customerCode || party.id;
  const smithRecords = (screen) => activeSmithRows.all(screen).map(({ snapshot }) => JSON.parse(snapshot));
  function partyOpening(party, through = "9999-12-31", jeweller = false) {
    let opening = Number(party.openingWeight || 0);
    const codeField = jeweller ? "jewellerCode" : "smithCode";
    const weightField = jeweller ? "jwWeight" : "smWeight";
    for (const prior of smithRecords(jeweller ? "jeweller-work" : "smith-work")) {
      if (prior.header[codeField] === smithCode(party) && cashDocumentDate(prior.header.date) <= through) {
        for (const line of prior.lines) opening += line[weightField] * (line.mode === "OUT" ? 1 : -1);
      }
    }
    for (const prior of smithRecords(jeweller ? "cash-weight-jeweller" : "cash-weight-smith")) {
      if (prior.header.partyCode === smithCode(party) && cashDocumentDate(prior.header.date) <= through) {
        const weight = workflowRound(prior.lines.reduce((sum, line) => sum + line.netWeight, 0));
        opening += weight * (prior.header.mode === "Receipt" ? 1 : -1);
      }
    }
    return workflowRound(opening);
  }
  function postCashWeight(screen, { id, header, lines, postedBy }, request) {
    const jeweller = screen === "cash-weight-jeweller";
    const partyType = jeweller ? "Jeweller" : "Smith";
    const clean = {};
    for (const key of ["entryNo", "refNo", "date", "time", "mode", "partyCode", "partyName", "preparedBy", "cashBankCode", "cashBank", "remarks"]) {
      const value = header[key] ?? "";
      if (typeof value !== "string" || value.length > 500) throw new TypeError("Invalid weight settlement details.");
      clean[key] = value.trim();
    }
    const date = cashDocumentDate(clean.date);
    if (!validJournalDate(date) || !["Receipt", "Payment"].includes(clean.mode)) throw new TypeError("Enter a valid date and choose Receipt or Payment.");
    const master = masters();
    const party = (master.parties || []).find((row) => row.type === partyType &&
      (clean.partyCode ? smithCode(row) === clean.partyCode : row.name === clean.partyName));
    if (!party || (clean.partyName && party.name !== clean.partyName)) throw new WorkOrderConflict(`Select a shared ${partyType}.`);
    const accounts = (master.accountMasters || []).filter((row) => /bank|cash/i.test(`${row.subSchedule} ${row.accountName}`));
    const account = accounts.find((row) => row.accountName === clean.cashBank);
    if (!account && (accounts.length || !["Cash in Hand", "Canara Bank Edakkara", "Scheme Cash"].includes(clean.cashBank))) {
      throw new WorkOrderConflict("Select an available cash or bank account.");
    }
    const prepared = lines.map((line, index) => {
      const { amount, rate, touch, convert } = line || {};
      if ([amount, rate, touch, convert].some((v) => !Number.isFinite(v) || v < 0 || v > 1000000000) ||
          !amount || !rate || !convert || touch > 100) throw new TypeError("Enter a positive amount, rate and conversion with valid touch.");
      const normalized = normalizeCashWeightSmithLineValues({ id: `${id}-${index + 1}`, amount, rate, touch, convert });
      if (!Number.isFinite(normalized.netWeight)) throw new TypeError("Invalid settlement weight.");
      return normalized;
    });
    const entryNo = clean.entryNo || nextScreenNumber(screen);
    if (screenNumber.all(screen).some((row) => row.entryNo === entryNo)) throw new WorkOrderConflict("Entry number already exists.");
    const financials = calculateCashWeightSmithFinancials({ ...clean, lines: prepared }, partyOpening(party, date, jeweller));
    const postedAt = new Date().toISOString();
    const journalId = journal.postWeightSettlementInTransaction({ id, date, postedBy, postedAt, amount: financials.amount,
      account: clean.cashBank, partyCode: smithCode(party), receipt: clean.mode === "Receipt", jeweller });
    const saved = { id, kind: screen, header: { ...clean, entryNo, partyCode: smithCode(party), partyName: party.name,
      partyType, cashBankCode: account?.accountId || clean.cashBankCode, onAccount: header.onAccount === true },
    lines: prepared, stones: [], orderIds: [], financials, journalId, postedBy, postedAt, amount: financials.amount };
    saveScreen.run(id, saved.kind, entryNo, request, JSON.stringify(saved));
    return store.getWorkScreen(saved.kind, id);
  }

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
    const reversal = screenReversal(id);
    return { ...document, tags, reconciliation, ...(reversal && { reversal }) };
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
        insertOrder.run(id, ["smith", "jeweller", "refinery", "melting"].includes(kind) ? "sample" : kind, party, postedBy, new Date().toISOString());
        if (kind === "smith") registerSmith.run(id);
        if (kind === "jeweller") registerJeweller.run(id);
        if (kind === "refinery") registerRefinery.run(id);
        if (kind === "melting") registerMelting.run(id);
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
    listWorkScreens: (screen, limit = 100) => screenRows.all(screen, limit).map(({ snapshot }) => {
      const saved = JSON.parse(snapshot);
      return { ...saved, reversal: screenReversal(saved.id) };
    }),
    getWorkScreen(screen, id) {
      const row = screenRow.get(id);
      const saved = row && JSON.parse(row.snapshot);
      if (!saved || saved.kind !== screen) return null;
      const reversal = screenReversal(id);
      if (isWeightSettlement(screen)) {
        const party = (masters().parties || []).find((row) => row.type === saved.header.partyType && smithCode(row) === saved.header.partyCode);
        return { ...saved, reversal, currentWeight: partyOpening(party || { id: saved.header.partyCode }, undefined, screen === "cash-weight-jeweller") };
      }
      return { ...saved, reversal, orders: saved.orderIds.map(getWorkOrder) };
    },
    reversedWorkHistory: (barcode) => reversedMovements.all(barcode).map(({ original, reversal, documentId }) => ({
      original: JSON.parse(original), reversal: JSON.parse(reversal), documentId
    })),
    reverseWorkScreen(screen, id, { reason, reversedBy }, hasLaterStockMovement) {
      return transaction(() => {
        const saved = store.getWorkScreen(screen, id);
        if (!saved) return null;
        if (saved.reversal) {
          if (saved.reversal.reason !== reason || saved.reversal.reversedBy !== reversedBy) {
            throw new WorkOrderConflict("This work document has already been reversed.");
          }
          return saved;
        }
        if (isWeightSettlement(screen)) {
          const reversal = { reason, reversedBy, reversedAt: new Date().toISOString() };
          journal.reverseWeightSettlementInTransaction(id, saved.journalId, reversal, screen === "cash-weight-jeweller");
          saveReversal.run(id, JSON.stringify(reversal));
          return store.getWorkScreen(screen, id);
        }
        const work = saved.orders.flatMap((order) => {
          const issue = order.id === id;
          return order.tags.filter((tag) => issue || tag.returnId === screenReturnId(id, order.id))
            .map((tag) => ({ order, tag, issue }));
        });
        if (work.length !== saved.lines.length) throw new WorkOrderConflict("The work document no longer matches its stock movements.");
        for (const { order, tag, issue } of work) {
          if (issue && tag.returnId) throw new WorkOrderConflict("Reverse the work returns before reversing this issue.");
          if (!issue) {
            const current = available.get(tag.barcode);
            if (!current || current.grossUnits !== tag.grossUnits || current.stoneUnits !== tag.stoneUnits ||
                laterIssue.get(tag.barcode, order.id) || hasLaterStockMovement(tag.barcode, tag.returnedAt)) {
              throw new WorkOrderConflict(`Reverse later stock movements for ${tag.barcode} first.`);
            }
          }
        }
        const reversal = { reason, reversedBy, reversedAt: new Date().toISOString() };
        saveReversal.run(id, JSON.stringify(reversal));
        for (const { order, tag, issue } of work) {
          const original = { kind: issue ? "work-issue" : "work-return", id: issue ? order.id : tag.returnId,
            at: issue ? order.postedAt : tag.returnedAt, by: issue ? order.postedBy : tag.returnedBy,
            grossUnits: tag.grossUnits, stoneUnits: tag.stoneUnits };
          saveReversedMovement.run(id, tag.barcode, JSON.stringify(original));
          if (!issue) reopenTag.run(order.id, tag.barcode, tag.returnId);
        }
        if (work.some(({ issue }) => issue)) releaseIssue.run(id);
        return store.getWorkScreen(screen, id);
      });
    },
    nextScreenNumber,
    activeSmithRecords: () => smithRecords("smith-work"),
    activeSmithCashRecords: () => smithRecords("cash-weight-smith"),
    activeJewellerRecords: () => smithRecords("jeweller-work"),
    activeJewellerCashRecords: () => smithRecords("cash-weight-jeweller"),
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
        if (isWeightSettlement(screen)) return postCashWeight(screen, { id, header, lines, postedBy }, request);
        const polishing = screen === "polishing-work";
        const smith = screen === "smith-work";
        const jeweller = screen === "jeweller-work";
        const byLine = smith || jeweller;
        const kind = jeweller ? "jeweller" : smith ? "smith" : polishing ? "polishing" : "sample";
        const movement = byLine ? "Mixed" : polishing ? header.movement : screen === "sample-return" ? "Return" : "Issue";
        if (!byLine && !["Issue", "Return"].includes(movement)) throw new TypeError("Choose Issue or Return.");
        const clean = {};
        for (const key of ["entryNo", "refNo", "date", "time", "remarks", "jewellerName", "jewellerCode",
          "preparedBy", "sampleCode", "partyName", "smithCode", "smithName", "paymentMode", "transType"]) {
          const value = header[key] ?? "";
          if (typeof value !== "string" || value.length > 500) throw new TypeError("Invalid work order header.");
          clean[key] = value.trim();
        }
        const [codeKey, nameKey, partyType] = jeweller ? ["jewellerCode", "jewellerName", "Jeweller"] :
          ["smithCode", "smithName", "Smith"];
        const workParty = byLine && (masters().parties || []).find((item) => item.type === partyType &&
          (clean[codeKey] ? (item.customerCode || item.id) === clean[codeKey] : item.name === clean[nameKey]));
        if (byLine && (!workParty || (clean[nameKey] && clean[nameKey] !== workParty.name))) {
          throw new WorkOrderConflict(`Select a shared ${partyType}.`);
        }
        if (byLine) {
          clean[codeKey] = workParty.customerCode || workParty.id;
          clean[nameKey] = workParty.name;
        }
        const party = byLine ? clean[codeKey] : (polishing ? (header.hasParty ? clean.partyName : "SHOP") : clean.jewellerName).toUpperCase();
        if (!party || !clean.date) throw new TypeError("Enter a date and select the work order party.");
        const entryNo = clean.entryNo || nextScreenNumber(screen);
        if (screenNumber.all(screen).some((row) => row.entryNo === entryNo)) throw new WorkOrderConflict("Entry number already exists.");
        const pendingTags = new Map((byLine || movement === "Return" ? store.pendingWorkTags(kind) : []).map((tag) => [tag.barcode, tag]));
        const groups = new Map();
        const barcodes = new Set();
        const issues = [];
        const cleanLines = lines.map((line, index) => {
          const barcode = typeof line?.barcode === "string" ? line.barcode.trim().toUpperCase() : "";
          if (!barcode || barcode.length > 100 || barcodes.has(barcode)) throw new TypeError("Enter distinct work order barcodes.");
          barcodes.add(barcode);
          if (byLine && !["IN", "OUT"].includes(line.mode)) throw new TypeError("Choose IN or OUT for each work order line.");
          const returning = byLine ? line.mode === "IN" : movement === "Return";
          const source = returning ? pendingTags.get(barcode) : available.get(barcode);
          if (!source || (returning && source.party.toUpperCase() !== party.toUpperCase())) {
            throw new WorkOrderConflict(`Barcode ${barcode} is unavailable for this work order and party.`);
          }
          if (line.qty !== 1 || line.gross !== source.grossUnits / 10000 || line.stone !== source.stoneUnits / 10000) {
            throw new WorkOrderConflict(`Use the complete stock quantity and weight for ${barcode}.`);
          }
          if (returning) {
            const tags = groups.get(source.orderId) || [];
            tags.push(barcode);
            groups.set(source.orderId, tags);
          } else issues.push(barcode);
          const { itemId = "", itemName = "", gross, stone, qty } = line;
          if ([itemId, itemName].some((value) => typeof value !== "string" || value.length > 200)) throw new TypeError("Invalid item description.");
          const values = { id: `${id}-${index + 1}`, barcode, itemId, itemName, gross, stone, qty };
          if (byLine) {
            const keys = ["touch", "wastage", "stoneCharge", "mcGram", "hmc", "rate", "mudLess"];
            if (jeweller) keys.push("vaPercent");
            for (const key of keys) {
              const value = line[key] ?? 0;
              if (!Number.isFinite(value) || value < 0 || value > (["touch", "wastage", "vaPercent"].includes(key) ? 100 : 1000000000)) {
                throw new TypeError("Invalid work order weight, charge or rate.");
              }
              values[key] = value;
            }
            if (stone + values.mudLess > gross + 0.000001) throw new TypeError("Deductions exceed gross weight.");
            if (jeweller) {
              for (const key of ["iCode", "barSlno", "gType", "iType", "description"]) {
                const value = line[key] ?? "";
                if (typeof value !== "string" || value.length > 200) throw new TypeError("Invalid Jeweller item details.");
                values[key] = value;
              }
              return normalizeJewellerWorkLineValues({ ...values, mode: line.mode });
            }
            return normalizeSmithWorkLineValues({ ...values, mode: line.mode });
          }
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
        const orderIds = issues.length ? [store.issueWorkOrder({ id, kind, party, barcodes: issues, postedBy }, inline).id] : [];
        orderIds.push(...[...groups].map(([orderId, codes]) => {
            const returnId = screenReturnId(id, orderId);
            return store.returnWorkOrderTags({ id: returnId, orderId, barcodes: codes, postedBy }, inline).id;
          }));
        let financials;
        if (byLine) {
          for (const key of ["gstPct", "addition", "discount", "cashPayment"]) {
            const value = header[key] ?? 0;
            if (!Number.isFinite(value) || value < 0 || value > (key === "gstPct" ? 100 : 1000000000)) throw new TypeError("Invalid work order total adjustment.");
            clean[key] = value;
          }
          for (const key of ["taxable", "skipStone", "itemTouch", "postOnlyMc"]) clean[key] = header[key] === true;
          if (jeweller) {
            for (const key of ["jewellerChecked", "exportEnabled", "autoBarcode", "ledgerPost"]) clean[key] = header[key] === true;
            financials = calculateJewellerWorkFinancials({ ...clean, lines: cleanLines }, partyOpening(workParty, cashDocumentDate(clean.date), true));
          } else {
            financials = calculateSmithWorkFinancials({ ...clean, lines: cleanLines }, partyOpening(workParty, cashDocumentDate(clean.date)));
          }
          if (clean.discount > dmdMoneySum([financials.totalAmt ?? financials.totalAmount, clean.addition])) {
            throw new TypeError("Discount exceeds the amount plus additions.");
          }
        }
        const saved = { id, kind: screen, header: { ...clean, movement, entryNo, hasParty: header.hasParty === true,
          selectJeweller: header.selectJeweller === true, showRate: header.showRate === true },
        lines: cleanLines, stones: cleanStones, orderIds, postedBy, postedAt: new Date().toISOString(),
        financials, amount: financials?.netTotal ?? dmdMoneySum((polishing ? cleanStones : cleanLines).map((line) => polishing ? line.amount : line.total)) };
        saveScreen.run(id, screen, entryNo, request, JSON.stringify(saved));
        return store.getWorkScreen(screen, id);
      });
    }
  };
  return store;
}
