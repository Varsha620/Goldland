let sharedSchemePending = null;

async function loadSharedSchemes() {
  const { masters, members, collections, closures } = await sharedRequest("/api/pilot/schemes");
  state.schemeMasters = masters;
  state.schemes = members;
  state.schemeCollections = collections.filter((record) => !record.reversal);
  state.schemeClosures = closures.filter((record) => !record.reversal);
  sharedSchemeVoucherHistory = { collection: collections, closure: closures };
}

let sharedSchemeVoucherHistory = { collection: [], closure: [] };

async function writeSharedScheme(command) {
  if (sharedBusy) return;
  sharedSchemePending ||= { view: schemeView, command: structuredClone(command) };
  sharedBusy = true;
  try {
    const { record } = await sharedRequest("/api/pilot/schemes", "POST", sharedSchemePending.command);
    const { kind, reason } = sharedSchemePending.command;
    sharedSchemePending = null;
    if (kind === "collection") schemeCollectionDraft = record;
    if (kind === "closure") schemeClosureDraft = record;
    if (kind === "master") selectedSchemeMasterId = reason ? "" : record.schemeId;
    if (kind === "member") selectedSchemeMemberId = reason ? "" : record.memberId;
    sharedStatus = reason ? "Scheme entry reversed." : "Shared scheme entry saved.";
    await loadSharedSchemes();
  } catch (error) {
    if ([400, 403, 404, 409, 413, 415].includes(error.status)) sharedSchemePending = null;
    sharedStatus = sharedSchemePending ? `${error.message} Retry Save or Delete to confirm this scheme entry.` : error.message;
    if (error.status === 409) {
      try { await loadSharedSchemes(); } catch { /* Preserve the original conflict message. */ }
    }
  } finally {
    sharedBusy = false;
    render();
  }
}

function saveSharedSchemeDirectory(kind, record, selected) {
  const previous = kind === "master" ? state.schemeMasters.find((item) => item.schemeId === selected) :
    state.schemes.find((item) => item.memberId === selected);
  return writeSharedScheme({ id: crypto.randomUUID(), kind, record, version: previous?.version || 0, target: selected || "" });
}

function promptSharedSchemeReversal(kind, target, version = 0) {
  if (sharedSchemePending) return writeSharedScheme();
  return openModal("Reverse scheme entry", "Enter the reason for reversing this entry.",
    `<input type="hidden" name="kind" value="${escapeHtml(kind)}" />
     <input type="hidden" name="target" value="${escapeHtml(target)}" />
     <input type="hidden" name="version" value="${version}" />
     <label><span>Reason</span><input name="reason" maxlength="500" required /></label>`, "Reverse", "reverseSharedScheme");
}

function sharedSchemeBook(memberId, bookNumber = "") {
  const id = memberId.trim().toUpperCase(), book = bookNumber.trim().toUpperCase();
  const member = state.schemes.find((item) => item.memberId === id || item.books?.some((line) => line.book === (book || id)));
  if (!member) return null;
  const enrollment = member.books.find((line) => line.book === (book || id)) || member.books[0];
  return enrollment && { ...member, ...enrollment, active: member.enrollmentActive && enrollment.active };
}

function openSharedSchemeVoucher(kind) {
  const vouchers = sharedSchemeVoucherHistory[kind];
  if (!vouchers.length) return toast("No shared scheme vouchers found.");
  const options = vouchers.map((record) => `<option value="${escapeHtml(record.id)}">${escapeHtml(
    `${record.voucherNo} · ${record.date} · ${[...new Set(record.lines.map((line) => line.accountHead))].join(", ")}${record.reversal ? " · Reversed" : ""}`
  )}</option>`).join("");
  return openModal(kind === "collection" ? "Scheme Collection" : "Scheme Close Entry", "Choose a saved voucher.",
    `<input type="hidden" name="kind" value="${kind}" /><label><span>Voucher</span><select name="id">${options}</select></label>`,
    "Open", "openSharedSchemeVoucher");
}
