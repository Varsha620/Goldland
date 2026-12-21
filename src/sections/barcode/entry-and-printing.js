// Barcode receipt entries: one saved row represents one physical jewellery tag.
var barcodeEntryDraft = null;
var barcodeEntryLine = {};
var barcodeEntryEditIndex = -1;
var barcodeEntryMessage = '';
var barcodeEntryPicker = false;
const barcodeEntryFields = [
 ['itemId','ID','text'],['itemName','Name','text'],['description','Description','text'],['barcode','Barcode','text'],['bisUid','BIS UID','text'],['itemType','Item Type',['Ormt','Nos','Stone']],['qty','Qty','number'],['gross','Gross','number'],['wastage','Wstge/Grm','number'],['stone','Stone','number'],['net','Net','readonly'],['stoneMode','Stn Mode',['Amt','/Grm']],['stoneCharge','Stn Amt','number'],['va','VA%','number'],['mcGram','MC/Grm','number'],['mc','MC','number'],['other','Other','number'],['price','Price','number'],['smith','Smith','text'],['pmcGram','PMC/Grm','number'],['vaLimit','VA Limit','number'],['pmc','PMC','number'],['purchaseVa','Purchase VA %','number'],['itemWastage','Item Wastage','number'],['barSlno','Bar Sln','text'],['model','Model','text'],['size','Size','text']
];
function newBarcodeEntry() {
 const records=state.barcodeEntries||[];
 const id=crypto.randomUUID();
 const entryNo=sharedWorkspace?id.slice(0,8).toUpperCase():String(Math.max(0,...records.map(r=>Number(r.entryNo)||0))+1);
 return {id,entryNo,date:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),time:new Date().toLocaleTimeString('en-GB'),refNo:'',remarks:'',reversePrice:true,popupModel:false,autoUpdate:false,lines:[]};
}
function barcodeEntryCalculate(line) {
 const result={...line};
 for(const [key,,type] of barcodeEntryFields) if(type==='number') result[key]=Number(line[key]||0);
 result.qty=Number(line.qty??1); if(line.mc==null||result.mcGram>0)result.mc=dmdMoneyTerms([[workflowRound(result.gross-result.stone),result.mcGram]]); if(line.pmc==null||result.pmcGram>0)result.pmc=dmdMoneyTerms([[workflowRound(result.gross-result.stone),result.pmcGram]]); result.net=Number((result.gross-result.stone).toFixed(3));
 return result;
}
function barcodeEntryUsedCodes(excludeId='') {
 if(sharedWorkspace)return new Set(state.stock.map(row=>workflowKey(row.barcode)));
 return new Set([...barcodeMovementData().filter(r=>r.sourceId!==excludeId).map(r=>r.barcode),...BARCODE_WISE_CLOSING_STOCK.map(r=>r.barcode)].filter(Boolean).map(x=>String(x).toUpperCase()));
}
function barcodeEntryNextCode(itemId,used) {
 const prefix=String(itemId).toUpperCase().replace(/[^A-Z0-9]/g,'')||'GL';
 let n=1; for(const code of used){const tail=code.slice(prefix.length);if(code.startsWith(prefix)&&/^\d{6,}$/.test(tail))n=Math.max(n,Number(tail)+1);} while(used.has(prefix+String(n).padStart(6,'0'))) n++;
 return prefix+String(n).padStart(6,'0');
}
function barcodeEntryAddLine() {
 const line=barcodeEntryCalculate(barcodeEntryLine);
 if(!line.itemId?.trim()||!line.itemName?.trim()) throw Error('Select an item ID or name from the item master.');
 if(!state.itemMasters.some(m=>m.itemId===line.itemId)) throw Error('Choose an existing item from Item Creation.');
 if(!Number.isInteger(line.qty)||line.qty<1) throw Error('Qty must be a positive whole number (pairs may use Qty 2).');
 if(barcodeEntryFields.some(([k,,t])=>t==='number'&&(!Number.isFinite(line[k])||line[k]<0))||line.stone>line.gross) throw Error('Enter valid positive values; stone weight cannot exceed gross weight.');
 if(line.itemType!=='Nos'&&line.gross<=0) throw Error('Enter the gross weight of this item.');
 const used=barcodeEntryUsedCodes(barcodeEntryDraft.id);
 barcodeEntryDraft.lines.forEach((r,i)=>{if(i!==barcodeEntryEditIndex)used.add(r.barcode.toUpperCase());});
 line.barcode=String(line.barcode||barcodeEntryNextCode(line.itemId,used)).trim().toUpperCase();
 if(used.has(line.barcode)) throw Error('This barcode is already assigned. Enter a unique barcode.');
 if(barcodeEntryEditIndex<0) barcodeEntryDraft.lines.push(line); else barcodeEntryDraft.lines[barcodeEntryEditIndex]=line;
 barcodeEntryLine={}; barcodeEntryEditIndex=-1;
}
function barcodeEntryGuard(record) {
 const codes=new Set(record.lines.map(line=>workflowKey(line.barcode)));
 return barcodeMovementData().some(m=>codes.has(workflowKey(m.barcode))&&m.sourceId!==record.id&&m.transactionType!=='Barcode Entry')||Object.values(state.operationalPostings||{}).some(posting=>(posting.entries||[]).some(entry=>{const item=(state.stock||[]).find(item=>item.id===entry.stockId);return codes.has(workflowKey(item?.barcode||entry.before?.barcode));}));
}

