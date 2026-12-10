function managementPartyWindow(title, type, columns, rowMapper, action) {
  const records = state.parties.filter((party) => party.type === type);
  const selected = records.find((party) => party.id === managementSelection.parties[type]) || records[0];
  const listHeaders = [type === "Refiner" ? "account_ID" : "ID", "Name"];
  const rows = records.map((party) => [
    masterSelectCell(party.customerCode, "party", party.id, type, selected?.id === party.id),
    masterSelectCell(party.name, "party", party.id, type, selected?.id === party.id)
  ]);
  return `
    <section class="panel management-panel master-window">
      <div class="classic-billing-toolbar management-toolbar">
        ${toolbarButton("New", action)}
        ${selected ? toolbarButton("Delete", `delete-party-${selected.id}`) : ""}
        ${toolbarButton("Refresh", "refresh")}
        <span class="toolbar-spacer"></span>
        <strong>${title}</strong>
      </div>
      <div class="master-split">
        <div class="master-list-pane">
          <label class="master-search"><span>${type === "Account" ? "Quick Search" : "Search"}</span><input type="search" placeholder="Search ${type.toLowerCase()}..." /></label>
          ${rows.length ? table(listHeaders, rows) : `<p class="soft-note empty-master">No ${type.toLowerCase()} records added yet.</p>`}
        </div>
        <div class="master-detail-pane">
          <h2>${title}</h2>
          <p class="soft-note">Double-click a record on the left to edit it here.</p>
          ${selected ? partyInlineForm(selected, type) : `<p class="soft-note">Add a ${type.toLowerCase()} record to view details here.</p>`}
        </div>
      </div>
    </section>
  `;
}

function masterSelectCell(value, kind, id, group = "", active = false) {
  return `<span class="master-select-cell ${active ? "active" : ""}" data-master-kind="${kind}" data-master-id="${escapeHtml(id)}" data-master-group="${group}">${escapeHtml(value || "-")}</span>`;
}

function managementRowWithActions(row, editAction, deleteAction) {
  return [
    ...row,
    `<div class="row-actions">
      <button class="icon-action" data-action="${editAction}" title="Edit">Edit</button>
      <button class="icon-action danger" data-action="${deleteAction}" title="Delete">Delete</button>
    </div>`
  ];
}

function inlineMasterForm(handlerName, body, submitText) {
  return `<form class="inline-master-form" data-form="${handlerName}">
    ${body}
    <div class="inline-master-actions">
      <button class="primary">${submitText}</button>
    </div>
  </form>`;
}

function partyInlineForm(party, type) {
  const isCustomer = type === "Customer";
  const isSupplier = type === "Supplier";
  const isSmith = type === "Smith";
  const isRefiner = type === "Refiner";
  const identityName = isCustomer ? "panGst" : "gstin";
  const identityLabel = isCustomer ? "PAN/GST" : "GSTIN";
  return inlineMasterForm("party", `
    <input type="hidden" name="type" value="${type}" />
    <input type="hidden" name="recordId" value="${party.id}" />
    <section class="master-inline-section">
      <div class="master-inline-grid">
        ${input("customerCode", `${type} ID`, party.customerCode, "text", "required")}
        ${input("name", `${type} Name`, party.name, "text", "required")}
        ${select("status", "Status", ["Active", "Inactive"], party.status || "Active")}
      </div>
    </section>
    <section class="master-inline-section">
      <div class="master-inline-grid balance-grid">
        ${input("openingBalance", "Opening Balance", party.openingBalance, "number", "min='0' step='0.01'")}
        ${select("balanceType", "Bal Type", ["Dr", "Cr"], party.balanceType)}
        ${input("opDate", "Opening Date", party.opDate)}
        ${input("openingWeight", "Opening Weight", party.openingWeight, "number", "min='0' step='0.001'")}
        ${select("weightType", "Weight Type", ["Give", "Receive"], party.weightType)}
      </div>
    </section>
    <section class="master-inline-section">
      <div class="master-inline-grid">
        ${input("address", "Address", party.address)}
        ${input("city", "City", party.city)}
        ${input("place", "Place", party.place)}
        ${select("state", "State/Province", ["KERALA", "TAMIL NADU", "KARNATAKA", "OTHER"], party.state)}
        ${select("country", "Country", ["INDIA", "UAE", "OTHER"], party.country)}
        ${input(identityName, identityLabel, isCustomer ? party.panGst : party.gstin)}
        ${isCustomer ? input("pinCode", "PIN Code", party.pinCode) : ""}
        ${isSupplier || isSmith || isRefiner ? input("fax", "Fax", party.fax) : ""}
        ${input("phone", "Phone", party.phone)}
        ${input("mobile", "Mobile", party.mobile)}
        ${input("email", "Email Address", party.email, "email")}
        ${isSupplier || isSmith || isRefiner ? input("website", "Website", party.website) : ""}
        ${isCustomer ? input("aadhaar", "Aadhar", party.aadhaar) : ""}
        ${isCustomer ? select("agent", "Agent", agentNameOptions(), party.agent) : ""}
        ${isCustomer || isSupplier ? input("birthDate", "D-O-Birth", party.birthDate) : ""}
        ${isCustomer || isSupplier ? input("joinDate", "Join", party.joinDate) : ""}
      </div>
    </section>
    ${isSmith ? `<section class="master-inline-section"><div class="master-inline-grid compact-three">
      ${input("touch", "Touch", party.touch, "number", "min='0' step='0.01'")}
      ${input("convTouch", "Conv. Touch", party.convTouch, "number", "min='0' step='0.01'")}
      ${input("wastage", "Wastage", party.wastage, "number", "min='0' step='0.001'")}
    </div></section>` : ""}
  `, `Update ${type}`);
}

function masterReadonlyForm(fields) {
  return `<div class="master-readonly-form">${fields.map((field) => `
    <label class="${field.wide ? "wide" : ""}">
      <span>${field.label}</span>
      <input value="${field.value ?? ""}" readonly />
    </label>`).join("")}</div>`;
}

