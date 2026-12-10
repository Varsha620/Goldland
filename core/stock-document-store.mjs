import { calculateBillLine, calculatePurchaseFinancials } from "../src/shared/invoice-calculations.js";

export function installStockDocuments(db, transaction, { Conflict, findTag, updateWeights, findPurchase, findItemDetails, latestCorrection }) {
  const docs = db.prepare("SELECT request, snapshot, reversal FROM pilot_stock_documents WHERE id = ?");
  const list = db.prepare("SELECT id FROM pilot_stock_documents WHERE kind = ? ORDER BY rowid DESC LIMIT 100");
  const insert = db.prepare("INSERT INTO pilot_stock_documents(id,kind,request,snapshot) VALUES (?,?,?,?)");
  const link = db.prepare("INSERT INTO pilot_stock_document_tags VALUES (?,?)");
  const hold = db.prepare("INSERT INTO pilot_stock_holds VALUES (?,?)");
  const release = db.prepare("DELETE FROM pilot_stock_holds WHERE barcode = ? AND document_id = ?");
  const held = db.prepare("SELECT document_id AS id FROM pilot_stock_holds WHERE barcode = ?");
  const reverse = db.prepare("UPDATE pilot_stock_documents SET reversal = ? WHERE id = ?");
  const source = db.prepare("SELECT intake_id AS id FROM stock_intake_tags WHERE barcode = ?");
  const latest = db.prepare(`SELECT d.id FROM pilot_stock_document_tags t JOIN pilot_stock_documents d ON d.id = t.document_id
    WHERE barcode = ? AND reversal IS NULL ORDER BY d.rowid DESC LIMIT 1`);
  const linked = db.prepare(`SELECT d.id FROM pilot_stock_document_tags t JOIN pilot_stock_documents d ON d.id = t.document_id
    WHERE barcode = ? ORDER BY d.rowid`);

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
    const { barcode, grossUnits, stoneUnits } = tag;
    const { nosAdd, nosLess, grossAdd, grossLess, stoneAdd, stoneLess } = line;
    if (line.type !== "Barcode Only" || ![0, 1].includes(nosAdd) || ![0, 1].includes(nosLess)) {
      throw new TypeError("Use Barcode Only and whole quantities for shared tagged stock.");
    }
    if (toUnits(line.gross) !== grossUnits || toUnits(line.stone) !== stoneUnits || line.nos !== 1) {
      throw new Conflict(`Barcode ${barcode} changed. Look it up again.`);
    }
    const closingNos = 1 + nosAdd - nosLess;
    const closingGross = grossUnits + toUnits(grossAdd) - toUnits(grossLess);
    const closingStone = stoneUnits + toUnits(stoneAdd) - toUnits(stoneLess);
    if (![0, 1].includes(closingNos) || !Number.isSafeInteger(closingGross) || !Number.isSafeInteger(closingStone) ||
        closingStone < 0 || closingStone > closingGross || (closingNos ? closingGross <= 0 : closingGross !== 0) ||
        (closingNos === 1 && grossUnits === closingGross && stoneUnits === closingStone)) {
      throw new TypeError("Enter changed, valid tagged balances. A removed tag must close at zero quantity and weight.");
    }
    return {
      barcode, type: line.type, nos: 1, gross: grossUnits / 10000, stone: stoneUnits / 10000,
      net: (grossUnits - stoneUnits) / 10000, nosAdd, nosLess, grossAdd, grossLess, stoneAdd, stoneLess,
      closingNos, closingGross: closingGross / 10000, closingStone: closingStone / 10000,
      closingNet: (closingGross - closingStone) / 10000
    };
  }

  function purchaseReturn(line, tag, supplierId) {
    const purchaseId = source.get(tag.barcode)?.id;
    const purchase = purchaseId && findPurchase(purchaseId);
    if (!purchase || purchase.supplierId !== supplierId) {
      throw new Conflict(`Barcode ${tag.barcode} was not received on a shared purchase from this supplier.`);
    }
    if (line.qty !== 1 || toUnits(line.gross) !== tag.grossUnits || toUnits(line.stone) !== tag.stoneUnits) {
      throw new Conflict(`Return the whole available tag ${tag.barcode} at its current gross and stone weights.`);
    }
    const fields = ["mudLess", "lessPct", "lessWeight", "touchPct", "touchLess", "stoneCharge", "rate"];
    if (fields.some((key) => !Number.isFinite(line[key]) || line[key] < 0)) throw new TypeError("Invalid return amounts.");
    const original = purchase.lines.find((entry) => entry.barcode === tag.barcode);
    return {
      ...calculateBillLine({
        ...Object.fromEntries(fields.map((key) => [key, line[key]])),
        barcode: tag.barcode, item: ["OG", "GLD", "DMD", "SLV"].includes(line.item) ? line.item : "",
        itemName: original.itemName, itemId: original.itemId, qty: 1,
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
      const isReturn = kind === "purchase-return";
      const supplier = isReturn && JSON.parse(db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get()?.data ?? "{}").parties?.find((party) =>
        party.type === "Supplier" && (party.customerCode || party.id) === header.supplierId);
      if (isReturn && !supplier) throw new Conflict("Select a current shared supplier.");
      const postedLines = lines.map((line) => {
        const tag = requireAvailable(line.barcode.trim().toUpperCase());
        return isReturn ? purchaseReturn(line, tag, header.supplierId) :
          { ...adjustment(line, tag), itemName: findItemDetails.get(tag.barcode)?.itemName || tag.barcode,
            correctionIdAtPost: latestCorrection(tag.barcode)?.id ?? null };
      });
      if (new Set(postedLines.map(({ barcode }) => barcode)).size !== postedLines.length) {
        throw new TypeError("Use one line per barcode.");
      }
      const document = { id, kind, header, lines: postedLines, postedBy, postedAt: new Date().toISOString(),
        ...(isReturn ? { supplier: supplier.name, address: supplier.address || "",
          financials: calculatePurchaseFinancials(postedLines, {}) } : {}) };
      if (document.financials && Object.values(document.financials).some((value) => !Number.isFinite(value))) {
        throw new TypeError("Invalid purchase return totals.");
      }
      insert.run(id, kind, request, JSON.stringify(document));
      for (const line of postedLines) {
        link.run(id, line.barcode);
        if (!line.closingNos) hold.run(line.barcode, id);
        else updateWeights.run(toUnits(line.closingGross), toUnits(line.closingStone), line.barcode);
      }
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
        if (!line.closingNos) {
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
      reverse.run(JSON.stringify({ reason, reversedBy, reversedAt: new Date().toISOString() }), id);
      return getDocument(id);
    });
  }

  function documentHistory(barcode) {
    return linked.all(barcode).flatMap(({ id }) => {
      const doc = getDocument(id);
      const line = doc.lines.find((entry) => entry.barcode === barcode);
      const before = { qty: 1, gross: line.gross, stone: line.stone };
      const after = { qty: line.closingNos, gross: line.closingGross, stone: line.closingStone };
      const net = (balance) => toUnits(balance.gross) - toUnits(balance.stone);
      const added = doc.kind === "stock-adjustment"
        ? Math.max(0, toUnits(line.grossAdd) - toUnits(line.stoneAdd)) + Math.max(0, toUnits(line.stoneLess) - toUnits(line.grossLess))
        : Math.max(0, net(after) - net(before));
      const deducted = added + net(before) - net(after);
      return [
        { id, kind: doc.kind, at: doc.postedAt, by: doc.postedBy, reason: doc.header.reason, before, after, added, deducted },
        ...(doc.reversal ? [{ id, kind: `${doc.kind}-reversal`, at: doc.reversal.reversedAt, by: doc.reversal.reversedBy,
          reason: doc.reversal.reason, before: after, after: before, added: deducted, deducted: added }] : [])
      ];
    });
  }

  return {
    postStockDocument, reverseStockDocument, documentHistory,
    latestDocument: (barcode) => getDocument(latest.get(barcode)?.id ?? ""),
    getStockDocument(kind, id) {
      const document = getDocument(id);
      return document?.kind === kind ? document : null;
    },
    listStockDocuments: (kind) => list.all(kind).map(({ id }) => getDocument(id))
  };
}
