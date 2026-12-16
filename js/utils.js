// Fungsi bantu umum (DOM, format rupiah, toast, unduh file).
const $=id=>document.getElementById(id);
const rupiah=n=>'Rp '+Number(n||0).toLocaleString('id-ID',{maximumFractionDigits:0});
const digits=v=>String(v??'').replace(/\D/g,'');
const num=id=>Math.max(0,Number(digits($(id)?.value))||0);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=(arr,key)=>arr.reduce((n,t)=>n+(Number(t[key])||0),0);
const ts=s=>{const n=Date.parse(s);return isNaN(n)?0:n};
function toast(m,err){const el=$('toast');el.textContent=m;el.className='toast show'+(err?' err':'');clearTimeout(toast.t);toast.t=setTimeout(()=>el.className='toast',err?7000:3000)}
const dateOnly=v=>{v=String(v||'');if(v.includes('T')){const d=new Date(v);if(!isNaN(d))return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}return v.slice(0,10)};
function formatAmountInput(el){const d=digits(el.value);el.value=d?'Rp '+Number(d).toLocaleString('id-ID'):'Rp 0'}
function currentLocalMonth(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
function download(name,content,type){const blob=content instanceof Blob?content:new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},1500)}
