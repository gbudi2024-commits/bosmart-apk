// ============================================================================
// KONTROLER 50 SEKOLAH - KOMPATIBEL LANGSUNG DENGAN SPREADSHEET "Portal Bosmart"
// Tempelkan kode ini di Ekstensi -> Apps Script milik Spreadsheet "Portal Bosmart"
// (Jangan khawatir: tab LINK ARB, LINK CENDEKIA, Feedback, Subscribers, ChatLogs tetap aman)
// Lalu klik Deploy -> Manage deployments / New deployment -> Web app (Access: Anyone)
// ============================================================================

var MASTER_SHEET_SCHOOLS = "Schools";
var MASTER_SHEET_ARB = "LINK ARB";
var MASTER_SHEET_CENDEKIA = "LINK CENDEKIA";
var MASTER_SHEET_SUPERADMIN = "Super Admin";
var MASTER_SHEET_CONFIG = "Settings";

function ensurePortalSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var shSchools = ss.getSheetByName(MASTER_SHEET_SCHOOLS);
  if (!shSchools) {
    shSchools = ss.insertSheet(MASTER_SHEET_SCHOOLS);
    shSchools.appendRow([
      "ID Sekolah", "Wilayah", "Tipe", "URL",
      "NPSN", "Nama Sekolah", "Kecamatan",
      "Kepala Sekolah", "Bendahara", "URL Spreadsheet",
      "URL Rekon", "URL Pajak", "URL Penggunaan", "Status",
      "Username", "Password Hash", "Isi Otomatis AI"
    ]);
  }
  var shArb = ss.getSheetByName(MASTER_SHEET_ARB);
  if (!shArb) {
    shArb = ss.insertSheet(MASTER_SHEET_ARB);
    shArb.appendRow(["ID Sekolah", "Wilayah", "Tipe", "URL", "URL GAS", "Status"]);
  }
  var shCendekia = ss.getSheetByName(MASTER_SHEET_CENDEKIA);
  if (!shCendekia) {
    shCendekia = ss.insertSheet(MASTER_SHEET_CENDEKIA);
    shCendekia.appendRow(["ID Sekolah", "Wilayah", "Tipe", "URL", "URL GAS", "Status", "Nama Sekolah", "NPSN"]);
  }
  var shSuperAdmin = ss.getSheetByName(MASTER_SHEET_SUPERADMIN);
  if (!shSuperAdmin) {
    shSuperAdmin = ss.insertSheet(MASTER_SHEET_SUPERADMIN);
    shSuperAdmin.appendRow(["Username", "Password"]);
    shSuperAdmin.appendRow(["superadmin", "bosmart2026"]);
  }
  var shConfig = ss.getSheetByName(MASTER_SHEET_CONFIG);
  if (!shConfig) {
    shConfig = ss.insertSheet(MASTER_SHEET_CONFIG);
    shConfig.appendRow(["Key", "Value"]);
  }
  return { shSchools: shSchools, shArb: shArb, shCendekia: shCendekia, shSuperAdmin: shSuperAdmin, shConfig: shConfig };
}

function ensureColumnHeader(sheet, colName) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || "").trim().toLowerCase() === colName.toLowerCase()) {
      return i + 1;
    }
  }
  var newCol = lastCol + 1;
  sheet.getRange(1, newCol).setValue(colName);
  return newCol;
}

