// Ekspor CSV dan Excel (mengisi template .xlsx).
function csv(a){const heads=['Tanggal','Kanal','Mekanisme','Jenis Belanja','Penyedia/Penerima','Uraian','Nomor BKU','Nomor SPM','Nomor SP2D','Nomor Invoice','Kode Akun Belanja','Kode Billing PPN','NTPN PPN','Kode Billing PPh','NTPN PPh','Nilai Belanja','DPP','PPN','Jenis PPh','Tarif PPh (%)','PPh','NPWP Rekanan/Bendahara','Nama Rekanan/Bendahara','Konfirmasi OM SPAN','Catatan'];const keys=['date','channel','mechanism','category','vendor','description','bkuNo','spmNo','sp2dNo','invoiceNo','spendingAccountCode','billingPpn','ntpnPpn','billingPph','ntpnPph','receiptTotal','dpp','ppnCollected','pphType','pphRate','pph','npwp','taxpayerName','omSpan','notes'];const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';return '\ufeff'+[heads,...a.map(t=>keys.map(k=>k==='npwp'?FIXED_NPWP:k==='taxpayerName'?FIXED_TAXPAYER:t[k]??''))].map(r=>r.map(q).join(';')).join('\r\n')}
function loadXlsxPopulate(){if(window.XlsxPopulate)return Promise.resolve();return new Promise((resolve,reject)=>{const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/xlsx-populate@1.21.0/browser/xlsx-populate.js';sc.onload=resolve;sc.onerror=()=>reject(new Error('Tidak dapat memuat modul Excel. Pastikan internet aktif saat ekspor.'));document.head.appendChild(sc)})}
async function exportExcel(){
 const templateFile=$('templateFile').files[0];
 if(!templateFile){alert('Pilih file template Excel (.xlsx) terlebih dahulu.');return}
 const button=$('exportCsv');button.disabled=true;button.textContent='Menyiapkan Excel...';
 try{
  await loadXlsxPopulate();
  const workbook=await XlsxPopulate.fromDataAsync(templateFile);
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
   const sheet=workbook.sheet(name);sheet.range('A3:R4268').clear();
   let rowNo=3;
   byMonth[idx].forEach(rows=>{
    rows.forEach((r,ri)=>{
     const row=rowNo++;
     // Data transaksi umum ditulis satu kali di baris pertama; baris kedua hanya data pajak/setoran yang berbeda.
     // Nomor urut dan data transaksi utama hanya pada baris pajak pertama.
     if(ri===0){
      sheet.cell(`A${row}`).formula(`IF(B${row}="","",COUNTA($B$3:B${row}))`);
      sheet.cell(`B${row}`).value(r.b||null);
      sheet.cell(`C${row}`).value(r.c);
      sheet.cell(`D${row}`).value(r.d||null);
      sheet.cell(`E${row}`).value(r.e);
      sheet.cell(`F${row}`).value(r.f||null);
      sheet.cell(`R${row}`).value(r.r||null);
     }
     // Identitas rekanan, konfirmasi OM SPAN, tanggal setor, dan SKPD
     // diulang pada setiap baris pajak. Kolom B-F hanya pada baris pertama.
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
  button.textContent='Unduh Excel bagian terpilih (12 bulan)';alert('Ekspor Excel untuk '+selectedSection+' selesai. Kolom A-F hanya diisi pada baris pajak pertama; kolom identitas rekanan, konfirmasi OM SPAN, tanggal setor, dan SKPD diisi pada setiap baris pajak sesuai template.');
 }catch(err){console.error(err);alert('Ekspor Excel gagal: '+(err.message||err));button.textContent='Unduh Excel bagian terpilih (12 bulan)'}finally{button.disabled=false}
}