function partyDetailFields(party, type) {
  const common = [
    { label: `${type} ID`, value: party.customerCode },
    { label: `${type} Name`, value: party.name },
    { label: "Opening Balance", value: moneyValue(party.openingBalance) },
    { label: "Bal Type", value: party.balanceType },
    { label: "Opening Date", value: party.opDate },
    { label: "Opening Weight", value: numericValue(party.openingWeight) },
    { label: "Weight Type", value: party.weightType },
    { label: "Address", value: party.address, wide: true },
    { label: "City", value: party.city },
    { label: "Place", value: party.place },
    { label: "State/Province", value: party.state },
    { label: "Country", value: party.country }
  ];
  if (type === "Customer") {
    return [
      ...common,
      { label: "PAN/GST", value: party.panGst },
      { label: "PIN Code", value: party.pinCode },
      { label: "Phone", value: party.phone },
      { label: "Mobile", value: party.mobile },
      { label: "Email Address", value: party.email },
      { label: "Aadhar", value: party.aadhaar },
      { label: "Agent", value: party.agent },
      { label: "Status", value: party.status },
      { label: "D-O-Birth", value: party.birthDate },
      { label: "Join", value: party.joinDate }
    ];
  }
  const supplierLike = [
    ...common,
    { label: "GSTIN", value: party.gstin },
    { label: "Fax", value: party.fax },
    { label: "Phone", value: party.phone },
    { label: "Mobile", value: party.mobile },
    { label: "Email Address", value: party.email },
    { label: "Website", value: party.website }
  ];
  if (type === "Smith") {
    return [
      ...supplierLike,
      { label: "Touch", value: numericValue(party.touch, 2) },
      { label: "Conv. Touch", value: numericValue(party.convTouch, 2) },
      { label: "Wastage", value: numericValue(party.wastage) },
      { label: "Status", value: party.status },
      { label: "Date", value: party.opDate }
    ];
  }
  if (type === "Refiner") {
    return [...supplierLike, { label: "Status", value: party.status }];
  }
  return [
    ...supplierLike,
    { label: "Status", value: party.status },
    { label: "D-O-Birth", value: party.birthDate },
    { label: "Join", value: party.joinDate }
  ];
}

function employeeDetailFields(employee) {
  return [
    { label: "Employee ID", value: employee.employeeId || employee.staffId },
    { label: "Employee Name", value: employee.name },
    { label: "Designation", value: employee.designation },
    { label: "Opening Balance", value: moneyValue(employee.openingBalance) },
    { label: "Bal Type", value: employee.balanceType },
    { label: "Opening Date", value: employee.opDate },
    { label: "Address", value: employee.address, wide: true },
    { label: "City", value: employee.city },
    { label: "Place", value: employee.place },
    { label: "State/Province", value: employee.state },
    { label: "Country", value: employee.country },
    { label: "Mobile", value: employee.mobile },
    { label: "Point Card No", value: employee.pointCardNo },
    { label: "Basic Salary", value: moneyValue(employee.basicSalary) },
    { label: "TA", value: moneyValue(employee.ta) },
    { label: "DA", value: moneyValue(employee.da) },
    { label: "HRA", value: moneyValue(employee.hra) },
    { label: "Status", value: employee.status },
    { label: "D-O-Birth", value: employee.birthDate },
    { label: "D-O-Join", value: employee.joinDate }
  ];
}

function accountDetailFields(account) {
  return [
    { label: "ID", value: account.accountId },
    { label: "Account Name", value: account.accountName },
    { label: "Alias Name", value: account.aliasName, wide: true },
    { label: "Sub Schedule", value: account.subSchedule },
    { label: "Opening Balance", value: moneyValue(account.openingBalance) },
    { label: "Bal Type", value: account.balanceType },
    { label: "Op Date, Rate", value: account.opDate },
    { label: "Status", value: account.status },
    { label: "Cost Center", value: account.costCenter },
    { label: "Mobile No.", value: account.mobile },
    { label: "Admin ONLY", value: account.adminOnly ? "Yes" : "No" }
  ];
}

function customerColumns() {
  return ["ID", "Name", "Opening Balance", "Bal Type", "Opening Weight", "Weight Type", "Address", "City", "Place", "State/Province", "Country", "PAN/GST", "PIN Code", "Phone", "Mobile", "Email Address", "Aadhar", "Agent", "Status", "D-O-Birth", "Join"];
}

function customerRow(customer) {
  return [
    customer.customerCode,
    customer.name,
    money(customer.openingBalance),
    customer.balanceType,
    grams(customer.openingWeight),
    customer.weightType,
    customer.address || "-",
    customer.city || "-",
    customer.place || "-",
    customer.state,
    customer.country,
    customer.panGst || "-",
    customer.pinCode || "-",
    customer.phone || "-",
    customer.mobile || "-",
    customer.email || "-",
    customer.aadhaar || "-",
    customer.agent || "-",
    customer.status,
    customer.birthDate,
    customer.joinDate
  ];
}

function supplierColumns() {
  return ["ID", "Name", "Opening Balance", "Bal Type", "Opening Weight", "Weight Type", "Address", "City", "Place", "State/Province", "Country", "GSTIN", "Fax", "Phone", "Mobile", "Email Address", "Website", "Status", "D-O-Birth", "Join"];
}

function supplierRow(supplier) {
  return [
    supplier.customerCode,
    supplier.name,
    money(supplier.openingBalance),
    supplier.balanceType,
    grams(supplier.openingWeight),
    supplier.weightType,
    supplier.address || "-",
    supplier.city || "-",
    supplier.place || "-",
    supplier.state,
    supplier.country,
    supplier.gstin || "-",
    supplier.fax || "-",
    supplier.phone || "-",
    supplier.mobile || "-",
    supplier.email || "-",
    supplier.website || "-",
    supplier.status,
    supplier.birthDate,
    supplier.joinDate
  ];
}

function smithColumns() {
  return ["ID", "Name", "Opening Balance", "Bal Type", "Opening Weight", "Weight Type", "Address", "City", "Place", "State/Province", "Country", "GSTIN", "Fax", "Phone", "Mobile", "Email Address", "Website", "Touch", "Conv. Touch", "Wastage", "Status", "Date"];
}

function smithRow(smith) {
  return [
    smith.customerCode,
    smith.name,
    money(smith.openingBalance),
    smith.balanceType,
    grams(smith.openingWeight),
    smith.weightType,
    smith.address || "-",
    smith.city || "-",
    smith.place || "-",
    smith.state,
    smith.country,
    smith.gstin || "-",
    smith.fax || "-",
    smith.phone || "-",
    smith.mobile || "-",
    smith.email || "-",
    smith.website || "-",
    smith.touch,
    smith.convTouch,
    smith.wastage,
    smith.status,
    smith.opDate
  ];
}