function doGet() {
  return jsonOut({ success: true, message: "Portal Bosmart Master API Aktif." });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");
    var action = body.action || "";
    var sheets = ensurePortalSheets();

    if (body.masterGasUrl && String(body.masterGasUrl).indexOf("http") === 0) {
      writeConfigValue(sheets.shConfig, "master_gas_url", String(body.masterGasUrl).trim());
    }

    if (action === "ping") {
      return jsonOut({ success: true, message: "Portal Bosmart Master Sheet terhubung!" });
    }

    if (action === "savePortalConfig") {
      if (body.masterGasUrl) writeConfigValue(sheets.shConfig, "master_gas_url", String(body.masterGasUrl).trim());
      if (body.adminUsername) writeConfigValue(sheets.shConfig, "admin_username", String(body.adminUsername).trim());
      if (body.namaPengelola) writeConfigValue(sheets.shConfig, "nama_pengelola", String(body.namaPengelola).trim());
      if (body.wilayahKerja) writeConfigValue(sheets.shConfig, "wilayah_kerja", String(body.wilayahKerja).trim());
      if (body.maxSchools) writeConfigValue(sheets.shConfig, "max_schools", String(body.maxSchools));
      if (body.printSettingsEnabled !== undefined) writeConfigValue(sheets.shConfig, "print_settings_enabled", String(body.printSettingsEnabled).trim());
      if (body.printPaperSize !== undefined) writeConfigValue(sheets.shConfig, "print_paper_size", String(body.printPaperSize).trim());
      if (body.printMarginTopMm !== undefined) writeConfigValue(sheets.shConfig, "print_margin_top_mm", String(body.printMarginTopMm).trim());
      if (body.printMarginRightMm !== undefined) writeConfigValue(sheets.shConfig, "print_margin_right_mm", String(body.printMarginRightMm).trim());
      if (body.printMarginBottomMm !== undefined) writeConfigValue(sheets.shConfig, "print_margin_bottom_mm", String(body.printMarginBottomMm).trim());
      if (body.printMarginLeftMm !== undefined) writeConfigValue(sheets.shConfig, "print_margin_left_mm", String(body.printMarginLeftMm).trim());
      return jsonOut({ success: true, message: "Pengaturan Portal Bosmart tersimpan online." });
    }

    if (action === "verifySuperAdmin") {
      var uInput = String(body.username || "").trim().toLowerCase();
      var pInput = String(body.password || "").trim();
      var saRows = sheets.shSuperAdmin.getDataRange().getDisplayValues();
      var valid = false;
      var matchedUsername = "";
      for (var i = 1; i < saRows.length; i++) {
        var uRaw = String(saRows[i][0] || "").trim();
        var uCell = uRaw.toLowerCase();
        var pCell = String(saRows[i][1] || "").trim();
        if (uCell && uCell === uInput && pCell === pInput) {
          valid = true;
          matchedUsername = uRaw;
          break;
        }
      }
      if (!valid && saRows.length <= 1 && sheets.shConfig) {
        var cfg = readConfigMap(sheets.shConfig);
        valid =
          uInput === String(cfg.superadmin_username || "superadmin").toLowerCase() &&
          pInput === String(cfg.superadmin_password || "bosmart2026");
        if (valid) matchedUsername = String(cfg.superadmin_username || "superadmin");
      }
      return jsonOut({ success: true, data: { valid: valid, username: matchedUsername } });
    }

    if (action === "changeSuperAdminPassword") {
      var targetUser = String(body.username || "").trim().toLowerCase();
      var passLama = String(body.passLama || "");
      var passBaru = String(body.passBaru || "");
      if (passBaru.trim().length < 4) {
        return jsonOut({ success: false, message: "Password baru minimal 4 karakter." });
      }
      var rows = sheets.shSuperAdmin.getDataRange().getDisplayValues();
      for (var r = 1; r < rows.length; r++) {
        var rowUser = String(rows[r][0] || "").trim().toLowerCase();
        var rowPass = String(rows[r][1] || "");
        if ((!targetUser || rowUser === targetUser) && rowPass === passLama) {
          sheets.shSuperAdmin.getRange(r + 1, 2).setValue(passBaru);
          return jsonOut({ success: true, message: "Password Super Admin diperbarui di tab Super Admin Portal Bosmart." });
        }
      }
      return jsonOut({ success: false, message: "Username atau password lama tidak sesuai di tab Super Admin." });
    }

    if (action === "getSchools") {
      var values = sheets.shSchools.getDataRange().getValues();
      if (values.length <= 1) return jsonOut({ success: true, data: [] });

      var headers = values[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var col = function(names, fallbackIdx) {
        for (var k = 0; k < names.length; k++) {
          var idx = headers.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fallbackIdx;
      };

      var idxId = col(["ID Sekolah", "id", "id_sekolah"], 0);
      var idxWilayah = col(["Wilayah", "kabupaten"], 1);
      var idxTipe = col(["Tipe", "jenjang"], 2);
      var idxUrl = col(["URL", "gasApiUrl"], 3);
      var idxNpsn = col(["NPSN"], 4);
      var idxNama = col(["Nama Sekolah", "namaSekolah"], 5);
      var idxKec = col(["Kecamatan"], 6);
      var idxKepsek = col(["Kepala Sekolah", "kepalaSekolah"], 7);
      var idxBendahara = col(["Bendahara"], 8);
      var idxSheetUrl = col(["URL Spreadsheet", "spreadsheetUrl"], 9);
      var idxRekon = col(["URL Rekon", "urlRekon"], 10);
      var idxPajak = col(["URL Pajak", "urlPajak"], 11);
      var idxGuna = col(["URL Penggunaan", "urlPenggunaan"], 12);
      var idxStatus = col(["Status"], 13);
      var idxUsername = col(["Username", "user"], -1);
      var idxPassHash = col(["Password Hash", "password_hash", "pass_hash"], -1);
      var idxPassPlain = col(["Password", "pass"], -1);
      var idxAiAutofill = col(["Isi Otomatis AI", "isi_otomatis_ai", "ai autofill", "ai_autofill", "autofill_ai", "autofill", "fitur ai"], -1);

      var isAiTruthy = function(val) {
        var t = String(val || "").trim().toLowerCase();
        return ["true", "1", "yes", "ya", "on", "aktif", "active", "enabled", "buka", "unlocked", "paid", "bayar"].indexOf(t) >= 0;
      };

      var list = [];
      for (var i = 1; i < values.length; i++) {
        var r = values[i];
        var idVal = String(r[idxId] || "").trim();
        var urlVal = String(r[idxUrl] || "").trim();
        var namaVal = idxNama < r.length ? String(r[idxNama] || "").trim() : "";
        if (!idVal && !urlVal && !namaVal) continue;

        var wilayahVal = idxWilayah < r.length ? String(r[idxWilayah] || "").trim() : "";
        var tipeVal = idxTipe < r.length ? String(r[idxTipe] || "").trim() : "";

        list.push({
          id: idVal || ("SEKOLAH-" + i),
          wilayah: wilayahVal,
          kabupaten: wilayahVal,
          tipe: tipeVal,
          gasApiUrl: urlVal,
          npsn: idxNpsn < r.length ? String(r[idxNpsn] || "").trim() : "",
          namaSekolah: namaVal || idVal || ("Sekolah " + i),
          kecamatan: idxKec < r.length ? String(r[idxKec] || "").trim() : "",
          kepalaSekolah: idxKepsek < r.length ? String(r[idxKepsek] || "").trim() : "",
          bendahara: idxBendahara < r.length ? String(r[idxBendahara] || "").trim() : "",
          spreadsheetUrl: idxSheetUrl < r.length ? String(r[idxSheetUrl] || "").trim() : "",
          username: (idxUsername >= 0 && idxUsername < r.length && String(r[idxUsername] || "").trim()) || "admin",
          passwordHash: (idxPassHash >= 0 && idxPassHash < r.length) ? String(r[idxPassHash] || "").trim() : undefined,
          password: (idxPassPlain >= 0 && idxPassPlain < r.length) ? String(r[idxPassPlain] || "").trim() : undefined,
          externalUrls: {
            rekonsiliasi: idxRekon < r.length ? String(r[idxRekon] || "").trim() : "",
            rekapPajak: idxPajak < r.length ? String(r[idxPajak] || "").trim() : "",
            komponenPenggunaan: idxGuna < r.length ? String(r[idxGuna] || "").trim() : ""
          },
          useLocalFallback: true,
          status: (idxStatus < r.length && String(r[idxStatus] || "").toLowerCase() === "locked") ? "locked" : "active",
          aiAutofillEnabled: (idxAiAutofill >= 0 && idxAiAutofill < r.length) ? isAiTruthy(r[idxAiAutofill]) : false
        });
      }
      return jsonOut({ success: true, data: list });
    }

    if (action === "saveSchools") {
      var schools = body.schools || [];
      sheets.shSchools.clearContents();
      sheets.shSchools.appendRow([
        "ID Sekolah", "Wilayah", "Tipe", "URL",
        "NPSN", "Nama Sekolah", "Kecamatan",
        "Kepala Sekolah", "Bendahara", "URL Spreadsheet",
        "URL Rekon", "URL Pajak", "URL Penggunaan", "Status",
        "Username", "Password Hash", "Isi Otomatis AI"
      ]);
      if (schools.length > 0) {
        var rows = schools.map(function(s) {
          return [
            s.id || "",
            s.wilayah || s.kabupaten || "",
            s.tipe || "SD",
            s.gasApiUrl || "",
            s.npsn || "",
            s.namaSekolah || "",
            s.kecamatan || "",
            s.kepalaSekolah || "",
            s.bendahara || "",
            s.spreadsheetUrl || "",
            (s.externalUrls && s.externalUrls.rekonsiliasi) || "",
            (s.externalUrls && s.externalUrls.rekapPajak) || "",
            (s.externalUrls && s.externalUrls.komponenPenggunaan) || "",
            s.status === "locked" ? "locked" : "",
            s.username || "admin",
            s.passwordHash || "",
            s.aiAutofillEnabled ? "aktif" : ""
          ];
        });
        sheets.shSchools.getRange(2, 1, rows.length, 17).setValues(rows);
      }
      return jsonOut({ success: true, message: "Daftar sekolah, akun & aturan Isi Otomatis AI tersinkron ke tab Schools Portal Bosmart." });
    }

    if (action === "setSchoolStatus") {
      var targetId = String(body.schoolIdTarget || "").trim().toLowerCase();
      var targetName = String(body.schoolNameTarget || "").trim().toLowerCase();
      var isLocking = String(body.status || "").toLowerCase() === "locked";
      var statusCol = ensureColumnHeader(sheets.shSchools, "Status");
      var sVals = sheets.shSchools.getDataRange().getDisplayValues();
      var sHeaders = sVals[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var findSchoolCol = function(names, fb) {
        for (var k = 0; k < names.length; k++) {
          var idx = sHeaders.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fb;
      };
      var idxIdCol = findSchoolCol(["ID Sekolah", "id", "id_sekolah"], 0);
      var idxNamaCol = findSchoolCol(["Nama Sekolah", "nama sekolah", "namaSekolah"], 4);
      var idxUrlCol = findSchoolCol(["URL", "gasApiUrl"], 3);
      var updatedCount = 0;
      var updatedCells = [];
      for (var sr = 1; sr < sVals.length; sr++) {
        var rowId = (idxIdCol >= 0 && idxIdCol < sVals[sr].length) ? String(sVals[sr][idxIdCol] || "").trim().toLowerCase() : "";
        var rowNama = (idxNamaCol >= 0 && idxNamaCol < sVals[sr].length) ? String(sVals[sr][idxNamaCol] || "").trim().toLowerCase() : "";
        var rowUrl = (idxUrlCol >= 0 && idxUrlCol < sVals[sr].length) ? String(sVals[sr][idxUrlCol] || "").trim() : "";
        if (!rowId && (!rowNama || rowNama === "kosong") && !rowUrl) continue;
        var padded = "sekolah-" + (sr < 10 ? "0" + sr : String(sr));
        var isMatch =
          targetId === "*" ||
          targetId === "all" ||
          (rowId && rowId === targetId) ||
          (!rowId && padded === targetId) ||
          (targetName && rowNama && rowNama === targetName) ||
          (rowNama && rowNama === targetId);
        if (isMatch) {
          var targetCell = sheets.shSchools.getRange(sr + 1, statusCol);
          if (isLocking) {
            targetCell.setValue("locked");
          } else {
            targetCell.clearContent();
          }
          updatedCells.push(targetCell.getA1Notation());
          updatedCount++;
        }
      }
      SpreadsheetApp.flush();
      if (updatedCount === 0) {
        return jsonOut({
          success: false,
          message: "Baris sekolah (" + (body.schoolIdTarget || body.schoolNameTarget || "-") + ") tidak ditemukan di tab Schools Portal Bosmart."
        });
      }
      return jsonOut({
        success: true,
        data: { updatedCount: updatedCount, cells: updatedCells },
        message: isLocking
          ? "Tulisan 'locked' ditulis ke sel " + updatedCells.join(", ") + " (" + updatedCount + " sekolah)."
          : "Tulisan 'locked' dihapus dari sel " + updatedCells.join(", ") + " (" + updatedCount + " sekolah)."
      });
    }

    if (action === "setSchoolAiAutofill") {
      var aiTargetId = String(body.schoolIdTarget || "").trim().toLowerCase();
      var aiTargetName = String(body.schoolNameTarget || "").trim().toLowerCase();
      var aiEnabled = body.aiAutofillEnabled === true || String(body.aiAutofillEnabled || "").toLowerCase() === "true" || String(body.aiAutofillEnabled || "").toLowerCase() === "aktif";
      var aiCol = ensureColumnHeader(sheets.shSchools, "Isi Otomatis AI");
      var aiVals = sheets.shSchools.getDataRange().getDisplayValues();
      var aiHeaders = aiVals[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var findAiSchoolCol = function(names, fb) {
        for (var k = 0; k < names.length; k++) {
          var idx = aiHeaders.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fb;
      };
      var aiIdxIdCol = findAiSchoolCol(["ID Sekolah", "id", "id_sekolah"], 0);
      var aiIdxNamaCol = findAiSchoolCol(["Nama Sekolah", "nama sekolah", "namaSekolah"], 5);
      var aiIdxUrlCol = findAiSchoolCol(["URL", "gasApiUrl"], 3);
      var aiUpdatedCount = 0;
      var aiUpdatedCells = [];
      for (var ar = 1; ar < aiVals.length; ar++) {
        var aRowId = (aiIdxIdCol >= 0 && aiIdxIdCol < aiVals[ar].length) ? String(aiVals[ar][aiIdxIdCol] || "").trim().toLowerCase() : "";
        var aRowNama = (aiIdxNamaCol >= 0 && aiIdxNamaCol < aiVals[ar].length) ? String(aiVals[ar][aiIdxNamaCol] || "").trim().toLowerCase() : "";
        var aRowUrl = (aiIdxUrlCol >= 0 && aiIdxUrlCol < aiVals[ar].length) ? String(aiVals[ar][aiIdxUrlCol] || "").trim() : "";
        if (!aRowId && (!aRowNama || aRowNama === "kosong") && !aRowUrl) continue;
        var aPadded = "sekolah-" + (ar < 10 ? "0" + ar : String(ar));
        var aIsMatch =
          aiTargetId === "*" ||
          aiTargetId === "all" ||
          (aRowId && aRowId === aiTargetId) ||
          (!aRowId && aPadded === aiTargetId) ||
          (aiTargetName && aRowNama && aRowNama === aiTargetName) ||
          (aRowNama && aRowNama === aiTargetId);
        if (aIsMatch) {
          var aTargetCell = sheets.shSchools.getRange(ar + 1, aiCol);
          if (aiEnabled) {
            aTargetCell.setValue("aktif");
          } else {
            aTargetCell.clearContent();
          }
          aiUpdatedCells.push(aTargetCell.getA1Notation());
          aiUpdatedCount++;
        }
      }
      SpreadsheetApp.flush();
      if (aiUpdatedCount === 0) {
        return jsonOut({
          success: false,
          message: "Baris sekolah (" + (body.schoolIdTarget || body.schoolNameTarget || "-") + ") tidak ditemukan di tab Schools Portal Bosmart."
        });
      }
      return jsonOut({
        success: true,
        data: { updatedCount: aiUpdatedCount, cells: aiUpdatedCells, aiAutofillEnabled: aiEnabled },
        message: aiEnabled
          ? "Fitur Isi Otomatis AI diaktifkan ('aktif') di sel " + aiUpdatedCells.join(", ") + " (" + aiUpdatedCount + " sekolah)."
          : "Fitur Isi Otomatis AI dinonaktifkan di sel " + aiUpdatedCells.join(", ") + " (" + aiUpdatedCount + " sekolah)."
      });
    }

    if (action === "getArbSchools") {
      var arbValues = sheets.shArb.getDataRange().getValues();
      if (arbValues.length <= 1) return jsonOut({ success: true, data: [] });
      var arbHeaders = arbValues[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var arbCol = function(names, fb) {
        for (var k = 0; k < names.length; k++) {
          var idx = arbHeaders.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fb;
      };
      var cId = arbCol(["ID Sekolah", "id_sekolah", "id"], 0);
      var cWil = arbCol(["Wilayah"], 1);
      var cTip = arbCol(["Tipe", "jenjang"], 2);
      var cUrl = arbCol(["URL", "url web"], 3);
      var cGas = arbCol(["URL GAS", "URL_GAS_EXEC", "URL_GAS", "GAS_URL"], -1);
      var cStat = arbCol(["Status", "status_akses"], -1);
      var cIdLock = arbCol(["Kunci Identitas", "Status Identitas", "kunci_identitas", "identity_status"], -1);
      var cRaporLock = arbCol(["Kunci Rapor", "Kunci Upload Rapor", "Status Rapor", "kunci_rapor", "rapor_status"], -1);
      var cAnLock = arbCol(["Kunci Analisis", "Status Analisis", "kunci_analisis", "analisis_lock"], -1);
      var cAnNote = arbCol(["Keterangan Analisis", "Catatan Analisis", "keterangan_analisis", "analisis_note"], -1);
      var cNama = arbCol(["Nama Sekolah", "nama_sekolah"], -1);
      var cUser = arbCol(["Username", "user"], -1);
      var cHash = arbCol(["Password Hash", "password_hash", "pass_hash"], -1);
      var cPass = arbCol(["Password", "pass"], -1);

      var arbList = [];
      for (var ai = 1; ai < arbValues.length; ai++) {
        var ar = arbValues[ai];
        var aId = String(ar[cId] || "").trim();
        if (!aId) continue;
        var aUrl = cUrl < ar.length ? String(ar[cUrl] || "").trim() : "";
        var aGas = (cGas >= 0 && cGas < ar.length) ? String(ar[cGas] || "").trim() : "";
        var aStatRaw = (cStat >= 0 && cStat < ar.length) ? String(ar[cStat] || "").trim().toLowerCase() : "";
        var aIdLockRaw = (cIdLock >= 0 && cIdLock < ar.length) ? String(ar[cIdLock] || "").trim().toLowerCase() : "";
        var aRaporLockRaw = (cRaporLock >= 0 && cRaporLock < ar.length) ? String(ar[cRaporLock] || "").trim().toLowerCase() : "";
        var aAnLockRaw = (cAnLock >= 0 && cAnLock < ar.length) ? String(ar[cAnLock] || "").trim() : "";
        var aAnNoteRaw = (cAnNote >= 0 && cAnNote < ar.length) ? String(ar[cAnNote] || "").trim() : "";
        var normalizedRaporRaw = "";
        if (aRaporLockRaw === "unlocked" || aRaporLockRaw === "terbuka" || aRaporLockRaw === "open" || aRaporLockRaw === "buka") {
          normalizedRaporRaw = "unlocked";
        } else if (aRaporLockRaw === "locked" || aRaporLockRaw === "terkunci" || aRaporLockRaw === "tutup") {
          normalizedRaporRaw = "locked";
        }
        arbList.push({
          "ID Sekolah": aId,
          "Nama Sekolah": (cNama >= 0 && cNama < ar.length) ? String(ar[cNama] || "").trim() : aId,
          "Wilayah": cWil < ar.length ? String(ar[cWil] || "").trim() : "",
          "Tipe": cTip < ar.length ? String(ar[cTip] || "").trim() : "",
          "URL": aUrl,
          "URL GAS": aGas,
          "Status": (aStatRaw === "locked" || aStatRaw === "terkunci") ? "locked" : "active",
          "Kunci Identitas": (aIdLockRaw === "unlocked" || aIdLockRaw === "terbuka" || aIdLockRaw === "open" || aIdLockRaw === "buka") ? "unlocked" : "locked",
          "Kunci Rapor": normalizedRaporRaw,
          "Kunci Analisis": aAnLockRaw,
          "Keterangan Analisis": aAnNoteRaw,
          "Username": (cUser >= 0 && cUser < ar.length) ? String(ar[cUser] || "").trim() : "",
          "Password Hash": (cHash >= 0 && cHash < ar.length) ? String(ar[cHash] || "").trim() : "",
          "Password": (cPass >= 0 && cPass < ar.length) ? String(ar[cPass] || "").trim() : ""
        });
      }
      return jsonOut({ success: true, data: arbList });
    }

    if (action === "setArbSchoolStatus") {
      var arbTargetId = String(body.schoolIdTarget || "").trim().toLowerCase();
      var arbLocking = String(body.status || "").toLowerCase() === "locked";
      var arbStatusCol = ensureColumnHeader(sheets.shArb, "Status");
      var aVals = sheets.shArb.getDataRange().getValues();
      var aUpdated = 0;
      for (var arIdx = 1; arIdx < aVals.length; arIdx++) {
        var aRowId = String(aVals[arIdx][0] || "").trim().toLowerCase();
        if (!aRowId) continue;
        if (arbTargetId === "*" || arbTargetId === "all" || aRowId === arbTargetId) {
          var arbCell = sheets.shArb.getRange(arIdx + 1, arbStatusCol);
          if (arbLocking) {
            arbCell.setValue("locked");
          } else {
            arbCell.clearContent();
          }
          aUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: arbLocking
          ? "Tulisan 'locked' ditulis ke LINK ARB (" + aUpdated + " sekolah)."
          : "Tulisan 'locked' dihapus dari LINK ARB (" + aUpdated + " sekolah)."
      });
    }

    if (action === "setArbIdentityStatus") {
      var idTarget = String(body.schoolIdTarget || "").trim().toLowerCase();
      var unlockIdentity = String(body.identityStatus || "").toLowerCase() === "unlocked";
      var idLockCol = ensureColumnHeader(sheets.shArb, "Kunci Identitas");
      var idVals = sheets.shArb.getDataRange().getValues();
      var idUpdated = 0;
      for (var idIdx = 1; idIdx < idVals.length; idIdx++) {
        var idRowKey = String(idVals[idIdx][0] || "").trim().toLowerCase();
        if (!idRowKey) continue;
        if (idTarget === "*" || idTarget === "all" || idRowKey === idTarget) {
          var idLockCell = sheets.shArb.getRange(idIdx + 1, idLockCol);
          if (unlockIdentity) {
            idLockCell.setValue("unlocked");
          } else {
            idLockCell.clearContent();
          }
          idUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: unlockIdentity
          ? "Kunci identitas sekolah dibuka di LINK ARB (" + idUpdated + " sekolah)."
          : "Kunci identitas sekolah ditutup/dikunci kembali di LINK ARB (" + idUpdated + " sekolah)."
      });
    }

    if (action === "setArbRaporStatus") {
      var rpTarget = String(body.schoolIdTarget || "").trim().toLowerCase();
      var unlockRapor = String(body.raporStatus || "").toLowerCase() === "unlocked";
      var rpLockCol = ensureColumnHeader(sheets.shArb, "Kunci Rapor");
      var rpVals = sheets.shArb.getDataRange().getValues();
      var rpUpdated = 0;
      for (var rpIdx = 1; rpIdx < rpVals.length; rpIdx++) {
        var rpRowKey = String(rpVals[rpIdx][0] || "").trim().toLowerCase();
        if (!rpRowKey) continue;
        if (rpTarget === "*" || rpTarget === "all" || rpRowKey === rpTarget) {
          var rpLockCell = sheets.shArb.getRange(rpIdx + 1, rpLockCol);
          rpLockCell.setValue(unlockRapor ? "unlocked" : "locked");
          rpUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: unlockRapor
          ? "Upload Rapor Pendidikan dibuka di LINK ARB (" + rpUpdated + " sekolah)."
          : "Upload Rapor Pendidikan dikunci di LINK ARB (" + rpUpdated + " sekolah)."
      });
    }

    if (action === "setArbAnalisisLock") {
      var anTarget = String(body.schoolIdTarget || "").trim().toLowerCase();
      var anLocksStr = String(body.analisisLocksText || "").trim();
      var anNoteStr = String(body.analisisLockNote || "").trim();
      var colAnLock = ensureColumnHeader(sheets.shArb, "Kunci Analisis");
      var colAnNote = ensureColumnHeader(sheets.shArb, "Keterangan Analisis");
      var anVals = sheets.shArb.getDataRange().getValues();
      var anUpdated = 0;
      for (var anIdx = 1; anIdx < anVals.length; anIdx++) {
        var anRowKey = String(anVals[anIdx][0] || "").trim().toLowerCase();
        if (!anRowKey) continue;
        if (anTarget === "*" || anTarget === "all" || anRowKey === anTarget) {
          var anLockCell = sheets.shArb.getRange(anIdx + 1, colAnLock);
          var anNoteCell = sheets.shArb.getRange(anIdx + 1, colAnNote);
          if (anLocksStr) {
            anLockCell.setValue(anLocksStr);
          } else {
            anLockCell.clearContent();
          }
          if (anNoteStr) {
            anNoteCell.setValue(anNoteStr);
          } else {
            anNoteCell.clearContent();
          }
          anUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: "Pengaturan Kunci Analisis tersimpan ke LINK ARB (" + anUpdated + " sekolah)."
      });
    }

    if (action === "updateArbSchoolInPortal") {
      var sObj = body.school || {};
      var targetCode = String(sObj.id || "").trim();
      var matchCode = String(body.previousId || targetCode).trim();
      if (!targetCode) return jsonOut({ success: false, message: "ID Sekolah wajib diisi." });
      var colStat = ensureColumnHeader(sheets.shArb, "Status");
      var colIdLock = ensureColumnHeader(sheets.shArb, "Kunci Identitas");
      var colRaporLockUpd = ensureColumnHeader(sheets.shArb, "Kunci Rapor");
      var colAnLockUpd = ensureColumnHeader(sheets.shArb, "Kunci Analisis");
      var colAnNoteUpd = ensureColumnHeader(sheets.shArb, "Keterangan Analisis");
      var colUser = ensureColumnHeader(sheets.shArb, "Username");
      var colHash = ensureColumnHeader(sheets.shArb, "Password Hash");
      var colNama = ensureColumnHeader(sheets.shArb, "Nama Sekolah");
      var aRows = sheets.shArb.getDataRange().getValues();
      var aHeaders = aRows[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var existingColGas = aHeaders.indexOf("url gas") + 1;
      var existingColPass = aHeaders.indexOf("password") + 1;
      var foundRow = -1;
      for (var rIdx = 1; rIdx < aRows.length; rIdx++) {
        if (String(aRows[rIdx][0] || "").trim().toLowerCase() === matchCode.toLowerCase()) {
          foundRow = rIdx + 1;
          break;
        }
      }
      if (foundRow === -1) {
        foundRow = Math.max(2, aRows.length + 1);
      }
      sheets.shArb.getRange(foundRow, 1).setValue(targetCode);
      if (sObj.wilayah !== undefined) sheets.shArb.getRange(foundRow, 2).setValue(sObj.wilayah || "");
      if (sObj.tipe !== undefined) sheets.shArb.getRange(foundRow, 3).setValue(sObj.tipe || "SD");
      if (sObj.webUrl && sObj.gasApiUrl) {
        sheets.shArb.getRange(foundRow, 4).setValue(sObj.webUrl);
        var gasCol = existingColGas > 0 ? existingColGas : ensureColumnHeader(sheets.shArb, "URL GAS");
        sheets.shArb.getRange(foundRow, gasCol).setValue(sObj.gasApiUrl);
      } else if (sObj.gasApiUrl !== undefined) {
        if (existingColGas > 0) {
          sheets.shArb.getRange(foundRow, existingColGas).setValue(sObj.gasApiUrl || "");
        } else {
          sheets.shArb.getRange(foundRow, 4).setValue(sObj.gasApiUrl || "");
        }
      }
      if (sObj.namaSekolah) sheets.shArb.getRange(foundRow, colNama).setValue(sObj.namaSekolah);
      if (sObj.username) sheets.shArb.getRange(foundRow, colUser).setValue(String(sObj.username).trim());
      if (sObj.passwordHash) {
        sheets.shArb.getRange(foundRow, colHash).setValue(String(sObj.passwordHash).trim());
        if (existingColPass > 0) sheets.shArb.getRange(foundRow, existingColPass).clearContent();
      }
      var statCell = sheets.shArb.getRange(foundRow, colStat);
      if (sObj.status === "locked") {
        statCell.setValue("locked");
      } else {
        statCell.clearContent();
      }
      var idLockCellUpd = sheets.shArb.getRange(foundRow, colIdLock);
      if (sObj.identityLocked === false) {
        idLockCellUpd.setValue("unlocked");
      } else {
        idLockCellUpd.clearContent();
      }
      if (sObj.raporUploadLocked !== undefined) {
        var rpLockCellUpd = sheets.shArb.getRange(foundRow, colRaporLockUpd);
        rpLockCellUpd.setValue(sObj.raporUploadLocked === false ? "unlocked" : "locked");
      }
      if (sObj.analisisLocks !== undefined) {
        var anKeys = ["honor", "gugus", "workshop", "buku", "sarpras"];
        var activeAn = [];
        for (var ak = 0; ak < anKeys.length; ak++) {
          if (sObj.analisisLocks && sObj.analisisLocks[anKeys[ak]]) activeAn.push(anKeys[ak]);
        }
        var anCellUpd = sheets.shArb.getRange(foundRow, colAnLockUpd);
        if (activeAn.length > 0) anCellUpd.setValue(activeAn.join(","));
        else anCellUpd.clearContent();
      }
      if (sObj.analisisLockNote !== undefined) {
        var noteCellUpd = sheets.shArb.getRange(foundRow, colAnNoteUpd);
        if (String(sObj.analisisLockNote || "").trim()) noteCellUpd.setValue(String(sObj.analisisLockNote).trim());
        else noteCellUpd.clearContent();
      }
      return jsonOut({ success: true, message: "Data " + targetCode + " tersinkron ke tab LINK ARB Portal Bosmart." });
    }

    if (action === "deleteArbSchoolInPortal") {
      var delId = String(body.schoolId || "").trim().toLowerCase();
      if (!delId) return jsonOut({ success: false, message: "ID Sekolah wajib diisi." });
      var dRows = sheets.shArb.getDataRange().getValues();
      for (var dIdx = dRows.length - 1; dIdx >= 1; dIdx--) {
        if (String(dRows[dIdx][0] || "").trim().toLowerCase() === delId) {
          sheets.shArb.deleteRow(dIdx + 1);
          return jsonOut({ success: true, message: "Sekolah dihapus dari LINK ARB Portal Bosmart." });
        }
      }
      return jsonOut({ success: true, message: "Sekolah tidak ditemukan di LINK ARB." });
    }

    if (action === "getCendekiaSchools") {
      var cenValues = sheets.shCendekia.getDataRange().getValues();
      if (cenValues.length <= 1) return jsonOut({ success: true, data: [] });
      var cenHeaders = cenValues[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var cenCol = function(names, fb) {
        for (var k = 0; k < names.length; k++) {
          var idx = cenHeaders.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fb;
      };
      var ccId = cenCol(["ID Sekolah", "id_sekolah", "id"], 0);
      var ccWil = cenCol(["Wilayah"], 1);
      var ccTip = cenCol(["Tipe", "jenjang"], 2);
      var ccUrl = cenCol(["URL", "url web", "website"], 3);
      var ccGas = cenCol(["URL GAS", "URL_GAS_EXEC", "URL_GAS", "GAS_URL", "URL LIBRARY", "API_URL"], -1);
      var ccStat = cenCol(["Status", "status_akses"], -1);
      var ccNama = cenCol(["Nama Sekolah", "nama_sekolah"], -1);
      var ccNpsn = cenCol(["NPSN"], -1);
      var ccUser = cenCol(["Username", "user"], -1);
      var ccHash = cenCol(["Password Hash", "password_hash", "pass_hash"], -1);
      var ccPass = cenCol(["Password", "pass"], -1);

      var cenList = [];
      for (var ci = 1; ci < cenValues.length; ci++) {
        var cr = cenValues[ci];
        var cIdVal = String(cr[ccId] || "").trim();
        var cUrlVal = ccUrl < cr.length ? String(cr[ccUrl] || "").trim() : "";
        var cGasVal = (ccGas >= 0 && ccGas < cr.length) ? String(cr[ccGas] || "").trim() : "";
        var cNamaVal = (ccNama >= 0 && ccNama < cr.length) ? String(cr[ccNama] || "").trim() : "";
        if (!cIdVal && !cNamaVal && !cUrlVal && !cGasVal) continue;
        var resolvedId = cIdVal || cNamaVal || ("SEKOLAH-" + (ci < 10 ? "0" + ci : String(ci)));
        var cStatRaw = (ccStat >= 0 && ccStat < cr.length) ? String(cr[ccStat] || "").trim().toLowerCase() : "";
        cenList.push({
          "ID Sekolah": resolvedId,
          "Nama Sekolah": cNamaVal || resolvedId,
          "Wilayah": ccWil < cr.length ? String(cr[ccWil] || "").trim() : "",
          "Tipe": ccTip < cr.length ? String(cr[ccTip] || "").trim() : "",
          "NPSN": (ccNpsn >= 0 && ccNpsn < cr.length) ? String(cr[ccNpsn] || "").trim() : "",
          "URL": cUrlVal,
          "URL GAS": cGasVal,
          "Status": (cStatRaw === "locked" || cStatRaw === "terkunci") ? "locked" : "active",
          "Username": (ccUser >= 0 && ccUser < cr.length) ? String(cr[ccUser] || "").trim() : "",
          "Password Hash": (ccHash >= 0 && ccHash < cr.length) ? String(cr[ccHash] || "").trim() : "",
          "Password": (ccPass >= 0 && ccPass < cr.length) ? String(cr[ccPass] || "").trim() : ""
        });
      }
      return jsonOut({ success: true, data: cenList });
    }

    if (action === "setCendekiaSchoolStatus") {
      var cenTargetId = String(body.schoolIdTarget || "").trim().toLowerCase();
      var cenLocking = String(body.status || "").toLowerCase() === "locked";
      var cenStatusCol = ensureColumnHeader(sheets.shCendekia, "Status");
      var cVals = sheets.shCendekia.getDataRange().getValues();
      var cUpdated = 0;
      for (var crIdx = 1; crIdx < cVals.length; crIdx++) {
        var cRowId = String(cVals[crIdx][0] || "").trim().toLowerCase();
        if (!cRowId) continue;
        if (cenTargetId === "*" || cenTargetId === "all" || cRowId === cenTargetId) {
          var cenCell = sheets.shCendekia.getRange(crIdx + 1, cenStatusCol);
          if (cenLocking) {
            cenCell.setValue("locked");
          } else {
            cenCell.clearContent();
          }
          cUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: cenLocking
          ? "Tulisan 'locked' ditulis ke LINK CENDEKIA (" + cUpdated + " sekolah)."
          : "Tulisan 'locked' dihapus dari LINK CENDEKIA (" + cUpdated + " sekolah)."
      });
    }

    if (action === "updateCendekiaSchoolInPortal") {
      var cObj = body.school || {};
      var cTargetCode = String(cObj.id || "").trim();
      var cMatchCode = String(body.previousId || cTargetCode).trim();
      if (!cTargetCode) return jsonOut({ success: false, message: "ID Sekolah wajib diisi." });
      var cColStat = ensureColumnHeader(sheets.shCendekia, "Status");
      var cColNama = ensureColumnHeader(sheets.shCendekia, "Nama Sekolah");
      var cColNpsn = ensureColumnHeader(sheets.shCendekia, "NPSN");
      var cRows = sheets.shCendekia.getDataRange().getValues();
      var cHeaders = cRows[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var cExistingColGas = cHeaders.indexOf("url gas") + 1;
      var cFoundRow = -1;
      for (var crRowIdx = 1; crRowIdx < cRows.length; crRowIdx++) {
        if (String(cRows[crRowIdx][0] || "").trim().toLowerCase() === cMatchCode.toLowerCase()) {
          cFoundRow = crRowIdx + 1;
          break;
        }
      }
      if (cFoundRow === -1) {
        cFoundRow = Math.max(2, cRows.length + 1);
      }
      sheets.shCendekia.getRange(cFoundRow, 1).setValue(cTargetCode);
      if (cObj.wilayah !== undefined) sheets.shCendekia.getRange(cFoundRow, 2).setValue(cObj.wilayah || "");
      if (cObj.tipe !== undefined) sheets.shCendekia.getRange(cFoundRow, 3).setValue(cObj.tipe || "SD");
      if (cObj.webUrl && cObj.gasApiUrl) {
        sheets.shCendekia.getRange(cFoundRow, 4).setValue(cObj.webUrl);
        var cGasCol = cExistingColGas > 0 ? cExistingColGas : ensureColumnHeader(sheets.shCendekia, "URL GAS");
        sheets.shCendekia.getRange(cFoundRow, cGasCol).setValue(cObj.gasApiUrl);
      } else if (cObj.gasApiUrl !== undefined) {
        if (cExistingColGas > 0) {
          sheets.shCendekia.getRange(cFoundRow, cExistingColGas).setValue(cObj.gasApiUrl || "");
        } else {
          sheets.shCendekia.getRange(cFoundRow, 4).setValue(cObj.gasApiUrl || "");
        }
      } else if (cObj.webUrl !== undefined) {
        sheets.shCendekia.getRange(cFoundRow, 4).setValue(cObj.webUrl || "");
      }
      if (cObj.namaSekolah) sheets.shCendekia.getRange(cFoundRow, cColNama).setValue(cObj.namaSekolah);
      if (cObj.npsn !== undefined) sheets.shCendekia.getRange(cFoundRow, cColNpsn).setValue(cObj.npsn || "");
      var cStatCell = sheets.shCendekia.getRange(cFoundRow, cColStat);
      if (cObj.status === "locked") {
        cStatCell.setValue("locked");
      } else {
        cStatCell.clearContent();
      }
      return jsonOut({ success: true, message: "Data " + cTargetCode + " tersinkron ke tab LINK CENDEKIA Portal Bosmart." });
    }

    if (action === "deleteCendekiaSchoolInPortal") {
      var cDelId = String(body.schoolId || "").trim().toLowerCase();
      if (!cDelId) return jsonOut({ success: false, message: "ID Sekolah wajib diisi." });
      var cDelRows = sheets.shCendekia.getDataRange().getValues();
      for (var cDelIdx = cDelRows.length - 1; cDelIdx >= 1; cDelIdx--) {
        if (String(cDelRows[cDelIdx][0] || "").trim().toLowerCase() === cDelId) {
          sheets.shCendekia.deleteRow(cDelIdx + 1);
          return jsonOut({ success: true, message: "Sekolah dihapus dari LINK CENDEKIA Portal Bosmart." });
        }
      }
      return jsonOut({ success: true, message: "Sekolah tidak ditemukan di LINK CENDEKIA." });
    }

    return jsonOut({ success: false, message: "Action tidak dikenali: " + action });
  } catch (err) {
    return jsonOut({ success: false, message: err.toString() });
  }
}

function readConfigMap(sheet) {
  var rows = sheet.getDataRange().getValues();
  var map = {};
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0]) map[String(rows[i][0])] = rows[i][1];
  }
  return map;
}

function writeConfigValue(sheet, key, value) {
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === key) {
      sheet.getRange(i + 1, 2).setValue(value);
      return;
    }
  }
  sheet.appendRow([key, value]);
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
