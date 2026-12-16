/* Ekspor CSV/Excel: template .xlsx dimuat dari assets/templates, library dari assets/vendor. */
function csv(a){const heads=['Tanggal','Kanal','Mekanisme','Jenis Belanja','Penyedia/Penerima','Uraian','Nomor BKU','Nomor SPM','Nomor SP2D','Nomor Invoice','Kode Akun Belanja','Kode Billing PPN','NTPN PPN','Kode Billing PPh','NTPN PPh','Nilai Belanja','DPP','PPN','Jenis PPh','Tarif PPh (%)','PPh','NPWP Rekanan/Bendahara','Nama Rekanan/Bendahara','Konfirmasi OM SPAN','Catatan'];const keys=['date','channel','mechanism','category','vendor','description','bkuNo','spmNo','sp2dNo','invoiceNo','spendingAccountCode','billingPpn','ntpnPpn','billingPph','ntpnPph','receiptTotal','dpp','ppnCollected','pphType','pphRate','pph','npwp','taxpayerName','omSpan','notes'];const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';return '\ufeff'+[heads,...a.map(t=>keys.map(k=>k==='npwp'?FIXED_NPWP:k==='taxpayerName'?FIXED_TAXPAYER:t[k]??''))].map(r=>r.map(q).join(';')).join('\r\n')}
/* Library & template Excel disimpan lokal di folder assets/ (tanpa CDN). */
const XLSX_POPULATE_SRC='assets/vendor/xlsx-populate/xlsx-populate.min.js';
const TEMPLATE_URLS={regular:'assets/templates/template-reguler.xlsx',inaproc:'assets/templates/template-inaproc.xlsx'};
function loadXlsxPopulate(){if(window.XlsxPopulate)return Promise.resolve();return new Promise((resolve,reject)=>{const sc=document.createElement('script');sc.src=XLSX_POPULATE_SRC;sc.onload=resolve;sc.onerror=()=>reject(new Error('Modul Excel lokal tidak ditemukan. Pastikan folder assets/vendor ikut ter-upload.'));document.head.appendChild(sc)})}
async function loadTemplate(url){
  let res;
  try{res=await fetch(url)}catch(e){throw new Error('Template Excel tidak dapat dimuat. Jika halaman dibuka langsung dari file (file://), jalankan lewat server lokal atau GitHub Pages.')}
  if(!res.ok)throw new Error('Template Excel tidak ditemukan: '+url);
  return new Uint8Array(await res.arrayBuffer());
}
const monthSheets=['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
function toTaxRows(t){
 const calc=calculate(t),mechanism=t.mechanism||'UP';
 const ref1=mechanism==='LS'?(t.spmNo||''):(t.bkuNo||'');
 const ref2=mechanism==='LS'?(t.sp2dNo||''):'';
 const shared={b:ref1,c:calc.receiptTotal,d:ref2,e:ref2?calc.receiptTotal:null,f:t.spendingAccountCode||'',j:FIXED_NPWP,k:FIXED_TAXPAYER,n:t.omSpan||'Tidak',o:t.date?new Date(t.date+'T12:00:00'):null,p:'SETDA',r:t.section||'Bagian Umum'};
 const rows=[];
 if(calc.ppn>0)rows.push({g:codeFor('PPN'),h:'PPN',i:Math.round(calc.ppn),l:t.ntpnPpn||'',m:t.billingPpn||'',...shared});
 if(calc.pph>0){const exportLabel=({'PPh 21':'PPH Pasal 21','PPh 22':'PPH Pasal 22','PPh 23':'PPH Pasal 23','PPh Final Pasal 4 ayat (2)':'PPH Final Pasal 4 ayat (2)','PPh 15':'PPH Pasal 15','PPh 26':'PPH Pasal 26'})[calc.pphType]||pphLabel(calc.pphType);rows.push({g:codeFor(calc.pphType),h:exportLabel,i:Math.round(calc.pph),l:t.ntpnPph||'',m:t.billingPph||'',...shared})}
 return rows;
}
async function exportExcel(){
 const button=$('exportCsv');button.disabled=true;button.textContent='Menyiapkan Excel...';
 try{
  await loadXlsxPopulate();
  const bytes=await loadTemplate(TEMPLATE_URLS.regular);
  const workbook=await XlsxPopulate.fromDataAsync(bytes);
  const byMonth=Array.from({length:12},()=>[]);
  const selectedSection=$('exportSection').value;
  const exportSource=reportRows().filter(t=>(t.section||'Bagian Umum')===selectedSection).slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  const missing=[];
  exportSource.forEach(t=>{
   const match=/^(\d{4})-(\d{2})/.exec(String(t.date||''));if(!match)return;
   const mi=Number(match[2])-1;if(mi<0||mi>11)return;
   const rows=toTaxRows(t);
   rows.forEach(r=>{
    let bill=r.h==='PPN'?(t.billingPpn||''):(t.billingPph||'');
    let ntpn=r.h==='PPN'?(t.ntpnPpn||''):(t.ntpnPph||'');
    if(rows.length===1){if(!bill&&t.billingCode)bill=t.billingCode;if(!ntpn&&t.depositNo)ntpn=t.depositNo}
    if(!bill||digits(bill).length!==15||!ntpn||String(ntpn).trim().length!==16)missing.push(`${t.date||'-'} · ${t.vendor||'-'} · ${r.h}`);
    r.m=bill;r.l=ntpn;
   });
   byMonth[mi].push(rows);
  });
  if(missing.length){alert('Ekspor dihentikan. Lengkapi Kode Billing 15 digit dan NTPN 16 karakter untuk setiap jenis pajak berikut:\n\n'+missing.slice(0,12).join('\n')+(missing.length>12?'\n...dan '+(missing.length-12)+' lainnya':''));return}
  monthSheets.forEach((name,idx)=>{
   const sheet=workbook.sheet(name);if(!sheet)throw new Error('Sheet '+name+' tidak ditemukan pada template Input Transaksi.');
   sheet.range('A3:R4268').clear();
   let rowNo=3;
   byMonth[idx].forEach(rows=>{
    rows.forEach((r,ri)=>{
     const row=rowNo++;
     if(ri===0){
      sheet.cell(`A${row}`).formula(`IF(B${row}="","",COUNTA($B$3:B${row}))`);
      sheet.cell(`B${row}`).value(r.b||null);
      sheet.cell(`C${row}`).value(r.c);
      sheet.cell(`D${row}`).value(r.b||null);
      sheet.cell(`E${row}`).value(r.c);
      sheet.cell(`F${row}`).value(r.f||null);
      sheet.cell(`R${row}`).value(r.r||null);
     }
     sheet.cell(`J${row}`).value(r.j);
     sheet.cell(`K${row}`).value(r.k);
     sheet.cell(`N${row}`).value(r.n);
     sheet.cell(`O${row}`).value(r.o);
     sheet.cell(`P${row}`).value(r.p);
     sheet.cell(`G${row}`).value(r.g||null);
     sheet.cell(`H${row}`).value(r.h);
     sheet.cell(`I${row}`).value(r.i);
     sheet.cell(`L${row}`).value(r.l);
     sheet.cell(`M${row}`).value(r.m);
     sheet.cell(`Q${row}`).formula(`LEN(L${row})`);
    });
   });
  });
  const blob=await workbook.outputAsync();download('REKAP-PAJAK-'+selectedSection.toUpperCase().replace(/[^A-Z0-9]+/g,'-')+'.xlsx',blob,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  button.textContent='Unduh Excel bagian terpilih (12 bulan)';alert('Ekspor Excel untuk '+selectedSection+' selesai menggunakan template yang sudah tertanam. Kode Billing dan NTPN transaksi reguler tetap divalidasi.');
 }catch(err){console.error(err);alert('Ekspor Excel gagal: '+(err.message||err));button.textContent='Unduh Excel bagian terpilih (12 bulan)'}finally{button.disabled=false}
}


async function exportInaprocExcel(){
 const button=$('exportInaprocExcel');
 button.disabled=true;button.textContent='Menyiapkan Excel INAPROC...';
 try{
  await loadXlsxPopulate();
  const bytes=await loadTemplate(TEMPLATE_URLS.inaproc);
  const workbook=await XlsxPopulate.fromDataAsync(bytes);
  const sheetNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const byMonth=Array.from({length:12},()=>[]);
  const selectedSection=$('inaprocSectionFilter').value;
  const exportSource=inaprocTxs
   .filter(t=>(!selectedSection||(t.section||'Bagian Umum')===selectedSection))
   .slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  exportSource.forEach(t=>{
   const match=/^\d{4}-(\d{2})/.exec(String(t.date||''));
   if(!match)return;
   const monthIndex=Number(match[1])-1;
   if(monthIndex<0||monthIndex>11)return;
   const calc=calculate(t);
   const deductions=[];
   if(calc.ppn>0)deductions.push({code:codeFor('PPN'),label:'PPN',amount:Math.round(calc.ppn)});
   if(calc.pph>0){
    const labels={'PPh 21':'PPH Pasal 21','PPh 22':'PPH Pasal 22','PPh 23':'PPH Pasal 23','PPh Final Pasal 4 ayat (2)':'PPh Pasal 4 (2)','PPh 15':'PPH Pasal 15','PPh 26':'PPH Pasal 26'};
    deductions.push({code:codeFor(calc.pphType),label:labels[calc.pphType]||pphLabel(calc.pphType),amount:Math.round(calc.pph)});
   }
   if(!deductions.length)deductions.push({code:'',label:'',amount:''});
   byMonth[monthIndex].push({transaction:t,deductions});
  });
  sheetNames.forEach((name,index)=>{
   const sheet=workbook.sheet(name);
   if(!sheet)throw new Error('Sheet '+name+' tidak ditemukan pada template INAPROC.');
   let row=3;
   byMonth[index].forEach(({transaction:t,deductions})=>{
    deductions.forEach((deduction,di)=>{
     if(row>4268)throw new Error('Kapasitas baris sheet '+name+' sudah penuh.');
     // A-E and O identify the transaction once; F-H contain each tax deduction.
     if(di===0){
      sheet.cell('A'+row).formula('IF(B'+row+'="","",COUNTA($B$3:B'+row+'))');
      sheet.cell('B'+row).value(t.bkuNo||null);
      sheet.cell('C'+row).value(Number(t.receiptTotal)||0);
      sheet.cell('D'+row).value(t.invoiceNo||t.invoice||null);
      sheet.cell('E'+row).value(t.spendingAccountCode||null);
      sheet.cell('I'+row).value(FIXED_NPWP);
      sheet.cell('J'+row).value(FIXED_TAXPAYER);
      sheet.cell('K'+row).value(t.omSpan||'Tidak');
      sheet.cell('L'+row).value(t.date?new Date(t.date+'T12:00:00'):null);
      sheet.cell('M'+row).value('SETDA');
      // N is a legacy NTPN-digit-check column in the workbook.
      // INAPROC has no NTPN, so it is intentionally left blank.
      sheet.cell('O'+row).value(t.section||'Bagian Umum');
     }
     sheet.cell('F'+row).value(deduction.code||null);
     sheet.cell('G'+row).value(deduction.label||null);
     sheet.cell('H'+row).value(deduction.amount===''?'':deduction.amount);
     row++;
    });
   });
  });
  const label=selectedSection||'SEMUA-BAGIAN';
  const blob=await workbook.outputAsync();
  download('REKAP-INAPROC-'+label.toUpperCase().replace(/[^A-Z0-9]+/g,'-')+'.xlsx',blob,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  alert('Ekspor INAPROC untuk '+label+' berhasil. Tidak ada validasi Kode Billing atau NTPN.');
 }catch(err){
  console.error(err);
  alert('Ekspor Excel INAPROC gagal: '+(err.message||err));
 }finally{
  button.disabled=false;
  button.textContent='Unduh Excel INAPROC bagian terpilih (12 bulan)';
 }
}
$('exportInaprocExcel').onclick=exportInaprocExcel;
