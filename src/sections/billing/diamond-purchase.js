function dmdAdjustmentField(label, key, value) {
  return '<label class="readout editable-readout dmd-adjustment-readout"><span>' + label + '</span><input type="number" min="0" step="0.01" data-dmd-adjustment="' + key + '" value="' + Number(value || 0) + '" /></label>';
}
function setupDmdPurchaseControls() {
  document.querySelectorAll('[data-dmd-adjustment]').forEach(input => {
    const update = () => {
      const bill = currentCustomerBill(input.closest('.classic-billing-shell'));
      if (!bill) return;
      bill[input.dataset.dmdAdjustment] = Number(input.value || 0);
      saveState();
      if (purchaseView === 'Diamond Purchase') updateDiamondPurchaseInvoicePreview();
      if (purchaseView === 'DMD Stone Purchase') updateDmdStonePurchaseInvoicePreview();
    };
    input.addEventListener('input', update);
    input.addEventListener('change', () => { update(); if (!['Diamond Purchase','DMD Stone Purchase'].includes(purchaseView)) render(); });
  });
  document.querySelectorAll('[data-dmd-tab]').forEach(button => button.addEventListener('click', () => {
    dmdDetailsTab = button.dataset.dmdTab;
    const shell = button.closest('.classic-billing-shell');
    shell.querySelectorAll('[data-dmd-tab]').forEach(tab => tab.setAttribute('aria-selected', String(tab === button)));
    shell.querySelectorAll('.classic-entry-area').forEach(area => area.hidden = area.dataset.entryKind.endsWith('stone') !== (button.dataset.dmdTab === 'diamond'));
  }));
  document.querySelectorAll('.diamond-purchase-shell').forEach(shell => shell.querySelector('[data-dmd-tab=' + dmdDetailsTab + ']')?.click());
  document.querySelectorAll('[data-line-field=barcode], [data-line-field=itemCode], .classic-billing-shell [data-line-field=itemName]').forEach(input => {
    const autofill=()=>{
      const entryRow=input.closest('tr');
      if(active!=='Sales'||salesView==='Sales Order'||!entryRow||entryRow.dataset.stockFilling)return;
      if (input.dataset.lineField === "itemName" && !(sharedWorkspace && salesView === "Sales Invoice" && billingView === "Return")) return;
      const stock=findStockByBarcode(input.value);
      input.setCustomValidity?.('');
      if (sharedWorkspace && salesView === "Sales Invoice" && billingView === "Return") {
        const code = input.value.trim().toUpperCase();
        const original = sharedReturnSources.flatMap((bill) => bill.sections.sales.filter((line) =>
          line.barcode === code && !bill.sharedReturnedBarcodes.includes(code)))[0];
        if (!original) {
          if (input.value !== entryRow.dataset.returnItemName) delete entryRow.dataset.linkedBarcode;
          return;
        }
        entryRow.dataset.stockFilling = "1";
        entryRow.dataset.linkedBarcode = code;
        entryRow.dataset.returnItemName = original.itemName;
        try { fillEntryRow(entryRow, original, { weightDecimals: 4 }); }
        finally { delete entryRow.dataset.stockFilling; }
        return;
      }
      if (sharedWorkspace && salesView === "DMD Sales WholeSales") {
        if (!stock?.diamond || stock.status !== "Available") return;
        const values = { itemDescription: stock.itemName, qty: stock.qty, gross: stock.gross };
        if (!stock.gross) values.diamondWtCent = dmdDiamondWeightCents([{ ct: "Ct", caratCent: stock.carats }]);
        for (const [key, value] of Object.entries(values)) {
          const field = entryRow.querySelector(`[data-line-field="${key}"]`);
          if (field) field.value = value;
        }
        updateDmdReturnPreview(entryRow, readDmdReturnEntryLine(entryRow));
        return;
      }
      if(!stock)return;
      if(sharedWorkspace&&stock.diamond){input.setCustomValidity?.("Use a diamond transaction for this barcode.");return;}
      if(Number(stock.qty??stock.nos??0)<=0){input.setCustomValidity?.('This barcode is sold out.');return;}
      entryRow.dataset.stockFilling='1';
      const details = saleDetailsFromStock(stock);
      if (sharedWorkspace) Object.assign(details, { rate: stock.rate, goldRate: stock.rate, cessPct: stock.cessPct });
      try{fillEntryRow(entryRow,details,{weightDecimals:4});}finally{delete entryRow.dataset.stockFilling;}
    };
    input.addEventListener('input',autofill);input.addEventListener('change',autofill);
    if (active === "Sales" && salesView === "Sales Invoice" && billingView === "Sales" &&
        input.dataset.lineField === "barcode" && input.closest(".classic-billing-shell") && !input.disabled && !input.readOnly) {
      bindBarcodeSuggestions(input, () => (state.stock || []).filter(isAvailableGoldBarcode));
    }
  });
}

