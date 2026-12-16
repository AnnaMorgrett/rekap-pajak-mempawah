/**
 * ============================================================================
 * BACKEND GOOGLE APPS SCRIPT - REKAP PAJAK SETDA KABUPATEN MEMPAWAH
 * Versi : 4.4.0
 * Sheet : DATA_PAJAK, TOKENS_BAGIAN, AUDIT_LOG, JANUARI-DESEMBER
 * ============================================================================
 */

const SCRIPT_VERSION = '4.4.0';

/**
 * Ubah ke true jika ingin spreadsheet otomatis di-reset 1x setiap kali
 * SCRIPT_VERSION dinaikkan & di-deploy ulang (saat request pertama masuk).
 * PENTING: Set ke false jika aplikasi sudah masuk tahap produksi / data riil!
 */
const AUTO_RESET_ON_VERSION_BUMP = false;

/**
 * Jika true, fungsi resetDatabase() juga akan mereset sheet TOKENS_BAGIAN
 * ke daftar token default. Jika false, token custom di sheet tetap aman.
 */
const RESET_TOKENS_ON_CLEAR = false;

/**
 * false = TANPA TOKEN (dipakai index.html v4.4.0): semua request diperlakukan sebagai Admin lintas bagian.
 * true  = wajib token per bagian (hanya cocok dengan index.html versi login token).
 */
const REQUIRE_TOKEN = false;

/**
 * Kosongkan jika script dibuat lewat Extensions > Apps Script dari spreadsheet.
 * Isi ID spreadsheet (bagian panjang di URL .../d/<ID>/edit) jika project ini berdiri sendiri.
 */
const SPREADSHEET_ID = '';

function getSS_() {
  const ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'Spreadsheet tidak ditemukan. Jika project Apps Script berdiri sendiri (standalone), isi SPREADSHEET_ID pada baris 34.'
    );
  }
  return ss;
}

const SHEET_DATA = 'DATA_PAJAK';
const SHEET_TOKENS = 'TOKENS_BAGIAN';
const SHEET_AUDIT = 'AUDIT_LOG';
const TZ = 'Asia/Jakarta';

const HEADERS_DATA = [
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

const HEADERS_TOKENS = [
  'kode_bagian',
  'nama_bagian',
  'token_akses',
  'aktif'
];

const HEADERS_AUDIT = [
  'timestamp_wib',
  'kode_bagian',
  'aksi',
  'jumlah_record',
  'status',
  'detail'
];

const DEFAULT_TOKENS = [
  ['BAG-TUP', 'Bagian Tata Usaha Pimpinan, Staf Ahli dan Kepegawaian', 'MPW-TUP-2026-8491', 'YA'],
  ['BAG-UMUM', 'Bagian Umum', 'MPW-UMUM-2026-3724', 'YA'],
  ['BAG-PROKOPIM', 'Bagian Prokopim', 'MPW-PROKOPIM-2026-5108', 'YA'],
  ['BAG-PEM', 'Bagian Pemerintahan', 'MPW-PEM-2026-6293', 'YA'],
  ['BAG-KESRA', 'Bagian Kesra', 'MPW-KESRA-2026-1947', 'YA'],
  ['BAG-HUKUM', 'Bagian Hukum', 'MPW-HUKUM-2026-7352', 'YA'],
  ['BAG-EKBANG', 'Bagian Perekonomian dan Sumber Daya Alam', 'MPW-EKBANG-2026-4816', 'YA'],
  ['BAG-ADMBANG', 'Bagian Administrasi Pembangunan', 'MPW-ADMBANG-2026-6142', 'YA'],
  ['BAG-PBJ', 'Bagian PPBJ', 'MPW-PBJ-2026-9035', 'YA'],
  ['BAG-ORG', 'Bagian Organisasi', 'MPW-ORG-2026-2670', 'YA'],
  ['ADMIN-SETDA', 'Admin / Bendahara Pengeluaran Setda (Lintas Bagian)', 'MPW-ADMIN-2026-9900', 'YA']
];

const BAGIAN_MAP = {
  'BAG-TUP': 'Bagian Tata Usaha Pimpinan, Staf Ahli dan Kepegawaian',
  'BAG-UMUM': 'Bagian Umum',
  'BAG-PROKOPIM': 'Bagian Prokopim',
  'BAG-PEM': 'Bagian Pemerintahan',
  'BAG-KESRA': 'Bagian Kesra',
  'BAG-HUKUM': 'Bagian Hukum',
  'BAG-EKBANG': 'Bagian Perekonomian dan Sumber Daya Alam',
  'BAG-ADMBANG': 'Bagian Administrasi Pembangunan',
  'BAG-PBJ': 'Bagian PPBJ',
  'BAG-ORG': 'Bagian Organisasi',
  'ADMIN-SETDA': 'Admin / Bendahara Pengeluaran Setda (Lintas Bagian)'
};

const DATA_TEXT_COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20];

function getUiSafe_() {
  try {
    return SpreadsheetApp.getUi();
  } catch (e) {
    return null;
  }
}

function notifyUser_(message) {
  const ui = getUiSafe_();
  if (ui) {
    ui.alert(message);
  } else {
    Logger.log(message);
  }
}

/**
 * Menambahkan menu custom saat Google Sheets dibuka.
 * Aman jika dijalankan dari Editor Apps Script maupun dari Google Sheets.
 */
function onOpen() {
  const ui = getUiSafe_();
  if (!ui) {
    Logger.log('onOpen dilewati karena dijalankan dari Editor Apps Script (bukan dari tampilan Google Sheets).');
    return;
  }
  ui.createMenu('⚙️ Admin Pajak')
    .addItem('Inisialisasi Struktur Sheet', 'initSheetsManual')
    .addItem('Bangun ulang REKON bulanan (JANUARI-DESEMBER)', 'rebuildRekonFromMenu')
    .addSeparator()
    .addItem('Reset Isi Spreadsheet (DATA_PAJAK & AUDIT_LOG)', 'resetDatabaseFromMenu')
    .addToUi();
}

