// Work Orders / Stock: atomic source documents and reversible stock movements.
function workflowSum(lines,key){return workflowRound(lines.reduce((sum,line)=>sum+Number(line[key]||0),0));}
function workflowKey(value){return String(value||'').trim().toUpperCase();}
function operationalConfig(kind) {
  const configs={
    smith:['smithWorkOrders',()=>smithWorkDraft,v=>smithWorkDraft=v,normalizeSmithWorkOrder,defaultSmithWorkOrder,smithWorkFinancials,'Smith','.smith-work-entry',readSmithWorkEntryLine],
    jeweller:['jewellerWorkOrders',()=>jewellerWorkDraft,v=>jewellerWorkDraft=v,normalizeJewellerWorkOrder,defaultJewellerWorkOrder,jewellerWorkFinancials,'Jeweller','.jeweller-work-entry',readJewellerWorkEntryLine],
    cashSmith:['cashWeightSmiths',()=>cashWeightSmithDraft,v=>cashWeightSmithDraft=v,normalizeCashWeightSmith,defaultCashWeightSmith,cashWeightSmithFinancials,'Smith','.cash-smith-entry',readCashWeightSmithEntryLine],
    cashJeweller:['cashWeightJewellers',()=>cashWeightJewellerDraft,v=>cashWeightJewellerDraft=v,normalizeCashWeightJeweller,defaultCashWeightJeweller,cashWeightJewellerFinancials,'Jeweller','.cash-jeweller-entry',readCashWeightJewellerEntryLine],
    adjustment:['stockAdjustments',()=>stockAdjustmentDraft,v=>stockAdjustmentDraft=v,normalizeStockAdjustment,defaultStockAdjustment,()=>({}),'Stock','.stock-adjustment-entry',readStockAdjustmentEntryLine],
    opening:['openingStockEntries',()=>openingStockDraft,v=>openingStockDraft=v,normalizeOpeningStockEntry,defaultOpeningStockEntry,openingStockTotals,'Stock'],
    deposit:['goldDeposits',()=>goldDepositDraft,v=>goldDepositDraft=v,v=>normalizeGoldDeposit(v,'Deposit'),()=>defaultGoldDeposit('Deposit'),goldDepositFinancials,'Stock','.gold-deposit-entry',readGoldDepositEntryLine],
    withdrawal:['goldWithdrawals',()=>goldWithdrawalDraft,v=>goldWithdrawalDraft=v,v=>normalizeGoldDeposit(v,'Withdrawal'),()=>defaultGoldDeposit('Withdrawal'),goldDepositFinancials,'Stock','.gold-deposit-entry',readGoldDepositEntryLine],
    sampleIssue:['sampleIssues',()=>sampleIssueDraft,v=>sampleIssueDraft=v,v=>normalizeSample(v,'Issue'),()=>defaultSample('Issue'),sampleFinancials,'Sample','.sample-entry',readSampleEntryLine],
    sampleReturn:['sampleReturns',()=>sampleReturnDraft,v=>sampleReturnDraft=v,v=>normalizeSample(v,'Return'),()=>defaultSample('Return'),sampleFinancials,'Sample','.sample-entry',readSampleEntryLine],
    polishing:['polishingEntries',()=>polishingDraft,v=>polishingDraft=v,normalizePolishingEntry,defaultPolishingEntry,polishingFinancials,'Polishing','.polishing-item-entry',readPolishingEntryLine],
    serviceNew:['serviceJobs',()=>serviceNewDraft,v=>serviceNewDraft=v,v=>normalizeServiceJob(v,'New'),()=>defaultServiceJob('New'),serviceFinancials,'Service / Job','.service-job-entry',readServiceEntryLine],
    serviceClose:['serviceClosures',()=>serviceCloseDraft,v=>serviceCloseDraft=v,v=>normalizeServiceJob(v,'Close'),()=>defaultServiceJob('Close'),serviceFinancials,'Service / Job','.service-job-entry',readServiceEntryLine],
    refineryIssue:['refineryIssues',()=>refineryIssueDraft,v=>refineryIssueDraft=v,normalizeRefineryIssue,defaultRefineryIssue,refineryIssueFinancials,'Refiner','.refinery-issue-entry',readRefineryIssueEntryLine],
    refineryReturn:['refineryReturns',()=>refineryReturnDraft,v=>refineryReturnDraft=v,normalizeRefineryReturn,defaultRefineryReturn,refineryReturnFinancials,'Refiner'],
    refineryFinal:['refineryFinalReturns',()=>refineryFinalDraft,v=>refineryFinalDraft=v,normalizeRefineryFinalReturn,defaultRefineryFinalReturn,refineryFinalFinancials,'Refiner'],
    meltingIssue:['meltingIssues',()=>meltingIssueDraft,v=>meltingIssueDraft=v,normalizeMeltingIssue,defaultMeltingIssue,meltingIssueFinancials,'Refiner','.melting-issue-entry',readMeltingIssueEntryLine],
    meltingReturn:['meltingReturns',()=>meltingReturnDraft,v=>meltingReturnDraft=v,normalizeMeltingReturn,defaultMeltingReturn,meltingReturnFinancials,'Refiner'],
    transfer:['itemTransfers',()=>itemTransferDraft,v=>itemTransferDraft=v,normalizeItemTransfer,()=>normalizeItemTransfer({entryNo:String((state.itemTransfers||[]).length+1),lines:[]}),itemTransferTotals,'Stock']
  };
  const c=configs[kind];if(!c)throw Error('Unknown work/stock document.');
  return {collection:c[0],get:c[1],set:c[2],normalize:c[3],fresh:c[4],totals:c[5],workflow:c[6],selector:c[7],reader:c[8]};
}
function operationalRecordKey(kind,record){return kind+':'+record.id;}
function operationalParty(record){return workflowKey(record.smithCode||record.jewellerCode||record.partyAccount||record.jewellerName||record.smithName||record.partyName||record.refinerName||record.salesman||operationalPartyName(record)||'SHOP');}
function operationalNumber(value,label,{integer=false,positive=false,max=Infinity}={}) {
  const n=Number(value??0);
  if(!Number.isFinite(n)||n<0||n>max||(integer&&!Number.isInteger(n))||(positive&&n<=0))throw Error(label+' has an invalid value.');return n;
}
function captureOperationalPending(kind,record) {
  const config=operationalConfig(kind);
  const capture=(selector,reader,key='lines')=>{
    if(!selector||!reader)return;
    const row=document.querySelector(selector+' .classic-entry-grid tbody tr');if(!row)return;
    // Ignore rate, default quantities and default select options on an untouched entry row.
    const meaningful=[...row.querySelectorAll('[data-line-field]')].some(input=>{
      const key=input.dataset.lineField;
      return ['barcode','itemName','itemId','description','gross','weight','amount','caratCent','nosAdd','grossAdd','nosLess','grossLess'].includes(key)&&String(input.value||'').trim()!==''&&(!['gross','weight','amount','caratCent','nosAdd','grossAdd','nosLess','grossLess'].includes(key)||Number(input.value)!==0);
    });
    if(!meaningful)return;
    if(['deposit','withdrawal'].includes(kind)&&!['gross','amount'].some(key=>Number(row.querySelector('[data-line-field=\"'+key+'\"]')?.value||0)!==0))return;
    const line=reader(row),index=Number(row.dataset.editLineIndex);record[key] ||= [];
    if(row.dataset.editLineIndex!==undefined&&Number.isInteger(index)&&index>=0&&index<record[key].length)record[key][index]={...line,id:record[key][index].id};else record[key].push(line);
  };
  capture(config.selector,config.reader);
  if(kind==='polishing')capture('.polishing-stone-entry',readPolishingStoneEntryLine,'stones');
  return record;
}
function validateOperationalRecord(kind,record) {
  if(isTransactionDateLocked(record.date||record.openingDate))throw Error('This transaction date is locked.');
  const lines=(record.lines||[]).filter(line=>line.active!==false);
  if(!lines.length)throw Error('Add at least one item before saving.');
  if(!['opening','adjustment','transfer'].includes(kind)&&!(kind==='polishing'&&!record.hasParty)&&!operationalPartyName(record))throw Error('Select the party before saving.');
  for(const line of [...lines,...(record.stones||[])]){
    for(const [key,value] of Object.entries(line))if(typeof value==='number')operationalNumber(value,key,{integer:['qty','nos','pcs','nosAdd','nosLess','closingNos'].includes(key)});
    for(const key of ['touch','percent','expectedTouch','vaPercent','taxPct','wastage'])if(line[key]!==undefined)operationalNumber(line[key],key,{max:100});
    if(line.gross!==undefined&&Number(line.stone||0)+Number(line.mudLess||line.mudless||0)>Number(line.gross)+.000001)throw Error('Stone and mud deductions cannot exceed gross weight.');
    if(line.weight!==undefined&&line.description&&Number(line.stone||0)>Number(line.weight))throw Error('Opening stone weight cannot exceed gross weight.');
    if(line.mode&&!['IN','OUT'].includes(line.mode))throw Error('Select IN or OUT for the movement.');
    if(['deposit','withdrawal'].includes(kind)&&record.byAmount){operationalNumber(line.amount,'Amount',{positive:true});operationalNumber(line.rate,'Rate',{positive:true});}
    if(kind.startsWith('cash')){operationalNumber(line.amount,'Amount',{positive:true});operationalNumber(line.rate,'Rate',{positive:true});operationalNumber(line.convert,'Conversion',{positive:true});if(Math.abs(Number(line.weight)*Number(line.rate)-Number(line.amount))>.011)throw Error('Cash weight must match amount divided by rate.');}
  }
  for(const key of ['addition','discount','cashPayment','cashPaid','advance','approxAmount','refinerCharge','dueDays','gstPct','expectedTouch'])if(record[key]!==undefined)operationalNumber(record[key],key,{max:['gstPct','expectedTouch'].includes(key)?100:Infinity});
  if(kind==='serviceClose'){
    const job=(state.serviceJobs||[]).find(job=>job.id===record.sourceJobId);if(!job)throw Error('Select an open service job to close.');
    if(toDateInputValue(record.date)<toDateInputValue(job.date))throw Error('Service closing date cannot precede the job date.');
    if((state.serviceClosures||[]).some(c=>c.id!==record.id&&c.sourceJobId===job.id))throw Error('This service job has already been closed.');
    if(Number(record.advance||0)!==Number(job.advance||0))throw Error('Use the advance from the selected service job.');
    if(workflowKey(job.partyName)!==workflowKey(record.partyName))throw Error('Service closing party must match the original job.');
  }
  if(['refineryReturn','refineryFinal','meltingReturn'].includes(kind))validateRefiningReturn(kind,record);
  const totals=operationalConfig(kind).totals(record);
  const monetaryBase=totals.totalAmt??totals.totalAmount??totals.refinedAmount??totals.amount;
  if(record.discount&&monetaryBase!==undefined&&Number(record.discount)>dmdMoneySum([monetaryBase,record.addition||0,record.refinerCharge||0]))throw Error('Discount exceeds the amount plus additions.');
}
function operationalPartyName(record){const issue=record.pendingIssueId?[...(state.refineryIssues||[]),...(state.meltingIssues||[])].find(issue=>issue.id===record.pendingIssueId||issue.entryNo===record.pendingIssueId):null;return record.smithName||record.jewellerName||record.partyName||record.refinerName||issue?.refinerName||'';}
function validateRefiningReturn(kind,record) {
  const melting=kind==='meltingReturn',issue=melting?selectedMeltingIssue(record.pendingIssueId):selectedRefineryIssue(record.pendingIssueId);
  if(!issue)throw Error('Select a saved issue before recording its return.');
  if(toDateInputValue(record.date)<toDateInputValue(issue.date))throw Error('Return date cannot precede its issue date.');
  const collection=kind==='refineryFinal'?'refineryFinalReturns':melting?'meltingReturns':'refineryReturns';
  if((state[collection]||[]).some(other=>other.id!==record.id&&(other.pendingIssueId===issue.id||other.pendingIssueId===issue.entryNo)))throw Error('This issue already has a return at this stage. Edit that return instead.');
  if(kind==='refineryFinal'&&!selectedRefineryReturn(issue.id))throw Error('Save the refinery test return before the final return.');
  const source=kind==='refineryFinal'?selectedRefineryReturn(issue.id).lines:issue.lines;
  if(record.lines.length!==source.length)throw Error('Return rows must match the selected issue.');
  record.lines.forEach((line,index)=>{
    const original=source[index],limit=Number(original.receivedWeight??original.net??0),issued=Number(line.issuedWeight??line.receivedWeight??0);
    if(Math.abs(issued-limit)>.000001)throw Error('Return issue weight does not match its source.');
    const returned=kind==='refineryFinal'?Number(line.testWeight||0):Number(line.receivedWeight||0);
    const losses=Number(line.meltingLoss||line.acidingLoss||0),bottle=Number(line.bottleStockWeight||0),reissue=Number(line.reissueWeight||0);
    if(kind==='refineryFinal'&&bottle>Number(original.bottleStockWeight||0)+.000001)throw Error('Bottle stock exceeds the recorded test return.');
    if(returned+(kind==='refineryFinal'?0:bottle)+reissue+losses>limit+.000001)throw Error('Returned weight, losses, bottle stock and reissue exceed the issued weight.');
    if(Math.abs(returned+(kind==='refineryFinal'?0:bottle)+reissue+losses-limit)>.000001)throw Error('Account for the full issued weight using return, loss, bottle stock or reissue.');
    if(Number(line.testWeight||0)>limit+.000001)throw Error('Test weight exceeds issued weight.');
  });
}
function operationalSnapshot(item){return item?JSON.stringify([item.qty??0,item.gross??0,item.stone??0,item.net??item.closing??0,item.closing??0,item.addition??0,item.deduction??0,item.status||'',item.stockLocation||'Main Stock']):null;}
function reverseOperationalPosting(key) {
  const posting=state.operationalPostings?.[key];if(!posting)return;
  for(const entry of posting.entries){const item=(state.stock||[]).find(item=>item.id===entry.stockId);if(operationalSnapshot(item)!==entry.afterSnapshot)throw Error('This document has later stock movements. Reverse those movements before changing or deleting it.');}
  for(const entry of posting.entries){const index=state.stock.findIndex(item=>item.id===entry.stockId);if(entry.before)state.stock[index]=structuredClone(entry.before);else if(index>=0)state.stock.splice(index,1);}
  delete state.operationalPostings[key];
}
function operationalFindStock(line,rows=state.stock||[]) {
  const code=workflowKey(line.barcode);
  if(code)return rows.find(item=>workflowKey(item.barcode||item.huid)===code||workflowKey(item.huid)===code)||null;
  const itemId=workflowKey(line.itemId),name=workflowKey(line.itemName||line.description);
  const matches=rows.filter(item=>itemId&&workflowKey(item.itemId)===itemId||name&&workflowKey(item.item||item.itemName)===name);
  if(matches.length>1)throw Error('More than one stock item matches. Enter its barcode.');return matches[0]||null;
}
function operationalCustodyBalance(key,exclude='') {
  const result={qty:0,gross:0,stone:0,net:0};
  for(const [id,posting] of Object.entries(state.operationalPostings||{}))if(id!==exclude)for(const move of posting.moves||[])if(move.custodyKey===key)for(const field of Object.keys(result))result[field]=workflowRound(result[field]-move.sign*Number(move[field]||0));
  return result;
}
function operationalMoves(kind,record) {
  const lines=record.lines.filter(line=>line.active!==false),party=operationalParty(record);
  const moves=[];
  for(const line of lines){
    let sign=0,custody='',data=line;
    if(['smith','jeweller'].includes(kind))sign=line.mode==='OUT'?-1:1;
    if(kind==='sampleIssue'||kind==='sampleReturn'){sign=kind==='sampleIssue'?-1:1;custody='Sample';}
    if(kind==='polishing'){sign=record.movement==='Return'?1:-1;custody='Polishing';}
    if(kind==='refineryIssue'||kind==='meltingIssue')sign=-1;
    if(kind==='meltingReturn'||kind==='refineryFinal'){
      sign=1;const weight=kind==='meltingReturn'?Number(line.receivedWeight||0):Number(line.testWeight||0);
      // Refined output is new bulk metal, not the original ornament tag.
      data={...line,itemName:record.outputItemName||'Refined Gold',barcode:'',itemId:'REFINED-GOLD',qty:0,gross:weight,stone:0,net:weight};
    }
    if(kind==='deposit'||kind==='withdrawal'){sign=kind==='deposit'?1:-1;data={...line,barcode:record.depositStockCode||'DEPOSIT-'+workflowKey(record.partyName)+'-'+workflowKey(line.itemId||line.itemName)};}
    if(!sign)continue;
    const qty=Number(data.qty??data.nos??0),gross=Number(data.gross||0),stone=Number(data.stone||0),net=workflowRound(gross-stone-Number(data.mudLess||data.mudless||0));
    if(!qty&&!gross)throw Error('Enter a quantity or weight for each stock movement.');
    const tag=workflowKey(data.barcode||data.itemId||data.itemName);
    moves.push({line:data,original:line,sign,qty,gross,stone,net,custodyKey:custody?custody+':'+party+':'+tag:''});
  }
  return moves;
}
function postOperationalStock(kind,record) {
  const key=operationalRecordKey(kind,record),moves=operationalMoves(kind,record);
  const fingerprint=JSON.stringify({kind,party:operationalParty(record),pendingIssueId:record.pendingIssueId,sourceJobId:record.sourceJobId,lines:record.lines,movement:record.movement});
  if(state.operationalPostings?.[key]?.fingerprint===fingerprint)return;
  reverseOperationalPosting(key);
  state.operationalPostings ||= {};
  const custodyDeltas=new Map();
  const originals=new Map(),remember=item=>{if(!originals.has(item.id))originals.set(item.id,structuredClone(item));};
  for(const move of moves){
    let stock=operationalFindStock(move.line);
    if(!stock&&move.sign<0)throw Error('Item is not available in stock: '+(move.line.barcode||move.line.itemName));
    if(move.custodyKey){
      move.custodyKey=move.custodyKey.split(':')[0]+':'+operationalParty(record)+':'+(stock?.id||workflowKey(move.line.barcode));
      const balance=operationalCustodyBalance(move.custodyKey,key),delta=custodyDeltas.get(move.custodyKey)||{qty:0,gross:0,stone:0,net:0};
      for(const field of ['qty','gross','stone','net']){if(move.sign>0&&move[field]>balance[field]+delta[field]+.000001)throw Error('Return exceeds the outstanding issue for this party.');delta[field]=workflowRound(delta[field]-move.sign*move[field]);}
      custodyDeltas.set(move.custodyKey,delta);
    }
    if(stock&&move.sign<0&&(stock.stockLocation||'Main Stock')!=='Main Stock')throw Error('Return this barcode to Main Stock before issuing it.');
    if(!stock){
      const code=move.line.barcode||'WK-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
      stock=normalizeStock({...move.line,id:crypto.randomUUID(),item:move.line.itemName||move.line.itemId,itemId:move.line.itemId||'',barcode:code,huid:move.line.bisUid||'',qty:0,gross:0,stone:0,net:0,opening:0,addition:0,deduction:0,closing:0,status:'Available'});
      state.stock.push(stock);originals.set(stock.id,null);
      if(move.line===move.original){move.original.barcode=code;move.line.barcode=code;}
    }else remember(stock);
    for(const field of ['qty','gross','stone','net']){const opening=Number(stock[field]??(field==='net'?stock.closing:0)??0),next=workflowRound(opening+move.sign*move[field]);if(next<-.000001)throw Error('Insufficient '+field+' for '+(move.line.barcode||move.line.itemName));stock[field]=Math.max(0,next);}
    stock.closing=stock.net;stock.nos=stock.qty;stock.closingNos=stock.qty;stock.closingNet=stock.net;
    stock.addition=workflowRound(Number(stock.addition||0)+(move.sign>0?move.net:0));stock.deduction=workflowRound(Number(stock.deduction||0)+(move.sign<0?move.net:0));
    stock.status=stock.qty===0&&stock.net===0?(move.custodyKey?'Issued for '+move.custodyKey.split(':')[0]:'Issued'):'Available';
    move.stockId=stock.id;
  }
  // Fingerprint includes any generated barcode to keep a repeat save idempotent.
  const finalFingerprint=JSON.stringify({kind,party:operationalParty(record),pendingIssueId:record.pendingIssueId,sourceJobId:record.sourceJobId,lines:record.lines,movement:record.movement});
  const entries=[...originals].map(([stockId,before])=>({stockId,before,afterSnapshot:operationalSnapshot(state.stock.find(item=>item.id===stockId))}));
  state.operationalPostings[key]={fingerprint:finalFingerprint,kind,sourceId:record.id,entries,moves:moves.map(({line,original,...move})=>move),party:operationalParty(record)};
}
function freshOperationalRecord(config){
  const fresh=config.fresh(),match=String(fresh.entryNo||'').match(/^(.*?)(\d+)$/);
  if(match){const next=Math.max(Number(match[2]),...(state[config.collection]||[]).map(item=>Number(String(item.entryNo||'').match(/\d+$/)?.[0]||0)+1));fresh.entryNo=match[1]+String(next).padStart(match[2].length,'0');}
  return fresh;
}
function assertOperationalDependencies(kind,record) {
  const links=kind==='refineryIssue'?['refineryReturns','refineryFinalReturns']:kind==='refineryReturn'?['refineryFinalReturns']:kind==='meltingIssue'?['meltingReturns']:kind==='serviceNew'?['serviceClosures']:[];
  if(links.some(collection=>(state[collection]||[]).some(child=>[record.id,record.entryNo].includes(child.pendingIssueId)||child.sourceJobId===record.id)))throw Error('This document has a linked return or closing entry. Reverse that entry first.');
}
function commitOperationalRecord(kind,input) {
  const before=state;state=structuredClone(state);
  try{
    const config=operationalConfig(kind);
    for(const line of input.lines||[])for(const [field,value] of Object.entries(line))if(typeof value==='number'&&!Number.isFinite(value))throw Error(field+' must be finite.');
    const record=config.normalize(structuredClone(input));
    state[config.collection] ||= [];
    const previous=state[config.collection].find(item=>item.id===record.id||(kind==='opening'&&item.openingDate===record.openingDate));
    if(previous)record.id=previous.id;
    if(previous&&!state.operationalPostings?.[operationalRecordKey(kind,record)]&&!['serviceNew','serviceClose','cashSmith','cashJeweller','refineryReturn'].includes(kind))throw Error('This historical entry has no posting journal. Start a new entry; reconcile this older document before editing it.');
    if(state[config.collection].some(item=>item.id!==record.id&&String(item.entryNo)===String(record.entryNo)&&kind!=='opening'))throw Error('Entry number already exists. Use a unique entry number.');
    validateOperationalRecord(kind,record);
    if(previous&&JSON.stringify([previous.lines,previous.advance,previous.approxAmount,previous.cashPayment,operationalParty(previous)])!==JSON.stringify([record.lines,record.advance,record.approxAmount,record.cashPayment,operationalParty(record)]))assertOperationalDependencies(kind,record);
    if(['adjustment','opening'].includes(kind))postOperationalBalance(kind,record);else if(kind==='transfer')postOperationalTransfer(record);else postOperationalStock(kind,record);
    if(kind==='serviceClose'){const job=state.serviceJobs.find(job=>job.id===record.sourceJobId);record.originalJobStatus=previous?.originalJobStatus||job.jobStatus;job.jobStatus='Closed';}
    record.createdAt=previous?.createdAt||record.createdAt||new Date().toISOString();
    record.saved=true;record.updatedAt=new Date().toISOString();
    state[config.collection]=[record,...state[config.collection].filter(item=>item.id!==record.id)];
    const totals=config.totals(record),key=operationalRecordKey(kind,record),moves=state.operationalPostings?.[key]?.moves||[];
    state.workLogs=(state.workLogs||[]).filter(log=>log.sourceKey!==key);
    state.workLogs.unshift({...normalizeWorkLog({refNo:record.entryNo||record.openingDate,date:record.date||record.openingDate,workflow:config.workflow,action:kind,party:operationalPartyName(record),item:record.lines[0]?.itemName||record.lines[0]?.description||kind,qty:workflowSum(record.lines,'qty')||workflowSum(record.lines,'nos'),gross:workflowSum(record.lines,'gross'),issue:workflowRound(moves.filter(move=>move.sign<0).reduce((sum,move)=>sum+move.net,0)),receive:workflowRound(moves.filter(move=>move.sign>0).reduce((sum,move)=>sum+move.net,0)),balance:totals.closing??totals.balance??0,status:'Posted'}),sourceKey:key,sourceId:record.id});
    state.audit.unshift(audit('Saved '+kind+' '+(record.entryNo||record.openingDate)));
    return record;
  }catch(error){state=before;throw error;}
}
function saveOperationalRecord(kind) {
  const config=operationalConfig(kind),draft=config.get()||config.fresh();
  try{const input=captureOperationalPending(kind,structuredClone(draft));commitOperationalRecord(kind,input);config.set(freshOperationalRecord(config));saveState();render();toast(kind.startsWith('service')?'Service job saved.':kind.startsWith('cash')?'Settlement saved.':'Saved. Stock and balances updated.');return true;}
  catch(error){toast(error.message);return false;}
}
function removeOperationalRecord(kind,record) {
  const before=state;state=structuredClone(state);
  try{const config=operationalConfig(kind);if(!state.operationalPostings?.[operationalRecordKey(kind,record)]&&!['serviceNew','serviceClose','cashSmith','cashJeweller','refineryReturn'].includes(kind))throw Error('This historical entry must be reconciled before deletion.');if(isTransactionDateLocked(record.date||record.openingDate))throw Error('This transaction date is locked.');assertOperationalDependencies(kind,record);reverseOperationalPosting(operationalRecordKey(kind,record));state[config.collection]=(state[config.collection]||[]).filter(item=>item.id!==record.id);if(kind==='serviceClose'){const job=(state.serviceJobs||[]).find(job=>job.id===record.sourceJobId);if(job)job.jobStatus=record.originalJobStatus||'Pending';}state.workLogs=(state.workLogs||[]).filter(log=>log.sourceKey!==operationalRecordKey(kind,record));state.audit.unshift(audit('Deleted '+kind+' '+(record.entryNo||record.openingDate)));}
  catch(error){state=before;throw error;}
}
function deleteOperationalRecord(kind) {
  const config=operationalConfig(kind),draft=config.get();
  try{if(draft){const saved=(state[config.collection]||[]).find(item=>item.id===draft.id);if(saved)removeOperationalRecord(kind,saved);}config.set(freshOperationalRecord(config));saveState();render();toast('Entry deleted.');return true;}
  catch(error){toast(error.message);return false;}
}
function servicePendingJobSelector() {
  const choices = (state.serviceJobs || []).filter((job) => sharedWorkspace
    ? job.sharedPending || (serviceCloseDraft?.saved && serviceCloseDraft.sourceJobId === job.id)
    : !(state.serviceClosures || []).some((close) => close.sourceJobId === job.id && close.id !== serviceCloseDraft?.id));
  const options = choices.map((job) => `<option value="${escapeHtml(job.id)}" ${serviceCloseDraft?.sourceJobId === job.id ? "selected" : ""}>${escapeHtml(job.entryNo + " — " + job.partyName)}</option>`);
  return `<label class="classic-field"><span>Service job</span><select data-service-source><option value="">Select job to close</option>${options.join("")}</select></label>`;
}
document.addEventListener('change',event=>{
  if(event.target.hasAttribute('data-polishing-movement')){polishingDraft={...(polishingDraft||defaultPolishingEntry()),movement:event.target.value};}
  if(event.target.hasAttribute('data-service-source')){
    if (loadServiceJobForClose(event.target.value)) render();
    else if (sharedWorkspace && !event.target.value && serviceCloseDraft && !serviceCloseDraft.saved) {
      const { id, entryNo, suggestedEntryNo } = serviceCloseDraft;
      serviceCloseDraft = { ...defaultServiceJob("Close"), id, entryNo, suggestedEntryNo };
      render();
    }
  }
});
function postOperationalBalance(kind,record) {
  const key=operationalRecordKey(kind,record),fingerprint=JSON.stringify({kind,lines:record.lines});
  if(state.operationalPostings?.[key]?.fingerprint===fingerprint)return;
  reverseOperationalPosting(key);state.operationalPostings ||= {};
  const entries=[];
  const active=record.lines.filter(line=>line.active!==false&&(kind!=='opening'||line.weight||line.stone||line.amount));
  if(!active.length)throw Error('Enter at least one stock balance or adjustment.');
  const touched=new Set();
  for(const line of active){
    let stock=operationalFindStock(kind==='opening'?{itemName:line.description}:line);
    if(stock&&touched.has(stock.id))throw Error('Use one adjustment row per stock item.');
    const before=stock?structuredClone(stock):null;
    if(!stock){stock=normalizeStock({id:crypto.randomUUID(),item:line.itemName||line.description,barcode:line.barcode||'',huid:'',qty:0,gross:0,stone:0,net:0,opening:0,addition:0,deduction:0,closing:0});state.stock.push(stock);}
    touched.add(stock.id);
    if(kind==='opening'){
      if(before&&(Number(before.addition||0)!==0||Number(before.deduction||0)!==0))throw Error('Opening stock cannot replace a balance with posted movements. Use Stock Adjustments to correct it.');
      stock.addition=0;stock.deduction=0;
      stock.opening=Number(line.netWeight||0);stock.gross=Number(line.weight||0);stock.stone=Number(line.stone||0);stock.net=workflowRound(stock.gross-stock.stone);stock.closing=stock.net;
      stock.rate=line.rate;stock.pureWeight=line.pureWeight;stock.openingAmount=line.amount;
      if(/nos/i.test(line.description))stock.qty=line.weight;
    }else{
      const nos=Number(stock.qty||0)+Number(line.nosAdd||0)-Number(line.nosLess||0),gross=Number(stock.gross||0)+Number(line.grossAdd||0)-Number(line.grossLess||0),stone=Number(stock.stone||0)+Number(line.stoneAdd||0)-Number(line.stoneLess||0),net=workflowRound(gross-stone);
      if([nos,gross,stone,net].some(value=>value<-.000001))throw Error('Adjustment would create negative stock.');
      if(!Number.isInteger(nos))throw Error('Closing quantity must be a whole number.');
      Object.assign(stock,{qty:nos,gross:workflowRound(gross),stone:workflowRound(stone),net,closing:net,addition:workflowRound(Number(stock.addition||0)+Math.max(0,Number(line.grossAdd||0)-Number(line.stoneAdd||0))+Math.max(0,Number(line.stoneLess||0)-Number(line.grossLess||0))),deduction:workflowRound(Number(stock.deduction||0)+Math.max(0,Number(line.grossLess||0)-Number(line.stoneLess||0))+Math.max(0,Number(line.stoneAdd||0)-Number(line.grossAdd||0)))});
      Object.assign(line,{closingNos:nos,closingGross:stock.gross,closingStone:stock.stone,closingNet:net});
    }
    stock.nos=stock.qty;stock.closingNos=stock.qty;stock.closingNet=stock.net;stock.status='Available';
    entries.push({stockId:stock.id,before,afterSnapshot:operationalSnapshot(stock)});
  }
  state.operationalPostings[key]={kind,sourceId:record.id,fingerprint:JSON.stringify({kind,lines:record.lines}),entries,moves:[]};
}
function postOperationalTransfer(record) {
  const key=operationalRecordKey('transfer',record),fingerprint=JSON.stringify({lines:record.lines,stockLocation:record.stockLocation,salesman:record.salesman});
  if(state.operationalPostings?.[key]?.fingerprint===fingerprint)return;
  reverseOperationalPosting(key);state.operationalPostings ||= {};
  const entries=[];
  for(const line of record.lines){
    const stock=operationalFindStock(line);if(!stock)throw Error('Select an existing barcode to transfer.');
    if(entries.some(entry=>entry.stockId===stock.id))throw Error('Use one transfer row per barcode.');
    if(Number(line.qty)!==Number(stock.qty)||Math.abs(Number(line.gross)-Number(stock.gross))>.000001||Math.abs(Number(line.stone)-Number(stock.stone||0))>.000001)throw Error('Transfer the complete barcode quantity and weight. Split it into separate tags before a partial transfer.');
    if(Number(stock.qty||0)<=0&&Number(stock.net||0)<=0)throw Error('Sold or issued stock cannot be transferred.');
    const before=structuredClone(stock),location=stock.stockLocation||'Main Stock';
    if(line.mode==='OUT'){if(location!=='Main Stock')throw Error('This tag is already outside Main Stock.');if(!record.stockLocation||record.stockLocation==='Main Stock')throw Error('Choose the receiving stock location.');stock.stockLocation=record.stockLocation;}
    else {if(location==='Main Stock')throw Error('This tag is already in Main Stock.');if(record.stockLocation&&record.stockLocation!==location)throw Error('Return location does not match the tag location.');stock.stockLocation='Main Stock';}
    entries.push({stockId:stock.id,before,afterSnapshot:operationalSnapshot(stock)});
  }
  state.operationalPostings[key]={kind:'transfer',sourceId:record.id,fingerprint,entries,moves:[]};
}
function operationalPartyOpening(kind,record) {
  const smith=kind==='smith',name=smith?(record.smithName||record.partyName):(record.jewellerName||record.partyName);
  const code=sharedWorkspace&&(smith ? record.smithCode||record.partyCode : record.jewellerCode||record.partyCode);
  const same=(otherName,otherCode)=>code&&otherCode ? code===otherCode : otherName===name;
  const master=(state.parties||[]).find(p=>p.type===(smith?'Smith':'Jeweller')&&same(p.name,p.customerCode||p.id));
  let opening=Number(master?.openingWeight||0);
  const collection=smith?'smithWorkOrders':'jewellerWorkOrders',weight=smith?'smWeight':'jwWeight';
  for(const prior of state[collection]||[])if(prior.id!==record.id&&operationalIsPrior(prior,record)&&same(smith?prior.smithName:prior.jewellerName,smith?prior.smithCode:prior.jewellerCode))for(const line of prior.lines||[])opening+=Number(line[weight]||0)*(line.mode==='OUT'?1:-1);
  const cashCollection=smith?'cashWeightSmiths':'cashWeightJewellers';
  for(const prior of state[cashCollection]||[])if(prior.id!==record.id&&operationalIsPrior(prior,record)&&same(prior.partyName,prior.partyCode))opening+=workflowSum(prior.lines||[],'netWeight')*(prior.mode==='Receipt'?1:-1);
  return workflowRound(opening);
}
function renderOperationalKeepingEntry() {
  const rows=[...document.querySelectorAll('.classic-entry-grid tbody tr')].map(row=>({kind:row.closest('[data-entry-kind]')?.dataset.entryKind,dataset:{...row.dataset},values:[...row.querySelectorAll('[data-line-field]')].map(field=>({key:field.dataset.lineField,value:field.value}))}));
  render();
  for(const saved of rows){if(!saved.kind)continue;const row=document.querySelector('[data-entry-kind="'+saved.kind+'"] .classic-entry-grid tbody tr');if(!row)continue;Object.assign(row.dataset,saved.dataset);for(const value of saved.values){const field=row.querySelector('[data-line-field="'+value.key+'"]');if(field)field.value=value.value;}const field=row.querySelector('[data-line-field="gross"]');if(field)field.dispatchEvent(new Event('input',{bubbles:true}));}
}
function currentOperationalKind() {
 if(active==='Stock')return {'Stock Adjustments':'adjustment',[OPENING_STOCK_VIEW]:'opening','Gold Deposit':'deposit','Gold Withdrawal':'withdrawal','Item Transfer':'transfer'}[stockView]||null;
 if(active!=='Work Orders')return null;
 if(workOrderView==='Smith')return smithWorkView==='Cash for Weight Smith'?'cashSmith':'smith';
 if(workOrderView==='Jeweller')return smithWorkView==='Cash for Weight Jeweller'?'cashJeweller':'jeweller';
 if(workOrderView==='Sample')return sampleWorkView==='Sample Return'?'sampleReturn':'sampleIssue';
 if(workOrderView==='Polishing')return 'polishing';
 if(workOrderView==='Service / Job')return serviceWorkView==='Close Service / Job'?'serviceClose':'serviceNew';
 if(workOrderView==='Refining')return {'Refinery Issue':'refineryIssue','Refinery Return':'refineryReturn','Refinery Final Return':'refineryFinal','Melting Issue':'meltingIssue','Melting Return':'meltingReturn'}[refineryView]||'refineryIssue';
 return null;
}
function operationalNavigate(direction){
 const kind=currentOperationalKind();if(!kind)return false;
 const config=operationalConfig(kind),records=state[config.collection]||[];if(!records.length){toast('No saved entries.');return true;}
 const index=records.findIndex(record=>record.id===config.get()?.id),next=index<0?0:Math.max(0,Math.min(records.length-1,index+(direction==='previous'?1:-1)));
 config.set(config.normalize(structuredClone(records[next])));render();return true;
}
function editableItemTransferScreen() {
 const config=operationalConfig('transfer');itemTransferDraft ||= freshOperationalRecord(config);
 const record=itemTransferDraft,totals=itemTransferTotals(record);
 const field=(key,label,type='text')=>'<label><span>'+label+'</span><input data-transfer-field="'+key+'" type="'+type+'" value="'+escapeHtml(type==='date'?toDateInputValue(record[key]):String(record[key]||''))+'"></label>';
 const input=(line,index,key,type='text')=>'<input data-transfer-line="'+key+'" data-index="'+index+'" type="'+type+'" '+(type==='number'?'min="0" step="'+(key==='qty'?'1':'0.001')+'"':'')+' value="'+escapeHtml(String(line[key]??''))+'">';
 return '<section class="panel item-transfer-detail-window"><div class="entry-actions body-toolbar">'+[['New','transfer-new'],['Update','transfer-save'],['Refresh','transfer-refresh'],['Edit','edit-current-bill'],['Delete','transfer-delete'],['Previous','transfer-previous'],['Next','transfer-next'],['Close','close-item-transfer-detail']].map(([label,action])=>toolbarButton(label,action)).join('')+'</div><div class="item-transfer-detail-header">'+field('entryNo','Entry No')+field('salesman','S.man')+field('date','Entry Date','date')+field('time','Time','time')+field('stockLocation','Other stock location')+field('remark','Remark')+'</div><div class="item-transfer-detail-table-wrap"><table><thead><tr>'+['Sl','Barcode','Item','Mode','Nos','Weight','Stone','B.codeWght','Remove'].map(label=>'<th>'+label+'</th>').join('')+'</tr></thead><tbody>'+record.lines.map((line,index)=>'<tr><td>'+(index+1)+'</td><td>'+input(line,index,'barcode')+'</td><td>'+escapeHtml(line.itemName||'')+'</td><td><select data-transfer-line="mode" data-index="'+index+'"><option '+(line.mode==='OUT'?'selected':'')+'>OUT</option><option '+(line.mode==='IN'?'selected':'')+'>IN</option></select></td><td>'+input(line,index,'qty','number')+'</td><td>'+input(line,index,'gross','number')+'</td><td>'+input(line,index,'stone','number')+'</td><td>'+numberValue(line.barcodeWeight||line.gross,3)+'</td><td><button data-transfer-remove="'+index+'">X</button></td></tr>').join('')+'</tbody></table></div><button class="secondary" data-action="transfer-add">Add barcode</button><footer class="item-transfer-detail-totals"><span>Total IN</span><strong>'+totals.inQty+'</strong><strong>'+numberValue(totals.inGross,3)+'</strong><strong>'+numberValue(totals.inStone,3)+'</strong><span>Total OUT</span><strong>'+totals.outQty+'</strong><strong>'+numberValue(totals.outGross,3)+'</strong><strong>'+numberValue(totals.outStone,3)+'</strong></footer></section>';
}
document.addEventListener('input',event=>{
 const field=event.target.dataset.transferField;if(field&&itemTransferDraft)itemTransferDraft[field]=event.target.value;
 const key=event.target.dataset.transferLine;if(key&&itemTransferDraft){const line=itemTransferDraft.lines[Number(event.target.dataset.index)];if(line){line[key]=['qty','gross','stone'].includes(key)?Number(event.target.value):event.target.value;if(key==='barcode')updateTransferBarcodeRow(event.target,line);}}
});
document.addEventListener('change',event=>{
 const key=event.target.dataset.transferLine;if(!key||!itemTransferDraft)return;
 const line=itemTransferDraft.lines[Number(event.target.dataset.index)];if(!line)return;
 line[key]=['qty','gross','stone'].includes(key)?Number(event.target.value):event.target.value;
 if(key==='barcode')updateTransferBarcodeRow(event.target,line);
});
document.addEventListener('click',event=>{const remove=event.target.closest('[data-transfer-remove]');if(remove&&itemTransferDraft){itemTransferDraft.lines.splice(Number(remove.dataset.transferRemove),1);render();}});
function commitComplimentaryRecord(type,input,{remove=false}={}) {
 const before=state;state=structuredClone(state);
 try{
   const purchase=type==='purchase',collection=purchase?'complimentaryPurchases':'complimentaryIssues',normalizer=purchase?normalizeComplimentaryPurchase:normalizeComplimentaryIssue;
   const record=normalizer(structuredClone(input));
   if(isTransactionDateLocked(record.date))throw Error('This transaction date is locked.');
   if(!remove){
     record.lines=record.lines.filter(line=>line.itemName||Number(line.quantity||0));
     if(!record.lines.length)throw Error('Add at least one complimentary item.');
     for(const line of record.lines){if(!line.itemName)throw Error('Select an item for every row.');operationalNumber(line.quantity,'Quantity',{positive:true,integer:workflowKey(line.unit)==='NOS'});if(purchase){operationalNumber(line.foc,'Free quantity',{max:line.quantity});operationalNumber(line.price,'Price');}}
     operationalNumber(record.addition,'Addition');operationalNumber(record.discount,'Discount');
     if(purchase&&complimentaryPurchaseFinancials(record).invoiceTotal<0)throw Error('Discount exceeds purchase amount.');
     if((state[collection]||[]).some(other=>other.id!==record.id&&other.entryNo===record.entryNo))throw Error('Entry number already exists.');
   }
   state[collection]=(state[collection]||[]).filter(other=>other.id!==record.id);
   if(!remove)state[collection].unshift(record);
   rebuildComplimentaryStock();if(state.complimentaryStock.some(item=>item.balance<-.000001))throw Error('Insufficient complimentary stock. Reverse the related issue before changing this purchase.');
   state.audit.unshift(audit((remove?'Deleted ':'Saved ')+'complimentary '+type+' '+record.entryNo));return record;
 }catch(error){state=before;throw error;}
}
function saveComplimentaryDocument(type) {
 try{commitComplimentaryRecord(type,type==='purchase'?complimentaryPurchaseDraft:complimentaryIssueDraft);if(type==='purchase'){complimentaryPurchaseDraft=defaultComplimentaryPurchase();complimentaryPurchaseSelectedRow=0;}else{complimentaryIssueDraft=defaultComplimentaryIssue();complimentaryIssueSelectedRow=0;}saveState();render();toast('Complimentary '+type+' saved.');return true;}catch(error){toast(error.message);return false;}
}
function removeComplimentaryDocument(type) {
 try{const draft=type==='purchase'?complimentaryPurchaseDraft:complimentaryIssueDraft;if(draft)commitComplimentaryRecord(type,draft,{remove:true});if(type==='purchase')complimentaryPurchaseDraft=defaultComplimentaryPurchase();else complimentaryIssueDraft=defaultComplimentaryIssue();saveState();render();toast('Complimentary entry deleted.');return true;}catch(error){toast(error.message);return false;}
}
function operationalBarcodeDetails(kind,record,stock) {
 const returning=kind==='sampleReturn'||kind==='polishing'&&record.movement==='Return'||['smith','jeweller'].includes(kind)&&document.querySelector((kind==='smith'?'.smith-work-entry':'.jeweller-work-entry')+' [data-line-field="mode"]')?.value==='IN';
 let available={qty:Number(stock.qty||0),gross:Number(stock.gross||0),stone:Number(stock.stone||0),net:Number(stock.net??stock.closing??0)};
 if(returning){
   const family=kind.startsWith('sample')?'Sample':kind==='polishing'?'Polishing':kind,party=operationalParty(record),issued={qty:0,gross:0,stone:0,net:0};
   for(const posting of Object.values(state.operationalPostings||{}))if(posting.party===party)for(const move of posting.moves||[])if(move.stockId===stock.id&&(family==='Sample'?move.custodyKey?.startsWith('Sample:'):family==='Polishing'?move.custodyKey?.startsWith('Polishing:'):posting.kind===family))for(const key of Object.keys(issued))issued[key]=workflowRound(issued[key]-move.sign*Number(move[key]||0));
   if(issued.qty>0||issued.net>0)available=issued;
 }
 return {barcode:stock.barcode||stock.huid,itemId:stock.itemId||'',itemName:stock.item||stock.itemName,...available,rate:Number(stock.rate??activeGoldRate()),mcGram:Number(stock.mcGram??stock.mcPerGrm??0),stoneCharge:Number(stock.stoneCharge||0)};
}
function updateOperationalTotalsPreview() {
 const kind=currentOperationalKind();if(!kind||['opening','transfer','adjustment'].includes(kind))return;
 try{
   const config=operationalConfig(kind),draft=config.get();if(!draft)return;
   const record=config.normalize(captureOperationalPending(kind,structuredClone(draft))),totals=config.totals(record);
   const values={'Stone Amt':totals.stoneAmt,'Total Amt':totals.totalAmt??totals.totalAmount,'Smith MC':totals.smithMc,'Jeweller MC':totals.jewellerMc,'Total Amount':totals.totalAmount,'Net Total':totals.netTotal,'Balance':totals.balance,'Stone Amount':totals.stoneAmount,'Total Net Weight':totals.net,'Total Gross Weight':totals.gross,'Total Stone Weight':totals.stone,'Total Qty':totals.qty,'Total':totals.total,'Refined Amt':totals.refinedAmount};
   document.querySelectorAll('.smith-work-bottom label,.sample-bottom label,.polishing-bottom label,.service-bottom label,.refinery-work-bottom label').forEach(label=>{
     const name=label.querySelector('span')?.textContent?.trim(),value=values[name];if(value===undefined)return;
     const target=label.querySelector('input[readonly],output,strong');if(target){if(target.tagName==='INPUT')target.value=Number(value).toFixed(['Total Net Weight','Total Gross Weight','Total Stone Weight'].includes(name)?3:2);else target.textContent=money(value);}
   });
 }catch{/* Incomplete typed values are validated on Save; do not discard the entry row. */}
}
document.addEventListener('input',event=>{
 if(event.target.dataset.lineField==='barcode'&&active==='Work Orders'&&
     !(sharedWorkspace && sharedWorkConfig(sharedStockDocumentKind()))){
   const kind=currentOperationalKind(),row=event.target.closest('tr'),stock=findStockByBarcode(event.target.value);
   if(kind&&row&&stock&&!['serviceNew','serviceClose'].includes(kind)){
     const config=operationalConfig(kind),draft=config.get()||config.fresh(),details=operationalBarcodeDetails(kind,draft,stock);
     for(const [key,value] of Object.entries(details)){const field=row.querySelector('[data-line-field="'+key+'"]');if(field)field.value=value;}
     row.querySelector('[data-line-field="gross"]')?.dispatchEvent(new Event('input',{bubbles:true}));
   }
 }
 if(active==='Work Orders'||active==='Stock')updateOperationalTotalsPreview();
});
function operationalIsPrior(prior,current){
 const first=toDateInputValue(prior.date||''),second=toDateInputValue(current.date||'');
 if(first&&second&&first!==second)return first<second;
 if(prior.createdAt&&current.createdAt)return prior.createdAt<current.createdAt;
 return true;
}
function updateTransferBarcodeRow(field,line) {
 const stock=findStockByBarcode(line.barcode);if(!stock)return;
 Object.assign(line,{barcode:stock.barcode||stock.huid,itemId:stock.itemId,itemName:stock.item||stock.itemName,qty:Number(stock.qty||0),gross:Number(stock.gross||0),stone:Number(stock.stone||0),net:Number(stock.net??stock.closing??0),barcodeWeight:Number(stock.gross||0)});
 const row=field.closest('tr');if(!row)return;
 for(const key of ['qty','gross','stone']){const input=row.querySelector('[data-transfer-line="'+key+'"]');if(input)input.value=line[key];}
 if(row.children[2])row.children[2].textContent=line.itemName;
 if(row.children[7])row.children[7].textContent=numberValue(line.barcodeWeight,3);
 const totals=itemTransferTotals(itemTransferDraft),footer=document.querySelector('.item-transfer-detail-totals');
 if(footer)footer.innerHTML='<span>Total IN</span><strong>'+totals.inQty+'</strong><strong>'+numberValue(totals.inGross,3)+'</strong><strong>'+numberValue(totals.inStone,3)+'</strong><span>Total OUT</span><strong>'+totals.outQty+'</strong><strong>'+numberValue(totals.outGross,3)+'</strong><strong>'+numberValue(totals.outStone,3)+'</strong>';
}
function loadServiceJobForClose(id) {
 const job=(state.serviceJobs||[]).find(job=>job.id===id);if(!job)return false;
 const current=serviceCloseDraft;
 if(sharedWorkspace&&(!job.sharedPending||current?.saved))return false;
 const draft=current?.sourceJobId===job.id?current:freshOperationalRecord(operationalConfig('serviceClose'));
 if(sharedWorkspace&&current&&current!==draft)Object.assign(draft,{id:current.id,entryNo:current.entryNo,suggestedEntryNo:current.suggestedEntryNo});
 serviceCloseDraft=normalizeServiceJob({...draft,sourceJobId:job.id,partyName:job.partyName,partyAccount:job.partyAccount,place:job.place||'',contactNo:job.contactNo||'',advance:job.advance,approxAmount:job.approxAmount,lines:structuredClone(job.lines),jobStatus:'Closed'},'Close');return true;
}
function operationalPendingCount() {
 const legacy=(state.workLogs||[]).filter(log=>!log.sourceKey&&log.status!=='Closed'&&log.status!=='Received').length;
 const custody=new Map(),parties=new Map();
 for(const posting of Object.values(state.operationalPostings||{})){
   for(const move of posting.moves||[])if(move.custodyKey)custody.set(move.custodyKey,workflowRound((custody.get(move.custodyKey)||0)-move.sign*(move.net||move.qty||0)));
   if(['smith','jeweller','cashSmith','cashJeweller'].includes(posting.kind)){
     const config=operationalConfig(posting.kind),record=(state[config.collection]||[]).find(record=>record.id===posting.sourceId);if(!record)continue;
     const family=posting.kind.toLowerCase().includes('smith')?'Smith':'Jeweller',key=family+':'+posting.party;
     const delta=posting.kind.startsWith('cash')?workflowSum(record.lines,'netWeight')*(record.mode==='Receipt'?1:-1):record.lines.reduce((sum,line)=>sum+Number(line.smWeight??line.jwWeight??0)*(line.mode==='OUT'?1:-1),0);
     parties.set(key,workflowRound((parties.get(key)||0)+delta));
   }
 }
 const services=(state.serviceJobs||[]).filter(job=>state.operationalPostings?.['serviceNew:'+job.id]&&!['Closed','Cancelled'].includes(job.jobStatus)&&!(state.serviceClosures||[]).some(close=>close.sourceJobId===job.id)).length;
 const refining=(state.refineryIssues||[]).filter(issue=>state.operationalPostings?.['refineryIssue:'+issue.id]&&!(state.refineryFinalReturns||[]).some(ret=>ret.pendingIssueId===issue.id||ret.pendingIssueId===issue.entryNo)).length;
 const melting=(state.meltingIssues||[]).filter(issue=>state.operationalPostings?.['meltingIssue:'+issue.id]&&!(state.meltingReturns||[]).some(ret=>ret.pendingIssueId===issue.id||ret.pendingIssueId===issue.entryNo)).length;
 return legacy+services+refining+melting+[...custody.values()].filter(value=>value>.000001).length+[...parties.values()].filter(value=>Math.abs(value)>.000001).length;
}