function barcodeEntrySave() {
 if(barcodeEntryLine.itemId) barcodeEntryAddLine();
 if(!barcodeEntryDraft.lines.length) throw Error('Add at least one item before saving.');
 if(!barcodeEntryDraft.date) throw Error('Choose an entry date.');
 const records=state.barcodeEntries||[]; const index=records.findIndex(r=>r.id===barcodeEntryDraft.id);
 if(index>=0&&barcodeEntryGuard(records[index])) throw Error('These tags have subsequent transactions; this receipt cannot be changed.');
 const used=barcodeEntryUsedCodes(barcodeEntryDraft.id), seen=new Set();
 const validated=barcodeEntryDraft.lines.map(raw=>{
   const line=barcodeEntryCalculate(raw);line.barcode=workflowKey(line.barcode);
   if(!line.barcode||used.has(line.barcode)||seen.has(line.barcode))throw Error('A barcode is already assigned; correct it before saving.');seen.add(line.barcode);
   if(!state.itemMasters.some(master=>master.itemId===line.itemId))throw Error('Choose an existing item.');
   if(!Number.isInteger(line.qty)||line.qty<1||barcodeEntryFields.some(([key,,type])=>type==='number'&&(!Number.isFinite(line[key])||line[key]<0))||line.stone>line.gross||(line.itemType!=='Nos'&&line.gross<=0))throw Error('Enter valid item quantity and weights before saving.');
   return line;
 });
 barcodeEntryDraft.lines=validated;
 const record=structuredClone(barcodeEntryDraft);
 if(index<0) records.push(record); else records[index]=record;
 state.barcodeEntries=records;
 state.stock=state.stock.filter(r=>r.barcodeEntryId!==record.id);
 record.lines.forEach(line=>state.stock.push({...line,id:crypto.randomUUID(),barcodeEntryId:record.id,item:line.itemName,nos:line.qty,huid:line.bisUid,purity:state.itemMasters.find(m=>m.itemId===line.itemId)?.typeWastage||'',category:state.itemMasters.find(m=>m.itemId===line.itemId)?.product||'',opening:0,addition:line.net,deduction:0,closing:line.net,status:'Available',location:'Shop',date:record.date,vaPerc:line.va,makingCharge:line.mc,mcPerGrm:line.mcGram}));
 state.audit.unshift(audit(`Saved barcode entry ${record.entryNo} (${record.lines.length} items)`)); saveState(); barcodeEntryMessage=`Entry ${record.entryNo} saved. ${record.lines.length} barcode(s) assigned.`;
 barcodeEntryDraft=null;
}
function barcodeEntryField(field, line) {
 const [key,label,type]=field;
 const control=Array.isArray(type)
  ? `<select data-be-line="${key}" aria-label="${label}">${type.map(value=>`<option ${line[key]===value?'selected':''}>${value}</option>`).join('')}</select>`
  : `<input aria-label="${label}" data-be-line="${key}" ${key==='itemId'?'list="be-items"':key==='itemName'?'list="be-names"':''} type="${type==='number'?'number':'text'}" ${type==='readonly'?'readonly':''} ${type==='number'?`min="0" step="${key==='qty'?'1':'0.001'}"`:''} value="${escapeHtml(String(line[key]??''))}" />`;
 return `<label class="be-field be-field-${key}"><span title="${label}">${label}</span>${control}</label>`;
}
function barcodeEntryScreen() {
 barcodeEntryDraft ||= newBarcodeEntry();
 const d=barcodeEntryDraft,line=barcodeEntryCalculate({qty:1,itemType:'Ormt',stoneMode:'Amt',...barcodeEntryLine});
 const input=(key,label,type,value,attr='')=>`<label class="be-field"><span>${label}</span><input ${attr} type="${type}" data-be-header="${key}" value="${escapeHtml(String(value??''))}" /></label>`;
 const totals=d.lines.reduce((a,r)=>{for(const k of ['qty','gross','wastage','stone','net'])a[k]+=Number(r[k]||0);return a;},{qty:0,gross:0,wastage:0,stone:0,net:0});

 const width=key=>({itemId:60,itemName:130,description:120,barcode:112,bisUid:95,itemType:90,qty:55}[key]||85);
 const gridLabels={itemName:'Item Name',bisUid:'BIS ID',itemType:'Type',qty:'Nos',wastage:'Wastage',net:'Net Wght',stoneMode:'StnMode',stoneCharge:'StnCharge',va:'VA %',pmcGram:'PMC/Grm',vaLimit:'VaLimit',purchaseVa:'Purchase VA Perc',itemWastage:'ItemWastage'};
 return `${moduleSwitcher('Barcode',BARCODE_ITEMS,'Barcode Entry','data-barcode-section')}<section class="be-window" aria-label="Barcode Entry">
 <div class="be-toolbar">${[['save','💾',(state.barcodeEntries||[]).some(r=>r.id===d.id)?'Update':'Save'],['refresh','↻','Refresh'],['print','▣','Print'],['barcodes','▥','Barcode'],['delete','▤','Delete'],['edit','▣','Edit'],['previous','←','Previous'],['next','→','Next'],['close','↪','Close']].map(([cmd,icon,label])=>`<button type="button" data-be-command="${cmd}"><b aria-hidden="true">${icon}</b>${label}</button>`).join('')}</div>
 <div class="be-header">
 <fieldset class="be-meta"><legend>Entry details</legend>${input('entryNo','Entry No','text',d.entryNo,'readonly')}${input('refNo','Ref No','text',d.refNo)}${input('date','Date','date',d.date)}${input('time','Time','time',d.time)}<label class="be-check"><input type="checkbox" data-be-header="refChecked" ${d.refChecked?'checked':''}>Reference checked</label></fieldset>
 <fieldset class="be-options"><legend>Entry options</legend>${[['reversePrice','Nos Item Reverse Price'],['popupModel','Popup Model & Size'],['autoUpdate','Auto Update']].map(([k,label])=>`<label class="be-check"><input type="checkbox" data-be-header="${k}" ${d[k]?'checked':''}>${label}</label>`).join('')}</fieldset>
 <fieldset class="be-transfer"><legend>Transfer details</legend><label class="be-field"><span>Transfer No</span><select data-be-header="transferNo"><option value="">Select transfer</option>${(state.itemTransfers||[]).map(r=>`<option value="${escapeHtml(r.entryNo)}" ${d.transferNo===r.entryNo?'selected':''}>${escapeHtml(r.entryNo)}</option>`).join('')}</select></label>${input('transferRef','Transfer Ref','text',d.transferRef)}<button type="button" data-be-command="transfer-refresh" aria-label="Refresh transfer details" title="Refresh transfer details">↻</button>${input('transferItemId','ID','text',d.transferItemId)}${input('transferWeight','Weight','number',d.transferWeight??'0.000','min="0" step="0.001"')}</fieldset>
 </div>
 ${barcodeEntryMessage?`<div class="be-message" role="status">${escapeHtml(barcodeEntryMessage)}</div>`:''}
 ${barcodeEntryPicker?barcodeEditDialog():''}${barcodePrintState?barcodePrintingDialog():''}
 <datalist id="be-items">${state.itemMasters.map(m=>`<option value="${escapeHtml(m.itemId)}">${escapeHtml(m.itemName)}</option>`).join('')}</datalist><datalist id="be-names">${state.itemMasters.map(m=>`<option value="${escapeHtml(m.itemName)}">${escapeHtml(m.itemId)}</option>`).join('')}</datalist>
 <div class="be-entry-strip" role="group" aria-label="Barcode item entry">${barcodeEntryFields.slice(0,20).map(field=>barcodeEntryField(field,line)).join('')}</div>
 <div class="be-add-actions"><span>Leave Barcode blank to assign automatically. Double-click a saved row to edit.</span><button data-be-command="add">${barcodeEntryEditIndex<0?'Add item':'Update item'}</button></div>
 <div class="be-grid" tabindex="0" role="region" aria-label="Barcode entry items — scroll for all columns"><table><colgroup><col style="width:36px">${barcodeEntryFields.map(([key])=>`<col style="width:${width(key)}px">`).join('')}<col style="width:72px"></colgroup><thead><tr><th>Sl</th>${barcodeEntryFields.map(([key,label])=>`<th>${gridLabels[key]||label}</th>`).join('')}<th>Action</th></tr></thead><tbody>${d.lines.map((r,i)=>`<tr data-be-row="${i}" title="Double-click to edit"><td>${i+1}</td>${barcodeEntryFields.map(([k,,t],column)=>`<td>${column>=20?`<input aria-label="${barcodeEntryFields[column][1]} for item ${i+1}" data-be-cell="${k}" data-be-cell-row="${i}" type="${t==='number'?'number':'text'}" ${t==='number'?'min="0" step="0.001"':''} value="${escapeHtml(String(r[k]??(t==='number'?0:'')))}" />`:escapeHtml(t==='number'||t==='readonly'?Number(r[k]||0).toFixed(k==='qty'?0:3):String(r[k]||''))}</td>`).join('')}<td><button data-be-remove="${i}" aria-label="Remove item ${i+1}">×</button></td></tr>`).join('')}</tbody></table>${!d.lines.length?'<p class="be-empty">No items added yet.</p>':''}</div>
 <footer class="be-totals">${input('remarks','Remarks','text',d.remarks)}<div>${Object.entries(totals).map(([k,v])=>`<label><span>${({qty:'Total Qty',gross:'G. Wght',wastage:'Wastage',stone:'Stn. Wght',net:'N. Wght'})[k]}</span><output data-be-total="${k}">${v.toFixed(k==='qty'?0:3)}</output></label>`).join('')}</div></footer></section>`;
}
function barcodeEntryCommand(cmd) {
 if(sharedWorkspace){
   if(sharedBusy)return;
   if(cmd==='save')return saveSharedBarcodeEntry();
   if(['edit','delete','previous','next'].includes(cmd))return sharedBarcodeReceiptCommand(cmd);
   if(cmd==='close')return refreshSharedWorkspace("Stock");
   if(cmd==='refresh'){barcodeEntryDraft=null;barcodeEntryLine={};barcodeEntryEditIndex=-1;barcodeEntryPicker=false;return refreshSharedWorkspace("Barcode");}
   if(cmd==='add'&&barcodeEntryDraft?.sharedReceipt)return;
   if(!['add','print','barcodes'].includes(cmd)){barcodeEntryMessage='This action is unavailable for posted shared receipts.';render();return;}
 }
 barcodeEntryMessage='';
 try {
 if(cmd==='add') {barcodeEntryAddLine();render();document.querySelector('[data-be-line="itemId"]')?.focus();return;}
 if(cmd==='save') barcodeEntrySave();
 if(cmd==='refresh') {barcodeEntryDraft=null;barcodeEntryLine={};barcodeEntryEditIndex=-1;barcodeEntryPicker=false;}
 if(cmd==='edit') {barcodeEntryPicker=true;barcodeEditQuery='';barcodeEditSelected=0;}
 if(cmd==='print') {window.print();return;}
 if(cmd==='barcodes') barcodePrintingOpen();
 if(cmd==='transfer-refresh') barcodeEntryRefreshTransfer();
 if(cmd==='close') {active='Dashboard';render();return;}
 if(cmd==='previous'||cmd==='next') {
 const rows=state.barcodeEntries||[];let index=rows.findIndex(r=>r.id===barcodeEntryDraft.id);index=index<0?rows.length-1:index+(cmd==='previous'?-1:1);
 if(!rows[index]) throw Error('No more saved entries.');barcodeEntryDraft=structuredClone(rows[index]);barcodeEntryLine={};barcodeEntryEditIndex=-1;
 }
 if(cmd==='delete') {
 const record=(state.barcodeEntries||[]).find(r=>r.id===barcodeEntryDraft.id);
 if(!record) throw Error('Open a saved entry using Edit before deleting.');
 if(barcodeEntryGuard(record)) throw Error('Tags have subsequent transactions; this entry cannot be deleted.');
 if(!window.confirm(`Delete barcode entry ${record.entryNo} and its stock tags?`))return;
 state.barcodeEntries=state.barcodeEntries.filter(r=>r.id!==record.id);state.stock=state.stock.filter(r=>r.barcodeEntryId!==record.id);state.audit.unshift(audit(`Deleted barcode entry ${record.entryNo}`));saveState();barcodeEntryDraft=null;barcodeEntryLine={};barcodeEntryEditIndex=-1;
 }
 }catch(error){barcodeEntryMessage=error.message;}
 render();
 if(cmd==='edit')document.querySelector('[data-be-edit-query]')?.focus();
}
document.addEventListener('input',event=>{
 const el=event.target;
 if(el.dataset.beHeader) barcodeEntryDraft[el.dataset.beHeader]=el.type==='checkbox'?el.checked:el.value;
 if(el.dataset.beLine){barcodeEntryLine[el.dataset.beLine]=el.value;
 const line=barcodeEntryCalculate(barcodeEntryLine);const net=document.querySelector('[data-be-line="net"]');if(net)net.value=line.net.toFixed(3);
 }
});
document.addEventListener('change',event=>{
 const el=event.target,k=el.dataset.beLine;
 if(el.dataset.beHeader&&el.type==='checkbox')barcodeEntryDraft[el.dataset.beHeader]=el.checked;
 if(!k)return;
 barcodeEntryLine[k]=el.value;
 if(k==='itemId'||k==='itemName') {
 const item=state.itemMasters.find(m=>String(m[k]).toLowerCase()===el.value.toLowerCase());
 if(item){barcodeEntryLine={...barcodeEntryLine,itemId:item.itemId,itemName:item.itemName,qty:1,itemType:item.ornament?'Ormt':'Nos',va:item.va,mcGram:item.mcGram,model:item.model};
 for(const [field] of barcodeEntryFields){const input=document.querySelector(`[data-be-line="${field}"]`);if(input&&barcodeEntryLine[field]!=null)input.value=barcodeEntryLine[field];}}
 }
 if(k==='mcGram'||k==='gross'||k==='stone'){const l=barcodeEntryCalculate(barcodeEntryLine);barcodeEntryLine.mc=dmdMoneyTerms([[l.net,l.mcGram]]);const mc=document.querySelector('[data-be-line="mc"]');if(mc)mc.value=barcodeEntryLine.mc;}
 if(k==='pmcGram'||k==='gross'||k==='stone'){const l=barcodeEntryCalculate(barcodeEntryLine);barcodeEntryLine.pmc=dmdMoneyTerms([[l.net,l.pmcGram]]);const pmc=document.querySelector('[data-be-line="pmc"]');if(pmc)pmc.value=barcodeEntryLine.pmc;}
});
document.addEventListener('click',event=>{
 const cmd=event.target.closest('[data-be-command]');if(cmd)return barcodeEntryCommand(cmd.dataset.beCommand);
 const load=event.target.closest('[data-be-load]');if(load){barcodeEntryDraft=structuredClone(state.barcodeEntries.find(r=>r.id===load.dataset.beLoad));barcodeEntryLine={};barcodeEntryEditIndex=-1;barcodeEntryPicker=false;barcodeEntryMessage='';render();}
 const remove=event.target.closest('[data-be-remove]');if(remove){barcodeEntryDraft.lines.splice(Number(remove.dataset.beRemove),1);barcodeEntryLine={};barcodeEntryEditIndex=-1;render();}
});
document.addEventListener('dblclick',event=>{const row=event.target.closest('[data-be-row]');if(row&&!barcodeEntryDraft?.sharedReceipt&&!event.target.closest('[data-be-cell]')){barcodeEntryEditIndex=Number(row.dataset.beRow);barcodeEntryLine={...barcodeEntryDraft.lines[barcodeEntryEditIndex]};render();document.querySelector('[data-be-line="itemId"]')?.focus();}});
document.addEventListener('keydown',event=>{if(event.key!=='Enter'||!event.target.matches('[data-be-line]'))return;event.preventDefault();const fields=[...document.querySelectorAll('[data-be-line]:not([readonly])')];const index=fields.indexOf(event.target);if(index===fields.length-1)barcodeEntryCommand('add');else fields[index+1]?.focus();});

