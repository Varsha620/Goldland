import { createHash } from "node:crypto";

const text = (value) => String(value ?? "").trim();
const hash = (value) => createHash("sha256").update(value).digest("hex");
const canonical = (value) => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value;

function paise(value, label) {
  const amount = Math.round(Number(value || 0) * 100);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error(`Invalid ${label} in the browser export.`);
  return amount;
}

export function planLegacyOrderImport(input) {
  const state = input?.state ?? input;
  const customerMap = input?.state ? input.customerMap ?? {} : {};
  if (!state || !Array.isArray(state.salesOrders) || !["orderAdvances", "orderAdvanceRefunds"].every((key) => Array.isArray(state[key] ?? [])) ||
      !customerMap || typeof customerMap !== "object" || Array.isArray(customerMap)) throw new Error("Use a Goldland browser order export.");
  const aliases = new Map();
  const sourceIds = new Set();
  const orders = state.salesOrders.filter((source) => source?.saved !== false).map((source) => {
    const reference = text(source.entryNo || source.refNo || source.billNo);
    const sourceId = text(source.id || reference);
    const originalCustomer = text(source.customerId || source.customerCode);
    const customerId = text(Object.hasOwn(customerMap, originalCustomer) ? customerMap[originalCustomer] : originalCustomer);
    if (!sourceId || !reference || !customerId || sourceIds.has(sourceId)) throw new Error("Each legacy order needs a unique ID, order number, and matching shared customer.");
    if (!source.sections || !["sales", "exchange", "return"].every((key) => Array.isArray(source.sections[key]))) {
      throw new Error(`Order ${reference} lacks the original item sections.`);
    }
    sourceIds.add(sourceId);
    const id = hash(`legacy-order:${sourceId}`);
    const order = { ...source, id, entryNo: reference, customerId, revision: 0, type: "Sales Order" };
    const entry = { sourceId, order, requestId: hash(`legacy-order-request:${sourceId}`), digest: hash(JSON.stringify(canonical(order))),
      netPaise: paise(source.paymentBreakup?.cash, "base cash") + paise(source.adjustments?.card, "base card") };
    for (const alias of new Set([source.id, source.entryNo, source.refNo, source.billNo].map(text).filter(Boolean))) {
      if (!aliases.has(alias)) aliases.set(alias, new Set());
      aliases.get(alias).add(entry);
    }
    return entry;
  });
  const movements = [];
  for (const [type, rows] of [["advance", state.orderAdvances ?? []], ["refund", state.orderAdvanceRefunds ?? []]]) {
    const seen = new Set();
    for (const source of rows) {
      const keys = [source.orderId, source.orderEntryNo || source.pickOrder, source.orderRefNo].map(text).filter(Boolean);
      const matches = new Set(keys.flatMap((key) => [...(aliases.get(key) ?? [])]));
      if (matches.size !== 1) throw new Error("An advance or refund has a missing or ambiguous order link.");
      const [entry] = matches;
      const sourceId = text(source.id) || (text(source.entryNo || source.refNo) && `${entry.sourceId}:${text(source.entryNo || source.refNo)}`);
      if (!sourceId || seen.has(sourceId)) throw new Error("Each advance or refund needs a unique source ID or receipt number.");
      seen.add(sourceId);
      const amount = paise(type === "refund" ? source.refundAmount : source.advanceAmount || source.totalAmount, type);
      if (!amount) throw new Error(`Legacy ${type} for order ${entry.order.entryNo} has no amount.`);
      const draft = { ...source, orderId: entry.order.id, orderEntryNo: entry.order.entryNo,
        orderRefNo: entry.order.refNo || "", ...(type === "refund" ? { refundAmount: amount / 100 } : { advanceAmount: amount / 100 }) };
      movements.push({ sourceId, id: hash(`legacy-order-${type}:${sourceId}`), orderId: entry.order.id, type, draft,
        digest: hash(JSON.stringify(canonical(draft))) });
      entry.netPaise += type === "refund" ? -amount : amount;
    }
  }
  if (orders.some(({ netPaise }) => !Number.isSafeInteger(netPaise) || netPaise < 0)) throw new Error("A legacy order has a negative or unsupported advance balance.");
  return { orders, movements };
}
