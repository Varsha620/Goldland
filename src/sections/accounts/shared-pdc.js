let sharedPdcPending = null;
let sharedPdcCheques = [];

async function loadSharedPdcRecords(type = pdcTypeFromView(pdcView)) {
  const { documents, cheques } = await sharedRequest(`/api/pilot/pdc/${type}`);
  state[pdcStorageKey(type)] = documents;
  sharedPdcCheques = cheques;
  if (type === "request") {
    const { documents: bounces } = await sharedRequest("/api/pilot/pdc/bounce");
    state.pdcChequeBounces = bounces;
  }
  return documents;
}

function showSharedPdc(record) {
  const screen = record.type === "clearance" ? "submission" : record.type;
  pdcDrafts[screen] = { ...normalizePdcRecord({ ...record, type: screen }, screen), sharedSaved: true,
    sharedType: record.type, reversal: record.reversal };
  sharedStatus = `${record.type === "clearance" ? "Cheque clearance" : pdcTitle(record.type)} ${record.reversal ? "reversed" : "saved"}.`;
}

async function postSharedPdc(type, body, id = "") {
  if (sharedBusy) return;
  sharedBusy = true;
  sharedPdcPending ||= { type, path: `/api/pilot/pdc/${type}${id ? `/${encodeURIComponent(id)}/reverse` : ""}`,
    body: structuredClone(body), view: pdcView };
  try {
    const { path, body: pendingBody } = sharedPdcPending;
    const { document: record } = await sharedRequest(path, "POST", pendingBody);
    sharedPdcPending = null;
    await loadSharedPdcRecords();
    showSharedPdc(record);
  } catch (error) {
    if ([400, 403, 404, 409, 413, 415].includes(error.status)) sharedPdcPending = null;
    sharedStatus = sharedPdcPending ? `${error.message} Use Save, Delete or Search to retry this cheque transaction.` : error.message;
  } finally {
    sharedBusy = false;
    render();
  }
}

function promptSharedPdcReverse(type, id) {
  return openModal("Reverse cheque transaction", "Enter the reason for reversing this posting.",
    `<input type="hidden" name="target" value="${escapeHtml(`${type}:${id}`)}" />
     <label><span>Reason</span><input name="reason" maxlength="500" required /></label>`, "Reverse", "reverseSharedPdc");
}

async function sharedPdcSearch(type) {
  sharedBusy = true;
  try {
    const records = await loadSharedPdcRecords(type);
    const clearances = type === "submission" ? (await sharedRequest("/api/pilot/pdc/clearance")).documents : [];
    const choices = [...records, ...clearances];
    if (!choices.length) {
      sharedStatus = "No shared cheque transactions found.";
      return render();
    }
    const options = choices.map((record) => `<option value="${escapeHtml(`${record.type}:${record.id}`)}">${escapeHtml(
      `${record.type === "clearance" ? "Clearance" : pdcTitle(record.type)} · ${record.entryNo || record.refNo || record.chequeNo || record.lines[0]?.chequeNo || record.id} · ${record.date}${record.reversal ? " · Reversed" : ""}`
    )}</option>`).join("");
    return openModal("Find cheque transaction", "Choose a saved transaction and action.",
      `<label><span>Transaction</span><select name="target">${options}</select></label>
       <label><span>Action</span><select name="command"><option value="open">Open</option>
         ${type === "submission" ? '<option value="clear">Confirm clearance</option>' : ""}
         <option value="reverse">Reverse</option></select></label>`, "Continue", "openSharedPdc");
  } catch (error) {
    sharedStatus = error.message;
    render();
  } finally {
    sharedBusy = false;
  }
}

function promptSharedPdcClearance(submission) {
  const eligible = sharedPdcCheques.filter((item) => item.lastId === submission.id && item.status === "Submitted");
  if (!eligible.length) {
    sharedStatus = "Choose a bank submission with a cheque still awaiting clearance.";
    return render();
  }
  const choices = eligible.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(`${item.chequeNo} · ${item.partyName} · ${money(item.chequeAmount)}`)}</option>`).join("");
  return openModal("Confirm bank clearance", "Record the date the bank cleared the cheque.",
    `<input type="hidden" name="submissionId" value="${escapeHtml(submission.id)}" />
     <label><span>Cheque</span><select name="chequeId">${choices}</select></label>
     <label><span>Clearance date</span><input type="date" name="date" value="${toDateInputValue(new Date())}" required /></label>`,
    "Confirm clearance", "clearSharedPdc");
}

async function sharedPdcAction(action, source) {
  if (sharedBusy) return;
  const type = pdcTypeFromView(pdcView);
  const path = `/api/pilot/pdc/${type}`;
  if (sharedPdcPending) {
    if (/^(save|delete|search)-pdc-(?!line)/.test(action)) return postSharedPdc(sharedPdcPending.type);
    return;
  }
  if (action.startsWith("print-pdc-")) return window.print();
  if (action.startsWith("search-pdc-")) return sharedPdcSearch(type);
  if (action === `new-pdc-${type}`) {
    sharedStatus = "";
    return resetPdcAction(type);
  }
  if (action === `delete-pdc-${type}`) {
    const record = pdcDraft(type);
    if (!record.sharedSaved) return resetPdcAction(type);
    if (!record.reversal) return promptSharedPdcReverse(type, record.id);
    return;
  }
  if (action === `save-pdc-${type}`) {
    const draft = pdcDraft(type);
    if (draft.sharedSaved) {
      sharedStatus = "Choose New to start another cheque transaction.";
      return render();
    }
    const { id, lines, entry, ...header } = normalizePdcRecord(draft, type);
    return postSharedPdc(type, { id, header, lines });
  }
  try {
    const record = action === "load-pdc-receipt"
      ? (await sharedRequest(`${path}/${encodeURIComponent(source.dataset.recordId)}`)).document
      : (await loadSharedPdcRecords(type))[0];
    if (record) showSharedPdc(record);
    else return resetPdcAction(type);
  } catch (error) {
    sharedStatus = error.message;
  }
  render();
}