function refinerColumns() {
  return ["account_ID", "Name", "Opening Balance", "Bal Type", "Opening Weight", "Weight Type", "Address", "City", "Place", "State/Province", "Country", "GSTIN", "Fax", "Phone", "Mobile", "Email Address", "Website", "Status"];
}

function refinerRow(refiner) {
  return [
    refiner.customerCode,
    refiner.name,
    money(refiner.openingBalance),
    refiner.balanceType,
    grams(refiner.openingWeight),
    refiner.weightType,
    refiner.address || "-",
    refiner.city || "-",
    refiner.place || "-",
    refiner.state,
    refiner.country,
    refiner.gstin || "-",
    refiner.fax || "-",
    refiner.phone || "-",
    refiner.mobile || "-",
    refiner.email || "-",
    refiner.website || "-",
    refiner.status
  ];
}

function employeeColumns() {
  return ["AccID", "Name", "Employee ID", "Employee Name", "Designation", "Opening Balance", "Bal Type", "Op Date", "Address", "City", "Place", "State/Province", "Country", "Mobile", "Point Card No", "Basic Salary", "TA", "DA", "HRA", "Status", "D-O-Birth", "D-O-Join", "Bills Handled", "Sales"];
}

function employeeRow(employee) {
  return [
    employee.staffId,
    employee.name,
    employee.employeeId || employee.staffId,
    employee.name,
    employee.designation,
    money(employee.openingBalance),
    employee.balanceType,
    employee.opDate,
    employee.address || "-",
    employee.city || "-",
    employee.place || "-",
    employee.state,
    employee.country,
    employee.mobile || employee.phone || "-",
    employee.pointCardNo || "-",
    money(employee.basicSalary),
    money(employee.ta),
    money(employee.da),
    money(employee.hra),
    employee.status,
    employee.birthDate,
    employee.joinDate,
    employee.handled,
    money(employee.sales)
  ];
}

function employeeWindow() {
  const selected = state.staffs.find((staff) => staff.staffId === managementSelection.employee) || state.staffs[0];
  const rows = state.staffs.map((staff) => [
    masterSelectCell(staff.staffId, "employee", staff.staffId, "", selected?.staffId === staff.staffId),
    masterSelectCell(staff.name, "employee", staff.staffId, "", selected?.staffId === staff.staffId)
  ]);
  return `
    <section class="panel management-panel master-window">
      <div class="classic-billing-toolbar management-toolbar">
        ${toolbarButton("New", "open-employee")}
        ${selected ? toolbarButton("Delete", `delete-employee-${selected.staffId}`) : ""}
        ${toolbarButton("Refresh", "refresh")}
        <span class="toolbar-spacer"></span>
        <strong>Employee Master</strong>
      </div>
      <div class="master-split">
        <div class="master-list-pane">
          <label class="master-search"><span>Search</span><input type="search" placeholder="Search employee..." /></label>
          ${table(["AccID", "Name"], rows)}
        </div>
        <div class="master-detail-pane">
          <h2>Employee Master</h2>
          <p class="soft-note">Double-click an employee on the left to edit it here.</p>
          ${selected ? employeeInlineForm(selected) : `<p class="soft-note">Add an employee record to view details here.</p>`}
        </div>
      </div>
    </section>
  `;
}

function employeeInlineForm(employee) {
  return inlineMasterForm("staff", `
    <input type="hidden" name="recordId" value="${employee.staffId}" />
    <section class="master-inline-section"><div class="master-inline-grid">
      ${input("staffId", "AccID", employee.staffId, "text", "required")}
      ${input("employeeId", "Employee ID", employee.employeeId || employee.staffId, "text", "required")}
      ${input("name", "Employee Name", employee.name, "text", "required")}
      ${select("designation", "Designation", ["Sales Staff", "Billing Staff", "Stock Staff", "Accountant", "Manager"], employee.designation)}
      ${select("status", "Status", ["Active", "Inactive"], employee.status)}
    </div></section>
    <section class="master-inline-section"><div class="master-inline-grid balance-grid">
      ${input("openingBalance", "Opening Balance", employee.openingBalance, "number", "min='0' step='0.01'")}
      ${select("balanceType", "Bal Type", ["Dr", "Cr"], employee.balanceType)}
      ${input("opDate", "Op Date", employee.opDate)}
    </div></section>
    <section class="master-inline-section"><div class="master-inline-grid">
      ${input("address", "Address", employee.address)}
      ${input("city", "City", employee.city)}
      ${input("place", "Place", employee.place)}
      ${select("state", "State/Province", ["KERALA", "TAMIL NADU", "KARNATAKA", "OTHER"], employee.state)}
      ${select("country", "Country", ["INDIA", "UAE", "OTHER"], employee.country)}
      ${input("mobile", "Mobile", employee.mobile)}
      ${input("pointCardNo", "Point Card No", employee.pointCardNo)}
      ${input("basicSalary", "Basic Salary", employee.basicSalary, "number", "min='0' step='0.01'")}
      ${input("ta", "TA", employee.ta, "number", "min='0' step='0.01'")}
      ${input("da", "DA", employee.da, "number", "min='0' step='0.01'")}
      ${input("hra", "HRA", employee.hra, "number", "min='0' step='0.01'")}
      ${input("birthDate", "D-O-Birth", employee.birthDate)}
      ${input("joinDate", "D-O-Join", employee.joinDate)}
    </div></section>
  `, "Update Employee");
}

function itemCreationColumns() {
  return ["ID", "Name", "product_No", "Regional Name", "Sub Group", "Product", "Brand", "Model", "HSN/TAX", "Type, Wastage", "VA%", "MC/Gram", "Opening Nos", "Opening Gross", "Opening Stone", "Opening Net", "Opening Date", "Item Stock Touch", "Closing Nos", "Closing Gross", "Closing Stone", "Closing Net", "Closing Stock Touch", "Ornament", "Barcode Compulsory", "Reserved Item", "Hide in Stock Reports"];
}

function itemCategoryWindow() {
  const groups = ["Product", "Brand", "Model", "Unit", "Sub Group", "Item Category Prefix"];
  const key = itemCategoryKey(itemCategoryView);
  return `
    <section class="panel management-hero management-station item-category-station">
      <div>
        <p class="eyebrow">Item category</p>
        <h2>${itemCategoryView}</h2>
        <p>Manage dropdown masters used while creating jewellery items.</p>
      </div>
      <div class="module-tabs">
        ${groups.map((item) => `<button class="module-tab ${itemCategoryView === item ? "active" : ""}" data-item-category="${item}">${item}</button>`).join("")}
      </div>
    </section>
    ${categoryMasterWindow(key, itemCategoryView)}
  `;
}

