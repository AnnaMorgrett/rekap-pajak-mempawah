/**
 * ============================================================================
 * REKAP PAJAK SETDA KABUPATEN MEMPAWAH - BACKEND GOOGLE APPS SCRIPT (v4.2.0 Opsi A)
 * ============================================================================
 * Arsitektur Opsi A:
 * - Isolasi data per Bagian (9 Bagian Setda Mempawah + 1 Role Admin/Inspektorat)
 * - Validasi Token per Bagian pada setiap request (ping, pull, upsert, bulk_sync)
 * - Concurrency Lock (LockService) mencegah tabrakan penulisan multi-user
 * - Soft-delete (flag deleted=true) agar sinkronisasi offline-first konsisten
 * - Audit Trail otomatis pada sheet AUDIT_LOG
 * ============================================================================
 */

const SHEET_DATA = 'DATA_PAJAK';
const SHEET_TOKENS = 'TOKENS_BAGIAN';
const SHEET_AUDIT = 'AUDIT_LOG';

// false = TANPA TOKEN: semua request diterima dan diperlakukan sebagai Admin lintas bagian (dipakai index.html v4.3.0).
// true  = wajib token per bagian seperti v4.2.0 (hanya cocok dengan index.html versi login token).
const REQUIRE_TOKEN = false;
// Kosongkan jika script dibuat lewat Extensions > Apps Script dari spreadsheet. Isi ID spreadsheet
// (bagian panjang di URL .../d/<ID>/edit) jika project ini berdiri sendiri (tidak terikat ke spreadsheet).
const SPREADSHEET_ID = '';

function getSS_() { return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }
function toIso_(v) { return v instanceof Date ? v.toISOString() : String(v == null ? '' : v).trim(); }
function ts_(s) { const n = Date.parse(s); return isNaN(n) ? 0 : n; }
// Cegah teks yang diawali = + - @ dibaca Sheets sebagai rumus (endpoint terbuka bisa dikirimi teks apa saja).
function safe_(v) { const s = String(v == null ? '' : v); return /^[=+\-@]/.test(s) ? "'" + s : s; }

const DATA_HEADERS = [
  'id',
  'kode_bagian',
  'nama_bagian',
  'tanggal_transaksi',
  'masa_pajak',
  'nomor_dokumen',
  'uraian_kegiatan',
  'nama_rekanan',
  'npwp_nik',
  'jenis_pajak',
  'kap_kjs',
  'dpp',
  'tarif_persen',
  'nominal_pajak',
  'status_setor',
  'id_billing',
  'ntpn',
  'tanggal_setor',
  'keterangan',
  'updated_at',
  'deleted'
];

const BAGIAN_DEFAULTS = [
  { kode: 'BAG-TUP', nama: 'Bagian Tata Usaha Pimpinan, Staf Ahli dan Kepegawaian', token: 'MPW-TUP-2026-8491' },
  { kode: 'BAG-UMUM', nama: 'Bagian Umum', token: 'MPW-UMUM-2026-3724' },
  { kode: 'BAG-PROKOPIM', nama: 'Bagian Protokol dan Komunikasi Pimpinan', token: 'MPW-PROKOPIM-2026-5108' },
  { kode: 'BAG-PEM', nama: 'Bagian Pemerintahan', token: 'MPW-PEM-2026-6293' },
  { kode: 'BAG-KESRA', nama: 'Bagian Kesejahteraan Rakyat', token: 'MPW-KESRA-2026-1947' },
  { kode: 'BAG-HUKUM', nama: 'Bagian Hukum', token: 'MPW-HUKUM-2026-7352' },
  { kode: 'BAG-EKBANG', nama: 'Bagian Perekonomian dan Pembangunan', token: 'MPW-EKBANG-2026-4816' },
  { kode: 'BAG-PBJ', nama: 'Bagian Pengadaan Barang dan Jasa', token: 'MPW-PBJ-2026-9035' },
  { kode: 'BAG-ORG', nama: 'Bagian Organisasi', token: 'MPW-ORG-2026-2670' },
  { kode: 'ADMIN-SETDA', nama: 'Admin / Bendahara Pengeluaran Setda (Lintas Bagian)', token: 'MPW-ADMIN-2026-9900' }
];

/**
 * Jalankan fungsi ini SEKALI secara manual dari editor Apps Script
 * untuk menyiapkan struktur sheet dan token default 9 Bagian Setda Mempawah.
 */
