/* Form input transaksi: pratinjau pajak, validasi, simpan, edit, hapus. */
function chosenType(){return $('pphType').value||($('taxNature').value==='barang'?'PPh 22':'PPh 23')}
function updateWarnings(){
 const checks=[['billingPpn','billingPpnWarn',15,'digit'],['billingPph','billingPphWarn',15,'digit'],['ntpnPpn','ntpnPpnWarn',16,'text'],['ntpnPph','ntpnPphWarn',16,'text']];
 checks.forEach(([id,warnId,len,kind])=>{
  const value=kind==='digit'?digits($(id).value):String($(id).value||'').trim(),el=$(warnId);
  if(!el)return;const label=kind==='digit'?'angka':'karakter';
  el.textContent=value.length===0?`Isi jika pajak terkait disetor; harus ${len} ${label}.`:value.length===len?`Valid (${len} ${label}).`:`Peringatan: ${value.length}/${len} ${label}.`;
  el.style.color=value.length===0||value.length===len?'':'#b42318';
 });
}
function setMechanismChoices(){
 const lsOption=[...$('mechanism').options].find(o=>o.value==='LS'||o.textContent.trim()==='LS');
 if(lsOption)lsOption.hidden=activeChannel==='INAPROC';
 if(activeChannel==='INAPROC'&&$('mechanism').value==='LS')$('mechanism').value='';
}
function updateCategoryOptions(preferred=''){
 const nature=$('taxNature').value;
 const options=nature==='barang'
  ? ['Belanja Barang','Belanja Modal','Lainnya']
  : nature==='jasa'
   ? ['Belanja Jasa','Honorarium','Konstruksi','Sewa','Lainnya']
   : [];
 const select=$('category');
 select.innerHTML='<option value="">-- Pilih Jenis Belanja --</option>'+options.map(v=>`<option value="${v}">${v}</option>`).join('');
 if(options.includes(preferred))select.value=preferred;
 else if(preferred)select.value='Lainnya';
}
function updateConditionalFields(){
 setMechanismChoices();
 const mech=$('mechanism').value;
 const isInaproc=activeChannel==='INAPROC';
 const isLs=mech==='LS';
 $('bkuGroup').classList.toggle('hidden',isLs&&(!isInaproc));
 $('spmGroup').classList.toggle('hidden',!isLs||isInaproc);
 $('sp2dGroup').classList.toggle('hidden',!isLs&&!isInaproc);
 $('invoiceGroup').classList.toggle('hidden',!isInaproc);
 if(isInaproc){
  $('bkuGroup').classList.remove('hidden');
  $('spmGroup').classList.add('hidden');
  $('sp2dGroup').classList.add('hidden');
  $('taxDepositSection').classList.add('hidden');
  $('date').previousElementSibling.textContent='Tanggal Transaksi *';
  ['billingPpn','ntpnPpn','billingPph','ntpnPph'].forEach(id=>$(id).value='');updateWarnings();
 }else{
  $('taxDepositSection').classList.remove('hidden');
  $('date').previousElementSibling.textContent='Tanggal Setor Pajak *';
 }
}
function updateTaxPreview(){
 const raw={receiptTotal:num('receiptTotal'),taxNature:$('taxNature').value,pphType:chosenType(),pph23Object:$('pph23Object').value,pphRate:Number($('pphRate').value)||0,
  ppnCharged:$('ppnCharged').checked,pphCharged:$('pphCharged').checked,manualPpn:$('manualPpn').checked,ppnManualAmount:num('ppnManualAmount'),manualPph:$('manualPph').checked,pphManualAmount:num('pphManualAmount')};
 const t=calculate(raw);
 $('dpp').value=rupiah(t.dpp);$('ppnRate').value=t.ppnRate;
 $('pphType').value=t.pphType;$('pphRate').value=t.pphRate;
 $('pphRate').readOnly=['PPh 22','PPh 23','Tidak ada PPh'].includes(t.pphType)||t.manualPph;
 $('ppnManualAmount').classList.toggle('hidden',!raw.manualPpn);
 $('pphManualAmount').classList.toggle('hidden',!raw.manualPph);
 $('ppnManualAmount').readOnly=!raw.ppnCharged;$('manualPpn').disabled=!raw.ppnCharged;
 $('manualPph').disabled=!raw.pphCharged;$('pphManualAmount').readOnly=!raw.pphCharged;
 $('ppnCharged').checked=raw.ppnCharged;$('pphCharged').checked=raw.pphCharged;
 $('ppnManualAmount').disabled=!raw.manualPpn||!raw.ppnCharged;$('pphManualAmount').disabled=!raw.manualPph||!raw.pphCharged;
 $('pphType').disabled=!raw.pphCharged;$('pph23Group').classList.toggle('hidden',t.pphType!=='PPh 23');
 $('ppnAccountCode').disabled=!raw.ppnCharged;$('ppnAccountCode').value=raw.ppnCharged?codeFor('PPN'):'-';
 $('pphRate').disabled=!raw.pphCharged;$('taxAccountCode').disabled=!raw.pphCharged;
 $('taxAccountCode').value=raw.pphCharged?t.taxAccountCode:'-';
 $('ppnCalculatedAmount').textContent=rupiah(t.ppn);$('pphCalculatedAmount').textContent=rupiah(t.pph);$('ppnCalculatedAmount').classList.toggle('zero',t.ppn<=0);$('pphCalculatedAmount').classList.toggle('zero',t.pph<=0);
 $('previewDpp').textContent=rupiah(t.dpp);$('previewPpn').textContent=rupiah(t.ppn);$('previewPph').textContent=rupiah(t.pph);$('previewTotal').textContent=rupiah(t.ppn+t.pph);
 $('previewPphName').textContent=t.pphType;$('previewTaxCode').textContent=t.taxAccountCode||'-';$('previewPpnCode').textContent=t.ppnCharged?codeFor('PPN'):'-';
 updateWarnings();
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
$('receiptTotal').addEventListener('input',()=>{formatAmountInput($('receiptTotal'));updateTaxPreview()});
['billingPpn','billingPph','ntpnPpn','ntpnPph'].forEach(id=>$(id).addEventListener('input',updateWarnings));
$('taxNature').addEventListener('change',()=>{updateCategoryOptions();$('pphType').value=$('taxNature').value==='barang'?'PPh 22':'PPh 23';updateTaxPreview()});
$('pphType').addEventListener('change',()=>{if(['PPh 21','PPh Final Pasal 4 ayat (2)','PPh 15','PPh 26'].includes($('pphType').value))$('pphRate').value='0';updateTaxPreview()});
$('pph23Object').addEventListener('change',updateTaxPreview);
$('pphRate').addEventListener('input',updateTaxPreview);
['manualPpn','manualPph','ppnCharged','pphCharged'].forEach(id=>$(id).addEventListener('change',updateTaxPreview));
['ppnManualAmount','pphManualAmount'].forEach(id=>$(id).addEventListener('input',()=>{formatAmountInput($(id));updateTaxPreview()}));
$('mechanism').addEventListener('change',updateConditionalFields);
function currentLocalMonth(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
function updateDateWarning(){const v=$('date').value,w=$('dateWarning');if(!v){w.textContent='Tanggal wajib dipilih.';w.style.color='var(--muted)';return false}if(v.slice(0,7)!==currentLocalMonth()){w.textContent='Peringatan: tanggal setor bukan pada bulan berjalan ('+currentLocalMonth()+'). Pastikan tanggal sudah benar.';w.style.color='var(--red)';return true}w.textContent='';return false}
function validateEntryDate(){if(activeChannel==='INAPROC'&&!['UP','TU'].includes($('mechanism').value)){alert('Transaksi INAPROC hanya untuk mekanisme UP atau TU. Untuk LS, gunakan menu Input Transaksi biasa.');$('mechanism').focus();return false}if(!$('sectionName').value||!$('date').value||!$('mechanism').value||!$('taxNature').value||!$('category').value){alert('Lengkapi Bagian, Tanggal, Mekanisme, Sifat Transaksi, dan Jenis Belanja terlebih dahulu.');return false}if(updateDateWarning()&&!confirm('Tanggal yang dipilih bukan pada bulan berjalan. Apakah kamu yakin tanggal sudah benar dan ingin melanjutkan?'))return false;return true}
$('date').addEventListener('change',updateDateWarning);
$('txForm').addEventListener('submit',e=>{
 e.preventDefault();if(!validateCodes())return;
 if(!validateEntryDate())return;
 const id=$('editId').value||String(Date.now());
 const initial={id,channel:activeChannel,section:$('sectionName').value,date:$('date').value,mechanism:$('mechanism').value,
 taxNature:$('taxNature').value,category:$('category').value,vendor:$('vendor').value.trim(),description:$('description').value.trim(),
 bkuNo:$('bkuNo').value.trim(),spmNo:$('spmNo').value.trim(),sp2dNo:$('sp2dNo').value.trim(),invoiceNo:activeChannel==='INAPROC'?$('invoiceNo').value.trim():'',invoice:activeChannel==='INAPROC'?$('invoiceNo').value.trim():'',
 spendingAccountCode:$('spendingAccountCode').value.trim(),billingPpn:digits($('billingPpn').value),ntpnPpn:$('ntpnPpn').value.trim(),billingPph:digits($('billingPph').value),ntpnPph:$('ntpnPph').value.trim(),receiptTotal:num('receiptTotal'),dpp:num('dpp'),ppnRate:11,pphType:chosenType(),pphRate:Number($('pphRate').value)||0,
 pph23Object:$('pph23Object').value,ppnCharged:$('ppnCharged').checked,pphCharged:$('pphCharged').checked,manualPpn:$('manualPpn').checked,ppnManualAmount:num('ppnManualAmount'),manualPph:$('manualPph').checked,pphManualAmount:num('pphManualAmount'),omSpan:$('omSpan').value||'Tidak',npwp:FIXED_NPWP,taxpayerName:FIXED_TAXPAYER,skpd:'SETDA',notes:$('notes').value.trim()};
 const t=calculate(initial),list=activeChannel==='INAPROC'?inaprocTxs:txs,old=list.find(x=>x.id===id);
 if(activeChannel==='INAPROC'){inaprocTxs=old?inaprocTxs.map(x=>x.id===id?t:x):[...inaprocTxs,t];localStorage.setItem(INAPROC_KEY,JSON.stringify(inaprocTxs))}
 else{txs=old?txs.map(x=>x.id===id?t:x):[...txs,t];persist()}
 const ch=activeChannel;resetForm();showTab(ch==='INAPROC'?'inaproc':'data');renderInaproc();
});
function startEntry(channel='REGULER'){
 resetForm();activeChannel=channel;setMechanismChoices();showTab('input');$('mechanism').disabled=false;$('formTitle').textContent=channel==='INAPROC'?'Tambah transaksi INAPROC':'Tambah transaksi UP/TU/LS';
 $('pphType').value='PPh 22';$('receiptTotal').value='Rp 0';$('omSpan').value='Tidak';updateConditionalFields();updateTaxPreview();
}
function resetForm(){
 $('txForm').reset();$('editId').value='';$('manualPpn').checked=false;$('manualPph').checked=false;$('ppnCharged').checked=true;$('pphCharged').checked=true;$('ppnManualAmount').value='Rp 0';$('pphManualAmount').value='Rp 0';$('date').value='';$('sectionName').value='';$('mechanism').value='';$('taxNature').value='';updateCategoryOptions();$('dateWarning').textContent='';$('pphRate').value='1.5';$('pphType').value='PPh 22';$('omSpan').value='Tidak';
 $('mechanism').disabled=false;$('sectionName').value='';$('mechanism').value='';$('taxNature').value='';updateCategoryOptions();$('dateWarning').textContent='';$('ppnAccountCode').value='411211';$('npwpFixed').value=FIXED_NPWP;$('taxpayerFixed').value=FIXED_TAXPAYER;$('skpdFixed').value='SETDA';$('dpp').value='Rp 0';$('formTitle').textContent='Tambah transaksi';$('saveBtn').textContent='Simpan transaksi';activeChannel='REGULER';
 updateConditionalFields();updateTaxPreview();
}
window.editTx=id=>{
 const channel=inaprocTxs.some(x=>x.id===id)?'INAPROC':'REGULER',t=(channel==='INAPROC'?inaprocTxs:txs).find(x=>x.id===id);if(!t)return;
 activeChannel=channel;setMechanismChoices();showTab('input');$('mechanism').disabled=false;$('editId').value=t.id;
 $('sectionName').value=t.section||'Bagian Umum';
 const fields=['date','category','vendor','description','taxNature','bkuNo','spmNo','sp2dNo','invoiceNo','spendingAccountCode','billingPpn','ntpnPpn','billingPph','ntpnPph','pph23Object','omSpan','notes'];
 fields.forEach(k=>{if($(k))$(k).value=t[k]??''});
 $('sectionName').value=t.section||'';$('mechanism').value=['UP','TU','LS'].includes(t.mechanism)?t.mechanism:'';updateCategoryOptions(t.category||'');updateDateWarning();
 // Data lama hanya memiliki satu pasangan Billing/NTPN. Tidak digandakan ke dua jenis pajak.
 const oldCalc=calculate(t);
 if(!t.billingPpn&&!t.billingPph&&t.billingCode){if(oldCalc.ppn>0&&oldCalc.pph===0)$('billingPpn').value=t.billingCode;else if(oldCalc.pph>0&&oldCalc.ppn===0)$('billingPph').value=t.billingCode}
 if(!t.ntpnPpn&&!t.ntpnPph&&t.depositNo){if(oldCalc.ppn>0&&oldCalc.pph===0)$('ntpnPpn').value=t.depositNo;else if(oldCalc.pph>0&&oldCalc.ppn===0)$('ntpnPph').value=t.depositNo}
 $('pphType').value=t.pphType||((t.taxNature||'barang')==='barang'?'PPh 22':'PPh 23');
 $('manualPpn').checked=!!t.manualPpn;$('manualPph').checked=!!t.manualPph;$('ppnCharged').checked=t.ppnCharged!==undefined?!!t.ppnCharged:!t.ppnExempt;$('pphCharged').checked=t.pphCharged!==undefined?!!t.pphCharged:(t.pphType||'PPh 22')!=='Tidak ada PPh';
 $('ppnManualAmount').value='Rp '+Number(t.ppnManualAmount||0).toLocaleString('id-ID');$('pphManualAmount').value='Rp '+Number(t.pphManualAmount||0).toLocaleString('id-ID');
 $('receiptTotal').value='Rp '+Number(t.receiptTotal??t.dpp??0).toLocaleString('id-ID');
 if(t.pphType==='PPh 21')$('pphRate').value=t.pphRate||0;
 $('formTitle').textContent='Edit transaksi'+(channel==='INAPROC'?' INAPROC':'');$('saveBtn').textContent='Simpan perubahan';updateConditionalFields();updateTaxPreview();
};
window.deleteTx=id=>{if(confirm('Hapus transaksi ini?')){if(inaprocTxs.some(t=>t.id===id)){inaprocTxs=inaprocTxs.filter(t=>t.id!==id);localStorage.setItem(INAPROC_KEY,JSON.stringify(inaprocTxs));renderInaproc()}else{txs=txs.filter(t=>t.id!==id);persist()}}};