function miscellaneousWindow() {
  const groups = ["Agent", "Area", "Cost Center", "Discount Coupon Master", "StockPlace / Location", "Card Master", "Counter", "Tax Schedule", "Non Trade Supplier"];
  const key = miscellaneousKey(miscellaneousView);
  return `
    <section class="panel management-hero management-station item-category-station">
      <div>
        <p class="eyebrow">Miscellaneous</p>
        <h2>${miscellaneousView}</h2>
        <p>Small master lists used by dropdowns across billing, accounts, stock and management.</p>
      </div>
      <div class="module-tabs compact-tabs">
        ${groups.map((item) => `<button class="module-tab ${miscellaneousView === item ? "active" : ""}" data-miscellaneous="${item}">${item}</button>`).join("")}
      </div>
    </section>
    ${miscellaneousMasterWindow(key, miscellaneousView)}
  `;
}

function miscellaneousKey(label) {
  return {
    Agent: "agents",
    Area: "areas",
    "Cost Center": "costCenters",
    "Discount Coupon Master": "discountCoupons",
    "StockPlace / Location": "stockLocations",
    "Card Master": "cards",
    Counter: "counters",
    "Tax Schedule": "taxSchedules",
    "Non Trade Supplier": "nonTradeSuppliers"
  }[label] || "agents";
}

function miscellaneousMasterWindow(key, title) {
  const records = state.miscellaneous[key] || [];
  const selected = records.find((record) => miscRecordId(record) === managementSelection.miscellaneous[key]) || records[0];
  return `
    <section class="panel management-panel master-window misc-master-window">
      <div class="classic-billing-toolbar management-toolbar">
        ${toolbarButton("New", `open-misc-${key}`)}
        ${selected ? toolbarButton("Delete", `delete-misc-${key}-${miscRecordId(selected)}`) : ""}
        ${toolbarButton("Refresh", "refresh")}
        <span class="toolbar-spacer"></span>
        <strong>${title} Master</strong>
      </div>
      <div class="master-split misc-master-split">
        <div class="master-list-pane">
          <label class="master-search wide-search"><span>Search</span><input type="search" placeholder="Search ${title.toLowerCase()}..." /></label>
          ${records.length ? table(miscListHeaders(key), records.map((record, index) => miscListRow(key, record, index, selected))) : `<p class="soft-note empty-master">No ${title.toLowerCase()} records added yet.</p>`}
        </div>
        <div class="master-detail-pane">
          <h2>${title} Master</h2>
          <p class="soft-note">Double-click a row on the left to edit it here. Dropdowns update automatically after save.</p>
          ${selected ? miscInlineForm(key, selected) : `<p class="soft-note">Add a ${title.toLowerCase()} record to view details here.</p>`}
        </div>
      </div>
    </section>
  `;
}

function miscRecordId(record) {
  return record.id || record.code || record.couponNo || record.name;
}

function miscListHeaders(key) {
  if (key === "agents") return ["AccID", "Name"];
  if (key === "areas") return ["ID", "Area Name"];
  if (key === "costCenters") return ["ID", "Name"];
  if (key === "discountCoupons") return ["Coupon No", "Value"];
  if (key === "stockLocations") return ["ID", "Name"];
  if (key === "cards") return ["Sl", "Code", "Name"];
  if (key === "taxSchedules") return ["Sl", "ID", "Value", "Description", "P. Tax", "S. Tax", "Cess"];
  if (key === "nonTradeSuppliers") return ["ID", "Name"];
  return ["Sl", "ID", "Name", "Description"];
}

function miscListRow(key, record, index, selected) {
  const active = miscRecordId(selected || {}) === miscRecordId(record);
  const cell = (value) => masterSelectCell(value, "miscellaneous", miscRecordId(record), key, active);
  if (key === "agents") return [cell(record.id), cell(record.name)];
  if (key === "areas") return [cell(record.id), cell(record.name)];
  if (key === "costCenters") return [cell(record.id), cell(record.name)];
  if (key === "discountCoupons") return [cell(record.couponNo), cell(moneyValue(record.value))];
  if (key === "stockLocations") return [cell(record.id), cell(record.name)];
  if (key === "cards") return [cell(index + 1), cell(record.code), cell(record.name)];
  if (key === "taxSchedules") return [cell(index + 1), cell(record.id), cell(moneyValue(record.value)), cell(record.description), cell(record.purchaseTax), cell(record.salesTax), cell(record.cess)];
  if (key === "nonTradeSuppliers") return [cell(record.id), cell(record.name)];
  return [cell(index + 1), cell(record.id), cell(record.name), cell(record.description)];
}

function miscInlineForm(key, record) {
  return inlineMasterForm("miscellaneous", `
    <input type="hidden" name="key" value="${key}" />
    <input type="hidden" name="recordId" value="${miscRecordId(record)}" />
    ${miscFormBody(key, record)}
  `, `Update ${miscellaneousTitle(key)}`);
}

function miscellaneousTitle(key) {
  return {
    agents: "Agent",
    areas: "Area",
    costCenters: "Cost Center",
    discountCoupons: "Discount Coupon",
    stockLocations: "Stock Location",
    cards: "Card",
    counters: "Counter",
    taxSchedules: "Tax Schedule",
    nonTradeSuppliers: "Non Trade Supplier"
  }[key] || "Miscellaneous";
}