function initSheetsManual() {
  const ss = getSS_();
  ensureSheets_(ss);
  notifyUser_('Struktur sheet DATA_PAJAK, TOKENS_BAGIAN, dan AUDIT_LOG siap digunakan.');
}

function resetDatabaseFromMenu() {
  const ui = getUiSafe_();
  if (!ui) {
    Logger.log('resetDatabaseFromMenu membutuhkan dialog konfirmasi di Google Sheets. Jalankan fungsi resetDatabase langsung jika dari Editor.');
    return;
  }
  const resp = ui.alert(
    'Konfirmasi Reset Spreadsheet',
    'Seluruh baris data di DATA_PAJAK dan AUDIT_LOG akan dihapus (header tetap aman). Lanjutkan?',
    ui.ButtonSet.OK_CANCEL
  );
  if (resp === ui.Button.OK) {
    resetDatabase();
    ui.alert('Berhasil! Isi spreadsheet telah di-reset.');
  }
}

/**
 * FUNGSI RESET UTAMA:
 * Bisa dijalankan langsung dari editor Apps Script (pilih resetDatabase -> Run),
 * dari menu Google Sheets, atau otomatis saat SCRIPT_VERSION dinaikkan.
 */
function resetDatabase() {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const ss = getSS_();
    ensureSheets_(ss);

    // 1. Bersihkan DATA_PAJAK (pertahankan baris 1 header)
    const shData = ss.getSheetByName(SHEET_DATA);
    const lastDataRow = shData.getLastRow();
    if (lastDataRow > 1) {
      shData.deleteRows(2, lastDataRow - 1);
    }
    formatDataSheet_(shData);

    // 2. Bersihkan AUDIT_LOG (pertahankan baris 1 header)
    const shAudit = ss.getSheetByName(SHEET_AUDIT);
    const lastAuditRow = shAudit.getLastRow();
    if (lastAuditRow > 1) {
      shAudit.deleteRows(2, lastAuditRow - 1);
    }

    // 3. Opsional: reset TOKENS_BAGIAN jika RESET_TOKENS_ON_CLEAR = true
    if (RESET_TOKENS_ON_CLEAR) {
      const shTokens = ss.getSheetByName(SHEET_TOKENS);
      const lastTokenRow = shTokens.getLastRow();
      if (lastTokenRow > 1) {
        shTokens.deleteRows(2, lastTokenRow - 1);
      }
      shTokens.getRange(2, 1, DEFAULT_TOKENS.length, HEADERS_TOKENS.length).setValues(DEFAULT_TOKENS);
      shTokens.getRange(2, 1, DEFAULT_TOKENS.length, HEADERS_TOKENS.length).setNumberFormat('@');
    }

    rebuildRekon_(ss);

    // Simpan versi aktif ke ScriptProperties
    PropertiesService.getScriptProperties().setProperty('ACTIVE_SCRIPT_VERSION', SCRIPT_VERSION);

    writeAuditLog_(shAudit, 'SYSTEM', 'reset', 0, 'SUKSES', 'Reset spreadsheet ke versi ' + SCRIPT_VERSION);
    SpreadsheetApp.flush();
    return { ok: true, version: SCRIPT_VERSION, message: 'Spreadsheet berhasil di-reset.' };
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

/**
 * Mengecek apakah SCRIPT_VERSION berubah sejak eksekusi terakhir.
 * Jika AUTO_RESET_ON_VERSION_BUMP = true, otomatis reset 1x saat versi naik.
 */
function checkAutoResetOnVersionBump_() {
  const props = PropertiesService.getScriptProperties();
  const savedVersion = props.getProperty('ACTIVE_SCRIPT_VERSION');
  if (savedVersion !== SCRIPT_VERSION) {
    if (AUTO_RESET_ON_VERSION_BUMP) {
      resetDatabase();
    } else {
      props.setProperty('ACTIVE_SCRIPT_VERSION', SCRIPT_VERSION);
    }
  }
}

/**
 * ============================================================================
 * HTTP GET ENDPOINT (Hanya mendukung ping & pull)
 * ============================================================================
 */
function doGet(e) {
  try {
    checkAutoResetOnVersionBump_();

    const params = (e && e.parameter) ? e.parameter : {};
    const action = String(params.action || 'ping').trim().toLowerCase();
    const token = String(params.token || '').trim();

    if (action !== 'ping' && action !== 'pull') {
      return jsonResponse_({
        ok: false,
        error: 'Action GET tidak diizinkan. Gunakan ping atau pull, atau kirim via POST.'
      });
    }

    const ss = getSS_();
    ensureSheets_(ss);
    const shAudit = ss.getSheetByName(SHEET_AUDIT);

    if (action === 'ping' && !token) {
      return jsonResponse_({
        ok: true,
        status: 'ONLINE',
        version: SCRIPT_VERSION,
        timestamp_wib: formatWib_(new Date())
      });
    }

    const auth = authToken_(ss, token);
    if (!auth.valid) {
      writeAuditLog_(shAudit, 'UNKNOWN', action, 0, 'GAGAL', auth.reason);
      return jsonResponse_({ ok: false, error: auth.reason });
    }

    if (action === 'ping') {
      writeAuditLog_(shAudit, auth.kode_bagian, 'ping', 0, 'SUKSES', 'Ping terautentikasi');
      return jsonResponse_({
        ok: true,
        status: 'ONLINE',
        version: SCRIPT_VERSION,
        kode_bagian: auth.kode_bagian,
        nama_bagian: auth.nama_bagian,
        is_admin: auth.is_admin,
        timestamp_wib: formatWib_(new Date())
      });
    }

    return handlePull_(ss, auth, params);
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

/**
 * ============================================================================
 * HTTP POST ENDPOINT (ping, pull, upsert, delete, bulk_sync)
 * ============================================================================
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    checkAutoResetOnVersionBump_();

    const queryParams = (e && e.parameter) ? e.parameter : {};
    let body = {};
    if (e && e.postData && e.postData.contents) {
      try {
        body = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        return jsonResponse_({ ok: false, error: 'Payload JSON tidak valid.' });
      }
    }

    const action = String(body.action || queryParams.action || '').trim().toLowerCase();
    const token = String(body.token || queryParams.token || '').trim();

    const ss = getSS_();
    ensureSheets_(ss);
    const shAudit = ss.getSheetByName(SHEET_AUDIT);

    const auth = authToken_(ss, token);
    if (!auth.valid) {
      writeAuditLog_(shAudit, 'UNKNOWN', action || 'post', 0, 'GAGAL', auth.reason);
      return jsonResponse_({ ok: false, error: auth.reason });
    }

    switch (action) {
      case 'ping':
        writeAuditLog_(shAudit, auth.kode_bagian, 'ping', 0, 'SUKSES', 'Ping POST terautentikasi');
        return jsonResponse_({
          ok: true,
          status: 'ONLINE',
          version: SCRIPT_VERSION,
          kode_bagian: auth.kode_bagian,
          nama_bagian: auth.nama_bagian,
          is_admin: auth.is_admin,
          timestamp_wib: formatWib_(new Date())
        });

      case 'pull':
        return handlePull_(ss, auth, Object.assign({}, queryParams, body));

      case 'upsert':
        return handleUpsert_(ss, auth, body);

      case 'delete':
        return handleDelete_(ss, auth, body);

      case 'bulk_sync':
        return handleBulkSync_(ss, auth, body);

      default:
        writeAuditLog_(shAudit, auth.kode_bagian, action || 'unknown', 0, 'GAGAL', 'Action tidak dikenal');
        return jsonResponse_({
          ok: false,
          error: 'Action tidak didukung. Gunakan: ping, pull, upsert, delete, atau bulk_sync.'
        });
    }
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

/**
 * ============================================================================
 * HANDLER: PULL DATA
 * ============================================================================
 */
function handlePull_(ss, auth, params) {
  const shData = ss.getSheetByName(SHEET_DATA);
  const shAudit = ss.getSheetByName(SHEET_AUDIT);

  const filterBagian = String(params.kode_bagian || '').trim().toUpperCase();
  const filterMasa = String(params.masa_pajak || '').trim();
  const since = String(params.since || '').trim();
  const includeDeleted = params.include_deleted === undefined
    ? true
    : toBool_(params.include_deleted);

  const lastRow = shData.getLastRow();
  const records = [];

  if (lastRow > 1) {
    const values = shData.getRange(2, 1, lastRow - 1, HEADERS_DATA.length).getValues();
    for (let i = 0; i < values.length; i++) {
      const rec = rowToRecord_(values[i]);
      if (!rec.id) continue;

      // Isolasi akses per Bagian (kecuali ADMIN-SETDA)
      if (!auth.is_admin && rec.kode_bagian !== auth.kode_bagian) {
        continue;
      }

      if (auth.is_admin && filterBagian && filterBagian !== 'ALL' && rec.kode_bagian !== filterBagian) {
        continue;
      }

      if (filterMasa && rec.masa_pajak !== filterMasa) {
        continue;
      }

      if (!includeDeleted && rec.deleted) {
        continue;
      }

      if (since && rec.updated_at && rec.updated_at <= since) {
        continue;
      }

      records.push(rec);
    }
  }

  const filterLabel = auth.is_admin
    ? ('Filter: ' + (filterBagian || 'ALL') + (filterMasa ? ' | Masa: ' + filterMasa : ''))
    : ('Filter: ' + auth.kode_bagian + (filterMasa ? ' | Masa: ' + filterMasa : ''));

  writeAuditLog_(shAudit, auth.kode_bagian, 'pull', records.length, 'SUKSES', filterLabel);

  return jsonResponse_({
    ok: true,
    version: SCRIPT_VERSION,
    kode_bagian: auth.kode_bagian,
    nama_bagian: auth.nama_bagian,
    is_admin: auth.is_admin,
    count: records.length,
    records: records,
    server_time: new Date().toISOString()
  });
}

/**
 * ============================================================================
 * HANDLER: UPSERT SINGLE RECORD
 * ============================================================================
 */
function handleUpsert_(ss, auth, body) {
  const shData = ss.getSheetByName(SHEET_DATA);
  const shAudit = ss.getSheetByName(SHEET_AUDIT);

  const rawRec = body.record || body.data;
  if (!rawRec || typeof rawRec !== 'object') {
    writeAuditLog_(shAudit, auth.kode_bagian, 'upsert', 0, 'GAGAL', 'Objek record kosong');
    return jsonResponse_({ ok: false, error: 'Parameter record wajib diisi.' });
  }

  const normalized = normalizeIncomingRecord_(rawRec, auth);
  if (!normalized.id) {
    writeAuditLog_(shAudit, auth.kode_bagian, 'upsert', 0, 'GAGAL', 'ID record kosong');
    return jsonResponse_({ ok: false, error: 'Field id wajib ada pada record.' });
  }

  if (!auth.is_admin && normalized.kode_bagian !== auth.kode_bagian) {
    writeAuditLog_(shAudit, auth.kode_bagian, 'upsert', 0, 'GAGAL', 'Akses lintas bagian ditolak: ' + normalized.kode_bagian);
    return jsonResponse_({ ok: false, error: 'Token tidak memiliki akses untuk bagian ' + normalized.kode_bagian });
  }

  const indexMap = buildIdIndexMap_(shData);
  const existing = indexMap[normalized.id];
  const rowValues = recordToRow_(normalized);

  let mode = 'Inserted: 1, Updated: 0, Skipped: 0';
  if (existing) {
    if (existing.updated_at && normalized.updated_at && normalized.updated_at < existing.updated_at) {
      mode = 'Inserted: 0, Updated: 0, Skipped: 1';
      writeAuditLog_(shAudit, auth.kode_bagian, 'upsert', 1, 'SUKSES', mode);
      return jsonResponse_({
        ok: true,
        skipped: true,
        reason: 'Server memiliki versi lebih baru',
        record: rowToRecord_(existing.rawRow)
      });
    }
    formatDataRows_(shData, existing.rowNumber, 1);
    shData.getRange(existing.rowNumber, 1, 1, HEADERS_DATA.length).setValues([rowValues]);
    mode = 'Inserted: 0, Updated: 1, Skipped: 0';
  } else {
    const targetRow = shData.getLastRow() + 1;
    ensureRows_(shData, targetRow);
    formatDataRows_(shData, targetRow, 1);
    shData.getRange(targetRow, 1, 1, HEADERS_DATA.length).setValues([rowValues]);
  }

  SpreadsheetApp.flush();
  safeRebuildRekon_(ss, shAudit);
  writeAuditLog_(shAudit, auth.kode_bagian, 'upsert', 1, 'SUKSES', mode);

  return jsonResponse_({
    ok: true,
    version: SCRIPT_VERSION,
    record: rowToRecord_(rowValues)
  });
}

/**
 * ============================================================================
 * HANDLER: SOFT DELETE RECORD
 * ============================================================================
 */
function handleDelete_(ss, auth, body) {
  const shData = ss.getSheetByName(SHEET_DATA);
  const shAudit = ss.getSheetByName(SHEET_AUDIT);

  const targetId = String(
    body.id || (body.record && body.record.id) || ''
  ).trim();

  if (!targetId) {
    writeAuditLog_(shAudit, auth.kode_bagian, 'delete', 0, 'GAGAL', 'ID kosong');
    return jsonResponse_({ ok: false, error: 'Parameter id wajib diisi untuk delete.' });
  }

  const indexMap = buildIdIndexMap_(shData);
  const existing = indexMap[targetId];

  if (!existing) {
    writeAuditLog_(shAudit, auth.kode_bagian, 'delete', 0, 'GAGAL', 'ID tidak ditemukan: ' + targetId);
    return jsonResponse_({ ok: false, error: 'Data dengan id ' + targetId + ' tidak ditemukan.' });
  }

  const existingRec = rowToRecord_(existing.rawRow);
  if (!auth.is_admin && existingRec.kode_bagian !== auth.kode_bagian) {
    writeAuditLog_(shAudit, auth.kode_bagian, 'delete', 0, 'GAGAL', 'Akses hapus lintas bagian ditolak');
    return jsonResponse_({ ok: false, error: 'Anda tidak berhak menghapus data bagian lain.' });
  }

  const nowIso = String(body.updated_at || new Date().toISOString());
  existingRec.deleted = true;
  existingRec.updated_at = nowIso;

  const updatedRow = recordToRow_(existingRec);
  formatDataRows_(shData, existing.rowNumber, 1);
  shData.getRange(existing.rowNumber, 1, 1, HEADERS_DATA.length).setValues([updatedRow]);
  SpreadsheetApp.flush();
  safeRebuildRekon_(ss, shAudit);

  writeAuditLog_(shAudit, auth.kode_bagian, 'delete', 1, 'SUKSES', 'Soft delete ID: ' + targetId);

  return jsonResponse_({
    ok: true,
    id: targetId,
    deleted: true,
    updated_at: nowIso
  });
}

/**
 * ============================================================================
 * HANDLER: BULK SYNC (Deduplikasi & Last-Write-Wins berbasis updated_at)
 * ============================================================================
 */
function handleBulkSync_(ss, auth, body) {
  const shData = ss.getSheetByName(SHEET_DATA);
  const shAudit = ss.getSheetByName(SHEET_AUDIT);

  const list = Array.isArray(body.records)
    ? body.records
    : (Array.isArray(body.data) ? body.data : []);

  if (!list.length) {
    writeAuditLog_(shAudit, auth.kode_bagian, 'bulk_sync', 0, 'SUKSES', 'Inserted: 0, Updated: 0, Skipped: 0');
    return jsonResponse_({
      ok: true,
      inserted: 0,
      updated: 0,
      skipped: 0,
      records: []
    });
  }

  const indexMap = buildIdIndexMap_(shData);
  const rowsToAppend = [];
  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object') {
      skipped++;
      continue;
    }

    const norm = normalizeIncomingRecord_(item, auth);
    if (!norm.id) {
      skipped++;
      continue;
    }

    // Tolak jika user bagian mencoba menyisipkan data milik bagian lain
    if (!auth.is_admin && norm.kode_bagian !== auth.kode_bagian) {
      skipped++;
      continue;
    }

    const rowValues = recordToRow_(norm);
    const existing = indexMap[norm.id];

    if (existing) {
      // LWW: jika data server lebih baru atau sama persis timestamp-nya, lewati
      if (existing.updated_at && norm.updated_at && norm.updated_at <= existing.updated_at) {
        skipped++;
        continue;
      }
      if (existing.pendingIndex !== undefined) {
        rowsToAppend[existing.pendingIndex] = rowValues;
      } else {
        formatDataRows_(shData, existing.rowNumber, 1);
        shData.getRange(existing.rowNumber, 1, 1, HEADERS_DATA.length).setValues([rowValues]);
        updated++;
      }
      existing.updated_at = norm.updated_at;
      existing.rawRow = rowValues;
    } else {
      const pendingIndex = rowsToAppend.length;
      rowsToAppend.push(rowValues);
      // Tandai agar jika ada duplikat ID dalam batch yang sama tidak double insert
      indexMap[norm.id] = {
        pendingIndex: pendingIndex,
        updated_at: norm.updated_at,
        rawRow: rowValues
      };
      inserted++;
    }
  }

  if (rowsToAppend.length > 0) {
    const startRow = shData.getLastRow() + 1;
    ensureRows_(shData, startRow + rowsToAppend.length);
    formatDataRows_(shData, startRow, rowsToAppend.length);
    shData.getRange(startRow, 1, rowsToAppend.length, HEADERS_DATA.length).setValues(rowsToAppend);
  }

  SpreadsheetApp.flush();
  if (inserted + updated > 0) safeRebuildRekon_(ss, shAudit);

  const summary = 'Inserted: ' + inserted + ', Updated: ' + updated + ', Skipped: ' + skipped;
  writeAuditLog_(shAudit, auth.kode_bagian, 'bulk_sync', list.length, 'SUKSES', summary);

  return jsonResponse_({
    ok: true,
    version: SCRIPT_VERSION,
    inserted: inserted,
    updated: updated,
    skipped: skipped,
    detail: summary,
    server_time: new Date().toISOString()
  });
}

/**
 * ============================================================================
 * OTENTIKASI TOKEN & INISIALISASI SHEET
 * ============================================================================
 */
function authToken_(ss, token) {
  if (!REQUIRE_TOKEN) {
    return { valid: true, kode_bagian: 'ADMIN-SETDA', nama_bagian: BAGIAN_MAP['ADMIN-SETDA'], is_admin: true };
  }
  if (!token) {
    return { valid: false, reason: 'Token akses tidak disertakan.' };
  }

  const shTokens = ss.getSheetByName(SHEET_TOKENS);
  const lastRow = shTokens.getLastRow();
  if (lastRow < 2) {
    return { valid: false, reason: 'Tabel TOKENS_BAGIAN kosong.' };
  }

  const rows = shTokens.getRange(2, 1, lastRow - 1, HEADERS_TOKENS.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    const kode = String(rows[i][0] || '').trim().toUpperCase();
    const nama = String(rows[i][1] || '').trim();
    const tok = String(rows[i][2] || '').trim();
    const aktif = String(rows[i][3] || '').trim().toUpperCase();

    if (tok && tok === token) {
      if (aktif !== 'YA' && aktif !== 'TRUE' && aktif !== '1') {
        return { valid: false, reason: 'Token untuk ' + kode + ' berstatus NONAKTIF.' };
      }
      return {
        valid: true,
        kode_bagian: kode,
        nama_bagian: nama || BAGIAN_MAP[kode] || kode,
        is_admin: kode === 'ADMIN-SETDA'
      };
    }
  }

  return { valid: false, reason: 'Token akses tidak valid.' };
}

function ensureSheets_(ss) {
  // 1. DATA_PAJAK
  let shData = ss.getSheetByName(SHEET_DATA);
  if (!shData) {
    shData = ss.insertSheet(SHEET_DATA);
  }
  if (shData.getLastRow() === 0) {
    shData.getRange(1, 1, 1, HEADERS_DATA.length).setValues([HEADERS_DATA]);
    formatDataSheet_(shData);
  }

  // 2. TOKENS_BAGIAN
  let shTokens = ss.getSheetByName(SHEET_TOKENS);
  if (!shTokens) {
    shTokens = ss.insertSheet(SHEET_TOKENS);
  }
  if (shTokens.getLastRow() === 0) {
    shTokens.getRange(1, 1, 1, HEADERS_TOKENS.length).setValues([HEADERS_TOKENS]);
    shTokens.getRange(1, 1, 1, HEADERS_TOKENS.length).setFontWeight('bold').setBackground('#e8f0fe');
    shTokens.setFrozenRows(1);
    shTokens.getRange(2, 1, DEFAULT_TOKENS.length, HEADERS_TOKENS.length).setValues(DEFAULT_TOKENS);
    shTokens.getRange(2, 1, DEFAULT_TOKENS.length, HEADERS_TOKENS.length).setNumberFormat('@');
  }

  // 3. AUDIT_LOG
  let shAudit = ss.getSheetByName(SHEET_AUDIT);
  if (!shAudit) {
    shAudit = ss.insertSheet(SHEET_AUDIT);
  }
  if (shAudit.getLastRow() === 0) {
    shAudit.getRange(1, 1, 1, HEADERS_AUDIT.length).setValues([HEADERS_AUDIT]);
    shAudit.getRange(1, 1, 1, HEADERS_AUDIT.length).setFontWeight('bold').setBackground('#e8f0fe');
    shAudit.setFrozenRows(1);
  }

  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('FORMAT_DONE') !== SCRIPT_VERSION) {
    formatDataSheet_(shData);
    props.setProperty('FORMAT_DONE', SCRIPT_VERSION);
  }

  // Hapus sheet default "Sheet1" jika kosong dan sheet utama sudah terbuat
  const sheet1 = ss.getSheetByName('Sheet1');
  if (sheet1 && ss.getSheets().length > 3 && sheet1.getLastRow() === 0) {
    ss.deleteSheet(sheet1);
  }
}