function setupDatabase() {
  const ss = getSS_();

  // 1. Setup DATA_PAJAK
  let dataSheet = ss.getSheetByName(SHEET_DATA);
  if (!dataSheet) {
    const firstSheet = ss.getSheets()[0];
    if (firstSheet && firstSheet.getName() === 'Sheet1' && firstSheet.getLastRow() === 0) {
      firstSheet.setName(SHEET_DATA);
      dataSheet = firstSheet;
    } else {
      dataSheet = ss.insertSheet(SHEET_DATA);
    }
  }
  if (dataSheet.getLastRow() === 0) {
    dataSheet.appendRow(DATA_HEADERS);
    const headerRange = dataSheet.getRange(1, 1, 1, DATA_HEADERS.length);
    headerRange.setFontWeight('bold').setBackground('#0f2942').setFontColor('#ffffff');
    dataSheet.setFrozenRows(1);
    // Format kolom teks agar NPWP, ID Billing, NTPN tidak kehilangan nol di depan
    dataSheet.getRange('I:I').setNumberFormat('@');
    dataSheet.getRange('P:Q').setNumberFormat('@');
    dataSheet.getRange('L:L').setNumberFormat('#,##0');
    dataSheet.getRange('N:N').setNumberFormat('#,##0');
  }

  // 2. Setup TOKENS_BAGIAN
  let tokenSheet = ss.getSheetByName(SHEET_TOKENS);
  if (!tokenSheet) {
    tokenSheet = ss.insertSheet(SHEET_TOKENS);
  }
  if (tokenSheet.getLastRow() === 0) {
    tokenSheet.appendRow(['kode_bagian', 'nama_bagian', 'token_akses', 'aktif']);
    const tHeader = tokenSheet.getRange(1, 1, 1, 4);
    tHeader.setFontWeight('bold').setBackground('#1e4976').setFontColor('#ffffff');
    tokenSheet.setFrozenRows(1);
    BAGIAN_DEFAULTS.forEach(function(b) {
      tokenSheet.appendRow([b.kode, b.nama, b.token, 'YA']);
    });
  }

  // 3. Setup AUDIT_LOG
  let auditSheet = ss.getSheetByName(SHEET_AUDIT);
  if (!auditSheet) {
    auditSheet = ss.insertSheet(SHEET_AUDIT);
  }
  if (auditSheet.getLastRow() === 0) {
    auditSheet.appendRow(['timestamp_wib', 'kode_bagian', 'aksi', 'jumlah_record', 'status', 'detail']);
    const aHeader = auditSheet.getRange(1, 1, 1, 6);
    aHeader.setFontWeight('bold').setBackground('#334155').setFontColor('#ffffff');
    auditSheet.setFrozenRows(1);
  }

  return 'Setup DB Rekap Pajak Setda Mempawah 2026 selesai.';
}

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  return handleRequest_(params);
}