function miscFormBody(key, record = {}) {
  if (key === "agents" || key === "nonTradeSuppliers") {
    const isAgent = key === "agents";
    return `<section class="master-inline-section"><div class="master-inline-grid">
      ${input("id", `${isAgent ? "Agent" : "Supplier"} ID`, record.id || nextMiscId(key), "text", "required")}
      ${input("name", `${isAgent ? "Agent" : "Supplier"} Name`, record.name || "", "text", "required")}
      ${isAgent ? input("subSchedule", "Sub Schedule", record.subSchedule || "Agents", "text", "readonly") : ""}
      ${input("openingBalance", "Opening Balance", record.openingBalance ?? 0, "number", "min='0' step='0.01'")}
      ${select("balanceType", "Bal Type", ["Dr", "Cr"], record.balanceType || "Dr")}
      ${input("opDate", "Date", record.opDate || new Date().toLocaleDateString("en-GB"))}
      ${!isAgent ? input("openingWeight", "Opening Weight", record.openingWeight ?? 0, "number", "min='0' step='0.001'") : ""}
      ${!isAgent ? select("weightType", "Weight Type", ["Give", "Receive"], record.weightType || "Give") : ""}
      ${input("address", "Address", record.address || "")}
      ${input("city", "City", record.city || "")}
      ${input("place", "Place", record.place || "")}
      ${select("state", "State/Province", ["KERALA", "TAMIL NADU", "KARNATAKA", "OTHER"], record.state || "KERALA")}
      ${select("country", "Country", ["INDIA", "UAE", "OTHER"], record.country || "INDIA")}
      ${input("gstin", "GSTIN", record.gstin || "")}
      ${input("fax", "Fax", record.fax || "")}
      ${input("phone", "Phone", record.phone || "")}
      ${input("mobile", "Mobile", record.mobile || "")}
      ${input("email", "Email Address", record.email || "", "email")}
      ${input("website", "Website", record.website || "")}
      ${select("status", "Status", ["Active", "Inactive"], record.status || "Active")}
      ${!isAgent ? input("birthDate", "D-O-Birth", record.birthDate || "26/12/2000") : ""}
      ${!isAgent ? input("joinDate", "Join", record.joinDate || new Date().toLocaleDateString("en-GB")) : ""}
    </div></section>`;
  }
  if (key === "areas") return `<section class="master-inline-section"><div class="master-inline-grid">
    ${input("id", "ID", record.id || nextMiscId(key), "text", "required")}
    ${input("name", "Area Name", record.name || "", "text", "required")}
    ${input("description", "Description", record.description || "")}
  </div></section>`;
  if (key === "costCenters") return `<section class="master-inline-section"><div class="master-inline-grid">
    ${input("id", "Cost Center ID", record.id || nextMiscId(key), "text", "required")}
    ${input("name", "Cost Center Name", record.name || "", "text", "required")}
    ${select("controlAccount", "Control Account", miscOptions("accounts", ["", ...state.accountMasters.map((item) => item.accountName)]), record.controlAccount || "")}
    ${select("isDefault", "Default", ["No", "Yes"], record.isDefault ? "Yes" : "No")}
  </div></section>`;
  if (key === "discountCoupons") return `<section class="master-inline-section"><div class="master-inline-grid">
    ${input("couponNo", "Coupon No/ID", record.couponNo || record.id || nextMiscId(key), "text", "required")}
    ${input("value", "Coupon Value", record.value ?? 0, "number", "min='0' step='0.01'")}
    ${select("active", "Active", ["Yes", "No"], record.active === false ? "No" : "Yes")}
  </div></section>`;
  if (key === "stockLocations") return `<section class="master-inline-section"><div class="master-inline-grid">
    ${input("id", "Location ID", record.id || nextMiscId(key), "text", "required")}
    ${input("name", "Location Name", record.name || "", "text", "required")}
    ${select("isDefault", "Default", ["No", "Yes"], record.isDefault ? "Yes" : "No")}
  </div></section>`;
  if (key === "cards") return `<section class="master-inline-section"><div class="master-inline-grid">
    ${input("code", "Code", record.code || nextMiscId(key), "text", "required")}
    ${input("id", "ID", record.id || record.code || nextMiscId(key), "text", "required")}
    ${input("name", "Name", record.name || "", "text", "required")}
    ${select("bank", "Bank", miscOptions("banks", ["Canara Bank Edakkara", "Federal Bank Edakkara", "UPI Payment"]), record.bank || "")}
    ${select("bankChargeId", "Bank Charge ID", ["Addition", "Discount", "Expense"], record.bankChargeId || "Addition")}
    ${input("commissionPct", "Commission %", record.commissionPct ?? 0, "number", "min='0' step='0.001'")}
  </div></section>`;
  if (key === "taxSchedules") return `<section class="master-inline-section"><div class="master-inline-grid">
    ${input("id", "VAT ID", record.id || nextMiscId(key), "text", "required")}
    ${input("value", "Value", record.value ?? 0, "number", "min='0' step='0.01'")}
    ${input("description", "Description", record.description || "")}
    ${input("purchaseTax", "Purchase Tax%", record.purchaseTax ?? 0, "number", "min='0' step='0.001'")}
    ${input("salesTax", "Sales Tax%", record.salesTax ?? 0, "number", "min='0' step='0.001'")}
    ${input("cess", "Cess", record.cess ?? 0, "number", "min='0' step='0.001'")}
    ${input("inputVat", "Input VAT", record.inputVat || "")}
  </div></section>`;
  return `<section class="master-inline-section"><div class="master-inline-grid">
    ${input("id", "ID", record.id || nextMiscId(key), "text", "required")}
    ${input("name", "Name", record.name || "", "text", "required")}
    ${input("description", "Description", record.description || "")}
  </div></section>`;
}

function nextMiscId(key) {
  const count = (state.miscellaneous?.[key] || []).length + 1;
  const prefixes = { agents: "A", areas: "AR", costCenters: "CC", discountCoupons: "CP", stockLocations: "LK", cards: "", counters: "CN", taxSchedules: "T", nonTradeSuppliers: "N" };
  return `${prefixes[key] || "M"}${String(count).padStart(key === "cards" ? 1 : 4, "0")}`;
}

function miscOptions(key, fallback = []) {
  const map = {
    agents: () => (state.miscellaneous?.agents || []).map((item) => item.name),
    areas: () => (state.miscellaneous?.areas || []).map((item) => item.name),
    costCenters: () => (state.miscellaneous?.costCenters || []).map((item) => item.name),
    stockLocations: () => (state.miscellaneous?.stockLocations || []).map((item) => item.name),
    cards: () => (state.miscellaneous?.cards || []).map((item) => item.name),
    coupons: () => (state.miscellaneous?.discountCoupons || []).filter((item) => item.active !== false).map((item) => item.couponNo),
    taxSchedules: () => (state.miscellaneous?.taxSchedules || []).map((item) => item.description ? `${item.id} / ${item.salesTax || item.value}%` : `${item.id} / ${item.salesTax || item.value}%`),
    banks: () => state.accountMasters.filter((item) => item.subSchedule === "Bank").map((item) => item.accountName),
    accounts: () => state.accountMasters.map((item) => item.accountName)
  };
  return [...new Set([...(map[key]?.() || []), ...fallback].filter((item) => item !== undefined && item !== null))];
}

