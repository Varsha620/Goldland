import { calculateBillLine, calculatePurchaseFinancials, calculateDirectPurchaseLine, directPurchaseFinancials } from "../src/shared/invoice-calculations.js";
import { purchaseLedgerEntries } from "./invoice-ledger.mjs";

const editNumbers = ["wastage", "stoneCharge", "va", "mcGram", "mc", "other", "price", "pmcGram", "vaLimit", "pmc", "purchaseVa", "itemWastage"];
const editText = ["description", "bisUid", "smith", "barSlno", "model", "size"];

export function installStockDocuments(db, transaction, { Conflict, findTag, findLocation, updateWeights,
  findPurchase, findItemDetails, latestCorrection, findIntakeTag, findPricing, journal }) {
  const docs = db.prepare("SELECT request, snapshot, reversal FROM pilot_stock_documents WHERE id = ?");
  const list = db.prepare("SELECT id FROM pilot_stock_documents WHERE json_extract(snapshot, '$.kind') = ? ORDER BY rowid DESC LIMIT ?");
  const insert = db.prepare("INSERT INTO pilot_stock_documents(id,kind,request,snapshot) VALUES (?,?,?,?)");
  const link = db.prepare("INSERT INTO pilot_stock_document_tags VALUES (?,?)");
  const hold = db.prepare("INSERT INTO pilot_stock_holds VALUES (?,?)");
  const release = db.prepare("DELETE FROM pilot_stock_holds WHERE barcode = ? AND document_id = ?");
  const held = db.prepare("SELECT document_id AS id FROM pilot_stock_holds WHERE barcode = ?");
  const reverse = db.prepare("UPDATE pilot_stock_documents SET reversal = ? WHERE id = ?");
  const source = db.prepare("SELECT intake_id AS id FROM stock_intake_tags WHERE barcode = ?");
  const setLocation = db.prepare("INSERT INTO pilot_stock_locations VALUES (?, ?) ON CONFLICT(barcode) DO UPDATE SET location=excluded.location");
  const clearLocation = db.prepare("DELETE FROM pilot_stock_locations WHERE barcode = ?");
  const locationOf = (barcode) => findLocation.get(barcode)?.location ?? "Main Stock";
  function move(barcode, location) {
    if (location === "Main Stock") clearLocation.run(barcode);
    else setLocation.run(barcode, location);
  }
  const latest = db.prepare(`SELECT d.id FROM pilot_stock_document_tags t JOIN pilot_stock_documents d ON d.id = t.document_id
    WHERE barcode = ? AND reversal IS NULL ORDER BY d.rowid DESC LIMIT 1`);
  const linked = db.prepare(`SELECT d.id FROM pilot_stock_document_tags t JOIN pilot_stock_documents d ON d.id = t.document_id
    WHERE barcode = ? ORDER BY d.rowid`);
  const latestEdit = db.prepare(`SELECT d.snapshot FROM pilot_stock_document_tags t JOIN pilot_stock_documents d ON d.id = t.document_id
    WHERE barcode = ? AND reversal IS NULL AND json_extract(snapshot, '$.kind') = 'barcode-edit'
    ORDER BY d.rowid DESC LIMIT 1`);

  function editDetails(barcode) {
    return JSON.parse(latestEdit.get(barcode)?.snapshot ?? "null")?.lines[0].details;
  }

  function getBarcodeEdit(barcode) {
    const tag = findTag.get(barcode);
    if (!tag) return null;
    const receipt = JSON.parse(findIntakeTag.get(barcode)?.tag_data ?? "null")?.details ?? {};
    const pricing = findPricing.get(barcode);
    const details = {
      ...Object.fromEntries(editNumbers.map((key) => [key, Number(receipt[key] || 0)])),
      ...Object.fromEntries(editText.map((key) => [key, String(receipt[key] || "")])),
      stoneCharge: pricing ? pricing.stoneChargePaise / 100 : 0,
      va: pricing ? pricing.vaBasisPoints / 100 : 0, itemType: receipt.itemType || "Ormt",
      stoneMode: receipt.stoneMode || "Amt", ...editDetails(barcode)
    };
    return { ...details, barcode, itemName: findItemDetails.get(barcode)?.itemName || barcode,
      itemId: receipt.itemId || "", qty: tag.qty, gross: tag.grossUnits / 10000, stone: tag.stoneUnits / 10000,
      revision: latest.get(barcode)?.id ?? "", correction: latestCorrection(barcode)?.id ?? "",
      available: Boolean(tag.available) && locationOf(barcode) === "Main Stock" };
  }

  function getDocument(id) {
    const row = docs.get(id);
    return row ? { ...JSON.parse(row.snapshot), reversal: JSON.parse(row.reversal ?? "null") } : null;
  }

  function requireAvailable(barcode) {
    const tag = findTag.get(barcode);
    if (!tag?.available) throw new Conflict(`Barcode ${barcode} is unavailable.`);
    return tag;
  }

  const toUnits = (value) => {
    if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(Math.round(value * 10000))) {
      throw new TypeError("Enter valid non-negative weights.");
    }
    return Math.round(value * 10000);
  };

  function adjustment(line, tag) {
    const { barcode, grossUnits, stoneUnits, qty } = tag;
    const { nosAdd, nosLess, grossAdd, grossLess, stoneAdd, stoneLess } = line;
    if (line.type !== "Barcode Only" || ![0, qty].includes(nosAdd) || ![0, qty].includes(nosLess)) {
      throw new TypeError("Use Barcode Only and whole quantities for shared tagged stock.");
    }
    if (toUnits(line.gross) !== grossUnits || toUnits(line.stone) !== stoneUnits || line.nos !== qty) {
      throw new Conflict(`Barcode ${barcode} changed. Look it up again.`);
    }
    const closingNos = qty + nosAdd - nosLess;
    const closingGross = grossUnits + toUnits(grossAdd) - toUnits(grossLess);
    const closingStone = stoneUnits + toUnits(stoneAdd) - toUnits(stoneLess);
    if (![0, qty].includes(closingNos) || !Number.isSafeInteger(closingGross) || !Number.isSafeInteger(closingStone) ||
        closingStone < 0 || closingStone > closingGross || (closingNos ? closingGross <= 0 : closingGross !== 0) ||
        (closingNos === qty && grossUnits === closingGross && stoneUnits === closingStone)) {
      throw new TypeError("Enter changed, valid tagged balances. A removed tag must close at zero quantity and weight.");
    }
    return {
      barcode, type: line.type, nos: qty, gross: grossUnits / 10000, stone: stoneUnits / 10000,
      net: (grossUnits - stoneUnits) / 10000, nosAdd, nosLess, grossAdd, grossLess, stoneAdd, stoneLess,
      closingNos, closingGross: closingGross / 10000, closingStone: closingStone / 10000,
      closingNet: (closingGross - closingStone) / 10000
    };
  }

  function purchaseReturn(line, tag, supplierId, kind) {
    const purchaseId = source.get(tag.barcode)?.id;
    const purchase = purchaseId && findPurchase(purchaseId);
    if (!purchase || purchase.supplierId !== supplierId) {
      throw new Conflict(`Barcode ${tag.barcode} was not received on a shared purchase from this supplier.`);
    }
    if ((kind === "direct-purchase-return") !== (purchase.kind === "direct")) {
      throw new Conflict("Use the return screen for the original type of purchase.");
    }
    if (line.qty !== tag.qty || toUnits(line.gross) !== tag.grossUnits || toUnits(line.stone) !== tag.stoneUnits) {
      throw new Conflict(`Return the whole available tag ${tag.barcode} at its current gross and stone weights.`);
    }
    const original = purchase.lines.find((entry) => entry.barcode === tag.barcode);
    if (kind === "direct-purchase-return") {
      const fields = ["rate", "stoneCharge", "mcPerGm", "totalMc", "taxPct", "cessPct"];
      if (fields.some((key) => !Number.isFinite(line[key]) || line[key] < 0)) throw new TypeError("Invalid direct return amounts.");
      return { ...calculateDirectPurchaseLine({
        ...Object.fromEntries(fields.map((key) => [key, line[key]])),
        barcode: tag.barcode, itemName: original.itemName, itemId: original.itemId, qty: tag.qty,
        gross: tag.grossUnits / 10000, stone: tag.stoneUnits / 10000, _editedField: line._editedField
      }), purchaseId, closingNos: 0, closingGross: 0, closingStone: 0, closingNet: 0 };
    }
    const fields = ["mudLess", "lessPct", "lessWeight", "touchPct", "touchLess", "stoneCharge", "rate"];
    if (fields.some((key) => !Number.isFinite(line[key]) || line[key] < 0)) throw new TypeError("Invalid return amounts.");
    return {
      ...calculateBillLine({
        ...Object.fromEntries(fields.map((key) => [key, line[key]])),
        barcode: tag.barcode, item: ["OG", "GLD", "DMD", "SLV"].includes(line.item) ? line.item : "",
        itemName: original.itemName, itemId: original.itemId, qty: tag.qty,
        gross: tag.grossUnits / 10000, stone: tag.stoneUnits / 10000, taxPct: 0
      }, "purchase"),
      purchaseId, closingNos: 0, closingGross: 0, closingStone: 0, closingNet: 0
    };
  }

  function postStockDocument(kind, { id, header, lines, postedBy }) {
    return transaction(() => {
      const request = JSON.stringify({ kind, header, lines, postedBy });
      const existing = docs.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("Document ID already belongs to a different posting.");
        return getDocument(id);
      }
      const isReturn = ["purchase-return", "direct-purchase-return"].includes(kind);
      const supplier = isReturn && JSON.parse(db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get()?.data ?? "{}").parties?.find((party) =>
        party.type === "Supplier" && (party.customerCode || party.id) === header.supplierId);
      if (isReturn && !supplier) throw new Conflict("Select a current shared supplier.");
      const postedLines = lines.map((line) => {
        const tag = requireAvailable(line.barcode.trim().toUpperCase());
        const location = locationOf(tag.barcode);
        if (kind === "item-transfer") {
          const destination = header.stockLocation.trim();
          if (line.qty !== tag.qty || toUnits(line.gross) !== tag.grossUnits || toUnits(line.stone) !== tag.stoneUnits) {
            throw new Conflict("Transfer the complete barcode quantity and weight.");
          }
          if (line.mode === "OUT" && (location !== "Main Stock" || !destination || destination === "Main Stock")) {
            throw new Conflict("Choose a receiving location for a tag in Main Stock.");
          }
          if (line.mode === "IN" && (location === "Main Stock" || (destination && destination !== location))) {
            throw new Conflict("Return location does not match the barcode location.");
          }
          if (!["IN", "OUT"].includes(line.mode)) throw new TypeError("Choose IN or OUT.");
          return { barcode: tag.barcode, itemName: findItemDetails.get(tag.barcode)?.itemName || tag.barcode,
            mode: line.mode, qty: tag.qty, gross: tag.grossUnits / 10000, stone: tag.stoneUnits / 10000,
            closingNos: tag.qty, closingGross: tag.grossUnits / 10000, closingStone: tag.stoneUnits / 10000,
            fromLocation: location, toLocation: line.mode === "IN" ? "Main Stock" : destination,
            correctionIdAtPost: latestCorrection(tag.barcode)?.id ?? null };
        }
        if (location !== "Main Stock") throw new Conflict("Return this barcode to Main Stock before posting.");
        if (kind === "barcode-edit") {
          const current = getBarcodeEdit(tag.barcode);
          if (line.revision !== current.revision || line.correction !== current.correction ||
              toUnits(line.expectedGross) !== tag.grossUnits || toUnits(line.expectedStone) !== tag.stoneUnits) {
            throw new Conflict("The barcode changed. Use Show to reload it before updating.");
          }
          const { details } = line;
          const gross = toUnits(line.gross);
          const stone = toUnits(line.stone);
          const fields = [...editNumbers, ...editText, "itemType", "stoneMode"];
          if (line.qty !== tag.qty) throw new TypeError("Keep the original number of pieces on the barcode.");
          if (!gross || stone > gross || !details || Object.keys(details).length !== fields.length ||
              !editNumbers.every((key) => Number.isFinite(details[key]) && details[key] >= 0 &&
                Number.isSafeInteger(Math.round(details[key] * 100))) ||
              !editText.every((key) => typeof details[key] === "string" && details[key].length <= 500) ||
              !["Ormt", "Nos", "Stone"].includes(details.itemType) || !["Amt", "/Grm"].includes(details.stoneMode)) {
            throw new TypeError("Enter valid barcode details and weights.");
          }
          const changed = fields.filter((key) => current[key] !== details[key]);
          if (gross !== tag.grossUnits) changed.push("gross");
          if (stone !== tag.stoneUnits) changed.push("stone");
          if (!changed.length) throw new TypeError("Change at least one barcode field before updating.");
          const useEditedMakingCharge = Boolean(current.useEditedMakingCharge || changed.includes("mc") || changed.includes("mcGram"));
          return { barcode: tag.barcode, qty: tag.qty, gross: current.gross, stone: current.stone, closingNos: tag.qty,
            closingGross: gross / 10000, closingStone: stone / 10000, details: { ...details, useEditedMakingCharge },
            changed, correctionIdAtPost: current.correction || null };
        }
        return isReturn ? purchaseReturn(line, tag, header.supplierId, kind) :
          { ...adjustment(line, tag), itemName: findItemDetails.get(tag.barcode)?.itemName || tag.barcode,
            correctionIdAtPost: latestCorrection(tag.barcode)?.id ?? null };
      });
      if (new Set(postedLines.map(({ barcode }) => barcode)).size !== postedLines.length) {
        throw new TypeError("Use one line per barcode.");
      }
      const document = { id, kind, header, lines: postedLines, postedBy, postedAt: new Date().toISOString(),
        ...(isReturn ? { supplier: supplier.name, address: supplier.address || "",
          phone: supplier.phone || supplier.mobile || "",
          financials: kind === "direct-purchase-return" ? directPurchaseFinancials({ ...header.amounts, lines: postedLines }) :
            calculatePurchaseFinancials(postedLines, {}) } : {}) };
      if (document.financials && Object.values(document.financials).some((value) => !Number.isFinite(value))) {
        throw new TypeError("Invalid purchase return totals.");
      }
      // A location transfer is a stock adjustment in the original schema. Its snapshot retains the workflow.
      insert.run(id, isReturn ? "purchase-return" : "stock-adjustment", request, JSON.stringify(document));
      for (const line of postedLines) {
        link.run(id, line.barcode);
        if (kind === "item-transfer") move(line.barcode, line.toLocation);
        else if (!line.closingNos) hold.run(line.barcode, id);
        else updateWeights.run(toUnits(line.closingGross), toUnits(line.closingStone), line.barcode);
      }
      if (isReturn) journal.postDocumentJournalInTransaction({ ...document, reference: header.entryNo || header.reference || id,
        label: kind === "purchase-return" ? "Purchase Return" : "Direct Purchase Return", date: header.date,
        entries: purchaseLedgerEntries(document, true) });
      return getDocument(id);
    });
  }

  function reverseStockDocument(kind, id, { reason, reversedBy }) {
    return transaction(() => {
      const document = getDocument(id);
      if (document?.kind !== kind) return null;
      if (document.reversal) {
        if (document.reversal.reason !== reason || document.reversal.reversedBy !== reversedBy) {
          throw new Conflict("This document has already been reversed.");
        }
        return document;
      }
      for (const line of document.lines) {
        if (latest.get(line.barcode)?.id !== id) throw new Conflict(`Reverse the latest movement for ${line.barcode} first.`);
        if (kind === "item-transfer") {
          const tag = requireAvailable(line.barcode);
          if (locationOf(line.barcode) !== line.toLocation ||
              (latestCorrection(line.barcode)?.id ?? null) !== line.correctionIdAtPost ||
              tag.grossUnits !== toUnits(line.gross) || tag.stoneUnits !== toUnits(line.stone)) {
            throw new Conflict(`Barcode ${line.barcode} has a later stock movement.`);
          }
          move(line.barcode, line.fromLocation);
        } else if (!line.closingNos) {
          if (held.get(line.barcode)?.id !== id) throw new Conflict(`Barcode ${line.barcode} has changed.`);
          release.run(line.barcode, id);
        } else {
          const tag = requireAvailable(line.barcode);
          if ((latestCorrection(line.barcode)?.id ?? null) !== line.correctionIdAtPost ||
              tag.grossUnits !== toUnits(line.closingGross) || tag.stoneUnits !== toUnits(line.closingStone)) {
            throw new Conflict(`Barcode ${line.barcode} has newer weight changes.`);
          }
          updateWeights.run(toUnits(line.gross), toUnits(line.stone), line.barcode);
        }
      }
      const reversal = { reason, reversedBy, reversedAt: new Date().toISOString() };
      reverse.run(JSON.stringify(reversal), id);
      if (document.financials) journal.reverseDocumentJournalInTransaction(kind, id, reversal);
      return getDocument(id);
    });
  }

  function documentHistory(barcode) {
    return linked.all(barcode).flatMap(({ id }) => {
      const doc = getDocument(id);
      const line = doc.lines.find((entry) => entry.barcode === barcode);
      const before = { qty: line.qty ?? line.nos ?? 1, gross: line.gross, stone: line.stone, ...(line.fromLocation && { location: line.fromLocation }) };
      const after = { qty: line.closingNos, gross: line.closingGross, stone: line.closingStone, ...(line.toLocation && { location: line.toLocation }) };
      const net = (balance) => toUnits(balance.gross) - toUnits(balance.stone);
      const added = doc.kind === "stock-adjustment"
        ? Math.max(0, toUnits(line.grossAdd) - toUnits(line.stoneAdd)) + Math.max(0, toUnits(line.stoneLess) - toUnits(line.grossLess))
        : Math.max(0, net(after) - net(before));
      const deducted = added + net(before) - net(after);
      return [
        { id, kind: doc.kind, at: doc.postedAt, by: doc.postedBy, reason: doc.header.reason || doc.header.remark, before, after, added, deducted,
          ...(line.changed && { fields: line.changed }) },
        ...(doc.reversal ? [{ id, kind: `${doc.kind}-reversal`, at: doc.reversal.reversedAt, by: doc.reversal.reversedBy,
          reason: doc.reversal.reason, before: after, after: before, added: deducted, deducted: added }] : [])
      ];
    });
  }

  return {
    getBarcodeEdit, editDetails,
    postStockDocument, reverseStockDocument, documentHistory,
    latestDocument: (barcode) => getDocument(latest.get(barcode)?.id ?? ""),
    getStockDocument(kind, id) {
      const document = getDocument(id);
      return document?.kind === kind ? document : null;
    },
    listStockDocuments: (kind, limit = 100) => list.all(kind, limit).map(({ id }) => getDocument(id))
  };
}
