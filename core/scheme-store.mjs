import { schemeInvestment, schemeWeight } from "../src/shared/scheme-calculations.js";
import { validJournalDate } from "./journal-store.mjs";

const paise = (value) => Math.round(Number(value.toFixed(2)) * 100);
const key = (value) => value.trim().toUpperCase();
const text = (value = "", max = 120) => {
  if (typeof value !== "string" || value.length > max) throw new TypeError("Invalid scheme text.");
  return value.trim();
};
const number = (value = 0) => {
  if (!Number.isFinite(value) || value < 0 || value > 1e9) throw new TypeError("Invalid scheme amount or quantity.");
  return value;
};
const date = (value, label) => {
  if (typeof value !== "string" || !validJournalDate(value)) throw new TypeError(`Enter a valid ${label} date.`);
  return value;
};
const fields = (input, names) => Object.fromEntries(names.map((name) => [name, text(input[name], ["address", "narration"].includes(name) ? 500 : 120)]));
const numbers = (input, names) => Object.fromEntries(names.map((name) => [name, number(input[name])]));

export function installSchemes(db, transaction, Conflict, journal) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_scheme_state (
      kind TEXT NOT NULL, id TEXT NOT NULL, snapshot TEXT NOT NULL, version INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (kind, id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_scheme_operations (
      id TEXT PRIMARY KEY, request TEXT NOT NULL, result TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pilot_scheme_vouchers (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, number TEXT COLLATE NOCASE NOT NULL, snapshot TEXT NOT NULL, reversal TEXT,
      UNIQUE (kind, number)
    ) STRICT;
  `);
  const find = db.prepare("SELECT * FROM pilot_scheme_state WHERE kind = ? AND id = ?");
  const list = db.prepare("SELECT * FROM pilot_scheme_state WHERE kind = ? AND removed = 0 ORDER BY rowid");
  const put = db.prepare(`INSERT INTO pilot_scheme_state VALUES (?, ?, ?, 1, 0)
    ON CONFLICT(kind,id) DO UPDATE SET snapshot=excluded.snapshot, version=version+1, removed=0`);
  const remove = db.prepare("UPDATE pilot_scheme_state SET removed = 1, version = version + 1 WHERE kind = ? AND id = ?");
  const operation = db.prepare("SELECT request, result FROM pilot_scheme_operations WHERE id = ?");
  const log = db.prepare("INSERT INTO pilot_scheme_operations VALUES (?, ?, ?)");
  const findVoucher = db.prepare("SELECT * FROM pilot_scheme_vouchers WHERE id = ?");
  const vouchers = db.prepare("SELECT * FROM pilot_scheme_vouchers ORDER BY rowid DESC");
  const insertVoucher = db.prepare("INSERT INTO pilot_scheme_vouchers VALUES (?, ?, ?, ?, NULL)");
  const reverseVoucher = db.prepare("UPDATE pilot_scheme_vouchers SET reversal = ? WHERE id = ?");
  const decode = (row) => ({ ...JSON.parse(row.snapshot), version: row.version });
  const decodeVoucher = (row) => ({ ...JSON.parse(row.snapshot), reversal: JSON.parse(row.reversal ?? "null") });

  function indexedVouchers(rows) {
    const byMember = new Map();
    for (const row of rows) {
      if (row.reversal) continue;
      const voucher = decodeVoucher(row);
      for (const line of voucher.lines) {
        if (!byMember.has(line.headId)) byMember.set(line.headId, []);
        byMember.get(line.headId).push({ ...line, kind: row.kind, date: voucher.date, voucherNo: voucher.voucherNo, voucherId: voucher.id });
      }
    }
    return byMember;
  }

  function memberBalance(member, events) {
    const installments = events.filter((line) => line.kind === "collection");
    const settlements = events.filter((line) => line.kind === "closure");
    const opened = member.schemeLines.reduce((sum, line) => sum + line.opAmount, 0);
    const weight = member.schemeLines.reduce((sum, line) => sum + line.opWeight, 0);
    const books = member.schemeLines.map((book) => {
      const ownSettlements = settlements.filter((line) => line.book === book.book);
      const close = ownSettlements.filter((line) => line.mode === "Close").at(-1);
      return { ...book, ...schemeInvestment(book.opAmount, book.opWeight, installments.filter((line) => line.book === book.book), ownSettlements),
        closeDate: close?.date || "", closeVoucherNo: close?.voucherNo || "" };
    });
    const totals = schemeInvestment(opened, weight, installments, settlements);
    const active = member.enrollmentActive && books.some((book) => book.active);
    const close = settlements.filter((line) => line.mode === "Close").at(-1);
    return { ...member, ...totals, active, schemeStatus: active ? "Active" : "Closed", books,
      ledgerOpeningAmount: opened, ledgerOpeningWeight: weight, closeDate: close?.date || "", closeVoucherNo: close?.voucherNo || "" };
  }

  function read() {
    const rows = vouchers.all();
    const events = indexedVouchers([...rows].reverse());
    return { masters: list.all("master").map(decode),
      members: list.all("member").map(decode).map((member) => memberBalance(member, events.get(member.memberId) || [])),
      collections: rows.filter((row) => row.kind === "collection").map(decodeVoucher),
      closures: rows.filter((row) => row.kind === "closure").map(decodeVoucher) };
  }

  function saveMaster(input) {
    const record = { ...fields(input, ["schemeId", "schemeName", "schemeHead", "schemeCash"]),
      ...numbers(input, ["amount", "noOfEmi", "emiAmount", "minEmi", "maxEmi", "collectionDay"]),
      periodFrom: date(input.periodFrom, "scheme start"), periodTo: date(input.periodTo, "scheme end"),
      active: input.active !== false, disableAfterPeriod: input.disableAfterPeriod === true };
    record.schemeId = key(record.schemeId);
    if (!record.schemeId || !record.schemeName || record.periodTo < record.periodFrom) throw new TypeError("Enter a scheme ID, name and valid period.");
    return record;
  }

  function saveMember(input, masters, otherMembers) {
    const record = { ...fields(input, ["memberId", "member", "address", "place", "city", "area", "mobile", "nomineeName",
      "relationMobile", "relation", "idProof", "collectionAgent"]), enrollmentActive: input.active !== false };
    record.memberId = key(record.memberId);
    if (!record.memberId || !record.member || !Array.isArray(input.schemeLines) || !input.schemeLines.length || input.schemeLines.length > 20) {
      throw new TypeError("Enter a member and at least one scheme enrollment.");
    }
    const usedBooks = new Set(otherMembers.flatMap((member) => member.schemeLines.map((line) => line.book)));
    record.schemeLines = input.schemeLines.map((line) => {
      const master = masters.find(({ schemeName }) => key(schemeName) === key(text(line?.scheme)));
      const book = key(text(line?.book));
      if (!master || !book) throw new TypeError("Choose a shared scheme and enter a book number.");
      if (usedBooks.has(book)) throw new Conflict("Scheme book number already exists.");
      usedBooks.add(book);
      const values = { schemeId: master.schemeId, scheme: master.schemeName, book, ...numbers(line, ["qty", "opAmount", "opWeight"]),
        joinDate: date(line.joinDate, "joining"), endDate: date(line.endDate, "end"),
        opDate: date(line.opDate || line.joinDate, "opening"), agent: text(line.agent) };
      if (values.endDate < values.joinDate || values.qty <= 0) throw new TypeError("Enter the enrollment quantity and valid dates.");
      return values;
    });
    return { ...record, ...record.schemeLines[0] };
  }

  function saveDirectory(kind, command, state, postedBy, postedAt) {
    const { id, record: input, version, target, reason } = command;
    const recordId = key(text(target || input[kind === "master" ? "schemeId" : "memberId"]));
    const row = find.get(kind, recordId);
    const before = row && !row.removed ? decode(row) : null;
    if ((before?.version ?? 0) !== (version ?? 0)) throw new Conflict("This scheme record changed. Refresh and try again.");
    if (reason && !before) throw new Conflict("This scheme record is already removed.");
    const members = state.members.filter((item) => item.memberId !== recordId);
    const after = reason ? null : kind === "master" ? saveMaster(input) : saveMember(input, state.masters, members);
    if (after && (kind === "member" ? after.memberId : after.schemeId) !== recordId) {
      throw new Conflict("Keep the original scheme or member ID when updating.");
    }
    if (kind === "master") {
      if (after && state.masters.some((item) => item.schemeId !== recordId && key(item.schemeName) === key(after.schemeName))) {
        throw new Conflict("Scheme name already exists.");
      }
      if ((!after || (before && before.schemeName !== after.schemeName)) &&
          state.members.some((member) => member.schemeLines.some((line) => line.schemeId === recordId))) {
        throw new Conflict("This scheme has enrolled members.");
      }
    } else {
      const hasActivity = [...state.collections, ...state.closures].some((voucher) =>
        !voucher.reversal && voucher.lines.some((line) => line.headId === recordId));
      if (hasActivity && (!after || before.member !== after.member ||
          before.schemeLines.some((line) => !after.schemeLines.some((book) => book.book === line.book &&
            book.schemeId === line.schemeId && book.opAmount === line.opAmount && book.opWeight === line.opWeight && book.opDate === line.opDate)) ||
          after.schemeLines.some((line) => line.opAmount && !before.schemeLines.some((book) => book.book === line.book)))) {
        throw new Conflict("Reverse the member’s scheme postings before changing the name, opening balance or posted enrollment.");
      }
      const openingByDate = new Map();
      for (const [member, direction] of [[before, -1], [after, 1]]) {
        if (!member) continue;
        let running = 0;
        for (const book of [...member.schemeLines].sort((a, b) => a.opDate.localeCompare(b.opDate))) {
          const amount = direction * (paise(running + book.opAmount) - paise(running));
          running += book.opAmount;
          if (!amount) continue;
          const postingDate = reason ? "" : book.opDate;
          if (!openingByDate.has(postingDate)) openingByDate.set(postingDate, new Map());
          const entries = openingByDate.get(postingDate);
          entries.set(member.member, (entries.get(member.member) || 0) - amount);
          entries.set("Scheme Opening Balances", (entries.get("Scheme Opening Balances") || 0) + amount);
        }
      }
      for (const [postingDate, entries] of openingByDate) {
        journal.postDocumentJournalInTransaction({ kind: "scheme-opening", id: `${id}:${postingDate}`,
          reference: recordId, label: reason ? "Scheme enrollment reversal" : "Scheme opening balance", postedBy, postedAt,
          date: postingDate, entries: [...entries] });
      }
    }
    if (after) put.run(kind, recordId, JSON.stringify(after));
    else remove.run(kind, recordId);
    return after ? decode(find.get(kind, recordId)) : { id: recordId, reversed: true };
  }

  function postVoucher(kind, { id, record: input }, state, postedBy, postedAt) {
    const collection = kind === "collection";
    const history = collection ? state.collections : state.closures;
    const auto = !collection || input.autoVoucher !== false;
    const next = Math.max(0, ...history.map((voucher) => Number(voucher.voucherNo.replace(/\D/g, "")) || 0)) + 1;
    const voucherNo = auto ? String(next).padStart(5, "0") : text(input.voucherNo);
    if (!voucherNo || history.some((voucher) => key(voucher.voucherNo) === key(voucherNo))) throw new Conflict("Use a unique scheme voucher number.");
    const record = { id, voucherNo, ...fields(input, ["refNo", "time", "preparedBy", "collectedBy", "cashBank", "bankCardType", "costCenter", "narration"]),
      ...numbers(input, ["goldRate", "averageGoldRate"]), date: date(input.date, "voucher"), postedBy, postedAt };
    if (!record.cashBank || !Array.isArray(input.lines) || !input.lines.length || input.lines.length > 50) {
      throw new TypeError("Choose a cash or bank account and add scheme lines.");
    }
    record.voucherDate = date(input.voucherDate || input.date, "voucher");
    record.autoVoucher = auto;
    record.sendSms = input.sendSms === true;
    record.separateVoucher = collection && input.separateVoucher === true;
    const entries = [];
    const used = new Map();
    const runningPaise = new Map();
    record.lines = input.lines.map((line, index) => {
      const member = state.members.find((item) => item.memberId === key(text(line?.headId)));
      const book = member?.books.find((item) => item.book === key(text(line?.book)));
      if (!book?.active || !member.enrollmentActive || key(member.member) === key(record.cashBank)) throw new Conflict("Select an active shared member and book.");
      const master = state.masters.find((item) => item.schemeId === book.schemeId);
      if (!master || (collection && (!master.active || (master.disableAfterPeriod && record.date > master.periodTo)))) {
        throw new Conflict("This scheme is unavailable for collection.");
      }
      if (record.date < book.joinDate || (book.opAmount > 0 && record.date < book.opDate)) throw new Conflict("Use a date on or after the scheme opening.");
      const amount = number(line.amount);
      if (!amount) throw new TypeError("Enter a positive installment or settlement amount.");
      const rate = collection ? number(line.goldRate ?? record.goldRate) : book.averageRate || record.averageGoldRate;
      const weight = collection ? schemeWeight(amount, rate) : number(line.weight) || schemeWeight(amount, rate);
      if (!Number.isFinite(weight)) throw new TypeError("Invalid scheme weight.");
      const mode = collection ? "" : text(line.mode) || "Close";
      const prior = used.get(book.book) || { amount: 0, weight: 0, close: false };
      if (!collection && (!["Close", "Refund"].includes(mode) || prior.close ||
          amount + prior.amount > book.investedAmount + 1e-8 || weight + prior.weight > book.accumulatedWeight + 1e-8)) {
        throw new Conflict("Settlement exceeds the available cash or weight for this book.");
      }
      used.set(book.book, { amount: prior.amount + amount, weight: prior.weight + weight, close: mode === "Close" });
      const memberDelta = runningPaise.get(member.memberId) || 0;
      const nextDelta = memberDelta + (collection ? amount : -amount);
      const bankDelta = paise(member.investedAmount + nextDelta) - paise(member.investedAmount + memberDelta);
      runningPaise.set(member.memberId, nextDelta);
      entries.push([record.cashBank, bankDelta], [member.member, -bankDelta]);
      return { id: `${id}-${index + 1}`, headId: member.memberId, book: book.book, accountHead: member.member,
        schemeId: book.schemeId, amount, weight, remark: text(line.remark, 500), voucherNo,
        ...(collection ? { goldRate: rate, opAmount: book.investedAmount + prior.amount, opWeight: book.accumulatedWeight + prior.weight,
          closingBalance: book.investedAmount + prior.amount + amount }
          : { averageRate: rate, mode, voucherDate: date(line.voucherDate || record.date, "settlement") }) };
    });
    insertVoucher.run(id, kind, voucherNo, JSON.stringify(record));
    journal.postDocumentJournalInTransaction({ ...record, kind: `scheme-${kind}`, reference: voucherNo,
      label: collection ? "Scheme Installment" : "Scheme Refund/Close", entries });
    return decodeVoucher(findVoucher.get(id));
  }

  function undoVoucher(kind, { target, reason }, reversedBy, reversedAt) {
    const row = findVoucher.get(target);
    if (!row || row.kind !== kind) throw new Conflict("Scheme voucher not found.");
    const record = decodeVoucher(row);
    if (record.reversal) {
      if (record.reversal.reason !== reason || record.reversal.reversedBy !== reversedBy) throw new Conflict("Scheme voucher was already reversed.");
      return record;
    }
    const members = new Set(record.lines.map((line) => line.headId));
    const history = vouchers.all();
    const later = history.slice(0, history.findIndex((item) => item.id === target));
    if (later.some((item) => !item.reversal && decodeVoucher(item).lines.some((line) => members.has(line.headId)))) {
      throw new Conflict("Reverse later vouchers for this member before reversing this one.");
    }
    const audit = { reason, reversedBy, reversedAt };
    reverseVoucher.run(JSON.stringify(audit), target);
    journal.reverseDocumentJournalInTransaction(`scheme-${kind}`, target, audit);
    return decodeVoucher(findVoucher.get(target));
  }

  return {
    read: () => transaction(read),
    reportCollections: () => vouchers.all().filter((row) => row.kind === "collection" && !row.reversal).map(decodeVoucher),
    reportSettlements: () => vouchers.all().filter((row) => row.kind !== "collection" && !row.reversal).map(decodeVoucher),
    write(command, postedBy) {
      return transaction(() => {
        const { id, kind } = command;
        const request = JSON.stringify({ command, postedBy });
        const previous = operation.get(id);
        if (previous) {
          if (previous.request !== request) throw new Conflict("Scheme request ID already belongs to a different posting.");
          return JSON.parse(previous.result);
        }
        if (!["master", "member", "collection", "closure"].includes(kind)) throw new TypeError("Invalid scheme operation.");
        const postedAt = new Date().toISOString();
        const reason = text(command.reason, 500);
        const payload = { ...command, reason };
        const result = kind === "master" || kind === "member" ? saveDirectory(kind, payload, read(), postedBy, postedAt) :
          reason ? undoVoucher(kind, payload, postedBy, postedAt) : postVoucher(kind, payload, read(), postedBy, postedAt);
        log.run(id, request, JSON.stringify(result));
        return result;
      });
    }
  };
}
