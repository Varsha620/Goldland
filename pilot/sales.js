const salesPath = "/api/pilot/sales";
const get = (id) => document.getElementById(`pilot-sales${id ? "-" + id : ""}`);
const panel = get("");
const status = get("status");
const controls = get("controls");
const previewForm = get("preview");
const reopenForm = get("reopen");
const reverseForm = get("reverse");
const postButton = get("post");
const summary = get("summary");
const paymentFields = get("payment");
const printLink = get("print");
const priceFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

let staff;
let sessionEnded;
let draft;
let invoice;

function readPayment() {
  const payment = {};
  for (const field of paymentFields.querySelectorAll("input")) {
    const input = field.value.trim();
    if (field.name === "reference") {
      payment.reference = input;
      continue;
    }
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(input || "0");
    if (!match) throw new Error("Enter payment amounts with up to two decimal places.");
    const amount = Number(match[1] + (match[2] ?? "").padEnd(2, "0"));
    if (!Number.isSafeInteger(amount)) throw new Error("Payment amount is too large.");
    payment[field.name] = amount;
  }
  return payment;
}

function clearPayment() {
  for (const field of paymentFields.querySelectorAll("input")) field.value = "";
  paymentFields.hidden = true;
}

function draftKey() {
  return `goldland-pilot-draft:${staff.username}`;
}

function savedDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey()));
    return typeof saved?.id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(saved.id) &&
      Array.isArray(saved.barcodes) && typeof saved.quote === "string" && saved.submitted === true ? saved : null;
  } catch {
    return null;
  }
}

function rememberDraft(value) {
  draft = value;
  try {
    if (value) sessionStorage.setItem(draftKey(), JSON.stringify(value));
    else sessionStorage.removeItem(draftKey());
  } catch {
    // The invoice ID remains available in the current tab when storage is disabled.
  }
}

export function setSalesStaff(account, onSessionEnded) {
  staff = account;
  sessionEnded = onSessionEnded;
  panel.hidden = !staff;
  controls.disabled = false;
  invoice = null;
  summary.hidden = true;
  printLink.hidden = true;
  clearPayment();
  reverseForm.hidden = true;
  previewForm.reset();
  reopenForm.reset();
  reverseForm.reset();
  draft = staff ? savedDraft() : null;
  postButton.hidden = !draft;
  previewForm.hidden = Boolean(draft);
  if (draft) {
    reopenForm.elements.invoiceId.value = draft.id;
    previewForm.elements.barcodes.value = draft.barcodes.join("\n");
    status.textContent = `Posting was not confirmed for invoice ${draft.id}. Reopen it or retry posting.`;
  } else {
    status.textContent = "Type the item's barcode to load its stock details.";
  }
}

async function send(path, body) {
  const options = body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  };
  const response = await fetch(path, options);
  if (response.status === 401) {
    const error = new Error("Your session ended.");
    error.status = 401;
    throw error;
  }
  const payload = await response.json();
  if (!response.ok) {
    const error = new Error(payload.error || "The invoice request failed.");
    error.status = response.status;
    throw error;
  }
  return payload;
}

function showSummary(details) {
  invoice = details.id ? details : null;
  get("heading").textContent = invoice ? `Invoice ${invoice.id}` : "Invoice preview";
  const lines = details.lines.map((line) => {
    const item = document.createElement("li");
    const label = line.itemName ? `${line.itemName} (${line.barcode})` : line.barcode;
    item.textContent = `${label} · Gross ${line.gross?.toFixed(4) ?? "—"} g · Stone ${line.stone?.toFixed(4) ?? "—"} g · Net ${line.net.toFixed(4)} g · ${priceFormat.format(line.amount)}`;
    return item;
  });
  get("lines").replaceChildren(...lines);
  get("total").textContent = `Invoice total ${priceFormat.format(details.totalPaise / 100)}`;
  if (invoice?.payment) {
    const { receivedPaise, balancePaise, label } = invoice.payment;
    get("total").textContent += ` · Received ${priceFormat.format(receivedPaise / 100)} · Balance ${priceFormat.format(balancePaise / 100)} (${label})`;
  }
  printLink.hidden = !invoice;
  if (invoice) printLink.href = `${salesPath}/${encodeURIComponent(invoice.id)}/print`;
  get("audit").textContent = invoice?.reversal
    ? `Reversed by ${invoice.reversal.reversedBy}. Reason: ${invoice.reversal.reason}`
    : invoice ? `Posted by ${invoice.postedBy}.` : "";
  reverseForm.reset();
  reverseForm.hidden = !invoice || Boolean(invoice.reversal) || staff.role !== "admin";
  summary.hidden = false;
}