function doPost(e) {
  let payload = {};
  try {
    if (e && e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Payload JSON tidak valid: ' + err.message });
  }
  return handleRequest_(payload);
}

function handleRequest_(req) {
  const action = String(req.action || 'ping').trim();
  const token = String(req.token || '').trim();
  const requestedBagian = String(req.kode_bagian || '').trim();

  if (REQUIRE_TOKEN && !token) {
    return jsonResponse_({ ok: false, error: 'Token akses wajib disertakan.' });
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (e) {
    return jsonResponse_({ ok: false, error: 'Server sedang sibuk memproses sinkronisasi lain. Coba lagi beberapa detik.' });
  }

  try {
    ensureInitialized_();
    const auth = REQUIRE_TOKEN ? authenticateToken_(token) : { kode_bagian: 'ADMIN-SETDA', nama_bagian: 'Setda (tanpa token)' };
    if (!auth) {
      logAudit_(requestedBagian || 'UNKNOWN', action, 0, 'DITOLAK', 'Token tidak valid atau nonaktif');
      return jsonResponse_({ ok: false, error: 'Token akses tidak valid atau dinonaktifkan.' });
    }

    const isAdmin = (auth.kode_bagian === 'ADMIN-SETDA');
    if (!isAdmin && requestedBagian && requestedBagian !== auth.kode_bagian) {
      logAudit_(auth.kode_bagian, action, 0, 'DITOLAK', 'Mencoba akses bagian lain: ' + requestedBagian);
      return jsonResponse_({
        ok: false,
        error: 'Akses ditolak: Token Anda hanya berlaku untuk ' + auth.nama_bagian + ' (' + auth.kode_bagian + ').'
      });
    }

    const effectiveBagian = isAdmin ? (requestedBagian || 'ALL') : auth.kode_bagian;

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        version: '4.3.0-' + (REQUIRE_TOKEN ? 'token' : 'tanpa-token'),
        kode_bagian: auth.kode_bagian,
        nama_bagian: auth.nama_bagian,
        is_admin: isAdmin,
        server_time: new Date().toISOString()
      });
    }

    if (action === 'pull') {
      const records = readRecords_(effectiveBagian);
      logAudit_(auth.kode_bagian, 'pull', records.length, 'SUKSES', 'Filter: ' + effectiveBagian);
      return jsonResponse_({
        ok: true,
        kode_bagian: auth.kode_bagian,
        nama_bagian: auth.nama_bagian,
        records: records,
        server_time: new Date().toISOString()
      });
    }

    if (action === 'upsert') {
      const item = req.record;
      if (!item || !item.id) {
        return jsonResponse_({ ok: false, error: 'Objek record dengan id wajib disertakan.' });
      }
      const stats = upsertRecords_([item], auth);
      const latest = readRecords_(effectiveBagian);
      logAudit_(auth.kode_bagian, 'upsert', 1, 'SUKSES', 'ID: ' + item.id);
      return jsonResponse_({
        ok: true,
        stats: stats,
        records: latest,
        server_time: new Date().toISOString()
      });
    }

    if (action === 'bulk_sync') {
      const incoming = Array.isArray(req.records) ? req.records : [];
      const stats = upsertRecords_(incoming, auth);
      const latest = readRecords_(effectiveBagian);
      logAudit_(
        auth.kode_bagian,
        'bulk_sync',
        incoming.length,
        'SUKSES',
        'Inserted: ' + stats.inserted + ', Updated: ' + stats.updated + ', Skipped: ' + stats.skipped
      );
      return jsonResponse_({
        ok: true,
        stats: stats,
        records: latest,
        server_time: new Date().toISOString()
      });
    }

    return jsonResponse_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Kesalahan server: ' + err.message });
  } finally {
    lock.releaseLock();
  }
}

function ensureInitialized_() {
  const ss = getSS_();
  if (!ss.getSheetByName(SHEET_DATA) || !ss.getSheetByName(SHEET_TOKENS)) {
    setupDatabase();
  }
}

function authenticateToken_(token) {
  const ss = getSS_();
  const sheet = ss.getSheetByName(SHEET_TOKENS);
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const kode = String(rows[i][0] || '').trim();
    const nama = String(rows[i][1] || '').trim();
    const rowToken = String(rows[i][2] || '').trim();
    const aktif = String(rows[i][3] || '').trim().toUpperCase();
    if (rowToken === token && aktif === 'YA') {
      return { kode_bagian: kode, nama_bagian: nama };
    }
  }
  return null;
}

function readRecords_(filterBagian) {
  const ss = getSS_();
  const sheet = ss.getSheetByName(SHEET_DATA);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, DATA_HEADERS.length).getValues();
  const results = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const rowBagian = String(row[1] || '').trim();
    if (filterBagian !== 'ALL' && rowBagian !== filterBagian) {
      continue;
    }
    const obj = {};
    for (let c = 0; c < DATA_HEADERS.length; c++) {
      const key = DATA_HEADERS[c];
      let val = row[c];
      if (key === 'dpp' || key === 'tarif_persen' || key === 'nominal_pajak') {
        val = Number(val) || 0;
      } else if (key === 'deleted') {
        val = (val === true || String(val).toUpperCase() === 'TRUE');
      } else if (val instanceof Date) {
        val = val.toISOString();
      } else {
        val = String(val == null ? '' : val);
      }
      obj[key] = val;
    }
    results.push(obj);
  }
  return results;
}

