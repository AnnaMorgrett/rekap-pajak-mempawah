// Form input transaksi dan pratinjau hitungan pajak.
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
function updateDateWarning(){const v=$('date').value,w=$('dateWarning');if(!v){w.textContent='Tanggal wajib dipilih.';w.style.color='var(--muted)';return false}if(v.slice(0,7)!==currentLocalMonth()){w.textContent='Peringatan: tanggal setor bukan pada bulan berjalan ('+currentLocalMonth()+'). Pastikan tanggal sudah benar.';w.style.color='var(--red)';return true}w.textContent='';return false}
function validateEntryDate(){if(activeChannel==='INAPROC'&&!['UP','TU'].includes($('mechanism').value)){alert('Transaksi INAPROC hanya untuk mekanisme UP atau TU. Untuk LS, gunakan menu Input Transaksi biasa.');$('mechanism').focus();return false}if(!$('sectionName').value||!$('date').value||!$('mechanism').value||!$('taxNature').value||!$('category').value){alert('Lengkapi Bagian, Tanggal, Mekanisme, Sifat Transaksi, dan Jenis Belanja terlebih dahulu.');return false}if(updateDateWarning()&&!confirm('Tanggal yang dipilih bukan pada bulan berjalan. Apakah kamu yakin tanggal sudah benar dan ingin melanjutkan?'))return false;return true}
function startEntry(channel='REGULER'){
 resetForm();activeChannel=channel;setMechanismChoices();showTab('input');$('mechanism').disabled=false;$('formTitle').textContent=channel==='INAPROC'?'Tambah transaksi INAPROC':'Tambah transaksi UP/TU/LS';
 $('pphType').value='PPh 22';$('receiptTotal').value='Rp 0';$('omSpan').value='Tidak';updateConditionalFields();updateTaxPreview();
}
function resetForm(){
 $('txForm').reset();$('editId').value='';$('manualPpn').checked=false;$('manualPph').checked=false;$('ppnCharged').checked=true;$('pphCharged').checked=true;$('ppnManualAmount').value='Rp 0';$('pphManualAmount').value='Rp 0';$('date').value='';$('sectionName').value='';$('mechanism').value='';$('taxNature').value='';updateCategoryOptions();$('dateWarning').textContent='';$('pphRate').value='1.5';$('pphType').value='PPh 22';$('omSpan').value='Tidak';
 $('mechanism').disabled=false;$('sectionName').value='';$('mechanism').value='';$('taxNature').value='';updateCategoryOptions();$('dateWarning').textContent='';$('ppnAccountCode').value='411211';$('npwpFixed').value=FIXED_NPWP;$('taxpayerFixed').value=FIXED_TAXPAYER;$('skpdFixed').value='SETDA';$('dpp').value='Rp 0';$('formTitle').textContent='Tambah transaksi';$('saveBtn').textContent='Simpan transaksi';activeChannel='REGULER';lockSection();
 updateConditionalFields();updateTaxPreview();
}
