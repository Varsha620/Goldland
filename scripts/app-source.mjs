import { readFile } from "node:fs/promises";

// The application uses shared module state. Keep startup and listener order here.
const sections = [
  "core/menu-options",
  "reports/demo-stock-rows",
  "core/demo-seed",
  "core/session-state",
  "core/storage",
  "masters/records",
  "billing/records",
  "work-orders/smith-jeweller-records",
  "stock/records",
  "work-orders/sample-polishing-service-records",
  "work-orders/refining-records",
  "work-orders/complimentary-records",
  "core/state-helpers",
  "core/render",
  "core/utilities",
  "core/dashboard",
  "billing/transaction-screens",
  "work-orders/complimentary-screens",
  "stock/screens",
  "work-orders/screens",
  "masters/screens",
  "schemes/screens",
  "schemes/shared",
  "reports/shared",
  "accounts/screens",
  "reports/financial",
  "reports/navigation-and-work-orders",
  "reports/deposits-due-tax",
  "reports/sales-toolbar",
  "reports/purchase",
  "reports/sales",
  "reports/stock",
  "billing/entry-fields",
  "billing/entry-rows",
  "billing/register-and-preview",
  "core/weight-entry",
  "core/event-bindings",
  "accounts/actions",
  "accounts/shared-pdc",
  "work-orders/complimentary-actions",
  "work-orders/stock-and-job-bindings",
  "billing/entry-bindings",
  "core/action-dispatch",
  "core/record-picker",
  "core/dialogs",
  "core/shared-workspace",
  "core/forms-and-startup",
  "billing/diamond-purchase",
  "barcode/entry-and-printing",
  "barcode/list-and-edit",
  "barcode/reports",
  "stock/bill-posting",
  "billing/diamond-money",
  "work-orders/posting",
];

export async function readAppSections() {
  const sources = await Promise.all(sections.map((section) =>
    readFile(new URL(`../src/sections/${section}.js`, import.meta.url), "utf8")
  ));
  return sources.join("");
}

export async function readAppSource() {
  return 'import { normalizePaymentBreakup, calculateBillLine, calculateMakingChargeWeight, calculateMakingChargeAmount, resolveMakingChargePair, billFinancials, sumLines, calculatePurchaseFinancials, OPENING_STOCK_DESCRIPTIONS, calculateOpeningStockLine, calculateDirectPurchaseLine, directPurchaseFinancials, dmdDecimal, dmdDecimalAdd, dmdDecimalNumber, dmdMoneyTerms, dmdMoneySum, dmdDiamondWeightCents, diamondPurchaseFinancials, diamondPurchaseGoldAmount, diamondPurchaseReturnFinancials, dmdStonePurchaseFinancials, calculateDiamondPurchaseReturnLine, calculateDmdReturnLine, dmdWholeSalesClassicFinancials, DMD_RETURN_TYPES, calculateDmdWholesaleLine, dmdSaleReturnFinancials, workflowRound, goldDepositAmountWeights, normalizeGoldDepositLineValues, goldDepositFinancials, normalizeSampleLineValues, normalizePolishingLineValues, normalizePolishingStoneLineValues, normalizeSmithWorkLineValues, calculateSmithWorkFinancials, normalizeCashWeightSmithLineValues, calculateCashWeightSmithFinancials, normalizeJewellerWorkLineValues, calculateJewellerWorkFinancials, normalizeRefineryIssueLineValues, normalizeRefineryReturnLineValues, normalizeRefineryFinalLineValues, refineryIssueFinancialsValues, refineryReturnFinancialsValues, refineryFinalFinancialsValues, normalizeMeltingIssueLineValues, normalizeMeltingReturnLineValues, meltingReturnFinancialsValues, normalizeServiceLineValues, serviceFinancialsValues, complimentaryPurchaseLineTotal, complimentaryPurchaseTotals } from "./shared/invoice-calculations.js";\nimport { bankTransactionFinancials, cashVoucherFinancials, expenseLineAmounts, expenseTotals, pdcAllocationBalance, pdcFinancials } from "./shared/voucher-calculations.js";\n'
    + 'import { schemeWeight, schemeInvestment } from "./shared/scheme-calculations.js";\n'
    + 'import { renderInvoiceCopy } from "./shared/invoice-copy.js";\n'
    + await readAppSections();
}
