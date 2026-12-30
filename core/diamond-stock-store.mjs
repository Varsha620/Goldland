import {
  calculateDiamondPurchaseReturnLine, diamondPurchaseFinancials, diamondPurchaseReturnFinancials,
  dmdDiamondWeightCents, dmdMoneySum, dmdMoneyTerms, dmdStonePurchaseFinancials,
  calculateDmdReturnLine, dmdWholeSalesClassicFinancials, calculateDmdWholesaleLine, dmdSaleReturnFinancials
} from "../src/shared/invoice-calculations.js";

const returnKind = "Diamond Purchase Return";
const stoneKind = "DMD Stone Purchase";
const saleKind = "DMD Sales WholeSales";
const saleReturnKind = "DMD Sales Return";
const transferKind = "item-transfer";
const zero = { qty: 0, gross: 0, stone: 0, carats: 0, pieces: 0 };
const numericFields = ["gross", "stone", "nos", "pcs", "caratCent", "goldRate", "stonePrice", "va",
  "purMc", "salesMc", "stnSPrice", "purchaseRate", "sellingRate", "dmdWgt", "dmdPcs", "dmdSalesRate", "dmdSalesAmount"];
const textFields = ["id", "itemId", "itemName", "itemDescription", "barcode", "ct", "goldType", "salesType",
  "type", "dmdType", "colorType", "colorScale", "shape", "cut", "clarity", "sieveSize", "dmdShape",
  "dmdCut", "dmdClarity", "dmdSieve"];
const headerText = ["entryNo", "refNo", "date", "time", "invoiceNo", "invoiceDate", "paymentMode",
  "itemCategory", "partyId", "supplierSmith", "partyName", "preparedBy", "address", "phone"];
const headerNumbers = ["addition", "discount", "gstPct", "tcsPct", "tdsPct", "cashPayment", "diamondRate"];