function formatDataSheet_(shData) {
  const headerRange = shData.getRange(1, 1, 1, HEADERS_DATA.length);
  headerRange.setFontWeight('bold').setBackground('#e8f0fe');
  shData.setFrozenRows(1);
  formatDataRows_(shData, 1, shData.getMaxRows());
}

function formatDataRows_(shData, startRow, numRows) {
  if (numRows < 1) return;
  DATA_TEXT_COLS.forEach(function (c) {
    shData.getRange(startRow, c, numRows, 1).setNumberFormat('@');
  });
  shData.getRange(startRow, 12, numRows, 1).setNumberFormat('#,##0');
  shData.getRange(startRow, 13, numRows, 1).setNumberFormat('0.##');
  shData.getRange(startRow, 14, numRows, 1).setNumberFormat('#,##0');
}

/**
 * ============================================================================
 * NORMALISASI & MAPPING DATA PWA <-> GOOGLE SHEETS
 * ============================================================================
 */
function buildIdIndexMap_(shData) {
  const map = {};
  const lastRow = shData.getLastRow();
  if (lastRow < 2) return map;

  const values = shData.getRange(2, 1, lastRow - 1, HEADERS_DATA.length).getValues();
  for (let i = 0; i < values.length; i++) {
    const id = String(values[i][0] || '').trim();
    if (!id) continue;
    map[id] = {
      rowNumber: i + 2,
      updated_at: cellIsoStr_(values[i][19]),
      rawRow: values[i]
    };
  }
  return map;
}

