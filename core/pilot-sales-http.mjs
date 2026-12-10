import { SaleConflict } from "./sales-store.mjs";
import { readToken, reply } from "./staff-auth-http.mjs";
import { printPilotInvoice } from "./pilot-invoice-print.mjs";
import { WorkOrderConflict } from "./work-order-store.mjs";
import { JournalConflict } from "./journal-store.mjs";

const salesPath = "/api/pilot/sales";
const previewPath = "/api/pilot/sale-preview";
const stockPath = "/api/pilot/stock-intakes";
const intakePreviewPath = "/api/pilot/stock-intake-preview";
const sharedRatePath = "/api/pilot/shared-rate";
const workOrderPath = "/api/pilot/work-orders";
const workDocumentPath = /^\/api\/pilot\/work-orders\/([a-zA-Z0-9_-]{1,64})(\/return)?$/;
const reconciliationPath = "/api/pilot/reconciliation";
const stockRegisterPath = "/api/pilot/stock-register";
const purchasePath = "/api/pilot/purchases";
const purchaseDocumentPath = /^\/api\/pilot\/purchases\/([a-zA-Z0-9_-]{1,64})$/;
const journalPath = "/api/pilot/journal";
const journalDocumentPath = /^\/api\/pilot\/journal\/([a-zA-Z0-9_-]{1,64})$/;
const correctionPath = "/api/pilot/stock-weight-corrections";
const correctionReversePath = /^\/api\/pilot\/stock-weight-corrections\/([a-zA-Z0-9_-]{1,64})\/reverse$/;
const stockDocumentPath = /^\/api\/pilot\/stock-documents\/(purchase-return|stock-adjustment)(?:\/([a-zA-Z0-9_-]{1,64})(\/reverse)?)?$/;
const stockHistoryPath = "/api/pilot/stock-history";
const savedIntakePath = /^\/api\/pilot\/stock-intakes\/([a-zA-Z0-9_-]{1,64})$/;
const salePath = /^\/api\/pilot\/sales\/([a-zA-Z0-9_-]{1,64})(\/(?:reverse|print))?$/;
const saleIdPattern = /^[a-zA-Z0-9_-]{1,64}$/;
const maxBodyBytes = 16384;

