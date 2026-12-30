import { validJournalDate } from "./journal-store.mjs";
import { pdcAllocationBalance, pdcFinancials } from "../src/shared/voucher-calculations.js";

const kinds = ["receipt", "issue", "pdcRequest", "submission", "clearance", "bounce", "request"];
const initial = new Set(["receipt", "issue"]);
const allocations = new Set([...initial, "pdcRequest"]);
const status = { receipt: "Pending", issue: "Pending", submission: "Submitted", clearance: "Cleared", bounce: "Bounced", request: "Represented" };
const transition = { submission: ["Pending", "Represented"], clearance: ["Submitted"], bounce: ["Submitted", "Cleared"], request: ["Bounced"] };
const key = (text) => text.toLowerCase();
const paise = (amount) => Math.round(Number(amount.toFixed(2)) * 100);

function text(value = "", max = 120) {
  if (typeof value !== "string" || value.length > max) throw new TypeError("Invalid cheque text.");
  return value.trim();
}

function amount(value = 0) {
  if (!Number.isFinite(value) || value < 0 || value > 1e9) throw new TypeError("Invalid cheque amount.");
  return value;
}

function date(value) {
  if (typeof value !== "string" || !validJournalDate(value)) throw new TypeError("Enter a valid cheque transaction date.");
  return value;
}