export function installDiamondStock(db, transaction, Conflict, hasGoldTag, journal) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_diamond_documents (
      sequence INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL,
      request TEXT NOT NULL, snapshot TEXT NOT NULL, reversal TEXT
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_diamond_tags (
      barcode TEXT PRIMARY KEY, receipt_id TEXT NOT NULL REFERENCES pilot_diamond_documents(id),
      return_id TEXT REFERENCES pilot_diamond_documents(id), snapshot TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_diamond_movements (
      document_id TEXT NOT NULL REFERENCES pilot_diamond_documents(id),
      barcode TEXT NOT NULL REFERENCES pilot_diamond_tags(barcode),
      PRIMARY KEY (document_id, barcode)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS pilot_diamond_history ON pilot_diamond_movements(barcode);
    CREATE TABLE IF NOT EXISTS pilot_diamond_sale_tags (
      barcode TEXT PRIMARY KEY REFERENCES pilot_diamond_tags(barcode),
      sale_id TEXT NOT NULL REFERENCES pilot_diamond_documents(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_diamond_smith_custody (
      barcode TEXT PRIMARY KEY REFERENCES pilot_diamond_tags(barcode),
      smith_id TEXT NOT NULL, location TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_diamond_sale_returns (
      sale_id TEXT NOT NULL REFERENCES pilot_diamond_documents(id),
      barcode TEXT NOT NULL REFERENCES pilot_diamond_tags(barcode),
      return_id TEXT NOT NULL REFERENCES pilot_diamond_documents(id),
      PRIMARY KEY (sale_id, barcode)
    ) STRICT;
  `);
  const find = db.prepare("SELECT request, snapshot, reversal FROM pilot_diamond_documents WHERE id = ?");
  const list = db.prepare("SELECT id FROM pilot_diamond_documents WHERE kind = ? ORDER BY sequence DESC LIMIT ?");
  const put = db.prepare("INSERT INTO pilot_diamond_documents(id,kind,request,snapshot) VALUES (?,?,?,?)");
  const markReversal = db.prepare("UPDATE pilot_diamond_documents SET reversal = ? WHERE id = ?");
  const tag = db.prepare("SELECT * FROM pilot_diamond_tags WHERE barcode = ?");
  const tags = db.prepare("SELECT * FROM pilot_diamond_tags ORDER BY barcode");
  const addTag = db.prepare("INSERT INTO pilot_diamond_tags VALUES (?, ?, NULL, ?)");
  const setReturn = db.prepare("UPDATE pilot_diamond_tags SET return_id = ? WHERE barcode = ?");
  const addMovement = db.prepare("INSERT INTO pilot_diamond_movements VALUES (?, ?)");
  const movements = db.prepare(`SELECT m.document_id AS id FROM pilot_diamond_movements m
    JOIN pilot_diamond_documents d ON d.id = m.document_id WHERE barcode = ? ORDER BY d.sequence`);
  const sold = db.prepare("SELECT sale_id AS id FROM pilot_diamond_sale_tags WHERE barcode = ?");
  const sellTag = db.prepare("INSERT INTO pilot_diamond_sale_tags VALUES (?, ?)");
  const releaseSale = db.prepare("DELETE FROM pilot_diamond_sale_tags WHERE barcode = ? AND sale_id = ?");
  const saleReturns = db.prepare("SELECT DISTINCT return_id AS id FROM pilot_diamond_sale_returns WHERE sale_id = ?");
  const returnedFromSale = db.prepare("SELECT return_id FROM pilot_diamond_sale_returns WHERE sale_id = ? AND barcode = ?");
  const addSaleReturn = db.prepare("INSERT INTO pilot_diamond_sale_returns VALUES (?, ?, ?)");
  const removeSaleReturn = db.prepare("DELETE FROM pilot_diamond_sale_returns WHERE return_id = ? AND barcode = ?");
  const custody = db.prepare("SELECT smith_id AS smithId, location FROM pilot_diamond_smith_custody WHERE barcode = ?");
  const placeInCustody = db.prepare("INSERT INTO pilot_diamond_smith_custody VALUES (?, ?, ?)");
  const removeCustody = db.prepare("DELETE FROM pilot_diamond_smith_custody WHERE barcode = ?");
  const latestActive = db.prepare(`SELECT m.document_id AS id FROM pilot_diamond_movements m
    JOIN pilot_diamond_documents d ON d.id = m.document_id WHERE barcode = ? AND reversal IS NULL
    ORDER BY d.sequence DESC LIMIT 1`);

  function get(id, kind) {
    const row = find.get(id);
    if (!row) return null;
    const saved = JSON.parse(row.snapshot);
    if (kind && saved.kind !== kind) return null;
    return { ...saved, reversal: JSON.parse(row.reversal ?? "null") };
  }

  function partyMaster(match) {
    return JSON.parse(db.prepare("SELECT data FROM shared_masters WHERE singleton = 1").get()?.data ?? "{}").parties?.find(match);
  }

  function cleanLine(line, isStone, barcode) {
    const clean = Object.fromEntries(textFields.filter((key) => typeof line?.[key] === "string")
      .map((key) => [key, line[key]]));
    if (Object.values(clean).some((value) => value.length > 500)) throw new TypeError("Diamond item text is too long.");
    for (const key of numericFields) {
      if (line?.[key] === undefined) continue;
      const value = line[key];
      if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) throw new TypeError("Enter valid diamond quantities, weights and rates.");
      clean[key] = value;
    }
    clean.barcode = String(barcode || clean.barcode || "").trim().toUpperCase();
    if (!clean.barcode || clean.barcode.length > 100) throw new TypeError("Enter a valid barcode.");
    clean.nos = clean.nos ?? 1;
    clean.pcs = clean.pcs ?? 0;
    if (!Number.isSafeInteger(clean.nos) || clean.nos < 1 || !Number.isSafeInteger(clean.pcs)) throw new TypeError("Enter whole piece quantities.");
    if (isStone) {
      if (!(clean.caratCent > 0) || !["Ct", "Cnt"].includes(clean.ct)) throw new TypeError("Enter a positive diamond weight in Ct or Cnt.");
      clean.amount = dmdMoneyTerms([[clean.caratCent, clean.purchaseRate || 0]]);
    } else if (!(clean.gross > 0) || (clean.stone || 0) > clean.gross || (clean.va || 0) > 100) {
      throw new TypeError("Enter valid ornament weights and VA.");
    }
    return clean;
  }

  function cleanHeader(input) {
    const header = Object.fromEntries(headerText.map((key) => [key, typeof input?.[key] === "string" ? input[key].trim() : ""]));
    if (!header.date || Object.values(header).some((value) => value.length > 120)) throw new TypeError("Enter valid purchase header details.");
    for (const key of headerNumbers) {
      const value = input[key] ?? 0;
      if (!Number.isFinite(value) || value < 0 || (key.endsWith("Pct") && value > 100)) throw new TypeError("Enter valid purchase amounts.");
      header[key] = value;
    }
    header.postToSmith = input.postToSmith === true;
    header.partyChecked = input.partyChecked === true;
    return header;
  }

  function balances(ornament, stones) {
    const pieces = stones.reduce((count, line) => count + line.pcs, 0);
    if (!Number.isSafeInteger(pieces)) throw new TypeError("Diamond piece total is too large.");
    const carats = dmdDiamondWeightCents(stones) / 100;
    if (!Number.isFinite(carats)) throw new TypeError("Invalid diamond weight.");
    return { qty: ornament?.nos ?? stones[0].nos, gross: ornament?.gross ?? 0, stone: ornament?.stone ?? 0, carats, pieces };
  }

  function post(kind, { id, header: input, ornaments, stones, postedBy }) {
    if (kind === saleKind) return postMovement(kind, { id, header: input, lines: ornaments, stones, postedBy });
    if (kind === saleReturnKind) return postSaleReturn({ id, input, ornaments, stones, postedBy });
    const header = cleanHeader(input);
    const returning = kind === returnKind;
    const request = JSON.stringify({ kind, header, ornaments, stones, postedBy });
    return transaction(() => {
      const existing = find.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("This ID belongs to a different diamond posting.");
        return get(id, kind);
      }
      const party = partyMaster((row) =>
        ["Supplier", "Smith"].includes(row.type) && (row.customerCode || row.id) === header.partyId);
      if (!party) throw new Conflict("Select an existing shared supplier or smith.");
      if (header.postToSmith && party.type !== "Smith") throw new Conflict("Select a shared Smith for the transfer.");
      const smith = header.postToSmith ? { smithId: header.partyId, location: party.name } : null;
      const gold = ornaments.map((line, index) => {
        const row = cleanLine(line, false, line.barcode || (!returning && `DMD-${id}-G${index + 1}`));
        row.id = `${id}-gold-${index + 1}`;
        return returning ? calculateDiamondPurchaseReturnLine(row, header.diamondRate) : row;
      });
      const diamond = stones.map((line, index) => ({
        ...cleanLine(line, true, line.barcode || (!returning && `DMD-${id}-S${index + 1}`)),
        id: `${id}-stone-${index + 1}`
      }));
      const groups = new Map();
      for (const line of gold) {
        if (groups.has(line.barcode)) throw new TypeError("Duplicate ornament barcode.");
        groups.set(line.barcode, { ornament: line, stones: [] });
      }
      for (const line of diamond) {
        const known = groups.get(line.barcode);
        if (known && !known.ornament) throw new TypeError("Duplicate loose-stone barcode.");
        if (known) known.stones.push(line);
        else groups.set(line.barcode, { stones: [line] });
      }
      const stock = [...groups].map(([barcode, group]) => {
        const balance = balances(group.ornament, group.stones);
        const label = group.ornament || group.stones[0];
        const current = tag.get(barcode);
        const currentCustody = custody.get(barcode);
        if (!returning) {
          if (current || hasGoldTag(barcode)) throw new Conflict(`Barcode ${barcode} already exists.`);
        } else {
          const source = current && get(current.receipt_id);
          if (!source || source.reversal || current.return_id || sold.get(barcode) || source.header.partyId !== header.partyId ||
              (currentCustody && (!smith || currentCustody.smithId !== smith.smithId))) {
            throw new Conflict(`Barcode ${barcode} is unavailable for return to this party.`);
          }
          const original = JSON.parse(current.snapshot);
          if (Object.keys(balance).some((key) => balance[key] !== original.balance[key])) {
            throw new Conflict(`Return the complete carat, piece and weight balance for ${barcode}.`);
          }
        }
        return { barcode, balance, ...(returning && currentCustody && { fromCustody: currentCustody }),
          ...(!returning && smith && { toCustody: smith }), name: label.itemName || label.itemId || label.colorType || barcode,
          itemId: label.itemId || "", goldType: label.goldType || "" };
      });
      const bill = { ...header, ornamentLines: gold, diamondLines: diamond, lines: diamond };
      if (dmdMoneySum([header.discount]) > dmdMoneySum([
        ...gold.map((line) => diamondPurchaseFinancials({ ornamentLines: [line] }).billAmount),
        ...diamond.map(({ amount }) => amount), header.addition
      ])) throw new TypeError("Discount cannot exceed the purchase amount plus additions.");
      const financials = kind === stoneKind ? dmdStonePurchaseFinancials(bill) :
        returning ? diamondPurchaseReturnFinancials(bill) : diamondPurchaseFinancials(bill);
      if (Object.values(financials).some((value) => !Number.isFinite(value))) throw new TypeError("Invalid diamond purchase totals.");
      const record = { id, kind, header: { ...header, supplierSmith: party.name || "", partyName: party.name || "" },
        ornamentLines: gold, diamondLines: diamond, stock, financials, postedBy, postedAt: new Date().toISOString() };
      put.run(id, kind, request, JSON.stringify(record));
      for (const item of stock) {
        if (returning) {
          setReturn.run(id, item.barcode);
          if (item.fromCustody) removeCustody.run(item.barcode);
        } else {
          addTag.run(item.barcode, id, JSON.stringify(item));
          if (item.toCustody) placeInCustody.run(item.barcode, item.toCustody.smithId, item.toCustody.location);
        }
        addMovement.run(id, item.barcode);
      }
      return get(id, kind);
    });
  }

  function postSaleReturn({ id, input, ornaments, stones, postedBy }) {
    if (input.returnType !== "Sales Return" || typeof input.invoiceNo !== "string" ||
        typeof input.addToStock !== "boolean" || !ornaments.length) {
      throw new TypeError("Enter the original diamond sale ID and at least one barcode for Sales Return.");
    }
    const header = { ...cleanHeader(input), returnType: input.returnType, addToStock: input.addToStock,
      gstPct: input.gstPct ?? 3, taxPct: input.taxPct ?? 3 };
    if (!Number.isFinite(header.taxPct) || header.taxPct < 0 || header.taxPct > 100) {
      throw new TypeError("Enter a valid return tax percentage.");
    }
    const request = JSON.stringify({ kind: saleReturnKind, header, ornaments, stones, postedBy });
    return transaction(() => {
      const existing = find.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("This ID belongs to a different diamond posting.");
        return get(id, saleReturnKind);
      }
      const original = get(header.invoiceNo, saleKind);
      if (!original || original.reversal) throw new Conflict("Open an active shared diamond sale using its invoice ID.");
      const selected = new Set();
      const stock = [];
      const ornamentLines = ornaments.map((line, index) => {
        const barcode = String(line.barcode || line.itemId || "").trim().toUpperCase();
        if (selected.has(barcode)) throw new TypeError(`Duplicate barcode ${barcode}.`);
        const item = original.stock.find((row) => row.barcode === barcode);
        if (!item || sold.get(barcode)?.id !== original.id || returnedFromSale.get(original.id, barcode)) {
          throw new Conflict(`Barcode ${barcode} is unavailable for return on this invoice.`);
        }
        const pricing = {};
        for (const key of ["stonePrice", "va", "goldRate", "dmdWgt", "stnSPrice", "purMc", "salesMc"]) {
          const value = line[key] ?? 0;
          if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) {
            throw new TypeError("Enter valid return weights and rates.");
          }
          pricing[key] = value;
        }
        const { qty, gross, stone } = item.balance;
        if (line.nos !== qty || line.gross !== gross || line.stone !== stone) {
          throw new Conflict(`Return the complete stock balance for ${barcode}.`);
        }
        selected.add(barcode);
        stock.push(item);
        return calculateDmdWholesaleLine({ ...pricing, id: `${id}-${index + 1}`,
          barcode, itemId: barcode, itemName: item.name, itemDescription: item.name,
          nos: qty, gross, stone, salesType: line.salesType === "Nos" ? "Nos" : "Weight",
          goldType: item.goldType || "22K" }, { returnMode: true, returnType: header.returnType });
      });
      const diamondLines = stones.map((line, index) => {
        const detail = cleanLine(line, true);
        if (!selected.has(detail.barcode)) throw new TypeError("Link stone details to a returned barcode.");
        return { ...detail, id: `${id}-stone-${index + 1}`, amount: Math.round(detail.caratCent * (detail.sellingRate || 0)) };
      });
      const financials = dmdSaleReturnFinancials({ ...header, ornamentLines, diamondLines });
      if (![financials.invoiceTotal, financials.balance].every(Number.isFinite) || financials.balance < 0) {
        throw new TypeError("Cash payment cannot exceed the return invoice total.");
      }
      const previousTotal = saleReturns.all(original.id).reduce((sum, row) => sum + get(row.id).financials.invoiceTotal, 0);
      if (previousTotal + financials.invoiceTotal > original.financials.billAmount + 1e-8) {
        throw new Conflict("The combined return totals exceed the original diamond invoice.");
      }
      const record = { id, kind: saleReturnKind, originalSaleId: original.id, header: { ...header,
        invoiceDate: original.header.date, customerId: original.header.customerId, customer: original.header.customer,
        partyName: original.header.customer, address: original.header.address, phone: original.header.phone },
      ornamentLines, diamondLines, stock, financials, postedBy, postedAt: new Date().toISOString() };
      const cashJournalId = journal.postDiamondCashInTransaction({ id, date: header.date, postedBy,
        postedAt: record.postedAt, amount: financials.cashPayment, refund: true });
      if (cashJournalId) record.cashJournalId = cashJournalId;
      put.run(id, saleReturnKind, request, JSON.stringify(record));
      for (const { barcode } of stock) {
        addSaleReturn.run(original.id, barcode, id);
        if (header.addToStock) releaseSale.run(barcode, original.id);
        addMovement.run(id, barcode);
      }
      return get(id, saleReturnKind);
    });
  }

  function postMovement(kind, { id, header, lines, stones = [], postedBy }) {
    const sale = kind === saleKind;
    const request = JSON.stringify({ kind, header, lines, stones, postedBy });
    return transaction(() => {
      const existing = find.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("This ID belongs to a different diamond posting.");
        return get(id, kind);
      }
      if (typeof header.date !== "string" || !header.date.trim() || header.date.length > 120 || !lines.length) {
        throw new TypeError("Enter a date and at least one barcode.");
      }
      let savedHeader = header;
      if (sale) {
        const textKeys = ["entryNo", "time", "customerId", "customer", "preparedBy", "customerAgent", "gstin", "panCardNo"];
        const numberKeys = ["certification", "huidCharge", "gstPct", "addition", "discount", "cash", "cashPayment", "tdsTcs"];
        savedHeader = { date: header.date, paymentMode: header.paymentMode || "Cash" };
        for (const key of textKeys) {
          if (header[key] !== undefined && (typeof header[key] !== "string" || header[key].length > 120)) {
            throw new TypeError("Invalid diamond sale header.");
          }
          savedHeader[key] = header[key] || "";
        }
        if (header.paymentMode !== undefined && !["Cash", "Credit", "Bank"].includes(header.paymentMode)) {
          throw new TypeError("Invalid diamond sale payment mode.");
        }
        for (const key of numberKeys) {
          const value = header[key] ?? 0;
          if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER || (key !== "tdsTcs" && value < 0)) {
            throw new TypeError("Invalid diamond sale adjustment.");
          }
          if (header[key] != null) savedHeader[key] = value;
        }
      }
      const seen = new Set();
      const stock = [];
      const savedLines = lines.map((line) => {
        const barcode = String(line.barcode || "").trim().toUpperCase();
        const current = tag.get(barcode);
        if (!current || get(current.receipt_id).reversal || current.return_id || sold.get(barcode)) {
          throw new Conflict(`Barcode ${barcode} is unavailable.`);
        }
        if (seen.has(barcode)) throw new TypeError(`Duplicate barcode ${barcode}.`);
        seen.add(barcode);
        const item = JSON.parse(current.snapshot);
        const { balance } = item;
        if (line.qty !== balance.qty || line.gross !== balance.gross ||
            (!sale && line.stone !== balance.stone)) throw new Conflict(`Use the complete stock balance for ${barcode}.`);
        const held = custody.get(barcode);
        const { toCustody: originalCustody, ...stockItem } = item;
        if (sale) {
          if (held) throw new Conflict(`Barcode ${barcode} is with a Smith.`);
          if (!balance.gross && Math.abs((line.diamondWtCent || 0) / 100 - balance.carats) > 1e-9) {
            throw new Conflict(`Use the recorded carat balance for ${barcode}.`);
          }
          for (const key of ["previousWeight", "diamondWtCent", "colourStoneWt", "touch", "rateRtgs", "crtCentRate", "diamondAmount", "mcGrm"]) {
            if (!Number.isFinite(line[key] ?? 0) || (line[key] ?? 0) < 0) throw new TypeError("Invalid diamond sale rate or weight.");
          }
          stock.push(stockItem);
          const itemName = typeof line.itemName === "string" && line.itemName.trim() ? line.itemName.trim().slice(0, 500) : item.name;
          return calculateDmdReturnLine({ ...line, barcode, id: `${id}-${seen.size}`, itemName });
        }
        const location = String(header.stockLocation || "").trim();
        if (line.mode === "IN") {
          if (!held || (location && ![held.location, held.smithId].includes(location))) throw new Conflict(`Barcode ${barcode} is not with this Smith.`);
          stock.push({ ...stockItem, fromCustody: held });
        } else {
          const smith = partyMaster((row) => row.type === "Smith" && [row.name, row.customerCode || row.id].includes(location));
          if (line.mode !== "OUT" || held || !smith) throw new Conflict(`Select a shared Smith and available barcode for ${barcode}.`);
          stock.push({ ...stockItem, toCustody: { smithId: smith.customerCode || smith.id, location: smith.name } });
        }
        return { ...line, barcode, itemName: item.name };
      });
      const financials = sale ? dmdWholeSalesClassicFinancials({ ...savedHeader, lines: savedLines }) : undefined;
      if (financials && Object.values(financials).some((value) => value !== undefined && !Number.isFinite(value))) {
        throw new TypeError("Invalid diamond sale totals.");
      }
      const customer = sale && header.customerId && partyMaster((row) =>
        row.type === "Customer" && (row.customerCode || row.id) === header.customerId);
      if (sale && header.customerId && !customer) throw new Conflict("Select a shared customer.");
      const diamondLines = stones.map((stone, index) => {
        const detail = cleanLine(stone, true);
        if (!seen.has(detail.barcode)) throw new TypeError("Link diamond details to an invoice barcode.");
        return { ...detail, id: `${id}-stone-${index + 1}`, amount: Math.round(detail.caratCent * (detail.sellingRate || 0)) };
      });
      const record = { id, kind, header: customer ? { ...savedHeader, customer: customer.name,
        address: customer.address || "", phone: customer.phone || customer.mobile || "" } : savedHeader,
        lines: savedLines, diamondLines, stock, financials, postedBy, postedAt: new Date().toISOString() };
      if (sale && savedHeader.paymentMode !== "Bank") {
        const cashJournalId = journal.postDiamondCashInTransaction({ id, date: savedHeader.date, postedBy,
          postedAt: record.postedAt, amount: financials.cash });
        if (cashJournalId) record.cashJournalId = cashJournalId;
      }
      put.run(id, kind, request, JSON.stringify(record));
      for (const { barcode, toCustody, fromCustody } of stock) {
        if (sale) sellTag.run(barcode, id);
        if (toCustody) placeInCustody.run(barcode, toCustody.smithId, toCustody.location);
        if (fromCustody) removeCustody.run(barcode);
        addMovement.run(id, barcode);
      }
      return get(id, kind);
    });
  }

  function reverse(kind, id, { reason, reversedBy }) {
    return transaction(() => {
      const document = get(id, kind);
      if (!document) return null;
      if (document.reversal) {
        if (document.reversal.reason !== reason || document.reversal.reversedBy !== reversedBy) throw new Conflict("The document has already been reversed.");
        return document;
      }
      for (const { barcode, fromCustody, toCustody } of document.stock) {
        const current = tag.get(barcode);
        if (latestActive.get(barcode)?.id !== id) throw new Conflict(`Reverse the later posting for ${barcode} first.`);
        if (kind === returnKind) {
          if (current?.return_id !== id || get(current.receipt_id)?.reversal) throw new Conflict(`Barcode ${barcode} has changed.`);
          setReturn.run(null, barcode);
        }
        if (kind === saleKind) releaseSale.run(barcode, id);
        if (kind === saleReturnKind) {
          removeSaleReturn.run(id, barcode);
          if (document.header.addToStock) sellTag.run(barcode, document.originalSaleId);
        }
        if (toCustody) removeCustody.run(barcode);
        if (fromCustody) placeInCustody.run(barcode, fromCustody.smithId, fromCustody.location);
      }
      const reversal = { reason, reversedBy, reversedAt: new Date().toISOString() };
      if (document.cashJournalId) journal.reverseDiamondCashInTransaction(id, document.cashJournalId, reversal);
      markReversal.run(JSON.stringify(reversal), id);
      return get(id, kind);
    });
  }

  return {
    get, post, reverse, postTransfer: (input) => postMovement(transferKind, input),
    has: (barcode) => Boolean(tag.get(barcode)),
    list: (kind, limit = 100) => list.all(kind, limit).map(({ id }) => get(id, kind)),
    stock: () => tags.all().map((row) => {
      const { barcode, name, itemId, goldType, balance } = JSON.parse(row.snapshot);
      const receipt = get(row.receipt_id);
      const held = custody.get(barcode);
      const status = receipt.reversal ? "Receipt Reversed" : row.return_id ? "Returned to Supplier" :
        sold.get(barcode) ? "Sold" : held ? "With Smith" : "Available";
      const live = status === "Available" || status === "With Smith" ? balance : zero;
      const net = balance.gross - balance.stone;
      return { id: barcode, barcode, itemName: name, itemId, purity: goldType, ...live, opening: 0,
        addition: net, deduction: live === zero ? net : 0, closing: live.gross - live.stone,
        date: receipt.header.date, diamond: true, status, stockLocation: held?.location || "Main Stock" };
    }),
    history: (barcode) => movements.all(barcode).flatMap(({ id }) => {
      const record = get(id);
      const { balance, fromCustody, toCustody } = record.stock.find((row) => row.barcode === barcode);
      const transfer = record.kind === transferKind;
      const sale = record.kind === saleKind;
      const customerReturn = record.kind === saleReturnKind;
      const returned = record.kind === returnKind || sale;
      const kind = transfer ? (fromCustody ? "smith-transfer-in" : "smith-transfer-out") :
        sale ? "diamond-sale" : customerReturn ? "diamond-sale-return" : returned ? "diamond-purchase-return" : "diamond-purchase-receipt";
      const before = returned || transfer ? balance : zero;
      const after = returned || (customerReturn && !record.header.addToStock) ? zero : balance;
      const from = fromCustody?.location || "Main Stock";
      const to = toCustody?.location || "Main Stock";
      const receiptTransfer = toCustody && !transfer;
      return [
        { id, kind, documentType: record.kind, at: record.postedAt, by: record.postedBy,
          before: transfer ? { ...before, location: from } : before,
          after: transfer ? { ...after, location: to } : after,
          from, to: receiptTransfer ? from : to },
        ...(receiptTransfer ? [{ id, kind: "smith-transfer-out", documentType: record.kind, at: record.postedAt,
          by: record.postedBy, before: { ...balance, location: from }, after: { ...balance, location: to }, from, to }] : []),
        ...(record.reversal ? [
          ...(receiptTransfer ? [{ id, kind: "smith-transfer-out-reversal", documentType: record.kind,
            at: record.reversal.reversedAt, by: record.reversal.reversedBy, reason: record.reversal.reason,
            before: { ...balance, location: to }, after: { ...balance, location: from }, from: to, to: from }] : []),
          { id, kind: `${kind}-reversal`, documentType: record.kind, at: record.reversal.reversedAt,
            by: record.reversal.reversedBy, reason: record.reversal.reason,
            before: transfer ? { ...after, location: to } : after, after: transfer ? { ...before, location: from } : before,
            from: receiptTransfer ? from : to, to: from }] : [])
      ];
    }).sort((a, b) => a.at.localeCompare(b.at))
  };
}