function normalizeIncomingRecord_(raw, auth) {
  const id = String(raw.id || '').trim();
  const kodeBagian = String(raw.kode_bagian || auth.kode_bagian || '').trim().toUpperCase();
  const namaBagian = String(
    raw.nama_bagian || BAGIAN_MAP[kodeBagian] || auth.nama_bagian || kodeBagian
  ).trim();

  const tanggalTransaksi = cellDateStr_(raw.tanggal_transaksi || raw.date || '');
  const masaPajak = String(
    raw.masa_pajak || (tanggalTransaksi.length >= 7 ? tanggalTransaksi.slice(0, 7) : '')
  ).trim();

  const nomorDokumen = String(
    raw.nomor_dokumen || raw.bkuNo || raw.invoiceNo || raw.spmNo || raw.sp2dNo || ''
  ).trim();

  const uraianKegiatan = String(raw.uraian_kegiatan || raw.description || '').trim();
  const namaRekanan = String(raw.nama_rekanan || raw.vendor || '').trim();
  const npwpNik = String(raw.npwp_nik || raw.npwp || '').trim();

  // Susun jenis_pajak jika dikirim dari payload terstruktur PWA
  let jenisPajak = String(raw.jenis_pajak || '').trim();
  if (!jenisPajak) {
    const parts = [];
    if (raw.ppnCharged) parts.push('PPN');
    if (raw.pphCharged && raw.pphType) parts.push(String(raw.pphType).trim());
    jenisPajak = parts.join(' + ');
    if (String(raw.channel || '').toUpperCase() === 'INAPROC') {
      jenisPajak = jenisPajak ? (jenisPajak + ' · INAPROC') : 'INAPROC';
    }
  }

  // Susun kap_kjs
  let kapKjs = String(raw.kap_kjs || '').trim();
  if (!kapKjs) {
    const codes = [];
    if (raw.ppnCharged && raw.ppnAccountCode) codes.push(String(raw.ppnAccountCode).trim());
    if (raw.pphCharged && raw.taxAccountCode) codes.push(String(raw.taxAccountCode).trim());
    kapKjs = codes.join(' / ');
  }

  const dpp = toNumber_(raw.dpp);
  const tarifPersen = toNumber_(
    raw.tarif_persen !== undefined ? raw.tarif_persen : (raw.pphCharged ? raw.pphRate : raw.ppnRate)
  );
  const nominalPajak = raw.nominal_pajak !== undefined
    ? toNumber_(raw.nominal_pajak)
    : (toNumber_(raw.ppn) + toNumber_(raw.pph));

  // Status setor
  let statusSetor = String(raw.status_setor || '').trim();
  if (!statusSetor) {
    const ch = String(raw.channel || '').toUpperCase();
    const hasBillingOrNtpn = Boolean(raw.billingPpn || raw.ntpnPpn || raw.billingPph || raw.ntpnPph);
    if (ch === 'INAPROC' && !hasBillingOrNtpn) {
      statusSetor = 'INAPROC';
    } else if (hasBillingOrNtpn) {
      statusSetor = 'SUDAH_SETOR';
    } else {
      statusSetor = 'BELUM_SETOR';
    }
  }

  // ID Billing & NTPN
  let idBilling = String(raw.id_billing || '').trim();
  if (!idBilling && (raw.billingPpn || raw.billingPph)) {
    const bParts = [];
    if (raw.billingPpn) bParts.push('PPN: ' + String(raw.billingPpn).trim());
    if (raw.billingPph) bParts.push('PPh: ' + String(raw.billingPph).trim());
    idBilling = bParts.join(' | ');
  }

  let ntpn = String(raw.ntpn || '').trim();
  if (!ntpn && (raw.ntpnPpn || raw.ntpnPph)) {
    const nParts = [];
    if (raw.ntpnPpn) nParts.push('PPN: ' + String(raw.ntpnPpn).trim());
    if (raw.ntpnPph) nParts.push('PPh: ' + String(raw.ntpnPph).trim());
    ntpn = nParts.join(' | ');
  }

  const tanggalSetor = cellDateStr_(
    raw.tanggal_setor || (statusSetor === 'SUDAH_SETOR' ? tanggalTransaksi : '')
  );

  // Keterangan: pertahankan format RPJ4|{...} jika sudah ada atau kemas payload lengkap
  let keterangan = String(raw.keterangan || '').trim();
  if (!keterangan.startsWith('RPJ4|')) {
    const payloadClone = Object.assign({}, raw);
    delete payloadClone.keterangan;
    delete payloadClone.updated_at;
    delete payloadClone.deleted;
    payloadClone.id = id;
    payloadClone.kode_bagian = kodeBagian;
    keterangan = 'RPJ4|' + JSON.stringify(payloadClone);
  }

  const updatedAt = cellIsoStr_(raw.updated_at) || new Date().toISOString();
  const deleted = toBool_(raw.deleted);

  return {
    id: id,
    kode_bagian: kodeBagian,
    nama_bagian: namaBagian,
    tanggal_transaksi: tanggalTransaksi,
    masa_pajak: masaPajak,
    nomor_dokumen: nomorDokumen,
    uraian_kegiatan: uraianKegiatan,
    nama_rekanan: namaRekanan,
    npwp_nik: npwpNik,
    jenis_pajak: jenisPajak,
    kap_kjs: kapKjs,
    dpp: dpp,
    tarif_persen: tarifPersen,
    nominal_pajak: nominalPajak,
    status_setor: statusSetor,
    id_billing: idBilling,
    ntpn: ntpn,
    tanggal_setor: tanggalSetor,
    keterangan: keterangan,
    updated_at: updatedAt,
    deleted: deleted
  };
}

