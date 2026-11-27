function salesRow(line, index) {
  return [
    deleteLineButton("sales", line.id),
    index + 1,
    line.barcode || "-",
    line.itemName,
    line.description,
    line.qty,
    grams(line.gross),
    grams(line.stone),
    grams(line.wastage),
    grams(line.net),
    money(line.stoneCharge),
    money(line.rate),
    line.va,
    money(line.makingCharge),
    numericValue(line.mcPerGm, 2),
    numericValue(line.vaDiscountPct, 2),
    money(line.vaAfterDiscount),
    money(line.metalValue),
    money(line.dmdAmount),
    money(line.discount),
    line.taxPct,
    money(line.tax),
    money(line.cessAmount),
    money(line.itemTotal),
    line.huid || "-",
    numericValue(line.cessPct, 2)
  ];
}

function salesOrderEntryRow(line) {
  return [
    editCell("itemCode", line.itemCode || line.barcode || ""),
    editCell("itemName", line.itemName || ""),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("wastage", numericValue(line.wastage), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    editCell("va", numericValue(line.va, 2), "decimal"),
    editCell("mcPerGm", numericValue(line.mcPerGm, 2), "decimal"),
    autoCell("makingCharge", moneyValue(line.makingCharge), "decimal"),
    calcCell("amount", money(line.amount)),
    editCell("length", line.length || ""),
    editCell("breadth", line.breadth || ""),
    editCell("model", line.model || ""),
    addMarkerCell()
  ];
}

function salesOrderRow(line, index) {
  return [deleteLineButton("sales", line.id, "order"), index + 1, line.itemCode || line.barcode || "-", line.itemName, line.qty, grams(line.gross), grams(line.stone), grams(line.wastage), grams(line.net), money(line.stoneCharge), money(line.rate), line.va, numericValue(line.mcPerGm, 2), money(line.makingCharge), money(line.amount), line.length || "-", line.breadth || "-", line.model || "-"];
}

function salesOrderExchangeEntryRow(line) {
  return [
    selectCell("item", line.item || "OG", ["OG", "DMD", "SLV"]),
    editCell("itemName", line.itemName || "OLD GOLD"),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("mudLess", numericValue(line.mudLess), "decimal"),
    editCell("lessPct", numericValue(line.lessPct, 2), "decimal"),
    editCell("lessWeight", numericValue(line.lessWeight), "decimal"),
    editCell("touchPct", numericValue(line.touchPct, 2), "decimal"),
    editCell("touchLess", numericValue(line.touchLess), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    calcCell("amount", money(line.itemTotal || line.amount)),
    addMarkerCell()
  ];
}

function salesOrderExchangeRow(line, index) {
  return [
    deleteLineButton("exchange", line.id, "order"),
    index + 1,
    line.itemName || line.item || "OLD GOLD",
    line.qty,
    grams(line.gross),
    grams(line.stone),
    grams(line.mudLess),
    numericValue(line.lessPct, 2),
    grams(line.lessWeight),
    numericValue(line.touchPct, 2),
    grams(line.touchLess),
    grams(line.net),
    money(line.stoneCharge),
    money(line.rate),
    money(line.amount || line.itemTotal),
    line.itemDescription || line.description || "-"
  ];
}

function salesOrderReturnEntryRow(line) {
  return [
    selectCell("item", line.item || "", ["", "GLD", "DMD", "SLV"]),
    editCell("itemName", line.itemName || ""),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("wastage", numericValue(line.wastage), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("va", numericValue(line.va, 2), "decimal"),
    editCell("mcPerGm", numericValue(line.mcPerGm, 2), "decimal"),
    autoCell("makingCharge", moneyValue(line.makingCharge), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    editCell("taxPct", numericValue(line.taxPct, 2), "decimal"),
    calcCell("tax", money(line.tax)),
    calcCell("amount", money(line.amount || line.itemTotal)),
    addMarkerCell()
  ];
}

function salesOrderReturnRow(line, index) {
  return [
    deleteLineButton("return", line.id, "order"),
    index + 1,
    line.itemName || line.item || "-",
    line.qty,
    grams(line.gross),
    grams(line.stone),
    grams(line.wastage),
    grams(line.net),
    money(line.stoneCharge),
    numericValue(line.va, 2),
    numericValue(line.mcPerGm, 2),
    money(line.makingCharge),
    money(line.rate),
    numericValue(line.taxPct, 2),
    money(line.tax),
    money(line.itemTotal || line.amount),
    numericValue(line.cessPct, 2),
    money(line.cessAmount)
  ];
}

function exchangeEntryRow(line) {
  return [
    selectCell("item", line.item || "OG", ["OG", "DMD", "SLV"]),
    editCell("itemName", line.itemName || "OLD GOLD"),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("mudLess", numericValue(line.mudLess), "decimal"),
    editCell("lessPct", numericValue(line.lessPct, 2), "decimal"),
    editCell("lessWeight", numericValue(line.lessWeight), "decimal"),
    editCell("touchPct", numericValue(line.touchPct, 2), "decimal"),
    editCell("touchLess", numericValue(line.touchLess), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("rateLessPct", numericValue(line.rateLessPct, 2), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    calcCell("amount", money(line.itemTotal || line.amount))
  ];
}

function exchangeRow(line, index) {
  return [deleteLineButton("exchange", line.id), index + 1, line.itemName, line.qty, grams(line.gross), grams(line.stone), grams(line.mudLess), line.lessPct, grams(line.lessWeight), line.touchPct, grams(line.touchLess), grams(line.net), money(line.stoneCharge), line.ratePct || line.rateLessPct || 0, money(line.rate), money(line.amount), line.itemDescription || line.description || "-"];
}

function exchangeRowScoped(line, index, scope) {
  return [deleteLineButton("exchange", line.id, scope), index + 1, line.itemName, line.qty, grams(line.gross), grams(line.stone), grams(line.mudLess), line.lessPct, grams(line.lessWeight), line.touchPct, grams(line.touchLess), grams(line.net), money(line.stoneCharge), line.ratePct || line.rateLessPct || 0, money(line.rate), money(line.amount), line.itemDescription || line.description || "-"];
}

function returnEntryRow(line) {
  return [
    selectCell("item", line.item || "", ["", "GLD", "DMD", "SLV"]),
    editCell("itemName", line.itemName || ""),
    editCell("description", line.description || ""),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("wastage", numericValue(line.wastage), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("va", numericValue(line.va, 2), "decimal"),
    editCell("mcPerGm", numericValue(line.mcPerGm, 2), "decimal"),
    autoCell("makingCharge", moneyValue(line.makingCharge), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    editCell("taxPct", numericValue(line.taxPct, 2), "decimal"),
    calcCell("tax", money(line.tax)),
    calcCell("amount", money(line.amount)),
    "<span class=\"grid-output muted\">+</span>"
  ];
}

function returnRow(line, index) {
  return [index + 1, deleteLineButton("return", line.id), line.itemName, line.description || "-", line.qty, grams(line.gross), grams(line.stone), grams(line.wastage), grams(line.net), money(line.stoneCharge), line.va, numericValue(line.mcPerGm, 2), money(line.makingCharge), money(line.rate), line.taxPct, money(line.tax), money(line.itemTotal)];
}

function returnRowScoped(line, index, scope) {
  return [index + 1, deleteLineButton("return", line.id, scope), line.itemName, line.description || "-", line.qty, grams(line.gross), grams(line.stone), grams(line.wastage), grams(line.net), money(line.stoneCharge), line.va, numericValue(line.mcPerGm, 2), money(line.makingCharge), money(line.rate), line.taxPct, money(line.tax), money(line.itemTotal)];
}

function purchaseEntryRow(line) {
  return [
    selectCell("item", line.item || "", ["", "OG", "GLD", "DMD", "SLV"]),
    editCell("itemName", line.itemName || ""),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("mudLess", numericValue(line.mudLess), "decimal"),
    editCell("lessPct", numericValue(line.lessPct, 2), "decimal"),
    editCell("lessWeight", numericValue(line.lessWeight), "decimal"),
    editCell("touchPct", numericValue(line.touchPct, 2), "decimal"),
    editCell("touchLess", numericValue(line.touchLess), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("rateLessPct", numericValue(line.rateLessPct, 2), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    editCell("taxPct", numericValue(line.taxPct, 2), "decimal"),
    calcCell("tax", money(line.tax)),
    calcCell("amount", money(line.itemTotal || line.amount)),
    "<span class=\"grid-output muted\">+</span>"
  ];
}

function purchaseRow(line, index) {
  return [deleteLineButton("exchange", line.id, "purchase"), index + 1, line.itemName, line.qty, grams(line.gross), grams(line.stone), grams(line.mudLess), line.lessPct, grams(line.lessWeight), line.touchPct, grams(line.touchLess), grams(line.net), money(line.stoneCharge), line.ratePct || line.rateLessPct || 0, money(line.rate), line.taxPct, money(line.tax), money(line.amount || line.itemTotal)];
}

function purchaseReturnEntryRow(line) {
  return [
    selectCell("item", line.item || "", ["", "OG", "GLD", "DMD", "SLV"]),
    editCell("itemName", line.itemName || ""),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("mudLess", numericValue(line.mudLess), "decimal"),
    editCell("lessPct", numericValue(line.lessPct, 2), "decimal"),
    editCell("lessWeight", numericValue(line.lessWeight), "decimal"),
    editCell("touchPct", numericValue(line.touchPct, 2), "decimal"),
    editCell("touchLess", numericValue(line.touchLess), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("rate", moneyValue(line.rate), "decimal"),
    calcCell("amount", money(line.itemTotal || line.amount)),
    "<span class=\"grid-output muted\">+</span>"
  ];
}

function purchaseReturnRow(line, index) {
  return [index + 1, deleteLineButton("exchange", line.id, "purchase"), line.item || "", line.itemName, line.qty, grams(line.gross), grams(line.stone), grams(line.mudLess), line.lessPct, grams(line.lessWeight), line.touchPct, grams(line.touchLess), grams(line.net), money(line.stoneCharge), money(line.rate), money(line.amount || line.itemTotal)];
}

function defaultDirectPurchaseLine() {
  return normalizeDirectPurchaseLine({ qty: 1, gross: 0, stone: 0, rate: activeGoldRate(), stoneCharge: 0, mcPerGm: 0, taxPct: 0, cessPct: 0 });
}

function directPurchaseEntryRow(line) {
  return [
    selectCell("itemId", line.itemId || "", ["", "OG", "GLD", "DMD", "SLV"]),
    editCell("itemName", line.itemName || ""),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    calcCell("net", grams(line.net)),
    editCell("rate", moneyValue(line.rate), "decimal"),
    editCell("stoneCharge", moneyValue(line.stoneCharge), "decimal"),
    editCell("mcPerGm", moneyValue(line.mcPerGm), "decimal"),
    autoCell("totalMc", moneyValue(line.totalMc), "decimal"),
    editCell("taxPct", numericValue(line.taxPct, 2), "decimal"),
    calcCell("tax", money(line.tax)),
    calcCell("itemTotal", money(line.itemTotal)),
    "<span class=\"grid-output muted\">+</span>"
  ];
}

function directPurchaseRow(line, index) {
  return [
    deleteLineButton("directPurchase", line.id, "direct-purchase"),
    index + 1,
    line.itemName || line.itemId || "-",
    line.qty,
    grams(line.gross),
    grams(line.stone),
    grams(line.net),
    money(line.rate),
    money(line.stoneCharge),
    money(line.mcPerGm),
    money(line.totalMc),
    numericValue(line.taxPct, 2),
    money(line.tax),
    money(line.itemTotal),
    numericValue(line.cessPct, 2),
    money(line.cessAmount)
  ];
}

function directPurchaseReturnRow(line, index) {
  return [
    deleteLineButton("directPurchaseReturn", line.id, "direct-purchase-return"),
    index + 1,
    line.itemName || line.itemId || "-",
    line.qty,
    grams(line.gross),
    grams(line.stone),
    grams(line.net),
    money(line.rate),
    money(line.stoneCharge),
    money(line.mcPerGm),
    money(line.totalMc),
    numericValue(line.taxPct, 2),
    money(line.tax),
    money(line.itemTotal),
    numericValue(line.cessPct, 2),
    money(line.cessAmount)
  ];
}

function defaultDmdReturnLine() {
  return normalizeDmdReturnLine({ barcode: "", itemDescription: "", qty: 1, gross: 0, previousWeight: 0, diamondWtCent: 0, colourStoneWt: 0, touch: 75.5, rateRtgs: activeGoldRate(), crtCentRate: latestDiamondRate(), mcGrm: 0 });
}

function dmdReturnEntryRow(line) {
  return [
    editCell("barcode", line.barcode || ""),
    editCell("itemDescription", line.itemDescription || ""),
    editCell("qty", numericValue(line.qty, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("previousWeight", numericValue(line.previousWeight), "decimal"),
    editCell("diamondWtCent", numericValue(line.diamondWtCent), "decimal"),
    editCell("colourStoneWt", numericValue(line.colourStoneWt), "decimal"),
    calcCell("netWeight", grams(line.netWeight)),
    editCell("touch", numericValue(line.touch, 2), "decimal"),
    calcCell("pureWeight", grams(line.pureWeight)),
    editCell("rateRtgs", moneyValue(line.rateRtgs), "decimal"),
    editCell("crtCentRate", moneyValue(line.crtCentRate), "decimal"),
    autoCell("diamondAmount", moneyValue(line.diamondAmount), "decimal"),
    editCell("mcGrm", moneyValue(line.mcGrm), "decimal"),
    calcCell("makingCharge", money(line.makingCharge)),
    calcCell("amount", money(line.amount))
  ];
}

function dmdReturnRow(line, index) {
  return [deleteLineButton("dmdReturn", line.id, "dmd-return"), index + 1, line.barcode || "-", line.itemName || line.itemDescription || "-", line.qty, grams(line.gross), grams(line.previousWeight), grams(line.diamondWtCent), grams(line.colourStoneWt), grams(line.netWeight), numericValue(line.touch, 2), grams(line.pureWeight), money(line.rateRtgs), money(line.crtCentRate), money(line.diamondAmount), money(line.mcGrm), money(line.makingCharge), money(line.amount)];
}

function dmdWholeSalesClassicRow(line, index) {
  const preciousAmount = Number(line.previousWeight || 0) * Number(line.rateRtgs || 0);
  const colorStoneAmount = Number(line.colourStoneWt || 0) * Number(line.crtCentRate || 0);
  return [
    deleteLineButton("dmdWholeSales", line.id, "dmd-wholesale"),
    index + 1,
    line.barcode || "-",
    line.itemName || line.itemDescription || "-",
    line.qty,
    grams(line.gross),
    grams(line.previousWeight),
    grams(line.diamondWtCent),
    grams(line.colourStoneWt),
    grams(line.netWeight),
    numericValue(line.touch, 2),
    grams(line.pureWeight),
    money(line.rateRtgs),
    "RTGS",
    money(line.crtCentRate),
    money(line.diamondAmount),
    money(line.mcGrm),
    money(line.makingCharge),
    money(line.amount),
    line.barcode || "-",
    money(preciousAmount),
    money(colorStoneAmount)
  ];
}

function defaultDmdWholesaleLine() {
  return normalizeDmdWholesaleLine({ nos: 1, gross: 0, stone: 0, stonePrice: 0, va: 0, goldType: "22K", salesType: "Weight", goldRate: activeGoldRate(), dmdWgt: 0, stnSPrice: 0, purMc: 0, salesMc: 0 });
}

function defaultDiamondPurchaseReturnLine() {
  return normalizeDiamondPurchaseReturnLine({ nos: 1, gross: 0, stone: 0, type: "", stonePrice: latestDiamondRate(), goldType: "22K", goldRate: activeGoldRate(), dmdWgt: 0, purMc: 0, salesType: "Weight" });
}

function dmdWholesaleEntryRow(line) {
  return [
    editCell("itemId", line.itemId || ""),
    editCell("itemDescription", line.itemDescription || ""),
    editCell("nos", numericValue(line.nos, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    editCell("stonePrice", moneyValue(line.stonePrice), "decimal"),
    editCell("va", numericValue(line.va, 2), "decimal"),
    selectCell("goldType", line.goldType || "22K", ["24K", "22K", "21K", "18K"]),
    selectCell("salesType", line.salesType || "Weight", ["Weight", "Nos"]),
    editCell("goldRate", moneyValue(line.goldRate), "decimal"),
    calcCell("total", money(line.total)),
    editCell("dmdWgt", numericValue(line.dmdWgt), "decimal"),
    editCell("stnSPrice", moneyValue(line.stnSPrice), "decimal"),
    editCell("purMc", moneyValue(line.purMc), "decimal"),
    editCell("salesMc", moneyValue(line.salesMc), "decimal"),
    calcCell("salesAmt", money(line.salesAmt)),
    "<span class=\"grid-output muted\">+</span>"
  ];
}

function diamondPurchaseReturnEntryRow(line) {
  return [
    editCell("itemId", line.itemId || ""),
    editCell("itemName", line.itemName || ""),
    editCell("barcode", line.barcode || ""),
    editCell("nos", numericValue(line.nos, 0), "decimal"),
    editCell("gross", numericValue(line.gross), "decimal"),
    editCell("stone", numericValue(line.stone), "decimal"),
    calcCell("netWeight", grams(line.netWeight)),
    selectCell("type", line.type || "", ["", "Ornament", "Loose Stone", "Diamond"]),
    editCell("stonePrice", moneyValue(line.stonePrice), "decimal"),
    selectCell("goldType", line.goldType || "22K", ["24K", "22K", "21K", "18K"]),
    editCell("goldRate", moneyValue(line.goldRate), "decimal"),
    calcCell("total", money(line.total)),
    editCell("dmdWgt", numericValue(line.dmdWgt), "decimal"),
    editCell("purMc", moneyValue(line.purMc), "decimal"),
    "<span class=\"grid-output muted\">+</span>"
  ];
}

function dmdWholesaleRow(line, index) {
  return [deleteLineButton("dmdWholesale", line.id, "dmd-wholesale"), index + 1, line.itemId || "-", line.itemName || "-", line.itemDescription || "-", line.barcode || "-", line.nos, grams(line.gross), grams(line.stone), grams(line.netWeight), money(line.stonePrice), numericValue(line.va, 2), line.goldType, line.salesType, money(line.goldRate), money(line.total), grams(line.dmdWgt), money(line.stnSPrice), money(line.purMc), money(line.salesMc), money(line.salesAmt)];
}

function dmdReturnOpRow(line, index) {
  return [deleteLineButton("dmdReturnOrnament", line.id, "dmd-return"), index + 1, line.itemId || "-", line.itemName || "-", line.itemDescription || "-", line.barcode || "-", line.nos, grams(line.gross), grams(line.stone), grams(line.netWeight), money(line.stonePrice), numericValue(line.va, 2), line.goldType, line.salesType, money(line.goldRate), money(line.total), grams(line.dmdWgt), money(line.stnSPrice), money(line.purMc), money(line.salesMc), money(line.salesAmt)];
}

function diamondPurchaseOrnamentRow(line, index) {
  return [deleteLineButton("diamondPurchaseOrnament", line.id, "diamond-purchase"), index + 1, line.itemId || "-", line.itemName || "-", line.itemDescription || "-", line.barcode || "-", line.nos, grams(line.gross), grams(line.stone), grams(line.netWeight), money(line.stonePrice), numericValue(line.va, 2), line.goldType, line.salesType, money(line.goldRate), money(diamondPurchaseItemTotal(line, state.diamondPurchases?.[0])), grams(line.dmdWgt), money(line.stnSPrice), money(line.purMc), money(line.salesMc), money(diamondPurchaseItemSaleAmount(line, state.diamondPurchases?.[0]))];
}

function diamondPurchaseReturnOrnamentRow(line, index) {
  return [deleteLineButton("diamondPurchaseReturnOrnament", line.id, "diamond-purchase-return"), index + 1, line.itemId || "-", line.itemName || "-", line.barcode || "-", line.nos, grams(line.gross), grams(line.stone), grams(line.netWeight), money(line.stonePrice), line.goldType, money(line.goldRate), money(line.total), grams(line.dmdWgt), money(line.purMc), line.salesType || "-"];
}

function defaultDmdStoneLine() {
  return normalizeDmdStoneLine({ colorType: "", colorScale: "", shape: "", cut: "", clarity: "", sieveSize: "", caratCent: 0, ct: "Cnt", pcs: 0, purchaseRate: 0, sellingRate: latestDiamondRate() });
}

function dmdStoneEntryRow(line) {
  return [
    selectCell("colorType", line.colorType || "", ["", "White", "Color", "Birth Stone"]),
    selectCell("colorScale", line.colorScale || "", ["", "D", "E", "F", "G", "H"]),
    selectCell("shape", line.shape || "", ["", "Round", "Oval", "Pear", "Princess"]),
    selectCell("cut", line.cut || "", ["", "Excellent", "Very Good", "Good"]),
    selectCell("clarity", line.clarity || "", ["", "VVS", "VS", "SI"]),
    editCell("sieveSize", line.sieveSize || ""),
    editCell("caratCent", numericValue(line.caratCent), "decimal"),
    selectCell("ct", line.ct || "Cnt", ["Cnt", "Ct"]),
    editCell("pcs", numericValue(line.pcs, 0), "decimal"),
    editCell("purchaseRate", moneyValue(line.purchaseRate), "decimal"),
    editCell("sellingRate", moneyValue(line.sellingRate), "decimal"),
    "<span class=\"grid-output muted\">+</span>"
  ];
}

function dmdStonePurchaseEntryRow(line) {
  return [
    editCell("itemName", line.itemName || line.colorType || ""),
    editCell("nos", numericValue(line.nos || 1, 0), "decimal"),
    editCell("caratCent", numericValue(line.caratCent), "decimal"),
    selectCell("ct", line.ct || "Cnt", ["Cnt", "Ct"]),
    editCell("pcs", numericValue(line.pcs, 0), "decimal"),
    editCell("purchaseRate", moneyValue(line.purchaseRate), "decimal"),
    editCell("sellingRate", moneyValue(line.sellingRate), "decimal"),
    calcCell("amount", money(line.amount)),
    selectCell("colorType", line.colorType || "", ["", "White", "Color", "Birth Stone"]),
    selectCell("colorScale", line.colorScale || "", ["", "D", "E", "F", "G", "H"]),
    selectCell("shape", line.shape || "", ["", "Round", "Oval", "Pear", "Princess"]),
    selectCell("cut", line.cut || "", ["", "Excellent", "Very Good", "Good"]),
    selectCell("clarity", line.clarity || "", ["", "VVS", "VS", "SI"]),
    editCell("sieveSize", line.sieveSize || ""),
    "<span class=\"grid-output muted\">+</span>"
  ];
}

function dmdStoneRow(line, index) {
  const amount = Number(line.amount || line.caratCent * line.sellingRate || 0);
  return [deleteLineButton("dmdStone", line.id, "dmd-wholesale"), index + 1, line.colorType || "-", line.barcode || "-", line.colorType || "-", line.colorScale || "-", line.shape || "-", line.cut || "-", line.clarity || "-", line.sieveSize || "-", numericValue(line.caratCent), line.ct, line.pcs, money(line.purchaseRate), money(line.sellingRate), money(amount)];
}

function dmdReturnStoneRow(line, index) {
  const amount = state.dmdReturns?.[0]?.returnType === "Local Purchase" ? dmdLocalStoneAmount(line) : Number(line.amount || line.caratCent * line.sellingRate || 0);
  return [deleteLineButton("dmdReturnStone", line.id, "dmd-return"), index + 1, line.colorType || "-", line.barcode || "-", line.colorType || "-", line.colorScale || "-", line.shape || "-", line.cut || "-", line.clarity || "-", line.sieveSize || "-", numericValue(line.caratCent), line.ct, line.pcs, money(line.purchaseRate), money(line.sellingRate), money(amount)];
}

function diamondPurchaseStoneRow(line, index) {
  const amount = Number(line.amount || line.caratCent * line.purchaseRate || 0);
  return [deleteLineButton("diamondPurchaseStone", line.id, "diamond-purchase"), index + 1, line.colorType || "-", line.barcode || "-", line.colorType || "-", line.colorScale || "-", line.shape || "-", line.cut || "-", line.clarity || "-", line.sieveSize || "-", numericValue(line.caratCent), line.ct, line.pcs, money(line.purchaseRate), money(line.sellingRate), money(amount)];
}

function diamondPurchaseReturnStoneRow(line, index) {
  const amount = Number(line.amount || line.caratCent * line.purchaseRate || 0);
  return [deleteLineButton("diamondPurchaseReturnStone", line.id, "diamond-purchase-return"), index + 1, line.colorType || "-", line.barcode || "-", line.colorType || "-", line.colorScale || "-", line.shape || "-", line.cut || "-", line.clarity || "-", line.sieveSize || "-", numericValue(line.caratCent), line.ct, line.pcs, money(line.purchaseRate), money(line.sellingRate), money(amount)];
}

function dmdStonePurchaseRow(line, index) {
  const amount = Number(line.amount || line.caratCent * line.purchaseRate || 0);
  return [
    deleteLineButton("dmdStonePurchase", line.id, "dmd-stone-purchase"),
    index + 1,
    line.itemId || line.colorType || "-",
    line.itemName || line.colorType || "-",
    line.nos || 1,
    numericValue(line.caratCent),
    line.ct || "Cnt",
    line.pcs,
    money(line.purchaseRate),
    money(line.sellingRate),
    money(amount),
    line.colorType || "-",
    line.colorScale || "-",
    line.shape || "-",
    line.cut || "-",
    line.clarity || "-",
    line.sieveSize || "-"
  ];
}

function deleteLineButton(section, id, scope = "sales") {
  return `<button class="line-delete" title="Delete item" data-action="delete-line" data-line-section="${section}" data-line-id="${id}" data-line-scope="${scope}">x</button>`;
}

function purchaseBill() {
  return state.bills.find((bill) => bill.type.toLowerCase().includes("purchase")) || state.bills[0];
}

function salesOrderBill() {
  state.salesOrders ||= [];
  if (!state.salesOrders.length) state.salesOrders.push(normalizeBill(structuredClone(seed.salesOrders[0])));
  return state.salesOrders[0];
}

function purchaseRows() {
  const bill = purchaseBill();
  const rows = bill?.sections?.exchange?.length ? bill.sections.exchange : [bill?.line].filter(Boolean);
  return rows.map((row) => normalizeBillLine({ ...row, item: row.item || "OG", itemName: row.itemName || "OLD GOLD", rateLessPct: row.rateLessPct || 0, taxPct: row.taxPct || 0 }, 0, bill, "purchase"));
}

function purchaseFinancials(rows, bill = purchaseBill()) {
 const billAmount = sumLines(rows);
 const addition = Number(bill?.addition || 0), discount = Number(bill?.discount || 0);
 const gstVat = rows.reduce((sum,row)=>sum+Number(row.tax||0),0);
 const cess = Number(bill?.cess || 0) + rows.reduce((sum,row)=>sum+Number(row.cessAmount||0),0);
 const tdsTcs = Number(bill?.tdsTcs || 0), roundOff = Number(bill?.roundOff || 0);
 const invoiceTotal = Math.max(0,billAmount+addition-discount+Number(bill?.cess||0)+tdsTcs)+roundOff;
 const payment = Number(bill?.cashPayment ?? invoiceTotal);
 return {billAmount,addition,discount,gstVat,cess,tdsTcs,invoiceTotal,roundOff,payment,accountBalance:invoiceTotal-payment};
}

// Local Purchase rates are entered per cent (no legacy two-zero workaround).
// Cnt values retain the reference screen's fractional-carat convention: .010 = 1 cent.
function dmdLocalStoneAmount(line, rateKey = "purchaseRate") {
  return dmdMoneyTerms([[line.caratCent || 0, line[rateKey] || 0, 100]]);
}

function dmdReturnFinancials(bill) {
  if (bill.returnType === "Local Purchase") {
    const ornamentAmount = dmdMoneySum((bill.ornamentLines || []).map(line => normalizeDmdWholesaleLine(line, { returnMode: true, returnType: "Local Purchase" }).total));
    const diamondAmount = dmdMoneySum((bill.diamondLines || []).map(line => dmdLocalStoneAmount(line)));
    const addition = Number(bill.addition || 0), discount = Number(bill.discount || 0);
    const taxable = dmdMoneySum([ornamentAmount, diamondAmount, addition, -discount]);
    const gst = dmdMoneyTerms([[taxable, bill.gstPct ?? bill.taxPct ?? 0, .01]]);
    const unroundedTotal = dmdMoneySum([taxable, gst]);
    const invoiceTotal = Math.round(unroundedTotal);
    const roundOff = dmdMoneySum([invoiceTotal, -unroundedTotal]);
    const cashPayment = Number(bill.cashPayment ?? bill.cash ?? 0);
    return { ornamentAmount, billAmount: ornamentAmount, addition, discount, diamondAmount, taxable, gst, unroundedTotal, roundOff, invoiceTotal, cashPayment, balance: dmdMoneySum([invoiceTotal, -cashPayment]) };
  }

  const ornamentAmount = (bill.ornamentLines || []).reduce((sum, line) => sum + Number(line.salesAmt || line.amount || 0), 0);
  const diamondAmount = (bill.diamondLines || []).reduce((sum, line) => sum + Number(line.amount || (line.caratCent * line.sellingRate) || 0), 0);
  const billAmount = ornamentAmount + diamondAmount;
  const taxable = billAmount + Number(bill.addition || 0) - Number(bill.discount || 0);
  const gst = taxable * (Number(bill.gstPct || bill.taxPct || 0) / 100);
  const invoiceTotal = taxable + gst;
  const cashPayment = Number(bill.cashPayment || bill.cash || 0);
  const balance = invoiceTotal - cashPayment;
  return { billAmount, addition: bill.addition, discount: bill.discount, diamondAmount, gst, invoiceTotal, cashPayment, balance };
}

function dmdWholesaleFinancials(bill) {
  const ornamentAmount = bill.ornamentLines.reduce((sum, line) => sum + Number(line.salesAmt || line.amount || 0), 0);
  const diamondAmount = bill.diamondLines.reduce((sum, line) => sum + Number(line.amount || (line.caratCent * line.sellingRate) || 0), 0);
  const billAmount = ornamentAmount + diamondAmount;
  const taxable = billAmount + Number(bill.addition || 0) - Number(bill.discount || 0);
  const gst = taxable * (Number(bill.gstPct || 0) / 100);
  const invoiceTotal = taxable + gst;
  const balance = invoiceTotal - Number(bill.cashPayment || 0);
  return { billAmount, addition: bill.addition, discount: bill.discount, diamondAmount, gst, invoiceTotal, cashPayment: bill.cashPayment, balance };
}

function diamondPurchaseFinancials(bill) {
  const ornamentAmount=dmdMoneySum((bill.ornamentLines||[]).map(diamondPurchaseGoldAmount));
  const diamondAmount=dmdMoneySum((bill.diamondLines||[]).map(line=>normalizeDmdPurchaseStoneLine(line).amount));
  const billAmount=dmdMoneySum([ornamentAmount,diamondAmount]);
  const addition=dmdMoneySum([bill.addition||0]),discount=dmdMoneySum([bill.discount||0]);
  const taxable=Math.max(0,dmdMoneySum([billAmount,addition,-discount]));
  const gst=dmdMoneyTerms([[taxable,bill.gstPct||0,.01]]),tcs=dmdMoneyTerms([[taxable,bill.tcsPct||0,.01]]),tds=dmdMoneyTerms([[taxable,bill.tdsPct||0,.01]]);
  const invoiceTotal=dmdMoneySum([taxable,gst,tcs,-tds]);
  const cashPayment=dmdMoneySum([bill.cashPayment||0]),balance=dmdMoneySum([invoiceTotal,-cashPayment]);
  return {ornamentAmount,billAmount,addition,discount,diamondAmount,taxable,gst,tcs,tds,invoiceTotal,cashPayment,balance};
}
function diamondPurchaseGoldAmount(line) {
  // Recalculate from entered values; cached amounts must never override changed weights/rates.
  if(line.gross!==undefined&&line.goldRate!==undefined){
    const net=dmdDecimalNumber(dmdDecimalAdd(dmdDecimal(line.gross),dmdDecimal(-Number(line.stone||0))));
    const basis=line.salesType==='Nos'?Number(line.nos??line.qty??1):Math.max(0,net);
    return dmdMoneyTerms([[basis,line.goldRate],[basis,line.goldRate,line.va||0,.01],[line.stone||0,line.stonePrice||0],[Math.max(0,net),line.purMc||0]]);
  }
  // Compatibility for imported rows that contain only monetary components.
  const calculated=line.goldAmount===undefined?normalizeDmdWholesaleLine(line):line;
  return dmdMoneySum([calculated.goldAmount||0,calculated.vaAmount||0,calculated.stoneAmount||0,calculated.purchaseMaking||0]);
}

function diamondPurchaseReturnFinancials(bill) {
  const ornamentAmount = (bill.ornamentLines || []).reduce((sum, line) => sum + Number(line.goldAmount || 0) + Number(line.stoneAmount || 0) + Number(line.purchaseMaking || 0), 0);
  const diamondAmount = (bill.diamondLines || []).reduce((sum, line) => sum + normalizeDmdPurchaseStoneLine(line).amount, 0);
  const billAmount = ornamentAmount + diamondAmount;
  const taxable = Math.max(0, billAmount + Number(bill.addition || 0) - Number(bill.discount || 0));
  const gst = taxable * (Number(bill.gstPct || 0) / 100);
  const invoiceTotal = taxable + gst;
  const balance = invoiceTotal - Number(bill.cashPayment || 0);
  return { billAmount, addition: bill.addition, discount: bill.discount, diamondAmount, gst, invoiceTotal, cashPayment: bill.cashPayment, balance };
}

function dmdStonePurchaseFinancials(bill) {
  const billAmount=dmdMoneySum((bill.lines||[]).map(line=>normalizeDmdPurchaseStoneLine(line).amount));
  const addition=dmdMoneySum([bill.addition||0]),discount=dmdMoneySum([bill.discount||0]);
  const invoiceTotal=Math.max(0,dmdMoneySum([billAmount,addition,-discount]));
  const cashPayment=dmdMoneySum([bill.cashPayment||0]),balance=dmdMoneySum([invoiceTotal,-cashPayment]);
  return {billAmount,addition,discount,invoiceTotal,cashPayment,balance};
}

function directPurchaseFinancials(bill) {
  const rows = bill?.lines || [];
  const billAmount = rows.reduce((sum, line) => sum + Number(line.itemTotal || line.amount || 0), 0);
  const gstVat = rows.reduce((sum, line) => sum + Number(line.tax || 0), 0);
  const addition = Number(bill?.addition || 0);
  const discount = Number(bill?.discount || 0);
  const cess = Number(bill?.cess || 0) + rows.reduce((sum, line) => sum + Number(line.cessAmount || 0), 0);
  const subTotal = Math.max(0, billAmount + addition - discount + cess);
  const roundOff = Number(bill?.roundOff || 0);
  const invoiceTotal = subTotal + roundOff;
  const payment = Number(bill?.cashPayment || 0);
  const accountBalance = invoiceTotal - payment;
  return { billAmount, addition, discount, gstVat, cess, invoiceTotal, roundOff, payment, accountBalance };
}

function dmdWholeSalesClassicFinancials(bill) {
  const salesTotal = (bill.lines || []).reduce((sum, line) => sum + Number(line.amount || 0), 0);
  const gstAmount = salesTotal * (Number(bill.gstPct ?? bill.taxPct ?? 3) / 100);
  const certification = Number(bill.certification || 0), huidCharge = Number(bill.huidCharge || 0);
  const subTotal = salesTotal + certification + huidCharge + Number(bill.addition || 0) - Number(bill.discount || 0);
  const billAmount = subTotal + gstAmount + Number(bill.tdsTcs || 0);
  const cash = Number(bill.cash ?? bill.cashPayment ?? 0);
  const balance = billAmount - cash;
  return { salesTotal, certification, huidCharge, gstAmount, addition: bill.addition, discount: bill.discount, subTotal, tdsTcs: bill.tdsTcs || 0, billAmount, cash, balance };
}

function diamondPurchaseTotals(totals) {
  return `
    <div class="transaction-bottom-grid dmd-bottom diamond-purchase-bottom">
      <div></div>
      <div></div>
      <div class="adjustments total-block">
        ${readout("Gold Amount", money(totals.ornamentAmount))}
        ${readout("Diamond Amount", money(totals.diamondAmount))}
        ${readout("Items Total (Gold + Diamond)", money(totals.billAmount))}
        ${dmdAdjustmentField("Addition", "addition", totals.addition)}
        ${dmdAdjustmentField("Discount", "discount", totals.discount)}
        ${dmdAdjustmentField("TCS %", "tcsPct", state.diamondPurchases[0].tcsPct)}
        ${readout("TCS", money(totals.tcs))}
        ${dmdAdjustmentField("TDS %", "tdsPct", state.diamondPurchases[0].tdsPct)}
        ${readout("TDS", money(totals.tds))}
        ${dmdAdjustmentField("GST %", "gstPct", (purchaseView === "Diamond Purchase Return" ? state.diamondPurchaseReturns[0] : state.diamondPurchases[0]).gstPct ?? 3)}
        ${readout("Gst", money(totals.gst))}
        ${readout("Invoice Total", money(totals.invoiceTotal))}
        ${dmdAdjustmentField("Cash Payment", "cashPayment", totals.cashPayment)}
        ${readout("Balance", money(totals.balance))}
      </div>
    </div>
  `;
}

function diamondPurchaseReturnTotals(totals) {
  return `
    <div class="transaction-bottom-grid dmd-bottom diamond-purchase-bottom">
      <div></div>
      <div></div>
      <div class="adjustments total-block">
        ${readout("Bill Amount", money(totals.billAmount))}
        ${dmdAdjustmentField("Addition", "addition", totals.addition)}
        ${dmdAdjustmentField("Discount", "discount", totals.discount)}
        ${readout("Diamond Amount", money(totals.diamondAmount))}
        ${dmdAdjustmentField("GST %", "gstPct", currentCustomerBill(document.querySelector(".diamond-purchase-shell"))?.gstPct ?? 3)}
        ${readout("Gst", money(totals.gst))}
        ${readout("Invoice Total", money(totals.invoiceTotal))}
        ${dmdAdjustmentField("Cash Payment", "cashPayment", totals.cashPayment)}
        ${readout("Balance", money(totals.balance))}
      </div>
    </div>
  `;
}

function dmdStonePurchaseTotals(totals) {
  return `
    <div class="transaction-bottom-grid dmd-bottom dmd-stone-purchase-bottom">
      <div></div>
      <div></div>
      <div class="adjustments total-block">
        ${readout("Bill Amount", money(totals.billAmount))}
        ${dmdAdjustmentField("Addition", "addition", totals.addition)}
        ${dmdAdjustmentField("Discount", "discount", totals.discount)}
        ${readout("Invoice Total", money(totals.invoiceTotal))}
        ${dmdAdjustmentField("Cash Payment", "cashPayment", totals.cashPayment)}
        ${readout("Balance", money(totals.balance))}
      </div>
    </div>
  `;
}

function directPurchaseTotals(totals) {
  return `
    <div class="transaction-bottom-grid purchase-bottom direct-purchase-bottom">
      <div class="adjustments">
        ${readout("Bill Amount", money(totals.billAmount))}
        ${billAdjustmentField("Addition", "addition", totals.addition, "record")}
        ${billAdjustmentField("Discount", "discount", totals.discount, "record")}
        ${readout("GST / VAT", money(totals.gstVat))}
        ${billAdjustmentField("Cess Amt", "cess", totals.cess, "record")}
      </div>
      <div class="purchase-payment-lines">
        <input value="0" />
        <input value="0.000" />
        <input value="0.000" />
        <input value="0.000" />
      </div>
      <div class="adjustments total-block">
        ${readout("Invoice Total", money(totals.invoiceTotal))}
        ${billAdjustmentField("Round off", "roundOff", totals.roundOff, "record")}
        ${readout("Account Balance", money(totals.accountBalance))}
        ${billAdjustmentField("Cash Payment", "cashPayment", totals.payment, "record")}
        ${readout("Account Balance", money(totals.accountBalance))}
      </div>
    </div>
  `;
}

function dmdReturnTotals(totals, bill = state.dmdWholesales?.[0]) {
  return `
    <div class="transaction-bottom-grid dmd-bottom">
      <div></div>
      <div class="adjustments">
        ${readout("Sales Total", money(totals.salesTotal))}
        ${billAdjustmentField("Certification", "certification", totals.certification)}
        ${billAdjustmentField("HUID Charge", "huidCharge", totals.huidCharge)}
        ${billAdjustmentField("GST %", "gstPct", bill?.gstPct ?? 3)}
        ${readout("GST Amount", money(totals.gstAmount))}
      </div>
      <div class="adjustments">
        ${billAdjustmentField("Addition", "addition", totals.addition, "record")}
        ${billAdjustmentField("Discount", "discount", totals.discount, "record")}
        ${readout("Sub Total", money(totals.subTotal))}
        ${billAdjustmentField("TDS/TCS", "tdsTcs", totals.tdsTcs, "record")}
      </div>
      <div class="adjustments total-block">
        ${readout("Bill Amount", money(totals.billAmount))}
        ${billAdjustmentField("Cash", "cash", totals.cash, "record")}
        ${readout("Balance", money(totals.balance))}
      </div>
    </div>
  `;
}

function dmdWholesaleTotals(totals, bill = state.dmdReturns?.[0]) {
  return `
    <div class="transaction-bottom-grid dmd-bottom">
      <div></div>
      <div></div>
      <div class="adjustments total-block">
        ${readout("Bill Amount", money(totals.billAmount))}
        ${billAdjustmentField("Addition", "addition", totals.addition, "record")}
        ${billAdjustmentField("Discount", "discount", totals.discount, "record")}
        ${readout("Diamond Amount", money(totals.diamondAmount))}
        ${billAdjustmentField("GST %", "gstPct", bill?.gstPct ?? 3)}
        ${readout("Gst", money(totals.gst))}
        ${bill?.returnType === "Local Purchase" ? readout("Round Off", money(totals.roundOff)) : ""}
        ${readout("Invoice Total", money(totals.invoiceTotal))}
        ${billAdjustmentField("Cash Payment", "cashPayment", totals.cashPayment, "record")}
        ${readout("Balance", money(totals.balance))}
      </div>
    </div>
  `;
}

function returnTotals(returnTotal, bill = state.bills[0]) {
 const addition = Number(bill?.addition || 0), discount = Number(bill?.discount || 0);
 const invoiceTotal = Math.max(0,returnTotal+addition-discount);
 const payment = Number(bill?.cashPayment ?? invoiceTotal);
 return '<div class="transaction-bottom-grid return-bottom"><div class="adjustments">' + readout('Return Total',money(returnTotal)) + billAdjustmentField('Addition','addition',addition,'return') + billAdjustmentField('Discount','discount',discount,'return') + '</div><div></div><div class="adjustments total-block">' + readout('Bill Amount',money(invoiceTotal)) + billAdjustmentField('Cash Paid','cashPayment',payment,'return') + readout('Balance',money(invoiceTotal-payment)) + '</div></div>';
}

function salesOrderTotals(order) {
  const financials = billFinancials(order);
  const advanceSummary = orderAdvanceSummary(order);
  const advance = advanceSummary.netAdvance;
  return `
    <div class="transaction-bottom-grid order-bottom">
      <div class="adjustments">
        ${readout("Quotation Return", money(financials.returnTotal))}
        ${readout("Quotation Exchange", money(financials.exchangeTotal))}
        <label class="readout editable-readout"><span>Due Date</span><span class="field-pair"><input value="0" /><input type="date" value="${toDateInputValue(order.dueDate)}" /></span></label>
      </div>
      <div class="adjustments">
        ${cardReadout(money(order.adjustments?.card || 0), "order")}
        ${readout("Original Advance", money(order.paymentBreakup?.cash || 0))}
        ${readout("Available Advance", money(advance))}
      </div>
      <div class="adjustments">
        <label class="readout editable-readout"><span>Tax%</span><span class="field-pair"><input value="${numericValue(order.line?.taxPct || 0, 2)}" /><input value="${moneyValue(financials.taxTotal)}" readonly /></span></label>
      </div>
      <div class="adjustments total-block">
        ${billAdjustmentField("Addition", "addition", order.totals?.addition || 0, "sales")}
        ${billAdjustmentField("Discount", "discount", order.totals?.flatDiscount || order.discount || 0, "sales")}
        ${readout("Quotation Total", money(financials.invoiceTotal))}
        ${readout("Customer Deposit", money(advance))}
        ${readout("Stock Impact", "None")}
        ${readout("Refunded", money(advanceSummary.advanceRefund))}
        ${readout("Quote Less Advance", money(advanceSummary.quoteBalance))}
      </div>
    </div>
  `;
}

function purchaseTotals(totals, showTaxExtras) {
  return `
    <div class="transaction-bottom-grid purchase-bottom">
      <div class="adjustments">
        ${readout("Bill Amount", money(totals.billAmount))}
        ${billAdjustmentField("Addition", "addition", totals.addition, "purchase")}
        ${billAdjustmentField("Discount", "discount", totals.discount, "purchase")}
        ${readout("GST / VAT", money(totals.gstVat))}
        ${showTaxExtras ? billAdjustmentField("Cess Amt", "cess", totals.cess, "purchase") + billAdjustmentField("TDS/TCS", "tdsTcs", totals.tdsTcs, "purchase") : ""}
      </div>
      <div class="purchase-payment-lines">
        <input />
        <input />
        <input />
        <input />
        <select><option>Cash in Hand</option><option>Scheme Cash</option></select>
        <select><option>Canara Bank Edak</option><option>Federal Bank Edak</option><option>Cash</option></select>
      </div>
      <div class="adjustments total-block">
        ${readout("Invoice Total", money(totals.invoiceTotal))}
        ${billAdjustmentField("Round off", "roundOff", totals.roundOff, "purchase")}
        ${billAdjustmentField(showTaxExtras ? "Payment" : "Cash Received", "cashPayment", totals.payment, "purchase")}
        ${readout(showTaxExtras ? "Account Balance" : "Ledger Balance", money(totals.accountBalance))}
      </div>
    </div>
  `;
}

function purchaseReturnTotals(totals) {
  return `
    <div class="transaction-bottom-grid purchase-return-bottom">
      <div class="adjustments">
        ${readout("Bill Amount", money(totals.billAmount))}
        ${billAdjustmentField("Addition", "addition", totals.addition, "purchase")}
        ${billAdjustmentField("Discount", "discount", totals.discount, "purchase")}
        ${readout("GST / VAT", money(totals.gstVat))}
      </div>
      <div class="purchase-payment-lines">
        <input />
        <input />
        <input />
        <input />
        <input />
      </div>
      <div class="adjustments total-block">
        ${readout("Invoice Total", money(totals.invoiceTotal))}
        ${readout("Account", money(totals.accountBalance))}
        ${billAdjustmentField("Cash Received", "cashPayment", totals.payment, "purchase")}
        ${readout("Ledger Balance", money(totals.accountBalance))}
      </div>
    </div>
  `;
}

function billingTotals(bill) {
  if (!bill) return "";
  const financials = billFinancials(bill);
  const adj = {
    ...bill.adjustments,
    salesReturn: financials.returnTotal,
    exchange: financials.exchangeTotal,
    totalAdjustments: financials.totalAdjustments
  };
  const totals = {
    ...bill.totals,
    salesTotal: financials.salesTotal,
    discountTotal: financials.discountTotal,
    taxTotal: financials.taxTotal,
    invoiceTotal: financials.invoiceTotal,
    cashReceived: financials.cashReceived,
    balance: financials.balance,
    refundAmount: financials.refundAmount
  };
  const payment = normalizePaymentBreakup(bill.paymentBreakup);
  const enteredPaymentTotal = payment.cash + payment.gpay + payment.card + payment.bank + payment.other;
  const displayedCash = enteredPaymentTotal > 0 ? payment.cash : Number(bill.totals?.cashReceived || bill.paid || 0);
  return `
    <div class="billing-bottom">
      <div class="adjustments">
        <h4>Adjustments</h4>
        ${readout("Sales Return", money(adj.salesReturn))}
        ${readout("Exchange", money(adj.exchange))}
        ${readout("SalesORD (F5)", money(adj.salesOrder))}
        ${removableReadout("Coupon", money(adj.coupon), "remove-discount", "coupon")}
        ${readout("Discount Total", money(financials.discountTotal))}
        ${readout("Total Deductions", money(adj.totalAdjustments))}
      </div>
      <div class="adjustments">
        <h4>Invoice</h4>
        ${readout("Sales Total", money(totals.salesTotal))}
        ${readout("Exchange Total", signedMoney(-adj.exchange))}
        ${readout("Return Total", signedMoney(-adj.salesReturn))}
        ${readout("DMD Amt", money(totals.dmdAmount))}
        ${readout("KFC,GST Amo", money(totals.kfcGstAmount))}
        ${billAdjustmentField("Addition", "addition", totals.addition, "sales")}
        ${removableReadout("Flat Disc", money(totals.flatDiscount), "remove-discount", "flatDiscount")}
        ${billAdjustmentField("Rate Difference", "rateDifference", totals.rateDifference, "sales")}
        ${readout("Tax Total", money(financials.taxTotal))}
      </div>
      <div class="adjustments total-block">
        <h4>Payment</h4>
        ${readout("Invoice Total", signedMoney(totals.invoiceTotal))}
        <label class="readout editable-readout"><span>Discount</span><input data-sales-payment-field="flatDiscount" type="number" min="0" step="0.01" value="${moneyValue(totals.flatDiscount)}" /></label>
        <label class="readout editable-readout"><span>Cash Received</span><input data-sales-payment-field="cash" type="number" min="0" step="0.01" value="${moneyValue(displayedCash)}" /></label>
        <label class="readout editable-readout"><span>Card Payment</span><input data-sales-payment-field="card" type="number" min="0" step="0.01" value="${moneyValue(payment.card)}" /></label>
        <label class="readout editable-readout"><span>GPay / UPI</span><input data-sales-payment-field="gpay" type="number" min="0" step="0.01" value="${moneyValue(payment.gpay)}" /></label>
        <label class="readout editable-readout"><span>Bank Transfer</span><input data-sales-payment-field="bank" type="number" min="0" step="0.01" value="${moneyValue(payment.bank)}" /></label>
        ${readout("Status", financials.paymentLabel)}
        ${readout("Ledger Balance", money(totals.ledgerBalance))}
        ${billAdjustmentField("Round-off", "roundOff", totals.billAmountRoundOff, "sales")}
        ${readout("Total Received", money(totals.cashReceived))}
        ${financials.refundAmount > 0 ? readout("Refund Amount", money(financials.refundAmount)) : ""}
        ${readout(financials.refundAmount > 0 ? "Change / Refund Due" : "Balance Due", money(totals.balance))}
      </div>
    </div>
  `;
}

