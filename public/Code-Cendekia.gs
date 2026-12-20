// ============================================================================
// GOOGLE APPS SCRIPT - BACKEND CENDEKIA LIBRARY (v2: Stok_Total, Stok_Tersedia, Rak_Penyimpanan)
// Tempelkan ke Extensions -> Apps Script pada Google Sheets "Backend Cendekia Library"
// Lalu Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone
// ============================================================================

var SHEET_BUKU = 'Buku';
var SHEET_USERS = 'Users';

var DEFAULT_BUKU_HEADERS = [
  'ID',
  'Judul',
  'Penulis',
  'Kategori',
  'Tahun',
  'ISBN',
  'Cover',
  'Status',
  'Sinopsis',
  'Stok_Total',
  'Stok_Tersedia',
  'Rak_Penyimpanan',
];

var DEFAULT_USERS_HEADERS = [
  'ID_Anggota',
  'Username',
  'Password',
  'Nama',
  'Role',
  'Kelas_Instansi',
  'Berlaku_Hingga',
  'Foto',
];

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getOrCreateSheet_(ss, name, defaultHeaders) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(defaultHeaders);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(defaultHeaders);
  }
  return sheet;
}

function normalizeHeaderKey_(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
}

function getHeaderIndexMap_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = normalizeHeaderKey_(headers[i]);
    if (key) map[key] = i;
  }
  return { headers: headers, map: map };
}

function ensureBukuStockColumns_(sheet) {
  var info = getHeaderIndexMap_(sheet);
  var required = ['Stok_Total', 'Stok_Tersedia', 'Rak_Penyimpanan'];
  for (var i = 0; i < required.length; i++) {
    var norm = normalizeHeaderKey_(required[i]);
    if (info.map[norm] === undefined) {
      var nextCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, nextCol).setValue(required[i]);
      info.map[norm] = nextCol - 1;
    }
  }
  return getHeaderIndexMap_(sheet);
}

function sheetToObjects_(sheet) {
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  var headers = values[0].map(normalizeHeaderKey_);
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowObj = {};
    var hasContent = false;
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var val = values[r][c];
      if (val !== '' && val !== null && val !== undefined) {
        hasContent = true;
      }
      rowObj[key] = val;
    }
    if (hasContent) rows.push(rowObj);
  }
  return rows;
}

function setCellByAliases_(sheet, rowNum, headerMap, aliases, value) {
  for (var i = 0; i < aliases.length; i++) {
    var colIdx = headerMap[normalizeHeaderKey_(aliases[i])];
    if (colIdx !== undefined) {
      sheet.getRange(rowNum, colIdx + 1).setValue(value);
      return true;
    }
  }
  return false;
}

function getValFromRow_(rowArr, headerMap, aliases) {
  for (var i = 0; i < aliases.length; i++) {
    var colIdx = headerMap[normalizeHeaderKey_(aliases[i])];
    if (colIdx !== undefined) {
      return rowArr[colIdx];
    }
  }
  return '';
}

