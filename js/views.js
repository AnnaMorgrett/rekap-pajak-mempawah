// Tampilan: dashboard, daftar transaksi, INAPROC, tab, laporan.
function renderTable(){
 const body=$('allRows');if(!body)return;
 const section=$('filterSection')?.value||'',mechanism=$('filterMechanism')?.value||'',month=$('filterMonth')?.value||'',q=($('searchText')?.value||'').toLowerCase();
 const rows=txs.filter(t=>(!section||(t.section||'Bagian Umum')===section)&&(!mechanism||t.mechanism===mechanism)&&(!month||String(t.date||'').startsWith(month))&&(!q||`${t.vendor||''} ${t.description||''}`.toLowerCase().includes(q))).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 body.innerHTML=rows.map(t=>`<tr><td>${esc(t.date)}</td><td>${esc(t.mechanism)}</td><td><b>${esc(t.vendor)}</b><br>${esc(t.description)}${isAdmin()?`<br><span class="muted">${esc(t.section)}</span>`:''}</td><td>${rupiah(t.dpp)}</td><td>${rupiah(t.ppnCollected??t.ppn)}</td><td>${esc(t.pphType)}<br>${rupiah(t.pph)}</td><td>${syncPill(t)}</td><td><button type="button" class="secondary" onclick="editTx('${esc(t.id)}')">Edit</button> <button type="button" class="danger" onclick="deleteTx('${esc(t.id)}')">Hapus</button></td></tr>`).join('')||'<tr><td colspan="8">Belum ada transaksi.</td></tr>';
 const count=$('dataCount');if(count)count.textContent=`Menampilkan ${rows.length} dari ${txs.length} transaksi${section?' · '+section:''}.`;
}
function render(){
 const selected=$('dashboardSectionFilter')?.value||'';
 const all=txs.filter(t=>!selected||(t.section||'Bagian Umum')===selected);
 const dpp=sum(all,'dpp'),ppn=sum(all,'ppnCollected'),pph=sum(all,'pph');
 if($('sDpp'))$('sDpp').textContent=rupiah(dpp);if($('sPpn'))$('sPpn').textContent=rupiah(ppn);if($('sPph'))$('sPph').textContent=rupiah(pph);
 if($('sCount'))$('sCount').textContent=all.length;
 if($('heroCount'))$('heroCount').textContent=`${all.length} transaksi`;
 const latest=all.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))[0];if($('heroLatest'))$('heroLatest').textContent=latest?`${latest.vendor||'-'} · ${latest.date||'-'}`:'Belum ada data';
 if($('dashPeriod'))$('dashPeriod').textContent=selected||(session&&!isAdmin()?ownLabel():'Semua bagian · Semua periode');
 if($('taxSummary')){
  const taxItems=[{name:'PPN',code:'411211',value:sum(all,'ppnCollected')}];
  pphTypes().forEach(type=>taxItems.push({name:pphLabel(type),code:codeFor(type)||'Perlu verifikasi akun',value:sum(all.filter(t=>(t.pphType||'')===type),'pph')}));
  $('taxSummary').innerHTML=taxItems.map(x=>`<div class="tax-summary-item"><div class="tax-name">${esc(x.name)}</div><strong>${rupiah(x.value)}</strong><div class="tax-code">Kode akun: ${esc(x.code||'-')}</div></div>`).join('');
 }
 const sectionNames=isAdmin()||!session?BAGIAN.map(b=>b.nama):[ownLabel()];
 const sectionRows=selected?sectionNames.filter(n=>n===selected):sectionNames;
 if($('sectionTaxRows'))$('sectionTaxRows').innerHTML=sectionRows.map(name=>{
  const a=txs.filter(t=>(t.section||'Bagian Umum')===name);
  const taxFor=type=>sum(a.filter(t=>t.pphType===type),'pph');
  return `<tr><td><b>${esc(name)}</b></td><td>${a.length}</td><td>${rupiah(sum(a,'ppnCollected'))}</td><td>${rupiah(taxFor('PPh 21'))}</td><td>${rupiah(taxFor('PPh 22'))}</td><td>${rupiah(taxFor('PPh 23'))}</td><td>${rupiah(taxFor('PPh Final Pasal 4 ayat (2)'))}</td><td>${rupiah(taxFor('PPh 15'))}</td><td>${rupiah(taxFor('PPh 26'))}</td><td><b>${rupiah(sum(a,'pph'))}</b></td></tr>`;
 }).join('')||'<tr><td colspan="10">Belum ada transaksi.</td></tr>';
 if($('mechanismRows'))$('mechanismRows').innerHTML=['UP','TU','LS'].map(m=>{const a=all.filter(t=>t.mechanism===m);const total=sum(a,'dpp');const pct=dpp?Math.round(total/dpp*100):0;return `<div class="mech-row"><div class="mech-tag">${m}</div><div><div class="mech-name">${m==='UP'?'Uang Persediaan':m==='TU'?'Tambah Uang':'Langsung'}</div><div class="mech-detail">${a.length} transaksi · ${pct}% dari DPP</div><div class="mech-track"><div class="mech-fill" style="width:${pct}%"></div></div></div><div class="mech-amount">${rupiah(total)}</div></div>`}).join('');
 if($('taxStatusSummary'))$('taxStatusSummary').innerHTML=`<div class="status-item"><span class="status-name">Transaksi terpilih</span><b class="status-number">${all.length}</b></div><div class="status-item"><span class="status-name">PPN tercatat</span><b class="status-number">${rupiah(ppn)}</b></div><div class="status-item"><span class="status-name">PPh tercatat</span><b class="status-number">${rupiah(pph)}</b></div>`;
 if($('monthlyChart')){const byMonth={};all.forEach(t=>{const k=String(t.date||'').slice(0,7);if(k)byMonth[k]=(byMonth[k]||0)+(Number(t.dpp)||0)});const keys=Object.keys(byMonth).sort().slice(-6),max=Math.max(1,...keys.map(k=>byMonth[k]));$('monthlyChart').innerHTML=keys.length?`<div class="chart-bars">${keys.map(k=>`<div class="chart-col"><div class="chart-stack"><div class="chart-seg" style="height:${Math.max(2,byMonth[k]/max*100)}%;background:#246b58"></div></div><div class="chart-label">${k.slice(5)}</div></div>`).join('')}</div>`:'<div class="chart-empty">Belum ada data transaksi.</div>'}
 if($('recentRows'))$('recentRows').innerHTML=all.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).slice(0,6).map(t=>`<tr><td>${esc(t.date)}</td><td>${esc(t.mechanism)}</td><td>${esc(t.vendor)}</td><td>${esc(t.description)}</td><td>${rupiah(t.dpp)}</td><td>${rupiah((Number(t.ppnCollected??t.ppn)||0)+(Number(t.pph)||0))}</td></tr>`).join('')||'<tr><td colspan="6">Belum ada data.</td></tr>';
 renderTable();
}
function showTab(tab){document.querySelectorAll('main>section').forEach(s=>s.classList.add('hidden'));$(tab).classList.remove('hidden');document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));if(tab==='data')renderTable();if(tab==='inaproc')renderInaproc();if(tab==='rekon')renderRekon()}
function renderInaproc(){const a=inaprocTxs,sumK=k=>a.reduce((n,t)=>n+(Number(t[k])||0),0);$('inaprocStats').innerHTML=`<div class="stat"><small>Transaksi INAPROC</small><strong>${a.length}</strong></div><div class="stat"><small>Nilai kuitansi</small><strong>${rupiah(sumK('receiptTotal'))}</strong></div><div class="stat"><small>DPP</small><strong>${rupiah(sumK('dpp'))}</strong></div><div class="stat"><small>PPh</small><strong>${rupiah(sumK('pph'))}</strong></div>`;$('inaprocRows').innerHTML=a.slice().sort((x,y)=>String(y.date||'').localeCompare(String(x.date||''))).map(t=>`<tr><td>${esc(t.date)}</td><td><b>${esc(t.vendor)}</b><br>${esc(t.description)}</td><td>${esc(t.spmNo||t.bkuNo||'-')}<br>${esc(t.sp2dNo||'-')}</td><td>${esc(t.invoiceNo||'-')}</td><td>${rupiah(t.receiptTotal)}</td><td>${rupiah(t.dpp)}</td><td>${rupiah(t.ppnCollected||0)}</td><td>${esc(t.pphType)} ${rupiah(t.pph)}</td><td><button class="secondary" onclick="editTx('${esc(t.id)}')">Edit</button> <button class="danger" onclick="deleteTx('${esc(t.id)}')">Hapus</button></td></tr>`).join('')||'<tr><td colspan="9">Belum ada transaksi INAPROC.</td></tr>'}
function reportRows(){return txs.filter(t=>(!$('fromDate').value||t.date>=$('fromDate').value)&&(!$('toDate').value||t.date<=$('toDate').value)&&(!$('reportMechanism').value||t.mechanism===$('reportMechanism').value))}
