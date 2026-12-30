function normalizeItemCategories(categories = {}) {
  const cleanMaster = (item = {}) => ({
    id: item.id || item.code || crypto.randomUUID(),
    name: item.name || "",
    status: item.status || "Active",
    description: item.description || ""
  });
  return {
    products: (categories.products || []).map(cleanMaster),
    brands: (categories.brands || []).map(cleanMaster),
    models: (categories.models || []).map(cleanMaster),
    units: (categories.units || []).map((item = {}) => ({
      id: item.id || crypto.randomUUID(),
      name: item.name || item.unitName || ""
    })),
    subGroups: (categories.subGroups || []).map((item = {}) => ({
      id: item.id || item.code || crypto.randomUUID(),
      name: item.name || "",
      remarks: item.remarks || item.description || ""
    })),
    prefixes: (categories.prefixes || []).map((item = {}, index) => ({
      id: item.id || String(item.number || index + 1),
      number: Number(item.number || index + 1),
      description: item.description || "",
      prefix: item.prefix || ""
    }))
  };
}

function normalizeMiscellaneous(misc = {}) {
  const source = sharedWorkspace ? misc : { ...seed.miscellaneous, ...misc };
  return {
    agents: (source.agents || []).map((item) => normalizeMiscParty(item, "A")),
    areas: (source.areas || []).map((item, index) => normalizeSimpleMisc(item, String(index + 1))),
    costCenters: (source.costCenters || []).map((item, index) => ({
      id: item.id || String(index + 1),
      name: item.name || "",
      controlAccount: item.controlAccount || "",
      isDefault: Boolean(item.isDefault)
    })),
    discountCoupons: (source.discountCoupons || []).map((item, index) => ({
      id: item.id || item.couponNo || `CP${String(index + 1).padStart(3, "0")}`,
      couponNo: item.couponNo || item.id || `CP${String(index + 1).padStart(3, "0")}`,
      value: Number(item.value || item.couponValue || 0),
      active: item.active !== false
    })),
    stockLocations: (source.stockLocations || []).map((item, index) => ({
      id: item.id || String(index + 1),
      name: item.name || item.locationName || "",
      isDefault: Boolean(item.isDefault)
    })),
    cards: (source.cards || []).map((item, index) => ({
      id: item.id || String(index + 1),
      code: item.code || String(index + 1),
      name: item.name || "",
      bank: item.bank || "",
      bankChargeId: item.bankChargeId || "Addition",
      commissionPct: Number(item.commissionPct || 0)
    })),
    counters: (source.counters || []).map((item, index) => normalizeSimpleMisc(item, String(index + 1))),
    taxSchedules: (source.taxSchedules || []).map((item, index) => ({
      id: item.id || String(index),
      value: Number(item.value || 0),
      description: item.description || "",
      purchaseTax: Number(item.purchaseTax || 0),
      salesTax: Number(item.salesTax || 0),
      cess: Number(item.cess || 0),
      inputVat: item.inputVat || ""
    })),
    nonTradeSuppliers: (source.nonTradeSuppliers || []).map((item) => normalizeMiscParty(item, "N"))
  };
}

function normalizeSimpleMisc(item = {}, fallbackId = "1") {
  return {
    id: item.id || fallbackId,
    name: item.name || item.areaName || "",
    description: item.description || ""
  };
}

function normalizeMiscParty(item = {}, prefix = "A") {
  return {
    id: item.id || `${prefix}${String(Math.floor(Math.random() * 9999)).padStart(4, "0")}`,
    name: item.name || "",
    subSchedule: item.subSchedule || (prefix === "A" ? "Agents" : "Supplier"),
    openingBalance: Number(item.openingBalance || 0),
    balanceType: item.balanceType || "Dr",
    opDate: item.opDate || new Date().toLocaleDateString("en-GB"),
    openingWeight: Number(item.openingWeight || 0),
    weightType: item.weightType || "Give",
    address: item.address || "",
    city: item.city || "",
    place: item.place || "",
    state: item.state || "KERALA",
    country: item.country || "INDIA",
    gstin: item.gstin || "",
    fax: item.fax || "",
    phone: item.phone || "",
    mobile: item.mobile || "",
    email: item.email || "",
    website: item.website || "",
    status: item.status || "Active",
    birthDate: item.birthDate || "26/12/2000",
    joinDate: item.joinDate || new Date().toLocaleDateString("en-GB")
  };
}

function normalizeItemMaster(item = {}) {
  const openingGross = Number(item.openingGross || item.gross || 0);
  const openingStone = Number(item.openingStone || item.stone || 0);
  const closingGross = Number(item.closingGross ?? openingGross);
  const closingStone = Number(item.closingStone ?? openingStone);
  return {
    id: item.id || item.itemId || crypto.randomUUID(),
    itemId: item.itemId || nextItemMasterId(),
    itemName: item.itemName || item.name || "",
    regionalName: item.regionalName || "",
    subGroup: item.subGroup || "",
    product: item.product || "Gold",
    brand: item.brand || "",
    model: item.model || "",
    description1: item.description1 || "",
    description2: item.description2 || "",
    hsnTax: item.hsnTax || "7113 / 3%",
    typeWastage: item.typeWastage || item.purity || "22ct",
    va: Number(item.va || 0),
    mcGram: Number(item.mcGram || 0),
    openingNos: Number(item.openingNos || item.qty || 0),
    openingGross,
    openingStone,
    openingNet: Number(item.openingNet ?? Math.max(0, openingGross - openingStone)),
    openingDate: item.openingDate || new Date().toLocaleDateString("en-GB"),
    itemStockTouch: Number(item.itemStockTouch || 0),
    closingNos: Number(item.closingNos ?? item.openingNos ?? item.qty ?? 0),
    closingGross,
    closingStone,
    closingNet: Number(item.closingNet ?? Math.max(0, closingGross - closingStone)),
    closingStockTouch: Number(item.closingStockTouch || item.itemStockTouch || 0),
    ornament: item.ornament !== false,
    barcodeCompulsory: Boolean(item.barcodeCompulsory),
    reservedItem: Boolean(item.reservedItem),
    hideInStockReports: Boolean(item.hideInStockReports)
  };
}

function normalizeParty(item) {
  const id = item.id || item.customerCode || item.customerId || crypto.randomUUID();
  return {
    id,
    customerCode: item.customerCode || item.customerId || (item.type === "Customer" ? id : ""),
    name: item.name || "",
    type: item.type || "Customer",
    phone: item.phone || "",
    mobile: item.mobile || item.phone || "",
    email: item.email || "",
    place: item.place || "",
    city: item.city || "",
    state: item.state || item.stateProvince || "KERALA",
    country: item.country || "INDIA",
    address: item.address || "",
    panGst: item.panGst || item.pan || "",
    gstin: item.gstin || item.panGst || item.pan || "",
    fax: item.fax || "",
    website: item.website || "",
    pinCode: item.pinCode || item.pin || "",
    aadhaar: item.aadhaar || item.aadhar || "",
    agent: item.agent || "",
    status: item.status || "Active",
    openingBalance: Number(item.openingBalance || 0),
    balanceType: item.balanceType || "Dr",
    openingWeight: Number(item.openingWeight || 0),
    weightType: item.weightType || "Give",
    birthDate: item.birthDate || "26/12/2000",
    joinDate: item.joinDate || new Date().toLocaleDateString("en-GB"),
    opDate: item.opDate || item.joinDate || new Date().toLocaleDateString("en-GB"),
    touch: Number(item.touch || 100),
    convTouch: Number(item.convTouch || 100),
    wastage: Number(item.wastage || 0)
  };
}

