// Penyimpanan lokal, sinkronisasi ke Google Sheets (Apps Script), konversi transaksi <-> baris DATA_PAJAK, impor.
let session=null,store={records:[],dirty:[],lastSync:''},dirty=new Set(),txs=[],inaprocTxs=[],activeChannel='REGULER';
let syncing=false,again=false,syncTimer=null,syncState='idle',syncMsg='';
const isAdmin=()=>!!(session&&session.is_admin);
const labelOf=(k,n)=>(BAGIAN.find(b=>b.kode===k)||{}).nama||n||k||'';
const kodeOf=l=>(BAGIAN.find(b=>b.nama===l)||{}).kode||'';
const ownLabel=()=>session?labelOf(session.kode_bagian,session.nama_bagian):'';
const cacheKey=()=>'rpj42_cache_'+session.kode_bagian,backupKey=()=>'rpj42_autobackup_'+session.kode_bagian;
const newId=()=>(session?session.kode_bagian:'X')+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const syncPill=t=>dirty.has(t.id)?'<span class="pill pending">Menunggu</span>':'<span class="pill done">Tersinkron</span>';
function ensureBagian(k,n){if(k&&k!=='ADMIN-SETDA'&&!BAGIAN.some(b=>b.kode===k)){BAGIAN.push({kode:k,nama:n||k});fillSections()}}
function fillSections(){
 const opts=BAGIAN.map(b=>`<option>${esc(b.nama)}</option>`).join('');
 [['sectionName','<option value="">-- Pilih Bagian --</option>'],['dashboardSectionFilter','<option value="">Semua Bagian</option>'],['filterSection','<option value="">Semua Bagian</option>'],['exportSection',''],['rekonSection','<option value="">Semua Bagian</option>']].forEach(([id,first])=>{const el=$(id);if(!el)return;const v=el.value;el.innerHTML=first+opts;if(v)el.value=v});
}
function lockSection(){const s=$('sectionName');if(!session||isAdmin()){s.disabled=false;return}s.value=ownLabel();s.disabled=true;$('exportSection').value=s.value}
function rebuildViews(){const live=store.records.filter(t=>!t.deleted);txs=live.filter(t=>t.channel!=='INAPROC');inaprocTxs=live.filter(t=>t.channel==='INAPROC')}
function loadStore(){try{store=JSON.parse(localStorage.getItem(cacheKey())||'null')||{records:[],dirty:[],lastSync:''}}catch(e){store={records:[],dirty:[],lastSync:''}}dirty=new Set(store.dirty||[]);store.records.forEach(t=>ensureBagian(t.kode_bagian,t.section));
 const mk='rpj44_rekon_'+session.kode_bagian;if(!localStorage.getItem(mk)&&store.records.length){store.records.forEach(t=>{if(!t.deleted&&t.channel!=='INAPROC'){t.updated_at=new Date().toISOString();dirty.add(t.id)}});localStorage.setItem(mk,'1')}
 rebuildViews()}