function itemCategoryKey(label) {
  return {
    Product: "products",
    Brand: "brands",
    Model: "models",
    Unit: "units",
    "Sub Group": "subGroups",
    "Item Category Prefix": "prefixes"
  }[label] || "products";
}

function categoryMasterWindow(key, title) {
  const records = state.itemCategories[key] || [];
  const selected = records.find((record) => record.id === managementSelection.categories[key]) || records[0];
  const addAction = `open-category-${key}`;
  const splitClass = key === "subGroups" ? "subgroup-master-split" : "category-master-split";
  return `
    <section class="panel management-panel master-window category-master-window ${key === "prefixes" ? "prefix-master-window" : ""}">
      <div class="classic-billing-toolbar management-toolbar">
        ${toolbarButton("New", addAction)}
        ${selected ? toolbarButton("Delete", `delete-category-${key}-${selected.id}`) : ""}
        ${toolbarButton("Refresh", "refresh")}
        <span class="toolbar-spacer"></span>
        <strong>${title} Master</strong>
      </div>
      <div class="master-split ${splitClass}">
        <div class="master-list-pane">
          <label class="master-search wide-search"><span>Quick Search</span><input type="search" placeholder="Search ${title.toLowerCase()}..." /></label>
          ${table(categoryListHeaders(key), records.map((record, index) => categoryListRow(key, record, index)))}
        </div>
        <div class="master-detail-pane category-detail-pane">
          <h2>${title === "Item Category Prefix" ? "Entry Prefixes" : `${title} Master`}</h2>
          <p class="soft-note">Double-click a ${title.toLowerCase()} row on the left to edit it here.</p>
          ${selected ? categoryInlineForm(key, selected) : `<p class="soft-note">Add a ${title.toLowerCase()} record to view details here.</p>`}
        </div>
      </div>
    </section>
  `;
}

function categoryListHeaders(key) {
  if (key === "units") return ["ID", "Unit Name"];
  if (key === "subGroups") return ["Code", "Name"];
  if (key === "prefixes") return ["#", "Description", "Prefix"];
  return ["Sl", "ID", "Name", "Description"];
}

function categoryListRow(key, record, index) {
  const active = managementSelection.categories[key] === record.id;
  if (key === "units") return [masterSelectCell(record.id, "category", record.id, key, active), masterSelectCell(record.name, "category", record.id, key, active)];
  if (key === "subGroups") return [masterSelectCell(record.id, "category", record.id, key, active), masterSelectCell(record.name, "category", record.id, key, active)];
  if (key === "prefixes") return [masterSelectCell(record.number, "category", record.id, key, active), masterSelectCell(record.description, "category", record.id, key, active), masterSelectCell(record.prefix, "category", record.id, key, active)];
  return [masterSelectCell(index + 1, "category", record.id, key, active), masterSelectCell(record.id, "category", record.id, key, active), masterSelectCell(record.name, "category", record.id, key, active), masterSelectCell(record.description || "", "category", record.id, key, active)];
}

function categoryDetail(key, record) {
  if (key === "units") {
    return masterReadonlyForm([
      { label: "Item ID", value: record.id },
      { label: "Item Name", value: record.name }
    ]);
  }
  if (key === "subGroups") {
    return `
      ${masterReadonlyForm([
        { label: "ID", value: record.id },
        { label: "Name", value: record.name },
        { label: "Remarks", value: record.remarks, wide: true }
      ])}
      <div class="master-help-lines">
        <p>ID - Minimum 1 Character</p>
        <p>ID - Maximum 5 Character</p>
      </div>`;
  }
  if (key === "prefixes") {
    return masterReadonlyForm([
      { label: "#", value: record.number },
      { label: "Description", value: record.description },
      { label: "Prefix", value: record.prefix }
    ]);
  }
  return masterReadonlyForm([
    { label: "ID", value: record.id },
    { label: "Name", value: record.name },
    { label: "Status", value: record.status },
    { label: "Description", value: record.description, wide: true }
  ]);
}

function categoryInlineForm(key, record) {
  if (key === "units") {
    return inlineMasterForm("itemCategory", `
      <input type="hidden" name="key" value="${key}" />
      <input type="hidden" name="recordId" value="${record.id}" />
      <section class="master-inline-section"><div class="master-inline-grid">
        ${input("id", "Item ID", record.id, "text", "required")}
        ${input("name", "Item Name", record.name, "text", "required")}
      </div></section>
    `, "Update Unit");
  }
  if (key === "subGroups") {
    return inlineMasterForm("itemCategory", `
      <input type="hidden" name="key" value="${key}" />
      <input type="hidden" name="recordId" value="${record.id}" />
      <section class="master-inline-section compact-subgroup-editor">
        <div class="master-inline-grid subgroup-edit-grid">
          ${input("id", "ID", record.id, "text", "required maxlength='5'")}
          ${input("name", "Name", record.name, "text", "required")}
          ${input("remarks", "Remarks", record.remarks)}
        </div>
        <div class="master-help-lines compact">
          <p>ID: 1 to 5 characters</p>
        </div>
      </section>
    `, "Update Sub Group");
  }
  if (key === "prefixes") {
    return inlineMasterForm("itemCategory", `
      <input type="hidden" name="key" value="${key}" />
      <input type="hidden" name="recordId" value="${record.id}" />
      <section class="master-inline-section"><div class="master-inline-grid">
        ${input("number", "#", record.number, "number", "min='1' step='1' required")}
        ${input("description", "Description", record.description, "text", "required")}
        ${input("prefix", "Prefix", record.prefix)}
      </div></section>
    `, "Update Prefix");
  }
  return inlineMasterForm("itemCategory", `
    <input type="hidden" name="key" value="${key}" />
    <input type="hidden" name="recordId" value="${record.id}" />
    <section class="master-inline-section"><div class="master-inline-grid">
      ${input("id", "ID", record.id, "text", "required")}
      ${input("name", "Name", record.name, "text", "required")}
      ${select("status", "Status", ["Active", "Inactive"], record.status)}
      ${input("description", "Description", record.description)}
    </div></section>
  `, `Update ${categoryTitle(key)}`);
}

function categoryOptions(key, fallback = []) {
  const values = (state.itemCategories?.[key] || []).map((item) => item.name || item.id).filter(Boolean);
  return [...new Set([...values, ...fallback])];
}