function isAvailableGoldBarcode({ qty, nos, diamond, stockLocation }) {
  return Number(qty ?? nos) > 0 && !diamond && (!stockLocation || stockLocation === "Main Stock");
}

function bindBarcodeSuggestions(input, candidates) {
  if (!input || input.disabled || input.readOnly) return;
  const list = document.createElement("datalist");
  list.id = `barcode-suggestions-${crypto.randomUUID()}`;
  input.setAttribute("list", list.id);
  input.after(list);
  input.addEventListener("input", () => {
    list.replaceChildren(...matchingBarcodes(input.value, candidates()).map(({ barcode, itemName, item }) => {
      const option = document.createElement("option");
      option.value = barcode;
      option.label = itemName || item || "";
      return option;
    }));
  });
}

function matchingBarcodes(value, stock) {
  const query = String(value).trim().toUpperCase();
  if (!query) return [];
  const matches = stock.filter(({ barcode }) => barcode && barcode.toUpperCase().includes(query));
  return matches.sort((left, right) =>
    Number(right.barcode.toUpperCase().startsWith(query)) - Number(left.barcode.toUpperCase().startsWith(query)) ||
    left.barcode.localeCompare(right.barcode)).slice(0, 20);
}
function validateDmdPurchase(bill) {
  const ornaments=bill.ornamentLines||[], diamonds=bill.diamondLines||bill.lines||[];
  if(!ornaments.length&&!diamonds.length) throw Error('Add at least one purchase item.');
  const nonnegative=(value,label)=>{const n=Number(value??0);if(!Number.isFinite(n)||n<0)throw Error(label+' must be a finite, non-negative number.');return n;};
  for(const line of ornaments){
    const gross=nonnegative(line.gross,'Gross weight'),stone=nonnegative(line.stone,'Stone weight');
    if(gross<=0||stone>gross)throw Error('Gross weight must be positive and stone weight cannot exceed gross weight.');
    const nos=nonnegative(line.nos??line.qty??1,'Nos');if(!Number.isInteger(nos)||nos<1)throw Error('Nos must be a positive whole number.');
    for(const key of ['goldRate','stonePrice','purMc','salesMc','va'])nonnegative(line[key],key);
    if(Number(line.va||0)>100)throw Error('VA percentage cannot exceed 100.');
  }
  for(const line of diamonds){
    if(nonnegative(line.caratCent,'Diamond weight')<=0)throw Error('Diamond weight must be positive.');
    for(const key of ['purchaseRate','sellingRate'])nonnegative(line[key],key);
    const nos=nonnegative(line.nos??1,'Nos');if(!Number.isInteger(nos)||nos<1)throw Error('Nos must be a positive whole number.');
    const pcs=nonnegative(line.pcs,'Diamond pieces');if(!Number.isInteger(pcs))throw Error('Diamond pieces must be a whole number.');
  }
  for(const key of ['addition','discount','cashPayment','gstPct','tcsPct','tdsPct']){
    const n=nonnegative(bill[key],key);if(key.endsWith('Pct')&&n>100)throw Error(key+' must be between 0 and 100.');
  }
  const amount=dmdMoneySum([...ornaments.map((line)=>diamondPurchaseGoldAmount(line,normalizeDmdWholesaleLine)),...diamonds.map(line=>normalizeDmdPurchaseStoneLine(line).amount),bill.addition||0]);
  if(Number(bill.discount||0)>amount)throw Error('Discount cannot exceed the purchase amount plus additions.');
}
function saveDmdPurchaseStock(bill, isReturn = false) {
  validateDmdPurchase(bill);
  // Plan the whole receipt privately; a failed validation must not partially change stock.
  const candidate=structuredClone(bill), ornaments=candidate.ornamentLines||[], diamonds=candidate.diamondLines||candidate.lines||[];
  for(const line of ornaments)line.barcode ||= 'DMD-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
  const standalone=diamonds.filter(stone=>!ornaments.some(line=>stone.barcode&&stone.barcode===line.barcode));
  for(const line of standalone)line.barcode ||= 'DMD-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
  const rows=[...ornaments,...standalone];
  const codes=new Set();for(const line of rows){const key=String(line.barcode).trim().toUpperCase();if(codes.has(key))throw Error('Duplicate purchase barcode: '+line.barcode);codes.add(key);}
  const fingerprint=JSON.stringify({ornaments,diamonds,isReturn});
  if(bill.dmdStockPosting?.fingerprint===fingerprint)return;
  const stockSnapshot=item=>JSON.stringify([item.qty,item.gross,item.stone,item.net,item.closing,item.deduction,item.status]);
  const previous=bill.dmdStockPosting;
  if(previous){for(const entry of previous.entries){const item=(state.stock||[]).find(row=>row.id===entry.id);if(!item||stockSnapshot(item)!==entry.snapshot)throw Error('This purchase has subsequent stock movements. Reverse them before editing the receipt.');}}
  const next=structuredClone(state.stock||[]);
  if(previous)for(const entry of previous.entries){const index=next.findIndex(row=>row.id===entry.id);if(index>=0)next.splice(index,1);}
  const entries=[];
  for(const line of rows){
    const existing=next.find(item=>String(item.barcode||item.huid||'').toUpperCase()===String(line.barcode).toUpperCase());
    if(existing&&!isReturn)throw Error('Barcode already exists in stock: '+line.barcode);
    const isOrnament=ornaments.includes(line),linked=isOrnament?diamonds.filter(stone=>stone.barcode===line.barcode):[line];
    if(isReturn){if(!existing||Number(existing.qty||0)<Number(line.nos||1))throw Error('Returned barcode is unavailable: '+line.barcode);existing.qty=0;existing.gross=0;existing.stone=0;existing.net=0;existing.closing=0;existing.status='Returned';continue;}
    const net=isOrnament?dmdDecimalNumber(dmdDecimalAdd(dmdDecimal(line.gross||0),dmdDecimal(-Number(line.stone||0)))):0;
    const sellingAmount=dmdMoneyTerms(linked.map(stone=>[stone.caratCent||0,stone.sellingRate||0]));
    const prior=previous?.entries.find(entry=>entry.barcode===line.barcode);
    const item=normalizeStock({...line,id:prior?.id||crypto.randomUUID(),purchaseSource:bill.id,barcode:line.barcode,huid:line.barcode,item:line.itemName||line.colorType||'Diamond',category:'Diamond',purity:line.goldType||'',qty:line.nos??1,gross:line.gross||0,stone:line.stone||0,net,opening:0,addition:net,deduction:0,closing:net,rate:isOrnament?line.goldRate:0,makingCharge:line.salesMc||0,diamondAmount:sellingAmount,dmdAmount:sellingAmount,dmdWgt:dmdDiamondWeightCents(linked),diamondWtCent:dmdDiamondWeightCents(linked),dmdType:'Cnt',sellingRate:linked[0]?.sellingRate||0,diamondLines:linked.map(stone=>({...stone})),status:'Available'});
    next.push(item);entries.push({id:item.id,barcode:line.barcode,snapshot:stockSnapshot(item)});
  }
  candidate.dmdStockPosting={fingerprint,entries};
  state.stock=next;Object.assign(bill,candidate);
}