function saveStore(){try{const prev=localStorage.getItem(cacheKey());if(prev)localStorage.setItem(backupKey(),JSON.stringify({app:'Rekap Pajak Sekretariat Daerah Kabupaten Mempawah',backupType:'automatic-before-save',savedAt:new Date().toISOString(),rawData:prev}));store.dirty=[...dirty];localStorage.setItem(cacheKey(),JSON.stringify(store))}catch(e){toast('Penyimpanan lokal gagal. Segera unduh backup JSON dan periksa ruang penyimpanan browser.',true)}}
function persist(){saveStore();rebuildViews();render();renderInaproc();setSync();scheduleSync()}
function saveTx(t){t.updated_at=new Date().toISOString();t.deleted=false;const i=store.records.findIndex(x=>x.id===t.id);if(i>=0)store.records[i]=t;else store.records.push(t);dirty.add(t.id);persist()}
function toRow(t){
 const c=calculate(t),inap=t.channel==='INAPROC';
 const jenis=[c.ppn>0?'PPN':'',c.pph>0?c.pphType:''].filter(Boolean).join(' + ')||'-';
 const join=(a,b)=>[a&&'PPN: '+a,b&&'PPh: '+b].filter(Boolean).join(' | ');
 const done=!inap&&(c.ppn<=0||(t.billingPpn&&t.ntpnPpn))&&(c.pph<=0||(t.billingPph&&t.ntpnPph));
 const {section,updated_at,deleted,...rest}=t;rest.rekon=rekonOf(t);
 return {id:t.id,kode_bagian:t.kode_bagian,nama_bagian:labelOf(t.kode_bagian),tanggal_transaksi:t.date||'',masa_pajak:String(t.date||'').slice(0,7),
  nomor_dokumen:(t.mechanism==='LS'?t.spmNo:t.bkuNo)||t.invoiceNo||t.sp2dNo||'',uraian_kegiatan:t.description||'',nama_rekanan:t.vendor||'',npwp_nik:FIXED_NPWP,
  jenis_pajak:jenis+(inap?' · INAPROC':''),kap_kjs:[c.ppnCharged?codeFor('PPN'):'',c.pph>0?codeFor(c.pphType):''].filter(Boolean).join(' / '),
  dpp:c.dpp,tarif_persen:c.pph>0?c.pphRate:(c.ppn>0?11:0),nominal_pajak:Math.round(c.ppn+c.pph),status_setor:inap?'INAPROC':done?'SUDAH_SETOR':'BELUM_SETOR',
  id_billing:join(t.billingPpn,t.billingPph),ntpn:join(t.ntpnPpn,t.ntpnPph),tanggal_setor:inap?'':(t.date||''),keterangan:ENV+JSON.stringify(rest),updated_at:t.updated_at,deleted:!!t.deleted};
}
function fromRow(r){
 let t=null;
 if(String(r.keterangan||'').startsWith(ENV)){try{t=JSON.parse(r.keterangan.slice(ENV.length))}catch(e){}}
 if(!t){ // baris yang diisi manual / tanpa data lengkap: dibaca seperlunya
  const j=String(r.jenis_pajak||''),n=Number(r.nominal_pajak)||0,d=Number(r.dpp)||0,po=/^PPN/i.test(j);
  const pt=/21/.test(j)?'PPh 21':/22/.test(j)?'PPh 22':/23/.test(j)?'PPh 23':/26/.test(j)?'PPh 26':/\b15\b/.test(j)?'PPh 15':/4|final/i.test(j)?'PPh Final Pasal 4 ayat (2)':'Tidak ada PPh';
  t={channel:'REGULER',mechanism:'',date:dateOnly(r.tanggal_transaksi),vendor:r.nama_rekanan,description:r.uraian_kegiatan,bkuNo:r.nomor_dokumen,receiptTotal:po?Math.round(d*1.11):d,dpp:d,
   ppn:po?n:0,ppnCollected:po?n:0,pphType:po?'Tidak ada PPh':pt,pph:po?0:n,pphRate:Number(r.tarif_persen)||0,ppnCharged:po,pphCharged:!po,manualPpn:po,ppnManualAmount:po?n:0,manualPph:!po,pphManualAmount:po?0:n,notes:String(r.keterangan||'')};
 }
 delete t.rekon;
 return Object.assign(t,{id:r.id,kode_bagian:r.kode_bagian,section:labelOf(r.kode_bagian,r.nama_bagian),updated_at:r.updated_at,deleted:!!r.deleted});
}
class ApiErr extends Error{constructor(m,auth){super(m);this.auth=auth}}
async function api(action,extra={},token){
 const c=new AbortController(),to=setTimeout(()=>c.abort(),45000);
 try{
  const res=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,...extra}),signal:c.signal});
  let d;try{d=JSON.parse(await res.text())}catch(e){throw new ApiErr('Respons server tidak valid. Pastikan Apps Script sudah di-deploy sebagai Web App dengan akses "Anyone".')}
  if(!d.ok)throw new ApiErr(/Token akses/.test(d.error||'')?'Apps Script masih versi lama yang meminta token. Perbarui kode Apps Script lalu deploy versi baru.':(d.error||'Permintaan ditolak server'));
  return d;
 }finally{clearTimeout(to)}
}
function mergeServer(rows,sent){
 const sm=new Map(sent.map(t=>[t.id,t])),srv=new Set(rows.map(r=>r.id)),local=new Map(store.records.map(t=>[t.id,t])),next=[];let rejected=0;
 rows.forEach(r=>{ensureBagian(r.kode_bagian,r.nama_bagian);const l=local.get(r.id),s=sm.get(r.id);
  if(l&&dirty.has(r.id)){
   if(s&&l.updated_at===s.updated_at){if(ts(r.updated_at)>=ts(s.updated_at)-1000){dirty.delete(r.id);next.push(fromRow(r))}else{rejected++;next.push(l)}}
   else if(ts(l.updated_at)>ts(r.updated_at))next.push(l); // diedit lagi saat sinkron
   else{dirty.delete(r.id);next.push(fromRow(r))}
  }else next.push(fromRow(r));
 });
 store.records.forEach(t=>{if(!srv.has(t.id)&&dirty.has(t.id)){next.push(t);if(sm.has(t.id))rejected++}});
 store.records=next;return rejected;
}
function scheduleSync(ms=1200){clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncNow(),ms)}
async function syncNow(manual){
 if(!session)return;if(syncing){again=true;return}clearTimeout(syncTimer);
 if(!navigator.onLine){setSync('offline');if(manual)toast('Perangkat sedang offline. Perubahan tersimpan di perangkat ini.',true);return}
 syncing=true;setSync('syncing');let rejected=0;
 try{
  const queue=store.records.filter(t=>dirty.has(t.id));
  if(!queue.length){const d=await api('pull');mergeServer(d.records,[])}
  else{for(let i=0;i<queue.length;i+=60)await api('bulk_sync',{records:queue.slice(i,i+60).map(toRow)});const d=await api('pull');rejected=mergeServer(d.records,queue)}
  store.lastSync=new Date().toISOString();saveStore();rebuildViews();render();renderInaproc();setSync('idle','');
  if(rejected)toast(rejected+' perubahan tidak diterima server (data server lebih baru atau akses ditolak). Periksa kembali data tersebut.',true);else if(manual)toast('Sinkronisasi selesai.');
 }catch(e){
  const off=!(e instanceof ApiErr);setSync(off?'offline':'error',off?'':e.message);scheduleSync(60000);
  if(manual)toast(off?'Tidak dapat terhubung ke server. Perubahan tersimpan di perangkat ini.':e.message,true);
 }finally{syncing=false;if(again){again=false;scheduleSync(500)}}
}
function setSync(state,msg){
 if(state)syncState=state;if(msg!==undefined)syncMsg=msg;
 const n=dirty.size,t=store.lastSync?new Date(store.lastSync).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}):'';
 const m={syncing:['↻ Menyinkronkan…','wait'],offline:['⚠ Offline · '+n+' menunggu','warn'],error:['⚠ Gagal sinkron'+(syncMsg?': '+syncMsg:''),'warn'],
  idle:n?['◌ '+n+' perubahan menunggu sinkronisasi','wait']:[t?'● Tersinkron · '+t:'● Belum disinkronkan','ok']};
 const [txt,cls]=m[syncState]||m.idle;
 ['syncChip','heroChip'].forEach(id=>{const el=$(id);if(el){el.textContent=txt;el.dataset.s=cls}});renderSyncPanel();
}
function renderSyncPanel(){const el=$('syncInfo');if(!el||!session)return;el.innerHTML=`<div class="taxline"><span>Server</span><b>Google Sheets · DB Rekap Pajak Setda Mempawah 2026</b></div><div class="taxline"><span>Terakhir sinkron</span><b>${store.lastSync?new Date(store.lastSync).toLocaleString('id-ID'):'Belum pernah'}</b></div><div class="taxline"><span>Menunggu sinkron</span><b>${dirty.size} transaksi</b></div>`}
function enterApp(){$('appMain').classList.remove('hidden');fillSections();showTab('dashboard');render();renderInaproc();setSync();syncNow()}
const reportImport=r=>alert('Impor selesai: '+r.n+' transaksi diproses'+(r.skip?', '+r.skip+' dilewati karena bagiannya tidak sesuai akses Anda (gunakan token Admin untuk impor lintas bagian)':'')+'.');
function importRecords(a,ia){
 let n=0,skip=0;
 [...a.map(t=>({...t,channel:'REGULER'})),...ia.map(t=>({...t,channel:'INAPROC'}))].forEach(o=>{
  const t=calculate(o),label=t.section||'Bagian Umum',k=isAdmin()?kodeOf(label):(label===ownLabel()?session.kode_bagian:'');
  if(!k){skip++;return}
  const oid=String(o.id||'');t.kode_bagian=k;t.section=labelOf(k);t.id=oid.startsWith(k+'-')?oid:k+'-'+(oid||newId());t.updated_at=new Date().toISOString();t.deleted=false;
  const i=store.records.findIndex(x=>x.id===t.id);if(i>=0)store.records[i]=t;else store.records.push(t);dirty.add(t.id);n++;
 });
 persist();return {n,skip};
}