function recordToRow_(rec) {
  return [
    safeText_(rec.id),
    safeText_(rec.kode_bagian),
    safeText_(rec.nama_bagian),
    safeText_(rec.tanggal_transaksi),
    safeText_(rec.masa_pajak),
    safeText_(rec.nomor_dokumen),
    safeText_(rec.uraian_kegiatan),
    safeText_(rec.nama_rekanan),
    safeText_(rec.npwp_nik),
    safeText_(rec.jenis_pajak),
    safeText_(rec.kap_kjs),
    toNumber_(rec.dpp),
    toNumber_(rec.tarif_persen),
    toNumber_(rec.nominal_pajak),
    safeText_(rec.status_setor),
    safeText_(rec.id_billing),
    safeText_(rec.ntpn),
    safeText_(rec.tanggal_setor),
    safeText_(rec.keterangan),
    safeText_(rec.updated_at),
    Boolean(rec.deleted)
  ];
}

function rowToRecord_(row) {
  const keterangan = String(row[18] || '');
  let parsedPayload = {};
  if (keterangan.startsWith('RPJ4|')) {
    try {
      parsedPayload = JSON.parse(keterangan.slice(5));
    } catch (e) {
      parsedPayload = {};
    }
  }

  const baseRecord = {
    id: String(row[0] || '').trim(),
    kode_bagian: String(row[1] || '').trim(),
    nama_bagian: String(row[2] || '').trim(),
    tanggal_transaksi: cellDateStr_(row[3]),
    masa_pajak: cellDateStr_(row[4]).slice(0, 7),
    nomor_dokumen: String(row[5] || '').trim(),
    uraian_kegiatan: String(row[6] || '').trim(),
    nama_rekanan: String(row[7] || '').trim(),
    npwp_nik: String(row[8] || '').trim(),
    jenis_pajak: String(row[9] || '').trim(),
    kap_kjs: String(row[10] || '').trim(),
    dpp: toNumber_(row[11]),
    tarif_persen: toNumber_(row[12]),
    nominal_pajak: toNumber_(row[13]),
    status_setor: String(row[14] || '').trim(),
    id_billing: String(row[15] || '').trim(),
    ntpn: String(row[16] || '').trim(),
    tanggal_setor: cellDateStr_(row[17]),
    keterangan: keterangan,
    updated_at: cellIsoStr_(row[19]),
    deleted: toBool_(row[20])
  };

  // Gabungkan field asli RPJ4 agar PWA dapat me-restore state form secara utuh
  return Object.assign({}, parsedPayload, baseRecord);
}

