const path = "/api/pilot/stock-intakes";
const get = (suffix) => document.getElementById(`pilot-stock${suffix ? "-" + suffix : ""}`);
const panel = get("");
const status = get("status");
const form = get("form");
const fields = get("fields");
const tags = get("tags");
const template = get("tag");
const add = get("add");
const retry = get("retry");
const rateForm = get("rate");
const importForm = get("import");
const importPost = get("import-post");
const workForm = get("work");
const workSummary = get("work-summary");
const reconcile = get("reconcile");
const reconciliation = get("reconciliation");
let staff;
let sessionEnded;
let pending;
let busy = false;
let validatedImport;

function storageKey() {
  return `goldland-pilot-stock:${staff.username}`;
}

function remember(value) {
  pending = value;
  try {
    if (pending) sessionStorage.setItem(storageKey(), JSON.stringify(pending));
    else sessionStorage.removeItem(storageKey());
  } catch {
    // A pending intake can still be retried in this tab.
  }
}

function updateButtons() {
  fields.disabled = busy || Boolean(pending);
  retry.hidden = !pending;
  retry.disabled = busy;
  add.disabled = tags.children.length >= 50;
  rateForm.hidden = busy || Boolean(pending);
  importForm.hidden = busy || Boolean(pending);
  importPost.hidden = !validatedImport;
  for (const row of tags.children) row.querySelector("[data-remove-tag]").disabled = tags.children.length <= 1;
}

function addTag() {
  tags.append(template.content.cloneNode(true));
  updateButtons();
}

function resetForm() {
  form.reset();
  tags.replaceChildren();
  addTag();
}

function scaledDecimal(value, decimals, label) {
  const match = /^(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(value.trim());
  const fraction = match?.[2] ?? match?.[3] ?? "";
  if (!match || fraction.length > decimals) throw new Error(`Enter ${label} with up to ${decimals} decimal places.`);
  const scaled = Number((match[1] ?? "0") + fraction.padEnd(decimals, "0"));
  if (!Number.isSafeInteger(scaled)) throw new Error(`${label} is too large.`);
  return scaled;
}

function readTag(row) {
  const value = (name) => row.querySelector(`[name="${name}"]`).value;
  const rate = value("ratePaise").trim();
  return {
    barcode: value("barcode").trim(),
    itemName: value("itemName").trim(),
    grossUnits: scaledDecimal(value("grossUnits"), 4, "gross weight"),
    stoneUnits: scaledDecimal(value("stoneUnits"), 4, "stone weight"),
    ...(rate ? { ratePaise: scaledDecimal(rate, 2, "metal rate") } : { sharedRate: true }),
    vaBasisPoints: scaledDecimal(value("vaBasisPoints"), 2, "value addition"),
    stoneChargePaise: scaledDecimal(value("stoneChargePaise"), 2, "stone charge"),
    taxBasisPoints: scaledDecimal(value("taxBasisPoints"), 2, "tax"),
    cessBasisPoints: scaledDecimal(value("cessBasisPoints"), 2, "cess")
  };
}

export function setStockStaff(account, onSessionEnded) {
  staff = account?.role === "admin" ? account : null;
  sessionEnded = onSessionEnded;
  panel.hidden = !staff;
  pending = null;
  validatedImport = null;
  busy = false;
  workSummary.textContent = "";
  reconciliation.replaceChildren();
  workForm.reset();
  selectWorkAction("issue");
  resetForm();
  if (!staff) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey()));
    if (saved?.id && Array.isArray(saved.tags)) pending = saved;
  } catch {
    // Start with a new form if no pending intake can be read.
  }
  status.textContent = pending ? `Posting was not confirmed for ${pending.reference}. Retry to check the result.` : "";
  form.hidden = Boolean(pending);
  updateButtons();
}

async function post() {
  if (!staff || busy || !pending) return;
  const account = staff;
  const request = pending;
  busy = true;
  status.textContent = "Posting tagged stock…";
  updateButtons();
  try {
    const response = await fetch(path, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request)
    });
    if (staff !== account) return;
    if (response.status === 401) {
      sessionEnded();
      return;
    }
    const result = await response.json();
    if (staff !== account) return;
    if (!response.ok) {
      if (response.status !== 400 && response.status !== 409) throw new Error("Stock posting failed");
      remember(null);
      form.hidden = false;
      status.textContent = result.error;
      return;
    }
    remember(null);
    form.hidden = false;
    resetForm();
    status.textContent = `Stock reference ${result.intake.reference} posted with ${result.intake.tags.length} tagged item(s).`;
  } catch {
    if (staff === account) status.textContent = `Posting was not confirmed for ${request.reference}. Retry the same intake.`;
  } finally {
    if (staff === account) {
      busy = false;
      updateButtons();
    }
  }
}

add.addEventListener("click", addTag);
retry.addEventListener("click", post);
tags.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-tag]");
  if (!button || tags.children.length <= 1) return;
  button.closest(".pilot-stock-tag").remove();
  updateButtons();
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!staff || busy || pending) return;
  try {
    remember({
      id: crypto.randomUUID(),
      kind: form.elements.kind.value,
      reference: form.elements.reference.value.trim(),
      tags: Array.from(tags.children, readTag)
    });
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  return post();
});

