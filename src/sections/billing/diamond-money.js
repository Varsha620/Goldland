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

