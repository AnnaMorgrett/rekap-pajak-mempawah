// Konfigurasi: alamat Apps Script, versi, daftar bagian, identitas pembayar pajak.
const API_URL="https://script.google.com/macros/s/AKfycbzNUHH_Sw4rWE76Pl0fIZfDOaWgJKfDPwQHJTM8y0iTUY_Q0DK8lkzkb5fhhtGuTUU6/exec";
const APP_VERSION='4.4.0',ENV='RPJ4|',SESSION_KEY='rpj42_session';
const FIXED_NPWP='0001227370704000';
const FIXED_TAXPAYER='SEKRETARIAT DAERAH KAB MEMPAWAH';
const BAGIAN=[
 {kode:'BAG-UMUM',nama:'Bagian Umum'},{kode:'BAG-HUKUM',nama:'Bagian Hukum'},
 {kode:'BAG-EKBANG',nama:'Bagian Perekonomian dan Sumber Daya Alam'},{kode:'BAG-PROKOPIM',nama:'Bagian Prokopim'},
 {kode:'BAG-ADMBANG',nama:'Bagian Administrasi Pembangunan'},{kode:'BAG-PBJ',nama:'Bagian PPBJ'},
 {kode:'BAG-KESRA',nama:'Bagian Kesra'},{kode:'BAG-PEM',nama:'Bagian Pemerintahan'},{kode:'BAG-ORG',nama:'Bagian Organisasi'}];
const monthSheets=['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