async function setupRequest(endpoint, createBody, onSuccess) {
  if (!staff || busy || pending) return;
  const account = staff;
  busy = true;
  try {
    const body = await createBody();
    if (staff !== account) return;
    const response = await fetch(endpoint, body === undefined ? undefined : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    if (staff !== account) return;
    if (response.status === 401) {
      sessionEnded();
      return;
    }
    const result = await response.json();
    if (staff !== account) return;
    if (!response.ok) throw new Error(result.error || "Stock setup could not be saved.");
    onSuccess(result, body);
  } catch (error) {
    if (staff === account) status.textContent = error.message;
  } finally {
    if (staff === account) {
      busy = false;
      updateButtons();
    }
  }
}

rateForm.addEventListener("submit", (event) => {
  event.preventDefault();
  return setupRequest("/api/pilot/shared-rate", () => ({
    ratePaise: scaledDecimal(rateForm.elements.rate.value, 2, "metal rate")
  }), ({ rate }) => {
    status.textContent = `Shared metal rate saved at ₹${(rate.ratePaise / 100).toFixed(2)} per gram.`;
  });
});

importForm.addEventListener("input", () => {
  validatedImport = null;
  updateButtons();
});
importForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const file = importForm.elements.file.files[0];
  const reference = importForm.elements.reference.value.trim();
  validatedImport = null;
  updateButtons();
  return setupRequest("/api/pilot/stock-intake-preview", async () => {
    if (!file || file.size > 524288) throw new Error("Choose an opening-stock JSON file of up to 512 KB.");
    const tags = JSON.parse(await file.text());
    if (!Array.isArray(tags)) throw new Error("The opening-stock file must contain a JSON array of tags.");
    return { id: crypto.randomUUID(), kind: "opening", reference, tags };
  }, ({ preview }, body) => {
    if (file !== importForm.elements.file.files[0] || reference !== importForm.elements.reference.value.trim()) return;
    validatedImport = body;
    status.textContent = `${preview.count} tag(s) validated. Confirm to post opening stock.`;
  });
});
importPost.addEventListener("click", () => {
  if (!staff || !validatedImport || pending || busy) return;
  remember(validatedImport);
  validatedImport = null;
  return post();
});

function selectWorkAction(action) {
  get("issue-fields").hidden = action !== "issue";
  get("return-id").hidden = action !== "return";
  get("work-barcodes").hidden = action === "open";
}

workForm.addEventListener("change", (event) => {
  if (event.target.name === "action") selectWorkAction(event.target.value);
});
workForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = workForm.elements;
  const action = fields.action.value;
  const id = fields.order.value.trim();
  const base = "/api/pilot/work-orders";
  const order = `${base}/${encodeURIComponent(id)}`;
  const barcodes = fields.barcodes.value.split(/\r?\n/).map((code) => code.trim()).filter(Boolean);
  const endpoint = action === "issue" ? base : action === "return" ? `${order}/return` : order;
  return setupRequest(endpoint, () => {
    if (action === "issue") return { id, barcodes, kind: fields.kind.value, party: fields.party.value.trim() };
    if (action === "return") return { id: fields.returnId.value.trim(), barcodes };
    return undefined;
  }, ({ workOrder }) => {
    const measure = ({ count, netUnits }) => `${count} tag(s), ${(netUnits / 10000).toFixed(4)} g net`;
    const { issued, returned, pending } = workOrder.reconciliation;
    status.textContent = "";
    workSummary.textContent = `${workOrder.id} · ${workOrder.party} · Issued ${measure(issued)} · Returned ${measure(returned)} · Pending ${measure(pending)}`;
  });
});

reconcile.addEventListener("click", () => setupRequest("/api/pilot/reconciliation", () => undefined, ({ reconciliation: report }) => {
  const rupees = (paise) => `₹${(paise / 100).toFixed(2)}`;
  const { sales, stock, paymentTotalsPaise, exceptions } = report;
  const lines = [
    `${sales.posted} posted invoices · ${sales.reversed} reversed · ${rupees(sales.invoicedPaise)} invoiced`,
    `${rupees(sales.receivedPaise)} received · ${rupees(sales.duePaise)} due · ${rupees(sales.refundDuePaise)} refund due`,
    `Cash ${rupees(paymentTotalsPaise.cash)} · Google Pay ${rupees(paymentTotalsPaise.gpay)} · Card ${rupees(paymentTotalsPaise.card)} · Bank ${rupees(paymentTotalsPaise.bank)} · Other ${rupees(paymentTotalsPaise.other)}`,
    `${stock.tags} stock tags · ${stock.availableTags} available · ${stock.soldTags} sold · ${stock.pendingWorkTags} with Work Orders`,
    ...(report.journalBalances ?? []).map((row) =>
      `Journal · ${row.account} · Debit ${rupees(row.debitPaise)} · Credit ${rupees(row.creditPaise)} · Balance ${rupees(row.balancePaise)}`),
    ...exceptions.map(({ source, issue }) => `${source} · ${issue}`)
  ];
  const items = lines.map((line) => {
    const item = document.createElement("li");
    item.textContent = line;
    return item;
  });
  reconciliation.replaceChildren(...items);
  status.textContent = "";
}));