function itemCreationRow(item) {
  return [
    item.itemId,
    item.itemName,
    item.product,
    item.regionalName || "-",
    item.subGroup || "-",
    item.product,
    item.brand || "-",
    item.model || "-",
    item.hsnTax,
    item.typeWastage,
    numericValue(item.va, 2),
    moneyValue(item.mcGram),
    item.openingNos,
    grams(item.openingGross),
    grams(item.openingStone),
    grams(item.openingNet),
    item.openingDate,
    numericValue(item.itemStockTouch, 3),
    item.closingNos,
    grams(item.closingGross),
    grams(item.closingStone),
    grams(item.closingNet),
    numericValue(item.closingStockTouch, 3),
    item.ornament ? "Yes" : "No",
    item.barcodeCompulsory ? "Yes" : "No",
    item.reservedItem ? "Yes" : "No",
    item.hideInStockReports ? "Yes" : "No"
  ];
}

function itemCreationWindow() {
  const selected = state.itemMasters.find((item) => item.itemId === managementSelection.itemMaster) || state.itemMasters[0];
  const rows = state.itemMasters.map((item) => [
    masterSelectCell(item.itemId, "itemMaster", item.itemId, "", selected?.itemId === item.itemId),
    masterSelectCell(item.itemName, "itemMaster", item.itemId, "", selected?.itemId === item.itemId),
    masterSelectCell(item.product || "-", "itemMaster", item.itemId, "", selected?.itemId === item.itemId)
  ]);
  return `
    <section class="panel management-panel item-creation-panel master-window">
      <div class="classic-billing-toolbar management-toolbar">
        ${toolbarButton("New", "open-item-master")}
        ${selected ? toolbarButton("Delete", `delete-item-master-${selected.itemId}`) : ""}
        ${toolbarButton("Refresh", "refresh")}
        <span class="toolbar-spacer"></span>
        <strong>Item Creation</strong>
      </div>
      <div class="master-split item-master-split">
        <div class="master-list-pane">
          <label class="master-search wide-search"><span>Quick Search</span><input type="search" placeholder="Search item..." /></label>
          ${table(["ID", "Name", "product_No", ""], rows)}
        </div>
        <div class="master-detail-pane item-detail-pane">
          <h2>Item Creation</h2>
          <p class="soft-note">Double-click an item on the left to edit its master and weight details here.</p>
          ${selected ? itemMasterInlineForm(selected) : `<p class="soft-note">Add an item master to view details here.</p>`}
        </div>
      </div>
    </section>
  `;
}

function itemMasterInlineForm(item) {
  return inlineMasterForm("itemMaster", `
    <input type="hidden" name="recordId" value="${item.itemId}" />
    <div class="master-tabs">
      <button type="button" class="master-tab active">Master Details</button>
      <button type="button" class="master-tab">Item Descriptions</button>
    </div>
    <section class="master-inline-section">
      <div class="master-inline-grid">
        ${input("itemId", "Item ID", item.itemId, "text", "required")}
        ${select("itemGroup", "Item Group", ["Gold", "Diamond", "Silver", "Stone", "Other"], item.product || "Gold")}
        ${input("itemName", "Item Name", item.itemName, "text", "required")}
        ${input("regionalName", "Regional Name", item.regionalName)}
        ${select("subGroup", "Sub Group", categoryOptions("subGroups", ["", "ANKLET", "BANGLE", "CHAIN", "RING"]), item.subGroup || "")}
        ${select("product", "Product", categoryOptions("products", ["Gold", "Diamond", "Silver", "Stone"]), item.product || "Gold")}
        ${select("brand", "Brand", categoryOptions("brands", ["", "Goldland", "Local"]), item.brand || "")}
        ${select("model", "Model", categoryOptions("models", ["", "Regular", "Antique"]), item.model || "")}
        ${select("hsnTax", "HSN / TAX", miscOptions("taxSchedules", ["7113 / 3%", "7108 / 3%", "7117 / 3%", "GST exempt", "Custom"]), item.hsnTax)}
        ${select("typeWastage", "Type, Wastage", ["22ct", "24ct", "18ct", "Silver", "Diamond"], item.typeWastage)}
        ${input("wastage", "Wastage", item.wastage, "number", "min='0' step='0.001'")}
        ${input("va", "VA%", item.va, "number", "min='0' step='0.01'")}
        ${input("mcGram", "MC/Gram", item.mcGram, "number", "min='0' step='0.001'")}
        ${input("description1", "Description 1", item.description1)}
        ${input("description2", "Description 2", item.description2)}
      </div>
    </section>
    <section class="master-inline-section item-weight-readout inline-weight-readout">
      <h3>Weight Details</h3>
      <div class="item-weight-grid">
        <span></span><strong>Opening</strong><strong>Closing</strong>
        <span>Nos</span>${input("openingNos", "", item.openingNos, "number", "min='0' step='1'")}${input("closingNos", "", item.closingNos, "number", "min='0' step='1'")}
        <span>Gross Weight</span>${input("openingGross", "", item.openingGross, "number", "min='0' step='0.001'")}${input("closingGross", "", item.closingGross, "number", "min='0' step='0.001'")}
        <span>Stone Weight</span>${input("openingStone", "", item.openingStone, "number", "min='0' step='0.001'")}${input("closingStone", "", item.closingStone, "number", "min='0' step='0.001'")}
        <span>Net Weight</span>${input("openingNet", "", item.openingNet, "number", "readonly")}${input("closingNet", "", item.closingNet, "number", "readonly")}
        <span>Opening Date</span>${input("openingDate", "", item.openingDate)}${input("closingDate", "", item.closingDate || item.openingDate)}
        <span>Item, Stock Touch</span>${input("itemStockTouch", "", item.itemStockTouch, "number", "min='0' step='0.001'")}${input("closingStockTouch", "", item.closingStockTouch, "number", "min='0' step='0.001'")}
      </div>
      <div class="item-checks">
        ${checkbox("ornament", "Ornament", item.ornament !== false)}
        ${checkbox("barcodeCompulsory", "Barcode Compulsory", item.barcodeCompulsory)}
        ${checkbox("reservedItem", "Reserved Item", item.reservedItem)}
        ${checkbox("hideInStockReports", "Hide in Stock Reports", item.hideInStockReports)}
      </div>
    </section>
  `, "Update Item");
}