/**
 * ============================================================================
 * HELPER UTILITIES & AUDIT LOG
 * ============================================================================
 */
function cellDateStr_(val) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function cellIsoStr_(val) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.toISOString();
  }
  return String(val).trim();
}

function safeText_(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  // Cegah formula injection pada Google Sheets
  if (/^[=+\-@]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function toNumber_(val) {
  if (typeof val === 'number') {
    return isFinite(val) ? val : 0;
  }
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return isFinite(num) ? num : 0;
}

function toBool_(val) {
  if (typeof val === 'boolean') return val;
  const s = String(val || '').trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YA';
}

function formatWib_(dateObj) {
  return Utilities.formatDate(dateObj, TZ, 'yyyy-MM-dd HH:mm:ss');
}

function writeAuditLog_(shAudit, kodeBagian, aksi, jumlahRecord, status, detail) {
  try {
    shAudit.appendRow([
      formatWib_(new Date()),
      safeText_(kodeBagian),
      safeText_(aksi),
      toNumber_(jumlahRecord),
      safeText_(status),
      safeText_(detail)
    ]);
  } catch (e) {
    // Jangan gagalkan transaksi utama jika logging terkendala
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}


/**
 * ============================================================================
 * REKON BULANAN: tab JANUARI-DESEMBER dengan susunan kolom sama seperti example_template.xlsx
 * Sumber: JSON "rekon" di kolom keterangan (dikirim index.html), jadi server tidak menghitung pajak sendiri.
 * Jika Anda sudah mengimpor example_template.xlsx ke spreadsheet ini, baris A3:R diisi di sheet tersebut
 * (format, rumus rekap di kolom U-Y, dan aturan warna bawaan template tetap dipakai).
 * ============================================================================
 */
const REKON_YEAR = 2026; // hanya transaksi bertanggal tahun ini yang ditulis ke tab bulanan ('' = semua tahun)
const REKON_FIRST_ROW = 3;
const REKON_COLS = 18;
const MONTH_NAMES = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];

function ensureRows_(sh, needed) {
  const max = sh.getMaxRows();
  if (max < needed) sh.insertRowsAfter(max, needed - max + 200);
}

/*REKON-PURE-START*/
function rekonRowsByMonth_(records, year) {
  const byMonth = MONTH_NAMES.map(function () { return []; });
  records
    .filter(function (r) { return !r.deleted && r.rekon && r.rekon.date && Array.isArray(r.rekon.rows); })
    .sort(function (a, b) {
      return String(a.rekon.date).localeCompare(String(b.rekon.date)) || String(a.id).localeCompare(String(b.id));
    })
    .forEach(function (r) {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(r.rekon.date));
      if (!m || (year && Number(m[1]) !== Number(year))) return;
      const mi = Number(m[2]) - 1;
      if (mi < 0 || mi > 11) return;
      r.rekon.rows.forEach(function (x, i) {
        byMonth[mi].push({ first: i === 0, x: x, y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) });
      });
    });
  return byMonth;
}