async function readBody(req, limit = maxBodyBytes) {
  const length = Number(req.headers["content-length"]);
  if (!Number.isInteger(length) || length < 1 || length > limit) return null;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  if (body.length !== length) return null;
  try {
    const value = JSON.parse(body.toString("utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function validBarcodes(barcodes, limit = 100) {
  return Array.isArray(barcodes) && barcodes.length > 0 && barcodes.length <= limit &&
    barcodes.every((barcode) => typeof barcode === "string" && barcode.trim() && barcode.length <= 100) &&
    new Set(barcodes.map((barcode) => barcode.trim().toUpperCase())).size === barcodes.length;
}

function isPosting(body) {
  return body && Object.keys(body).every((key) => ["id", "barcodes", "quote", "payment", "customerId", "discountPaise"].includes(key)) &&
    typeof body.id === "string" && saleIdPattern.test(body.id) &&
    typeof body.quote === "string" && /^[a-f0-9]{64}$/.test(body.quote) &&
    validBarcodes(body.barcodes);
}

function isReversal(body) {
  return body && Object.keys(body).length === 1 &&
    typeof body.reason === "string" && body.reason.trim() && body.reason.length <= 500;
}

function isStockIntake(body) {
  if (!body || Object.keys(body).length !== 4 ||
      typeof body.id !== "string" || !saleIdPattern.test(body.id) ||
      (body.kind !== "opening" && body.kind !== "receipt") ||
      typeof body.reference !== "string" || !body.reference.trim() || body.reference.length > 100 ||
      !Array.isArray(body.tags) || body.tags.length > (body.kind === "opening" ? 500 : 50)) return false;
  return validBarcodes(body.tags.map((tag) => tag?.barcode), 500);
}

function isCorrection(body) {
  return body && Object.keys(body).length === 7 &&
    typeof body.id === "string" && saleIdPattern.test(body.id) && validBarcodes([body.barcode]) &&
    typeof body.reason === "string" && body.reason.trim() && body.reason.length <= 500 &&
    ["expectedGrossUnits", "expectedStoneUnits", "grossUnits", "stoneUnits"]
      .every((key) => Number.isSafeInteger(body[key]) && body[key] >= 0);
}

function isStockDocument(body, kind) {
  const header = body?.header;
  const returns = kind === "purchase-return";
  const allowed = returns ? ["reference", "date", "supplierId", "paymentMode", "location"] :
    ["reference", "date", "entryNo", "time", "preparedBy", "reason"];
  return body && Object.keys(body).length === 3 && typeof body.id === "string" && saleIdPattern.test(body.id) &&
    header && Object.keys(header).length === allowed.length &&
    allowed.every((key) => typeof header[key] === "string" && header[key].length <= 500) &&
    header.date.trim() && (returns ? header.supplierId.trim() && ["Cash", "Credit"].includes(header.paymentMode) : header.reason.trim()) &&
    Array.isArray(body.lines) && validBarcodes(body.lines.map((line) => line?.barcode), 50);
}

export function createPilotSalesRoutes({ auth, sales, origin }) {
  return async function handlePilotSales(req, res, pathname) {
    const match = salePath.exec(pathname ?? "");
    const listing = pathname === salesPath && req.method === "GET";
    const posting = pathname === salesPath && !listing;
    const preview = pathname === previewPath;
    const receiving = pathname === stockPath;
    const intakePreview = pathname === intakePreviewPath;
    const settingRate = pathname === sharedRatePath;
    const issuingWork = pathname === workOrderPath;
    const workMatch = workDocumentPath.exec(pathname ?? "");
    const workRequest = issuingWork || Boolean(workMatch);
    const reporting = pathname === reconciliationPath;
    const readingStock = pathname === stockRegisterPath;
    const postingPurchase = pathname === purchasePath;
    const purchaseMatch = purchaseDocumentPath.exec(pathname ?? "");
    const postingJournal = pathname === journalPath;
    const journalMatch = journalDocumentPath.exec(pathname ?? "");
    const adjusting = pathname === correctionPath;
    const correctionReverse = correctionReversePath.exec(pathname ?? "");
    const correctionRequest = adjusting || Boolean(correctionReverse);
    const stockDocument = stockDocumentPath.exec(pathname ?? "");
    const writingDocument = stockDocument && (stockDocument[3] || (!stockDocument[2] && req.method === "POST"));
    const readingHistory = pathname === stockHistoryPath;
    const intakeMatch = savedIntakePath.exec(pathname ?? "");
    const stockRequest = receiving || intakePreview || settingRate || workRequest || reporting || postingJournal ||
      Boolean(journalMatch) || correctionRequest || Boolean(intakeMatch) || postingPurchase || Boolean(purchaseMatch) || Boolean(stockDocument);
    if (!posting && !listing && !match && !preview && !stockRequest && !readingStock && !readingHistory) return false;
    const reversal = match?.[2] === "/reverse";
    const method = posting || preview || receiving || intakePreview || reversal || correctionRequest || issuingWork || postingJournal || postingPurchase ||
      workMatch?.[2] || writingDocument || (settingRate && req.method === "POST") ? "POST" : "GET";
    const token = readToken(req);
    const staff = auth.getStaff(token);
    if (!staff) {
      reply(res, 401, { error: "Sign in to continue." });
      return true;
    }
    if (req.method !== method) {
      res.setHeader("Allow", method);
      reply(res, 405, { error: "Method not allowed." });
      return true;
    }
    if (staff.role !== "admin" && (staff.role !== "billing" || reversal || stockRequest)) {
      reply(res, 403, { error: "Your staff role cannot perform this action." });
      return true;
    }

    let sale;
    try {
      if (readingHistory) {
        const barcode = new URL(req.url, origin).searchParams.get("barcode");
        if (!validBarcodes([barcode])) {
          reply(res, 400, { error: "Enter a barcode." });
        } else {
          const history = sales.getBarcodeHistory(barcode);
          reply(res, history ? 200 : 404, history ? { history } : { error: "Barcode not found." });
        }
        return true;
      } else if (stockDocument && method === "GET") {
        const [, kind, id] = stockDocument;
        if (id) {
          const document = sales.getStockDocument(kind, id);
          reply(res, document ? 200 : 404, document ? { document } : { error: "Stock document not found." });
        } else {
          reply(res, 200, { documents: sales.listStockDocuments(kind) });
        }
        return true;
      } else if (purchaseMatch) {
        const purchase = sales.getPurchase(purchaseMatch[1]);
        reply(res, purchase ? 200 : 404, purchase ? { purchase } : { error: "Purchase invoice not found." });
        return true;
      } else if (listing) {
        reply(res, 200, { sales: sales.listSales() });
        return true;
      } else if (readingStock) {
        reply(res, 200, { stock: sales.getStockRegister() });
        return true;
      } else if (reporting) {
        reply(res, 200, { reconciliation: sales.getReconciliation() });
        return true;
      } else if (journalMatch) {
        const journal = sales.getJournal(journalMatch[1]);
        reply(res, journal ? 200 : 404, journal ? { journal } : { error: "Journal voucher not found." });
        return true;
      } else if (workMatch && method === "GET") {
        const workOrder = sales.getWorkOrder(workMatch[1]);
        reply(res, workOrder ? 200 : 404, workOrder ? { workOrder } : { error: "Work order not found." });
        return true;
      } else if (settingRate && method === "GET") {
        reply(res, 200, { rate: sales.getSharedRate() });
        return true;
      } else if (intakeMatch) {
        const intake = sales.getStockIntake(intakeMatch[1]);
        if (intake) reply(res, 200, { intake });
        else reply(res, 404, { error: "Stock intake not found." });
        return true;
      } else if (method === "GET") {
        sale = sales.getSale(match[1]);
        if (match[2] === "/print" && sale?.lines) {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(printPilotInvoice(sale));
          return true;
        }
      } else {
        if (req.headers.origin !== origin) {
          reply(res, 403, { error: "Request origin is invalid." });
          return true;
        }
        if (req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
          reply(res, 415, { error: "Send JSON data." });
          return true;
        }
        const body = await readBody(req, receiving || intakePreview ? 524288 : maxBodyBytes);
        const currentStaff = auth.getStaff(token);
        if (currentStaff?.username !== staff.username || currentStaff.role !== staff.role) {
          reply(res, 401, { error: "Sign in to continue." });
          return true;
        }
        if (stockDocument) {
          const [, kind, id] = stockDocument;
          if (id ? !isReversal(body) : !isStockDocument(body, kind)) {
            reply(res, 400, { error: "Invalid stock document." });
          } else {
            const document = id
              ? sales.reverseStockDocument(kind, id, { reason: body.reason.trim(), reversedBy: staff.username })
              : sales.postStockDocument(kind, { ...body, postedBy: staff.username });
            reply(res, document ? 200 : 404, document ? { document } : { error: "Stock document not found." });
          }
          return true;
        } else if (postingPurchase) {
          const amounts = body?.amounts;
          const keys = ["addition", "discount", "cess", "tdsTcs", "roundOff", "cashPayment"];
          if (!body || Object.keys(body).length !== 5 || typeof body.id !== "string" || !saleIdPattern.test(body.id) ||
              typeof body.supplierId !== "string" || !body.supplierId.trim() || body.supplierId.length > 120 ||
              typeof body.reference !== "string" || !body.reference.trim() || body.reference.length > 100 ||
              !Array.isArray(body.lines) || !validBarcodes(body.lines.map((line) => line?.barcode), 50) ||
              !amounts || Object.keys(amounts).some((key) => !keys.includes(key) || !Number.isFinite(amounts[key]))) {
            reply(res, 400, { error: "Invalid tagged purchase invoice." });
          } else {
            const purchase = sales.postPurchase({ ...body, reference: body.reference.trim(), postedBy: staff.username });
            reply(res, 200, { purchase });
          }
          return true;
        } else if (postingJournal) {
          if (!body || Object.keys(body).length !== 4 || typeof body.id !== "string" || !saleIdPattern.test(body.id) ||
              typeof body.date !== "string" || typeof body.reference !== "string" || !body.reference.trim() ||
              body.reference.length > 120 || !Array.isArray(body.lines) || body.lines.length < 2 || body.lines.length > 100) {
            reply(res, 400, { error: "Invalid journal voucher request." });
          } else {
            const journal = sales.postJournal({ id: body.id, date: body.date, reference: body.reference.trim(),
              lines: body.lines, postedBy: staff.username });
            reply(res, 200, { journal });
          }
          return true;
        } else if (workRequest) {
          const common = body && typeof body.id === "string" && saleIdPattern.test(body.id) && validBarcodes(body.barcodes);
          const validIssue = issuingWork && common && Object.keys(body).length === 4 &&
            ["sample", "polishing"].includes(body.kind) && typeof body.party === "string" &&
            body.party.trim() && body.party.length <= 120;
          const validReturn = workMatch && common && Object.keys(body).length === 2;
          if (!(validIssue || validReturn)) {
            reply(res, 400, { error: "Invalid work order request." });
            return true;
          }
          const document = validIssue
            ? sales.issueWorkOrder({ id: body.id, kind: body.kind, party: body.party.trim(), barcodes: body.barcodes, postedBy: staff.username })
            : sales.returnWorkOrderTags({ id: body.id, orderId: workMatch[1], barcodes: body.barcodes, postedBy: staff.username });
          reply(res, document ? 200 : 404, document ? { workOrder: document } : { error: "Work order not found." });
          return true;
        } else if (settingRate) {
          if (!body || Object.keys(body).length !== 1 || !Number.isSafeInteger(body.ratePaise) || body.ratePaise <= 0) {
            reply(res, 400, { error: "Enter a positive shared rate." });
          } else {
            reply(res, 200, { rate: sales.setSharedRate({ ratePaise: body.ratePaise, postedBy: staff.username }) });
          }
          return true;
        } else if (correctionRequest) {
          if (adjusting && isCorrection(body)) {
            reply(res, 200, { correction: sales.adjustStockWeight({ ...body, postedBy: staff.username }) });
          } else if (correctionReverse && isReversal(body)) {
            const correction = sales.reverseStockWeight({ id: correctionReverse[1], reason: body.reason, reversedBy: staff.username });
            if (correction) reply(res, 200, { correction });
            else reply(res, 404, { error: "Stock correction not found." });
          } else reply(res, 400, { error: "Invalid stock correction request." });
          return true;
        } else if (receiving || intakePreview) {
          if (!isStockIntake(body)) reply(res, 400, { error: "Invalid stock intake request." });
          else if (intakePreview) reply(res, 200, { preview: sales.previewStockIntake({ ...body, postedBy: staff.username }) });
          else reply(res, 200, { intake: sales.recordStockIntake({ ...body, postedBy: staff.username }) });
          return true;
        } else if (preview && body && Object.keys(body).length === 1 && validBarcodes(body.barcodes)) {
          reply(res, 200, { preview: sales.previewSale(body.barcodes) });
          return true;
        } else if (posting && isPosting(body)) {
          sale = sales.postSale({ ...body, postedBy: staff.username });
        } else if (reversal && isReversal(body)) {
          sale = sales.reverseSale({ id: match[1], reason: body.reason, reversedBy: staff.username });
        } else {
          reply(res, 400, { error: "Invalid pilot invoice request." });
          return true;
        }
      }
      if (sale?.lines) reply(res, 200, { sale });
      else reply(res, 404, { error: "Pilot invoice not found." });
    } catch (error) {
      if (error instanceof SaleConflict || error instanceof WorkOrderConflict || error instanceof JournalConflict) reply(res, 409, { error: error.message });
      else if ((receiving || intakePreview || posting || correctionRequest || postingJournal || postingPurchase || writingDocument) &&
               (error instanceof TypeError || error instanceof RangeError)) reply(res, 400, { error: error.message });
      else throw error;
    }
    return true;
  };
}
