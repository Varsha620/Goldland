// Exact decimal arithmetic for DMD purchase money, rounded half away from zero to paise.
function dmdDecimal(value){
 const text=String(value??0).trim(),match=text.match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
 if(!match||(!match[2]&&!match[3]))throw Error('Invalid numeric amount.');
 const exponent=Number(match[4]||0);if(Math.abs(exponent)>30)throw Error('Numeric amount is outside the supported range.');
 const digits=(match[2]||'0')+(match[3]||''),scale=(match[3]||'').length-exponent;
 let n=BigInt(digits)*(match[1]==='-'?-1n:1n),d=1n;if(scale>=0)d=10n**BigInt(scale);else n*=10n**BigInt(-scale);
 return {n,d};
}
function dmdDecimalAdd(a,b){const d=a.d>b.d?a.d:b.d;return {n:a.n*(d/a.d)+b.n*(d/b.d),d};}
function dmdDecimalNumber(value){return Number(value.n)/Number(value.d);}
function dmdMoneyTerms(terms){
 let total={n:0n,d:1n};for(const factors of terms){let term={n:1n,d:1n};for(const factor of factors){const part=dmdDecimal(factor);term={n:term.n*part.n,d:term.d*part.d};}total=dmdDecimalAdd(total,term);}
 const sign=total.n<0n?-1n:1n,absolute=total.n*sign*100n;
 const rounded=(absolute/total.d+(absolute%total.d*2n>=total.d?1n:0n))*sign;
 if(rounded>BigInt(Number.MAX_SAFE_INTEGER)||rounded<-BigInt(Number.MAX_SAFE_INTEGER))throw Error('Amount is too large to store accurately.');
 return Number(rounded)/100;
}
function dmdMoneySum(values){return dmdMoneyTerms(values.map(value=>[value]));}

function dmdStonePurchaseWithPending(bill) {
  const candidate={...bill,lines:[...(bill.lines||[])]};
  const row=document.querySelector('.dmd-stone-purchase .classic-entry-grid tbody tr');
  if(!row)return candidate;
  const line=readDmdStonePurchaseEntryLine(row);
  if(!line.caratCent&&!line.purchaseRate&&!line.pcs)return candidate;
  const index=Number(row.dataset.editLineIndex);
  if(row.dataset.editLineIndex!==undefined&&Number.isInteger(index)&&index>=0&&index<candidate.lines.length)candidate.lines[index]={...line,id:candidate.lines[index].id,barcode:candidate.lines[index].barcode};
  else candidate.lines.push(line);
  return candidate;
}
function updateDmdStonePurchaseInvoicePreview() {
  if(active!=='Purchase'||purchaseView!=='DMD Stone Purchase')return;
  const bill=state.dmdStonePurchases?.[0];if(!bill)return;
  const totals=dmdStonePurchaseFinancials(dmdStonePurchaseWithPending(bill));
  const values={'Bill Amount':totals.billAmount,'Invoice Total':totals.invoiceTotal,'Balance':totals.balance};
  document.querySelectorAll('.dmd-stone-purchase-bottom .readout').forEach(readout=>{
    const label=readout.querySelector('span')?.textContent,target=readout.querySelector('strong');
    if(target&&Object.hasOwn(values,label))target.textContent=money(values[label]);
  });
}

function dmdDiamondWeightCents(stones) {
  const total=stones.reduce((sum,stone)=>{
    const weight=dmdDecimal(stone.caratCent||0);
    if(String(stone.ct||'Cnt').toLowerCase()==='ct')weight.n*=100n;
    return dmdDecimalAdd(sum,weight);
  },{n:0n,d:1n});
  return dmdDecimalNumber(total);
}

