const barcodeListColumns=[['remove','X'],['pick','P'],['entryNo','EntryNo'],['iid','ID'],['name','Name'],['barcode','Barcode'],['bisUid','Bis_Uid'],['description','Description'],['nos','Nos'],['gross','GrossWeight'],['stone','StoneWeight'],['net','NetWeight'],['stnChr','StnCharge'],['vaPerc','VA_Perc'],['mcPerGrm','MCperGrm'],['mc','MC'],['otherCharge','OtherCharge'],['totalMC','TotalMC'],['smithName','Smith'],['pmcPerGrm','PMCperGrm'],['purchaseMC','PurchaseMC'],['dmdCarat','Dmdcarat'],['dmdPcs','DmdPcs'],['dmdSRate','DmdSRate'],['dmdPuRate','DmdPuRate'],['dmdSRate1','DmdSRate1'],['dmdSellRate1','dmdsellrate1'],['dmdSaleAmt','DmdSaleamt'],['clrStn','ClrStn'],['clrStnRate','ClrStnRate']];
function barcodeListNormalize(row={},record={}) {
 return {...row,entryNo:record.entryNo??row.entryNo??0,sourceEntryId:record.id||row.barcodeEntryId||row.sourceEntryId||'',iid:row.itemId||row.iid||'',name:row.itemName||row.name||row.item||'',category:row.category||row.itemCategory||'',type:row.goldType||row.type||row.purity||'',nos:Number(row.qty??row.nos??0),gross:Number(row.gross||0),stone:Number(row.stone||0),net:Number(row.net??row.netWeight??(Number(row.gross||0)-Number(row.stone||0))),bisUid:row.bisUid||row.bisUID||'',stnChr:Number(row.stoneCharge??row.stnChr??0),vaPerc:Number(row.va??row.vaPerc??0),mcPerGrm:Number(row.mcGram??row.mcPerGrm??0),mc:Number(row.mc??row.makingCharge??0),otherCharge:Number(row.other??row.otherCharge??0),totalMC:Number(row.totalMC??(Number(row.mc||0)+Number(row.other??row.otherCharge??0))),smithName:row.smith||row.smithName||'',pmcPerGrm:Number(row.pmcGram??row.pmcPerGrm??row.pmc??0),purchaseMC:Number(row.purchaseMC??row.pmc??0),dmdCarat:Number(row.dmdCarat??row.dmdWeight??row.dmdWgt??0),dmdPcs:Number(row.dmdPcs??row.pcs??0),dmdSRate:Number(row.dmdSRate??row.saleRate??row.sellingRate??0),dmdPuRate:Number(row.dmdPuRate??row.purchaseRate??0),dmdSaleAmt:Number(row.dmdSaleAmt??row.dmdSaleamt??0)};
}
function barcodeListData() {
 if (sharedWorkspace) {
  const masters = new Map(state.itemMasters.map((item) => [item.itemId, item]));
  return sharedStock.map((tag) => {
   const master = masters.get(tag.itemId);
   return barcodeListNormalize({ ...tag, ...tag.barcodeDetails, sourceEntryId: "", barcodeEntryId: "",
    category: master?.product || (tag.carats !== undefined ? "Diamond" : ""), purity: tag.purity || master?.typeWastage,
    bisUid: tag.huid || tag.bisUid, dmdCarat: tag.carats, dmdPcs: tag.pieces });
  });
 }
 const map=new Map();
 const add=(row,record)=>{if(!row.barcode)return;const normalized=barcodeListNormalize(row,record);map.set(String(row.barcode).toUpperCase(),{...map.get(String(row.barcode).toUpperCase()),...normalized});};
 BARCODE_WISE_CLOSING_STOCK.forEach(row=>add(row));
 (state.stock||[]).filter(row=>row.barcode).forEach(row=>add(row));
 (state.barcodeEntries||[]).forEach(record=>record.lines.forEach(row=>add(row,record)));
 return [...map.values()].map(row=>{const stock=(state.stock||[]).find(item=>item.barcode===row.barcode);return {...row,...(state.barcodeOverrides||{})[row.barcode],...(stock?{nos:Number(stock.qty??stock.nos??0),gross:Number(stock.gross||0),stone:Number(stock.stone||0),net:Number(stock.net??stock.closing??0)}:{})};});
}
function barcodeListItems() {
 const map=new Map((sharedWorkspace ? [] : ITEM_WISE_CLOSING_STOCK).map(row=>[row.itemId,{itemId:row.itemId,name:row.name,category:row.itemType,type:row.itemType==='Gold'?'22ct':row.itemType}]));
 state.itemMasters.forEach(row=>map.set(row.itemId,{itemId:row.itemId,name:row.itemName,category:row.product||'',type:row.typeWastage||''}));
 barcodeListData().forEach(row=>{if(row.iid&&!map.has(row.iid))map.set(row.iid,{itemId:row.iid,name:row.name,category:row.category||'',type:row.type||''});});
 return [...map.values()].filter(row=>!barcodeListCategory||row.category.toLowerCase()===barcodeListCategory.toLowerCase()).sort((a,b)=>a.name.localeCompare(b.name));
}
function barcodeListRows() {
 const query=String(barcodeListFilter.value||'').trim().toLowerCase(),items=barcodeListItems();
 return barcodeListData().filter(row=>(barcodeListViewAll||row.iid===selectedBarcodeListItem||
  (sharedWorkspace&&query===String(row.barcode).toLowerCase()))&&(!barcodeListCategory||items.some(item=>item.itemId===row.iid))&&
  (!query||[row.iid,row.name,row.barcode].some(value=>String(value).toLowerCase().includes(query))));
}
function barcodeListCell(row,key) {
 if(['entryNo','iid','name','barcode','bisUid','description','smithName'].includes(key))return escapeHtml(String(row[key]??''));
 return Number(row[key]||0).toFixed(['nos','dmdPcs'].includes(key)?0:key==='vaPerc'?2:3);
}
function barcodeListPrint() {
 const rows=barcodeListRows().filter(row=>!barcodeListSelected.length||barcodeListSelected.includes(row.barcode));
 if(!rows.length){toast('No matching barcode records to print.');return;}
 barcodePrintingOpen(rows.map(row=>({...row,itemId:row.iid,itemName:row.name,qty:row.nos||1,itemType:row.itemType||'Ormt',stoneMode:row.stoneMode||'Amt',stoneCharge:row.stnChr,va:row.vaPerc,mcGram:row.mcPerGrm,smith:row.smithName})));
 barcodePrintState.type='All';barcodePrintState.selected=barcodePrintState.rows.map((_,i)=>i);render();
}
document.addEventListener('click',event=>{
 const item=event.target.closest('[data-bl-item]');if(item){selectedBarcodeListItem=item.dataset.blItem;barcodeListFilter.value='';barcodeListSelected=[];render();return;}
 const action=event.target.closest('[data-bl-action]')?.dataset.blAction;
 if(action==='show'){const q=barcodeListFilter.value.trim().toLowerCase();if(q){const match=barcodeListData().find(row=>[row.iid,row.name,row.barcode].some(value=>String(value).toLowerCase()===q));if(match)selectedBarcodeListItem=match.iid;}render();}
 if(action==='print')barcodeListPrint();
 const remove=event.target.closest('[data-bl-remove]');if(remove&&!remove.disabled){const row=barcodeListData().find(r=>r.barcode===remove.dataset.blRemove),record=state.barcodeEntries?.find(r=>r.id===row?.sourceEntryId);if(!record)return;if(barcodeEntryGuard({id:record.id,lines:[row]})){toast('This barcode has subsequent transactions and cannot be removed.');return;}if(!window.confirm(`Remove barcode ${row.barcode} from entry ${record.entryNo}?`))return;record.lines=record.lines.filter(line=>line.barcode!==row.barcode);state.stock=state.stock.filter(line=>!(line.barcodeEntryId===record.id&&line.barcode===row.barcode));state.audit.unshift(audit(`Removed barcode ${row.barcode} from entry ${record.entryNo}`));saveState();barcodeListSelected=barcodeListSelected.filter(code=>code!==row.barcode);render();}
});
document.addEventListener('input',event=>{if(event.target.dataset.blFilter==='query')barcodeListFilter.value=event.target.value;});
document.addEventListener('change',event=>{
 const el=event.target;
 if(el.dataset.blFilter==='category'){barcodeListCategory=el.value;selectedBarcodeListItem=barcodeListItems()[0]?.itemId||'';render();}
 if(el.hasAttribute('data-bl-all')){barcodeListViewAll=el.checked;render();}
 if(el.hasAttribute('data-bl-refresh')){
  barcodeListRefresh=el.checked;
  barcodeListSelected=[];
  if (el.checked && sharedWorkspace) { void refreshSharedWorkspace("Barcode"); return; }
  if(el.checked)Object.assign(state,loadState());
  render();
 }
 if(el.dataset.blPick){barcodeListSelected=el.checked?[...new Set([...barcodeListSelected,el.dataset.blPick])]:barcodeListSelected.filter(code=>code!==el.dataset.blPick);const counter=document.querySelector('.bl-options>span');if(counter)counter.textContent=`${barcodeListRows().length} records · ${barcodeListSelected.length} selected`;}
});
document.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.dataset.blFilter==='query'){event.preventDefault();document.querySelector('[data-bl-action="show"]')?.click();}const row=event.target.closest('[data-bl-item]');if(row&&event.key==='Enter'){event.preventDefault();row.click();}});
var barcodeMultipleRows=[];
var barcodeMultipleInput='';
var barcodeMultipleQty=1;
var barcodeMultipleMessage='';
const barcodeMultipleColumns=[['sl','Sl'],['iid','ID'],['name','Item Name'],['description','Description'],['barcode','Barcode'],['itemType','Item Type'],['nos','Nos'],['gross','Gross'],['stone','Stone'],['net','Net Weight'],['stoneMode','StnMode'],['stnChr','StnCharge'],['vaPerc','VA %'],['mcPerGrm','MC/Grm'],['totalMC','Total MC'],['price','Price'],['bisUid','BIS'],['smithName','Smith'],['dmdCarat','Cl_DmdWght'],['dmdPcs','Cl_pcs'],['dmdSRate','cl_sellrate'],['dmdSaleAmt','DmdSaleamt'],['otherStone','otherStone'],['priceWithTax','gpricewithtax'],['clrStn','ClrStn'],['clrStnRate','ClrStnRate']];
function barcodeStandaloneEditScreen(){
 const row=barcodeItemEditDraft,totals=row?{nos:Number(row.qty||0),gross:Number(row.gross||0),stone:Number(row.stone||0),net:Number(row.gross||0)-Number(row.stone||0)}:{nos:0,gross:0,stone:0,net:0};
 return `${moduleSwitcher('Barcode',BARCODE_ITEMS,barcodeView,'data-barcode-section')}<section class="be-window bi-window" aria-label="Barcode Edit"><header class="bl-title">Barcode Edit</header><div class="bi-top"><div><label>Barcode<input data-bi-barcode value="${escapeHtml(barcodeItemEditInput)}" autocomplete="off"></label><label>Item Name<input readonly value="${escapeHtml(row?.itemName||'')}"></label></div><div class="bi-actions"><button data-bi-action="show">Show</button><button data-bi-action="update">Update</button><button data-bi-action="print">Print</button></div></div>${barcodeItemEditMessage?`<div class="be-message" role="status">${escapeHtml(barcodeItemEditMessage)}</div>`:''}<div class="bl-grid bi-grid" tabindex="0" role="region" aria-label="Barcode edit details">${row?`<table><thead><tr>${barcodeEntryFields.map(([,label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody><tr>${barcodeEntryFields.map(([key,label,type])=>`<td>${key==='net'?`<output data-bi-net>${totals.net.toFixed(3)}</output>`:Array.isArray(type)?`<select data-bi-field="${key}" aria-label="${label}">${type.map(value=>`<option ${row[key]===value?'selected':''}>${value}</option>`).join('')}</select>`:`<input data-bi-field="${key}" aria-label="${label}" ${['barcode','itemId','itemName'].includes(key)?'readonly':''} type="${type==='number'?'number':'text'}" ${type==='number'?'min="0" step="0.001"':''} value="${escapeHtml(String(row[key]??(type==='number'?0:'')))}">`}</td>`).join('')}</tr></tbody></table>`:''}</div><div class="bi-totals"><strong>Total</strong>${Object.entries(totals).map(([key,value])=>`<label>${({nos:'Nos',gross:'Gross',stone:'Stone',net:'Net'})[key]}<output data-bi-total="${key}">${row?value.toFixed(key==='nos'?0:3):''}</output></label>`).join('')}</div></section>`;
}
function barcodeMultipleAdd(){
 const code=barcodeMultipleInput.trim().toUpperCase();
 if(!code)throw Error('Enter a barcode.');
 if(!Number.isInteger(barcodeMultipleQty)||barcodeMultipleQty<1||barcodeMultipleQty>5000)throw Error('Qty must be a whole number from 1 to 5000.');
 const row=barcodeListData().find(r=>r.barcode.toUpperCase()===code);
 if(!row)throw Error(`Barcode ${code} was not found.`);
 const existing=barcodeMultipleRows.find(r=>r.barcode===row.barcode);
 if(existing)existing.printCopies+=barcodeMultipleQty;else barcodeMultipleRows.push({...row,printCopies:barcodeMultipleQty});
 if(barcodeMultipleRows.reduce((sum,r)=>sum+r.printCopies,0)>5000){if(existing)existing.printCopies-=barcodeMultipleQty;else barcodeMultipleRows.pop();throw Error('Print at most 5,000 stickers per job.');}
 barcodeMultipleInput='';barcodeMultipleMessage='';
}
function barcodeMultiplePrintScreen(){
 return `${moduleSwitcher('Barcode',BARCODE_ITEMS,barcodeView,'data-barcode-section')}<section class="be-window bm-window" aria-label="Barcode Printing"><header class="bl-title">Barcode Printing</header><div class="bm-controls"><label>Barcode<input autofocus data-bm-barcode value="${escapeHtml(barcodeMultipleInput)}" autocomplete="off" placeholder="Type barcode and press Enter"></label><label>Qty<input data-bm-qty type="number" min="1" max="5000" step="1" value="${barcodeMultipleQty}"></label><button data-bm-action="add">Add</button><button data-bm-action="print">Barcode Print</button></div>${barcodeMultipleMessage?`<div class="be-message" role="status">${escapeHtml(barcodeMultipleMessage)}</div>`:''}<div class="bl-grid bm-grid" tabindex="0" role="region" aria-label="Barcode printing queue"><table><thead><tr>${barcodeMultipleColumns.map(([,label])=>`<th>${label}</th>`).join('')}<th>Print Qty</th><th>Remove</th></tr></thead><tbody>${barcodeMultipleRows.map((row,index)=>`<tr>${barcodeMultipleColumns.map(([key])=>`<td>${key==='sl'?index+1:key==='itemType'?escapeHtml(row.itemType==='Ormt'?'Ornament':row.itemType||'Ornament'):key==='stoneMode'?escapeHtml(row.stoneMode==='Amt'?'Amount':row.stoneMode||'Amount'):barcodeListCell(row,key)}</td>`).join('')}<td><input type="number" min="1" max="5000" step="1" data-bm-copies="${index}" value="${row.printCopies}" aria-label="Print Qty for ${escapeHtml(row.barcode)}"></td><td><button data-bm-remove="${index}" aria-label="Remove ${escapeHtml(row.barcode)}">×</button></td></tr>`).join('')||'<tr><td colspan="28">Type a barcode and press Enter to add it to the print queue.</td></tr>'}</tbody></table></div><div class="bm-summary">${barcodeMultipleRows.length} barcodes · ${barcodeMultipleRows.reduce((sum,r)=>sum+r.printCopies,0)} stickers</div></section>`;
}
function barcodeMultiplePrint(){
 if(barcodeMultipleInput.trim())barcodeMultipleAdd();
 if(!barcodeMultipleRows.length)throw Error('Add at least one barcode to print.');
 const total=barcodeMultipleRows.reduce((sum,row)=>sum+row.printCopies,0);
 if(total>5000||barcodeMultipleRows.some(row=>!Number.isInteger(row.printCopies)||row.printCopies<1))throw Error('Enter valid print quantities, up to 5,000 stickers per job.');
 const labels=barcodeMultipleRows.flatMap(row=>Array.from({length:row.printCopies},()=>row));
 if(labels.length>5000)throw Error('Print at most 5,000 stickers per job.');
 const paper=`<div class="bp-label-sheet bm-print-sheet" style="--tag-width:55mm;--tag-height:25mm">${labels.map(row=>`<article class="bp-tag"><strong>${escapeHtml(row.name)}</strong>${barcodeTagSvg(row.barcode)}<b>${escapeHtml(row.barcode)}</b><div>G: ${row.gross.toFixed(3)} · S: ${row.stone.toFixed(3)} · N: ${row.net.toFixed(3)}</div><div>VA: ${Number(row.vaPerc||0).toFixed(2)}% · MC: ${Number(row.mc||0).toFixed(2)}</div>${row.bisUid?`<div>BIS: ${escapeHtml(row.bisUid)}</div>`:''}</article>`).join('')}</div>`;
 document.querySelector('.bm-print-sheet')?.remove();document.body.insertAdjacentHTML('beforeend',paper);
 window.print();
}
window.addEventListener?.('afterprint',()=>document.querySelector('.bm-print-sheet')?.remove());
document.addEventListener('input',event=>{if(event.target.hasAttribute('data-bm-barcode'))barcodeMultipleInput=event.target.value;if(event.target.hasAttribute('data-bm-qty'))barcodeMultipleQty=Number(event.target.value);});
document.addEventListener('change',event=>{if(event.target.hasAttribute('data-bm-copies')){const row=barcodeMultipleRows[Number(event.target.dataset.bmCopies)],qty=Number(event.target.value);if(Number.isInteger(qty)&&qty>0&&qty<=5000)row.printCopies=qty;else event.target.value=row.printCopies;}});
document.addEventListener('click',event=>{
 const remove=event.target.closest('[data-bm-remove]');if(remove){barcodeMultipleRows.splice(Number(remove.dataset.bmRemove),1);render();return;}
 const action=event.target.closest('[data-bm-action]')?.dataset.bmAction;if(!action)return;
 try{barcodeMultipleMessage='';if(action==='add')barcodeMultipleAdd();if(action==='print'){barcodeMultiplePrint();return;}}catch(error){barcodeMultipleMessage=error.message;}
 render();document.querySelector('[data-bm-barcode]')?.focus();
});
document.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.hasAttribute('data-bm-barcode')){event.preventDefault();document.querySelector('[data-bm-action="add"]')?.click();}});
var barcodeItemEditInput='';
var barcodeItemEditDraft=null;
var barcodeItemEditSource=null;
var barcodeItemEditMessage='';
let sharedBarcodeEditPending = null;

async function sharedBarcodeEditAction(action) {
 if (sharedBusy || sharedStaff?.role !== "admin") return;
 sharedBusy = true;
 try {
   if (action === "print") return barcodeItemEditPrint();
   if (action === "show") {
     if (sharedBarcodeEditPending) throw new Error("Retry Update to confirm the pending edit first.");
     const { edit } = await sharedRequest(`/api/pilot/barcode-edit?barcode=${encodeURIComponent(barcodeItemEditInput.trim())}`);
     barcodeItemEditSource = edit;
     barcodeItemEditDraft = { ...edit };
     barcodeItemEditMessage = edit.available ? "" : "This barcode is unavailable for editing.";
     return;
   }
   if (!sharedBarcodeEditPending) {
     const source = barcodeItemEditSource;
     if (!source || source.barcode !== barcodeItemEditInput.trim().toUpperCase()) {
       throw new Error("Use Show to load the barcode currently entered.");
     }
     if (!source.available) throw new Error("This barcode is unavailable for editing.");
     const line = barcodeEntryCalculate(barcodeItemEditDraft);
     const details = Object.fromEntries(barcodeEntryFields
       .filter(([key]) => !["itemId", "itemName", "barcode", "qty", "gross", "stone", "net"].includes(key))
       .map(([key]) => [key, line[key]]));
     sharedBarcodeEditPending = { id: crypto.randomUUID(), header: { date: new Date().toLocaleDateString("en-GB") },
       lines: [{ barcode: source.barcode, expectedGross: source.gross, expectedStone: source.stone,
         revision: source.revision, correction: source.correction, qty: line.qty, gross: line.gross, stone: line.stone, details }] };
   }
   const { document: saved } = await sharedRequest("/api/pilot/stock-documents/barcode-edit", "POST", sharedBarcodeEditPending);
   sharedBarcodeEditPending = null;
   const barcode = saved.lines[0].barcode;
   const { edit } = await sharedRequest(`/api/pilot/barcode-edit?barcode=${encodeURIComponent(barcode)}`);
   barcodeItemEditSource = edit;
   barcodeItemEditDraft = { ...edit };
   state.stock = sharedStock = (await sharedRequest("/api/pilot/stock-register")).stock;
   barcodeItemEditMessage = `Barcode ${barcode} updated.`;
 } catch (error) {
   if ([400, 403, 404, 409].includes(error.status)) sharedBarcodeEditPending = null;
   if (action === "show" && !sharedBarcodeEditPending) {
     barcodeItemEditSource = null;
     barcodeItemEditDraft = null;
   }
   barcodeItemEditMessage = sharedBarcodeEditPending ? `${error.message} Retry Update to confirm the edit.` : error.message;
 } finally {
   sharedBusy = false;
   render();
 }
}
function barcodeItemEditShow(){
 const row=barcodeListData().find(r=>r.barcode.toUpperCase()===barcodeItemEditInput.trim().toUpperCase());
 barcodeItemEditDraft=null;barcodeItemEditSource=null;
 if(!row)throw Error('Barcode not found. Enter an existing barcode.');
 barcodeItemEditSource=structuredClone(row);
 barcodeItemEditDraft={...row,itemId:row.iid,itemName:row.name,qty:row.nos,gross:row.gross,stone:row.stone,itemType:row.itemType||'Ormt',stoneMode:row.stoneMode||'Amt',stoneCharge:row.stnChr,va:row.vaPerc,mcGram:row.mcPerGrm,other:row.otherCharge,smith:row.smithName,pmcGram:row.pmcPerGrm,pmc:row.purchaseMC};
}
function barcodeItemEditUpdate(){
 if(!barcodeItemEditDraft||!barcodeItemEditSource)throw Error('Use Show to load a barcode before updating.');
 if(barcodeItemEditInput.trim().toUpperCase()!==barcodeItemEditSource.barcode.toUpperCase())throw Error('Use Show to load the barcode currently entered.');
 const line=barcodeEntryCalculate(barcodeItemEditDraft),source=barcodeItemEditSource;
 if(!Number.isInteger(line.qty)||line.qty<0)throw Error('Nos must be a non-negative whole number.');
 if(barcodeEntryFields.some(([key,,type])=>type==='number'&&(!Number.isFinite(line[key])||line[key]<0))||line.stone>line.gross)throw Error('Enter valid values. Stone weight cannot exceed gross weight.');
 if(barcodeEntryGuard({id:source.sourceEntryId,lines:[line]}))throw Error('This barcode has subsequent transactions and cannot be changed.');
 const record=(state.barcodeEntries||[]).find(r=>r.id===source.sourceEntryId);
 if(record){const index=record.lines.findIndex(r=>r.barcode===source.barcode);if(index<0)throw Error('Source entry has changed. Reload the barcode.');record.lines[index]={...record.lines[index],...line};}
 const stock=state.stock.find(r=>workflowKey(r.barcode)===workflowKey(source.barcode));
 if(stock){
   const previousNet=Number(stock.net??stock.closing??0),delta=workflowRound(line.net-previousNet);
   const ledger=record?{opening:0,addition:line.net,deduction:0}:{addition:workflowRound(Number(stock.addition||0)+Math.max(0,delta)),deduction:workflowRound(Number(stock.deduction||0)+Math.max(0,-delta))};
   Object.assign(stock,line,ledger,{item:line.itemName,nos:line.qty,closing:line.net,closingNos:line.qty,closingNet:line.net,vaPerc:line.va,makingCharge:line.mc,mcPerGrm:line.mcGram});
 }
 state.barcodeOverrides ||= {};
 if(!record&&!stock)state.barcodeOverrides[line.barcode]=barcodeListNormalize(line,{entryNo:source.entryNo,id:source.sourceEntryId});else delete state.barcodeOverrides[line.barcode];
 state.audit.unshift(audit(`Updated barcode ${line.barcode}`));saveState();barcodeItemEditDraft=line;barcodeItemEditMessage=`Barcode ${line.barcode} updated.`;
}
function barcodeItemEditPrint(){
 if(!barcodeItemEditDraft)throw Error('Use Show to load a barcode before printing.');
 const savedRows=barcodeMultipleRows,savedInput=barcodeMultipleInput;
 try{barcodeMultipleRows=[{...barcodeListNormalize(barcodeItemEditDraft),printCopies:1}];barcodeMultipleInput='';barcodeMultiplePrint();}finally{barcodeMultipleRows=savedRows;barcodeMultipleInput=savedInput;}
}
document.addEventListener('input',event=>{
 const el=event.target;
 if(el.hasAttribute('data-bi-barcode'))barcodeItemEditInput=el.value;
 if(el.dataset.biField&&barcodeItemEditDraft){const key=el.dataset.biField,type=barcodeEntryFields.find(f=>f[0]===key)?.[2];if(['barcode','itemId','itemName'].includes(key))return;barcodeItemEditDraft[key]=type==='number'?Number(el.value):el.value;
 const totals={nos:barcodeItemEditDraft.qty,gross:barcodeItemEditDraft.gross,stone:barcodeItemEditDraft.stone,net:Number(barcodeItemEditDraft.gross)-Number(barcodeItemEditDraft.stone)};
 for(const [k,v] of Object.entries(totals)){const output=document.querySelector(`[data-bi-total="${k}"]`);if(output)output.textContent=Number(v||0).toFixed(k==='nos'?0:3);}const net=document.querySelector('[data-bi-net]');if(net)net.textContent=totals.net.toFixed(3);
 }
});
document.addEventListener('change',event=>{if(event.target.dataset.biField&&barcodeItemEditDraft)barcodeItemEditDraft[event.target.dataset.biField]=event.target.type==='number'?Number(event.target.value):event.target.value;});
document.addEventListener('click',event=>{const action=event.target.closest('[data-bi-action]')?.dataset.biAction;if(!action)return;if(sharedWorkspace)return sharedBarcodeEditAction(action);try{barcodeItemEditMessage='';if(action==='show')barcodeItemEditShow();if(action==='update')barcodeItemEditUpdate();if(action==='print'){barcodeItemEditPrint();return;}}catch(error){barcodeItemEditMessage=error.message;}render();});
document.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.hasAttribute('data-bi-barcode')){event.preventDefault();document.querySelector('[data-bi-action="show"]')?.click();}});

var barcodeReportView='Barcode Entry';
var barcodeReportUi={shown:false,page:0,pageSize:50,zoom:1,hidden:false,a4:false,dateOpen:false};