async function run(action, fallback) {
  if (!staff || controls.disabled) return;
  const account = staff;
  controls.disabled = true;
  try {
    const apply = await action();
    if (staff === account) apply();
  } catch (error) {
    if (staff !== account) return;
    if (error.status === 401) sessionEnded();
    else status.textContent = error.status && error.status < 500 ? error.message : fallback;
  } finally {
    if (staff === account) controls.disabled = false;
  }
}

function previewTypedBarcodes() {
  if (!staff || controls.disabled || draft) return;
  const barcodes = previewForm.elements.barcodes.value.split(/\r?\n/).map((code) => code.trim()).filter(Boolean);
  if (!barcodes.length) return;
  postButton.hidden = true;
  summary.hidden = true;
  reverseForm.hidden = true;
  return run(async () => {
    const { preview } = await send("/api/pilot/sale-preview", { barcodes });
    return () => {
      draft = { id: crypto.randomUUID(), barcodes, quote: preview.quote };
      showSummary(preview);
      paymentFields.hidden = false;
      postButton.hidden = false;
      status.textContent = "Check the total, then post the invoice.";
    };
  }, "Could not preview this invoice. Try again.");
}

previewForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!draft?.submitted && !controls.disabled) draft = null;
  return previewTypedBarcodes();
});
previewForm.elements.barcodes.addEventListener("change", previewTypedBarcodes);

previewForm.elements.barcodes.addEventListener("input", () => {
  if (draft?.submitted) return;
  draft = null;
  postButton.hidden = true;
  if (!invoice) summary.hidden = true;
  paymentFields.hidden = true;
});

postButton.addEventListener("click", () => {
  if (!draft || controls.disabled) return;
  const { id, barcodes, quote } = draft;
  let payment;
  try {
    payment = draft.payment ?? readPayment();
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  return run(async () => {
    rememberDraft({ id, barcodes, quote, payment, submitted: true });
    paymentFields.hidden = true;
    previewForm.hidden = true;
    reopenForm.elements.invoiceId.value = id;
    status.textContent = `Posting invoice ${id}…`;
    let result;
    try {
      result = await send(salesPath, { id, barcodes, quote, payment });
    } catch (error) {
      if (error.status === 409 || error.status === 400) {
        return () => {
          rememberDraft(null);
          previewForm.hidden = false;
          postButton.hidden = true;
          summary.hidden = true;
          status.textContent = error.message;
        };
      }
      throw error;
    }
    return () => {
      rememberDraft(null);
      postButton.hidden = true;
      previewForm.reset();
      previewForm.hidden = false;
      clearPayment();
      showSummary(result.sale);
      status.textContent = "Invoice posted.";
    };
  }, `Posting was not confirmed for invoice ${id}. Reopen it or retry posting.`);
});

reopenForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const id = reopenForm.elements.invoiceId.value.trim();
  return run(async () => {
    const { sale } = await send(`${salesPath}/${encodeURIComponent(id)}`);
    return () => {
      if (draft?.id === sale.id) {
        rememberDraft(null);
        postButton.hidden = true;
        previewForm.hidden = false;
      }
      showSummary(sale);
      status.textContent = "Saved invoice reopened.";
    };
  }, "Could not reopen this invoice. Try again.");
});

reverseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!invoice || staff?.role !== "admin" || invoice.reversal) return;
  const id = invoice.id;
  const reason = reverseForm.elements.reason.value;
  return run(async () => {
    const { sale } = await send(`${salesPath}/${encodeURIComponent(id)}/reverse`, { reason });
    return () => {
      showSummary(sale);
      status.textContent = "Invoice reversed. The tags are available again.";
    };
  }, `Reversal was not confirmed for invoice ${id}. Reopen it to check.`);
});