function doGet() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var bukuSheet = getOrCreateSheet_(ss, SHEET_BUKU, DEFAULT_BUKU_HEADERS);
    var usersSheet = getOrCreateSheet_(ss, SHEET_USERS, DEFAULT_USERS_HEADERS);

    var books = sheetToObjects_(bukuSheet);
    var users = sheetToObjects_(usersSheet);

    return jsonResponse_({
      status: 'success',
      data: books,
      users: users,
    });
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: err && err.message ? err.message : String(err),
    });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(payload.action || '').trim();
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'login') {
      var usersSheet = getOrCreateSheet_(ss, SHEET_USERS, DEFAULT_USERS_HEADERS);
      var users = sheetToObjects_(usersSheet);
      var uname = String(payload.username || '').trim();
      var pass = String(payload.password || '');

      for (var i = 0; i < users.length; i++) {
        if (
          String(users[i].username || '').trim() === uname &&
          String(users[i].password || '') === pass
        ) {
          return jsonResponse_({
            status: 'success',
            user: {
              id_anggota: users[i].id_anggota || '',
              username: users[i].username,
              nama: users[i].nama || users[i].username,
              role: users[i].role || 'anggota',
            },
          });
        }
      }
      return jsonResponse_({
        status: 'error',
        message: 'Username atau password tidak cocok.',
      });
    }

    if (action === 'tambah') {
      var bukuSheet = getOrCreateSheet_(ss, SHEET_BUKU, DEFAULT_BUKU_HEADERS);
      var headerInfo = ensureBukuStockColumns_(bukuSheet);
      var totalCols = Math.max(bukuSheet.getLastColumn(), headerInfo.headers.length);
      var newRow = [];
      for (var c = 0; c < totalCols; c++) newRow.push('');

      var stokTotal = Number(payload.stok_total);
      if (isNaN(stokTotal) || stokTotal < 0) stokTotal = 1;
      var stokTersedia =
        payload.stok_tersedia !== undefined && payload.stok_tersedia !== ''
          ? Number(payload.stok_tersedia)
          : stokTotal;
      if (isNaN(stokTersedia) || stokTersedia < 0) stokTersedia = 0;
      if (stokTotal > 0 && stokTersedia > stokTotal) stokTersedia = stokTotal;
      var statusStr =
        payload.status || (stokTersedia <= 0 ? 'Dipinjam' : 'Tersedia');

      var assign = function (aliases, val) {
        for (var a = 0; a < aliases.length; a++) {
          var idx = headerInfo.map[normalizeHeaderKey_(aliases[a])];
          if (idx !== undefined) {
            newRow[idx] = val;
            return;
          }
        }
      };

      assign(['id'], payload.id || 'B' + String(bukuSheet.getLastRow()).padStart(3, '0'));
      assign(['judul'], payload.judul || '');
      assign(['penulis'], payload.penulis || '');
      assign(['kategori'], payload.kategori || 'Pelajaran');
      assign(['tahun'], payload.tahun || 2026);
      assign(['penerbit'], payload.penerbit || '');
      assign(['isbn'], payload.isbn || '');
      assign(['cover'], payload.cover || '');
      assign(['status'], statusStr);
      assign(['sinopsis'], payload.sinopsis || '');
      assign(['cuplikan'], payload.cuplikan || '');
      assign(['stok_total'], stokTotal);
      assign(['stok_tersedia'], stokTersedia);
      assign(['rak_penyimpanan', 'rak'], payload.rak_penyimpanan || '');

      bukuSheet.appendRow(newRow);
      return jsonResponse_({ status: 'success', message: 'Buku ditambahkan.' });
    }

    if (action === 'edit_buku') {
      var editSheet = getOrCreateSheet_(ss, SHEET_BUKU, DEFAULT_BUKU_HEADERS);
      var editInfo = ensureBukuStockColumns_(editSheet);
      var allRows = editSheet.getDataRange().getValues();
      var targetId = String(payload.id || '').trim();

      for (var r = 1; r < allRows.length; r++) {
        var rowId = String(getValFromRow_(allRows[r], editInfo.map, ['id'])).trim();
        if (rowId === targetId) {
          var rowNum = r + 1;
          var eTotal = Number(payload.stok_total);
          if (isNaN(eTotal) || eTotal < 0) eTotal = 1;
          var eAvail = Number(payload.stok_tersedia);
          if (isNaN(eAvail) || eAvail < 0) eAvail = 0;
          if (eTotal > 0 && eAvail > eTotal) eAvail = eTotal;
          var eStatus = payload.status || (eAvail <= 0 ? 'Dipinjam' : 'Tersedia');

          setCellByAliases_(editSheet, rowNum, editInfo.map, ['judul'], payload.judul || '');
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['penulis'], payload.penulis || '');
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['kategori'], payload.kategori || '');
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['tahun'], payload.tahun || '');
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['isbn'], payload.isbn === '-' ? '' : (payload.isbn || ''));
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['cover'], payload.cover || '');
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['status'], eStatus);
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['sinopsis'], payload.sinopsis || '');
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['stok_total'], eTotal);
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['stok_tersedia'], eAvail);
          setCellByAliases_(editSheet, rowNum, editInfo.map, ['rak_penyimpanan', 'rak'], payload.rak_penyimpanan || '');

          return jsonResponse_({ status: 'success', message: 'Data buku diperbarui.' });
        }
      }
      return jsonResponse_({ status: 'error', message: 'ID buku tidak ditemukan.' });
    }

    if (action === 'ubah_status') {
      var statusSheet = getOrCreateSheet_(ss, SHEET_BUKU, DEFAULT_BUKU_HEADERS);
      var statusInfo = ensureBukuStockColumns_(statusSheet);
      var rows = statusSheet.getDataRange().getValues();
      var bookId = String(payload.id || '').trim();

      for (var s = 1; s < rows.length; s++) {
        var curId = String(getValFromRow_(rows[s], statusInfo.map, ['id'])).trim();
        if (curId === bookId) {
          var rowIdx = s + 1;
          var rawTotal = Number(getValFromRow_(rows[s], statusInfo.map, ['stok_total']));
          var totalVal = !isNaN(rawTotal) && rawTotal >= 0 && String(getValFromRow_(rows[s], statusInfo.map, ['stok_total'])).trim() !== ''
            ? rawTotal
            : 1;

          var nextAvail;
          if (payload.stokTersediaBaru !== undefined && payload.stokTersediaBaru !== '') {
            nextAvail = Math.max(0, Math.min(totalVal, Number(payload.stokTersediaBaru)));
          } else {
            nextAvail = String(payload.statusBaru || '').toLowerCase() === 'dipinjam' ? 0 : totalVal;
          }

          var nextStatus =
            payload.statusBaru || (nextAvail <= 0 ? 'Dipinjam' : 'Tersedia');

          if (String(getValFromRow_(rows[s], statusInfo.map, ['stok_total'])).trim() === '') {
            setCellByAliases_(statusSheet, rowIdx, statusInfo.map, ['stok_total'], totalVal);
          }
          setCellByAliases_(statusSheet, rowIdx, statusInfo.map, ['stok_tersedia'], nextAvail);
          setCellByAliases_(statusSheet, rowIdx, statusInfo.map, ['status'], nextStatus);

          return jsonResponse_({
            status: 'success',
            stok_tersedia: nextAvail,
            statusBaru: nextStatus,
          });
        }
      }
      return jsonResponse_({ status: 'error', message: 'Buku tidak ditemukan.' });
    }

    if (action === 'hapus_buku') {
      var delSheet = getOrCreateSheet_(ss, SHEET_BUKU, DEFAULT_BUKU_HEADERS);
      var delInfo = getHeaderIndexMap_(delSheet);
      var delRows = delSheet.getDataRange().getValues();
      var delId = String(payload.id || '').trim();

      for (var d = delRows.length - 1; d >= 1; d--) {
        if (String(getValFromRow_(delRows[d], delInfo.map, ['id'])).trim() === delId) {
          delSheet.deleteRow(d + 1);
          return jsonResponse_({ status: 'success', message: 'Buku dihapus.' });
        }
      }
      return jsonResponse_({ status: 'error', message: 'Buku tidak ditemukan.' });
    }

    if (action === 'tambah_anggota') {
      var uSheet = getOrCreateSheet_(ss, SHEET_USERS, DEFAULT_USERS_HEADERS);
      uSheet.appendRow([
        payload.id_anggota || '',
        payload.username || '',
        payload.password || '',
        payload.nama || '',
        payload.role || 'anggota',
        payload.kelas_instansi || '',
        payload.berlaku_hingga || '',
        payload.foto || '',
      ]);
      return jsonResponse_({ status: 'success', message: 'Anggota ditambahkan.' });
    }

    if (action === 'edit_anggota') {
      var ueSheet = getOrCreateSheet_(ss, SHEET_USERS, DEFAULT_USERS_HEADERS);
      var ueInfo = getHeaderIndexMap_(ueSheet);
      var ueRows = ueSheet.getDataRange().getValues();
      var oldUser = String(payload.usernameLama || '').trim();

      for (var u = 1; u < ueRows.length; u++) {
        if (String(getValFromRow_(ueRows[u], ueInfo.map, ['username'])).trim() === oldUser) {
          var uRowNum = u + 1;
          setCellByAliases_(ueSheet, uRowNum, ueInfo.map, ['id_anggota'], payload.id_anggota || '');
          setCellByAliases_(ueSheet, uRowNum, ueInfo.map, ['username'], payload.username || oldUser);
          if (payload.password) {
            setCellByAliases_(ueSheet, uRowNum, ueInfo.map, ['password'], payload.password);
          }
          setCellByAliases_(ueSheet, uRowNum, ueInfo.map, ['nama'], payload.nama || '');
          setCellByAliases_(ueSheet, uRowNum, ueInfo.map, ['role'], payload.role || 'anggota');
          setCellByAliases_(ueSheet, uRowNum, ueInfo.map, ['kelas_instansi'], payload.kelas_instansi || '');
          setCellByAliases_(ueSheet, uRowNum, ueInfo.map, ['berlaku_hingga'], payload.berlaku_hingga || '');
          setCellByAliases_(ueSheet, uRowNum, ueInfo.map, ['foto'], payload.foto || '');
          return jsonResponse_({ status: 'success', message: 'Anggota diperbarui.' });
        }
      }
      return jsonResponse_({ status: 'error', message: 'Username tidak ditemukan.' });
    }

    if (action === 'hapus_anggota') {
      var udSheet = getOrCreateSheet_(ss, SHEET_USERS, DEFAULT_USERS_HEADERS);
      var udInfo = getHeaderIndexMap_(udSheet);
      var udRows = udSheet.getDataRange().getValues();
      var delUser = String(payload.username || '').trim();

      for (var k = udRows.length - 1; k >= 1; k--) {
        if (String(getValFromRow_(udRows[k], udInfo.map, ['username'])).trim() === delUser) {
          udSheet.deleteRow(k + 1);
          return jsonResponse_({ status: 'success', message: 'Anggota dihapus.' });
        }
      }
      return jsonResponse_({ status: 'error', message: 'Anggota tidak ditemukan.' });
    }

    return jsonResponse_({ status: 'error', message: 'Action tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: err && err.message ? err.message : String(err),
    });
  } finally {
    lock.releaseLock();
  }
}