function purchaseRecordDefinition() {
 return {"Diamond Purchase":["diamondPurchases",normalizeDiamondPurchaseBill],"Diamond Purchase Return":["diamondPurchaseReturns",normalizeDiamondPurchaseReturnBill],"DMD Stone Purchase":["dmdStonePurchases",normalizeDmdStonePurchaseBill],"Direct Purchase":["directPurchases",normalizeDirectPurchaseBill],"Direct Purchase Return":["directPurchaseReturns",normalizeDirectPurchaseReturnBill]}[purchaseView];
}
function currentPurchaseRecord() { const definition = purchaseRecordDefinition(); return definition ? state[definition[0]]?.[0] : purchaseBill(); }
function resetSavedBillEntry() {
 pendingDiamondHandoff = null; dmdDetailsTab = 'gold';
 const date = new Date().toLocaleDateString('en-GB');
 if (active === 'Purchase') {
   const definition = purchaseRecordDefinition();
   if (definition) {
     const [key,normalize] = definition; const records = state[key] ||= [];
     const entryNo = String(Math.max(0,...records.map(record => Number(record.entryNo) || 0)) + 1);
     records.unshift(normalize({entryNo,date}));
   } else state.bills.unshift(normalizeBill({id:crypto.randomUUID(),entryNo:String(Date.now()).slice(-6),billNo:'',date,type:purchaseView === 'Purchase Return' ? 'Purchase Return' : 'Purchase',sections:{sales:[],exchange:[],return:[]}}));
 } else {
   const records = currentSalesRecordCollection();
   const entryNo = String(Math.max(0,...records.map(record => Number(record.entryNo) || 0)) + 1);
   const normalize = salesView === 'DMD Return/DMD OP' ? normalizeDmdReturnBill : salesView === 'DMD Sales WholeSales' ? normalizeDmdWholesaleBill : normalizeBill;
   records.unshift(normalize({id:crypto.randomUUID(),entryNo,billNo:entryNo,date,type:salesView === 'Sales Order' ? 'Sales Order' : salesView === 'Sales Return' ? 'Return' : 'Sale',sections:{sales:[],exchange:[],return:[]}}));
 }
 const fresh = active === 'Purchase' ? currentPurchaseRecord() : currentSalesRecord();
 if (fresh) { fresh.saved=false; fresh.refNo = ''; if (fresh.sections) fresh.line = null; }
}

