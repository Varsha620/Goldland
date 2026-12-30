function findStockByBarcode(value,rows=state.stock||[]){
 const code=String(value||'').trim().toUpperCase();if(!code)return null;
 return rows.find(item=>String(item.barcode||'').toUpperCase()===code)||rows.find(item=>String(item.huid||'').toUpperCase()===code)||null;
}
function saleDetailsFromStock(stock){
 return {...stock,barcode:stock.barcode||stock.huid,itemCode:stock.itemId||stock.itemCode||stock.barcode||stock.huid,itemName:stock.itemName||stock.item,item:stock.itemName||stock.item,qty:Number(stock.qty??stock.nos??1),nos:Number(stock.qty??stock.nos??1),description:stock.description||'',huid:stock.bisUid||stock.huid||'',va:Number(stock.va??stock.vaPerc??0),mcPerGm:Number(stock.mcGram??stock.mcPerGrm??stock.mcPerGm??0),makingCharge:Number(stock.mc??stock.makingCharge??0),stoneCharge:Number(stock.stoneCharge??stock.stnCharge??0),dmdAmount:Number(stock.diamondAmount??stock.dmdAmount??0),taxPct:Number(stock.saleTaxPct??3),rate:activeGoldRate(),goldRate:activeGoldRate()};
}
function billStockLines(bill,{purchase=false,view=''}={}){
 if(/sales order|advance/i.test(view))return [];
 if(purchase&&/diamond/i.test(view))return [];
 if(purchase){const lines=bill.lines?.length?bill.lines:(bill.sections?.exchange||[]);return lines.map(line=>({line,sign:/return/i.test(view)?-1:1}));}
 if(view==='DMD Return/DMD OP'||view==='DMD Sales WholeSales')return [];
 const rows=[];
 for(const [section,lines] of Object.entries(bill.sections||{}))for(const line of lines){const sign=section==='sales'?-1:1;rows.push({line,sign});}
 return rows;
}
function postBillStock(bill,context={}){
 const movements=billStockLines(bill,context);if(!movements.length)return;
 const rows=structuredClone(state.stock||[]),old=bill.stockPosting?.entries||[],entries=[];
 const round=value=>Math.round((Number(value)+Number.EPSILON)*1000)/1000;
 const apply=(stock,delta)=>{
 stock.qty=round(Number(stock.qty??stock.nos??0)+delta.qty);stock.nos=stock.qty;
 stock.gross=round(Number(stock.gross||0)+delta.gross);stock.stone=round(Number(stock.stone||0)+delta.stone);stock.net=round(Number(stock.net??stock.netWeight??(Number(stock.closing||0)))+delta.net);
 stock.closing=stock.net;stock.closingNos=stock.qty;stock.closingNet=stock.net;
 stock.addition=round(Number(stock.addition||0)+Math.max(0,delta.net));stock.deduction=round(Number(stock.deduction||0)+Math.max(0,-delta.net));
 stock.status=stock.qty<=0&&Math.abs(stock.net)<.0005?'Sold Out':'Available';
 };
 // Roll back this bill's previous posting before validating the replacement, on a private copy.
 for(const prior of old){const stock=rows.find(row=>row.id===prior.stockId);if(!stock)throw Error('Stock source is missing; reload this bill before saving.');apply(stock,{qty:-prior.qty,gross:-prior.gross,stone:-prior.stone,net:-prior.net});stock.addition=round(Number(stock.addition||0)-Math.abs(prior.net));stock.deduction=round(Number(stock.deduction||0)-Math.abs(prior.net));}
 const used=new Set([...barcodeEntryUsedCodes(),...rows.map(row=>row.barcode).filter(Boolean).map(code=>code.toUpperCase())]);
 const assigned=[];
 for(const {line,sign} of movements){
 const qty=Number(line.qty??line.nos??1),gross=round(line.gross??line.grossWeight??0),stone=round(line.stone??line.stoneWeight??0),net=round(gross-stone);
 if(!Number.isFinite(qty)||qty<=0||!Number.isInteger(qty)||![gross,stone,net].every(Number.isFinite)||gross<0||stone<0||net<0)throw Error(`Invalid stock quantity or weight for ${line.itemName||line.barcode||'item'}.`);
 let code=String(line.barcode||'').trim().toUpperCase();
 let stock=code?findStockByBarcode(code,rows):null;
 if(!stock&&!code&&sign<0)stock=rows.find(row=>String(row.itemName||row.item||'').toLowerCase()===String(line.itemName||line.item||'').toLowerCase());
 if(!stock&&sign<0)throw Error(`No available stock for barcode/item ${code||line.itemName}.`);
 if(stock&&sign<0&&(stock.stockLocation||"Main Stock")!=="Main Stock")throw Error("This barcode is outside Main Stock. Record its transfer return before selling.");
 if(!stock){
 const master=state.itemMasters.find(item=>item.itemId===line.itemId||item.itemId===line.itemCode||item.itemName.toLowerCase()===String(line.itemName||line.item||'').toLowerCase());
 code ||= barcodeEntryNextCode(master?.itemId||line.itemId||'PU',used);used.add(code);
 stock={...line,id:crypto.randomUUID(),barcode:code,itemId:master?.itemId||line.itemId||line.itemCode||'',item:line.itemName||line.item,itemName:line.itemName||line.item,qty:0,nos:0,gross:0,stone:0,net:0,opening:0,addition:0,deduction:0,closing:0,purchaseSource:context.purchase?bill.id:undefined,purity:master?.typeWastage||line.goldType||'',category:master?.product||'',date:bill.date};rows.push(stock);
 }
 stock.id ||= crypto.randomUUID();
 if(sign<0&&(Number(stock.qty??stock.nos??0)+.0005<qty||Number(stock.gross||0)+.0005<gross||Number(stock.stone||0)+.0005<stone||Number(stock.net??stock.closing??0)+.0005<net))throw Error(`Insufficient stock for ${code||stock.barcode||line.itemName}. Available: ${stock.qty} pcs, ${Number(stock.net??stock.closing??0).toFixed(3)} g.`);
 const delta={stockId:stock.id,qty:sign*qty,gross:sign*gross,stone:sign*stone,net:sign*net};apply(stock,delta);entries.push(delta);assigned.push({line,barcode:stock.barcode||code});
 }
 if(rows.some(row=>['qty','gross','stone','net'].some(key=>Number(row[key]||0)<-.0005)))throw Error('This change would make stock negative; check later transactions first.');
 state.stock=rows;
 for(const item of assigned)if(item.barcode)item.line.barcode=item.barcode;
 bill.stockPosting={version:1,entries,postedAt:new Date().toISOString()};
}
function reverseBillStock(bill){
 if(bill.dmdStockPosting?.entries?.length){
   const entries=bill.dmdStockPosting.entries;
   for(const entry of entries){
     const item=(state.stock||[]).find(row=>row.id===entry.id);
     if(!item||JSON.stringify([item.qty,item.gross,item.stone,item.net,item.closing,item.deduction,item.status])!==entry.snapshot)throw Error('This purchase has subsequent stock movements. Reverse them before deleting the receipt.');
   }
   const ids=new Set(entries.map(entry=>entry.id));state.stock=state.stock.filter(item=>!ids.has(item.id));delete bill.dmdStockPosting;return;
 }
 if(!bill.stockPosting?.entries?.length)return;
 const rows=structuredClone(state.stock),round=value=>Math.round(Number(value)*1000)/1000;
 for(const entry of bill.stockPosting.entries){
 const stock=rows.find(row=>row.id===entry.stockId);if(!stock)throw Error('Stock source is missing. Reload the bill before deleting.');
 for(const key of ['qty','gross','stone','net'])stock[key]=round(Number(stock[key]??(key==='net'?stock.closing:0)??0)-entry[key]);
 stock.nos=stock.qty;stock.closingNos=stock.qty;stock.closingNet=stock.net;stock.closing=stock.net;
 stock.addition=round(Number(stock.addition||0)-Math.max(0,entry.net));stock.deduction=round(Number(stock.deduction||0)-Math.max(0,-entry.net));
 if(['qty','gross','stone','net'].some(key=>stock[key]<-.0005))throw Error('This receipt has later stock movements. Reverse those transactions before deleting it.');
 stock.status=stock.qty<=0&&Math.abs(stock.net)<.0005?'Sold Out':'Available';
 }
 state.stock=rows;delete bill.stockPosting;
}
function capturePendingStockEntry(bill, { allowEmpty = false } = {}){
 const normal=(active==='Sales'&&(['Sales Invoice','Sales Return'].includes(salesView)||(sharedWorkspace&&salesView==='Sales Order')))||(active==='Purchase'&&['Purchase Invoice','Purchase Return'].includes(purchaseView));
 if(!normal)return;
 document.querySelectorAll('.classic-entry-grid tbody tr').forEach(row=>{
 const code=row.querySelector('[data-line-field="barcode"]')?.value?.trim();
 const gross=parseEntryNumber(row.querySelector('[data-line-field="gross"]')?.value);
 if(!code&&gross<=0)return;
 const kind=active==='Purchase'?'exchange':entrySectionForRow(row),line=readEntryLine(row,active==='Purchase'?'purchase':kind);
 const section=kind==='order'?'sales':kind;
 bill.sections ||= {sales:[],exchange:[],return:[]};bill.sections[section] ||= [];
 const index=Number(row.dataset.editLineIndex);
 if(row.dataset.editLineIndex!==undefined&&Number.isInteger(index)&&index>=0&&index<bill.sections[section].length){line.id=bill.sections[section][index].id;bill.sections[section][index]=line;}else bill.sections[section].push(line);
 bill.line=line;
 });
 if(!allowEmpty&&!Object.values(bill.sections||{}).some(lines=>lines.length))throw Error('Enter at least one item before saving the bill.');
 applyBillFinancials(bill);
}