var barcodeEditQuery = '';
var barcodeEditSelected = 0;
var barcodePrintState = null;
const barcodePrintColumns = [
 ['itemId','ID'],['itemName','Item Name'],['description','Description'],['barcode','Barcode'],['qty','Nos'],['selected','Select'],['itemType','Item Type'],['gross','Gross Weight'],['stone','Stone Weight'],['net','Net Weight'],['stoneMode','StnChrMode'],['stoneCharge','Stn Charge'],['va','VA %'],['mc','MC'],['price','Price'],['goldType','Gold Type'],['mcGram','MCperGrm'],['bisUid','BisUid'],['smith','Smith'],['dmdWeight','DmdWeight'],['pcs','Pcs'],['saleRate','salerate'],['dmdSaleamt','DmdSaleamt'],['otherStone','otherStone'],['priceWithTax','Pricewithtax'],['mVaPerc','M_VaPerc'],['mPrice','M_Price'],['clrStn','ClrStn'],['clrStnRate','ClrStnRate']
];
function barcodeEntryTotals(record) {
 return record.lines.reduce((sum,line)=>{const row=barcodeEntryCalculate(line);for(const key of ['gross','wastage','stone','net'])sum[key]+=row[key];return sum;},{gross:0,wastage:0,stone:0,net:0});
}
function barcodeEditRecords() {
 return (state.barcodeEntries||[]).filter(r=>String(r.entryNo).toLowerCase().includes(barcodeEditQuery.trim().toLowerCase())).slice().sort((a,b)=>Number(b.entryNo)-Number(a.entryNo));
}
function barcodeEditRows() {
 return barcodeEditRecords().map((record,index)=>{
 const totals=barcodeEntryTotals(record);
 return `<tr tabindex="0" data-be-edit-row="${index}" class="${index===barcodeEditSelected?'selected':''}" aria-selected="${index===barcodeEditSelected}"><td>${index+1}</td><td>${escapeHtml(record.entryNo)}</td><td>${escapeHtml(toDateInputValue(record.date).split('-').reverse().join('-'))}</td>${['gross','wastage','stone','net'].map(key=>`<td>${totals[key].toFixed(3)}</td>`).join('')}</tr>`;
 }).join('')||'<tr><td colspan="7">No saved entries match this entry number.</td></tr>';
}
function barcodeEditDialog() {
 return `<div class="be-dialog-backdrop"><section class="be-edit-dialog" role="dialog" aria-modal="true" aria-label="Barcode Edit"><header><strong>▣ Barcode Edit</strong><button data-bp-action="close-edit" aria-label="Close Barcode Edit">×</button></header><label class="be-edit-search">Entry NO: <input autofocus data-be-edit-query value="${escapeHtml(barcodeEditQuery)}" autocomplete="off" /></label><div class="be-edit-grid"><table><thead><tr>${['SL','Entry NO','Entry Date','Gross','Wastage','Stone','Net'].map(label=>`<th>${label}</th>`).join('')}</tr></thead><tbody data-be-edit-body>${barcodeEditRows()}</tbody></table></div><footer><span>Double-click an entry or press Enter to open.</span><button data-bp-action="open-entry">Open</button></footer></section></div>`;
}
function barcodeEditOpen(index) {
 const record=barcodeEditRecords()[index];if(!record)return;
 barcodeEntryDraft=structuredClone(record);barcodeEntryLine={};barcodeEntryEditIndex=-1;barcodeEntryPicker=false;barcodeEntryMessage='';render();
}
function barcodePrintingOpen(sourceLines=null) {
 if(!sourceLines&&barcodeEntryLine.itemId) barcodeEntryAddLine();
 if(!(sourceLines||barcodeEntryDraft?.lines)?.length) throw Error('Add items or open an existing entry before printing barcodes.');
 barcodePrintState={rows:structuredClone(sourceLines||barcodeEntryDraft.lines).map(line=>{
 const master=state.itemMasters.find(item=>item.itemId===line.itemId);
 return {...line,category:master?.product||'Gold',goldType:line.goldType||master?.typeWastage||'',dmdWeight:line.dmdWeight??line.dmdWgt??0,pcs:line.pcs??line.dmdPcs??'',saleRate:line.saleRate??line.sellingRate??0,dmdSaleamt:line.dmdSaleamt??line.dmdSaleAmt??0,otherStone:line.otherStone??0,priceWithTax:line.priceWithTax??0,mVaPerc:line.mVaPerc??'',mPrice:line.mPrice??'',clrStn:line.clrStn??0,clrStnRate:line.clrStnRate??0};
 }),selected:[],type:'Gold',designer:true,stickerQty:0,newRow:false,pauseAfter:100,width:55,height:25,batch:0,preview:false,message:''};
}
function barcodePrintingRows() {
 const p=barcodePrintState;return p.rows.map((line,index)=>({...line,index})).filter(line=>p.type==='All'||String(line.category).toLowerCase()===p.type.toLowerCase());
}
function barcodePrintingLabels() {
 const p=barcodePrintState,labels=[];
 for(const row of barcodePrintingRows().filter(row=>p.selected.includes(row.index))) {
 // Zero uses the tagged item's number of pieces; a positive override applies per selected row.
 const copies=p.stickerQty||Number(row.qty||1);
 if(!Number.isInteger(copies)||copies<1||labels.length+copies>5000)throw Error('Select at most 5,000 stickers per print job.');
 for(let copy=0;copy<copies;copy++)labels.push({...row,copy});
 }
 if(labels.length>5000)throw Error('Select at most 5,000 stickers per print job.');
 return labels;
}
function barcodePrintingDialog() {
 const p=barcodePrintState,rows=barcodePrintingRows();
 const cell=(row,key)=>{
 if(key==='selected')return `<input aria-label="Select ${escapeHtml(row.barcode)}" type="checkbox" data-bp-select="${row.index}" ${p.selected.includes(row.index)?'checked':''}>`;
 if(key==='itemType')return row.itemType==='Ormt'?'Ornament':escapeHtml(row.itemType||'Ornament');
 if(key==='stoneMode')return row.stoneMode==='Amt'?'Amount':escapeHtml(row.stoneMode||'Amount');
 if(key==='va')return Number(row.va||0).toFixed(2)+'%';
 if(['gross','stone','net','stoneCharge','mc','price','priceWithTax'].includes(key))return Number(row[key]||0).toFixed(3);
 if(key==='mcGram')return Number(row[key]||0).toFixed(2);
 return escapeHtml(String(row[key]??''));
 };
 return `<div class="be-dialog-backdrop bp-backdrop"><section class="bp-dialog" role="dialog" aria-modal="true" aria-label="BarcodePrinting"><header><strong>▣ BarcodePrinting</strong><button data-bp-action="close-print" aria-label="Close BarcodePrinting">×</button></header><div class="bp-controls"><label>Barcode Type <select data-bp-option="type">${['Gold','Silver','Diamond','All'].map(type=>`<option ${p.type===type?'selected':''}>${type}</option>`).join('')}</select></label><label><input type="checkbox" data-bp-option="designer" ${p.designer?'checked':''}>Designer</label><label>Sticker Qty <input type="number" min="0" max="5000" step="1" data-bp-option="stickerQty" value="${p.stickerQty}" title="0 = number of pieces; otherwise copies per selected row"></label><div><button data-bp-action="all">${rows.length&&rows.every(r=>p.selected.includes(r.index))?'Clear All':'Select All'}</button><button data-bp-action="preview">Print</button><button data-bp-action="close-print">Close</button></div><label class="bp-new-row"><input type="checkbox" data-bp-option="newRow" ${p.newRow?'checked':''}>Start New Row after each Item</label><label class="bp-pause">Pause after Print <input type="number" min="1" max="5000" step="1" data-bp-option="pauseAfter" value="${p.pauseAfter}"></label></div><div class="bp-status" role="status">${escapeHtml(p.message||`${p.selected.length} tag(s) selected. Sticker Qty 0 uses Nos; a positive value sets copies per selected tag.`)}</div>${p.preview?barcodePrintPreview():`<div class="bp-grid" tabindex="0" role="region" aria-label="Barcode printing items — scroll for all columns"><table><colgroup><col style="width:36px">${barcodePrintColumns.map(([key])=>`<col style="width:${({itemId:50,itemName:120,description:110,barcode:115}[key]||105)}px">`).join('')}</colgroup><thead><tr><th>Sl</th>${barcodePrintColumns.map(([,label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${rows.map((row,i)=>`<tr><td>${i+1}</td>${barcodePrintColumns.map(([key])=>`<td class="bp-${key}">${cell(row,key)}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="30">No items for this barcode type. Choose All to view every item.</td></tr>'}</tbody></table></div>`}</section></div>`;
}
// Code 39 symbol table verified against https://github.com/lindell/JsBarcode/blob/master/src/barcodes/CODE39/index.js
function barcodeTagSvg(value) {
 const chars='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*';
 const patterns=[20957,29783,23639,30485,20951,29813,23669,20855,29789,23645,29975,23831,30533,22295,30149,24005,21623,29981,23837,22301,30023,23879,30545,22343,30161,24017,21959,30065,23921,22385,29015,18263,29141,17879,29045,18293,17783,29021,18269,17477,17489,17681,20753,35770];
 const text=String(value).toUpperCase();
 if(!/^[0-9A-Z. $/+%\-]+$/.test(text))throw Error(`Barcode ${text} contains characters unsupported by Code 39.`);
 const bits='*'.concat(text,'*').split('').map(c=>patterns[chars.indexOf(c)].toString(2)).join('0');
 const bars=Array.from(bits,(bit,index)=>bit==='1'?`<rect x="${index+12}" y="0" width="1" height="30"/>`:'').join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Barcode ${escapeHtml(text)}" viewBox="0 0 ${bits.length+24} 30" preserveAspectRatio="none" shape-rendering="crispEdges">${bars}</svg>`;
}
function barcodePrintPreview() {
 const p=barcodePrintState,labels=barcodePrintingLabels(),start=p.batch*p.pauseAfter,batch=labels.slice(start,start+p.pauseAfter),totalBatches=Math.max(1,Math.ceil(labels.length/p.pauseAfter));
 return `<div class="bp-preview-controls"><button data-bp-action="back">← Selection</button><span>${labels.length} stickers · Batch ${p.batch+1} / ${totalBatches}</span>${p.designer?`<label>Width (mm)<input data-bp-option="width" type="number" min="30" max="100" value="${p.width}"></label><label>Height (mm)<input data-bp-option="height" type="number" min="20" max="80" value="${p.height}"></label>`:''}<button data-bp-action="batch-prev" ${p.batch===0?'disabled':''}>Previous batch</button><button data-bp-action="batch-next" ${p.batch+1>=totalBatches?'disabled':''}>Next batch</button><button data-bp-action="browser-print">Print this batch</button></div><div class="bp-label-sheet" style="--tag-width:${p.width}mm;--tag-height:${p.height}mm">${batch.map((row,i)=>`${p.newRow&&i&&batch[i-1].index!==row.index?'<div class="bp-row-break"></div>':''}<article class="bp-tag"><strong>${escapeHtml(row.itemName)}</strong>${barcodeTagSvg(row.barcode)}<b>${escapeHtml(row.barcode)}</b><div>G: ${Number(row.gross).toFixed(3)} · S: ${Number(row.stone).toFixed(3)} · N: ${Number(row.net).toFixed(3)}</div><div>${escapeHtml(row.goldType)} · VA: ${Number(row.va||0).toFixed(2)}% · MC: ${Number(row.mc||0).toFixed(2)}</div>${row.bisUid?`<div>BIS: ${escapeHtml(row.bisUid)}</div>`:''}</article>`).join('')}</div>`;
}
function barcodePrintAction(action) {
 const p=barcodePrintState;
 if(action==='close-edit'){barcodeEntryPicker=false;render();return;}
 if(action==='open-entry'){barcodeEditOpen(barcodeEditSelected);return;}
 if(action==='close-print'){barcodePrintState=null;render();return;}
 if(!p)return;
 try {
 p.message='';
 if(action==='all'){const ids=barcodePrintingRows().map(r=>r.index);p.selected=ids.every(id=>p.selected.includes(id))?p.selected.filter(id=>!ids.includes(id)):[...new Set([...p.selected,...ids])];p.preview=false;}
 if(action==='preview'){
 if(!barcodePrintingLabels().length)throw Error('Select at least one barcode to print.');
 barcodePrintingLabels().forEach(row=>barcodeTagSvg(row.barcode));p.preview=true;p.batch=0;
 }
 if(action==='back')p.preview=false;
 if(action==='batch-prev')p.batch=Math.max(0,p.batch-1);
 if(action==='batch-next')p.batch=Math.min(Math.ceil(barcodePrintingLabels().length/p.pauseAfter)-1,p.batch+1);
 if(action==='browser-print'){window.print();return;}
 } catch(error){p.message=error.message;p.preview=false;}
 render();
}
document.addEventListener('input',event=>{
 if(!event.target.matches('[data-be-edit-query]'))return;
 barcodeEditQuery=event.target.value;barcodeEditSelected=0;
 const body=document.querySelector('[data-be-edit-body]');if(body)body.innerHTML=barcodeEditRows();
});
document.addEventListener('change',event=>{
 const el=event.target,p=barcodePrintState;
 if(el.dataset.bpSelect!==undefined&&p){const index=Number(el.dataset.bpSelect);p.selected=el.checked?[...new Set([...p.selected,index])]:p.selected.filter(i=>i!==index);render();return;}
 const key=el.dataset.bpOption;if(!key||!p)return;
 if(['designer','newRow'].includes(key))p[key]=el.checked;
 else if(key==='type'){p.type=el.value;p.selected=[];p.preview=false;}
 else {const value=Number(el.value),limits={stickerQty:[0,5000],pauseAfter:[1,5000],width:[30,100],height:[20,80]};const [min,max]=limits[key]||[0,5000];if(!Number.isInteger(value)||value<min||value>max){p.message=`Enter a whole number from ${min} to ${max}.`;render();return;}p[key]=value;p.batch=0;}
 render();
});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-bp-action]');if(button){barcodePrintAction(button.dataset.bpAction);return;}
 const row=event.target.closest('[data-be-edit-row]');if(row){barcodeEditSelected=Number(row.dataset.beEditRow);document.querySelectorAll('[data-be-edit-row]').forEach(r=>{r.classList.toggle('selected',r===row);r.setAttribute('aria-selected',String(r===row));});}
});
document.addEventListener('dblclick',event=>{const row=event.target.closest('[data-be-edit-row]');if(row)barcodeEditOpen(Number(row.dataset.beEditRow));});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&(barcodeEntryPicker||barcodePrintState)){barcodeEntryPicker=false;barcodePrintState=null;render();return;}
 if(!barcodeEntryPicker||!event.target.closest('.be-edit-dialog'))return;
 if(event.key==='Enter'){event.preventDefault();barcodeEditOpen(barcodeEditSelected);}
 if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();barcodeEditSelected=Math.max(0,Math.min(barcodeEditRecords().length-1,barcodeEditSelected+(event.key==='ArrowDown'?1:-1)));const body=document.querySelector('[data-be-edit-body]');if(body)body.innerHTML=barcodeEditRows();document.querySelector(`[data-be-edit-row="${barcodeEditSelected}"]`)?.scrollIntoView({block:'nearest'});}
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Tab')return;
 const dialog=document.querySelector('.bp-dialog')||document.querySelector('.be-edit-dialog');
 if(!dialog)return;
 const fields=[...dialog.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]')];
 const first=fields[0],last=fields[fields.length-1];
 if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last?.focus();}
 else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first?.focus();}
});
function barcodeEntryRefreshTransfer() {
 const record=(state.itemTransfers||[]).find(r=>String(r.entryNo)===String(barcodeEntryDraft.transferNo));
 if(!record){barcodeEntryDraft.transferRef='';barcodeEntryDraft.transferItemId='';barcodeEntryDraft.transferWeight='0.000';barcodeEntryMessage=barcodeEntryDraft.transferNo?'Transfer not found.':'';return;}
 barcodeEntryDraft.transferRef=record.refNo||'';
 barcodeEntryDraft.transferItemId=[...new Set((record.lines||[]).map(r=>r.itemId).filter(Boolean))].join(', ');
 barcodeEntryDraft.transferWeight=(record.lines||[]).filter(r=>r.mode==='IN').reduce((sum,r)=>sum+Number(r.gross||0),0).toFixed(3);
}
document.addEventListener('change',event=>{if(event.target.dataset.beHeader==='transferNo'){barcodeEntryDraft.transferNo=event.target.value;barcodeEntryRefreshTransfer();render();}});
document.addEventListener('change',event=>{
 const field=event.target.dataset.beCell;if(!field)return;
 const index=Number(event.target.dataset.beCellRow),line=barcodeEntryDraft?.lines[index];if(!line)return;
 const type=barcodeEntryFields.find(f=>f[0]===field)?.[2];
 if(type==='number'&&(!Number.isFinite(Number(event.target.value))||Number(event.target.value)<0)){event.target.value=line[field]||0;return;}
 line[field]=type==='number'?Number(event.target.value):event.target.value;
 if(index===barcodeEntryEditIndex)barcodeEntryLine[field]=line[field];
});
var barcodeListViewAll=false;
var barcodeListCategory='';
var barcodeListRefresh=false;
var barcodeListSelected=[];
