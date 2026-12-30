function dashboard() {
  if (sharedWorkspace) return sharedDashboard();
  const t = totals();
  const lowStock = state.stock.filter((item) => item.status !== "Ready").length;
  const pendingWork = operationalPendingCount();
  const receivable = state.bills.reduce((sum, bill) => sum + Number(bill.balance || 0), 0);
  const activeStaff = state.staffs.filter((staff) => staff.status === "Active").length;
  const topStaff = state.staffs.slice().sort((a, b) => b.sales - a.sales)[0];
  return `
    <section class="grid overview">
      ${metric("Today sales", money(t.sales), "+8.4% vs yesterday")}
      ${metric("Purchases", money(t.purchases), "old gold and supplier")}
      ${metric("Cash position", money(t.cash), "after current day book")}
      ${metric("Gold stock", grams(t.stockWeight), "all purities")}
      ${metric("Scheme dues", money(t.schemeDue), "collection follow-up")}
      ${metric("Receivable", money(receivable), "customer balances")}
      ${metric("Pending work", pendingWork, "smith/jeweller/refiner")}
      ${metric("Active staffs", activeStaff, `${topStaff?.name || "No staff"} leading today`)}
    </section>
    <section class="split">
      <div class="panel">
        <div class="panel-head">
          <h2>Business Snapshot</h2>
        </div>
        ${table(["Area", "Status", "Value", "Next Step"], [
          ["Billing", "Open", money(t.sales), "Print pending customer copies"],
          ["Stock", lowStock ? "Review" : "Clear", `${lowStock} items`, "Check low review and draft stock"],
          ["Schemes", "Follow-up", money(t.schemeDue), "Collect member dues"],
          ["Accounts", "Day close", money(t.cash), "Verify cash and bank entries"],
          ["Workflows", "Pending", `${pendingWork} entries`, "Receive or reconcile issued items"]
        ])}
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Staff Performance</h2></div>
        ${table(["Staff ID", "Name", "Bills", "Sales"], state.staffs.map((staff) => [staff.staffId, staff.name, staff.handled, money(staff.sales)]))}
      </div>
    </section>
  `;
}

function sharedDashboard() {
  const available = sharedStock.filter((item) => item.status === "Available");
  return `<section class="grid overview">
    ${metric("Today sales", "—", "See Sales report")}
    ${metric("Purchases", "—", "See Purchase report")}
    ${metric("Cash position", "—", "See Cash Book")}
    ${metric("Gold stock", "—", "See Stock Register")}
    ${metric("Scheme dues", "—", "See Scheme Members Balance")}
    ${metric("Receivable", "—", "See Customer Receivable")}
    ${metric("Pending work", "—", "See Work Orders")}
    ${metric("Active staffs", "—", "See Employees")}
  </section><section class="split">
    <div class="panel"><div class="panel-head"><h2>Business Snapshot</h2></div>
    ${table(["Area", "Status", "Value", "Next Step"], [["Stock", "Available", available.length, "Open Stock Register"]])}</div>
    <div class="panel"><div class="panel-head"><h2>Staff Performance</h2></div>
    ${table(["Staff ID", "Name", "Bills", "Sales"], [])}</div>
  </section>`;
}

