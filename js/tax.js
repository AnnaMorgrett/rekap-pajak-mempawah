// Logika perpajakan (PPN/PPh, kode akun) dan pembentukan baris sesuai template Excel.
function codeFor(type){return ({'PPh 21':'411121','PPh 22':'411122','PPh 23':'411124','PPh 26':'411127','PPh Final Pasal 4 ayat (2)':'411128','PPh 15':'411128','PPN':'411211'})[type]||''}
function pphLabel(type){return type==='PPh Final Pasal 4 ayat (2)'?'PPh Final Pasal 4 ayat (2)':type==='PPh 15'?'PPh Pasal 15':type==='PPh 26'?'PPh Pasal 26':type||'Jenis PPh belum dipilih'}
function pphTypes(){return ['PPh 21','PPh 22','PPh 23','PPh Final Pasal 4 ayat (2)','PPh 15','PPh 26']}
function chosenType(){return $('pphType').value||($('taxNature').value==='barang'?'PPh 22':'PPh 23')}
function calculate(t){
 const receipt=Number(t.receiptTotal??t.dpp??0);
 const type=t.pphType||((t.taxNature||'barang')==='barang'?'PPh 22':'PPh 23');
 const preDpp=receipt/1.11;
 const pph23Small=type==='PPh 23'&&preDpp<=2000000;
 const goodsSmall=type==='PPh 22'&&(t.taxNature||'barang')==='barang'&&preDpp<=2000000;
 const ppnCharged=t.ppnCharged!==undefined?!!t.ppnCharged:!t.ppnExempt;
 const pphCharged=t.pphCharged!==undefined?!!t.pphCharged:type!=='Tidak ada PPh';
 const noPpn=!ppnCharged;
 const dpp=noPpn?receipt:preDpp;
 const autoPpn=noPpn?0:dpp*.11;
 const ppn=t.manualPpn&&!noPpn?Math.max(0,Number(t.ppnManualAmount)||0):autoPpn;
 let pphRate=Number(t.pphRate)||0;
 if(type==='PPh 22')pphRate=goodsSmall?0:1.5;
 else if(type==='PPh 23')pphRate=(t.pph23Object==='modal'?15:2);
 else if(type==='Tidak ada PPh')pphRate=0;
 const autoPph=(type==='PPh 22'&&goodsSmall)||type==='Tidak ada PPh'?0:dpp*pphRate/100;
 const pph=!pphCharged?0:(t.manualPph?Math.max(0,Number(t.pphManualAmount)||0):autoPph);
 return {...t,receiptTotal:receipt,dpp,ppnRate:noPpn?0:11,ppn,ppnCollected:ppn,ppnNotCollected:0,pphType:type,pphRate,pph,ppnCharged,pphCharged,ppnThresholdExempt:noPpn,pph22ThresholdExempt:goodsSmall,ppnAccountCode:ppnCharged?codeFor('PPN'):'',taxAccountCode:codeFor(type),npwp:FIXED_NPWP,taxpayerName:FIXED_TAXPAYER,omSpan:t.omSpan||'Tidak'};
}
function validateCodes(){
 if(activeChannel==='INAPROC'&&['UP','TU'].includes($('mechanism').value))return true;
 const calc=calculate({receiptTotal:num('receiptTotal'),taxNature:$('taxNature').value,pphType:chosenType(),pph23Object:$('pph23Object').value,pphRate:Number($('pphRate').value)||0,ppnCharged:$('ppnCharged').checked,pphCharged:$('pphCharged').checked,manualPpn:$('manualPpn').checked,ppnManualAmount:num('ppnManualAmount'),manualPph:$('manualPph').checked,pphManualAmount:num('pphManualAmount')});
 const checks=[];if(calc.ppn>0)checks.push(['billingPpn','ntpnPpn','PPN']);if(calc.pph>0)checks.push(['billingPph','ntpnPph','PPh']);
 for(const [billId,ntpnId,label] of checks){
  const b=digits($(billId).value),n=String($(ntpnId).value||'').trim();
  if(b.length!==15){alert(`Kode Billing ${label} wajib diisi tepat 15 digit.`);$(billId).focus();return false}
  if(n.length!==16){alert(`NTPN ${label} wajib diisi tepat 16 karakter.`);$(ntpnId).focus();return false}
 }
 return true;
}
function toTaxRows(t){
 const calc=calculate(t),mechanism=t.mechanism||'UP';
 const ref1=mechanism==='LS'?(t.spmNo||''):(t.bkuNo||'');
 const ref2=mechanism==='LS'?(t.sp2dNo||''):'';
 const shared={b:ref1,c:calc.receiptTotal,d:ref2||ref1,e:calc.receiptTotal,f:t.spendingAccountCode||'',j:FIXED_NPWP,k:FIXED_TAXPAYER,n:t.omSpan||'Tidak',o:t.date?new Date(t.date+'T12:00:00'):null,p:'SETDA',r:t.section||'Bagian Umum'};
 const rows=[];
 if(calc.ppn>0)rows.push({g:codeFor('PPN'),h:'PPN',i:Math.round(calc.ppn),l:t.ntpnPpn||'',m:t.billingPpn||'',...shared});
 if(calc.pph>0){const exportLabel=({'PPh 21':'PPH Pasal 21','PPh 22':'PPH Pasal 22','PPh 23':'PPH Pasal 23','PPh Final Pasal 4 ayat (2)':'PPH Final Pasal 4 ayat (2)','PPh 15':'PPH Pasal 15','PPh 26':'PPH Pasal 26'})[calc.pphType]||pphLabel(calc.pphType);rows.push({g:codeFor(calc.pphType),h:exportLabel,i:Math.round(calc.pph),l:t.ntpnPph||'',m:t.billingPph||'',...shared})}
 return rows;
}

// Ringkasan baris template per transaksi; disimpan ikut di kolom keterangan agar Apps Script bisa menulis tab bulanan tanpa menghitung pajak sendiri.
function rekonOf(t){
 if(t.channel==='INAPROC'||!t.date)return null;
 return {date:t.date,rows:toTaxRows(t).map(r=>({b:r.b,c:r.c,d:r.d,e:r.e,f:r.f,g:r.g,h:r.h,i:r.i,j:r.j,k:r.k,l:r.l,m:r.m,n:r.n,p:r.p,r:r.r}))};
}