function billAdjustmentField(label, key, value, context = 'record') {
 const signed = ['roundOff','rateDifference','tdsTcs'].includes(key);
 return '<label class="readout editable-readout dmd-adjustment-readout"><span>'+label+'</span><input type="number" step="0.01" '+(signed?'':'min="0" ')+'data-bill-adjustment="'+key+'" data-adjustment-context="'+context+'" value="'+Number(value||0)+'" /></label>';
}
function setBillAdjustment(bill, key, value, context) {
 const signed = ['roundOff','rateDifference','tdsTcs'].includes(key);
 value = signed ? parseEntryNumber(value) : Math.max(0,parseEntryNumber(value));
 if(context === 'sales') {
   const totalKey = key === 'discount' ? 'flatDiscount' : key === 'roundOff' ? 'billAmountRoundOff' : key;
   bill.totals = {...bill.totals,[totalKey]:value};
   if(key === 'discount') bill.discount=value;
   applyBillFinancials(bill);
 } else { bill[key]=value; if(key==='cash') bill.cashPayment=value; }
}
function setupBillAdjustmentFields() {
 document.querySelectorAll('[data-bill-adjustment]').forEach(input=>input.addEventListener('change',()=>{
   const context=input.dataset.adjustmentContext;
   const bill=context==='purchase' ? currentPurchaseRecord() : currentCustomerBill(input.closest('.classic-billing-shell'));
   if(!bill) return;
   setBillAdjustment(bill,input.dataset.billAdjustment,input.value,context);
   saveState(); render();
 }));
}

