const barcodeReportViews=['Barcode Entry','BarCode Reco','BarCode Reco- Full'];
function barcodeReportConfig(view=barcodeReportView){
 const full=view==='BarCode Reco- Full';
 const within=date=>full||(!date||isDateWithinPeriod(date,salesReportOptions.from,salesReportOptions.to));
 const weight=(key,label)=>({key,label,numeric:true,total:true,format:value=>numberValue(value,3),digits:3});
 const qty=(key,label)=>({key,label,numeric:true,total:true,format:value=>numberValue(value,0),digits:0});
 if(view==='Barcode Entry'){
 const rows=reportRecords("barcodeEntries").filter(record=>within(record.date)).flatMap(record=>record.lines.map(line=>({entryNo:record.entryNo,refNo:record.refNo||'',date:displaySalesDate(record.date),itemId:line.itemId,itemName:line.itemName,barcode:line.barcode,description:line.description||'',type:line.itemType==='Ormt'?'Ornament':line.itemType||'Ornament',nos:Number(line.qty||0),gross:Number(line.gross||0),stone:Number(line.stone||0),net:Number((Number(line.gross||0)-Number(line.stone||0)).toFixed(3)),stoneMode:line.stoneMode==='Amt'?'Amount':line.stoneMode||'Amount',stoneCharge:Number(line.stoneCharge||0),va:Number(line.va||0)})));
 const columns=[['entryNo','Entry No'],['refNo','RefNo'],['date','Date'],['itemId','Item ID'],['itemName','Item Name'],['barcode','Barcode'],['description','Description'],['type','Type']].map(([key,label])=>({key,label}));
 columns.push(qty('nos','Nos'),weight('gross','Gross'),weight('stone','Stone'),weight('net','NetWeight'),{key:'stoneMode',label:'Stn Mode'},weight('stoneCharge','Stn Charge'),{key:'va',label:'Va%',numeric:true,format:value=>numberValue(value,2)});
 return {rows,columns};
 }
 const shared = sharedWorkspace && sharedReportScope() === "operations";
 const groups=new Map(),masters=state.itemMasters||[],catalog=shared ? [] : barcodeListData();
 const itemFor=line=>{
 const code=line.itemId||line.iid;
 const master=masters.find(m=>code?m.itemId===code:m.itemName.toLowerCase()===String(line.itemName||line.item||line.name||'').toLowerCase());
 const name=String(line.itemName||line.item||line.name||'').trim();
 const reference=shared ? null : ITEM_WISE_CLOSING_STOCK.find(item=>item.name.trim().toLowerCase()===name.toLowerCase());
 return {id:code||master?.itemId||reference?.itemId||name,name:name||master?.itemName||reference?.name||code||''};
 };
 const groupFor=line=>{const item=itemFor(line);if(!item.id)return null;if(!groups.has(item.id))groups.set(item.id,{itemId:item.id,itemName:item.name,nos:0,net:0,barcodeNos:0,barcodeNet:0});return groups.get(item.id);};
 // Item stock is independent of barcode receipts: never add receipt lines to stock a second time.
 const covered=new Set();
 const stock = (shared ? sharedReportStock : state.stock || [])
   .filter(line=>within(line.date||line.entryDate||line.transDate));
 stock.forEach(line=>{
 const group=groupFor(line);if(!group)return;covered.add(group.itemId);
 group.nos+=Number(line.closingNos??line.qty??line.nos??0);
 const net=Number(line.closingNet??line.net??line.netWeight??(Number(line.closing??line.gross??0)-Number(line.stone||0)));
 group.net+=Math.round(net*1000);
 });
 if(!shared) masters.filter(master=>!covered.has(master.itemId)&&within(master.closingDate||master.openingDate)).forEach(master=>{
 const nos=Number(master.closingNos||0),net=Number(master.closingNet||0);if(!nos&&!net)return;
 const group=groupFor(master);group.nos+=nos;group.net+=Math.round(net*1000);
 });
 // Reconstruct signed barcode balances, preserving zero quantities and negative discrepancies.
 if (shared) for (const tag of sharedReportStock) {
   for (const event of tag.history || []) {
     if (!within(sharedStockMovementDate(event))) continue;
     const group = groupFor(tag);
     if (!group) continue;
     group.barcodeNos += (event.after.qty || 0) - (event.before.qty || 0);
     const weight = (snapshot) => Math.round(((snapshot.gross || 0) - (snapshot.stone || 0)) * 1000);
     group.barcodeNet += weight(event.after) - weight(event.before);
   }
 } else {
 const assignedCodes=new Set([...(state.stock||[]).map(line=>line.barcode),...(state.barcodeEntries||[]).flatMap(record=>record.lines.map(line=>line.barcode)),...(state.openingStockEntries||[]).flatMap(record=>(record.lines||[]).map(line=>line.barcode))].filter(Boolean).map(code=>code.toUpperCase()));
 barcodeMovementData().filter(movement=>within(movement.date)&&(movement.transactionType!=='Barcode Entry'||movement.sourceId||assignedCodes.has(movement.barcode))).forEach(movement=>{
 const tag=catalog.find(row=>row.barcode.toUpperCase()===movement.barcode.toUpperCase());
 const group=groupFor({itemId:tag?.iid,itemName:movement.itemName||tag?.name});if(!group)return;
 const sign=movement.direction==='OUT'?-1:1;
 group.barcodeNos+=sign*Number(movement.nos||0);
 group.barcodeNet+=sign*Math.round(Number(movement.net||0)*1000);
 });
 }
 const rows=[...groups.values()].map(group=>({...group,net:group.net/1000,barcodeNet:group.barcodeNet/1000,balanceNos:group.nos-group.barcodeNos,balanceNet:(group.net-group.barcodeNet)/1000})).filter(row=>['nos','net','barcodeNos','barcodeNet'].some(key=>row[key]!==0)).sort((a,b)=>a.itemId.localeCompare(b.itemId));
 return {rows,columns:[{key:'itemId',label:'itemID'},{key:'itemName',label:'item_Name'},qty('nos','Nos'),weight('net','Net_Weight'),qty('barcodeNos','B_Nos'),weight('barcodeNet','B_Net_Weight'),qty('balanceNos','Bal_Nos'),weight('balanceNet','Bal_Weight')]};
}
function barcodeReportVisible(){
 const config=barcodeReportConfig(),key='barcodeReport:'+barcodeReportView;
 if(!barcodeReportUi.shown)return {...config,rows:[],totals:null};
 const rows=applyClassicColumnSort(key,applyClassicColumnFilters(key,config.rows,config.columns),config.columns);
 return {...config,rows,totals:salesTotalsForColumns(rows,config.columns)};
}
function barcodeReportsScreen(){
 const config=barcodeReportVisible(),ui=barcodeReportUi,pages=Math.max(1,Math.ceil(config.rows.length/ui.pageSize));ui.page=Math.min(ui.page,pages-1);
 const tools=['SHOW','PRINT','DIRECT PRINT','EXCEL','SAVE AS','DATE','FIRST','PREV','NEXT','LAST','VIEW/HIDE','ZOOM IN','DEFAULT','ZOOM OUT','CLOSE'];
 return `<div class="classic-report-layout focused-classic-report"><section class="classic-stock-report sales-report br-report"><div class="classic-report-toolbar sales-report-toolbar"><div class="classic-tool-buttons">${tools.map(label=>`<button class="classic-tool" data-br-action="${label}" title="${label}"><strong>${label==='SAVE AS'?'▣':toolbarGlyph(label)}</strong><span>${label}</span></button>`).join('')}</div><label class="classic-a4"><input type="checkbox" data-br-a4 ${ui.a4?'checked':''}>A4</label><select class="br-select" aria-label="Barcode report" data-br-view>${barcodeReportViews.map(view=>`<option ${barcodeReportView===view?'selected':''}>${view}</option>`).join('')}</select>${ui.dateOpen?`<div class="sales-date-popup br-dates"><label>From<input type="date" data-br-date="from" value="${toDateInputValue(salesReportOptions.from)}"></label><label>To<input type="date" data-br-date="to" value="${toDateInputValue(salesReportOptions.to)}"></label><button data-br-action="SET DATE">SET</button></div>`:''}</div><header class="classic-report-title sales-report-title br-title" ${ui.hidden?'hidden':''}><h3>MT GOLD LAND</h3><div>MT GOLD LAND</div><h2>${barcodeReportView==='Barcode Entry'?'Barcode Entry List':escapeHtml(barcodeReportView)}</h2><span>${barcodeReportView==='BarCode Reco- Full'?'All Transactions':`From ${escapeHtml(displaySalesDate(salesReportOptions.from))} To ${escapeHtml(displaySalesDate(salesReportOptions.to))}`}</span></header><div class="br-paper ${ui.a4?'br-a4':''}" style="zoom:${ui.zoom}">${reconciliationTable('barcodeReport:'+barcodeReportView,config.rows.slice(ui.page*ui.pageSize,(ui.page+1)*ui.pageSize),config.columns,config.rows,'br-grid',config.totals)}</div><div class="br-page">${ui.shown?`${config.rows.length} records · Page ${ui.page+1} / ${pages}`:'Click SHOW to load the report.'}</div></section></div>`;
}
function barcodeReportExport(){
 if(!barcodeReportUi.shown){toast("Click SHOW before exporting the report.");return;}
 const config=barcodeReportVisible();
 downloadCsv(`goldland-${barcodeReportView.toLowerCase().replaceAll(' ','-')}.csv`,[[barcodeReportView],[barcodeReportView==='BarCode Reco- Full'?'All Transactions':`${displaySalesDate(salesReportOptions.from)} to ${displaySalesDate(salesReportOptions.to)}`],config.columns.map(c=>c.label),...config.rows.map(row=>config.columns.map(c=>c.format?c.format(row[c.key]):row[c.key]??'')),config.columns.map((c,i)=>c.total?(c.format?c.format(config.totals[c.key]):config.totals[c.key]):i===0?'TOTAL':'')]);
}
function barcodeReportPrint(){
 if(!barcodeReportUi.shown){toast("Click SHOW before printing the report.");return;}
 const config=barcodeReportVisible();
 const markup=`<div class="br-print-root"><h2>MT GOLD LAND</h2><h3>${escapeHtml(barcodeReportView)}</h3><p>${barcodeReportView==='BarCode Reco- Full'?'All Transactions':`${escapeHtml(displaySalesDate(salesReportOptions.from))} to ${escapeHtml(displaySalesDate(salesReportOptions.to))}`}</p>${salesReportTable(config.columns,config.rows,'br-grid',config.totals)}</div>`;
 document.querySelector('.br-print-root')?.remove();document.body.insertAdjacentHTML('beforeend',markup);window.print();
}
window.addEventListener?.('afterprint',()=>document.querySelector('.br-print-root')?.remove());
document.addEventListener('change',event=>{
 if(event.target.hasAttribute('data-br-view')){barcodeReportView=event.target.value;barcodeReportUi.shown=false;barcodeReportUi.page=0;classicColumnMenu=null;render();}
 if(event.target.hasAttribute('data-br-a4')){barcodeReportUi.a4=event.target.checked;render();}
});
document.addEventListener('click',event=>{
 const action=event.target.closest('[data-br-action]')?.dataset.brAction;if(!action)return;
 const ui=barcodeReportUi,pages=Math.max(1,Math.ceil(barcodeReportVisible().rows.length/ui.pageSize));
 if(action==='PRINT'||action==='DIRECT PRINT'){barcodeReportPrint();return;}
 if(action==='EXCEL'||action==='SAVE AS'){barcodeReportExport();return;}
 if(action==='SHOW'){
   ui.shown=true;ui.page=0;
   if(sharedWorkspace && sharedReportScope()==='operations'){void refreshSharedWorkspace();return;}
 }
 if(action==='DATE')ui.dateOpen=!ui.dateOpen;
 if(action==='SET DATE'){const from=document.querySelector('[data-br-date="from"]').value,to=document.querySelector('[data-br-date="to"]').value;if(!from||!to||from>to){toast('Choose a valid From/To date range.');return;}salesReportOptions.from=from;salesReportOptions.to=to;ui.dateOpen=false;ui.shown=false;ui.page=0;}
 if(action==='FIRST')ui.page=0;if(action==='PREV')ui.page=Math.max(0,ui.page-1);if(action==='NEXT')ui.page=Math.min(pages-1,ui.page+1);if(action==='LAST')ui.page=pages-1;
 if(action==='VIEW/HIDE')ui.hidden=!ui.hidden;
 if(action==='ZOOM IN')ui.zoom=Math.min(1.8,ui.zoom+.1);if(action==='ZOOM OUT')ui.zoom=Math.max(.6,ui.zoom-.1);if(action==='DEFAULT')ui.zoom=1;
 if(action==='CLOSE'){active='Dashboard';render();return;}render();
});

