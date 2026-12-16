// Pemasangan event dan inisialisasi aplikasi (dimuat paling akhir).
$('receiptTotal').addEventListener('input',()=>{formatAmountInput($('receiptTotal'));updateTaxPreview()});
['billingPpn','billingPph','ntpnPpn','ntpnPph'].forEach(id=>$(id).addEventListener('input',updateWarnings));
$('taxNature').addEventListener('change',()=>{updateCategoryOptions();$('pphType').value=$('taxNature').value==='barang'?'PPh 22':'PPh 23';updateTaxPreview()});
$('pphType').addEventListener('change',()=>{if(['PPh 21','PPh Final Pasal 4 ayat (2)','PPh 15','PPh 26'].includes($('pphType').value))$('pphRate').value='0';updateTaxPreview()});
$('pph23Object').addEventListener('change',updateTaxPreview);
$('pphRate').addEventListener('input',updateTaxPreview);
['manualPpn','manualPph','ppnCharged','pphCharged'].forEach(id=>$(id).addEventListener('change',updateTaxPreview));
['ppnManualAmount','pphManualAmount'].forEach(id=>$(id).addEventListener('input',()=>{formatAmountInput($(id));updateTaxPreview()}));
$('mechanism').addEventListener('change',updateConditionalFields);
$('date').addEventListener('change',updateDateWarning);
$('txForm').addEventListener('submit',e=>{
 e.preventDefault();if(!validateCodes())return;
 if(!validateEntryDate())return;
 const id=$('editId').value||newId();
 const initial={id,channel:activeChannel,section:$('sectionName').value,date:$('date').value,mechanism:$('mechanism').value,
 taxNature:$('taxNature').value,category:$('category').value,vendor:$('vendor').value.trim(),description:$('description').value.trim(),
 bkuNo:$('bkuNo').value.trim(),spmNo:$('spmNo').value.trim(),sp2dNo:$('sp2dNo').value.trim(),invoiceNo:activeChannel==='INAPROC'?$('invoiceNo').value.trim():'',invoice:activeChannel==='INAPROC'?$('invoiceNo').value.trim():'',
 spendingAccountCode:$('spendingAccountCode').value.trim(),billingPpn:digits($('billingPpn').value),ntpnPpn:$('ntpnPpn').value.trim(),billingPph:digits($('billingPph').value),ntpnPph:$('ntpnPph').value.trim(),receiptTotal:num('receiptTotal'),dpp:num('dpp'),ppnRate:11,pphType:chosenType(),pphRate:Number($('pphRate').value)||0,
 pph23Object:$('pph23Object').value,ppnCharged:$('ppnCharged').checked,pphCharged:$('pphCharged').checked,manualPpn:$('manualPpn').checked,ppnManualAmount:num('ppnManualAmount'),manualPph:$('manualPph').checked,pphManualAmount:num('pphManualAmount'),omSpan:$('omSpan').value||'Tidak',npwp:FIXED_NPWP,taxpayerName:FIXED_TAXPAYER,skpd:'SETDA',notes:$('notes').value.trim()};
 const t=calculate(initial);t.kode_bagian=isAdmin()?kodeOf($('sectionName').value):session.kode_bagian;
 if(!t.kode_bagian){alert('Bagian tidak dikenali. Pilih bagian dari daftar.');return}
 saveTx(t);const ch=activeChannel;resetForm();showTab(ch==='INAPROC'?'inaproc':'data');
});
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
window.deleteTx=id=>{if(!confirm('Hapus transaksi ini? Data ditandai terhapus di Google Sheets.'))return;const t=store.records.find(x=>x.id===id);if(!t)return;t.deleted=true;t.updated_at=new Date().toISOString();dirty.add(id);persist()};
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
$('resetBtn').onclick=resetForm;
$('dashboardSectionFilter').addEventListener('change',render);
['filterSection','filterMechanism','filterMonth','searchText'].forEach(id=>$(id).addEventListener('input',renderTable));
$('addInaproc').onclick=()=>startEntry('INAPROC');
$('runReport').onclick=()=>{let a=reportRows();let html=`<div class="stats"><div class="stat"><small>Transaksi</small><strong>${a.length}</strong></div><div class="stat"><small>DPP</small><strong>${rupiah(sum(a,'dpp'))}</strong></div><div class="stat"><small>PPN</small><strong>${rupiah(sum(a,'ppnCollected'))}</strong></div><div class="stat"><small>PPh</small><strong>${rupiah(sum(a,'pph'))}</strong></div></div><h3>Rincian per mekanisme</h3><div class="tablewrap"><table><tr><th>Mekanisme</th><th>Jumlah</th><th>DPP</th><th>PPN</th><th>PPh</th></tr>${['UP','TU','LS'].map(m=>{let x=a.filter(t=>t.mechanism===m);return `<tr><td>${m}</td><td>${x.length}</td><td>${rupiah(sum(x,'dpp'))}</td><td>${rupiah(sum(x,'ppnCollected'))}</td><td>${rupiah(sum(x,'pph'))}</td></tr>`}).join('')}</table></div><h3 style="margin-top:16px">Rincian per jenis PPh</h3><div class="tablewrap"><table><tr><th>Jenis</th><th>Nilai PPh</th></tr>${pphTypes().map(k=>`<tr><td>${pphLabel(k)}</td><td>${rupiah(sum(a.filter(t=>t.pphType===k),'pph'))}</td></tr>`).join('')}</table></div>`;$('reportResult').innerHTML=html};
$('exportCsv').onclick=exportExcel;
$('exportInaproc').onclick=()=>download('rekap-inaproc.csv',csv(inaprocTxs),'text/csv;charset=utf-8');
$('backupJson').onclick=()=>download('backup-rekap-pajak-'+session.kode_bagian+'.json',JSON.stringify({app:'Rekap Pajak Sekretariat Daerah Kabupaten Mempawah',version:APP_VERSION,exportedAt:new Date().toISOString(),kode_bagian:session.kode_bagian,transactions:txs,inaprocTransactions:inaprocTxs},null,2),'application/json');
$('backupCsv').onclick=()=>download('transaksi-pajak-pemda.csv',csv(txs),'text/csv;charset=utf-8');
$('downloadAutoBackup').onclick=()=>{const raw=localStorage.getItem(backupKey());if(!raw)return alert('Belum ada backup otomatis di browser ini.');download('backup-otomatis-rekap-pajak-pemda.json',raw,'application/json')};
$('restoreAutoBackup').onclick=()=>{const raw=localStorage.getItem(backupKey());if(!raw)return alert('Belum ada backup otomatis di browser ini.');try{const d=JSON.parse(JSON.parse(raw).rawData),r=(d.records||[]).filter(t=>!t.deleted);if(confirm('Pulihkan '+r.length+' transaksi dari backup otomatis? Data digabungkan dan disinkronkan ke Google Sheets.'))reportImport(importRecords(r.filter(t=>t.channel!=='INAPROC'),r.filter(t=>t.channel==='INAPROC')))}catch(e){alert('Backup otomatis tidak dapat dibaca. Gunakan backup JSON manual jika tersedia.')}};
$('restoreBtn').onclick=async()=>{const f=$('restoreFile').files[0];if(!f)return alert('Pilih file backup JSON terlebih dahulu.');try{const j=JSON.parse(await f.text()),a=Array.isArray(j)?j:j.transactions,ia=Array.isArray(j.inaprocTransactions)?j.inaprocTransactions:[];if(!Array.isArray(a))throw Error();if(confirm('Impor '+a.length+' transaksi reguler dan '+ia.length+' transaksi INAPROC? Data digabungkan dengan data yang ada lalu disinkronkan ke Google Sheets.'))reportImport(importRecords(a,ia))}catch(e){alert('File backup tidak valid.')}};
$('importLegacy').onclick=()=>{try{const a=JSON.parse(localStorage.getItem('rekap_pajak_pemda_v1')||'[]'),ia=JSON.parse(localStorage.getItem('rekap_pajak_pemda_inaproc_v1')||'[]');if(!a.length&&!ia.length)return alert('Tidak ada data versi lama di browser ini. Jika data ada di perangkat atau alamat lain, unduh backup JSON dari sana lalu impor di sini.');if(confirm('Ditemukan '+a.length+' transaksi reguler dan '+ia.length+' transaksi INAPROC dari versi lama di browser ini. Impor dan sinkronkan ke Google Sheets?'))reportImport(importRecords(a,ia))}catch(e){alert('Data versi lama tidak dapat dibaca.')}};
$('clearAll').onclick=()=>{if(dirty.size)return alert('Ada '+dirty.size+' perubahan yang belum tersinkron. Sinkronkan terlebih dahulu agar tidak hilang.');if(confirm('Hapus cache lokal di perangkat ini dan ambil ulang seluruh data dari Google Sheets? Data di Google Sheets tidak dihapus.')){store={records:[],dirty:[],lastSync:''};saveStore();rebuildViews();render();renderInaproc();syncNow(true)}};
$('syncNowBtn').onclick=$('btnSync').onclick=()=>syncNow(true);
window.addEventListener('online',()=>syncNow());
window.addEventListener('offline',()=>setSync('offline'));
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session&&Date.now()-ts(store.lastSync)>60000)syncNow()});
setInterval(()=>{if(session&&!document.hidden)syncNow()},180000);
$('date').value='';
$('mechanism').value='';
$('taxNature').value='';
updateCategoryOptions();
$('pph23Group').classList.add('hidden');
$('omSpan').value='Tidak';
updateConditionalFields();
updateTaxPreview();
session={kode_bagian:'ADMIN-SETDA',nama_bagian:'Setda',is_admin:true};
loadStore();
enterApp();
['rekonMonth','rekonYear','rekonSection'].forEach(id=>$(id).addEventListener('input',renderRekon));