function diamondPurchaseItemTotal(line, bill) {
 const linked = diamondPurchaseLinkedStones(line, bill);
 const diamondAmount = dmdMoneySum(linked.map(stone=>normalizeDmdPurchaseStoneLine(stone).amount));
 return dmdMoneySum([diamondPurchaseGoldAmount(line,normalizeDmdWholesaleLine),diamondAmount]);
}

function diamondPurchasePendingEntries() {
 const gold = document.querySelector('.diamond-purchase-ornament .classic-entry-grid tbody tr');
 const diamond = document.querySelector('.diamond-purchase-stone .classic-entry-grid tbody tr');
 const entries = [];
 if (gold) {
  const line = readDmdWholesaleEntryLine(gold);
  if (line.gross > 0 || line.purMc > 0 || line.itemId || line.itemDescription) entries.push({key:'ornamentLines',index:gold.dataset.editLineIndex,line});
 }
 if (diamond) {
  const line = readDmdPurchaseStoneEntryLine(diamond);
  if (line.caratCent > 0 || line.purchaseRate > 0 || line.pcs > 0) entries.push({key:'diamondLines',index:diamond.dataset.editLineIndex,line});
 }
 return entries;
}
function diamondPurchaseWithPending(bill, entries) {
 const preview = {...bill,ornamentLines:[...(bill.ornamentLines||[])],diamondLines:[...(bill.diamondLines||[])]};
 for (const entry of entries) {
  const collection = preview[entry.key], index = Number(entry.index);
  if (entry.index !== undefined && Number.isInteger(index) && index >= 0 && index < collection.length) {
   collection[index] = {...collection[index],...entry.line,id:collection[index].id,barcode:collection[index].barcode,itemId:collection[index].itemId,itemName:collection[index].itemName};
  } else collection.push(entry.line);
 }
 return preview;
}
function updateDiamondPurchaseInvoicePreview() {
 if (active !== 'Purchase' || purchaseView !== 'Diamond Purchase') return;
 const bill = state.diamondPurchases?.[0]; if (!bill) return;
 const totals = diamondPurchaseFinancials(diamondPurchaseWithPending(bill,diamondPurchasePendingEntries()),normalizeDmdWholesaleLine);
 const values = {'Gold Amount':totals.ornamentAmount,'Diamond Amount':totals.diamondAmount,'Items Total (Gold + Diamond)':totals.billAmount,'TCS':totals.tcs,'TDS':totals.tds,'Gst':totals.gst,'Invoice Total':totals.invoiceTotal,'Balance':totals.balance};
 document.querySelectorAll('.diamond-purchase-bottom .readout').forEach(readout=>{
  const label = readout.querySelector('span')?.textContent, target = readout.querySelector('strong');
  if (target && Object.hasOwn(values,label)) target.textContent = money(values[label]);
 });
}

function diamondPurchaseLinkedStones(line,bill) {
 // Item codes can repeat across ornaments; only the item's barcode identifies its stones.
 return (bill?.diamondLines||[]).filter(stone=>Boolean(line.barcode && stone.barcode && line.barcode===stone.barcode));
}
function diamondPurchaseItemSaleAmount(line,bill) {
 const calculated = line.goldAmount === undefined ? normalizeDmdWholesaleLine(line) : line;
 const gold = Number(calculated.goldAmount||0)+Number(calculated.vaAmount||0)+Number(calculated.stoneAmount||0)+Number(calculated.salesMaking||0);
 const diamonds = diamondPurchaseLinkedStones(line,bill).reduce((sum,stone)=>sum+Number(stone.caratCent||0)*Number(stone.sellingRate||0),0);
 return Math.round((gold+diamonds+Number.EPSILON)*100)/100;
}