function upsertRecords_(items, auth) {
  const ss = getSS_();
  const sheet = ss.getSheetByName(SHEET_DATA);
  const lastRow = sheet.getLastRow();
  const isAdmin = (auth.kode_bagian === 'ADMIN-SETDA');

  const existingMap = {};
  let existingValues = [];
  if (lastRow > 1) {
    existingValues = sheet.getRange(2, 1, lastRow - 1, DATA_HEADERS.length).getValues();
    for (let i = 0; i < existingValues.length; i++) {
      const id = String(existingValues[i][0] || '').trim();
      if (id) {
        existingMap[id] = {
          rowIndex: i + 2,
          kode_bagian: String(existingValues[i][1] || '').trim(),
          updated_at: toIso_(existingValues[i][19])
        };
      }
    }
  }

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const rowsToAppend = [];

  items.forEach(function(item) {
    if (!item || !item.id) {
      skipped++;
      return;
    }
    const id = String(item.id).trim();
    const targetBagian = isAdmin
      ? safe_(item.kode_bagian || auth.kode_bagian).trim()
      : auth.kode_bagian;
    const targetNamaBagian = isAdmin
      ? safe_(item.nama_bagian || getNamaBagian_(targetBagian)).trim()
      : auth.nama_bagian;

    const incomingUpdated = String(item.updated_at || new Date().toISOString()).trim();
    const rowArray = [
      id,
      targetBagian,
      targetNamaBagian,
      safe_(item.tanggal_transaksi),
      safe_(item.masa_pajak),
      safe_(item.nomor_dokumen),
      safe_(item.uraian_kegiatan),
      safe_(item.nama_rekanan),
      safe_(item.npwp_nik),
      safe_(item.jenis_pajak),
      safe_(item.kap_kjs),
      Number(item.dpp) || 0,
      Number(item.tarif_persen) || 0,
      Number(item.nominal_pajak) || 0,
      String(item.status_setor || 'BELUM_SETOR'),
      safe_(item.id_billing),
      safe_(item.ntpn),
      safe_(item.tanggal_setor),
      safe_(item.keterangan),
      incomingUpdated,
      Boolean(item.deleted)
    ];

    if (existingMap[id]) {
      const existing = existingMap[id];
      // Isolasi: bagian non-admin tidak bisa menimpa record milik bagian lain
      if (!isAdmin && existing.kode_bagian !== auth.kode_bagian) {
        skipped++;
        return;
      }
      // Last-write-wins berbasis ISO timestamp updated_at
      if (existing.updated_at && ts_(incomingUpdated) < ts_(existing.updated_at)) {
        skipped++;
        return;
      }
      const range = sheet.getRange(existing.rowIndex, 1, 1, DATA_HEADERS.length);
      range.setValues([rowArray]);
      updated++;
    } else {
      rowsToAppend.push(rowArray);
      inserted++;
    }
  });

  if (rowsToAppend.length > 0) {
    const startRow = sheet.getLastRow() + 1;
    const appendRange = sheet.getRange(startRow, 1, rowsToAppend.length, DATA_HEADERS.length);
    appendRange.setValues(rowsToAppend);
    // Pastikan kolom teks tetap terformat string
    sheet.getRange(startRow, 9, rowsToAppend.length, 1).setNumberFormat('@');
    sheet.getRange(startRow, 16, rowsToAppend.length, 2).setNumberFormat('@');
    sheet.getRange(startRow, 12, rowsToAppend.length, 1).setNumberFormat('#,##0');
    sheet.getRange(startRow, 14, rowsToAppend.length, 1).setNumberFormat('#,##0');
    sheet.getRange(startRow, 20, rowsToAppend.length, 1).setNumberFormat('@');
  }

  return { inserted: inserted, updated: updated, skipped: skipped };
}

function getNamaBagian_(kode) {
  for (let i = 0; i < BAGIAN_DEFAULTS.length; i++) {
    if (BAGIAN_DEFAULTS[i].kode === kode) return BAGIAN_DEFAULTS[i].nama;
  }
  return kode;
}

function logAudit_(kodeBagian, aksi, jumlah, status, detail) {
  try {
    const ss = getSS_();
    const auditSheet = ss.getSheetByName(SHEET_AUDIT);
    if (!auditSheet) return;
    const ts = Utilities.formatDate(new Date(), 'Asia/Pontianak', 'yyyy-MM-dd HH:mm:ss');
    auditSheet.appendRow([ts, kodeBagian, aksi, jumlah, status, detail]);
  } catch (e) {
    // Abaikan error logging agar tidak menggagalkan transaksi utama
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