export function installPdc(db, transaction, Conflict, journal) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_pdc_documents (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, request TEXT NOT NULL, snapshot TEXT NOT NULL, reversal TEXT
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_pdc_cheque_events (
      document_id TEXT NOT NULL REFERENCES pilot_pdc_documents(id),
      cheque_id TEXT NOT NULL REFERENCES pilot_pdc_documents(id),
      PRIMARY KEY (document_id, cheque_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS pilot_pdc_cheque_history ON pilot_pdc_cheque_events(cheque_id);
    CREATE TABLE IF NOT EXISTS pilot_pdc_normal_bounces (
      document_id TEXT NOT NULL REFERENCES pilot_pdc_documents(id),
      voucher_id TEXT NOT NULL, line_id TEXT NOT NULL,
      PRIMARY KEY (document_id, voucher_id, line_id)
    ) STRICT;
  `);
  const find = db.prepare("SELECT * FROM pilot_pdc_documents WHERE id = ?");
  const list = db.prepare("SELECT * FROM pilot_pdc_documents WHERE kind = ? ORDER BY rowid DESC LIMIT 100");
  const sources = db.prepare("SELECT * FROM pilot_pdc_documents WHERE kind IN ('receipt', 'issue') AND reversal IS NULL ORDER BY rowid");
  const events = db.prepare(`
    SELECT d.* FROM pilot_pdc_cheque_events e JOIN pilot_pdc_documents d ON d.id = e.document_id
    WHERE e.cheque_id = ? AND d.reversal IS NULL ORDER BY d.rowid DESC LIMIT 1
  `);
  const insert = db.prepare("INSERT INTO pilot_pdc_documents VALUES (?, ?, ?, ?, NULL)");
  const link = db.prepare("INSERT INTO pilot_pdc_cheque_events VALUES (?, ?)");
  const documentCheques = db.prepare("SELECT cheque_id AS id FROM pilot_pdc_cheque_events WHERE document_id = ?");
  const mark = db.prepare("UPDATE pilot_pdc_documents SET reversal = ? WHERE id = ?");
  const linkNormal = db.prepare("INSERT INTO pilot_pdc_normal_bounces VALUES (?, ?, ?)");
  const activeNormalBounce = db.prepare(`SELECT 1 FROM pilot_pdc_normal_bounces n
    JOIN pilot_pdc_documents d ON d.id = n.document_id
    WHERE n.voucher_id = ? AND d.reversal IS NULL AND (? IS NULL OR n.line_id = ?)`);
  const snapshot = (row) => ({ ...JSON.parse(row.snapshot), reversal: JSON.parse(row.reversal ?? "null") });

  function cheques() {
    return sources.all().map((row) => {
      const source = snapshot(row);
      const last = snapshot(events.get(row.id));
      return { id: row.id, direction: row.kind, chequeNo: source.chequeNo, chequeDate: source.chequeDate,
        chequeAmount: source.chequeAmount, partyName: source.partyName, entryNo: source.entryNo,
        entryDate: source.date, status: status[last.type], lastId: last.id, lastDate: last.date,
        bankAccount: last.type === "receipt" ? "" : last.bankAccount };
    });
  }

  function findCheque(current, line, type) {
    const matches = current.filter((item) => key(item.chequeNo) === key(text(line.chequeNo)) &&
      item.chequeDate === date(line.chequeDate) && paise(item.chequeAmount) === paise(amount(line.amount)) &&
      (!line.partyName || key(item.partyName) === key(text(line.partyName))) &&
      (type !== "bounce" || !line.entryNo || [item.entryNo, item.id, item.lastId].includes(text(line.entryNo))));
    if (matches.length !== 1) throw new Conflict("Match one shared cheque by number, cheque date, amount and party.");
    return matches[0];
  }

  function allocation(line, id) {
    const billAmount = amount(line.billAmount), paid = amount(line.paid), received = amount(line.received);
    return { id, invoiceNo: text(line.invoiceNo), invoiceType: text(line.invoiceType) || "Sales",
      invoiceDate: line.invoiceDate ? date(line.invoiceDate) : "", billAmount, paid, received,
      balance: pdcAllocationBalance(billAmount, paid, received), remark: text(line.remark, 500), cvRid: text(line.cvRid) };
  }

  function normalBounce(record, line, rowId, postings, linked) {
    const entryNo = text(line.entryNo);
    const chequeNo = text(line.chequeNo);
    const partyName = text(line.partyName);
    const chequeDate = date(line.chequeDate);
    const principal = paise(amount(line.amount));
    if (!entryNo || !chequeNo || !partyName || !record.bankAccount || !principal || chequeDate > record.date) {
      throw new TypeError("Enter the bank voucher, cheque number, party, amount and cheque date.");
    }
    const matches = [];
    for (const kind of ["bank-deposit", "bank-withdrawal"]) {
      for (const voucher of journal.listReportVouchers(kind)) {
        if (voucher.reversal || key(voucher.bankAccount) !== key(record.bankAccount) ||
            ![voucher.id, voucher.voucherNo].includes(entryNo)) continue;
        let running = 0;
        for (const source of voucher.lines) {
          const booked = paise(running + source.amount) - paise(running);
          running += source.amount;
          if (booked === principal && key(source.accountHead || source.headId) === key(partyName) &&
              (source.voucherNo ? source.voucherNo === chequeNo :
                voucher.lines.length === 1 && voucher.refNo === chequeNo)) matches.push({ voucher, source, kind });
        }
      }
    }
    if (matches.length !== 1) throw new Conflict("Match one active bank voucher line by entry number, cheque reference, bank, party and amount.");
    const [{ voucher, source, kind }] = matches;
    if (record.date < voucher.date) throw new TypeError("Use a bounce date on or after the bank voucher date.");
    if (activeNormalBounce.get(voucher.id, source.id, source.id) ||
        linked.some(({ voucherId, lineId }) => voucherId === voucher.id && lineId === source.id)) {
      throw new Conflict("This Normal cheque has already bounced.");
    }
    linked.push({ voucherId: voucher.id, lineId: source.id });
    const signed = kind === "bank-deposit" ? principal : -principal;
    const serviceChargeBank = amount(line.serviceChargeBank);
    const serviceChargeParty = amount(line.serviceChargeParty);
    postings.push([voucher.bankAccount, -signed - paise(serviceChargeBank)], [source.accountHead || source.headId, signed + paise(serviceChargeParty)],
      ["Bank Charges", paise(serviceChargeBank)], ["Cheque Bounce Charges", -paise(serviceChargeParty)]);
    return { id: rowId, type: "Normal", voucherId: voucher.id, entryNo: voucher.voucherNo || voucher.id,
      chequeNo, chequeDate, partyName: source.accountHead || source.headId, entryDate: voucher.date,
      amount: principal / 100, serviceChargeBank, serviceChargeParty };
  }

  function post(type, { id, header, lines }, postedBy) {
    const request = JSON.stringify({ type, header, lines, postedBy });
    return transaction(() => {
      const existing = find.get(id);
      if (existing) {
        if (existing.request !== request) throw new Conflict("PDC ID already belongs to a different posting.");
        return snapshot(existing);
      }
      if (!kinds.includes(type)) throw new TypeError("Invalid PDC transaction type.");
      const record = { id, type, date: date(header.date), postedBy, postedAt: new Date().toISOString(), lines: [] };
      for (const field of ["entryNo", "refNo", "time", "preparedBy", "preparedByCode", "receivedBy", "receivedByCode",
        "partyCode", "partyName", "chequeNo", "bankAccount", "bankName", "bouncedChequeId", "reasonForRepresent", "remark"]) {
        record[field] = text(header[field], field === "remark" ? 500 : 120);
      }
      record.bankAccount ||= record.bankName;
      record.bankName = record.bankAccount;
      const current = type === "pdcRequest" ? [] : cheques();
      const linked = [];
      const linkedNormal = [];
      const postings = [];
      if (allocations.has(type)) {
        record.chequeDate = date(header.chequeDate);
        record.chequeAmount = amount(header.chequeAmount);
        if (!record.partyName || !paise(record.chequeAmount)) throw new TypeError("Enter the party and cheque amount.");
        if (initial.has(type) && !record.chequeNo) {
          throw new TypeError("Enter the cheque number.");
        }
        if (initial.has(type) && current.some((cheque) => cheque.direction === type &&
          key(cheque.chequeNo) === key(record.chequeNo) && cheque.chequeDate === record.chequeDate &&
          key(cheque.partyName) === key(record.partyName))) throw new Conflict("This cheque is already recorded.");
        record.lines = lines.map((line, index) => allocation(line, `${id}-${index + 1}`));
        if (paise(pdcFinancials(record).totalAmount) > paise(record.chequeAmount)) {
          throw new TypeError("Invoice allocations exceed the cheque amount.");
        }
        if (initial.has(type)) linked.push(id);
      } else {
        let selected = lines;
        if (type === "request") {
          const [bounceId, lineId] = record.bouncedChequeId.split(":");
          const bounce = find.get(bounceId || "");
          const sourceLine = bounce?.kind === "bounce" && !bounce.reversal && snapshot(bounce).lines.find((line) => line.id === lineId);
          if (!sourceLine) throw new Conflict("Select an active bounced cheque.");
          selected = [{ chequeId: sourceLine.chequeId, bounceId, entryNo: sourceLine.entryNo }];
        }
        if (!selected.length) throw new TypeError("Choose at least one cheque.");
        const savedLines = selected.map((line, index) => {
          if (type === "bounce" && line.type === "Normal") return normalBounce(record, line, `${id}-${index + 1}`, postings, linkedNormal);
          if (type === "bounce" && line.type && line.type !== "PDC") throw new TypeError("This bounce must reference a shared PDC cheque.");
          const cheque = ["request", "clearance"].includes(type)
            ? current.find((item) => item.id === line.chequeId)
            : findCheque(current, line, type);
          if (!cheque || !transition[type].includes(cheque.status) ||
            (type === "request" && line.bounceId !== cheque.lastId) ||
            (type === "clearance" && line.submissionId !== cheque.lastId)) throw new Conflict("This cheque is no longer eligible for the selected action.");
          if (record.date < cheque.lastDate || (type === "clearance" && record.date < cheque.chequeDate)) {
            throw new TypeError("Use a date on or after the previous cheque event and, for clearance, the cheque date.");
          }
          const bank = ["clearance", "bounce"].includes(type) ? cheque.bankAccount : record.bankAccount;
          if (!bank || key(bank) === key(cheque.partyName) ||
              (type === "bounce" && key(record.bankAccount) !== key(bank)) ||
              (type === "submission" && cheque.bankAccount && key(bank) !== key(cheque.bankAccount))) {
            throw new Conflict("Use the bank account linked to the cheque.");
          }
          if (type === "clearance" && record.bankAccount && key(record.bankAccount) !== key(bank)) throw new Conflict("Clear cheques from the same bank account.");
          if (type === "clearance") record.bankAccount = record.bankName = bank;
          const principal = paise(cheque.chequeAmount) * (cheque.direction === "receipt" ? 1 : -1);
          if (type === "clearance") postings.push([bank, principal], [cheque.partyName, -principal]);
          const serviceChargeBank = type === "bounce" ? amount(line.serviceChargeBank) : 0;
          const serviceChargeParty = type === "bounce" ? amount(line.serviceChargeParty) : 0;
          if (type === "bounce") {
            if (cheque.status === "Cleared") postings.push([bank, -principal], [cheque.partyName, principal]);
            postings.push([bank, -paise(serviceChargeBank)], ["Bank Charges", paise(serviceChargeBank)],
              [cheque.partyName, paise(serviceChargeParty)], ["Cheque Bounce Charges", -paise(serviceChargeParty)]);
          }
          linked.push(cheque.id);
          return { id: `${id}-${index + 1}`, chequeId: cheque.id, chequeNo: cheque.chequeNo, chequeDate: cheque.chequeDate,
            entryDate: cheque.entryDate, entryNo: cheque.entryNo || cheque.id, partyName: cheque.partyName,
            amount: cheque.chequeAmount, type: "PDC", serviceChargeBank, serviceChargeParty };
        });
        if (type === "request") {
          const [line] = savedLines;
          const bounce = snapshot(find.get(selected[0].bounceId));
          Object.assign(record, { requestEntryNo: line.entryNo, requestEntryDate: bounce.date,
            chequeDate: line.chequeDate, chequeAmount: line.amount, party: line.partyName, reason: `Bounced cheque ${line.chequeNo}` });
        } else record.lines = savedLines;
      }
      if (new Set(linked).size !== linked.length) throw new Conflict("Use each cheque only once per entry.");
      record.totalAmount = pdcFinancials(record).totalAmount;
      insert.run(id, type, request, JSON.stringify(record));
      for (const cheque of linked) link.run(id, cheque);
      for (const { voucherId, lineId } of linkedNormal) linkNormal.run(id, voucherId, lineId);
      if (postings.length) journal.postDocumentJournalInTransaction({ ...record, kind: `pdc-${type}`,
        reference: record.entryNo || record.refNo || id, label: type === "clearance" ? "Cheque clearance" : "Cheque bounce",
        entries: postings });
      return snapshot(find.get(id));
    });
  }

  function reverse(type, id, audit) {
    return transaction(() => {
      const row = find.get(id);
      if (row?.kind !== type) return null;
      const record = snapshot(row);
      if (record.reversal) {
        if (record.reversal.reason !== audit.reason || record.reversal.reversedBy !== audit.reversedBy) {
          throw new Conflict("This cheque transaction was already reversed.");
        }
        return record;
      }
      const linked = documentCheques.all(id);
      if (linked.some((cheque) => events.get(cheque.id)?.id !== id)) {
        throw new Conflict("Reverse the later cheque transaction first.");
      }
      const reversal = { ...audit, reversedAt: new Date().toISOString() };
      mark.run(JSON.stringify(reversal), id);
      journal.reverseDocumentJournalInTransaction(`pdc-${type}`, id, reversal);
      return snapshot(find.get(id));
    });
  }

  return { post, reverse, hasNormalBounce: (id) => Boolean(activeNormalBounce.get(id, null, null)),
    list: (type) => transaction(() => ({ documents: list.all(type).map(snapshot), cheques: cheques() })),
    get(type, id) { const row = find.get(id); return row?.kind === type ? snapshot(row) : null; } };
}