// Kolom A-F dan R hanya diisi pada baris pajak pertama tiap transaksi (sama dengan ekspor Excel).
function rekonRowValues_(it, rowNumber) {
  const x = it.x, f = it.first;
  return [
    f ? '=IF(B' + rowNumber + '="","",COUNTA($B$3:B' + rowNumber + '))' : '',
    f ? String(x.b || '') : '',
    f ? toNumber_(x.c) : '',
    f ? String(x.d || '') : '',
    f ? toNumber_(x.e) : '',
    f ? String(x.f || '') : '',
    String(x.g || ''),
    String(x.h || ''),
    toNumber_(x.i),
    String(x.j || ''),
    String(x.k || ''),
    String(x.l || ''),
    String(x.m || ''),
    String(x.n || ''),
    new Date(it.y, it.mo - 1, it.d, 12, 0, 0),
    String(x.p || ''),
    '=LEN(L' + rowNumber + ')',
    f ? String(x.r || '') : ''
  ];
}
/*REKON-PURE-END*/

function rebuildRekon_(ss) {
  const shData = ss.getSheetByName(SHEET_DATA);
  const last = shData.getLastRow();
  const recs = [];
  if (last > 1) {
    shData.getRange(2, 1, last - 1, HEADERS_DATA.length).getValues().forEach(function (v) {
      if (String(v[0] || '').trim()) recs.push(rowToRecord_(v));
    });
  }
  const byMonth = rekonRowsByMonth_(recs, REKON_YEAR);
  MONTH_NAMES.forEach(function (name, mi) {
    const rows = byMonth[mi];
    let sh = ss.getSheetByName(name);
    if (!sh) {
      if (!rows.length) return;
      sh = createRekonSheet_(ss, name);
    }
    const existingLastRow = sh.getLastRow();
    if (existingLastRow >= REKON_FIRST_ROW) {
      sh.getRange(REKON_FIRST_ROW, 1, existingLastRow - REKON_FIRST_ROW + 1, REKON_COLS).clearContent();
    }
    if (!rows.length) return;
    ensureRows_(sh, REKON_FIRST_ROW + rows.length + 20);
    [2, 4, 6, 7, 10, 11, 12, 13, 18].forEach(function (c) {
      sh.getRange(REKON_FIRST_ROW, c, rows.length, 1).setNumberFormat('@');
    });
    const values = rows.map(function (it, i) { return rekonRowValues_(it, REKON_FIRST_ROW + i); });
    sh.getRange(REKON_FIRST_ROW, 1, rows.length, REKON_COLS).setValues(values);
  });
  SpreadsheetApp.flush();
}

