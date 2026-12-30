function defaultRefineryIssueLine() {
  return normalizeRefineryIssueLine({
    qty: 0,
    gross: 0,
    stone: 0,
    rate: activeGoldRate()
  });
}

function normalizeRefineryIssueLine(line = {}) {
  return normalizeRefineryIssueLineValues({ ...line, id: line.id || crypto.randomUUID(), rate: line.rate ?? activeGoldRate() });
}

function defaultRefineryIssue() {
  const refiner = refinerOptions()[0] || "";
  return normalizeRefineryIssue({
    entryNo: `NR${String(((state?.refineryIssues || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    expectedTouch: 0,
    metalType: "Gold",
    refinerName: refiner,
    preparedBy: state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remark: "",
    lines: []
  });
}

function normalizeRefineryIssue(record = {}) {
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "NR00001",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    expectedTouch: Number(record.expectedTouch || 0),
    metalType: record.metalType || "Gold",
    refinerName: record.refinerName || refinerOptions()[0] || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remark: record.remark || "",
    lines: (record.lines || []).map(normalizeRefineryIssueLine)
  };
}

function refineryIssueFinancials(record = {}) {
  return refineryIssueFinancialsValues({ ...record, lines: (record.lines || []).map(normalizeRefineryIssueLine) });
}

function refineryPendingOptions() {
  const issues = state?.refineryIssues || [];
  return issues.map((issue) => ({
    id: issue.id,
    label: `${issue.entryNo}${issue.refinerName ? ` - ${issue.refinerName}` : ""}`
  }));
}

function selectedRefineryIssue(issueId) {
  return (state?.refineryIssues || []).find((issue) => issue.id === issueId || issue.entryNo === issueId) || null;
}

function selectedRefineryReturn(issueId) {
  const issue = selectedRefineryIssue(issueId);
  return (state?.refineryReturns || []).find((record) =>
    record.pendingIssueId === issueId ||
    record.pendingIssueId === issue?.id ||
    record.pendingIssueId === issue?.entryNo
  ) || null;
}

function defaultRefineryReturnLine(source = {}) {
  return normalizeRefineryReturnLine({
    itemName: source.itemName || "",
    issuedWeight: Number(source.issuedWeight ?? source.net ?? 0),
    meltingLoss: 0,
    receivedWeight: Number(source.receivedWeight ?? source.net ?? 0),
    bottleStockWeight: 0,
    testWeight: 0,
    reissueWeight: 0
  });
}

function normalizeRefineryReturnLine(line = {}) {
  return normalizeRefineryReturnLineValues({ ...line, id: line.id || crypto.randomUUID() });
}

function defaultRefineryReturn() {
  const issue = (state?.refineryIssues || [])[0];
  return normalizeRefineryReturn({
    entryNo: `RR${String(((state?.refineryReturns || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    pendingIssueId: issue?.id || "",
    preparedBy: state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remark: "",
    lines: issue ? issue.lines.map(defaultRefineryReturnLine) : []
  });
}

function normalizeRefineryReturn(record = {}) {
  const issue = selectedRefineryIssue(record.pendingIssueId);
  const sourceLines = Array.isArray(record.lines) ? record.lines : issue?.lines?.map(defaultRefineryReturnLine) || [];
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "RR00001",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    pendingIssueId: record.pendingIssueId || issue?.id || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remark: record.remark || "",
    lines: sourceLines.map(normalizeRefineryReturnLine)
  };
}

function refineryReturnFinancials(record = {}) {
  return refineryReturnFinancialsValues({ ...record, lines: (record.lines || []).map(normalizeRefineryReturnLine) });
}

function defaultRefineryFinalLine(source = {}) {
  return normalizeRefineryFinalLine({
    itemName: source.itemName || "",
    receivedWeight: Number(source.receivedWeight ?? source.net ?? 0),
    acidingLoss: 0,
    testWeight: Number(source.testWeight ?? source.receivedWeight ?? source.net ?? 0),
    touch: 0,
    bottleStockWeight: Number(source.bottleStockWeight || 0),
    rate: activeGoldRate()
  });
}

function normalizeRefineryFinalLine(line = {}) {
  return normalizeRefineryFinalLineValues({ ...line, id: line.id || crypto.randomUUID(), rate: line.rate ?? activeGoldRate() });
}

function defaultRefineryFinalReturn() {
  const returnRecord = (state?.refineryReturns || [])[0];
  const issue = selectedRefineryIssue(returnRecord?.pendingIssueId);
  return normalizeRefineryFinalReturn({
    entryNo: `FR${String(((state?.refineryFinalReturns || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    pendingIssueId: issue?.id || returnRecord?.pendingIssueId || "",
    expectedTouch: issue?.expectedTouch || 0,
    diffTouch: 0,
    preparedBy: state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remark: "",
    refinerCharge: 0,
    addition: 0,
    discount: 0,
    cashPaid: 0,
    lines: returnRecord?.lines?.length ? returnRecord.lines.map(defaultRefineryFinalLine) : issue?.lines?.map(defaultRefineryFinalLine) || []
  });
}

function normalizeRefineryFinalReturn(record = {}) {
  const returnRecord = (state?.refineryReturns || []).find((item) => item.pendingIssueId === record.pendingIssueId);
  const issue = selectedRefineryIssue(record.pendingIssueId);
  const sourceLines = Array.isArray(record.lines) ? record.lines : returnRecord?.lines?.map(defaultRefineryFinalLine) || issue?.lines?.map(defaultRefineryFinalLine) || [];
  const expectedTouch = Number(record.expectedTouch ?? issue?.expectedTouch ?? 0);
  const lines = sourceLines.map(normalizeRefineryFinalLine);
  const touchWeight = sumField(lines,"testWeight");
  const avgTouch = touchWeight ? lines.reduce((sum,line)=>sum+line.testWeight*line.touch,0)/touchWeight : 0;
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "FR00001",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    pendingIssueId: record.pendingIssueId || issue?.id || "",
    expectedTouch,
    diffTouch: workflowRound(expectedTouch - avgTouch),
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remark: record.remark || "",
    refinerCharge: Number(record.refinerCharge || 0),
    addition: Number(record.addition || 0),
    discount: Number(record.discount || 0),
    cashPaid: Number(record.cashPaid || 0),
    lines
  };
}

function refineryFinalFinancials(record = {}) {
  return refineryFinalFinancialsValues({ ...record, lines: (record.lines || []).map(normalizeRefineryFinalLine) });
}

function defaultMeltingIssueLine() {
  return normalizeMeltingIssueLine({
    qty: 0,
    gross: 0,
    stone: 0,
    rate: activeGoldRate()
  });
}

function normalizeMeltingIssueLine(line = {}) {
  return normalizeMeltingIssueLineValues({ ...line, id: line.id || crypto.randomUUID(), rate: line.rate ?? activeGoldRate() });
}

function defaultMeltingIssue() {
  return normalizeMeltingIssue({
    entryNo: `MI${String(((state?.meltingIssues || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    issueType: "Melting",
    refinerName: refinerOptions()[0] || "",
    preparedBy: state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    lines: []
  });
}

function normalizeMeltingIssue(record = {}) {
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "MI00001",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    issueType: record.issueType || "Melting",
    refinerName: record.refinerName || refinerOptions()[0] || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    lines: (record.lines || []).map(normalizeMeltingIssueLine)
  };
}

function meltingIssueFinancials(record = {}) {
  const lines = (record.lines || []).map(normalizeMeltingIssueLine);
  return {
    qty: sumField(lines, "qty"),
    gross: sumField(lines, "gross"),
    stone: sumField(lines, "stone"),
    issueWeight: sumField(lines, "net"),
    issueAmount: dmdMoneySum(lines.map(line=>line.amount||0))
  };
}

function meltingPendingOptions(selected = "") {
  const closed = new Set((state?.meltingReturns || []).map(({ pendingIssueId }) => pendingIssueId));
  return (state?.meltingIssues || []).filter((issue) =>
    !sharedWorkspace || issue.id === selected || (!closed.has(issue.id) && !closed.has(issue.entryNo))
  ).map((issue) => ({
    id: issue.id,
    label: `${issue.entryNo}${issue.refinerName ? ` - ${issue.refinerName}` : ""}`
  }));
}

function selectedMeltingIssue(issueId) {
  return (state?.meltingIssues || []).find((issue) => issue.id === issueId || issue.entryNo === issueId) || null;
}

function defaultMeltingReturnLine(source = {}) {
  return normalizeMeltingReturnLine({
    itemName: source.itemName || "",
    issuedWeight: Number(source.issuedWeight ?? source.net ?? 0),
    meltingLoss: 0,
    testWeight: Number(source.testWeight ?? source.net ?? 0),
    receivedWeight: Number(source.receivedWeight ?? source.net ?? 0),
    touch: 0,
    rate: Number(source.rate || activeGoldRate() || 0),
    bottleStockWeight: 0
  });
}

function normalizeMeltingReturnLine(line = {}) {
  return normalizeMeltingReturnLineValues({ ...line, id: line.id || crypto.randomUUID(), rate: line.rate ?? activeGoldRate() });
}

function defaultMeltingReturn() {
  const issue = sharedWorkspace ? selectedMeltingIssue(meltingPendingOptions()[0]?.id) : (state?.meltingIssues || [])[0];
  return normalizeMeltingReturn({
    entryNo: `MR${String(((state?.meltingReturns || []).length || 0) + 1).padStart(5, "0")}`,
    refNo: "",
    date: new Date().toLocaleDateString("en-GB"),
    time: nowTime(),
    pendingIssueId: issue?.id || "",
    preparedBy: state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remark: "",
    refinerCharge: 0,
    addition: 0,
    discount: 0,
    cashPaid: 0,
    lines: issue ? issue.lines.map(defaultMeltingReturnLine) : []
  });
}

function normalizeMeltingReturn(record = {}) {
  const issue = selectedMeltingIssue(record.pendingIssueId);
  const sourceLines = Array.isArray(record.lines) ? record.lines : issue?.lines?.map(defaultMeltingReturnLine) || [];
  return {
    ...record,
    id: record.id || crypto.randomUUID(),
    entryNo: record.entryNo || "MR00001",
    refNo: record.refNo || "",
    date: record.date || new Date().toLocaleDateString("en-GB"),
    time: record.time || nowTime(),
    pendingIssueId: record.pendingIssueId || issue?.id || "",
    preparedBy: record.preparedBy || state?.staffs?.[0]?.name || (sharedWorkspace ? sharedStaff?.username : seed.staffs[0]?.name) || "",
    remark: record.remark || "",
    refinerCharge: Number(record.refinerCharge || 0),
    addition: Number(record.addition || 0),
    discount: Number(record.discount || 0),
    cashPaid: Number(record.cashPaid || 0),
    lines: sourceLines.map(normalizeMeltingReturnLine)
  };
}

function meltingReturnFinancials(record = {}) {
  return meltingReturnFinancialsValues({ ...record, lines: (record.lines || []).map(normalizeMeltingReturnLine) });
}