function itemMasterDetail(item) {
  return `
    <div class="master-tabs">
      <button class="master-tab active">Master Details</button>
      <button class="master-tab">Item Descriptions</button>
    </div>
    ${masterReadonlyForm([
      { label: "Item ID", value: item.itemId },
      { label: "Item Name", value: item.itemName },
      { label: "Regional Name", value: item.regionalName },
      { label: "Sub Group", value: item.subGroup },
      { label: "Product", value: item.product },
      { label: "Brand", value: item.brand },
      { label: "Model", value: item.model },
      { label: "HSN / TAX", value: item.hsnTax },
      { label: "Type, Wastage", value: item.typeWastage },
      { label: "Wastage", value: numericValue(item.wastage) },
      { label: "VA%", value: numericValue(item.va, 2) },
      { label: "MC/Gram", value: moneyValue(item.mcGram) },
      { label: "Description 1", value: item.description1, wide: true },
      { label: "Description 2", value: item.description2, wide: true }
    ])}
    <div class="item-weight-readout">
      <h3>Weight Details</h3>
      <div class="item-weight-grid">
        <span></span><strong>Opening</strong><strong>Closing</strong>
        <span>Nos</span><input value="${item.openingNos}" readonly /><input value="${item.closingNos}" readonly />
        <span>Gross Weight</span><input value="${numericValue(item.openingGross)}" readonly /><input value="${numericValue(item.closingGross)}" readonly />
        <span>Stone Weight</span><input value="${numericValue(item.openingStone)}" readonly /><input value="${numericValue(item.closingStone)}" readonly />
        <span>Net Weight</span><input value="${numericValue(item.openingNet)}" readonly /><input value="${numericValue(item.closingNet)}" readonly />
        <span>Opening Date</span><input value="${item.openingDate}" readonly /><input value="${item.closingDate || item.openingDate}" readonly />
        <span>Item, Stock Touch</span><input value="${numericValue(item.itemStockTouch)}" readonly /><input value="${numericValue(item.closingStockTouch)}" readonly />
      </div>
      <div class="item-checks">
        <span>${item.ornament ? "[x]" : "[ ]"} Ornament</span>
        <span>${item.barcodeCompulsory ? "[x]" : "[ ]"} Barcode Compulsory</span>
        <span>${item.reservedItem ? "[x]" : "[ ]"} Reserved Item</span>
        <span>${item.hideInStockReports ? "[x]" : "[ ]"} Hide in Stock Reports</span>
      </div>
    </div>
  `;
}

function accountMasterColumns() {
  return ["Accid", "Name", "ID", "Account Name", "Alias Name", "Sub Schedule", "Opening Balance", "Bal Type", "Op Date, Rate", "Status", "Cost Center", "Mobile No.", "Admin ONLY"];
}

function accountMasterRow(account) {
  return [
    account.accountId,
    account.accountName,
    account.accountId,
    account.accountName,
    account.aliasName || "-",
    account.subSchedule,
    money(account.openingBalance),
    account.balanceType,
    account.opDate,
    account.status,
    account.costCenter,
    account.mobile || "-",
    account.adminOnly ? "Yes" : "No"
  ];
}

function accountMasterWindow() {
  const selected = state.accountMasters.find((account) => account.accountId === managementSelection.accountMaster) || state.accountMasters[0];
  const rows = state.accountMasters.map((account) => [
    masterSelectCell(account.accountId, "accountMaster", account.accountId, "", selected?.accountId === account.accountId),
    masterSelectCell(account.accountName, "accountMaster", account.accountId, "", selected?.accountId === account.accountId)
  ]);
  return `
    <section class="panel management-panel master-window">
      <div class="classic-billing-toolbar management-toolbar">
        ${toolbarButton("New", "open-account-master")}
        ${selected ? toolbarButton("Edit", `edit-account-master-${selected.accountId}`) : ""}
        ${selected ? toolbarButton("Delete", `delete-account-master-${selected.accountId}`) : ""}
        ${toolbarButton("Refresh", "refresh")}
        <span class="toolbar-spacer"></span>
        <strong>Account Creation</strong>
      </div>
      <div class="master-split account-master-split">
        <div class="master-list-pane">
          <label class="master-search"><span>Quick Search</span><input type="search" placeholder="Search account..." /></label>
          ${table(["Accid", "Name"], rows)}
        </div>
        <div class="master-detail-pane">
          <h2>Account Creation</h2>
          <p class="soft-note">Double-click an account on the left to edit it here.</p>
          ${selected ? accountInlineForm(selected) : `<p class="soft-note">Add an account record to view details here.</p>`}
        </div>
      </div>
    </section>
  `;
}

function accountInlineForm(account) {
  return inlineMasterForm("accountMaster", `
    <input type="hidden" name="recordId" value="${account.accountId}" />
    <section class="master-inline-section"><div class="master-inline-grid">
      ${input("accountId", "ID", account.accountId, "text", "required")}
      ${input("accountName", "Account Name", account.accountName, "text", "required")}
      ${input("aliasName", "Alias Name", account.aliasName)}
      ${select("subSchedule", "Sub Schedule", ["Agents", "Cash", "Bank", "Supplier", "Customer", "Expense", "Income"], account.subSchedule)}
      ${input("openingBalance", "Opening Balance", account.openingBalance, "number", "min='0' step='0.01'")}
      ${select("balanceType", "Bal Type", ["Dr", "Cr"], account.balanceType)}
      ${input("opDate", "Op Date, Rate", account.opDate)}
      ${select("status", "Status", ["ACTIVE", "INACTIVE"], account.status)}
      ${select("costCenter", "Cost Center", miscOptions("costCenters", ["Main shop"]), account.costCenter)}
      ${input("mobile", "Mobile No.", account.mobile)}
      ${select("adminOnly", "Admin ONLY", ["No", "Yes"], account.adminOnly ? "Yes" : "No")}
    </div></section>
  `, "Update Account");
}

const masterSearchQueries = new Map();

function bindMasterSearch(input) {
  const pane = input.closest(".master-list-pane");
  const rows = pane.querySelectorAll("tbody tr");
  const key = [managementView, input.placeholder].join("|");
  const filter = () => {
    const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const row of rows) {
      const text = Array.from(row.cells, (cell) => cell.textContent.trim()).join(" ").toLowerCase();
      row.hidden = !terms.every((term) => text.includes(term));
    }
    if (input.value) masterSearchQueries.set(key, input.value);
    else masterSearchQueries.delete(key);
  };
  input.value = masterSearchQueries.get(key) || "";
  filter();
  input.addEventListener("input", filter);
}