function createRekonSheet_(ss, name) {
  const sh = ss.insertSheet(name);
  sh.getRange(1, 1, 1, REKON_COLS).setValues([['No', 'NO SPM(LS)/ TBP(UP)', '', 'SP2D Jika LS / TBP Jika UP', '', 'Kode Akun Belanja', 'Potongan Pajak', '', '', 'NPWP Rekanan / Bendahara', 'Nama Rekanan / Bendahara', 'NTPN (16 Digit)', 'KodeBilling', 'Konfirmasi OM SPAN (Ada / Tdk)', 'Tanggal Setor Pajak', 'SKPD', 'Cek Jumlah Digit NTPN (Harus 16 Digit)', 'NAMA BAGIAN']]);
  sh.getRange(2, 1, 1, REKON_COLS).setValues([['', 'Nomor', 'Nilai Belanja', 'Nomor', 'Nilai Belanja', '', 'Kode Akun', 'Jenis Pajak', 'Jumlah (Rp)', '', '', '', '', '', '', '', '', '']]);
  ['A1:A2', 'B1:C1', 'D1:E1', 'F1:F2', 'G1:I1', 'J1:J2', 'K1:K2', 'L1:L2', 'M1:M2', 'N1:N2', 'O1:O2', 'P1:P2', 'Q1:Q2', 'R1:R2'].forEach(function (a) { sh.getRange(a).merge(); });
  sh.getRange(1, 1, 2, REKON_COLS).setFontWeight('bold').setBackground('#d9e8e2').setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.setFrozenRows(2);
  [40, 190, 110, 190, 110, 170, 80, 120, 110, 130, 190, 130, 120, 90, 130, 70, 110, 150].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  const n = sh.getMaxRows() - REKON_FIRST_ROW + 1;
  [3, 5, 9].forEach(function (c) { sh.getRange(REKON_FIRST_ROW, c, n, 1).setNumberFormat('#,##0'); });
  sh.getRange(REKON_FIRST_ROW, 15, n, 1).setNumberFormat('dd mmmm yyyy');
  const rule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($L3<>"",$Q3<>16)').setFontColor('#c00000').setBold(true)
    .setRanges([sh.getRange(REKON_FIRST_ROW, 17, n, 1)]).build();
  sh.setConditionalFormatRules([rule]);
  return sh;
}

function safeRebuildRekon_(ss, shAudit) {
  try {
    rebuildRekon_(ss);
  } catch (e) {
    writeAuditLog_(shAudit, 'SYSTEM', 'rekon', 0, 'GAGAL', e && e.message ? e.message : String(e));
  }
}

function rebuildRekonFromMenu() {
  rebuildRekon_(getSS_());
  notifyUser_('REKON bulanan selesai dibangun ulang dari DATA_PAJAK.');
}