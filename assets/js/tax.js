/* Logika pajak: kode akun, label PPh, perhitungan DPP/PPN/PPh (tanpa akses DOM). */
function codeFor(type){return ({'PPh 21':'411121','PPh 22':'411122','PPh 23':'411124','PPh 26':'411127','PPh Final Pasal 4 ayat (2)':'411128','PPh 15':'411128','PPN':'411211'})[type]||''}
function pphLabel(type){return type==='PPh Final Pasal 4 ayat (2)'?'PPh Final Pasal 4 ayat (2)':type==='PPh 15'?'PPh Pasal 15':type==='PPh 26'?'PPh Pasal 26':type||'Jenis PPh belum dipilih'}
function pphTypes(){return ['PPh 21','PPh 22','PPh 23','PPh Final Pasal 4 ayat (2)','PPh 15','PPh 26']}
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
