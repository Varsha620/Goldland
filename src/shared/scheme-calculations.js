export function schemeWeight(amount, rate) {
  return rate > 0 ? amount / rate : 0;
}

export function schemeInvestment(openingAmount, openingWeight, installments, settlements) {
  const collection = installments.reduce((sum, line) => sum + line.amount, 0);
  const acquiredWeight = installments.reduce((sum, line) => sum + line.weight, 0);
  const refundAmount = settlements.reduce((sum, line) => sum + line.amount, 0);
  const closeWeight = settlements.reduce((sum, line) => sum + line.weight, 0);
  const investedAmount = Math.max(0, openingAmount + collection - refundAmount);
  const accumulatedWeight = Math.max(0, openingWeight + acquiredWeight - closeWeight);
  return { collection, refundAmount, closeWeight, investedAmount, accumulatedWeight, balance: investedAmount,
    averageRate: accumulatedWeight > 0 ? investedAmount / accumulatedWeight : 0,
    active: !settlements.some((line) => line.mode === "Close") && (investedAmount > 0 || refundAmount === 0) };
}
