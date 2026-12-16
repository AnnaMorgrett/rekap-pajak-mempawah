// Tampilan "Rekon bulanan": data ditampilkan dengan susunan kolom yang sama seperti example_template.xlsx
// (sheet JANUARI–DESEMBER). Baris dibentuk oleh toTaxRows() — fungsi yang sama dipakai ekspor Excel dan tab bulanan di Google Sheets.
const REKON_BULAN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function renderRekon(){
 const body=$('rekonRows');if(!body)return;
 const mSel=$('rekonMonth'),ySel=$('rekonYear');
 if(!mSel.options.length){mSel.innerHTML=REKON_BULAN.map((n,i)=>`<option value="${String(i+1).padStart(2,'0')}">${n}</option>`).join('');mSel.value=String(new Date().getMonth()+1).padStart(2,'0')}
 const cur=String(new Date().getFullYear()),years=[...new Set(txs.map(t=>String(t.date||'').slice(0,4)).filter(Boolean).concat(cur))].sort(),keep=ySel.value||cur;
 ySel.innerHTML=years.map(y=>`<option>${y}</option>`).join('');ySel.value=years.includes(keep)?keep:cur;
 const sec=$('rekonSection')?.value||'',prefix=ySel.value+'-'+mSel.value+'-';
 const list=txs.filter(t=>String(t.date||'').startsWith(prefix)&&(!sec||(t.section||'Bagian Umum')===sec)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 let no=0,n=0,html='';const tot={};
 list.forEach(t=>toTaxRows(t).forEach((r,i)=>{
  if(i===0)no++;n++;const ntpn=String(r.l||''),first=i===0;
  html+='<tr>'+(first?`<td>${no}</td><td>${esc(r.b)}</td><td>${rupiah(r.c)}</td><td>${esc(r.d)}</td><td>${r.e==null?'':rupiah(r.e)}</td><td>${esc(r.f)}</td>`:'<td></td><td></td><td></td><td></td><td></td><td></td>')
   +`<td>${esc(r.g)}</td><td>${esc(r.h)}</td><td>${rupiah(r.i)}</td><td>${esc(r.j)}</td><td>${esc(r.k)}</td><td>${esc(ntpn)}</td><td>${esc(r.m)}</td><td>${esc(r.n)}</td><td>${esc(t.date)}</td><td>${esc(r.p)}</td><td style="${ntpn.length===16?'':'color:#a33b35;font-weight:700'}">${ntpn.length}</td><td>${first?esc(r.r):''}</td></tr>`;
  const k=r.h;tot[k]=tot[k]||{kode:r.g,n:0,v:0};tot[k].n++;tot[k].v+=Number(r.i)||0;
 }));
 body.innerHTML=html||'<tr><td colspan="18">Belum ada data pada bulan ini.</td></tr>';
 $('rekonInfo').textContent=`${REKON_BULAN[Number(mSel.value)-1]} ${ySel.value}: ${no} transaksi · ${n} baris pajak${sec?' · '+sec:''}. NTPN yang bukan 16 digit ditandai merah.`;
 $('rekonSummary').innerHTML=Object.keys(tot).map(k=>`<tr><td>${esc(k)}</td><td>${esc(tot[k].kode)}</td><td>${rupiah(tot[k].v)}</td><td>${tot[k].n}</td></tr>`).join('')||'<tr><td colspan="4">-</td></tr>';
}
