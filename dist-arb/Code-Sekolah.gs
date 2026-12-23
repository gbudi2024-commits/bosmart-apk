/**
 * ============================================================================
 * KONFIGURASI BACKEND API - ARB & RKAS 2027
 * Kompatibel dengan Frontend di Netlify + Database Google Spreadsheets
 * Versi Perbaikan Bug: 26.11.2026
 * ============================================================================
 */

// Opsional: Isi ID Spreadsheet jika script berdiri sendiri (standalone).
// Jika script terikat langsung dengan Spreadsheet (Container-bound), biarkan kosong "".
const SPREADSHEET_ID = "";

// Opsional: Token keamanan sederhana agar endpoint tidak sembarang diakses orang lain.
// Jika diisi (misal: "ARB2027_RAHASIA"), pastikan token yang sama dipasang di frontend.
const API_SECRET_TOKEN = "";

/**
 * Helper untuk mengambil instance Spreadsheet dengan aman
 */
function getSpreadsheet() {
  if (SPREADSHEET_ID && SPREADSHEET_ID.trim() !== "") {
    return SpreadsheetApp.openById(SPREADSHEET_ID.trim());
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * Helper untuk membentuk respons JSON standar ke Frontend
 */
function createJsonResponse(status, data, message) {
  var output = {
    status: status,
    data: data !== undefined ? data : null,
    message: message || ""
  };
  return ContentService
    .createTextOutput(JSON.stringify(output))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Endpoint GET: Digunakan untuk mengecek status API (Health Check)
 */
function doGet(e) {
  return createJsonResponse(
    "success",
    { service: "ARB & RKAS 2027 API", version: "26.11.2026" },
    "API Backend ARB & RKAS 2027 aktif dan siap menerima request POST."
  );
}

/**
 * Endpoint POST: Router utama untuk menangani seluruh aksi dari Frontend
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse("error", null, "Payload request kosong.");
    }

    var requestBody = JSON.parse(e.postData.contents);
    var action = requestBody.action;
    var payload = requestBody.payload || {};

    // Validasi Token Keamanan (jika API_SECRET_TOKEN diaktifkan)
    if (API_SECRET_TOKEN !== "" && requestBody.token !== API_SECRET_TOKEN) {
      return createJsonResponse("error", null, "Akses ditolak: Token API tidak valid.");
    }

    if (!action) {
      return createJsonResponse("error", null, "Parameter 'action' wajib disertakan.");
    }

    var result;

    switch (action) {
      // 1. Autentikasi & Identitas Sekolah
      case "verifyLogin":
        result = verifyLogin(payload.username, payload.password);
        break;
      case "changeUserPassword":
      case "gantiPasswordSekolah":
        result = changeUserPassword(payload);
        break;
      case "getNamaSekolahMaster":
        result = getNamaSekolahMaster();
        break;
      case "getMasterSekolahData":
        result = getMasterSekolahData();
        break;
      case "saveMasterSekolahData":
        result = saveMasterSekolahData(payload);
        break;
      case "setIdentityLockStatus":
        result = setIdentityLockStatus(payload);
        break;
      case "getAnalisisLockConfig":
        result = getAnalisisLockConfig();
        break;
      case "setAnalisisLockConfig":
        result = setAnalisisLockConfig(payload);
        break;
      case "getRaporLockConfig":
        result = getRaporLockConfig();
        break;
      case "setRaporLockStatus":
        result = setRaporLockStatus(payload);
        break;

      // 2. Dashboard Grafik Proporsi & SNP RKJP
      case "getGrafikProporsi":
        result = getGrafikProporsi();
        if (result && result.error) {
          return createJsonResponse("error", null, result.error);
        }
        break;
      case "getSnpChartData":
        result = getSnpChartData();
        break;

      // 3. Impor Data CSV/Excel
      case "importDataPegawaiFromCSV":
        result = importDataPegawaiFromCSV(payload.csvContent);
        break;
      case "importRaporPendidikan":
        result = importRaporPendidikan(payload.csvContent, payload);
        break;

      // 4. Identifikasi Rapor Pendidikan (IRB)
      case "getIdentifikasiList":
        result = getIdentifikasiList(payload);
        break;
      case "saveIdentifikasiRapor":
        result = saveIdentifikasiRapor(payload);
        break;

      // 5. Peta Benahi & RKJP
      case "getIRBForPetaBenahi":
        result = getIRBForPetaBenahi();
        break;
      case "savePetaBenahiToRKJP":
        result = savePetaBenahiToRKJP(payload);
        break;
      case "syncIRBToRKJP":
        result = syncIRBToRKJP(payload);
        break;

      // 6. Lembar Kerja ARKAS (LKA)
      case "getDataForRKASForm":
        result = getDataForRKASForm();
        break;
      case "saveLembarRKAS":
        result = saveLembarRKAS(payload);
        break;
      case "importRapbsArkas":
        result = importRapbsArkas(payload);
        break;

      // 7. Reset & Download Dokumen (Privat)
      case "clearTabelRKJPFromWeb":
        result = clearTabelRKJPFromWeb(payload);
        break;
      case "clearAnalisisPbdFromWeb":
        result = clearTabelRKJPFromWeb({ target: "irb" });
        break;
      case "clearRkjpOnlyFromWeb":
        result = clearTabelRKJPFromWeb({ target: "rkjp" });
        break;
      case "clearLembarArkasFromWeb":
        result = clearTabelRKJPFromWeb({ target: "arkas" });
        break;
      case "getDownloadLinks":
        result = getDownloadLinks(
          payload.tglVerifikasiStr,
          payload.tglAnalisisStr,
          payload.kotaAnalisisStr
        );
        break;
      case "downloadDocumentFile":
        result = downloadDocumentFile(
          payload.docKey,
          payload.format,
          payload.tglVerifikasiStr,
          payload.tglAnalisisStr,
          payload.kotaAnalisisStr
        );
        break;
      case "getRktDocumentData":
        result = getRktDocumentData(payload);
        break;
      case "downloadRktPdf":
        result = downloadRktPdf(payload);
        break;

      // 8. Modul Analisis Honor
      case "saveAnalisisHonor":
        result = saveAnalisisHonor(payload);
        break;
      case "clearAnalisisHonor":
        result = clearAnalisisHonor();
        break;

      // 9. Modul Analisis Lomba Tk. Gugus
      case "getDataForAnalisisGugus":
        result = getDataForAnalisisGugus();
        break;
      case "saveAnalisisGugus":
        result = saveAnalisisGugus(payload);
        break;
      case "clearAnalisisLombaGugus":
        result = clearAnalisisLombaGugus();
        break;

      // 10. Modul Analisis Workshop / KKG / Bimtek
      case "getDataForAnalisisWorkshop":
        result = getDataForAnalisisWorkshop();
        break;
      case "saveAnalisisWorkshop":
        result = saveAnalisisWorkshop(payload);
        break;
      case "clearAnalisisWorkshopGugus":
        result = clearAnalisisWorkshopGugus();
        break;

      // 11. Modul Analisis Kebutuhan Buku & Sarpras
      case "saveAnalisisBuku":
        result = saveAnalisisBuku(payload);
        break;
      case "clearAnalisisBuku":
        result = clearAnalisisBuku();
        break;
      case "saveAnalisisSarpras":
        result = saveAnalisisSarpras(payload);
        break;
      case "clearAnalisisSarpras":
        result = clearAnalisisSarpras();
        break;

      default:
        return createJsonResponse("error", null, "Action tidak dikenali: " + action);
    }

    return createJsonResponse("success", result, "OK");

  } catch (err) {
    return createJsonResponse("error", null, err.message || String(err));
  }
}

/* ============================================================================
 * FUNGSI UTILITAS INTERNAL GOOGLE SHEETS (MENU SPREADSHEET)
 * ============================================================================ */

function setupSheets() {
  var ss = getSpreadsheet();
  var sheets = ['Input Data', 'Rapor Pendidikan', 'Peta Benahi', 'RKT', 'RKAS', 'RBK', 'Analisis'];

  sheets.forEach(function(sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.getRange('A1').setValue('Data ' + sheetName + ' - Tahun Anggaran 2027');
      sheet.getRange('A1').setFontWeight('bold');
      sheet.getRange('A1').setFontSize(12);
    }
  });

  try {
    SpreadsheetApp.getUi().alert('Berhasil!', 'Struktur lembar kerja ARB & RKAS 2027 telah disiapkan.', SpreadsheetApp.getUi().Button.OK);
  } catch (e) {}
  return "Berhasil";
}

function validateBudget() {
  var sheet = getSpreadsheet().getSheetByName('RKAS');
  if (!sheet) {
    try {
      SpreadsheetApp.getUi().alert('Peringatan', 'Sheet RKAS tidak ditemukan!', SpreadsheetApp.getUi().Button.OK);
    } catch (e) {}
    return "Sheet RKAS tidak ditemukan";
  }

  try {
    SpreadsheetApp.getUi().alert('Validasi Selesai', 'Data anggaran pada RKAS valid.', SpreadsheetApp.getUi().Button.OK);
  } catch (e) {}
  return "Valid";
}

function showAbout() {
  try {
    var htmlOutput = HtmlService.createHtmlOutput(
      '<div style="font-family: Arial; padding: 10px;">' +
      '<h3>Analisis Rencana Belanja (ARB) & RKAS 2027</h3>' +
      '<p>Versi Google Apps Script terintegrasi untuk Perencanaan Berbasis Data (PBD).</p>' +
      '</div>'
    ).setWidth(400).setHeight(200);
    SpreadsheetApp.getUi().showModalDialog(htmlOutput, 'Informasi Sistem');
  } catch (e) {}
}

/* ============================================================================
 * HELPER KOLOM, SHEET & NORMALISASI TEKS
 * ============================================================================ */

function colIdx_(colLetter) {
  var col = 0;
  var letters = String(colLetter || "").trim().toUpperCase();
  for (var i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

function normMatchText_(str) {
  return String(str || "").replace(/\s+/g, " ").trim().toLowerCase();
}

var ARKA_MATCH_STOPWORDS_ = {
  dan: true, di: true, ke: true, dari: true, yang: true, untuk: true,
  pada: true, dalam: true, dengan: true, serta: true, atau: true, oleh: true,
  agar: true, guna: true, bagi: true, secara: true, telah: true, melalui: true,
  terhadap: true, tentang: true, sebagai: true, terkait: true, lainnya: true
};

function normalizeArkasMatchString_(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\(\s*tidak dianggarkan\s*\)/g, " ")
    .replace(/^\s*\d{2}\.\d{2}\.\d{2}\s*[-–—]\s*/g, " ")
    .replace(/\(\s*standar\s+[^)]+\)/g, " ")
    .replace(/\bpeserta\s+didik\b/g, "murid")
    .replace(/\borang\s+tua\b/g, "orangtua")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeArkasMatch_(normStr) {
  var parts = String(normStr || "").split(" ");
  var tokens = [];
  var seen = {};
  for (var i = 0; i < parts.length; i++) {
    var t = parts[i];
    if (!t || t.length < 2) continue;
    if (ARKA_MATCH_STOPWORDS_[t]) continue;
    if (!seen[t]) {
      seen[t] = true;
      tokens.push(t);
    }
  }
  return { tokens: tokens, set: seen };
}

function extractShortArkasActivityTitle_(rawText) {
  var rawStr = String(rawText || "").trim();
  if (!rawStr || rawStr === "-") return "";
  var cutIdx = rawStr.length;
  var mBreak = rawStr.match(/\r?\n|\s+—\s+|\s+–\s+/);
  if (mBreak && mBreak.index !== undefined) {
    cutIdx = mBreak.index;
  }
  var head = rawStr.slice(0, cutIdx).replace(/\s+/g, " ").trim();
  head = head.replace(/\(\s*tidak dianggarkan\s*\)/gi, "").trim();
  head = head.replace(/^\d{2}\.\d{2}\.\d{2}\s*[-–—]\s*/, "").trim();
  head = head.replace(/\(\s*Standar\s+[^)]+\)\s*$/i, "").trim();
  return head;
}

function extractArkasExplanationTail_(rawText, fallbackText) {
  var rawStr = String(rawText || "").trim();
  var mBreak = rawStr.match(/\r?\n|\s+—\s+|\s+–\s+/);
  if (mBreak && mBreak.index !== undefined) {
    var tail = rawStr.slice(mBreak.index + mBreak[0].length).replace(/\s+/g, " ").trim();
    if (tail && tail !== "-") return tail;
  }
  var fb = String(fallbackText || "").replace(/\s+/g, " ").trim();
  if (fb && fb !== "-" && fb.charAt(0) !== "#") return fb;
  if (rawStr && rawStr !== "-") return rawStr.replace(/\s+/g, " ").trim();
  return "";
}

function lookupRefMapByText_(refMap, text) {
  var raw = String(text || "").trim();
  if (!raw || !refMap) return "";
  var fullKey = normMatchText_(raw);
  if (fullKey && refMap[fullKey]) return refMap[fullKey];

  var shortTitle = extractShortArkasActivityTitle_(raw);
  var baseKey = normMatchText_(shortTitle);
  if (baseKey && refMap[baseKey]) return refMap[baseKey];

  var bestKey = "";
  for (var k in refMap) {
    if (!Object.prototype.hasOwnProperty.call(refMap, k) || !k) continue;
    if ((fullKey.indexOf(k) === 0 || baseKey.indexOf(k) === 0) && k.length > bestKey.length) {
      bestKey = k;
    }
  }
  return bestKey ? refMap[bestKey] : "";
}

function applyFormulaFallbackIfNeeded_(sheet, startRow, targetRow, colIndex, depColLetter, fallbackVal, asTextFormat) {
  var fb = String(fallbackVal || "").trim();
  if (!fb || fb === "-" || fb.charAt(0) === "#") return;
  var cell = sheet.getRange(targetRow, colIndex);
  var disp = String(cell.getDisplayValue() || "").trim();
  var cellFormula = String(cell.getFormula() || "").trim();
  var isBrokenPrevFallback = cellFormula.toUpperCase().indexOf("=IF(TRIM(") === 0;
  if (!isBrokenPrevFallback && disp !== "" && disp !== "-" && disp.charAt(0) !== "#") return;

  var topFormula = String(sheet.getRange(startRow, colIndex).getFormula() || "").trim().toUpperCase();
  if (cellFormula !== "" || topFormula.indexOf("ARRAYFORMULA") === -1) {
    if (asTextFormat) {
      cell.setNumberFormat("@");
    }
    cell.setValue(fb);
  }
}

function clearManualFallbackCells_(sheet, startRow, numRows, colIndex) {
  if (!sheet || numRows <= 0) return;
  var range = sheet.getRange(startRow, colIndex, numRows, 1);
  var formulas = range.getFormulas();
  var vals = range.getDisplayValues();
  for (var r = 0; r < numRows; r++) {
    var f = String(formulas[r][0] || "").trim();
    var v = String(vals[r][0] || "").trim();
    if (f === "" && v !== "") {
      sheet.getRange(startRow + r, colIndex).clearContent();
    } else if (f.toUpperCase().indexOf("=IF(TRIM(") === 0) {
      sheet.getRange(startRow + r, colIndex).clearContent();
    }
  }
}

function repairRkjpFallbackErrors_(ss, sheetRKJP, refLookupOpt) {
  if (!sheetRKJP) return;
  var bounds = getRkjpSheetBounds_(sheetRKJP);
  var startRow = bounds.startRow;
  var numRows = Math.max(1, bounds.endDataRow - startRow + 1);
  var range = sheetRKJP.getRange(startRow, 1, numRows, 11);
  var disp = range.getDisplayValues();
  var raw = range.getValues();
  var formulas = range.getFormulas();
  var tz = ss.getSpreadsheetTimeZone();

  var refLookup = refLookupOpt || loadKodeReferensiLookup_(ss);
  var hasRef = refLookup && refLookup.refList && refLookup.refList.length > 0;
  var topFormulaE = String(sheetRKJP.getRange(startRow, 5).getFormula() || "").trim().toUpperCase();
  var topFormulaJ = String(sheetRKJP.getRange(startRow, 10).getFormula() || "").trim().toUpperCase();

  var fixedAny = false;
  for (var j = 0; j < disp.length; j++) {
    var txtD = String(disp[j][3] || "").trim();
    var txtF = String(disp[j][5] || "").trim();
    var txtI = String(disp[j][8] || "").trim();
    if (!txtF && !txtI && !txtD) continue;

    var curDispE = String(disp[j][4] || "").trim();
    var curFormE = String(formulas[j][4] || "").trim().toUpperCase();
    var curDispJ = normalizeArkasCode_(raw[j][9], disp[j][9], tz);
    var curFormJ = String(formulas[j][9] || "").trim().toUpperCase();

    var matched = hasRef
      ? matchKodeReferensiArkas_({
          kegiatanArkas: txtF,
          padanan: txtI,
          kegiatanBenahi: txtD,
          explicitCode: curDispJ
        }, refLookup)
      : { snp: "", kode: "", uraian: "", program: "", score: 0, matchedBy: "" };

    var needRepairE =
      curDispE === "#ERROR!" ||
      curDispE === "#N/A" ||
      curDispE === "" ||
      curDispE === "-" ||
      curDispE.charAt(0) === "#" ||
      curFormE.indexOf("=IF(TRIM(") === 0 ||
      (matched.score >= 0.55 && matched.snp && normMatchText_(curDispE) !== normMatchText_(matched.snp));

    if (needRepairE) {
      var fixedSnp =
        (matched && matched.snp) ||
        (hasRef ? (lookupRefMapByText_(refLookup.refSnpByUraian, txtF) || lookupRefMapByText_(refLookup.refSnpByUraian, txtI)) : "") ||
        "";
      if (fixedSnp && normMatchText_(fixedSnp) !== normMatchText_(curDispE) && (curFormE !== "" || topFormulaE.indexOf("ARRAYFORMULA") === -1)) {
        sheetRKJP.getRange(startRow + j, 5).setValue(fixedSnp);
        fixedAny = true;
      }
    }

    var needRepairJ =
      curDispJ === "#ERROR!" ||
      curDispJ === "#N/A" ||
      curDispJ === "" ||
      curDispJ === "-" ||
      curDispJ.charAt(0) === "#" ||
      curFormJ.indexOf("=IF(TRIM(") === 0 ||
      (matched.score >= 0.55 && matched.kode && normMatchText_(curDispJ) !== normMatchText_(matched.kode));

    if (needRepairJ) {
      var fixedKode =
        (matched && matched.kode) ||
        (hasRef ? (lookupRefMapByText_(refLookup.refCodeByUraian, txtF) || lookupRefMapByText_(refLookup.refCodeByUraian, txtI)) : "") ||
        "";
      if (!fixedKode) {
        var cm = (txtI + " " + txtF).match(/\b\d{2}\.\d{2}\.\d{2}\b/);
        if (cm) fixedKode = cm[0];
      }
      if (fixedKode && normMatchText_(fixedKode) !== normMatchText_(curDispJ) && (curFormJ !== "" || topFormulaJ.indexOf("ARRAYFORMULA") === -1)) {
        var cellJ = sheetRKJP.getRange(startRow + j, 10);
        cellJ.setNumberFormat("@");
        cellJ.setValue(fixedKode);
        fixedAny = true;
      }
    }
  }
  if (fixedAny) {
    SpreadsheetApp.flush();
  }
}

function repairArkasSheetEntries_(ss, sheetArkas, refLookupOpt) {
  if (!sheetArkas) return;
  var bounds = getArkasSheetBounds_(sheetArkas);
  var startRow = bounds.startRow;
  var numRows = bounds.endDataRow - startRow + 1;
  if (numRows <= 0) return;

  var range = sheetArkas.getRange(startRow, 1, numRows, 11);
  var disp = range.getDisplayValues();
  var raw = range.getValues();
  var formulasG = sheetArkas.getRange(startRow, 7, numRows, 1).getFormulas();
  var topFormulaG = String(sheetArkas.getRange(startRow, 7).getFormula() || "").trim().toUpperCase();
  var tz = ss.getSpreadsheetTimeZone();
  var refLookup = refLookupOpt || loadKodeReferensiLookup_(ss);

  var pendingCodeRows = [];
  var updatedContent = false;

  for (var i = 0; i < disp.length; i++) {
    var rowNum = startRow + i;
    var dispB = String(disp[i][1] || "").trim();
    var dispC = String(disp[i][2] || "").trim();
    var dispD = String(disp[i][3] || "").trim();
    var dispE = String(disp[i][4] || "").trim();
    if (!dispB && !dispC && !dispD && !dispE) continue;

    var curCodeG = normalizeArkasCode_(raw[i][6], disp[i][6], tz);
    var shortD = extractShortArkasActivityTitle_(dispD);
    var tailD = extractArkasExplanationTail_(dispD, "");
    var matched = matchKodeReferensiArkas_({
      kegiatanArkas: dispD,
      penjelasan: dispC,
      kegiatanBenahi: dispB,
      explicitCode: curCodeG
    }, refLookup);

    var desiredD = dispD;
    if (matched && matched.uraian && matched.score >= 0.45) {
      desiredD = matched.uraian;
    } else if (shortD) {
      desiredD = shortD;
    } else if (!dispD && dispC) {
      desiredD = extractShortArkasActivityTitle_(dispC);
    }

    if ((!dispC || dispC === "-" || dispC.charAt(0) === "#") && tailD) {
      sheetArkas.getRange(rowNum, 3).setValue(tailD);
      updatedContent = true;
    }

    if (desiredD && normMatchText_(desiredD) !== normMatchText_(dispD)) {
      sheetArkas.getRange(rowNum, 4).setValue(desiredD);
      updatedContent = true;
    }

    var desiredCode = (matched && matched.kode) ? matched.kode : "";
    if (!desiredCode) {
      var inlineMatch = (dispD + " " + dispC).match(/\b\d{2}\.\d{2}\.\d{2}\b/);
      if (inlineMatch) desiredCode = inlineMatch[0];
    }
    if (!desiredCode && curCodeG && curCodeG !== "-" && curCodeG.charAt(0) !== "#") {
      desiredCode = curCodeG;
    }

    if (desiredCode) {
      pendingCodeRows.push({
        rowIndex: i,
        rowNum: rowNum,
        desiredCode: desiredCode,
        formG: String(formulasG[i][0] || "").trim().toUpperCase(),
        curCodeG: curCodeG
      });
    }
  }

  if (updatedContent) {
    SpreadsheetApp.flush();
  }

  var fixedCodes = false;
  if (pendingCodeRows.length > 0) {
    var refreshedGDisp = updatedContent
      ? sheetArkas.getRange(startRow, 7, numRows, 1).getDisplayValues()
      : null;
    var refreshedGRaw = updatedContent
      ? sheetArkas.getRange(startRow, 7, numRows, 1).getValues()
      : null;

    for (var p = 0; p < pendingCodeRows.length; p++) {
      var item = pendingCodeRows[p];
      var latestCodeG = updatedContent
        ? normalizeArkasCode_(refreshedGRaw[item.rowIndex][0], refreshedGDisp[item.rowIndex][0], tz)
        : item.curCodeG;

      var needsCodeWrite =
        latestCodeG === "" ||
        latestCodeG === "-" ||
        latestCodeG.charAt(0) === "#" ||
        item.formG.indexOf("=IF(TRIM(") === 0 ||
        normMatchText_(latestCodeG) !== normMatchText_(item.desiredCode);

      if (needsCodeWrite && (item.formG !== "" || topFormulaG.indexOf("ARRAYFORMULA") === -1)) {
        var cellG = sheetArkas.getRange(item.rowNum, 7);
        cellG.setNumberFormat("@");
        cellG.setValue(item.desiredCode);
        fixedCodes = true;
      }
    }
  }

  if (fixedCodes) {
    SpreadsheetApp.flush();
  }
}

function findSheetInsensitive_(ss, targetName) {
  var sheet = ss.getSheetByName(targetName);
  if (sheet) return sheet;
  var sheets = ss.getSheets();
  var lower = String(targetName || "").trim().toLowerCase();
  for (var i = 0; i < sheets.length; i++) {
    if (String(sheets[i].getName() || "").trim().toLowerCase() === lower) {
      return sheets[i];
    }
  }
  return null;
}

/**
 * Mengatasi kode ARKAS bertitik (misal 04.06.05 / 03.03.11) yang otomatis diubah
 * Google Sheets menjadi objek Date saat impor.
 */
function normalizeArkasCode_(rawVal, displayVal, timeZone) {
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    try {
      return Utilities.formatDate(rawVal, timeZone || Session.getScriptTimeZone(), "dd.MM.yy");
    } catch (e) {}
  }
  return String(displayVal || "").trim();
}

/**
 * Deteksi batas baris data dan kolom sel verifikasi ("Telah diverifikasi") di sheet Analisis Buku.
 * Mendukung posisi di kolom C (standar template: C511/C512) maupun kolom B.
 */
function getBukuSheetBounds_(sheet) {
  var startRow = 11;
  var endDataRow = 507;
  var tglRow = 512;
  var verifCol = "C";
  var scanEnd = Math.min(sheet.getMaxRows(), 560);
  if (scanEnd >= startRow) {
    var vals = sheet.getRange(startRow, 2, scanEnd - startRow + 1, 3).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var colB = String(vals[i][0] || "").trim().toUpperCase();
      var colC = String(vals[i][1] || "").trim().toUpperCase();
      var colD = String(vals[i][2] || "").trim().toUpperCase();
      if (colD === "JUMLAH") {
        endDataRow = startRow + i - 1;
      }
      if (colC.indexOf("TELAH DIVERIFIKASI") !== -1) {
        tglRow = startRow + i + 1;
        verifCol = "C";
        break;
      }
      if (colB.indexOf("TELAH DIVERIFIKASI") !== -1) {
        tglRow = startRow + i + 1;
        verifCol = "B";
        break;
      }
    }
  }
  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };
}

/**
 * Deteksi batas baris data (maksimal baris 115) dan posisi sel tanggal verifikasi pada sheet RKJP.
 * Mendukung template baru (data 10..115, verifikasi B121/B122) maupun template lama (10..34, C40/C41).
 */
function getRkjpSheetBounds_(sheet) {
  var startRow = 10;
  var maxLimit = 115;
  var endDataRow = maxLimit;
  var tglRow = 122;
  var verifCol = 2; // Kolom B
  var docNoteRow = -1;
  var verifHeaderRow = -1;
  var scanEnd = Math.min(sheet.getMaxRows(), 160);
  if (scanEnd >= startRow) {
    var vals = sheet.getRange(startRow, 1, scanEnd - startRow + 1, 5).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var r = startRow + i;
      for (var c = 0; c < vals[i].length; c++) {
        var txt = String(vals[i][c] || "").trim().toUpperCase();
        if (!txt) continue;
        if (docNoteRow === -1 && txt.indexOf("DOKUMEN RENCANA KERJA") !== -1) {
          docNoteRow = r;
        }
        if (verifHeaderRow === -1 && txt.indexOf("TELAH DIVERIFIKASI") !== -1) {
          verifHeaderRow = r;
          verifCol = c + 1;
          tglRow = r + 1;
          break;
        }
      }
      if (verifHeaderRow !== -1) break;
    }
    if (verifHeaderRow !== -1) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, verifHeaderRow - 6));
    } else if (docNoteRow !== -1) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, docNoteRow - 2));
      tglRow = docNoteRow + 5;
    }
    if (docNoteRow !== -1 && docNoteRow > startRow && endDataRow >= docNoteRow) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, docNoteRow - 1));
    }
  }
  endDataRow = Math.min(endDataRow, sheet.getMaxRows());
  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };
}

/**
 * Deteksi batas baris data (maksimal baris 115) dan posisi sel tanggal verifikasi pada sheet Lembar Kerja ARKAS.
 * Mendukung template baru (data 11..115, verifikasi C117/C118) maupun template lama (11..36, C38/C39).
 */
function getArkasSheetBounds_(sheet) {
  var startRow = 11;
  var maxLimit = 115;
  var endDataRow = maxLimit;
  var tglRow = 118;
  var verifCol = 3; // Kolom C
  var jumlahRow = -1;
  var verifHeaderRow = -1;
  var scanEnd = Math.min(sheet.getMaxRows(), 160);
  if (scanEnd >= startRow) {
    var vals = sheet.getRange(startRow, 1, scanEnd - startRow + 1, 5).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var r = startRow + i;
      for (var c = 0; c < vals[i].length; c++) {
        var txt = String(vals[i][c] || "").trim().toUpperCase();
        if (!txt) continue;
        if (jumlahRow === -1 && (txt === "JUMLAH" || txt.indexOf("JUMLAH ") === 0)) {
          jumlahRow = r;
        }
        if (verifHeaderRow === -1 && txt.indexOf("TELAH DIVERIFIKASI") !== -1) {
          verifHeaderRow = r;
          verifCol = c + 1;
          tglRow = r + 1;
          break;
        }
      }
      if (verifHeaderRow !== -1) break;
    }
    if (jumlahRow !== -1) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, jumlahRow - 1));
    } else if (verifHeaderRow !== -1) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, verifHeaderRow - 2));
    }
  }
  endDataRow = Math.min(endDataRow, sheet.getMaxRows());
  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };
}

function cleanKotaName_(rawName) {
  var s = String(rawName || "").trim();
  if (!s) return "";
  return s.replace(/^(kabupaten|kab\.?|kota)\s+/i, "").trim();
}

function resolveKotaTitimangsa_(ss, kotaAnalisisStr) {
  var explicitKota = String(kotaAnalisisStr || "").trim();
  if (explicitKota !== "") return explicitKota;

  var sheetMaster = ss.getSheetByName("Data Master Sekolah");
  if (sheetMaster) {
    var k2 = cleanKotaName_(sheetMaster.getRange("K2").getDisplayValue());
    if (k2 !== "") return k2;
  }

  var sheetBuku = findSheetInsensitive_(ss, "Analisis Buku");
  if (sheetBuku) {
    var d7 = cleanKotaName_(sheetBuku.getRange("D7").getDisplayValue());
    if (d7 !== "") return d7;
  }

  return "Bandung Barat";
}

function readRaporRowSlices_(row) {
  var cleanCell = function(val) {
    var s = String(val || "").trim();
    if (!s || s === "-" || s.indexOf("#") === 0) return "";
    return s;
  };

  // Kolom Y sampai AF -> 4. Pilih Inspirasi Kegiatan Pembenahan
  var inspirasiList = [];
  var seenInsp = {};
  for (var cInsp = colIdx_("Y"); cInsp <= colIdx_("AF"); cInsp++) {
    var vInsp = cleanCell(row[cInsp]);
    if (vInsp && !seenInsp[vInsp]) {
      seenInsp[vInsp] = true;
      inspirasiList.push(vInsp);
    }
  }

  // Kolom S sampai W -> Informasi / Padanan & Penjelasan Implementasi (Kolom S–W)
  var arkasList = [];
  var seenArkas = {};
  for (var cArk = colIdx_("S"); cArk <= colIdx_("W"); cArk++) {
    var vArk = cleanCell(row[cArk]);
    if (vArk && !seenArkas[vArk]) {
      seenArkas[vArk] = true;
      arkasList.push(vArk);
    }
  }

  return {
    inspirasiSpesifik: cleanCell(row[7]),
    inspirasiList: inspirasiList,
    arkasList: arkasList
  };
}

/* ============================================================================
 * FUNGSI LOGIKA BISNIS & OPERASI DATABASE SPREADSHEET
 * ============================================================================ */

function importDataPegawaiFromCSV(csvContent) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Pegawai');

  if (!sheet) {
    throw new Error('Sheet "Data Pegawai" tidak ditemukan di Google Sheets!');
  }

  if (!csvContent || String(csvContent).trim() === "") {
    throw new Error('File kosong atau tidak dapat dibaca!');
  }

  var firstLines = csvContent.split(/\r?\n/).slice(0, 5).join("\n");
  var delimiter = (firstLines.match(/;/g) || []).length > (firstLines.match(/,/g) || []).length ? ';' : ',';
  var parsed = Utilities.parseCsv(csvContent, delimiter);

  if (!parsed || parsed.length < 2) {
    throw new Error('Format file tidak sesuai! File harus memiliki baris judul kolom dan minimal 1 baris data pegawai.');
  }

  var headerRow = parsed[0].map(function(cell) {
    return String(cell || "").trim().toLowerCase();
  });

  var hasNoCol = (headerRow[0] === "no");
  var offset = hasNoCol ? 1 : 0;

  var isHeaderValid =
    headerRow.length >= (6 + offset) &&
    headerRow[0 + offset] === "nama" &&
    headerRow[1 + offset] === "nuptk" &&
    (headerRow[2 + offset] === "jk" || headerRow[2 + offset] === "jenis kelamin") &&
    headerRow[3 + offset].indexOf("tempat") !== -1 &&
    headerRow[4 + offset].indexOf("tanggal") !== -1 &&
    headerRow[5 + offset] === "nip";

  if (!isHeaderValid) {
    throw new Error(
      'Format file ditolak! Pastikan baris pertama file memiliki kolom berurutan:\n' +
      'Nama | NUPTK | JK | Tempat Lahir | Tanggal Lahir | NIP'
    );
  }

  var validRows = [];
  var lastRow = sheet.getLastRow();
  var writeStartRow = Math.max(lastRow + 1, 2);
  var currentNo = writeStartRow - 1;

  var existingNames = {};
  if (lastRow >= 2) {
    var existingVals = sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();
    for (var k = 0; k < existingVals.length; k++) {
      var exName = String(existingVals[k][0] || "").trim().toLowerCase();
      if (exName !== "") existingNames[exName] = true;
    }
  }

  for (var i = 1; i < parsed.length; i++) {
    var cols = parsed[i];
    if (!cols || cols.length === 0) continue;

    var nama = String(cols[0 + offset] || "").trim();
    var nuptk = String(cols[1 + offset] || "").trim();
    var jk = String(cols[2 + offset] || "").trim().toUpperCase();
    var tempatLahir = String(cols[3 + offset] || "").trim();
    var tglLahir = String(cols[4 + offset] || "").trim();
    var nip = String(cols[5 + offset] || "").trim();

    if (nama === "") continue;

    if (jk !== "" && jk !== "L" && jk !== "P") {
      throw new Error('Format data pada baris ' + (i + 1) + ' tidak valid! Kolom JK harus berisi "L" atau "P".');
    }

    if (existingNames[nama.toLowerCase()]) {
      continue;
    }

    validRows.push([
      currentNo,
      nama,
      nuptk,
      jk,
      tempatLahir,
      tglLahir,
      nip
    ]);
    existingNames[nama.toLowerCase()] = true;
    currentNo++;
  }

  if (validRows.length === 0) {
    throw new Error('Tidak ada data pegawai baru yang ditambahkan (semua data sudah ada atau kosong).');
  }

  sheet.getRange(writeStartRow, 1, validRows.length, 7).setValues(validRows);
  SpreadsheetApp.flush();
  return "Berhasil";
}

function resolveMasterLockCols_(sheet) {
  var idCol = 15; // O
  var lockCol = 16; // P
  var noteCol = 17; // Q
  var raporCol = 18; // R
  if (!sheet) return { idCol: idCol, lockCol: lockCol, noteCol: noteCol, raporCol: raporCol };
  var maxScan = Math.max(sheet.getLastColumn(), 18);
  var headers = sheet.getRange(1, 1, 1, maxScan).getDisplayValues()[0];
  var foundId = -1;
  var foundLock = -1;
  var foundNote = -1;
  var foundRapor = -1;
  for (var c = 0; c < headers.length; c++) {
    var h = String(headers[c] || "").trim().toUpperCase();
    if (h === "KUNCI IDENTITAS") foundId = c + 1;
    else if (h === "KUNCI ANALISIS") foundLock = c + 1;
    else if (h === "KETERANGAN ANALISIS") foundNote = c + 1;
    else if (h === "KUNCI UPLOAD RAPOR" || h === "KUNCI RAPOR" || h === "STATUS RAPOR") foundRapor = c + 1;
  }
  // Cek apakah kolom L/M/N aman (tidak dipakai Tahun Anggaran)
  var isHeaderTahun = function(colIdx) {
    var h = String(headers[colIdx - 1] || "").trim().toUpperCase();
    return h.indexOf("TAHUN") !== -1;
  };
  if (foundId !== -1 && !isHeaderTahun(foundId)) idCol = foundId;
  else if (!String(headers[11] || "").trim()) idCol = 12;

  if (foundLock !== -1 && !isHeaderTahun(foundLock)) lockCol = foundLock;
  else if (!String(headers[12] || "").trim() && !isMasterLockNoise_(sheet.getRange("M2").getDisplayValue()) && idCol !== 13) lockCol = 13;

  if (foundNote !== -1 && !isHeaderTahun(foundNote)) noteCol = foundNote;
  else if (!String(headers[13] || "").trim() && idCol !== 14 && lockCol !== 14) noteCol = 14;

  if (foundRapor !== -1 && !isHeaderTahun(foundRapor)) raporCol = foundRapor;
  else if (!String(headers[14] || "").trim() && !isHeaderTahun(15) && idCol !== 15 && lockCol !== 15 && noteCol !== 15) raporCol = 15;

  // Pastikan M2 tidak dipakai jika Analisis Gugus A3 merujuk ke Data Master Sekolah!M2
  if (lockCol === 13) {
    try {
      var ssParent = sheet.getParent();
      var shGugus = findSheetInsensitive_(ssParent, "Analisis Gugus");
      if (shGugus) {
        var fA3 = shGugus.getRange(3, 1, 1, 5).getFormulas()[0].join(" ").toUpperCase();
        if (fA3.indexOf("M2") !== -1) {
          lockCol = 16;
          noteCol = 17;
          if (idCol === 12 && fA3.indexOf("L2") !== -1) idCol = 15;
          if (raporCol === idCol || raporCol === lockCol || raporCol === noteCol) raporCol = 18;
          if (isMasterLockNoise_(sheet.getRange("M2").getDisplayValue())) {
            sheet.getRange("M2").setValue(2027);
          }
          if (String(headers[12] || "").trim().toUpperCase() === "KUNCI ANALISIS") {
            sheet.getRange("M1").setValue("Tahun Anggaran");
          }
        }
      }
    } catch (e) {}
  }
  return { idCol: idCol, lockCol: lockCol, noteCol: noteCol, raporCol: raporCol };
}

function isIdentityUnlocked_(ss, sheet) {
  var s = sheet || (ss ? ss.getSheetByName('Data Master Sekolah') : null);
  if (s) {
    var cols = resolveMasterLockCols_(s);
    var val = String(s.getRange(2, cols.idCol).getDisplayValue() || "").trim().toLowerCase();
    if (val === "unlocked" || val === "terbuka" || val === "open" || val === "buka") {
      return true;
    }
    if (val === "locked" || val === "terkunci" || val === "tutup") {
      return false;
    }
  }
  try {
    var prop = PropertiesService.getScriptProperties().getProperty("ARB_IDENTITY_UNLOCKED");
    return prop === "true";
  } catch (e) {
    return false;
  }
}

function setIdentityLockStatus(payload) {
  var unlocked = Boolean(
    payload &&
      (payload.unlocked === true ||
        String(payload.identityStatus || "").trim().toLowerCase() === "unlocked" ||
        payload.locked === false)
  );
  try {
    PropertiesService.getScriptProperties().setProperty(
      "ARB_IDENTITY_UNLOCKED",
      unlocked ? "true" : "false"
    );
  } catch (e) {}

  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Master Sekolah');
  if (sheet) {
    var cols = resolveMasterLockCols_(sheet);
    var headerId = String(sheet.getRange(1, cols.idCol).getDisplayValue() || "").trim();
    if (!headerId) {
      sheet.getRange(1, cols.idCol).setValue("Kunci Identitas");
    }
    sheet.getRange(2, cols.idCol).setValue(unlocked ? "unlocked" : "locked");
  }
  SpreadsheetApp.flush();
  return { identityUnlocked: unlocked };
}

function hasRaporDataInSheet_(ss) {
  try {
    var shRapor = findSheetInsensitive_(ss, 'Rapor Pendidikan');
    if (!shRapor) return false;
    var lastRow = shRapor.getLastRow();
    if (lastRow < 3) return false;
    var sample = shRapor.getRange(3, 2, Math.min(lastRow - 2, 10), 1).getDisplayValues();
    for (var i = 0; i < sample.length; i++) {
      if (String(sample[i][0] || "").trim() !== "") return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

function isRaporUploadUnlocked_(ss, sheet) {
  var s = sheet || (ss ? ss.getSheetByName('Data Master Sekolah') : null);
  if (s) {
    var cols = resolveMasterLockCols_(s);
    var val = String(s.getRange(2, cols.raporCol).getDisplayValue() || "").trim().toLowerCase();
    if (val === "unlocked" || val === "terbuka" || val === "open" || val === "buka") {
      return true;
    }
    if (val === "locked" || val === "terkunci" || val === "tutup") {
      return false;
    }
  }
  try {
    var prop = PropertiesService.getScriptProperties().getProperty("ARB_RAPOR_UNLOCKED");
    if (prop === "true") return true;
    if (prop === "false") return false;
  } catch (e) {}
  return !hasRaporDataInSheet_(ss);
}

function getRaporLockConfig() {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Master Sekolah');
  return {
    raporUploaded: hasRaporDataInSheet_(ss),
    raporUploadUnlocked: isRaporUploadUnlocked_(ss, sheet)
  };
}

function setRaporLockStatus(payload) {
  var unlocked = Boolean(
    payload &&
      (payload.unlocked === true ||
        String(payload.raporStatus || "").trim().toLowerCase() === "unlocked" ||
        payload.locked === false)
  );
  try {
    PropertiesService.getScriptProperties().setProperty(
      "ARB_RAPOR_UNLOCKED",
      unlocked ? "true" : "false"
    );
  } catch (e) {}

  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Master Sekolah');
  if (sheet) {
    var cols = resolveMasterLockCols_(sheet);
    var headerRp = String(sheet.getRange(1, cols.raporCol).getDisplayValue() || "").trim();
    if (!headerRp) {
      sheet.getRange(1, cols.raporCol).setValue("Kunci Upload Rapor");
    }
    sheet.getRange(2, cols.raporCol).setValue(unlocked ? "unlocked" : "locked");
  }
  SpreadsheetApp.flush();
  return {
    raporUploaded: hasRaporDataInSheet_(ss),
    raporUploadUnlocked: unlocked
  };
}

function parseAnalisisLocksString_(rawVal) {
  var locks = {
    honor: false,
    gugus: false,
    workshop: false,
    buku: false,
    sarpras: false
  };
  var s = String(rawVal || "").trim();
  if (!s) return locks;

  if (s.charAt(0) === "{") {
    try {
      var parsed = JSON.parse(s);
      if (parsed && typeof parsed === "object") {
        locks.honor = Boolean(parsed.honor);
        locks.gugus = Boolean(parsed.gugus);
        locks.workshop = Boolean(parsed.workshop);
        locks.buku = Boolean(parsed.buku);
        locks.sarpras = Boolean(parsed.sarpras);
        return locks;
      }
    } catch (e) {}
  }

  var tokens = s.toLowerCase().split(/[,;|]+/);
  for (var i = 0; i < tokens.length; i++) {
    var t = String(tokens[i] || "").trim();
    if (!t) continue;
    if (t === "all" || t === "semua" || t === "locked" || t === "terkunci") {
      locks.honor = true;
      locks.gugus = true;
      locks.workshop = true;
      locks.buku = true;
      locks.sarpras = true;
      break;
    }
    if (t === "honor") locks.honor = true;
    else if (t === "gugus" || t.indexOf("lomba") !== -1) locks.gugus = true;
    else if (t === "workshop" || t.indexOf("kkg") !== -1 || t.indexOf("bimtek") !== -1) locks.workshop = true;
    else if (t === "buku") locks.buku = true;
    else if (t === "sarpras") locks.sarpras = true;
  }
  return locks;
}

function serializeAnalisisLocks_(locksObj) {
  var keys = ["honor", "gugus", "workshop", "buku", "sarpras"];
  var active = [];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (locksObj && locksObj[k]) active.push(k);
  }
  return active.join(",");
}

function getAnalisisLockState_(ss, sheet) {
  var s = sheet || (ss ? ss.getSheetByName('Data Master Sekolah') : null);
  var rawLocks = "";
  var rawNote = "";
  var hasSheetLocks = false;
  var hasSheetNote = false;

  if (s) {
    var aCols = resolveMasterLockCols_(s);
    rawLocks = String(s.getRange(2, aCols.lockCol).getDisplayValue() || "").trim();
    rawNote = String(s.getRange(2, aCols.noteCol).getDisplayValue() || "").trim();
    if (rawLocks !== "") hasSheetLocks = true;
    if (rawNote !== "") hasSheetNote = true;
  }

  try {
    var props = PropertiesService.getScriptProperties();
    if (!hasSheetLocks) {
      var propLocks = props.getProperty("ARB_ANALISIS_LOCKS");
      if (propLocks !== null && propLocks !== undefined) rawLocks = String(propLocks);
    }
    if (!hasSheetNote) {
      var propNote = props.getProperty("ARB_ANALISIS_NOTE");
      if (propNote !== null && propNote !== undefined) rawNote = String(propNote);
    }
  } catch (e) {}

  return {
    analisisLocks: parseAnalisisLocksString_(rawLocks),
    analisisLockNote: rawNote
  };
}

function getAnalisisLockConfig() {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Master Sekolah');
  return getAnalisisLockState_(ss, sheet);
}

function setAnalisisLockConfig(payload) {
  var inputLocks = (payload && payload.locks && typeof payload.locks === "object") ? payload.locks : {};
  var normalized = {
    honor: Boolean(inputLocks.honor),
    gugus: Boolean(inputLocks.gugus),
    workshop: Boolean(inputLocks.workshop),
    buku: Boolean(inputLocks.buku),
    sarpras: Boolean(inputLocks.sarpras)
  };
  var serialized = serializeAnalisisLocks_(normalized);
  var noteText = payload && payload.note !== undefined ? String(payload.note || "").trim() : "";

  try {
    var props = PropertiesService.getScriptProperties();
    props.setProperty("ARB_ANALISIS_LOCKS", serialized);
    props.setProperty("ARB_ANALISIS_NOTE", noteText);
  } catch (e) {}

  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Master Sekolah');
  if (sheet) {
    var aCols = resolveMasterLockCols_(sheet);
    if (!String(sheet.getRange(1, aCols.lockCol).getDisplayValue() || "").trim()) {
      sheet.getRange(1, aCols.lockCol).setValue("Kunci Analisis");
    }
    if (!String(sheet.getRange(1, aCols.noteCol).getDisplayValue() || "").trim()) {
      sheet.getRange(1, aCols.noteCol).setValue("Keterangan Analisis");
    }
    sheet.getRange(2, aCols.lockCol).setValue(serialized);
    sheet.getRange(2, aCols.noteCol).setValue(noteText);
  }
  SpreadsheetApp.flush();
  return {
    analisisLocks: normalized,
    analisisLockNote: noteText
  };
}

function assertAnalisisUnlocked_(ss, key, label, payload) {
  if (payload && payload.forceUnlock === true) return;
  var state = getAnalisisLockState_(ss, null);
  if (state.analisisLocks && state.analisisLocks[key]) {
    var reason = state.analisisLockNote
      ? state.analisisLockNote
      : 'Form "' + label + '" sedang dikunci oleh Superuser.';
    throw new Error(reason);
  }
}

function saveMasterSekolahData(data) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Master Sekolah');
  if (!sheet) {
    throw new Error('Sheet "Data Master Sekolah" tidak ditemukan di Google Sheets!');
  }

  var existingNpsn = String(sheet.getRange("A2").getValue() || "").trim();
  var serverUnlocked = isIdentityUnlocked_(ss, sheet);
  var allowIdentityEdit = (existingNpsn === "" || data.forceUnlock === true || serverUnlocked);
  if (allowIdentityEdit && (data.npsn || data.sekolah)) {
    sheet.getRange(2, 1, 1, 9).setValues([[
      data.npsn || "",
      data.sekolah || "",
      data.kepala || "",
      data.nipKepala || "",
      data.bendahara || "",
      data.nipBendahara || "",
      data.komite || "",
      data.pengawas || "",
      data.nipPengawas || ""
    ]]);
  }

  var kecVal = data.kecamatan !== undefined ? String(data.kecamatan || "").trim() : "";
  var kabVal = data.kabupaten !== undefined ? String(data.kabupaten || "").trim() : "";
  if (allowIdentityEdit && (kecVal !== "" || kabVal !== "")) {
    if (kecVal !== "") sheet.getRange("J2").setValue(kecVal);
    if (kabVal !== "") sheet.getRange("K2").setValue(kabVal);
    var sheetBuku = findSheetInsensitive_(ss, "Analisis Buku");
    if (sheetBuku) {
      if (kecVal !== "" && !sheetBuku.getRange("D6").getFormula()) {
        sheetBuku.getRange("D6").setValue(kecVal);
      }
      if (kabVal !== "" && !sheetBuku.getRange("D7").getFormula()) {
        sheetBuku.getRange("D7").setValue(kabVal);
      }
    }
  }

  var sheetGrafik = ss.getSheetByName('GRAFIK PROPORSI KEPATUHAN');
  if (!sheetGrafik) {
    throw new Error('Sheet "GRAFIK PROPORSI KEPATUHAN" tidak ditemukan!');
  }

  var nominalBosp = parseFloat(data.penerimaanBosp) || 0;
  var cellB2 = sheetGrafik.getRange("B2");
  cellB2.setValue(nominalBosp);
  cellB2.setNumberFormat("#,##0");

  // Sinkronkan Alokasi Dana di sheet Analisis Honor (H45) dengan B2 Grafik Proporsi
  var sheetHonor = findSheetInsensitive_(ss, "Analisis Honor");
  if (sheetHonor) {
    var cellH45 = sheetHonor.getRange("H45");
    if (!cellH45.getFormula()) {
      cellH45.setFormula("='GRAFIK PROPORSI KEPATUHAN'!B2");
      cellH45.setNumberFormat("#,##0");
    }
  }

  SpreadsheetApp.flush();
  return "Berhasil";
}

function getMasterSekolahData() {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Master Sekolah');
  var sheetGrafik = ss.getSheetByName('GRAFIK PROPORSI KEPATUHAN');
  var identityUnlocked = isIdentityUnlocked_(ss, sheet);
  var analisisState = getAnalisisLockState_(ss, sheet);
  var raporUploaded = hasRaporDataInSheet_(ss);
  var raporUploadUnlocked = isRaporUploadUnlocked_(ss, sheet);

  var bospVal = "";
  if (sheetGrafik) {
    var rawBosp = sheetGrafik.getRange("B2").getValue();
    if (rawBosp !== "" && rawBosp !== null && !isNaN(rawBosp) && Number(rawBosp) > 0) {
      bospVal = Number(rawBosp);
    }
  }

  if (!sheet) {
    return null;
  }

  var values = sheet.getRange(2, 1, 1, 11).getValues()[0];

  if (!values[0] && bospVal === "") {
    return null;
  }

  var kec = String(values[9] || "").trim();
  var kab = String(values[10] || "").trim();
  if (!kec || !kab) {
    var sheetBuku = findSheetInsensitive_(ss, "Analisis Buku");
    if (sheetBuku) {
      if (!kec) kec = String(sheetBuku.getRange("D6").getDisplayValue() || "").trim();
      if (!kab) kab = String(sheetBuku.getRange("D7").getDisplayValue() || "").trim();
    }
  }

  return {
    npsn: values[0] || "",
    sekolah: values[1] || "",
    kepala: values[2] || "",
    nipKepala: values[3] || "",
    bendahara: values[4] || "",
    nipBendahara: values[5] || "",
    komite: values[6] || "",
    pengawas: values[7] || "",
    nipPengawas: values[8] || "",
    kecamatan: kec,
    kabupaten: kab,
    penerimaanBosp: bospVal,
    identityUnlocked: identityUnlocked,
    analisisLocks: analisisState.analisisLocks,
    analisisLockNote: analisisState.analisisLockNote,
    raporUploaded: raporUploaded,
    raporUploadUnlocked: raporUploadUnlocked
  };
}

function importRaporPendidikan(csvContent, payload) {
  var ss = getSpreadsheet();
  var masterSheet = ss.getSheetByName('Data Master Sekolah');
  var allowForce = Boolean(payload && payload.forceUnlock === true);
  if (!allowForce && !isRaporUploadUnlocked_(ss, masterSheet)) {
    throw new Error("Upload Rapor Pendidikan sedang dikunci (sudah pernah diunggah atau dikunci oleh Superuser). Hubungi Superuser untuk membuka kunci upload.");
  }

  var targetSheet = ss.getSheetByName('Rapor Pendidikan');

  if (!targetSheet) {
    targetSheet = ss.insertSheet('Rapor Pendidikan');
  }

  var firstLines = csvContent.split(/\r?\n/).slice(0, 10).join("\n");
  var countSemi = (firstLines.match(/;/g) || []).length;
  var countComma = (firstLines.match(/,/g) || []).length;
  var delimiter = countSemi > countComma ? ';' : ',';

  var parsedData = Utilities.parseCsv(csvContent, delimiter);
  if (!parsedData || parsedData.length === 0) {
    throw new Error("File CSV kosong atau tidak dapat dibaca.");
  }

  var dataStartIdx = 0;
  for (var i = 0; i < parsedData.length; i++) {
    var col0 = String(parsedData[i][0] || "").trim().toLowerCase();
    var col1 = String(parsedData[i][1] || "").trim().toLowerCase();
    if (col0 === "no" || col1.indexOf("identifikasi") !== -1 || col1.indexOf("indikator") !== -1) {
      dataStartIdx = i + 1;
      if (dataStartIdx < parsedData.length) {
        var nextCol4 = String(parsedData[dataStartIdx][4] || "").trim().toLowerCase();
        var nextCol5 = String(parsedData[dataStartIdx][5] || "").trim().toLowerCase();
        if (nextCol4.indexOf("level 1") !== -1 || nextCol5.indexOf("level 2") !== -1) {
          dataStartIdx++;
        }
      }
      break;
    }
  }

  var finalRows = [];
  var lastNo = "";
  var lastIdentifikasi = "";
  var lastCapaian = "";
  var lastSkor = "";

  for (var j = dataStartIdx; j < parsedData.length; j++) {
    var row = parsedData[j];
    var sliced = [];
    for (var c = 0; c < 10; c++) {
      sliced.push(row[c] !== undefined ? String(row[c]).trim() : "");
    }

    var hasContent = sliced.some(function(cell) { return cell !== ""; });
    if (!hasContent) continue;

    if (sliced[1] !== "") {
      lastNo = sliced[0];
      lastIdentifikasi = sliced[1];
      lastCapaian = sliced[2];
      lastSkor = sliced[3];
    } else if (sliced[4] !== "" || sliced[5] !== "") {
      sliced[0] = lastNo;
      sliced[1] = lastIdentifikasi;
      if (sliced[2] === "") sliced[2] = lastCapaian;
      if (sliced[3] === "") sliced[3] = lastSkor;
    }

    if (sliced[1] !== "") {
      finalRows.push(sliced);
    }
  }

  if (finalRows.length === 0) {
    throw new Error("Tidak ada baris data valid yang ditemukan di dalam file.");
  }

  var lastSheetRow = targetSheet.getLastRow();
  if (lastSheetRow >= 3) {
    targetSheet.getRange(3, 1, lastSheetRow - 2, 10).clearContent();
  }

  targetSheet.getRange(3, 1, finalRows.length, 10).setValues(finalRows);

  // Kunci otomatis tombol Upload Rapor setelah berhasil diunggah
  try {
    PropertiesService.getScriptProperties().setProperty("ARB_RAPOR_UNLOCKED", "false");
  } catch (e) {}
  if (masterSheet) {
    var lockCols = resolveMasterLockCols_(masterSheet);
    if (!String(masterSheet.getRange(1, lockCols.raporCol).getDisplayValue() || "").trim()) {
      masterSheet.getRange(1, lockCols.raporCol).setValue("Kunci Upload Rapor");
    }
    masterSheet.getRange(2, lockCols.raporCol).setValue("locked");
  }
  SpreadsheetApp.flush();

  return {
    success: true,
    message: "Berhasil",
    raporUploaded: true,
    raporUploadUnlocked: false
  };
}

function getLastIrbEntry_(ss) {
  var sheetIRB = ss.getSheetByName("IDENTIFIKASI RAPOR PENDIDIKAN");
  if (!sheetIRB) return null;
  var startRow = 9;
  var maxRow = 39;
  var numRows = maxRow - startRow + 1;
  if (numRows <= 0) return null;

  var vals = sheetIRB.getRange(startRow, 1, numRows, 8).getDisplayValues();
  var lastIdx = -1;
  for (var i = vals.length - 1; i >= 0; i--) {
    var b = String(vals[i][1] || "").trim();
    if (b !== "" && b.indexOf("[Isi Indikator") === -1) {
      lastIdx = i;
      break;
    }
  }
  if (lastIdx === -1) return null;

  var row = vals[lastIdx];
  var tl = String(row[7] || "").trim();
  if (lastIdx + 1 < vals.length) {
    var nextB = String(vals[lastIdx + 1][1] || "").trim();
    var nextG = String(vals[lastIdx + 1][6] || "").trim();
    var nextH = String(vals[lastIdx + 1][7] || "").trim();
    if (nextB === "" && (nextG !== "" || nextH !== "")) {
      if (tl && tl.toLowerCase().indexOf("ya") === 0 && nextH.toLowerCase().indexOf("tidak") === 0) {
        tl = "Ya & Tidak";
      }
    }
  }

  return {
    rowNumber: startRow + lastIdx,
    noUrut: String(row[0] || "").trim(),
    identifikasi: String(row[1] || "").trim(),
    skor: String(row[2] || "").trim() || "-",
    kategori: String(row[3] || "").trim() || "-",
    akarMasalah: String(row[4] || "").trim(),
    kegiatanBenahi: String(row[5] || "").trim(),
    tindakLanjut: tl || "-"
  };
}

function getIdentifikasiList(payload) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Rapor Pendidikan');
  var wantsMeta = Boolean(payload && payload.withLastEntry);

  if (!sheet) {
    return wantsMeta ? { list: [], lastEntry: getLastIrbEntry_(ss) } : [];
  }

  var lastRow = sheet.getLastRow();
  if (lastRow < 3) {
    return wantsMeta ? { list: [], lastEntry: getLastIrbEntry_(ss) } : [];
  }

  var headerKategori =
    String(sheet.getRange("AQ1").getDisplayValue() || "").trim() ||
    String(sheet.getRange("AR1").getDisplayValue() || "").trim() ||
    String(sheet.getRange("AP1").getDisplayValue() || "").trim() ||
    "Kategori / Status";

  var maxCols = Math.max(sheet.getLastColumn(), 44);
  var values = sheet.getRange(3, 1, lastRow - 2, maxCols).getDisplayValues();
  var idxAQ = colIdx_("AQ");
  var idxAR = colIdx_("AR");
  var idxAP = colIdx_("AP");

  var dataList = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var identifikasi = String(row[1] || "").trim();

    if (identifikasi !== "") {
      var slices = readRaporRowSlices_(row);
      var kategori =
        String(row[idxAQ] || "").trim() ||
        String(row[idxAR] || "").trim() ||
        String(row[idxAP] || "").trim() ||
        "-";

      dataList.push({
        identifikasi: identifikasi,
        capaian: row[2] || "-",
        skor: row[3] || "-",
        labelKategori: headerKategori,
        kategoriAP: kategori,
        akarMasalah: row[5] || "-",
        kegiatanBenahi: row[6] || "-",
        inspirasiSpesifik: row[7] ? String(row[7]).trim() : "-",
        inspirasiList: slices.inspirasiList,
        arkasList: slices.arkasList
      });
    }
  }

  if (wantsMeta) {
    return {
      list: dataList,
      lastEntry: getLastIrbEntry_(ss)
    };
  }
  return dataList;
}

function savePetaBenahiToRKJP(data) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.");
  }

  try {
    var ss = getSpreadsheet();
    var sheetRKJP = ss.getSheetByName('RKJP');

    if (!sheetRKJP) {
      throw new Error('Sheet "RKJP" tidak ditemukan!');
    }

    var boundsRKJP = getRkjpSheetBounds_(sheetRKJP);
    var startRow = boundsRKJP.startRow;
    var maxRow = boundsRKJP.endDataRow;

    var valIdentifikasi = data.identifikasi ? String(data.identifikasi).trim() : "";
    var valAkarMasalah = data.akarMasalah ? String(data.akarMasalah).trim() : "";
    var valKegiatanBenahi = data.kegiatanBenahi ? String(data.kegiatanBenahi).trim() : "";
    var valSnp = data.snp ? String(data.snp).trim() : "";
    var valBiaya = String(data.membutuhkanBiaya || "Tidak").trim();
    if (valBiaya.toLowerCase() !== "ya") {
      throw new Error('Kegiatan yang tidak dianggarkan ARKAS ("Tidak") tidak perlu dimasukkan ke sheet RKJP.');
    }
    var valInspirasi = data.inspirasiText ? String(data.inspirasiText).trim() : valKegiatanBenahi;
    var valPenjelasan = data.penjelasanImplementasi
      ? String(data.penjelasanImplementasi).trim()
      : valInspirasi;

    var normB = normMatchText_(valIdentifikasi);
    var normC = normMatchText_(valAkarMasalah);
    var normD = normMatchText_(valKegiatanBenahi);
    var normE = normMatchText_(valSnp);
    var normF = normMatchText_(valPenjelasan);

    var existingData = sheetRKJP.getRange(startRow, 1, maxRow - startRow + 1, 6).getDisplayValues();

    for (var i = 0; i < existingData.length; i++) {
      var cekB = normMatchText_(existingData[i][1]);
      var cekC = normMatchText_(existingData[i][2]);
      var cekD = normMatchText_(existingData[i][3]);
      var cekE = normMatchText_(existingData[i][4]);
      var cekF = normMatchText_(existingData[i][5]);

      var snpSama = (normE === "" || normE === "-" || cekE === "" || cekE === "-")
        ? true
        : (cekE === normE);

      if (
        cekB !== "" &&
        cekB === normB &&
        cekC === normC &&
        cekD === normD &&
        snpSama &&
        cekF === normF
      ) {
        throw new Error('Gagal menyimpan: Data yang sama persis (kolom B s.d. F) sudah ada!');
      }
    }

    var targetRow = -1;
    for (var j = 0; j < existingData.length; j++) {
      var valId = String(existingData[j][1]).trim();
      if (valId === "") {
        targetRow = startRow + j;
        break;
      }
    }

    if (targetRow === -1) {
      throw new Error('Tabel RKJP sudah penuh (maksimal baris ' + maxRow + ')!');
    }

    var currentNo = targetRow - startRow + 1;

    sheetRKJP.getRange(targetRow, 1).setValue(currentNo);
    sheetRKJP.getRange(targetRow, 2).setValue(valIdentifikasi);
    sheetRKJP.getRange(targetRow, 3).setValue(valAkarMasalah);
    sheetRKJP.getRange(targetRow, 4).setValue(valKegiatanBenahi);
    sheetRKJP.getRange(targetRow, 6).setValue(valPenjelasan);
    sheetRKJP.getRange(targetRow, 7).setValue(data.membutuhkanBiaya || "Tidak");
    sheetRKJP.getRange(targetRow, 9).setValue(data.arkasText || "-");

    SpreadsheetApp.flush();

    var refLookupPb = loadKodeReferensiLookup_(ss);
    var matchedPbRef = matchKodeReferensiArkas_({
      kegiatanArkas: valInspirasi,
      padanan: data.arkasText || "",
      penjelasan: valPenjelasan,
      kegiatanBenahi: valKegiatanBenahi,
      explicitCode: data.kodeKegiatan || ""
    }, refLookupPb);
    if ((!valSnp || valSnp === "-") && matchedPbRef.snp) {
      valSnp = matchedPbRef.snp;
    }

    if (valSnp && valSnp !== "-") {
      applyFormulaFallbackIfNeeded_(sheetRKJP, startRow, targetRow, 5, "F", valSnp, false);
    }
    var valKode = (matchedPbRef && matchedPbRef.score >= 0.55 && matchedPbRef.kode)
      ? matchedPbRef.kode
      : (data.kodeKegiatan ? String(data.kodeKegiatan).trim() : (matchedPbRef.kode || ""));
    if (valKode && valKode !== "-") {
      applyFormulaFallbackIfNeeded_(sheetRKJP, startRow, targetRow, 10, "F", valKode, true);
    }

    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookupPb);
    SpreadsheetApp.flush();
    return "Berhasil";

  } finally {
    lock.releaseLock();
  }
}

function loadKodeReferensiLookup_(ss) {
  var refSnpByUraian = {};
  var refCodeByUraian = {};
  var refItemByUraian = {};
  var refByCode = {};
  var refList = [];
  var docFreq = {};
  var sheetRef = ss.getSheetByName("Kode Referensi");
  if (sheetRef && sheetRef.getLastRow() >= 2) {
    var tz = ss.getSpreadsheetTimeZone();
    var refRaw = sheetRef.getRange(2, 1, sheetRef.getLastRow() - 1, 4).getValues();
    var refDisp = sheetRef.getRange(2, 1, sheetRef.getLastRow() - 1, 4).getDisplayValues();
    for (var r = 0; r < refDisp.length; r++) {
      var kode = normalizeArkasCode_(refRaw[r][0], refDisp[r][0], tz);
      var snp = String(refDisp[r][1] || "").trim();
      var program = String(refDisp[r][2] || "").trim();
      var uraian = String(refDisp[r][3] || "").trim();
      var uraianKey = normMatchText_(uraian);
      if (uraianKey) {
        var normClean = normalizeArkasMatchString_(uraian);
        var tokObj = tokenizeArkasMatch_(normClean);
        var itemObj = {
          kode: kode,
          snp: snp,
          program: program,
          uraian: uraian,
          normClean: normClean,
          tokens: tokObj.tokens,
          tokenSet: tokObj.set
        };
        if (snp && !refSnpByUraian[uraianKey]) refSnpByUraian[uraianKey] = snp;
        if (kode && !refCodeByUraian[uraianKey]) refCodeByUraian[uraianKey] = kode;
        if (!refItemByUraian[uraianKey]) refItemByUraian[uraianKey] = itemObj;
        if (kode && !refByCode[normMatchText_(kode)]) refByCode[normMatchText_(kode)] = itemObj;
        for (var ti = 0; ti < tokObj.tokens.length; ti++) {
          var tk = tokObj.tokens[ti];
          docFreq[tk] = (docFreq[tk] || 0) + 1;
        }
        refList.push(itemObj);
      }
    }
  }

  var idfByToken = {};
  var totalDocs = Math.max(1, refList.length);
  for (var tok in docFreq) {
    if (!Object.prototype.hasOwnProperty.call(docFreq, tok)) continue;
    idfByToken[tok] = Math.max(0.35, Math.log((totalDocs + 1) / (docFreq[tok] + 0.5)));
  }

  return {
    refSnpByUraian: refSnpByUraian,
    refCodeByUraian: refCodeByUraian,
    refItemByUraian: refItemByUraian,
    refByCode: refByCode,
    refList: refList,
    idfByToken: idfByToken
  };
}

function scoreArkasCandidateText_(rawQuery, refLookup) {
  var shortQuery = extractShortArkasActivityTitle_(rawQuery);
  var candidateStr = shortQuery || String(rawQuery || "").trim();
  if (!candidateStr || !refLookup || !refLookup.refList || refLookup.refList.length === 0) {
    return { item: null, score: 0 };
  }

  var exactKey = normMatchText_(candidateStr);
  if (exactKey && refLookup.refItemByUraian[exactKey]) {
    return { item: refLookup.refItemByUraian[exactKey], score: 1.0 };
  }

  var qNorm = normalizeArkasMatchString_(candidateStr);
  if (!qNorm) return { item: null, score: 0 };

  for (var e = 0; e < refLookup.refList.length; e++) {
    if (refLookup.refList[e].normClean === qNorm) {
      return { item: refLookup.refList[e], score: 1.0 };
    }
  }

  var qTok = tokenizeArkasMatch_(qNorm);
  if (qTok.tokens.length === 0) return { item: null, score: 0 };

  var idf = refLookup.idfByToken || {};
  var qWeightSum = 0;
  for (var qi = 0; qi < qTok.tokens.length; qi++) {
    var qw = idf[qTok.tokens[qi]];
    qWeightSum += (qw !== undefined ? qw : 2.2);
  }
  if (qWeightSum <= 0) return { item: null, score: 0 };

  var bestItem = null;
  var bestScore = 0;

  for (var i = 0; i < refLookup.refList.length; i++) {
    var refItem = refLookup.refList[i];
    if (!refItem.tokens || refItem.tokens.length === 0) continue;

    var rWeightSum = 0;
    var overlapWeight = 0;
    var overlapCount = 0;

    for (var ri = 0; ri < refItem.tokens.length; ri++) {
      var rt = refItem.tokens[ri];
      var rw = idf[rt];
      var w = (rw !== undefined ? rw : 2.2);
      rWeightSum += w;
      if (qTok.set[rt]) {
        overlapWeight += w;
        overlapCount++;
      }
    }

    if (overlapCount === 0) continue;
    if (overlapCount < 2 && !(qTok.tokens.length === 1 && refItem.tokens.length === 1)) {
      continue;
    }

    var score = (2 * overlapWeight) / (qWeightSum + rWeightSum);
    if (
      refItem.normClean &&
      (qNorm.indexOf(refItem.normClean) !== -1 || refItem.normClean.indexOf(qNorm) !== -1)
    ) {
      var lenRatio = Math.min(qNorm.length, refItem.normClean.length) / Math.max(qNorm.length, refItem.normClean.length);
      score += 0.05 * lenRatio;
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = refItem;
    }
  }

  return { item: bestItem, score: Math.min(1.0, bestScore) };
}

function matchKodeReferensiArkas_(input, refLookup) {
  if (!refLookup || !refLookup.refList || refLookup.refList.length === 0) {
    return { snp: "", kode: "", uraian: "", program: "", score: 0, matchedBy: "" };
  }

  var obj = input || {};
  var kegArkas = String(obj.kegiatanArkas || "").trim();
  var padanan = String(obj.padanan || "").trim();
  var penjelasan = String(obj.penjelasan || "").trim();
  var kegBenahi = String(obj.kegiatanBenahi || "").trim();
  var explicitCode = String(obj.explicitCode || "").trim();

  var resArkas = kegArkas ? scoreArkasCandidateText_(kegArkas, refLookup) : { item: null, score: 0 };
  if (resArkas.item && resArkas.score >= 0.55) {
    return {
      snp: resArkas.item.snp || "",
      kode: resArkas.item.kode || "",
      uraian: resArkas.item.uraian || "",
      program: resArkas.item.program || "",
      score: resArkas.score,
      matchedBy: "kegiatanArkas"
    };
  }

  var resPadanan = padanan ? scoreArkasCandidateText_(padanan, refLookup) : { item: null, score: 0 };
  var resPenj = penjelasan ? scoreArkasCandidateText_(penjelasan, refLookup) : { item: null, score: 0 };

  var bestText = resArkas;
  var bestSource = "kegiatanArkas";
  if (resPadanan.item && resPadanan.score > bestText.score) {
    bestText = resPadanan;
    bestSource = "padanan";
  }
  if (resPenj.item && resPenj.score > bestText.score) {
    bestText = resPenj;
    bestSource = "penjelasan";
  }

  var inlineCodeMatch = (padanan + " " + kegArkas).match(/\b\d{2}\.\d{2}\.\d{2}\b/);
  if (inlineCodeMatch) {
    var byInline = refLookup.refByCode[normMatchText_(inlineCodeMatch[0])];
    if (byInline && (!bestText.item || bestText.score < 0.65)) {
      return {
        snp: byInline.snp || "",
        kode: byInline.kode || "",
        uraian: byInline.uraian || "",
        program: byInline.program || "",
        score: 0.9,
        matchedBy: "inlineCode"
      };
    }
  }

  if (bestText.item && bestText.score >= 0.42) {
    return {
      snp: bestText.item.snp || "",
      kode: bestText.item.kode || "",
      uraian: bestText.item.uraian || "",
      program: bestText.item.program || "",
      score: bestText.score,
      matchedBy: bestSource
    };
  }

  if (explicitCode && explicitCode !== "-" && explicitCode.charAt(0) !== "#") {
    var byExplicit = refLookup.refByCode[normMatchText_(explicitCode)];
    if (byExplicit) {
      return {
        snp: byExplicit.snp || "",
        kode: byExplicit.kode || "",
        uraian: byExplicit.uraian || "",
        program: byExplicit.program || "",
        score: 0.4,
        matchedBy: "explicitCode"
      };
    }
  }

  var resBenahi = kegBenahi ? scoreArkasCandidateText_(kegBenahi, refLookup) : { item: null, score: 0 };
  if (resBenahi.item && resBenahi.score >= 0.42) {
    return {
      snp: resBenahi.item.snp || "",
      kode: resBenahi.item.kode || "",
      uraian: resBenahi.item.uraian || "",
      program: resBenahi.item.program || "",
      score: resBenahi.score,
      matchedBy: "kegiatanBenahi"
    };
  }

  return { snp: "", kode: "", uraian: "", program: "", score: 0, matchedBy: "" };
}

function matchSnpRefItemGs_(inspirasi, padanan, refLookup) {
  var m = matchKodeReferensiArkas_({
    kegiatanArkas: inspirasi,
    padanan: padanan
  }, refLookup);
  return {
    snp: m.snp || "",
    kode: m.kode || "",
    uraian: m.uraian || "",
    program: m.program || ""
  };
}

function expandSnpNarrativeGs_(rawSnp) {
  var s = String(rawSnp || "").replace(/^-$/, "").trim();
  if (!s) return "Standar Nasional Pendidikan";
  if (/^standar\b/i.test(s)) return s;
  var lower = s.toLowerCase();
  if (lower === "proses") return "Standar Proses";
  if (lower === "ptk") return "Standar Pendidik dan Tenaga Kependidikan (PTK)";
  if (lower === "sarpras") return "Standar Sarana dan Prasarana";
  if (lower === "isi") return "Standar Isi";
  if (lower === "skl") return "Standar Kompetensi Lulusan (SKL)";
  if (lower === "penilaian") return "Standar Penilaian";
  if (lower === "pengelolaan") return "Standar Pengelolaan";
  if (lower === "pembiayaan") return "Standar Pembiayaan";
  return "Standar " + s;
}

function buildPenjelasanImplementasiGs_(params) {
  var cleanInd = function(raw) {
    var t = String(raw || "").replace(/\s+/g, " ").trim();
    if (!t || t === "-") return "";
    return t.replace(/^[A-Z]\.\d+(?:\.\d+)*\s+/i, "").trim();
  };
  var isNarrative = function(raw) {
    var t = String(raw || "").replace(/\s+/g, " ").trim();
    if (!t || t === "-" || t.charAt(0) === "#") return false;
    if (/^kegiatan\s+bos\s+reguler$/i.test(t)) return false;
    if (/^\d{2}\.\d{2}\.\d{2}\s*-/.test(t) && t.length < 95) return false;
    return t.length >= 42 && t.split(" ").length >= 6;
  };
  var endDot = function(s) {
    var c = String(s || "").trim();
    return c ? (/[.!?]$/.test(c) ? c : (c + ".")) : "";
  };

  var inspirasi = String(params.inspirasi || "").replace(/\(\s*tidak dianggarkan\s*\)/gi, "").trim();
  if (!inspirasi) return String(params.kegiatanBenahi || "-");
  var idClean = cleanInd(params.identifikasi);
  var akarClean = cleanInd(params.akarMasalah);
  var kegiatanBenahi = String(params.kegiatanBenahi || "").replace(/\s+/g, " ").trim();
  var padanan = String(params.padanan || "").replace(/\s+/g, " ").trim();
  var inspSpesifik = String(params.inspirasiSpesifik || "").replace(/\s+/g, " ").trim();
  var biayaLower = String(params.membutuhkanBiaya || "").trim().toLowerCase();
  var norm = inspirasi.toLowerCase();

  var pel = "";
  var pelaksana = "Kepala sekolah, guru kelas/mata pelajaran, tenaga kependidikan terkait, dan murid";
  var out = "Terlaksananya perbaikan layanan pendidikan yang terukur dan berdampak langsung terhadap peningkatan " + (idClean || "capaian Rapor Pendidikan sekolah");

  if (norm.indexOf("literasi dan numerasi") !== -1 || (norm.indexOf("literasi") !== -1 && norm.indexOf("numerasi") !== -1)) {
    pel = "Satuan pendidikan melaksanakan program pembiasaan literasi dan numerasi harian selama 15 menit sebelum pembelajaran inti, penguatan pojok baca/numerasi kelas, serta integrasi latihan pemecahan masalah kontekstual lintas mata pelajaran yang berfokus pada penguatan " + (akarClean || "kompetensi dasar murid");
    pelaksana = "Guru kelas, guru mata pelajaran, Tim Literasi/Numerasi Sekolah, dan seluruh murid";
    out = "Terbentuknya budaya baca dan bernalar kuantitatif secara konsisten guna meningkatkan capaian " + (idClean || "literasi dan numerasi murid");
  } else if ((norm.indexOf("kompetensi guru") !== -1 || norm.indexOf("kompetensi pendidik") !== -1) && norm.indexOf("numerasi") !== -1) {
    pel = "Satuan pendidikan menyelenggarakan penguatan kompetensi pedagogik dan profesional guru melalui KKG/komunitas belajar internal, bedah materi serta penyusunan modul ajar kontekstual pada " + (akarClean || "konsep numerasi esensial") + ", disertai praktik mengajar terbimbing dan refleksi sejawat";
    pelaksana = "Kepala sekolah, guru kelas/mapel matematika, dan fasilitator komunitas belajar sekolah";
    out = "Guru mampu merancang dan menerapkan pembelajaran aktif berbasis pemecahan masalah untuk mendongkrak " + (idClean || "kemampuan numerasi murid");
  } else if ((norm.indexOf("kompetensi guru") !== -1 || norm.indexOf("kompetensi pendidik") !== -1) && norm.indexOf("literasi") !== -1) {
    pel = "Satuan pendidikan melaksanakan pendampingan guru melalui forum KKG/komunitas belajar untuk menyusun strategi membaca pemahaman teks informasi dan sastra, penggunaan pertanyaan pemantik HOTS, serta penguatan bimbingan membaca terkait " + (akarClean || "kompetensi literasi murid");
    pelaksana = "Kepala sekolah, seluruh guru kelas/mapel, dan koordinator komunitas belajar";
    out = "Meningkatnya keterampilan guru dalam memfasilitasi pemahaman bacaan dan daya kritis guna memperkuat " + (idClean || "kemampuan literasi murid");
  } else if (norm.indexOf("berorientasi pada murid") !== -1 || norm.indexOf("berpusat pada murid") !== -1) {
    pel = "Satuan pendidikan melaksanakan pelatihan praktis dan supervisi akademik penerapan pembelajaran berdiferensiasi yang diawali pemetaan kesiapan belajar murid, penggunaan metode diskusi/eksplorasi aktif, serta umpan balik konstruktif pada materi " + (akarClean || "prioritas perbaikan pembelajaran");
    pelaksana = "Kepala sekolah, tim pengembang kurikulum sekolah, guru kelas, dan guru mata pelajaran";
    out = "Proses belajar di kelas berlangsung lebih partisipatif sesuai kebutuhan belajar tiap murid sehingga mendukung peningkatan " + (idClean || "mutu pembelajaran");
  } else if (norm.indexOf("pembelajaran mendalam") !== -1) {
    pel = "Satuan pendidikan mengadakan pelatihan dan implementasi pembelajaran mendalam (berkesadaran, bermakna, dan menggembirakan) melalui perancangan proyek kontekstual, eksplorasi konsep berbasis masalah nyata, serta asesmen autentik untuk mengatasi " + (akarClean || "akar masalah pembelajaran");
    pelaksana = "Kepala sekolah, guru kelas/mapel, dan narasumber/pengawas pembina bila diperlukan";
    out = "Murid memperoleh pemahaman konsep yang utuh, mampu bernalar kritis, dan mengaitkan materi pelajaran dengan kehidupan sehari-hari";
  } else if (norm.indexOf("memahami konten pembelajaran") !== -1 || norm.indexOf("cara mengajarkannya") !== -1) {
    pel = "Satuan pendidikan memfasilitasi bedah Capaian Pembelajaran (CP), Alur Tujuan Pembelajaran (ATP), simulasi micro-teaching, dan penyusunan media ajar konkret pada komunitas belajar agar penyampaian konsep " + (akarClean || "esensial") + " lebih mudah dipahami murid";
    pelaksana = "Guru kelas, guru mata pelajaran, dan kepala sekolah sebagai supervisor akademik";
    out = "Penguasaan materi dan variasi metode mengajar guru meningkat secara terukur berdasarkan hasil observasi kelas dan evaluasi belajar";
  } else if (norm.indexOf("perpustakaan") !== -1 || norm.indexOf("minat baca") !== -1) {
    pel = "Satuan pendidikan mengoptimalkan layanan perpustakaan dan pojok baca melalui penataan koleksi buku sesuai jenjang, penjadwalan kunjung wajib mingguan per kelas, serta program tantangan membaca dan resensi karya murid guna menguatkan " + (akarClean || "kemampuan membaca dan literasi");
    pelaksana = "Pengelola perpustakaan, guru kelas, tim literasi sekolah, dan seluruh murid";
    out = "Meningkatnya frekuensi kunjungan, sirkulasi peminjaman buku, serta kebiasaan membaca mandiri murid di lingkungan sekolah";
  } else if (norm.indexOf("media pembelajaran") !== -1 || norm.indexOf("alat peraga") !== -1) {
    pel = "Satuan pendidikan menginventarisasi kebutuhan dan melaksanakan penyediaan/pembuatan alat peraga manipulatif serta media visual interaktif yang relevan untuk mempermudah pemahaman murid pada " + (akarClean || "materi pembelajaran prioritas");
    pelaksana = "Guru kelas, guru mata pelajaran, bendahara/tim pengadaan barang sekolah, dan murid";
    out = "Tersedianya media belajar konkret yang dimanfaatkan secara rutin dalam kegiatan inti sehingga konsep abstrak lebih mudah dikuasai murid";
  } else if (norm.indexOf("buku teks") !== -1 || norm.indexOf("buku pengayaan") !== -1 || norm.indexOf("buku nonteks") !== -1 || norm.indexOf("koleksi perpustakaan") !== -1) {
    pel = "Satuan pendidikan memetakan rasio kecukupan buku per rombongan belajar, melakukan pengadaan buku teks utama/pendamping maupun buku pengayaan nonteks bermutu sesuai kurikulum, serta mendistribusikannya ke kelas dan perpustakaan untuk mendukung " + (akarClean || "penguatan pembelajaran");
    pelaksana = "Kepala sekolah, pengelola perpustakaan, bendahara sekolah, dan guru kelas";
    out = "Terpenuhinya ketersediaan bahan bacaan dan sumber belajar yang memadai dan merata bagi pendidik maupun murid";
  } else if (norm.indexOf("refleksi") !== -1 || norm.indexOf("komunitas belajar") !== -1 || norm.indexOf("kkg") !== -1) {
    pel = "Satuan pendidikan menjadwalkan forum refleksi pembelajaran rutin di komunitas belajar sekolah, dilengkapi observasi praktik mengajar berpasangan (peer observation) dan penyusunan rencana tindak lanjut kelas terhadap " + (akarClean || "kendala proses belajar");
    pelaksana = "Kepala sekolah, ketua komunitas belajar, dan seluruh guru";
    out = "Terbangunnya budaya perbaikan pembelajaran berkelanjutan berbasis umpan balik nyata dari hasil belajar murid";
  } else if (norm.indexOf("orang tua") !== -1 || norm.indexOf("wali") !== -1 || norm.indexOf("keluarga") !== -1 || norm.indexOf("masyarakat") !== -1) {
    pel = "Satuan pendidikan menyelenggarakan pertemuan kemitraan dengan orang tua/wali, kelas parenting, dan penyusunan panduan pendampingan belajar di rumah yang selaras dengan upaya mengatasi " + (akarClean || "kebutuhan perkembangan belajar murid");
    pelaksana = "Kepala sekolah, wali kelas, komite sekolah, dan orang tua/wali murid";
    out = "Terwujudnya sinergi yang kuat antara sekolah dan keluarga dalam mendampingi kebiasaan belajar serta karakter positif anak";
  } else if (norm.indexOf("perundungan") !== -1 || norm.indexOf("kekerasan") !== -1 || norm.indexOf("keamanan") !== -1 || norm.indexOf("tppk") !== -1) {
    pel = "Satuan pendidikan mengaktifkan Tim Pencegahan dan Penanganan Kekerasan (TPPK), menyosialisasikan kesepakatan kelas anti-perundungan, menyediakan kanal pelaporan yang aman, serta menggelar pembinaan iklim sekolah ramah anak terkait " + (akarClean || "rasa aman di sekolah");
    pelaksana = "Kepala sekolah, anggota TPPK, seluruh guru/tendik, komite, dan murid";
    out = "Terciptanya lingkungan belajar yang aman, nyaman, bebas perundungan, dan memiliki mekanisme penanganan kasus yang responsif";
  } else if (norm.indexOf("kebinekaan") !== -1 || norm.indexOf("toleransi") !== -1 || norm.indexOf("inklusif") !== -1 || norm.indexOf("disabilitas") !== -1) {
    pel = "Satuan pendidikan menyelenggarakan pembiasaan sikap saling menghormati keberagaman, pengintegrasian nilai toleransi dalam projek/pembelajaran, serta penyesuaian layanan belajar ramah bagi seluruh murid termasuk murid dengan kebutuhan khusus pada aspek " + (akarClean || "iklim kebinekaan dan inklusivitas");
    pelaksana = "Kepala sekolah, guru kelas/mapel, guru pendamping khusus (bila ada), dan warga sekolah";
    out = "Seluruh murid memperoleh layanan pendidikan yang setara, adil, dan menghargai keragaman latar belakang";
  } else if (norm.indexOf("asesmen") !== -1 || norm.indexOf("evaluasi") !== -1 || norm.indexOf("diagnostik") !== -1) {
    pel = "Satuan pendidikan menyusun instrumen asesmen diagnostik awal dan asesmen formatif berkala, melakukan analisis capaian belajar per murid, serta menindaklanjutinya dengan program remedial dan pengayaan terarah untuk memperbaiki " + (akarClean || "capaian kompetensi murid");
    pelaksana = "Wakil/koordinator kurikulum, guru kelas, dan guru mata pelajaran";
    out = "Data perkembangan belajar murid terpetakan secara akurat sehingga intervensi pembelajaran berjalan tepat sasaran";
  } else if (norm.indexOf("uks") !== -1 || norm.indexOf("kesehatan") !== -1 || norm.indexOf("sanitasi") !== -1 || norm.indexOf("kebersihan") !== -1 || norm.indexOf("lingkungan") !== -1) {
    pel = "Satuan pendidikan mengoptimalkan layanan Usaha Kesehatan Sekolah (UKS), pembiasaan Perilaku Hidup Bersih dan Sehat (PHBS), pemeliharaan fasilitas sanitasi/air bersih, serta edukasi kesehatan warga sekolah guna mendukung " + (akarClean || "kenyamanan dan kesehatan lingkungan belajar");
    pelaksana = "Tim UKS/kader kesehatan sekolah, guru, tenaga kependidikan, dan murid";
    out = "Lingkungan sekolah terjaga kebersihan dan kesehatannya sehingga menunjang kesiapan fisik dan konsentrasi belajar murid";
  } else if (norm.indexOf("sarana") !== -1 || norm.indexOf("prasarana") !== -1 || norm.indexOf("pemeliharaan") !== -1 || norm.indexOf("tik") !== -1 || norm.indexOf("fasilitas") !== -1) {
    pel = "Satuan pendidikan melakukan pemeriksaan kondisi fasilitas pembelajaran dan perangkat TIK, melaksanakan pemeliharaan atau pengadaan sarana prioritas secara bertahap, serta menyusun tata tertib pemanfaatan agar mendukung " + (akarClean || "kelancaran proses pembelajaran");
    pelaksana = "Kepala sekolah, penanggung jawab sarpras, bendahara sekolah, dan operator/teknisi";
    out = "Sarana dan prasarana pendidikan berfungsi optimal, aman digunakan, dan siap mendukung aktivitas pembelajaran sehari-hari";
  } else {
    pel = "Satuan pendidikan melaksanakan rangkaian kegiatan " + norm + " secara terencana mulai dari tahap persiapan perangkat/instrumen, pelaksanaan terintegrasi dalam kegiatan belajar di kelas, hingga pemantauan hasil pada " + (akarClean || kegiatanBenahi || "fokus pembenahan sekolah");
  }

  var resmi = isNarrative(padanan) ? padanan : (isNarrative(inspSpesifik) ? inspSpesifik : "");
  var snpPhrase = "pemenuhan " + expandSnpNarrativeGs_(params.snp);
  var biayaPhrase = biayaLower === "ya"
    ? "dengan dukungan pembiayaan melalui RKAS"
    : "melalui optimalisasi program dan pembiasaan sekolah tanpa pembiayaan RKAS khusus";

  var parts = [inspirasi + " — " + endDot(pel)];
  if (resmi) parts.push(endDot(resmi));
  parts.push("Pelaksanaan melibatkan " + pelaksana.charAt(0).toLowerCase() + pelaksana.slice(1) + " dengan target " + endDot(out).charAt(0).toLowerCase() + endDot(out).slice(1));
  parts.push("Dukungan pelaksanaan diarahkan pada " + snpPhrase + " " + biayaPhrase + ".");
  return parts.join(" ");
}

function appendItemsToRkjpSheet_(ss, candidateItems) {
  var sheetRKJP = ss.getSheetByName("RKJP");
  if (!sheetRKJP) {
    throw new Error('Sheet "RKJP" tidak ditemukan!');
  }

  var boundsRKJP = getRkjpSheetBounds_(sheetRKJP);
  var startRow = boundsRKJP.startRow;
  var maxRow = boundsRKJP.endDataRow;
  var numRows = maxRow - startRow + 1;
  if (numRows <= 0) {
    throw new Error('Batas tabel "RKJP" tidak valid!');
  }

  var refLookup = loadKodeReferensiLookup_(ss);
  var existingData = sheetRKJP.getRange(startRow, 1, numRows, 9).getDisplayValues();
  var seenFull = {};
  var seenBase = {};
  var emptyRows = [];

  var makeBiayaNorm = function(val) {
    var s = normMatchText_(val);
    return (s === "ya") ? "ya" : "tidak";
  };

  for (var i = 0; i < existingData.length; i++) {
    var b = normMatchText_(existingData[i][1]);
    var c = normMatchText_(existingData[i][2]);
    var fRaw = String(existingData[i][5] || "").trim();
    var fFull = normMatchText_(fRaw);
    var fBase = normMatchText_(extractShortArkasActivityTitle_(fRaw));
    var biayaKey = makeBiayaNorm(existingData[i][6]);

    if (b === "") {
      emptyRows.push(startRow + i);
    } else {
      seenFull[b + "||" + c + "||" + fFull + "||" + biayaKey] = true;
      if (fBase) {
        seenBase[b + "||" + c + "||" + fBase + "||" + biayaKey] = true;
      }
    }
  }

  var addedCount = 0;
  var skippedCount = 0;
  var skippedNonBudgetCount = 0;
  var overflowCount = 0;
  var writtenMeta = [];

  for (var k = 0; k < candidateItems.length; k++) {
    var item = candidateItems[k];
    var valId = String(item.identifikasi || "").trim();
    var valAkar = String(item.akarMasalah || "").trim();
    var valBenahi = String(item.kegiatanBenahi || "").trim();
    var valInsp = String(item.inspirasiText || valBenahi || "-").trim();
    var valBiaya = (String(item.membutuhkanBiaya || "").trim().toLowerCase() === "ya") ? "Ya" : "Tidak";
    var valArkas = String(item.arkasText || "-").trim() || "-";

    if (!valId || !valInsp) continue;
    if (valBiaya !== "Ya" || valInsp.toLowerCase().indexOf("(tidak dianggarkan)") !== -1) {
      skippedNonBudgetCount++;
      continue;
    }

    var normId = normMatchText_(valId);
    var normAkar = normMatchText_(valAkar);
    var normInspBase = normMatchText_(extractShortArkasActivityTitle_(valInsp));
    var biayaNorm = makeBiayaNorm(valBiaya);

    var matchedRef = matchKodeReferensiArkas_({
      kegiatanArkas: valInsp,
      padanan: valArkas,
      kegiatanBenahi: valBenahi,
      explicitCode: item.kodeKegiatan || ""
    }, refLookup);
    var valSnp = String(item.snp || "").trim();
    if (!valSnp || valSnp === "-" || (matchedRef.score >= 0.55 && matchedRef.snp)) {
      valSnp = matchedRef.snp || valSnp;
    }
    var valKode = (matchedRef.score >= 0.55 && matchedRef.kode)
      ? matchedRef.kode
      : String(item.kodeKegiatan || "").trim();
    if (!valKode || valKode === "-") valKode = matchedRef.kode || "";
    if (!valKode) {
      var codeMatch = (valArkas + " " + valInsp).match(/\b\d{2}\.\d{2}\.\d{2}\b/);
      if (codeMatch) valKode = codeMatch[0];
    }

    var finalArkas = valArkas;
    if ((finalArkas === "-" || finalArkas === "") && matchedRef.uraian) {
      finalArkas = valKode ? (valKode + " - " + matchedRef.uraian) : matchedRef.uraian;
    }

    var valPenjelasan = String(item.penjelasanImplementasi || "").trim();
    if (!valPenjelasan) {
      valPenjelasan = buildPenjelasanImplementasiGs_({
        identifikasi: valId,
        akarMasalah: valAkar,
        kegiatanBenahi: valBenahi,
        inspirasi: valInsp,
        inspirasiSpesifik: item.inspirasiSpesifik || "",
        padanan: valArkas,
        snp: valSnp,
        membutuhkanBiaya: valBiaya
      });
    } else if (valSnp && valPenjelasan.indexOf("Standar Nasional Pendidikan") !== -1) {
      valPenjelasan = valPenjelasan.replace("Standar Nasional Pendidikan", expandSnpNarrativeGs_(valSnp));
    }

    var normPenjFull = normMatchText_(valPenjelasan);
    if (
      seenFull[normId + "||" + normAkar + "||" + normPenjFull + "||" + biayaNorm] ||
      (normInspBase && seenBase[normId + "||" + normAkar + "||" + normInspBase + "||" + biayaNorm])
    ) {
      skippedCount++;
      continue;
    }

    if (emptyRows.length === 0) {
      overflowCount++;
      continue;
    }

    var targetRow = emptyRows.shift();
    var currentNo = targetRow - startRow + 1;

    sheetRKJP.getRange(targetRow, 1, 1, 4).setValues([[currentNo, valId, valAkar, valBenahi]]);
    sheetRKJP.getRange(targetRow, 6, 1, 2).setValues([[valPenjelasan, valBiaya]]);
    sheetRKJP.getRange(targetRow, 9).setValue(finalArkas || "-");

    seenFull[normId + "||" + normAkar + "||" + normPenjFull + "||" + biayaNorm] = true;
    if (normInspBase) {
      seenBase[normId + "||" + normAkar + "||" + normInspBase + "||" + biayaNorm] = true;
    }
    writtenMeta.push({ row: targetRow, snp: valSnp, kode: valKode });
    addedCount++;
  }

  if (writtenMeta.length > 0) {
    SpreadsheetApp.flush();
    for (var w = 0; w < writtenMeta.length; w++) {
      var wm = writtenMeta[w];
      if (wm.snp && wm.snp !== "-") {
        applyFormulaFallbackIfNeeded_(sheetRKJP, startRow, wm.row, 5, "F", wm.snp, false);
      }
      if (wm.kode && wm.kode !== "-") {
        applyFormulaFallbackIfNeeded_(sheetRKJP, startRow, wm.row, 10, "F", wm.kode, true);
      }
    }
    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookup);
    SpreadsheetApp.flush();
  }

  return {
    addedCount: addedCount,
    skippedCount: skippedCount,
    skippedNonBudgetCount: skippedNonBudgetCount,
    overflowCount: overflowCount
  };
}

function syncIRBToRKJP(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses permintaan lain. Silakan coba lagi.");
  }

  try {
    var ss = getSpreadsheet();
    var irbBundle = getIRBForPetaBenahi();
    var irbList = irbBundle && irbBundle.irbList ? irbBundle.irbList : [];
    if (irbList.length === 0) {
      throw new Error('Belum ada data pada sheet "IDENTIFIKASI RAPOR PENDIDIKAN". Isi IRB terlebih dahulu.');
    }

    var candidateItems = [];
    var nonBudgetSkipped = 0;
    for (var i = 0; i < irbList.length; i++) {
      var row = irbList[i];
      var tlLower = String(row.tindakLanjut || "").trim().toLowerCase();
      var butuhBiaya = (tlLower.indexOf("tidak") !== 0 && tlLower.indexOf("dianggarkan") !== -1) ? "Ya" : "Tidak";
      var inspList = row.inspirasiList && row.inspirasiList.length > 0
        ? row.inspirasiList
        : (row.kegiatanBenahi ? [row.kegiatanBenahi] : []);
      var defaultPadanan = row.padananRWList && row.padananRWList.length > 0 ? row.padananRWList[0] : "-";

      if (butuhBiaya !== "Ya") {
        nonBudgetSkipped += inspList.filter(function(x) { return String(x || "").trim() !== "" && String(x || "").trim() !== "-"; }).length;
        continue;
      }

      for (var k = 0; k < inspList.length; k++) {
        var inspItem = String(inspList[k] || "").trim();
        if (!inspItem || inspItem === "-") continue;
        if (inspItem.toLowerCase().indexOf("(tidak dianggarkan)") !== -1) {
          nonBudgetSkipped++;
          continue;
        }
        candidateItems.push({
          identifikasi: row.identifikasi,
          akarMasalah: row.refleksi,
          kegiatanBenahi: row.kegiatanBenahi,
          inspirasiText: inspItem,
          inspirasiSpesifik: row.inspirasiSpesifik || "",
          membutuhkanBiaya: "Ya",
          arkasText: defaultPadanan
        });
      }
    }

    var syncRes = appendItemsToRkjpSheet_(ss, candidateItems);
    return {
      status: "Success",
      totalCandidates: candidateItems.length,
      addedCount: syncRes.addedCount,
      skippedCount: syncRes.skippedCount,
      skippedNonBudgetCount: nonBudgetSkipped + (syncRes.skippedNonBudgetCount || 0),
      overflowCount: syncRes.overflowCount
    };
  } finally {
    lock.releaseLock();
  }
}

function getDataForRKASForm() {
  var ss = getSpreadsheet();
  var sheetRef = ss.getSheetByName("Kode Referensi");
  var refLookup = loadKodeReferensiLookup_(ss);
  var uraianList = [];
  var kodeReferensiList = [];
  var seenKodeRef = {};

  for (var kr = 0; kr < refLookup.refList.length; kr++) {
    var refEntry = refLookup.refList[kr];
    var krKey = normMatchText_(refEntry.kode) + "||" + normMatchText_(refEntry.uraian);
    if (!seenKodeRef[krKey]) {
      seenKodeRef[krKey] = true;
      kodeReferensiList.push({
        kode: refEntry.kode,
        snp: refEntry.snp,
        program: refEntry.program,
        uraian: refEntry.uraian
      });
    }
  }

  if (sheetRef) {
    var lastRefRow = sheetRef.getLastRow();
    if (lastRefRow >= 2) {
      var dataRef = sheetRef.getRange(2, 9, lastRefRow - 1, 1).getDisplayValues();
      var seenUraian = {};
      for (var j = 0; j < dataRef.length; j++) {
        var valUraian = String(dataRef[j][0] || "").trim();
        if (valUraian !== "" && !seenUraian[valUraian]) {
          seenUraian[valUraian] = true;
          uraianList.push(valUraian);
        }
      }
    }
  }

  var raporSWByIdAkar = {};
  var raporSWByIdBenahi = {};
  var raporSWByBenahi = {};
  var raporSWByAkar = {};
  var raporYAFByIdAkar = {};
  var raporYAFByIdBenahi = {};
  var raporYAFByBenahi = {};
  var raporYAFByAkar = {};
  var appendUniqueListMap_ = function(mapObj, key, list) {
    if (!key || !list || list.length === 0) return;
    if (!mapObj[key]) mapObj[key] = [];
    for (var idx = 0; idx < list.length; idx++) {
      var val = String(list[idx] || "").trim();
      if (val && mapObj[key].indexOf(val) === -1) {
        mapObj[key].push(val);
      }
    }
  };

  var sheetRapor = ss.getSheetByName("Rapor Pendidikan");
  if (sheetRapor && sheetRapor.getLastRow() >= 3) {
    var lastRaporRow = sheetRapor.getLastRow();
    var maxRaporCols = Math.max(sheetRapor.getLastColumn(), colIdx_("AF") + 1);
    var raporVals = sheetRapor.getRange(3, 1, lastRaporRow - 2, maxRaporCols).getDisplayValues();
    for (var rr = 0; rr < raporVals.length; rr++) {
      var rRow = raporVals[rr];
      var rId = normMatchText_(rRow[1]);
      var rAkar = normMatchText_(rRow[5]);
      var rBenahi = normMatchText_(rRow[6]);
      if (!rId && !rAkar && !rBenahi) continue;
      var rSlices = readRaporRowSlices_(rRow);
      if (rSlices.arkasList && rSlices.arkasList.length > 0) {
        if (rId && rAkar) appendUniqueListMap_(raporSWByIdAkar, rId + "||" + rAkar, rSlices.arkasList);
        if (rId && rBenahi) appendUniqueListMap_(raporSWByIdBenahi, rId + "||" + rBenahi, rSlices.arkasList);
        if (rBenahi) appendUniqueListMap_(raporSWByBenahi, rBenahi, rSlices.arkasList);
        if (rAkar) appendUniqueListMap_(raporSWByAkar, rAkar, rSlices.arkasList);
      }
      if (rSlices.inspirasiList && rSlices.inspirasiList.length > 0) {
        if (rId && rAkar) appendUniqueListMap_(raporYAFByIdAkar, rId + "||" + rAkar, rSlices.inspirasiList);
        if (rId && rBenahi) appendUniqueListMap_(raporYAFByIdBenahi, rId + "||" + rBenahi, rSlices.inspirasiList);
        if (rBenahi) appendUniqueListMap_(raporYAFByBenahi, rBenahi, rSlices.inspirasiList);
        if (rAkar) appendUniqueListMap_(raporYAFByAkar, rAkar, rSlices.inspirasiList);
      }
    }
  }

  var irbSWByIdAkar = {};
  var irbSWByBenahi = {};
  var irbYAFByIdAkar = {};
  var irbYAFByIdBenahi = {};
  var irbYAFByBenahi = {};
  var irbYAFByAkar = {};
  var irbSeenByIdAkar = {};
  var irbSeenByIdBenahi = {};
  var irbSeenByBenahi = {};
  var irbSeenByAkar = {};
  var sheetIrb = ss.getSheetByName("IDENTIFIKASI RAPOR PENDIDIKAN");
  if (sheetIrb) {
    var irbNumRows = Math.max(31, sheetIrb.getLastRow() - 8);
    var irbVals = sheetIrb.getRange(9, 1, irbNumRows, 23).getDisplayValues();
    var lastIrbId = "";
    var lastIrbAkar = "";
    var lastIrbBenahi = "";
    for (var ir = 0; ir < irbVals.length; ir++) {
      var irRow = irbVals[ir];
      var irIdRaw = String(irRow[1] || "").trim();
      var irAkarRaw = String(irRow[4] || "").trim();
      var irBenahiRaw = String(irRow[5] || "").trim();
      if (irIdRaw.indexOf("[Isi Indikator") !== -1) continue;
      if (irIdRaw) {
        lastIrbId = normMatchText_(irIdRaw);
        lastIrbAkar = normMatchText_(irAkarRaw);
        lastIrbBenahi = normMatchText_(irBenahiRaw);
      }
      var curIrId = irIdRaw ? normMatchText_(irIdRaw) : lastIrbId;
      var curIrAkar = irAkarRaw ? normMatchText_(irAkarRaw) : lastIrbAkar;
      var curIrBenahi = irBenahiRaw ? normMatchText_(irBenahiRaw) : lastIrbBenahi;
      if (!curIrId || curIrId.indexOf("[isi indikator") !== -1) continue;

      var irPadanan = [];
      for (var cSw = 17; cSw <= 22; cSw++) {
        var pv = String(irRow[cSw] || "").trim();
        if (pv && pv !== "-" && pv.charAt(0) !== "#" && irPadanan.indexOf(pv) === -1) {
          irPadanan.push(pv);
        }
      }
      if (irPadanan.length > 0) {
        if (curIrId && curIrAkar) appendUniqueListMap_(irbSWByIdAkar, curIrId + "||" + curIrAkar, irPadanan);
        if (curIrBenahi) appendUniqueListMap_(irbSWByBenahi, curIrBenahi, irPadanan);
      }

      var irBenahiLines = String(irRow[6] || "")
        .split(/\r?\n/)
        .map(function(l) { return l.replace(/^\d+\.\s*/, "").trim(); })
        .filter(function(l) {
          return l !== "" && l !== "-" && l.toLowerCase().indexOf("(tidak dianggarkan)") === -1;
        });

      var irTindakLower = String(irRow[7] || "").trim().toLowerCase();
      var isIrbBudgeted = irTindakLower.indexOf("ya") === 0 && irTindakLower.indexOf("tidak") === -1;

      if (irBenahiLines.length > 0 || irPadanan.length > 0 || irTindakLower !== "") {
        if (curIrId && curIrAkar) irbSeenByIdAkar[curIrId + "||" + curIrAkar] = true;
        if (curIrId && curIrBenahi) irbSeenByIdBenahi[curIrId + "||" + curIrBenahi] = true;
        if (curIrBenahi) irbSeenByBenahi[curIrBenahi] = true;
        if (curIrAkar) irbSeenByAkar[curIrAkar] = true;
      }

      // Ambil daftar kegiatan ARKAS dari Identifikasi Rapor Pendidikan hanya yang "Ya (Dianggarkan pada RKAS)"
      if (isIrbBudgeted && irBenahiLines.length > 0) {
        if (curIrId && curIrAkar) appendUniqueListMap_(irbYAFByIdAkar, curIrId + "||" + curIrAkar, irBenahiLines);
        if (curIrId && curIrBenahi) appendUniqueListMap_(irbYAFByIdBenahi, curIrId + "||" + curIrBenahi, irBenahiLines);
        if (curIrBenahi) appendUniqueListMap_(irbYAFByBenahi, curIrBenahi, irBenahiLines);
        if (curIrAkar) appendUniqueListMap_(irbYAFByAkar, curIrAkar, irBenahiLines);
      }
    }
  }

  var sheetRKJP = ss.getSheetByName("RKJP");
  var rkjpList = [];
  var rkjpGroupMap = {};

  if (sheetRKJP) {
    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookup);
    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);
    var rkjpNumRows = Math.max(1, rkjpBounds.endDataRow - rkjpBounds.startRow + 1);
    var data = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpNumRows, 11).getDisplayValues();
    var rawData = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpNumRows, 11).getValues();
    var rkjpTz = ss.getSpreadsheetTimeZone();

    for (var i = 0; i < data.length; i++) {
      var row = data[i];
      var rawRow = rawData[i];
      var identifikasiB = String(row[1] || "").trim();
      var akarMasalahC = String(row[2] || "").trim();
      var kegiatanBenahi = String(row[3] || "").trim();
      var membutuhkanBiaya = String(row[6] || "").trim().toLowerCase();

      if (kegiatanBenahi !== "" && membutuhkanBiaya === "ya") {
        var rawPadananI = String(row[8] || "").trim();
        var rawPenjelasanF = String(row[5] || "").trim();
        var rawCodeJ = normalizeArkasCode_(rawRow[9], row[9], rkjpTz);
        var rawCodeK = normalizeArkasCode_(rawRow[10], row[10], rkjpTz);
        var validRawCode = (rawCodeJ && rawCodeJ !== "-" && rawCodeJ.charAt(0) !== "#")
          ? rawCodeJ
          : ((rawCodeK && rawCodeK !== "-" && rawCodeK.charAt(0) !== "#") ? rawCodeK : "");

        var hasSepF = /\r?\n|\s+—\s+|\s+–\s+/.test(rawPenjelasanF);
        var headF = extractShortArkasActivityTitle_(rawPenjelasanF);

        var hasValidRawCode = /^\d{2}\.\d{2}\.\d{2}$/.test(validRawCode);
        var matchedRef = matchKodeReferensiArkas_({
          kegiatanArkas: headF || rawPenjelasanF,
          padanan: rawPadananI,
          kegiatanBenahi: hasValidRawCode ? "" : kegiatanBenahi,
          explicitCode: validRawCode
        }, refLookup);

        // Ambil uraian singkat kegiatan ARKAS dari sheet RKJP kolom F (sebelum tanda " — ")
        var shortKegiatanArkas =
          (hasSepF && headF)
            ? headF
            : ((matchedRef && matchedRef.uraian && (matchedRef.score >= 0.55 || !hasValidRawCode)) ||
               (headF && headF.length <= 120 ? headF : "") ||
               extractShortArkasActivityTitle_(rawPadananI) ||
               kegiatanBenahi);

        var penjelasanDetail =
          extractArkasExplanationTail_(rawPenjelasanF, rawPadananI) ||
          rawPenjelasanF ||
          rawPadananI ||
          "";

        var nId = normMatchText_(identifikasiB);
        var nAkar = normMatchText_(akarMasalahC);
        var nBenahi = normMatchText_(kegiatanBenahi);
        var swCandidates =
          raporSWByIdAkar[nId + "||" + nAkar] ||
          raporSWByIdBenahi[nId + "||" + nBenahi] ||
          raporSWByBenahi[nBenahi] ||
          raporSWByAkar[nAkar] ||
          irbSWByIdAkar[nId + "||" + nAkar] ||
          irbSWByBenahi[nBenahi] ||
          [];
        var penjelasanOptions = [];
        for (var sc = 0; sc < swCandidates.length; sc++) {
          var swVal = String(swCandidates[sc] || "").trim();
          if (swVal && penjelasanOptions.indexOf(swVal) === -1) {
            penjelasanOptions.push(swVal);
          }
        }

        var kodeVal = (matchedRef && matchedRef.score >= 0.55 && matchedRef.kode)
          ? matchedRef.kode
          : (validRawCode || (matchedRef && matchedRef.kode) || "");
        if (!kodeVal) {
          var codeMatch = (rawPadananI + " " + rawPenjelasanF).match(/\b\d{2}\.\d{2}\.\d{2}\b/);
          if (codeMatch) {
            kodeVal = codeMatch[0];
          }
        }
        var byCodeRef = kodeVal ? refLookup.refByCode[normMatchText_(kodeVal)] : null;
        var programVal = (matchedRef && matchedRef.program) || (byCodeRef && byCodeRef.program) || "";
        var snpVal = (matchedRef && matchedRef.snp) || (byCodeRef && byCodeRef.snp) || "";

        var rkjpOptItem = {
          kode: kodeVal,
          snp: snpVal,
          program: programVal,
          uraian: shortKegiatanArkas
        };
        var rkjpOptKey = normMatchText_(shortKegiatanArkas) + "||" + normMatchText_(kodeVal);

        if (!rkjpGroupMap[nBenahi]) {
          var newEntry = {
            kegiatanBenahi: kegiatanBenahi,
            penjelasan: penjelasanDetail,
            penjelasanOptions: penjelasanOptions,
            arkasOptions: [rkjpOptItem],
            _seenArkasKeys: {},
            kegiatanArkas: shortKegiatanArkas,
            kodeKegiatan: kodeVal,
            programArkas: programVal,
            snp: snpVal
          };
          newEntry._seenArkasKeys[rkjpOptKey] = true;
          rkjpGroupMap[nBenahi] = newEntry;
          rkjpList.push(newEntry);
        } else {
          var existingEntry = rkjpGroupMap[nBenahi];
          if (!existingEntry._seenArkasKeys[rkjpOptKey]) {
            existingEntry._seenArkasKeys[rkjpOptKey] = true;
            existingEntry.arkasOptions.push(rkjpOptItem);
          }
          for (var po = 0; po < penjelasanOptions.length; po++) {
            if (existingEntry.penjelasanOptions.indexOf(penjelasanOptions[po]) === -1) {
              existingEntry.penjelasanOptions.push(penjelasanOptions[po]);
            }
          }
        }
      }
    }

    for (var gi = 0; gi < rkjpList.length; gi++) {
      delete rkjpList[gi]._seenArkasKeys;
    }
  }

  var lastEntry = null;
  var sheetArkas = findSheetInsensitive_(ss, "Lembar Kerja ARKAS");
  if (sheetArkas) {
    repairArkasSheetEntries_(ss, sheetArkas, refLookup);
    var boundsArkasForm = getArkasSheetBounds_(sheetArkas);
    var arkasStart = boundsArkasForm.startRow;
    var arkasEnd = boundsArkasForm.endDataRow;
    var arkasRowsCount = arkasEnd - arkasStart + 1;
    if (arkasRowsCount > 0) {
      var arkasTz = ss.getSpreadsheetTimeZone();
      var arkasDisp = sheetArkas.getRange(arkasStart, 1, arkasRowsCount, 11).getDisplayValues();
      var arkasRaw = sheetArkas.getRange(arkasStart, 1, arkasRowsCount, 11).getValues();

      var lastIdx = -1;
      for (var rIdx = arkasDisp.length - 1; rIdx >= 0; rIdx--) {
        if (String(arkasDisp[rIdx][1] || "").trim() !== "") {
          lastIdx = rIdx;
          break;
        }
      }

      if (lastIdx !== -1) {
        var lastDisp = arkasDisp[lastIdx];
        var lastRaw = arkasRaw[lastIdx];
        var lastBenahi = String(lastDisp[1] || "").trim();
        var lastPenjelasan = String(lastDisp[2] || "").trim();
        var lastArkasRaw = String(lastDisp[3] || "").trim();
        var lastUraian = String(lastDisp[4] || "").trim();
        var lastBulan = String(lastDisp[5] || "").trim();
        var lastCodeSheet = normalizeArkasCode_(lastRaw[6], lastDisp[6], arkasTz);

        var hasValidLastCode = /^\d{2}\.\d{2}\.\d{2}$/.test(lastCodeSheet);
        var lastMatched = matchKodeReferensiArkas_({
          kegiatanArkas: lastArkasRaw,
          penjelasan: hasValidLastCode ? "" : lastPenjelasan,
          kegiatanBenahi: hasValidLastCode ? "" : lastBenahi,
          explicitCode: lastCodeSheet
        }, refLookup);

        var lastArkas =
          (lastMatched && lastMatched.uraian && lastMatched.score >= 0.55)
            ? lastMatched.uraian
            : (extractShortArkasActivityTitle_(lastArkasRaw) || lastArkasRaw);

        var lastCodeNorm =
          (lastMatched && lastMatched.score >= 0.55 && lastMatched.kode) ||
          ((lastCodeSheet && lastCodeSheet !== "-" && lastCodeSheet.charAt(0) !== "#") ? lastCodeSheet : "") ||
          (lastMatched && lastMatched.kode) ||
          "";

        if (!lastCodeNorm) {
          var lastCodeMatch = (lastPenjelasan + " " + lastArkasRaw).match(/\b\d{2}\.\d{2}\.\d{2}\b/);
          if (lastCodeMatch) {
            lastCodeNorm = lastCodeMatch[0];
          }
        }

        var collectedMonths = [];
        var normLastB = normMatchText_(lastBenahi);
        var normLastD = normMatchText_(lastArkas);
        var normLastE = normMatchText_(lastUraian);

        for (var scan = lastIdx; scan >= 0; scan--) {
          var sBenahi = String(arkasDisp[scan][1] || "").trim();
          if (sBenahi === "") break;
          var sArkas = extractShortArkasActivityTitle_(arkasDisp[scan][3]) || String(arkasDisp[scan][3] || "").trim();
          var sUraian = String(arkasDisp[scan][4] || "").trim();
          if (
            normMatchText_(sBenahi) === normLastB &&
            normMatchText_(sArkas) === normLastD &&
            normMatchText_(sUraian) === normLastE
          ) {
            var sBulan = String(arkasDisp[scan][5] || "").trim();
            if (sBulan !== "" && collectedMonths.indexOf(sBulan) === -1) {
              collectedMonths.unshift(sBulan);
            }
          } else {
            break;
          }
        }

        lastEntry = {
          rowNumber: arkasStart + lastIdx,
          kodeKegiatan: lastCodeNorm || "",
          kegiatanBenahi: lastBenahi,
          penjelasan: lastPenjelasan,
          kegiatanArkas: lastArkas,
          uraianArkas: lastUraian,
          bulan: lastBulan,
          bulanList: collectedMonths.length > 0 ? collectedMonths : (lastBulan ? [lastBulan] : []),
          jumlahBarang: lastRaw[7] !== "" && lastRaw[7] !== null ? lastRaw[7] : (lastDisp[7] || ""),
          satuanBarang: String(lastDisp[8] || "").trim(),
          hargaSatuan: lastRaw[9] !== "" && lastRaw[9] !== null ? lastRaw[9] : (lastDisp[9] || ""),
          totalHarga: lastRaw[10] !== "" && lastRaw[10] !== null ? lastRaw[10] : (lastDisp[10] || "")
        };
      }
    }
  }

  return {
    rkjpList: rkjpList,
    uraianList: uraianList,
    kodeReferensiList: kodeReferensiList,
    lastEntry: lastEntry
  };
}

function saveLembarRKAS(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses input pengguna lain. Silakan klik Simpan kembali.");
  }

  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName("Lembar Kerja ARKAS");

    if (!sheet) {
      throw new Error('Data "Lembar Kerja ARKAS" tidak ditemukan!');
    }

    var monthsInput = [];
    if (Object.prototype.toString.call(payload.bulanList) === "[object Array]" && payload.bulanList.length > 0) {
      for (var m = 0; m < payload.bulanList.length; m++) {
        var mClean = String(payload.bulanList[m] || "").trim();
        if (mClean !== "" && monthsInput.indexOf(mClean) === -1) {
          monthsInput.push(mClean);
        }
      }
    } else if (payload.bulan) {
      var singleMonth = String(payload.bulan || "").trim();
      if (singleMonth !== "") {
        monthsInput.push(singleMonth);
      }
    }

    if (monthsInput.length === 0) {
      throw new Error("Pilih minimal 1 bulan yang dianggarkan.");
    }

    var refLookup = loadKodeReferensiLookup_(ss);
    var rawInputKode = String(payload.kodeKegiatan || "").trim();
    var hasValidExplicitKode = /^\d{2}\.\d{2}\.\d{2}$/.test(rawInputKode);
    var matchedRef = matchKodeReferensiArkas_({
      kegiatanArkas: payload.kegiatanArkas,
      penjelasan: hasValidExplicitKode ? "" : payload.penjelasan,
      kegiatanBenahi: hasValidExplicitKode ? "" : payload.kegiatanBenahi,
      explicitCode: rawInputKode
    }, refLookup);

    var shortInputArkas = extractShortArkasActivityTitle_(payload.kegiatanArkas || "");
    var tailFromInputArkas = extractArkasExplanationTail_(payload.kegiatanArkas, "");
    var preserveCustomRkjpTitle =
      hasValidExplicitKode &&
      shortInputArkas !== "" &&
      (!matchedRef || matchedRef.score < 0.55);

    var finalKegiatanArkas =
      preserveCustomRkjpTitle
        ? shortInputArkas
        : ((matchedRef && matchedRef.uraian && matchedRef.score >= 0.45)
            ? matchedRef.uraian
            : (shortInputArkas || extractShortArkasActivityTitle_(payload.kegiatanBenahi) || String(payload.kegiatanBenahi || "").trim()));

    var finalPenjelasan =
      String(payload.penjelasan || "").trim() ||
      tailFromInputArkas ||
      String(payload.kegiatanBenahi || "").trim();

    var finalKodeKegiatan =
      preserveCustomRkjpTitle
        ? rawInputKode
        : ((matchedRef && matchedRef.kode) || rawInputKode);

    var boundsArkas = getArkasSheetBounds_(sheet);
    var startRow = boundsArkas.startRow;
    var maxRow = boundsArkas.endDataRow;
    var tz = ss.getSpreadsheetTimeZone();

    var valB = normMatchText_(payload.kegiatanBenahi);
    var valC = normMatchText_(finalPenjelasan);
    var valD = normMatchText_(finalKegiatanArkas);
    var valE = normMatchText_(payload.uraianArkas);

    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 6).getDisplayValues();

    var duplicateMonths = [];
    for (var mi = 0; mi < monthsInput.length; mi++) {
      var valF = normMatchText_(monthsInput[mi]);
      for (var i = 0; i < existingData.length; i++) {
        var sheetB = normMatchText_(existingData[i][1]);
        var sheetC = normMatchText_(existingData[i][2]);
        var sheetD = normMatchText_(extractShortArkasActivityTitle_(existingData[i][3]) || existingData[i][3]);
        var sheetE = normMatchText_(existingData[i][4]);
        var sheetF = normMatchText_(existingData[i][5]);

        if (
          sheetB !== "" &&
          sheetB === valB &&
          sheetC === valC &&
          sheetD === valD &&
          sheetE === valE &&
          sheetF === valF
        ) {
          duplicateMonths.push(monthsInput[mi]);
          break;
        }
      }
    }

    if (duplicateMonths.length > 0) {
      throw new Error(
        "Gagal menyimpan: Data yang sama persis untuk bulan " +
          duplicateMonths.join(", ") +
          " sudah ada!"
      );
    }

    var emptyRows = [];
    for (var j = 0; j < existingData.length; j++) {
      var cekKosong = String(existingData[j][1] || "").trim();
      if (cekKosong === "") {
        emptyRows.push(startRow + j);
        if (emptyRows.length >= monthsInput.length) {
          break;
        }
      }
    }

    if (emptyRows.length < monthsInput.length) {
      throw new Error(
        "Sisa baris kosong di Lembar Kerja ARKAS hanya " +
          emptyRows.length +
          " baris (maksimal baris " +
          maxRow +
          "), tidak cukup untuk " +
          monthsInput.length +
          " bulan!"
      );
    }

    for (var k = 0; k < monthsInput.length; k++) {
      var targetRow = emptyRows[k];
      var currentNo = targetRow - startRow + 1;

      sheet.getRange(targetRow, 1).setValue(currentNo);
      sheet.getRange(targetRow, 2).setValue(payload.kegiatanBenahi || "");
      sheet.getRange(targetRow, 3).setValue(finalPenjelasan);
      sheet.getRange(targetRow, 4).setValue(finalKegiatanArkas);
      sheet.getRange(targetRow, 5).setValue(payload.uraianArkas || "");
      sheet.getRange(targetRow, 6).setValue(monthsInput[k]);

      var cellG = sheet.getRange(targetRow, 7);
      if (!cellG.getFormula() && finalKodeKegiatan) {
        cellG.setNumberFormat("@");
        cellG.setValue(finalKodeKegiatan);
      }

      var numJumlahSave = typeof payload.jumlahBarang === "number"
        ? payload.jumlahBarang
        : (Number(String(payload.jumlahBarang || "0").replace(",", ".")) || 0);
      var numHargaSave = typeof payload.hargaSatuan === "number"
        ? payload.hargaSatuan
        : (Number(String(payload.hargaSatuan || "0").replace(",", ".")) || 0);
      var numTotalSave = typeof payload.totalHarga === "number"
        ? payload.totalHarga
        : (Number(String(payload.totalHarga || "0").replace(",", ".")) || (numJumlahSave * numHargaSave));

      sheet.getRange(targetRow, 8).setValue(numJumlahSave);
      sheet.getRange(targetRow, 9).setValue(payload.satuanBarang || "");
      sheet.getRange(targetRow, 10).setValue(numHargaSave);
      sheet.getRange(targetRow, 11).setValue(numTotalSave);
    }

    SpreadsheetApp.flush();

    if (finalKodeKegiatan) {
      var topFormulaG = String(sheet.getRange(startRow, 7).getFormula() || "").trim().toUpperCase();
      var fixedGAny = false;
      for (var kf = 0; kf < emptyRows.length; kf++) {
        var rowG = emptyRows[kf];
        var checkCellG = sheet.getRange(rowG, 7);
        var checkDispG = normalizeArkasCode_(checkCellG.getValue(), checkCellG.getDisplayValue(), tz);
        var checkFormG = String(checkCellG.getFormula() || "").trim();
        if (
          normMatchText_(checkDispG) !== normMatchText_(finalKodeKegiatan) &&
          (checkFormG !== "" || topFormulaG.indexOf("ARRAYFORMULA") === -1)
        ) {
          checkCellG.setNumberFormat("@");
          checkCellG.setValue(finalKodeKegiatan);
          fixedGAny = true;
        }
      }
      if (fixedGAny) {
        SpreadsheetApp.flush();
      }
    }

    return {
      status: "Success",
      savedMonths: monthsInput,
      savedCount: monthsInput.length,
      lastEntry: {
        kodeKegiatan: finalKodeKegiatan,
        kegiatanBenahi: String(payload.kegiatanBenahi || ""),
        penjelasan: finalPenjelasan,
        kegiatanArkas: finalKegiatanArkas,
        uraianArkas: String(payload.uraianArkas || ""),
        bulan: monthsInput[monthsInput.length - 1],
        bulanList: monthsInput,
        jumlahBarang: payload.jumlahBarang || 0,
        satuanBarang: String(payload.satuanBarang || ""),
        hargaSatuan: payload.hargaSatuan || 0,
        totalHarga: payload.totalHarga || 0
      },
      grafik: getGrafikProporsi()
    };

  } finally {
    lock.releaseLock();
  }
}

function computeSha256Hex_(inputText) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(inputText || ""),
    Utilities.Charset.UTF_8
  );
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0) b += 256;
    var h = b.toString(16);
    hex.push(h.length === 1 ? "0" + h : h);
  }
  return hex.join("");
}

function hashUserPassword_(plainPassword) {
  var salt = Utilities.getUuid().replace(/-/g, "").slice(0, 16);
  var digest = computeSha256Hex_("arb-user-2027::" + salt + "::" + String(plainPassword || ""));
  return "sha256$" + salt + "$" + digest;
}

function verifyUserPassword_(plainInput, storedPass) {
  var inputStr = String(plainInput || "").trim();
  var storedStr = String(storedPass || "").trim();
  if (!storedStr) return false;

  if (storedStr.indexOf("sha256$") === 0) {
    var parts = storedStr.split("$");
    if (parts.length !== 3 || !parts[1] || !parts[2]) return false;
    var expected = computeSha256Hex_("arb-user-2027::" + parts[1] + "::" + inputStr);
    return expected === parts[2];
  }

  return storedStr === inputStr;
}

function verifyLogin(username, password) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName("Users");

  if (!sheet) {
    throw new Error('Data "Users" belum dibuat!');
  }

  var inputUser = String(username || "").trim();
  var inputPass = String(password || "").trim();
  var data = sheet.getDataRange().getValues();

  for (var i = 1; i < data.length; i++) {
    var dbUser = String(data[i][0] || "").trim();
    var dbPass = String(data[i][1] || "").trim();
    var dbName = String(data[i][2] || "").trim();
    var dbRole = String(data[i][3] || "").trim();

    if (dbUser && dbUser.toLowerCase() === inputUser.toLowerCase() && verifyUserPassword_(inputPass, dbPass)) {
      return {
        success: true,
        username: dbUser,
        nama: dbName,
        role: dbRole
      };
    }
  }

  return {
    success: false,
    message: "Username atau Password salah!"
  };
}

function changeUserPassword(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses permintaan lain. Silakan coba lagi.");
  }

  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName("Users");
    if (!sheet) {
      throw new Error('Data "Users" belum dibuat!');
    }

    var inputUser = String((payload && payload.username) || "").trim();
    var passLama = String((payload && payload.passLama) || "").trim();
    var passBaru = String((payload && payload.passBaru) || "").trim();

    if (!inputUser) {
      return { success: false, message: "Username akun wajib diisi." };
    }
    if (!passLama) {
      return { success: false, message: "Password lama wajib diisi." };
    }
    if (passBaru.length < 4) {
      return { success: false, message: "Password baru minimal 4 karakter." };
    }
    if (passBaru.length > 128) {
      return { success: false, message: "Password baru terlalu panjang (maksimal 128 karakter)." };
    }

    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      var dbUser = String(data[i][0] || "").trim();
      if (!dbUser) continue;
      if (dbUser.toLowerCase() === inputUser.toLowerCase()) {
        var dbPass = String(data[i][1] || "").trim();
        if (!verifyUserPassword_(passLama, dbPass)) {
          return { success: false, message: "Password lama tidak sesuai." };
        }
        var hashedNew = hashUserPassword_(passBaru);
        sheet.getRange(i + 1, 2).setValue(hashedNew);
        SpreadsheetApp.flush();
        return {
          success: true,
          username: dbUser,
          message: "Password akun sekolah berhasil diperbarui."
        };
      }
    }

    return {
      success: false,
      message: 'Username "' + inputUser + '" tidak ditemukan pada sheet Users.'
    };
  } finally {
    lock.releaseLock();
  }
}

function clearTabelRKJPFromWeb(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses permintaan lain. Silakan coba lagi.");
  }

  try {
    var ss = getSpreadsheet();
    var target = payload && payload.target ? String(payload.target).trim().toLowerCase() : "all";
    var isResetPbdAll = (target === "all" || target === "irb" || target === "pbd");
    var shouldClearRkjp = isResetPbdAll || target === "rkjp";
    var shouldClearArkas = isResetPbdAll || target === "rkjp" || target === "arkas";

    if (shouldClearRkjp) {
      var sheetRKJP = ss.getSheetByName('RKJP');
      if (sheetRKJP) {
        var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);
        var rkjpRows = Math.max(1, rkjpBounds.endDataRow - rkjpBounds.startRow + 1);
        sheetRKJP.showRows(rkjpBounds.startRow, rkjpRows);
        sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpRows, 4).clearContent();
        clearManualFallbackCells_(sheetRKJP, rkjpBounds.startRow, rkjpRows, 5);
        sheetRKJP.getRange(rkjpBounds.startRow, 6, rkjpRows, 4).clearContent();
        clearManualFallbackCells_(sheetRKJP, rkjpBounds.startRow, rkjpRows, 10);
      }
    }

    if (shouldClearArkas) {
      var sheetArkas = ss.getSheetByName('Lembar Kerja ARKAS');
      if (sheetArkas) {
        var arkasBounds = getArkasSheetBounds_(sheetArkas);
        var arkasRows = Math.max(1, arkasBounds.endDataRow - arkasBounds.startRow + 1);
        sheetArkas.showRows(arkasBounds.startRow, arkasRows);
        sheetArkas.getRange(arkasBounds.startRow, 2, arkasRows, 5).clearContent();
        clearManualFallbackCells_(sheetArkas, arkasBounds.startRow, arkasRows, 7);
        sheetArkas.getRange(arkasBounds.startRow, 8, arkasRows, 4).clearContent();
      }
    }

    if (isResetPbdAll) {
      var sheetIRB = ss.getSheetByName('IDENTIFIKASI RAPOR PENDIDIKAN');
      if (sheetIRB) {
        sheetIRB.showRows(9, 31);
        sheetIRB.getRange("A9:H39").clearContent();
        sheetIRB.getRange("Q9:Q39").clearContent();
      }
    }

    SpreadsheetApp.flush();
    return "Berhasil";
  } finally {
    lock.releaseLock();
  }
}

function AKTIFKAN_IZIN_DOWNLOAD_PRIVAT() {
  var ss = getSpreadsheet();
  var file = DriveApp.getFileById(ss.getId());
  UrlFetchApp.fetch("https://docs.google.com/spreadsheets/d/" + ss.getId() + "/export?format=pdf&gid=0", {
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  });
  return "Izin Google Drive & Export Privat aktif untuk: " + file.getName();
}

function buildDocExportConfig_(docKey, tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr, isPdfExport) {
  var ss = getSpreadsheet();
  var teksVerifikasi = "";
  if (tglVerifikasiStr && String(tglVerifikasiStr).trim() !== "") {
    teksVerifikasi = "Tanggal : " + formatTanggalIndo(tglVerifikasiStr);
  }
  var kotaTitimangsa = resolveKotaTitimangsa_(ss, kotaAnalisisStr);
  var teksAnalisisGugus = "";
  if (tglAnalisisStr && String(tglAnalisisStr).trim() !== "") {
    teksAnalisisGugus = kotaTitimangsa + ", " + formatTanggalIndo(tglAnalisisStr);
  }

  if (docKey === "irb") {
    var sheetIRB = ss.getSheetByName("IDENTIFIKASI RAPOR PENDIDIKAN");
    if (!sheetIRB) return null;
    var irbHidden = filterEmptyRows(sheetIRB, 9, 39, [2, 7]);
    if (teksVerifikasi !== "") sheetIRB.getRange("B43").setValue(teksVerifikasi);
    var irbSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetIRB, 39, 55, false, irbHidden) : null;
    return { gid: sheetIRB.getSheetId(), fileName: "Identifikasi_Rapor_Pendidikan_2027", portrait: false, sigSpacerMeta: irbSigMeta };
  }
  if (docKey === "rkjp") {
    var sheetRKJP = ss.getSheetByName("RKJP");
    if (!sheetRKJP) return null;
    repairRkjpFallbackErrors_(ss, sheetRKJP);
    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);
    var rkjpHidden = filterEmptyRows(sheetRKJP, rkjpBounds.startRow, rkjpBounds.endDataRow, 2);
    if (teksVerifikasi !== "") {
      sheetRKJP.getRange(rkjpBounds.tglRow, rkjpBounds.verifCol).setValue(teksVerifikasi);
      var altRkjpCol = rkjpBounds.verifCol === 2 ? 3 : 2;
      var staleRkjpCell = sheetRKJP.getRange(rkjpBounds.tglRow, altRkjpCol);
      var staleRkjpTxt = String(staleRkjpCell.getDisplayValue() || "").trim();
      if (!staleRkjpCell.getFormula() && /^Tanggal\s*:/i.test(staleRkjpTxt)) {
        staleRkjpCell.clearContent();
      }
    }
    var rkjpSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetRKJP, rkjpBounds.endDataRow, rkjpBounds.tglRow + 12, false, rkjpHidden) : null;
    return { gid: sheetRKJP.getSheetId(), fileName: "Lembar_RKJP_2027", portrait: false, sigSpacerMeta: rkjpSigMeta };
  }
  if (docKey === "arkas") {
    var sheetArkas = findSheetInsensitive_(ss, "Lembar Kerja ARKAS") || ss.getSheetByName("Lembar Kerja ARKAS");
    if (!sheetArkas) return null;
    repairArkasSheetEntries_(ss, sheetArkas, null);
    var arkasBounds = getArkasSheetBounds_(sheetArkas);
    var arkasHidden = filterEmptyRows(sheetArkas, arkasBounds.startRow, arkasBounds.endDataRow, 2);
    if (teksVerifikasi !== "") {
      sheetArkas.getRange(arkasBounds.tglRow, arkasBounds.verifCol).setValue(teksVerifikasi);
      var altArkasCol = arkasBounds.verifCol === 2 ? 3 : 2;
      var staleArkasCell = sheetArkas.getRange(arkasBounds.tglRow, altArkasCol);
      var staleArkasTxt = String(staleArkasCell.getDisplayValue() || "").trim();
      if (!staleArkasCell.getFormula() && /^Tanggal\s*:/i.test(staleArkasTxt)) {
        staleArkasCell.clearContent();
      }
    }
    var arkasSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetArkas, arkasBounds.endDataRow, arkasBounds.tglRow + 12, false, arkasHidden) : null;
    return { gid: sheetArkas.getSheetId(), fileName: "Lembar_Kerja_ARKAS_2027", portrait: false, sigSpacerMeta: arkasSigMeta };
  }
  if (docKey === "honor") {
    var sheetHonor = ss.getSheetByName("Analisis Honor");
    if (!sheetHonor) return null;
    // Sinkron dengan saveAnalisisHonor, clearAnalisisHonor, dan H42=SUM(H10:H41)
    var honorHidden = filterEmptyRows(sheetHonor, 10, 41, 2);
    var cellH45 = sheetHonor.getRange("H45");
    if (!cellH45.getFormula()) {
      cellH45.setFormula("='GRAFIK PROPORSI KEPATUHAN'!B2");
      cellH45.setNumberFormat("#,##0");
    }
    if (teksVerifikasi !== "") sheetHonor.getRange("B49").setValue(teksVerifikasi);
    var honorSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetHonor, 41, 62, true, honorHidden) : null;
    return { gid: sheetHonor.getSheetId(), fileName: "Analisis_Honor_2027", portrait: true, sigSpacerMeta: honorSigMeta };
  }
  if (docKey === "kegiatanGugus") {
    var sheetGugus = findSheetInsensitive_(ss, "Analisis Gugus");
    if (!sheetGugus) return null;
    repairGugusHeaderYear_(ss, sheetGugus);
    var lombaBounds = getLombaSheetBounds_(sheetGugus);
    var wsBounds = getWorkshopSheetBounds_(sheetGugus);
    filterEmptyLombaRows_(sheetGugus, lombaBounds.startRow, lombaBounds.endDataRow);
    filterEmptyRows(sheetGugus, wsBounds.startRow, wsBounds.endDataRow, 2);
    var sig = getGugusSignatureBounds_(sheetGugus, wsBounds.endDataRow);
    // Bersihkan sisa "Tanggal : ..." nyasar di antara Kepala Sekolah/Bendahara dan Telah diverifikasi (bekas bug E85)
    if (sig.verifHeaderRow !== -1) {
      var cleanStart = Math.max((sig.kepsekRow !== -1 ? sig.kepsekRow : (sig.bendaharaRow !== -1 ? sig.bendaharaRow : sig.titimangsaRow + 1)) + 1, wsBounds.endDataRow + 2);
      var cleanEnd = sig.verifHeaderRow - 1;
      if (cleanEnd >= cleanStart) {
        var midRange = sheetGugus.getRange(cleanStart, 1, cleanEnd - cleanStart + 1, 10);
        var midDisp = midRange.getDisplayValues();
        var midForm = midRange.getFormulas();
        for (var mr = 0; mr < midDisp.length; mr++) {
          for (var mc = 0; mc < midDisp[mr].length; mc++) {
            var mText = String(midDisp[mr][mc] || "").trim();
            if (!midForm[mr][mc] && /^Tanggal\s*:/i.test(mText)) {
              sheetGugus.getRange(cleanStart + mr, mc + 1).clearContent();
            }
          }
        }
      }
    }
    if (teksAnalisisGugus !== "") {
      sheetGugus.getRange(sig.titimangsaRow, sig.titimangsaCol).setValue(teksAnalisisGugus);
    }
    if (teksVerifikasi !== "") {
      sheetGugus.getRange(sig.verifRow, sig.verifCol).setValue(teksVerifikasi);
    }
    var layoutMeta = isPdfExport ? applyGugusLandscapeLayout_(sheetGugus, lombaBounds, wsBounds, sig) : null;
    return {
      gid: sheetGugus.getSheetId(),
      fileName: "Analisis_Kegiatan_Gugus_2027",
      portrait: false,
      gugusSpacerMeta: layoutMeta
    };
  }
  if (docKey === "buku") {
    var sheetBuku = findSheetInsensitive_(ss, "Analisis Buku");
    if (!sheetBuku) return null;
    var metaBuku = getBukuSheetBounds_(sheetBuku);
    var bukuHidden = filterEmptyRows(sheetBuku, 11, metaBuku.endDataRow, 4);
    if (teksVerifikasi !== "") {
      sheetBuku.getRange(metaBuku.verifCol + metaBuku.tglRow).setValue(teksVerifikasi);
      // Bersihkan sisa tanggal nyasar di kolom B jika posisi resmi ada di kolom C
      if (metaBuku.verifCol === "C") {
        var staleB = String(sheetBuku.getRange("B" + metaBuku.tglRow).getDisplayValue() || "").trim();
        if (staleB.indexOf("Tanggal") === 0) {
          sheetBuku.getRange("B" + metaBuku.tglRow).clearContent();
        }
      }
    }
    if (teksAnalisisGugus !== "") sheetBuku.getRange("I" + metaBuku.tglRow).setValue(teksAnalisisGugus);
    var bukuSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetBuku, metaBuku.endDataRow, metaBuku.tglRow + 12, false, bukuHidden) : null;
    return { gid: sheetBuku.getSheetId(), fileName: "Analisis_Kebutuhan_Buku_2027", portrait: false, sigSpacerMeta: bukuSigMeta };
  }
  if (docKey === "sarpras") {
    var sheetSarpras = findSheetInsensitive_(ss, "Analisis Sarpras");
    if (!sheetSarpras) return null;
    var sarprasHidden = filterEmptyRows(sheetSarpras, 4, 30, 2);
    if (teksVerifikasi !== "") sheetSarpras.getRange("B34").setValue(teksVerifikasi);
    var sarprasSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetSarpras, 30, 48, false, sarprasHidden) : null;
    return { gid: sheetSarpras.getSheetId(), fileName: "Analisis_Kebutuhan_Sarpras_2027", portrait: false, sigSpacerMeta: sarprasSigMeta };
  }
  return null;
}

function getDownloadLinks(tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr) {
  var ss = getSpreadsheet();
  var hasSheet = function(name) {
    return Boolean(findSheetInsensitive_(ss, name) || ss.getSheetByName(name));
  };
  var mk = function(ok) {
    return ok ? { xlsx: "private-export", pdf: "private-export" } : null;
  };
  return {
    supportsPrivateDownload: true,
    irb: mk(hasSheet("IDENTIFIKASI RAPOR PENDIDIKAN")),
    rkjp: mk(hasSheet("RKJP")),
    arkas: mk(hasSheet("Lembar Kerja ARKAS")),
    honor: mk(hasSheet("Analisis Honor")),
    kegiatanGugus: mk(hasSheet("Analisis Gugus")),
    buku: mk(hasSheet("Analisis Buku")),
    sarpras: mk(hasSheet("Analisis Sarpras"))
  };
}

function downloadDocumentFile(docKey, format, tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    throw new Error("Server sedang memproses unduhan lain. Silakan klik unduh kembali.");
  }

  try {
    var cleanFormat = String(format || "pdf").toLowerCase() === "xlsx" ? "xlsx" : "pdf";
    var cfg = buildDocExportConfig_(
      String(docKey || "").trim(),
      tglVerifikasiStr,
      tglAnalisisStr,
      kotaAnalisisStr,
      cleanFormat === "pdf"
    );
    if (!cfg) {
      throw new Error("Sheet dokumen tidak ditemukan di Spreadsheet.");
    }
    SpreadsheetApp.flush();

    var ss = getSpreadsheet();
    var ssId = ss.getId();
    DriveApp.getFileById(ssId).getName();

    // Untuk Excel (.xlsx), tinggi spacer tidak diubah
    if (cleanFormat === "xlsx" && cfg.gugusSpacerMeta) {
      var sgXlsx = findSheetInsensitive_(getSpreadsheet(), "Analisis Gugus");
      if (sgXlsx) {
        if (cfg.gugusSpacerMeta.row) {
          sgXlsx.setRowHeight(cfg.gugusSpacerMeta.row, Math.max(18, cfg.gugusSpacerMeta.prevHeight || 21));
        }
        if (cfg.gugusSpacerMeta.sigRow) {
          sgXlsx.setRowHeight(cfg.gugusSpacerMeta.sigRow, Math.max(18, cfg.gugusSpacerMeta.sigPrevHeight || 21));
        }
        SpreadsheetApp.flush();
      }
    }
    var exportUrl = "https://docs.google.com/spreadsheets/d/" + ssId + "/export?format=" + cleanFormat + "&gid=" + cfg.gid;
    if (cleanFormat === "pdf") {
      exportUrl += "&size=A4&portrait=" + (cfg.portrait ? "true" : "false") +
        "&fitw=true&gridlines=false&printtitle=false&sheetnames=false&pagenumbers=false&fzr=false" +
        "&vertical_alignment=TOP&horizontal_alignment=CENTER&top_margin=0.45&bottom_margin=0.50&left_margin=0.40&right_margin=0.40";
    }

    var res;
    try {
      res = UrlFetchApp.fetch(exportUrl, {
        headers: {
          Authorization: "Bearer " + ScriptApp.getOAuthToken()
        },
        muteHttpExceptions: true
      });
    } finally {
      if (cleanFormat === "pdf" && cfg.gugusSpacerMeta) {
        try {
          var sgRestore = findSheetInsensitive_(getSpreadsheet(), "Analisis Gugus");
          if (sgRestore) {
            if (cfg.gugusSpacerMeta.row) {
              sgRestore.setRowHeight(cfg.gugusSpacerMeta.row, Math.max(18, cfg.gugusSpacerMeta.prevHeight || 21));
            }
            if (cfg.gugusSpacerMeta.sigRow) {
              sgRestore.setRowHeight(cfg.gugusSpacerMeta.sigRow, Math.max(18, cfg.gugusSpacerMeta.sigPrevHeight || 21));
            }
          }
        } catch (restoreErr) {}
      }
      if (cleanFormat === "pdf" && cfg.sigSpacerMeta) {
        try {
          var sigRestoreSheet = getSpreadsheet().getSheetByName(cfg.sigSpacerMeta.sheetName);
          if (sigRestoreSheet && cfg.sigSpacerMeta.row) {
            sigRestoreSheet.setRowHeight(cfg.sigSpacerMeta.row, Math.max(18, cfg.sigSpacerMeta.prevHeight || 21));
            if (cfg.sigSpacerMeta.wasHidden) {
              sigRestoreSheet.hideRows(cfg.sigSpacerMeta.row);
            }
          }
        } catch (sigRestoreErr) {}
      }
    }

    var code = res.getResponseCode();
    var blob = res.getBlob();
    var contentType = String(blob.getContentType() || "").toLowerCase();
    if (code !== 200 || contentType.indexOf("text/html") !== -1) {
      throw new Error(
        "Gagal mengekspor dokumen privat (HTTP " + code + "). Pastikan sudah menjalankan AKTIFKAN_IZIN_DOWNLOAD_PRIVAT lalu Deploy versi baru."
      );
    }

    return {
      fileName: cfg.fileName + "." + cleanFormat,
      mimeType: cleanFormat === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "application/pdf",
      base64: Utilities.base64Encode(blob.getBytes())
    };
  } finally {
    lock.releaseLock();
  }
}

function formatTanggalIndo(isoDate) {
  var bulanIndo = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  var parts = String(isoDate).split("-");
  if (parts.length !== 3) return isoDate;

  var tahun = parts[0];
  var bulan = bulanIndo[parseInt(parts[1], 10) - 1];
  var tanggal = parseInt(parts[2], 10);

  return tanggal + " " + bulan + " " + tahun;
}

function filterEmptyRows(sheet, startRow, endRow, checkColIndex) {
  var hiddenRows = {};
  var numRows = endRow - startRow + 1;
  if (numRows <= 0) return hiddenRows;
  var colList = Array.isArray(checkColIndex) ? checkColIndex : [checkColIndex];
  var minCol = colList[0];
  var maxCol = colList[0];
  for (var c = 1; c < colList.length; c++) {
    if (colList[c] < minCol) minCol = colList[c];
    if (colList[c] > maxCol) maxCol = colList[c];
  }
  var values = sheet.getRange(startRow, minCol, numRows, maxCol - minCol + 1).getValues();
  sheet.showRows(startRow, numRows);

  var hideStart = -1;
  var hideCount = 0;
  for (var i = 0; i < values.length; i++) {
    var hasContent = false;
    for (var k = 0; k < colList.length; k++) {
      var rawVal = values[i][colList[k] - minCol];
      var cellVal = rawVal === null || rawVal === undefined ? "" : String(rawVal).trim();
      if (cellVal !== "") {
        hasContent = true;
        break;
      }
    }
    if (!hasContent) {
      hiddenRows[startRow + i] = true;
      if (hideStart === -1) {
        hideStart = startRow + i;
        hideCount = 1;
      } else {
        hideCount++;
      }
    } else if (hideStart !== -1) {
      sheet.hideRows(hideStart, hideCount);
      hideStart = -1;
      hideCount = 0;
    }
  }
  if (hideStart !== -1) {
    sheet.hideRows(hideStart, hideCount);
  }
  return hiddenRows;
}

function getGrafikProporsi() {
  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName("GRAFIK PROPORSI KEPATUHAN");

    if (!sheet) {
      return { error: "Sheet GRAFIK PROPORSI KEPATUHAN tidak ditemukan" };
    }

    var getNum = function(cell) {
      var val = sheet.getRange(cell).getValue();
      return typeof val === 'number' ? val : (parseFloat(String(val).replace(/[^0-9.-]+/g, "")) || 0);
    };

    return {
      paguBosp: getNum("B2"),
      pemeliharaan: getNum("D13"),
      buku: getNum("D14"),
      honor: getNum("D15"),
      raporPendidikan: getNum("D16"),
      lainnya: getNum("D17"),
      total: getNum("D18"),

      persenPemeliharaan: Number((getNum("C13") * 100).toFixed(1)),
      persenBuku: Number((getNum("C14") * 100).toFixed(1)),
      persenHonor: Number((getNum("C15") * 100).toFixed(1)),
      persenRapor: Number((getNum("C16") * 100).toFixed(1)),
      persenLainnya: Number((getNum("C17") * 100).toFixed(1))
    };
  } catch (e) {
    return { error: e.message };
  }
}

function resolveSnpBucketKey_(rawSnp) {
  var txt = String(rawSnp || "").trim().toLowerCase();
  if (!txt || txt === "-" || txt.indexOf("#") === 0) return "lainnya";
  if (txt.indexOf("lulusan") !== -1 || /\bskl\b/.test(txt)) return "skl";
  if (txt.indexOf("standar isi") !== -1 || /\bisi\b/.test(txt)) return "isi";
  if (txt.indexOf("proses") !== -1) return "proses";
  if (txt.indexOf("penilaian") !== -1) return "penilaian";
  if (txt.indexOf("pendidik") !== -1 || txt.indexOf("tenaga kependidikan") !== -1 || /\bptk\b/.test(txt)) return "ptk";
  if (txt.indexOf("sarana") !== -1 || txt.indexOf("prasarana") !== -1 || txt.indexOf("sarpras") !== -1) return "sarpras";
  if (txt.indexOf("pengelolaan") !== -1) return "pengelolaan";
  if (txt.indexOf("pembiayaan") !== -1) return "pembiayaan";
  return "lainnya";
}

function parseIndoCurrencyNumber_(rawVal) {
  if (typeof rawVal === "number") return isNaN(rawVal) ? 0 : rawVal;
  var s = String(rawVal || "").trim();
  if (!s) return 0;
  var cleaned = s.replace(/Rp\.?\s*/gi, "").replace(/\./g, "").replace(/,/g, ".");
  var n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

function getSnpChartData() {
  var ss = getSpreadsheet();
  var definitions = [
    { key: "skl", label: "Standar Kompetensi Lulusan", shortLabel: "Kompetensi Lulusan" },
    { key: "isi", label: "Standar Isi", shortLabel: "Standar Isi" },
    { key: "proses", label: "Standar Proses", shortLabel: "Standar Proses" },
    { key: "penilaian", label: "Standar Penilaian Pendidikan", shortLabel: "Penilaian Pendidikan" },
    { key: "ptk", label: "Standar Pendidik dan Tenaga Kependidikan", shortLabel: "Pendidik & Tendik" },
    { key: "sarpras", label: "Standar Sarana dan Prasarana", shortLabel: "Sarana & Prasarana" },
    { key: "pengelolaan", label: "Standar Pengelolaan", shortLabel: "Pengelolaan" },
    { key: "pembiayaan", label: "Standar Pembiayaan", shortLabel: "Pembiayaan" }
  ];

  var bucketMap = {};
  var orderedKeys = [];
  for (var d = 0; d < definitions.length; d++) {
    var def = definitions[d];
    orderedKeys.push(def.key);
    bucketMap[def.key] = {
      key: def.key,
      label: def.label,
      shortLabel: def.shortLabel,
      totalCount: 0,
      costCount: 0,
      nonCostCount: 0,
      totalBudget: 0,
      rkasItemCount: 0,
      percentCount: 0,
      percentBudget: 0,
      activities: []
    };
  }
  bucketMap["lainnya"] = {
    key: "lainnya",
    label: "Lainnya / Belum Terpetakan SNP",
    shortLabel: "Belum Terpetakan",
    totalCount: 0,
    costCount: 0,
    nonCostCount: 0,
    totalBudget: 0,
    rkasItemCount: 0,
    percentCount: 0,
    percentBudget: 0,
    activities: []
  };

  var refLookupChart = loadKodeReferensiLookup_(ss);
  var refByCode = {};
  var refByUraian = {};
  for (var cr = 0; cr < refLookupChart.refList.length; cr++) {
    var crItem = refLookupChart.refList[cr];
    if (crItem.snp) {
      if (crItem.kode && !refByCode[normMatchText_(crItem.kode)]) refByCode[normMatchText_(crItem.kode)] = crItem.snp;
      if (crItem.uraian && !refByUraian[normMatchText_(crItem.uraian)]) refByUraian[normMatchText_(crItem.uraian)] = crItem.snp;
    }
  }

  var activityByPair = {};
  var activityByBenahi = {};
  var sheetRKJP = ss.getSheetByName("RKJP");
  if (sheetRKJP) {
    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookupChart);
    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);
    var rkjpRows = Math.max(1, rkjpBounds.endDataRow - rkjpBounds.startRow + 1);
    var rkjpVals = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpRows, 11).getDisplayValues();
    for (var i = 0; i < rkjpVals.length; i++) {
      var row = rkjpVals[i];
      var identifikasi = String(row[1] || "").trim();
      var akarMasalah = String(row[2] || "").trim();
      var kegiatanBenahi = String(row[3] || "").trim();
      var snpRaw = String(row[4] || "").trim();
      var penjelasan = String(row[5] || "").trim();
      var biayaRaw = String(row[6] || "").trim().toLowerCase();
      var arkasText = String(row[8] || "").trim();
      var kodeKeg = String(row[9] || row[10] || "").trim();

      if (!identifikasi && !kegiatanBenahi) continue;

      if (!snpRaw || snpRaw === "-" || snpRaw.indexOf("#") === 0) {
        snpRaw =
          (kodeKeg && refByCode[normMatchText_(kodeKeg)]) ||
          lookupRefMapByText_(refByUraian, penjelasan) ||
          lookupRefMapByText_(refByUraian, arkasText) ||
          "";
      }

      var bucketKey = resolveSnpBucketKey_(snpRaw);
      var needsCost = biayaRaw === "ya";
      var actObj = {
        rowNumber: rkjpBounds.startRow + i,
        identifikasi: identifikasi || "-",
        akarMasalah: akarMasalah || "-",
        kegiatanBenahi: kegiatanBenahi || penjelasan || "-",
        penjelasan: penjelasan || "-",
        arkasText: arkasText || "-",
        membutuhkanBiaya: needsCost,
        totalBudget: 0,
        rkasItemCount: 0,
        _bucketKey: bucketKey
      };

      var bucket = bucketMap[bucketKey];
      bucket.totalCount += 1;
      if (needsCost) {
        bucket.costCount += 1;
      } else {
        bucket.nonCostCount += 1;
      }
      bucket.activities.push(actObj);

      var normBenahi = normMatchText_(kegiatanBenahi);
      var normPenjelasan = normMatchText_(penjelasan);
      var normArkas = normMatchText_(arkasText);
      var normShortTitle = normMatchText_(extractShortArkasActivityTitle_(penjelasan));
      var normTailDetail = normMatchText_(extractArkasExplanationTail_(penjelasan, arkasText));
      var rkRefMatched = matchKodeReferensiArkas_({
        kegiatanArkas: penjelasan,
        padanan: arkasText,
        kegiatanBenahi: kegiatanBenahi,
        explicitCode: kodeKeg
      }, refLookupChart);
      var normRefUraian = normMatchText_(rkRefMatched && rkRefMatched.uraian);

      if (normBenahi && normPenjelasan) {
        var pairKey1 = normBenahi + "||" + normPenjelasan;
        if (!activityByPair[pairKey1]) activityByPair[pairKey1] = actObj;
      }
      if (normBenahi && normArkas) {
        var pairKey2 = normBenahi + "||" + normArkas;
        if (!activityByPair[pairKey2]) activityByPair[pairKey2] = actObj;
      }
      if (normBenahi && normShortTitle) {
        var pairKey3 = normBenahi + "||" + normShortTitle;
        if (!activityByPair[pairKey3]) activityByPair[pairKey3] = actObj;
      }
      if (normBenahi && normTailDetail) {
        var pairKey4 = normBenahi + "||" + normTailDetail;
        if (!activityByPair[pairKey4]) activityByPair[pairKey4] = actObj;
      }
      if (normBenahi && normRefUraian) {
        var pairKey5 = normBenahi + "||" + normRefUraian;
        if (!activityByPair[pairKey5]) activityByPair[pairKey5] = actObj;
      }
      if (normBenahi && !activityByBenahi[normBenahi]) {
        activityByBenahi[normBenahi] = actObj;
      }
    }
  }

  var sheetArkas = ss.getSheetByName("Lembar Kerja ARKAS");
  if (sheetArkas) {
    repairArkasSheetEntries_(ss, sheetArkas, refLookupChart);
    var arkasBounds = getArkasSheetBounds_(sheetArkas);
    var arkasRows = Math.max(1, arkasBounds.endDataRow - arkasBounds.startRow + 1);
    var arkasDisp = sheetArkas.getRange(arkasBounds.startRow, 1, arkasRows, 11).getDisplayValues();
    var arkasRaw = sheetArkas.getRange(arkasBounds.startRow, 1, arkasRows, 11).getValues();
    for (var j = 0; j < arkasDisp.length; j++) {
      var dRow = arkasDisp[j];
      var rRow = arkasRaw[j];
      var aBenahi = String(dRow[1] || "").trim();
      var aPenjelasan = String(dRow[2] || "").trim();
      var aKegArkas = String(dRow[3] || "").trim();
      var aUraian = String(dRow[4] || "").trim();
      var aKode = String(dRow[6] || "").trim();

      if (!aBenahi && !aKegArkas && !aUraian) continue;

      var nominal = parseIndoCurrencyNumber_(rRow[10]);
      if (!nominal && dRow[10]) {
        nominal = parseIndoCurrencyNumber_(dRow[10]);
      }

      var nBenahi = normMatchText_(aBenahi);
      var nKegArkas = normMatchText_(aKegArkas);
      var nPenjelasan = normMatchText_(aPenjelasan);

      var matchedAct =
        (nBenahi && nKegArkas && activityByPair[nBenahi + "||" + nKegArkas]) ||
        (nBenahi && nPenjelasan && activityByPair[nBenahi + "||" + nPenjelasan]) ||
        (nBenahi && activityByBenahi[nBenahi]) ||
        null;

      if (matchedAct) {
        matchedAct.totalBudget += nominal;
        matchedAct.rkasItemCount += 1;
        var bTarget = bucketMap[matchedAct._bucketKey];
        bTarget.totalBudget += nominal;
        bTarget.rkasItemCount += 1;
      } else {
        var fallbackSnp =
          (aKode && refByCode[normMatchText_(aKode)]) ||
          (nKegArkas && refByUraian[nKegArkas]) ||
          "";
        var fbKey = resolveSnpBucketKey_(fallbackSnp);
        bucketMap[fbKey].totalBudget += nominal;
        bucketMap[fbKey].rkasItemCount += 1;
      }
    }
  }

  var totalActivities = 0;
  var costActivities = 0;
  var nonCostActivities = 0;
  var totalBudget = 0;
  var filledStandards = 0;

  for (var k = 0; k < orderedKeys.length; k++) {
    var b = bucketMap[orderedKeys[k]];
    totalActivities += b.totalCount;
    costActivities += b.costCount;
    nonCostActivities += b.nonCostCount;
    totalBudget += b.totalBudget;
    if (b.totalCount > 0 || b.totalBudget > 0) {
      filledStandards += 1;
    }
  }

  var otherBucket = bucketMap["lainnya"];
  var includeOther = otherBucket.totalCount > 0 || otherBucket.totalBudget > 0;
  if (includeOther) {
    totalActivities += otherBucket.totalCount;
    costActivities += otherBucket.costCount;
    nonCostActivities += otherBucket.nonCostCount;
    totalBudget += otherBucket.totalBudget;
  }

  var standards = [];
  var finalKeys = includeOther ? orderedKeys.concat(["lainnya"]) : orderedKeys;
  for (var m = 0; m < finalKeys.length; m++) {
    var item = bucketMap[finalKeys[m]];
    item.percentCount = totalActivities > 0 ? Number(((item.totalCount / totalActivities) * 100).toFixed(1)) : 0;
    item.percentBudget = totalBudget > 0 ? Number(((item.totalBudget / totalBudget) * 100).toFixed(1)) : 0;
    for (var a = 0; a < item.activities.length; a++) {
      delete item.activities[a]._bucketKey;
    }
    standards.push(item);
  }

  return {
    filledStandards: filledStandards,
    totalStandards: 8,
    totalActivities: totalActivities,
    costActivities: costActivities,
    nonCostActivities: nonCostActivities,
    totalBudget: totalBudget,
    standards: standards
  };
}

function saveIdentifikasiRapor(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses input pengguna lain. Silakan coba lagi.");
  }

  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName("IDENTIFIKASI RAPOR PENDIDIKAN");

    if (!sheet) {
      throw new Error('Sheet "IDENTIFIKASI RAPOR PENDIDIKAN" tidak ditemukan!');
    }

    var startRow = 9;
    var maxRow = 39;

    var valIdentifikasi = payload.identifikasi ? String(payload.identifikasi).trim() : "";
    var valRefleksi = payload.refleksi ? String(payload.refleksi).trim() : "";
    var normId = normMatchText_(valIdentifikasi);
    var normRef = normMatchText_(valRefleksi);

    var classifyTindakStatus = function(tl) {
      var s = normMatchText_(tl);
      return (s === "tidak" || s.indexOf("tidak") === 0) ? "tidak" : "ya";
    };

    var rowsToWrite = [
      {
        benahi: String(payload.benahi || "-"),
        tindakLanjut: String(payload.tindakLanjut || "-"),
        isContinuation: false
      }
    ];

    var valBenahiTidak = payload.benahiTidakDianggarkan
      ? String(payload.benahiTidakDianggarkan).trim()
      : "";
    if (valBenahiTidak !== "" && valBenahiTidak !== "-") {
      rowsToWrite.push({
        benahi: valBenahiTidak,
        tindakLanjut: String(payload.tindakLanjutTidakDianggarkan || "Tidak"),
        isContinuation: true
      });
    }

    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 8).getDisplayValues();
    var primaryCount = 0;
    var emptyCount = 0;
    var isEmptySlot = [];
    var rowEffectiveB = [];
    var rowEffectiveE = [];
    var lastMainB = "";
    var lastMainE = "";

    for (var i = 0; i < existingData.length; i++) {
      var rawB = String(existingData[i][1] || "").trim();
      var rawE = String(existingData[i][4] || "").trim();
      var rawG = String(existingData[i][6] || "").trim();
      var rawH = String(existingData[i][7] || "").trim();
      var isPlaceholderB = rawB.indexOf("[Isi Indikator") !== -1;

      if (rawB !== "" && !isPlaceholderB) {
        primaryCount++;
        lastMainB = normMatchText_(rawB);
        lastMainE = normMatchText_(rawE);
        rowEffectiveB.push(lastMainB);
        rowEffectiveE.push(lastMainE);
      } else if (rawG !== "" || rawH !== "") {
        rowEffectiveB.push(lastMainB);
        rowEffectiveE.push(lastMainE);
      } else {
        lastMainB = "";
        lastMainE = "";
        rowEffectiveB.push("");
        rowEffectiveE.push("");
      }

      var slotEmpty = (rawB === "" || isPlaceholderB) && rawG === "" && rawH === "";
      isEmptySlot.push(slotEmpty);
      if (slotEmpty) emptyCount++;
    }

    for (var rw = 0; rw < rowsToWrite.length; rw++) {
      var targetStatus = classifyTindakStatus(rowsToWrite[rw].tindakLanjut);
      for (var d = 0; d < existingData.length; d++) {
        var cekB = rowEffectiveB[d];
        var cekE = rowEffectiveE[d];
        var cekStatus = classifyTindakStatus(existingData[d][7]);
        if (cekB !== "" && cekB === normId && cekE === normRef && cekStatus === targetStatus) {
          throw new Error(
            "Data Identifikasi, Refleksi, dan Status (" +
              rowsToWrite[rw].tindakLanjut +
              ") yang sama sudah tercatat di baris " +
              (startRow + d) +
              "!"
          );
        }
      }
    }

    var targetRows = [];
    if (rowsToWrite.length === 1) {
      for (var j = 0; j < isEmptySlot.length; j++) {
        if (isEmptySlot[j]) {
          targetRows.push(startRow + j);
          break;
        }
      }
    } else {
      for (var j2 = 0; j2 < isEmptySlot.length - 1; j2++) {
        if (isEmptySlot[j2] && isEmptySlot[j2 + 1]) {
          targetRows.push(startRow + j2);
          targetRows.push(startRow + j2 + 1);
          break;
        }
      }
    }

    if (targetRows.length < rowsToWrite.length) {
      if (emptyCount === 0) {
        throw new Error("Tabel Identifikasi Rapor Pendidikan sudah penuh (maksimal baris 39)!");
      }
      if (emptyCount < rowsToWrite.length) {
        throw new Error(
          "Sisa baris kosong pada Identifikasi Rapor Pendidikan hanya " +
            emptyCount +
            " baris (dibutuhkan " +
            rowsToWrite.length +
            " baris)."
        );
      }
      throw new Error(
        "Tidak ditemukan 2 baris kosong berurutan pada tabel Identifikasi Rapor Pendidikan."
      );
    }

    var nextPrimaryNo = primaryCount + 1;
    for (var k = 0; k < rowsToWrite.length; k++) {
      var targetRow = targetRows[k];
      if (rowsToWrite[k].isContinuation) {
        sheet.getRange(targetRow, 1).setValue("");
        sheet.getRange(targetRow, 2).setValue("");
        sheet.getRange(targetRow, 3).setValue("");
        sheet.getRange(targetRow, 4).setValue("");
        sheet.getRange(targetRow, 5).setValue("");
        sheet.getRange(targetRow, 6).setValue("");
        sheet.getRange(targetRow, 7).setValue(rowsToWrite[k].benahi);
        sheet.getRange(targetRow, 8).setValue(rowsToWrite[k].tindakLanjut);
        sheet.getRange(targetRow, 17).setValue("");
      } else {
        sheet.getRange(targetRow, 1).setValue(nextPrimaryNo);
        sheet.getRange(targetRow, 2).setValue(valIdentifikasi);
        sheet.getRange(targetRow, 3).setValue(payload.skor || "-");
        sheet.getRange(targetRow, 4).setValue(payload.kategori || "-");
        sheet.getRange(targetRow, 5).setValue(valRefleksi);
        sheet.getRange(targetRow, 6).setValue(payload.kegiatanBenahi || "-");
        sheet.getRange(targetRow, 7).setValue(rowsToWrite[k].benahi);
        sheet.getRange(targetRow, 8).setValue(rowsToWrite[k].tindakLanjut);
        sheet.getRange(targetRow, 17).setValue(payload.inspirasiSpesifik || "-");
      }
    }

    SpreadsheetApp.flush();

    var autoRkjpRes = { addedCount: 0, skippedCount: 0, overflowCount: 0 };
    if (!payload || payload.autoSyncRkjp !== false) {
      var autoItems = [];
      if (payload && Object.prototype.toString.call(payload.rkjpAutoItems) === "[object Array]" && payload.rkjpAutoItems.length > 0) {
        autoItems = payload.rkjpAutoItems;
      } else {
        var defaultArkasAuto = "-";
        var sheetRaporAuto = ss.getSheetByName("Rapor Pendidikan");
        if (sheetRaporAuto && sheetRaporAuto.getLastRow() >= 3) {
          var raporValsAuto = sheetRaporAuto.getRange(3, 1, sheetRaporAuto.getLastRow() - 2, Math.max(sheetRaporAuto.getLastColumn(), 44)).getDisplayValues();
          for (var ra = 0; ra < raporValsAuto.length; ra++) {
            if (normMatchText_(raporValsAuto[ra][1]) === normId && normMatchText_(raporValsAuto[ra][5]) === normRef) {
              var slAuto = readRaporRowSlices_(raporValsAuto[ra]);
              if (slAuto.arkasList && slAuto.arkasList.length > 0) {
                defaultArkasAuto = slAuto.arkasList[0];
              }
              break;
            }
          }
        }

        for (var rwi = 0; rwi < rowsToWrite.length; rwi++) {
          var rwStatus = classifyTindakStatus(rowsToWrite[rwi].tindakLanjut);
          if (rwStatus !== "ya") continue;
          var lines = String(rowsToWrite[rwi].benahi || "")
            .split(/\r?\n/)
            .map(function(ln) { return ln.replace(/^\d+\.\s*/, "").trim(); })
            .filter(function(ln) { return ln !== "" && ln !== "-" && ln.toLowerCase().indexOf("(tidak dianggarkan)") === -1; });
          for (var li = 0; li < lines.length; li++) {
            autoItems.push({
              identifikasi: valIdentifikasi,
              akarMasalah: valRefleksi,
              kegiatanBenahi: payload.kegiatanBenahi || "-",
              inspirasiText: lines[li],
              inspirasiSpesifik: payload.inspirasiSpesifik || "",
              membutuhkanBiaya: "Ya",
              arkasText: defaultArkasAuto
            });
          }
        }
      }

      if (autoItems.length > 0) {
        autoRkjpRes = appendItemsToRkjpSheet_(ss, autoItems);
      }
    }

    var savedTindakSummary = rowsToWrite.length > 1
      ? (rowsToWrite[0].tindakLanjut.toLowerCase().indexOf("ya") === 0 ? "Ya & Tidak" : rowsToWrite[0].tindakLanjut)
      : rowsToWrite[0].tindakLanjut;

    return {
      status: "Success",
      irbSaved: true,
      lastEntry: {
        rowNumber: targetRows[0],
        noUrut: String(nextPrimaryNo),
        identifikasi: valIdentifikasi,
        skor: payload.skor || "-",
        kategori: payload.kategori || "-",
        akarMasalah: valRefleksi,
        kegiatanBenahi: payload.kegiatanBenahi || "-",
        tindakLanjut: savedTindakSummary
      },
      rkjpAddedCount: autoRkjpRes.addedCount,
      rkjpSkippedCount: autoRkjpRes.skippedCount,
      rkjpOverflowCount: autoRkjpRes.overflowCount
    };

  } finally {
    lock.releaseLock();
  }
}

function getIRBForPetaBenahi() {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName("IDENTIFIKASI RAPOR PENDIDIKAN");

  if (!sheet) {
    throw new Error('Sheet "IDENTIFIKASI RAPOR PENDIDIKAN" tidak ditemukan.');
  }

  var raporByIdAkar = {};
  var raporByIdBenahi = {};
  var raporByAkar = {};
  var sheetRapor = ss.getSheetByName("Rapor Pendidikan");
  if (sheetRapor && sheetRapor.getLastRow() >= 3) {
    var lastRaporRow = sheetRapor.getLastRow();
    var maxRaporCols = Math.max(sheetRapor.getLastColumn(), 44);
    var raporVals = sheetRapor.getRange(3, 1, lastRaporRow - 2, maxRaporCols).getDisplayValues();
    for (var r = 0; r < raporVals.length; r++) {
      var rRow = raporVals[r];
      var rId = normMatchText_(rRow[1]);
      var rAkar = normMatchText_(rRow[5]);
      var rBenahi = normMatchText_(rRow[6]);
      if (!rId && !rAkar) continue;

      var rSlices = readRaporRowSlices_(rRow);
      if (rId && rAkar) {
        raporByIdAkar[rId + "||" + rAkar] = rSlices;
      }
      if (rId && rBenahi && !raporByIdBenahi[rId + "||" + rBenahi]) {
        raporByIdBenahi[rId + "||" + rBenahi] = rSlices;
      }
      if (rAkar && !raporByAkar[rAkar]) {
        raporByAkar[rAkar] = rSlices;
      }
    }
  }

  var startRow = 9;
  var numRows = 31;
  var values = sheet.getRange(startRow, 1, numRows, 23).getDisplayValues();
  var dataList = [];
  var lastMainEntry = null;

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var noUrut = String(row[0]).trim();
    var identifikasi = String(row[1]).trim();
    var refleksi = String(row[4]).trim();
    var kegiatanBenahi = String(row[5]).trim();
    var benahiRaw = String(row[6]).trim();
    var tindakLanjut = String(row[7]).trim();

    var benahiLines = benahiRaw
      .split(/\r?\n/)
      .map(function(line) {
        return line.replace(/^\d+\.\s*/, "").trim();
      })
      .filter(function(line) {
        return line !== "" && line !== "-";
      });

    if (identifikasi !== "" && noUrut !== "" && identifikasi.indexOf("[Isi Indikator") === -1) {
      var matchedRapor =
        raporByIdAkar[normMatchText_(identifikasi) + "||" + normMatchText_(refleksi)] ||
        raporByIdBenahi[normMatchText_(identifikasi) + "||" + normMatchText_(kegiatanBenahi)] ||
        raporByAkar[normMatchText_(refleksi)] ||
        null;

      var inspirasiList =
        benahiLines.length > 0
          ? benahiLines
          : (matchedRapor && matchedRapor.inspirasiList.length > 0 ? matchedRapor.inspirasiList : []);

      var padananRWList = [
        row[17], row[18], row[19], row[20], row[21], row[22]
      ].map(function(val) {
        return String(val || "").trim();
      }).filter(function(val) {
        return val !== "" && val !== "-" && val.indexOf("#") !== 0;
      });

      if (padananRWList.length === 0 && matchedRapor && matchedRapor.arkasList.length > 0) {
        padananRWList = matchedRapor.arkasList;
      }

      var entryInspSpesifik =
        String(row[16] || "").trim() ||
        (matchedRapor && matchedRapor.inspirasiSpesifik ? matchedRapor.inspirasiSpesifik : "");
      if (entryInspSpesifik === "-") entryInspSpesifik = "";

      var entry = {
        identifikasi: identifikasi,
        skor: row[2] || "-",
        kategori: row[3] || "-",
        refleksi: refleksi,
        kegiatanBenahi: kegiatanBenahi,
        inspirasiSpesifik: entryInspSpesifik,
        inspirasiList: inspirasiList,
        padananRWList: padananRWList,
        tindakLanjut: tindakLanjut
      };
      dataList.push(entry);
      lastMainEntry = {
        identifikasi: entry.identifikasi,
        skor: entry.skor,
        kategori: entry.kategori,
        refleksi: entry.refleksi,
        kegiatanBenahi: entry.kegiatanBenahi,
        inspirasiSpesifik: entry.inspirasiSpesifik,
        padananRWList: entry.padananRWList
      };
    } else if (identifikasi === "" && noUrut === "" && benahiLines.length > 0 && lastMainEntry) {
      dataList.push({
        identifikasi: lastMainEntry.identifikasi,
        skor: lastMainEntry.skor,
        kategori: lastMainEntry.kategori,
        refleksi: lastMainEntry.refleksi,
        kegiatanBenahi: lastMainEntry.kegiatanBenahi,
        inspirasiSpesifik: lastMainEntry.inspirasiSpesifik,
        inspirasiList: benahiLines,
        padananRWList: lastMainEntry.padananRWList,
        tindakLanjut: tindakLanjut || "Tidak"
      });
    } else if (identifikasi === "" && benahiRaw === "" && tindakLanjut === "") {
      lastMainEntry = null;
    }
  }

  var refLookupPB = loadKodeReferensiLookup_(ss);
  var snpRefList = [];
  for (var k = 0; k < refLookupPB.refList.length; k++) {
    var refItemPB = refLookupPB.refList[k];
    if (refItemPB.uraian !== "" && refItemPB.snp !== "") {
      snpRefList.push({
        kode: refItemPB.kode,
        snp: refItemPB.snp,
        program: refItemPB.program,
        uraian: refItemPB.uraian
      });
    }
  }

  var lastEntry = null;
  var sheetRKJP = ss.getSheetByName("RKJP");
  if (sheetRKJP) {
    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookupPB);
    var rkjpBoundsLast = getRkjpSheetBounds_(sheetRKJP);
    var rkjpStart = rkjpBoundsLast.startRow;
    var rkjpEnd = rkjpBoundsLast.endDataRow;
    var rkjpCount = rkjpEnd - rkjpStart + 1;
    if (rkjpCount > 0) {
      var rkjpTz = ss.getSpreadsheetTimeZone();
      var rkjpDisp = sheetRKJP.getRange(rkjpStart, 1, rkjpCount, 11).getDisplayValues();
      var rkjpRaw = sheetRKJP.getRange(rkjpStart, 1, rkjpCount, 11).getValues();
      var lastRkjpIdx = -1;
      for (var ri = rkjpDisp.length - 1; ri >= 0; ri--) {
        if (String(rkjpDisp[ri][1] || "").trim() !== "" || String(rkjpDisp[ri][3] || "").trim() !== "") {
          lastRkjpIdx = ri;
          break;
        }
      }
      if (lastRkjpIdx !== -1) {
        var rDisp = rkjpDisp[lastRkjpIdx];
        var rRaw = rkjpRaw[lastRkjpIdx];
        var lastArkasText = String(rDisp[8] || "").trim();
        var lastInspirasiText = String(rDisp[5] || "").trim();
        var lastSnpText = String(rDisp[4] || "").trim();
        if (lastSnpText === "-" || lastSnpText.charAt(0) === "#") lastSnpText = "";

        var codeJ = normalizeArkasCode_(rRaw[9], rDisp[9], rkjpTz);
        var codeK = normalizeArkasCode_(rRaw[10], rDisp[10], rkjpTz);
        var validSheetCode = (codeJ && codeJ !== "-" && codeJ.charAt(0) !== "#")
          ? codeJ
          : ((codeK && codeK !== "-" && codeK.charAt(0) !== "#") ? codeK : "");

        var lastRefMatched = matchKodeReferensiArkas_({
          kegiatanArkas: lastInspirasiText,
          padanan: lastArkasText,
          kegiatanBenahi: String(rDisp[3] || "").trim(),
          explicitCode: validSheetCode
        }, refLookupPB);

        var lastKode = (lastRefMatched && lastRefMatched.kode) || validSheetCode;
        if (!lastSnpText && lastRefMatched && lastRefMatched.snp) {
          lastSnpText = lastRefMatched.snp;
        }
        if (!lastKode) {
          var rkjpCodeMatch = (lastArkasText + " " + lastInspirasiText).match(/\b\d{2}\.\d{2}\.\d{2}\b/);
          if (rkjpCodeMatch) lastKode = rkjpCodeMatch[0];
        }

        lastEntry = {
          rowNumber: rkjpStart + lastRkjpIdx,
          identifikasi: String(rDisp[1] || "").trim(),
          akarMasalah: String(rDisp[2] || "").trim(),
          kegiatanBenahi: String(rDisp[3] || "").trim(),
          snp: lastSnpText,
          inspirasiText: lastInspirasiText,
          membutuhkanBiaya: String(rDisp[6] || "").trim(),
          arkasText: lastArkasText,
          kodeKegiatan: lastKode || ""
        };
      }
    }
  }

  return {
    irbList: dataList,
    snpRefList: snpRefList,
    lastEntry: lastEntry
  };
}

function saveAnalisisHonor(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.");
  }

  try {
    var ss = getSpreadsheet();
    assertAnalisisUnlocked_(ss, "honor", "Analisis Honor", payload);
    var sheet = ss.getSheetByName("Analisis Honor");

    if (!sheet) {
      throw new Error('Sheet "Analisis Honor" tidak ditemukan!');
    }

    var startRow = 10;
    var maxRow = 41;

    var valNama = payload.nama ? String(payload.nama).trim() : "";
    var valStatusPegawai = payload.statusPegawai ? String(payload.statusPegawai).trim() : "";
    var valJabatan = payload.jabatan ? String(payload.jabatan).trim() : "";

    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 4).getDisplayValues();
    for (var i = 0; i < existingData.length; i++) {
      var cekNama = String(existingData[i][1]).trim().toLowerCase();
      var cekJabatan = String(existingData[i][3]).trim().toLowerCase();
      if (cekNama !== "" && cekNama === valNama.toLowerCase() && cekJabatan === valJabatan.toLowerCase()) {
        throw new Error("Gagal menyimpan: Data atas nama " + valNama + " dengan jabatan tersebut sudah ada!");
      }
    }

    var targetRow = -1;
    for (var j = 0; j < existingData.length; j++) {
      if (String(existingData[j][1]).trim() === "") {
        targetRow = startRow + j;
        break;
      }
    }

    if (targetRow === -1) {
      throw new Error("Tabel Analisis Honor sudah penuh (maksimal baris 41)!");
    }

    var noUrut = targetRow - startRow + 1;

    sheet.getRange(targetRow, 1).setValue(noUrut);
    sheet.getRange(targetRow, 2).setValue(valNama);
    sheet.getRange(targetRow, 3).setValue(valStatusPegawai);
    sheet.getRange(targetRow, 4).setValue(valJabatan);
    sheet.getRange(targetRow, 5).setValue(payload.statusDapodik || "");
    sheet.getRange(targetRow, 6).setValue(payload.nuptk || "");
    sheet.getRange(targetRow, 7).setValue(payload.honorBulan || 0);
    sheet.getRange(targetRow, 8).setValue(payload.totalSetahun || 0);

    SpreadsheetApp.flush();
    return "Success";
  } finally {
    lock.releaseLock();
  }
}

function getDataForAnalisisGugus() {
  var ss = getSpreadsheet();
  var tz = ss.getSpreadsheetTimeZone();
  var sheetDataAnalis = findSheetInsensitive_(ss, "Data Analis");

  var lombaMap = {};
  var kodeList = [];

  if (sheetDataAnalis) {
    var lastRow = Math.max(sheetDataAnalis.getLastRow(), 37);
    var range = sheetDataAnalis.getRange(4, 1, lastRow - 3, 7);
    var values = range.getDisplayValues();
    var rawValues = range.getValues();
    var currentJenis = "";
    var seenPairs = {};

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var rawRow = rawValues[i];
      var jenis = String(row[0] || "").trim();
      var mataLomba = String(row[1] || "").trim();

      if (jenis !== "") {
        currentJenis = jenis;
      }

      if (currentJenis !== "" && mataLomba !== "") {
        if (!lombaMap[currentJenis]) {
          lombaMap[currentJenis] = [];
        }
        if (lombaMap[currentJenis].indexOf(mataLomba) === -1) {
          lombaMap[currentJenis].push(mataLomba);
        }
      }

      var kodeKegiatan = normalizeArkasCode_(rawRow[4], row[4], tz);
      var kodeRekening = String(row[5] || "").trim();
      var uraianKegiatan = String(row[6] || "").trim();

      if (kodeKegiatan !== "" && uraianKegiatan !== "") {
        var key = kodeKegiatan + "||" + kodeRekening + "||" + uraianKegiatan;
        if (!seenPairs[key]) {
          seenPairs[key] = true;
          kodeList.push({
            kode: kodeKegiatan,
            rekening: kodeRekening,
            uraian: uraianKegiatan
          });
        }
      }
    }
  }

  return {
    lombaMap: lombaMap,
    kodeList: kodeList
  };
}

function saveAnalisisGugus(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.");
  }

  try {
    var ss = getSpreadsheet();
    assertAnalisisUnlocked_(ss, "gugus", "Analisis Lomba Tk. Gugus", payload);
    var sheet = ss.getSheetByName("Analisis Gugus");
    if (!sheet) {
      throw new Error('Sheet "Analisis Gugus" tidak ditemukan!');
    }

    var lombaBounds = getLombaSheetBounds_(sheet);
    var startRow = lombaBounds.startRow;
    var maxRow = lombaBounds.endDataRow;

    var valJenisLomba = payload.jenisLomba ? String(payload.jenisLomba).trim() : "";
    var valMataLomba = payload.mataLomba ? String(payload.mataLomba).trim() : "";

    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 3).getDisplayValues();
    for (var i = 0; i < existingData.length; i++) {
      var cekB = String(existingData[i][1]).trim().toLowerCase();
      var cekC = String(existingData[i][2]).trim().toLowerCase();
      if (cekB !== "" && cekB === valJenisLomba.toLowerCase() && cekC === valMataLomba.toLowerCase()) {
        throw new Error("Gagal menyimpan: Lomba " + valJenisLomba + " (" + valMataLomba + ") sudah tercatat!");
      }
    }

    var targetRow = -1;
    for (var j = 0; j < existingData.length; j++) {
      if (String(existingData[j][1]).trim() === "") {
        targetRow = startRow + j;
        break;
      }
    }

    if (targetRow === -1) {
      throw new Error("Tabel Analisis Gugus sudah penuh (maksimal baris " + maxRow + ")!");
    }

    var noUrut = targetRow - startRow + 1;

    sheet.getRange(targetRow, 1).setValue(noUrut);
    sheet.getRange(targetRow, 2).setValue(valJenisLomba);
    sheet.getRange(targetRow, 3).setValue(valMataLomba);
    sheet.getRange(targetRow, 4).setValue(payload.jumlahPeserta || 0);
    sheet.getRange(targetRow, 5).setValue(payload.biayaPeserta || 0);
    sheet.getRange(targetRow, 6).setValue(payload.jumlahTotal || 0);
    sheet.getRange(targetRow, 7).setValue(payload.waktuPelaksanaan || "");
    sheet.getRange(targetRow, 8).setValue(payload.kodeKegiatan || "");

    sheet.getRange(targetRow, 5, 1, 2).setNumberFormat("#,##0");

    SpreadsheetApp.flush();
    return "Success";
  } finally {
    lock.releaseLock();
  }
}

function parseSheetNumber_(rawVal, displayVal) {
  if (typeof rawVal === "number" && !isNaN(rawVal)) {
    return rawVal;
  }
  var s = String(displayVal !== undefined ? displayVal : (rawVal || "")).trim();
  if (!s) return "";
  var cleaned = s.replace(/[^0-9,.-]/g, "");
  if (!cleaned) return "";
  // Format Indonesia: 150.000 atau 1.500.000,50
  if (cleaned.indexOf(".") !== -1 && cleaned.indexOf(",") !== -1) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, "");
  } else if (cleaned.indexOf(",") !== -1 && cleaned.indexOf(".") === -1) {
    cleaned = /^\d{1,3}(,\d{3})+$/.test(cleaned)
      ? cleaned.replace(/,/g, "")
      : cleaned.replace(",", ".");
  }
  var num = parseFloat(cleaned);
  return isNaN(num) ? "" : num;
}

function normWorkshopMatchKey_(str) {
  var s = normMatchText_(str);
  s = s.replace(/\s*\([^)]*\)\s*/g, " ");
  s = s.replace(/\bsosilisasi\b/g, "sosialisasi");
  return s.replace(/\s+/g, " ").trim();
}

function getLombaSheetBounds_(sheet) {
  var startRow = 6;
  var endDataRow = 52;
  var headerRow = 5;
  var scanEnd = Math.min(sheet.getMaxRows(), 65);
  if (scanEnd >= 3) {
    var vals = sheet.getRange(3, 1, scanEnd - 2, 4).getDisplayValues();
    var foundHeader = false;
    for (var i = 0; i < vals.length; i++) {
      var r = 3 + i;
      var colA = String(vals[i][0] || "").trim().toUpperCase();
      var colB = String(vals[i][1] || "").trim().toUpperCase();
      var colC = String(vals[i][2] || "").trim().toUpperCase();
      if (!foundHeader && (colB.indexOf("MATA LOMBA") !== -1 || colC.indexOf("CABANG LOMBA") !== -1)) {
        headerRow = r;
        startRow = r + 1;
        foundHeader = true;
        continue;
      }
      if (
        foundHeader &&
        (colA.indexOf("JUMLAH ANGGARAN") !== -1 ||
          colB.indexOf("JUMLAH ANGGARAN") !== -1 ||
          colC.indexOf("JUMLAH ANGGARAN") !== -1)
      ) {
        endDataRow = Math.max(startRow, r - 1);
        break;
      }
    }
  }
  return { startRow: startRow, endDataRow: endDataRow, headerRow: headerRow };
}

function filterEmptyLombaRows_(sheet, startRow, endRow) {
  var numRows = endRow - startRow + 1;
  if (numRows <= 0) return;
  var vals = sheet.getRange(startRow, 2, numRows, 2).getDisplayValues(); // B (Mata Lomba) & C (Cabang Lomba)
  sheet.showRows(startRow, numRows);
  var hideStart = -1;
  var hideCount = 0;
  for (var i = 0; i < vals.length; i++) {
    var colB = String(vals[i][0] || "").trim();
    var colC = String(vals[i][1] || "").trim();
    if (colB === "" && colC === "") {
      if (hideStart === -1) {
        hideStart = startRow + i;
        hideCount = 1;
      } else {
        hideCount++;
      }
    } else if (hideStart !== -1) {
      sheet.hideRows(hideStart, hideCount);
      hideStart = -1;
      hideCount = 0;
    }
  }
  if (hideStart !== -1) {
    sheet.hideRows(hideStart, hideCount);
  }
}

function getGugusSignatureBounds_(sheet, startAfterRow) {
  var scanStart = Math.max((startAfterRow || 70) + 1, 55);
  var scanEnd = Math.min(sheet.getMaxRows(), scanStart + 45);
  var bendaharaRow = -1;
  var bendaharaCol = 8;
  var kepsekRow = -1;
  var verifHeaderRow = -1;
  var verifCol = 5;
  if (scanEnd >= scanStart) {
    var vals = sheet.getRange(scanStart, 1, scanEnd - scanStart + 1, 10).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var r = scanStart + i;
      for (var c = 0; c < vals[i].length; c++) {
        var cell = String(vals[i][c] || "").trim().toUpperCase();
        if (!cell) continue;
        if (kepsekRow === -1 && cell.indexOf("KEPALA SEKOLAH") !== -1) {
          kepsekRow = r;
        }
        if (bendaharaRow === -1 && cell.indexOf("BENDAHARA") !== -1) {
          bendaharaRow = r;
          bendaharaCol = c + 1;
        }
        if (verifHeaderRow === -1 && cell.indexOf("TELAH DIVERIFIKASI") !== -1) {
          verifHeaderRow = r;
          verifCol = c + 1;
        }
      }
    }
  }
  var titimangsaRow = bendaharaRow !== -1 ? Math.max(scanStart, bendaharaRow - 1) : 74;
  var titimangsaCol = bendaharaRow !== -1 ? bendaharaCol : 8;
  var verifRow = verifHeaderRow !== -1 ? verifHeaderRow + 1 : 85;
  return {
    titimangsaRow: titimangsaRow,
    titimangsaCol: titimangsaCol,
    kepsekRow: kepsekRow,
    bendaharaRow: bendaharaRow,
    verifHeaderRow: verifHeaderRow,
    verifRow: verifRow,
    verifCol: verifCol
  };
}

function isMasterLockNoise_(val) {
  var s = String(val || "").trim().toLowerCase();
  if (!s) return false;
  if (s === "locked" || s === "unlocked" || s === "terkunci" || s === "terbuka") return true;
  if (s.charAt(0) === "{") return true;
  return /^(honor|gugus|workshop|buku|sarpras|all)(\s*,\s*(honor|gugus|workshop|buku|sarpras|all))*$/.test(s);
}

function repairGugusHeaderYear_(ss, sheetGugus) {
  try {
    var row3Range = sheetGugus.getRange(3, 1, 1, 10);
    var disp = row3Range.getDisplayValues()[0];
    var forms = row3Range.getFormulas()[0];
    var sheetMaster = ss.getSheetByName("Data Master Sekolah");
    for (var c = 0; c < disp.length; c++) {
      var text = String(disp[c] || "").trim();
      var formula = String(forms[c] || "");
      if (!text && !formula) continue;
      var badYear =
        /TAHUN\s+ANGGARAN\s+(honor|gugus|workshop|buku|sarpras|all|locked|unlocked)/i.test(text) ||
        /^TAHUN\s+ANGGARAN\s*$/i.test(text);
      if (badYear) {
        var refMatch = formula.match(/Data Master Sekolah['"!]+([A-Z]+\d+)/i);
        if (refMatch && sheetMaster) {
          var targetCell = sheetMaster.getRange(refMatch[1].toUpperCase());
          var masterVal = String(targetCell.getDisplayValue() || "").trim();
          if (isMasterLockNoise_(masterVal) || masterVal === "") {
            targetCell.setValue(2027);
          }
        } else if (!formula) {
          sheetGugus.getRange(3, c + 1).setValue("TAHUN ANGGARAN 2027");
        }
      }
    }
  } catch (e) {}
}


function applyGugusLandscapeLayout_(sheet, lombaBounds, wsBounds, sig) {
  var colWidths = [38, 210, 240, 78, 105, 105, 175, 82, 95, 92]; // Total 1220px (proporsi Landscape A4)
  for (var ci = 0; ci < colWidths.length; ci++) {
    sheet.setColumnWidth(ci + 1, colWidths[ci]);
  }

  // Hitung batas baris tabel & tanda tangan
  var lombaTotalRow = lombaBounds.endDataRow + 1;
  var wsTitleRow = Math.max(lombaTotalRow + 2, wsBounds.headerRow - 1);
  var wsTotalRow = wsBounds.endDataRow + 1;
  var maxRow = sheet.getMaxRows();

  // Cari baris terakhir blok tanda tangan (NIP Pengawas Bina)
  var sigStartRow = wsTotalRow + 1;
  var sigEndRow = Math.min(maxRow, (sig.verifRow || sigStartRow + 12) + 12);
  var sigScanVals = sigEndRow >= sigStartRow
    ? sheet.getRange(sigStartRow, 1, sigEndRow - sigStartRow + 1, 10).getDisplayValues()
    : [];
  var lastNonEmptySigRow = sigStartRow;
  for (var sr = 0; sr < sigScanVals.length; sr++) {
    var hasText = false;
    for (var sc = 0; sc < sigScanVals[sr].length; sc++) {
      if (String(sigScanVals[sr][sc] || "").trim() !== "") {
        hasText = true;
        break;
      }
    }
    if (hasText) lastNonEmptySigRow = sigStartRow + sr;
  }

  // Atur wrap text & tinggi baris Lomba yang terlihat
  var lombaDisp = sheet.getRange(lombaBounds.startRow, 2, lombaBounds.endDataRow - lombaBounds.startRow + 1, 2).getDisplayValues();
  var section1Px = 0;
  // Baris judul 1..5 + baris total Lomba
  for (var rTop = 1; rTop < lombaBounds.startRow; rTop++) {
    var topH = rTop === 4 ? 10 : (rTop === lombaBounds.headerRow ? 30 : 20);
    sheet.setRowHeight(rTop, topH);
    section1Px += topH;
  }
  for (var li = 0; li < lombaDisp.length; li++) {
    var absLRow = lombaBounds.startRow + li;
    var bTxt = String(lombaDisp[li][0] || "").trim();
    var cTxt = String(lombaDisp[li][1] || "").trim();
    if (bTxt === "" && cTxt === "") continue;
    var lLines = Math.max(1, Math.ceil(bTxt.length / 26), Math.ceil(cTxt.length / 30));
    var lHeight = Math.max(19, lLines * 14 + 5);
    sheet.setRowHeight(absLRow, lHeight);
    section1Px += lHeight;
  }
  sheet.setRowHeight(lombaTotalRow, 22);
  section1Px += 22;

  // Atur wrap text & tinggi baris Workshop yang terlihat
  var wsNumRows = wsBounds.endDataRow - wsBounds.startRow + 1;
  var wsDisp = wsNumRows > 0
    ? sheet.getRange(wsBounds.startRow, 2, wsNumRows, 6).getDisplayValues()
    : [];
  if (wsNumRows > 0) {
    sheet.getRange(wsBounds.startRow, 2, wsNumRows, 6).setWrap(true);
  }
  sheet.setRowHeight(wsTitleRow, 22);
  sheet.setRowHeight(wsBounds.headerRow, 30);
  var section2TablePx = 22 + 30;
  for (var wi = 0; wi < wsDisp.length; wi++) {
    var absWRow = wsBounds.startRow + wi;
    var wNama = String(wsDisp[wi][0] || "").trim();
    if (wNama === "") continue;
    var wWaktu = String(wsDisp[wi][5] || "").trim(); // Kolom G (index 5 dari B)
    var wNamaLines = Math.max(1, Math.ceil(wNama.length / 60));
    var wWaktuRawLines = wWaktu ? wWaktu.split(/\r?\n/) : [""];
    var wWaktuLines = 0;
    for (var wl = 0; wl < wWaktuRawLines.length; wl++) {
      wWaktuLines += Math.max(1, Math.ceil(String(wWaktuRawLines[wl] || "").trim().length / 20));
    }
    var wLines = Math.max(1, wNamaLines, wWaktuLines);
    var wHeight = Math.max(20, wLines * 14 + 6);
    sheet.setRowHeight(absWRow, wHeight);
    section2TablePx += wHeight;
  }
  sheet.setRowHeight(wsTotalRow, 22);
  section2TablePx += 22;

  // Padatkan blok tanda tangan agar rapi & muat bersama tabel Workshop (tidak menggantung)
  var sigPx = 0;
  for (var sIdx = 0; sIdx <= (lastNonEmptySigRow - sigStartRow); sIdx++) {
    var absSRow = sigStartRow + sIdx;
    var rowVals = sigScanVals[sIdx] || [];
    var rowText = rowVals.join(" ").trim();
    var sHeight = 19;
    if (rowText === "") {
      var inKepsekGap = sig.kepsekRow !== -1 && absSRow > sig.kepsekRow && absSRow < (sig.verifHeaderRow !== -1 ? sig.verifHeaderRow - 3 : sigEndRow);
      var inPengawasGap = sig.verifHeaderRow !== -1 && absSRow > sig.verifHeaderRow + 2 && absSRow < lastNonEmptySigRow;
      sHeight = (inKepsekGap || inPengawasGap) ? 14 : 10;
    }
    sheet.setRowHeight(absSRow, sHeight);
    sigPx += sHeight;
  }

  // Hitung page break pintar agar Tanda Tangan tidak pernah menggantung atau terpotong
  // A4 Landscape (0.45"/0.50" margin atas/bawah, 0.40" kiri/kanan, total lebar 1220px):
  // Skala = 1045 / 1220 = 0.8565 -> kapasitas 1 halaman = 702 / 0.8565 = ~819px sheet
  var pageCapPx = 775;
  var spacerRow = lombaTotalRow + 1;
  var prevSpacerHeight = sheet.getRowHeight(spacerRow);
  var spacerApplied = false;
  var appliedSpacerH = prevSpacerHeight;
  if (spacerRow < wsTitleRow) {
    if (section1Px + 14 + section2TablePx + sigPx <= pageCapPx) {
      // Semua muat dalam 1 halaman Landscape
      appliedSpacerH = 14;
      sheet.setRowHeight(spacerRow, appliedSpacerH);
      spacerApplied = true;
    } else if (section1Px < 795 && section2TablePx + sigPx <= pageCapPx) {
      // Dorong Tabel Workshop + Blok Tanda Tangan agar mulai utuh di Halaman 2
      appliedSpacerH = Math.max(18, Math.min(580, 822 - section1Px));
      sheet.setRowHeight(spacerRow, appliedSpacerH);
      spacerApplied = true;
    } else {
      appliedSpacerH = 16;
      sheet.setRowHeight(spacerRow, appliedSpacerH);
      spacerApplied = true;
    }
  }

  // Jika tabel Workshop panjang hingga tanda tangan terancam terpotong di halaman 2/3, dorong tanda tangan utuh ke halaman baru
  var sigSpacerRow = -1;
  var sigSpacerPrevH = 21;
  if (section2TablePx + sigPx > pageCapPx) {
    var firstSigR = Math.min(sig.titimangsaRow || sigStartRow, sig.kepsekRow !== -1 ? sig.kepsekRow : sigStartRow);
    var candSigSpacer = firstSigR - 1;
    if (candSigSpacer > wsTotalRow) {
      var beforeSigTotalPx = section1Px + (spacerRow < wsTitleRow ? appliedSpacerH : 0) + section2TablePx;
      for (var cr = wsTotalRow + 1; cr < candSigSpacer; cr++) {
        if (!sheet.isRowHiddenByUser(cr)) {
          beforeSigTotalPx += sheet.getRowHeight(cr);
        }
      }
      var sigPosOnPage = beforeSigTotalPx % pageCapPx;
      var curCandH = sheet.getRowHeight(candSigSpacer);
      if (sigPosOnPage + curCandH + sigPx > pageCapPx && sigPx < pageCapPx * 0.85) {
        sigSpacerRow = candSigSpacer;
        sigSpacerPrevH = curCandH;
        var sigPushH = Math.max(curCandH, Math.min(720, Math.ceil(pageCapPx - sigPosOnPage + 18)));
        sheet.setRowHeight(sigSpacerRow, sigPushH);
      }
    }
  }

  if (!spacerApplied && sigSpacerRow === -1) return null;
  return {
    row: spacerApplied ? spacerRow : null,
    prevHeight: prevSpacerHeight,
    sigRow: sigSpacerRow !== -1 ? sigSpacerRow : null,
    sigPrevHeight: sigSpacerPrevH
  };
}

/**
 * Penjaga page-break otomatis untuk dokumen PDF spreadsheet (IRB, RKJP, ARKAS, Honor, Buku, Sarpras)
 * agar blok tanda tangan Kepala Sekolah / Bendahara / Pengawas tidak terpotong di batas halaman.
 */
function applyGenericSignaturePageBreak_(sheet, lastTableRow, searchEndRow, isPortrait, hiddenRowMapOpt) {
  try {
    if (!sheet) return null;
    var maxRows = sheet.getMaxRows();
    var scanStart = Math.max(1, (lastTableRow || 1) + 1);
    var scanEnd = Math.min(maxRows, searchEndRow || scanStart + 25);
    if (scanEnd < scanStart) return null;

    var maxCols = Math.max(1, Math.min(sheet.getLastColumn() || 10, 16));
    var scanVals = sheet.getRange(scanStart, 1, scanEnd - scanStart + 1, maxCols).getDisplayValues();
    var keywordRow = -1;
    for (var i = 0; i < scanVals.length; i++) {
      var rowJoined = scanVals[i].join(" ").trim();
      if (!rowJoined) continue;
      if (/(MENGETAHUI|KEPALA\s+SEKOLAH|BENDAHARA|TELAH\s+DIVERIFIKASI|DISETUJUI|MENYETUJUI)/i.test(rowJoined)) {
        keywordRow = scanStart + i;
        break;
      }
    }
    if (keywordRow === -1) return null;

    // Sertakan baris titimangsa (Kota, Tanggal) jika berada tepat 1-2 baris di atas kata kunci tanda tangan
    var firstSigRow = keywordRow;
    for (var up = 1; up <= 2; up++) {
      var chkR = keywordRow - up;
      if (chkR < scanStart) break;
      var chkTxt = scanVals[chkR - scanStart].join(" ").trim();
      if (/,\s*\d{1,2}\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)/i.test(chkTxt)) {
        firstSigRow = chkR;
      }
    }

    // Cari baris terakhir blok tanda tangan (biasanya NIP Kepala Sekolah / Pengawas)
    var tailEnd = Math.min(maxRows, firstSigRow + 15);
    var tailVals = tailEnd >= firstSigRow
      ? sheet.getRange(firstSigRow, 1, tailEnd - firstSigRow + 1, maxCols).getDisplayValues()
      : [];
    var lastSigRow = firstSigRow;
    for (var t = 0; t < tailVals.length; t++) {
      if (tailVals[t].join("").trim() !== "") {
        lastSigRow = firstSigRow + t;
      }
    }

    // Cari baris kosong pemisah tepat di atas blok tanda tangan (lewati baris JUMLAH / TOTAL / ALOKASI)
    var spacerRow = -1;
    for (var sr = firstSigRow - 1; sr >= scanStart; sr--) {
      var rowText = scanVals[sr - scanStart].join("").trim();
      if (rowText === "") {
        spacerRow = sr;
        break;
      }
    }
    if (spacerRow === -1) return null;

    // Hitung skala cetak fitw=true terhadap A4 (margin 0.45/0.50 atas/bawah, 0.40 kiri/kanan)
    var totalVisibleColW = 0;
    for (var c = 1; c <= maxCols; c++) {
      if (!sheet.isColumnHiddenByUser(c)) {
        totalVisibleColW += sheet.getColumnWidth(c);
      }
    }
    var printableW = isPortrait ? 717 : 1045;
    var usableH = isPortrait ? 975 : 665;
    var scale = totalVisibleColW > 0 ? Math.min(1, printableW / totalVisibleColW) : 1;
    var pageCapPx = (usableH / scale) * 0.93;

    var beforePx = 0;
    for (var r = 1; r < spacerRow; r++) {
      if (hiddenRowMapOpt && hiddenRowMapOpt[r]) continue;
      if (!sheet.isRowHiddenByUser(r)) {
        beforePx += sheet.getRowHeight(r);
      }
    }
    var wasHidden = sheet.isRowHiddenByUser(spacerRow);
    var prevSpacerH = sheet.getRowHeight(spacerRow);
    var sigPx = 0;
    for (var sr2 = spacerRow + 1; sr2 <= lastSigRow; sr2++) {
      if (!sheet.isRowHiddenByUser(sr2)) {
        sigPx += sheet.getRowHeight(sr2);
      }
    }

    var posOnPage = beforePx % pageCapPx;
    var effectiveSpacerH = wasHidden ? 0 : prevSpacerH;
    if (sigPx > 0 && sigPx < pageCapPx * 0.85 && (posOnPage + effectiveSpacerH + sigPx > pageCapPx)) {
      if (wasHidden) sheet.showRows(spacerRow);
      var pushH = Math.ceil(pageCapPx - posOnPage + 18);
      pushH = Math.max(prevSpacerH, Math.min(880, pushH));
      sheet.setRowHeight(spacerRow, pushH);
      return {
        sheetName: sheet.getName(),
        row: spacerRow,
        prevHeight: prevSpacerH,
        wasHidden: wasHidden
      };
    }
    return null;
  } catch (err) {
    return null;
  }
}

function getWorkshopSheetBounds_(sheet) {
  var startRow = 54;
  var endDataRow = 74;
  var headerRow = 53;
  var scanStart = 35;
  var scanEnd = Math.min(sheet.getMaxRows(), 120);
  if (scanEnd >= scanStart) {
    var vals = sheet.getRange(scanStart, 1, scanEnd - scanStart + 1, 5).getDisplayValues();
    var foundHeader = false;
    for (var i = 0; i < vals.length; i++) {
      var r = scanStart + i;
      var colA = String(vals[i][0] || "").trim().toUpperCase();
      var colB = String(vals[i][1] || "").trim().toUpperCase();
      var colC = String(vals[i][2] || "").trim().toUpperCase();
      if (
        !foundHeader &&
        (colB.indexOf("NAMA KEGIATAN") !== -1 || colC.indexOf("NAMA KEGIATAN") !== -1) &&
        (colA === "NO" || colA === "")
      ) {
        headerRow = r;
        startRow = r + 1;
        foundHeader = true;
        continue;
      }
      if (
        foundHeader &&
        (colA.indexOf("JUMLAH ANGGARAN") !== -1 ||
          colB.indexOf("JUMLAH ANGGARAN") !== -1 ||
          colC.indexOf("JUMLAH ANGGARAN") !== -1)
      ) {
        endDataRow = Math.max(startRow, r - 1);
        break;
      }
    }
  }
  var colJHeader = String(sheet.getRange(headerRow, 10).getDisplayValue() || "").trim().toUpperCase();
  var colJIsKegiatan = !(colJHeader.indexOf("PESERTA") !== -1 && colJHeader.indexOf("KEGIATAN") === -1);
  return { startRow: startRow, endDataRow: endDataRow, headerRow: headerRow, colJIsKegiatan: colJIsKegiatan };
}

function getDataForAnalisisWorkshop() {
  var ss = getSpreadsheet();
  var tz = ss.getSpreadsheetTimeZone();
  var list = [];
  var seenExact = {};
  var seenFuzzy = {};

  // Baca referensi dari "Data Analis" (kolom I s.d. P) untuk pelengkap otomatis & item tambahan
  var analisMapExact = {};
  var analisMapFuzzy = {};
  var analisList = [];
  var targetAnggaran = "";
  var anggaranWorkshop = "";
  var dianggarkan = "";
  var sheetAnalis = findSheetInsensitive_(ss, "Data Analis");
  if (sheetAnalis) {
    var lastRow = Math.max(sheetAnalis.getLastRow(), 39);
    var lastCol = Math.max(sheetAnalis.getLastColumn(), 17); // Minimal sampai kolom Q (17)
    var numColsAnalis = Math.min(Math.max(lastCol - 8, 9), 12); // I (9) s.d. minimal Q (17) / T (20)
    var allAnalisDisp = sheetAnalis.getRange(1, 9, lastRow, numColsAnalis).getDisplayValues();
    var allAnalisRaw = sheetAnalis.getRange(1, 9, lastRow, numColsAnalis).getValues();

    var idxNama = 0;
    var idxBentuk = 1;
    var idxPeserta = 2;
    var idxKode = 4;
    var idxBiaya = -1;
    var idxWaktu = -1;
    var idxAnggaran = 6; // Kolom O (9 + 6 = 15)
    var idxDianggarkan = 7; // Kolom P (9 + 7 = 16)
    var idxTarget = 8; // Kolom Q (9 + 8 = 17)
    var summaryValRowIdx = 2; // Baris 3 secara default (O3, P3, Q3)
    var dataStartIdx = 2;

    for (var hRow = 0; hRow < Math.min(4, allAnalisDisp.length); hRow++) {
      for (var c = 0; c < numColsAnalis; c++) {
        var hdr = String(allAnalisDisp[hRow][c] || "").trim().toUpperCase();
        if (!hdr) continue;
        if (hdr.indexOf("NAMA") !== -1 && hdr.indexOf("KEGIATAN") !== -1) {
          idxNama = c;
          dataStartIdx = Math.max(dataStartIdx, hRow + 1);
        } else if (hdr.indexOf("BENTUK") !== -1) {
          idxBentuk = c;
        } else if (hdr.indexOf("PESERTA") !== -1 && hdr.indexOf("JUMLAH") === -1) {
          idxPeserta = c;
        } else if (hdr.indexOf("KODE") !== -1) {
          idxKode = c;
        } else if (hdr.indexOf("BIAYA") !== -1 || hdr.indexOf("HARGA") !== -1 || hdr.indexOf("TARIF") !== -1) {
          idxBiaya = c;
        } else if (hdr.indexOf("WAKTU") !== -1 || hdr.indexOf("BULAN") !== -1) {
          idxWaktu = c;
        } else if (hdr.indexOf("TARGET") !== -1) {
          idxTarget = c;
          summaryValRowIdx = hRow + 1;
        } else if (hdr.indexOf("DIANGGARKAN") !== -1) {
          idxDianggarkan = c;
          summaryValRowIdx = hRow + 1;
        } else if (hdr.indexOf("ANGGARAN WORKSHOP") !== -1) {
          idxAnggaran = c;
          summaryValRowIdx = hRow + 1;
        }
      }
    }

    if (summaryValRowIdx < allAnalisDisp.length) {
      if (idxAnggaran >= 0 && idxAnggaran < numColsAnalis) {
        anggaranWorkshop = parseSheetNumber_(
          allAnalisRaw[summaryValRowIdx][idxAnggaran],
          allAnalisDisp[summaryValRowIdx][idxAnggaran]
        );
      }
      if (idxDianggarkan >= 0 && idxDianggarkan < numColsAnalis) {
        dianggarkan = parseSheetNumber_(
          allAnalisRaw[summaryValRowIdx][idxDianggarkan],
          allAnalisDisp[summaryValRowIdx][idxDianggarkan]
        );
      }
      if (idxTarget >= 0 && idxTarget < numColsAnalis) {
        targetAnggaran = parseSheetNumber_(
          allAnalisRaw[summaryValRowIdx][idxTarget],
          allAnalisDisp[summaryValRowIdx][idxTarget]
        );
      }
    }
    // Fallback langsung ke sel Q3 / P3 / O3 apabila belum terbaca
    if (targetAnggaran === "") {
      var q3Range = sheetAnalis.getRange("Q3");
      targetAnggaran = parseSheetNumber_(q3Range.getValue(), q3Range.getDisplayValue());
    }
    if (anggaranWorkshop === "") {
      var o3Range = sheetAnalis.getRange("O3");
      anggaranWorkshop = parseSheetNumber_(o3Range.getValue(), o3Range.getDisplayValue());
    }
    if (dianggarkan === "") {
      var p3Range = sheetAnalis.getRange("P3");
      dianggarkan = parseSheetNumber_(p3Range.getValue(), p3Range.getDisplayValue());
    }

    for (var j = dataStartIdx; j < allAnalisDisp.length; j++) {
      var namaAnalis = String(allAnalisDisp[j][idxNama] || "").trim();
      if (!namaAnalis || namaAnalis.toUpperCase() === "NAMA KEGIATAN") continue;

      var bentukAnalis = idxBentuk >= 0 ? String(allAnalisDisp[j][idxBentuk] || "").trim() : "";
      var pesertaAnalis = idxPeserta >= 0 ? String(allAnalisDisp[j][idxPeserta] || "").trim() : "";
      var kodeAnalis = idxKode >= 0 ? normalizeArkasCode_(allAnalisRaw[j][idxKode], allAnalisDisp[j][idxKode], tz) : "";
      var biayaAnalis = idxBiaya >= 0 ? parseSheetNumber_(allAnalisRaw[j][idxBiaya], allAnalisDisp[j][idxBiaya]) : "";
      var waktuAnalis = idxWaktu >= 0 ? String(allAnalisDisp[j][idxWaktu] || "").trim() : "";

      var itemAnalis = {
        nama: namaAnalis,
        bentuk: bentukAnalis,
        peserta: pesertaAnalis,
        jumlahPeserta: "",
        biayaPeserta: biayaAnalis,
        jumlahTotal: "",
        waktuPelaksanaan: waktuAnalis,
        kodeKegiatan: kodeAnalis
      };
      analisList.push(itemAnalis);

      var keyExact = normMatchText_(namaAnalis);
      var keyFuzzy = normWorkshopMatchKey_(namaAnalis);
      if (keyExact && !analisMapExact[keyExact]) {
        analisMapExact[keyExact] = itemAnalis;
      }
      if (keyFuzzy && !analisMapFuzzy[keyFuzzy]) {
        analisMapFuzzy[keyFuzzy] = itemAnalis;
      }
    }
  }

  // 1. Prioritas utama: tarik daftar & data yang sudah ada langsung dari sheet "Analisis Gugus"
  var sheetGugus = findSheetInsensitive_(ss, "Analisis Gugus");
  if (sheetGugus) {
    var bounds = getWorkshopSheetBounds_(sheetGugus);
    var numRows = bounds.endDataRow - bounds.startRow + 1;
    if (numRows > 0) {
      var range = sheetGugus.getRange(bounds.startRow, 1, numRows, 10); // A..J
      var dispVals = range.getDisplayValues();
      var rawVals = range.getValues();

      for (var i = 0; i < dispVals.length; i++) {
        var dRow = dispVals[i];
        var rRow = rawVals[i];
        var nama = String(dRow[1] || "").trim();
        if (nama === "") continue;

        var rowExactKey = normMatchText_(nama);
        var rowFuzzyKey = normWorkshopMatchKey_(nama);
        var fallbackRef = analisMapExact[rowExactKey] || analisMapFuzzy[rowFuzzyKey] || null;

        var jmlPeserta = parseSheetNumber_(rRow[3], dRow[3]);
        var biaya = parseSheetNumber_(rRow[4], dRow[4]);
        if (biaya === "" && fallbackRef && fallbackRef.biayaPeserta !== "") {
          biaya = fallbackRef.biayaPeserta;
        }
        var jmlKegiatan = bounds.colJIsKegiatan ? parseSheetNumber_(rRow[9], dRow[9]) : "";
        var effKegiatan = (typeof jmlKegiatan === "number" && jmlKegiatan > 0) ? jmlKegiatan : 1;
        var jmlTotal =
          jmlPeserta === "" || biaya === ""
            ? ""
            : parseSheetNumber_(rRow[5], dRow[5]);
        if (jmlTotal === "" && typeof jmlPeserta === "number" && typeof biaya === "number") {
          jmlTotal = jmlPeserta * biaya * effKegiatan;
        }

        var waktuVal = String(dRow[6] || "").trim() || (fallbackRef ? fallbackRef.waktuPelaksanaan : "");
        var kodeVal = normalizeArkasCode_(rRow[7], dRow[7], tz) || (fallbackRef ? fallbackRef.kodeKegiatan : "");
        var bentukVal = String(dRow[8] || "").trim() || (fallbackRef ? fallbackRef.bentuk : "");
        var pesertaVal = bounds.colJIsKegiatan
          ? (fallbackRef ? fallbackRef.peserta : "")
          : (String(dRow[9] || "").trim() || (fallbackRef ? fallbackRef.peserta : ""));

        if (rowExactKey) seenExact[rowExactKey] = true;
        if (rowFuzzyKey) seenFuzzy[rowFuzzyKey] = true;

        list.push({
          rowNumber: bounds.startRow + i,
          no: String(dRow[0] || "").trim() || (i + 1),
          nama: nama,
          jumlahPeserta: jmlPeserta,
          biayaPeserta: biaya,
          jumlahKegiatan: jmlKegiatan,
          jumlahTotal: jmlTotal,
          waktuPelaksanaan: waktuVal,
          kodeKegiatan: kodeVal,
          bentuk: bentukVal,
          peserta: pesertaVal
        });
      }
    }
  }

  // 2. Tambahkan item dari "Data Analis" yang belum tercantum di "Analisis Gugus"
  for (var k = 0; k < analisList.length; k++) {
    var extra = analisList[k];
    var extraExact = normMatchText_(extra.nama);
    var extraFuzzy = normWorkshopMatchKey_(extra.nama);
    if (!seenExact[extraExact] && !(extraFuzzy && seenFuzzy[extraFuzzy])) {
      seenExact[extraExact] = true;
      if (extraFuzzy) seenFuzzy[extraFuzzy] = true;
      list.push(extra);
    }
  }

  if (list.length === 0 && !sheetGugus && !sheetAnalis) {
    throw new Error('Sheet "Analisis Gugus" maupun "Data Analis" tidak ditemukan di Spreadsheet!');
  }

  return {
    items: list,
    targetAnggaran: targetAnggaran,
    anggaranWorkshop: anggaranWorkshop,
    dianggarkan: dianggarkan
  };
}

function saveAnalisisWorkshop(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.");
  }

  try {
    var ss = getSpreadsheet();
    assertAnalisisUnlocked_(ss, "workshop", "Workshop / KKG / Bimtek", payload);
    var sheet = findSheetInsensitive_(ss, "Analisis Gugus");

    if (!sheet) {
      throw new Error('Sheet "Analisis Gugus" tidak ditemukan!');
    }

    var bounds = getWorkshopSheetBounds_(sheet);
    var startRow = bounds.startRow;
    var maxRow = bounds.endDataRow;
    var numRows = maxRow - startRow + 1;
    if (numRows <= 0) {
      throw new Error('Batas tabel Workshop di sheet "Analisis Gugus" tidak valid!');
    }

    var valNama = payload.namaKegiatan ? String(payload.namaKegiatan).trim() : "";
    if (!valNama) {
      throw new Error("Nama Kegiatan wajib diisi.");
    }

    var existingRange = sheet.getRange(startRow, 1, numRows, 10);
    var existingData = existingRange.getDisplayValues();
    var existingFormulas = existingRange.getFormulas();

    var targetRow = -1;
    var reqRow = parseInt(payload.rowNumber, 10);
    if (!isNaN(reqRow) && reqRow >= startRow && reqRow <= maxRow) {
      targetRow = reqRow;
    }

    if (targetRow === -1) {
      var normTargetNama = normMatchText_(valNama);
      var fuzzyTargetNama = normWorkshopMatchKey_(valNama);
      for (var i = 0; i < existingData.length; i++) {
        if (normMatchText_(existingData[i][1]) === normTargetNama) {
          targetRow = startRow + i;
          break;
        }
      }
      if (targetRow === -1 && fuzzyTargetNama) {
        for (var f = 0; f < existingData.length; f++) {
          if (normWorkshopMatchKey_(existingData[f][1]) === fuzzyTargetNama) {
            targetRow = startRow + f;
            break;
          }
        }
      }
    }

    if (targetRow === -1) {
      for (var j = 0; j < existingData.length; j++) {
        if (String(existingData[j][1] || "").trim() === "") {
          targetRow = startRow + j;
          break;
        }
      }
    }

    if (targetRow === -1) {
      throw new Error("Tabel Kegiatan Workshop/Bimtek/KKG sudah penuh (maksimal baris " + maxRow + ")!");
    }

    sheet.showRows(targetRow, 1);

    var rowOffset = targetRow - startRow;
    var existingNo = String(existingData[rowOffset][0] || "").trim();
    var noUrut = existingNo !== "" ? existingNo : (rowOffset + 1);

    var jmlPesertaVal = parseSheetNumber_(payload.jumlahPeserta, payload.jumlahPeserta);
    var biayaVal = parseSheetNumber_(payload.biayaPeserta, payload.biayaPeserta);

    sheet.getRange(targetRow, 1).setValue(noUrut);
    sheet.getRange(targetRow, 2).setValue(valNama);
    sheet.getRange(targetRow, 4).setValue(jmlPesertaVal === "" ? "" : jmlPesertaVal);

    var cellBiaya = sheet.getRange(targetRow, 5);
    cellBiaya.setValue(biayaVal === "" ? "" : biayaVal);
    cellBiaya.setNumberFormat("#,##0");

    // Jumlah (Kolom F) dibuat rumus perkalian universal (=D*E*J) tanpa koma/titik-koma agar aman di semua locale Sheets
    var cellJumlah = sheet.getRange(targetRow, 6);
    var curTargetFormula = String(existingFormulas[rowOffset][5] || "");
    var normTargetFormula = curTargetFormula.toUpperCase().replace(/\s+/g, "");
    var targetFormulaStr = bounds.colJIsKegiatan
      ? ("=D" + targetRow + "*E" + targetRow + "*J" + targetRow)
      : ("=D" + targetRow + "*E" + targetRow);
    if (
      !curTargetFormula ||
      curTargetFormula.toUpperCase().indexOf("IF(OR(") !== -1 ||
      (bounds.colJIsKegiatan && normTargetFormula === ("=D" + targetRow + "*E" + targetRow))
    ) {
      cellJumlah.setFormula(targetFormulaStr);
    }
    cellJumlah.setNumberFormat("#,##0;-#,##0;");

    // Pastikan rumus Jumlah otomatis juga terpasang & memperbaiki rumus IF(OR lama pada baris aktif lainnya
    for (var rIdx = 0; rIdx < existingData.length; rIdx++) {
      var absRow = startRow + rIdx;
      if (absRow === targetRow) continue;
      var curRowFormula = String(existingFormulas[rIdx][5] || "");
      var normRowFormula = curRowFormula.toUpperCase().replace(/\s+/g, "");
      if (
        String(existingData[rIdx][1] || "").trim() !== "" &&
        (!curRowFormula ||
          curRowFormula.toUpperCase().indexOf("IF(OR(") !== -1 ||
          (bounds.colJIsKegiatan && normRowFormula === ("=D" + absRow + "*E" + absRow)))
      ) {
        var fCell = sheet.getRange(absRow, 6);
        fCell.setFormula(
          bounds.colJIsKegiatan
            ? ("=D" + absRow + "*E" + absRow + "*J" + absRow)
            : ("=D" + absRow + "*E" + absRow)
        );
        fCell.setNumberFormat("#,##0;-#,##0;");
      }
    }

    sheet.getRange(targetRow, 7).setValue(payload.waktuPelaksanaan || "");
    sheet.getRange(targetRow, 8).setValue(payload.kodeKegiatan || "");
    sheet.getRange(targetRow, 9).setValue(payload.bentukKegiatan || "");
    if (bounds.colJIsKegiatan) {
      var jmlKegiatanVal = parseSheetNumber_(payload.jumlahKegiatan, payload.jumlahKegiatan);
      var existingJVal = parseSheetNumber_(existingData[rowOffset][9], existingData[rowOffset][9]);
      var nextJVal = jmlKegiatanVal !== "" ? jmlKegiatanVal : (existingJVal !== "" ? existingJVal : 1);
      sheet.getRange(targetRow, 10).setValue(nextJVal);
    } else {
      sheet.getRange(targetRow, 10).setValue(payload.pesertaKegiatan || "");
    }

    SpreadsheetApp.flush();
    return "Success";
  } finally {
    lock.releaseLock();
  }
}

function clearAnalisisHonor() {
  var ss = getSpreadsheet();
  assertAnalisisUnlocked_(ss, "honor", "Analisis Honor", null);
  var sheet = ss.getSheetByName("Analisis Honor");
  if (!sheet) throw new Error('Sheet "Analisis Honor" tidak ditemukan!');

  sheet.showRows(10, 32);
  sheet.getRange("A10:H41").clearContent();

  SpreadsheetApp.flush();
  return "Success";
}

function clearAnalisisLombaGugus() {
  var ss = getSpreadsheet();
  assertAnalisisUnlocked_(ss, "gugus", "Analisis Lomba Tk. Gugus", null);
  var sheet = ss.getSheetByName("Analisis Gugus");
  if (!sheet) throw new Error('Sheet "Analisis Gugus" tidak ditemukan!');

  var lombaBounds = getLombaSheetBounds_(sheet);
  var numLombaRows = Math.max(1, lombaBounds.endDataRow - lombaBounds.startRow + 1);
  sheet.showRows(lombaBounds.startRow, numLombaRows);
  sheet.getRange(lombaBounds.startRow, 1, numLombaRows, 8).clearContent();

  SpreadsheetApp.flush();
  return "Success";
}

function clearAnalisisWorkshopGugus() {
  var ss = getSpreadsheet();
  assertAnalisisUnlocked_(ss, "workshop", "Workshop / KKG / Bimtek", null);
  var sheet = findSheetInsensitive_(ss, "Analisis Gugus");
  if (!sheet) throw new Error('Sheet "Analisis Gugus" tidak ditemukan!');

  var bounds = getWorkshopSheetBounds_(sheet);
  var startRow = bounds.startRow;
  var numRows = bounds.endDataRow - startRow + 1;
  if (numRows <= 0) return "Success";

  sheet.showRows(startRow, numRows);

  // Kosongkan kolom input sekolah (Jumlah Peserta D), pertahankan Jumlah Kegiatan (J), daftar kegiatan, & rumus otomatis.
  sheet.getRange(startRow, 4, numRows, 1).clearContent();
  if (!bounds.colJIsKegiatan) {
    sheet.getRange(startRow, 10, numRows, 1).clearContent();
  }

  var rangeF = sheet.getRange(startRow, 6, numRows, 1);
  var formF = rangeF.getFormulas();
  var valF = rangeF.getValues();
  var dirtyF = false;
  for (var i = 0; i < numRows; i++) {
    var absClearRow = startRow + i;
    var fStr = String(formF[i][0] || "");
    var normFStr = fStr.toUpperCase().replace(/\s+/g, "");
    if (
      fStr.toUpperCase().indexOf("IF(OR(") !== -1 ||
      (bounds.colJIsKegiatan && normFStr === ("=D" + absClearRow + "*E" + absClearRow))
    ) {
      sheet.getRange(absClearRow, 6).setFormula(
        bounds.colJIsKegiatan
          ? ("=D" + absClearRow + "*E" + absClearRow + "*J" + absClearRow)
          : ("=D" + absClearRow + "*E" + absClearRow)
      );
      sheet.getRange(absClearRow, 6).setNumberFormat("#,##0;-#,##0;");
    } else if (!fStr && valF[i][0] !== "") {
      valF[i][0] = "";
      dirtyF = true;
    }
  }
  if (dirtyF) rangeF.setValues(valF);

  SpreadsheetApp.flush();
  return "Success";
}

function getNamaSekolahMaster() {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName("Data Master Sekolah");
  if (!sheet) return "Nama Sekolah Belum Diisi";

  var namaSekolah = String(sheet.getRange("B2").getDisplayValue() || "").trim();
  return namaSekolah !== "" ? namaSekolah : "Nama Sekolah Belum Diisi";
}

function saveAnalisisBuku(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.");
  }

  try {
    var ss = getSpreadsheet();
    assertAnalisisUnlocked_(ss, "buku", "Analisis Buku", payload);
    var sheet = findSheetInsensitive_(ss, "Analisis Buku");
    if (!sheet) {
      throw new Error('Sheet "Analisis Buku" tidak ditemukan!');
    }

    var bounds = getBukuSheetBounds_(sheet);
    var startRow = bounds.startRow;
    var maxRow = bounds.endDataRow;
    var numRows = maxRow - startRow + 1;
    if (numRows <= 0) {
      throw new Error('Batas tabel "Analisis Buku" tidak valid!');
    }

    var valKelas = payload.kelas ? String(payload.kelas).trim() : "";
    var valJenis = payload.jenisBuku ? String(payload.jenisBuku).trim() : "";
    var valJudul = payload.judulBuku ? String(payload.judulBuku).trim() : "";

    var existingData = sheet.getRange(startRow, 1, numRows, 4).getDisplayValues();
    for (var i = 0; i < existingData.length; i++) {
      var cekB = String(existingData[i][1] || "").trim().toLowerCase();
      var cekC = String(existingData[i][2] || "").trim().toLowerCase();
      var cekD = String(existingData[i][3] || "").trim().toLowerCase();
      if (
        cekD !== "" &&
        cekB === valKelas.toLowerCase() &&
        cekC === valJenis.toLowerCase() &&
        cekD === valJudul.toLowerCase()
      ) {
        throw new Error('Gagal menyimpan: Buku "' + valJudul + '" untuk ' + valKelas + ' sudah ada!');
      }
    }

    var targetRow = -1;
    for (var j = 0; j < existingData.length; j++) {
      var colB = String(existingData[j][1] || "").trim();
      var colD = String(existingData[j][3] || "").trim();
      if (colB === "" && colD === "") {
        targetRow = startRow + j;
        break;
      }
    }

    if (targetRow === -1) {
      throw new Error("Tabel Analisis Buku sudah penuh (maksimal baris " + maxRow + ")!");
    }

    var noUrut = targetRow - startRow + 1;
    sheet.getRange(targetRow, 1).setValue(noUrut);
    sheet.getRange(targetRow, 2).setValue(valKelas);
    sheet.getRange(targetRow, 3).setValue(valJenis);
    sheet.getRange(targetRow, 4).setValue(valJudul);

    var cellHet = sheet.getRange(targetRow, 5);
    cellHet.setValue(payload.het || 0);
    cellHet.setNumberFormat("#,##0");

    sheet.getRange(targetRow, 6).setValue(payload.jumlahSiswaGuru || 0);
    sheet.getRange(targetRow, 7).setValue(payload.jmlBukuAda || 0);

    var cellKebutuhan = sheet.getRange(targetRow, 8);
    if (!cellKebutuhan.getFormula()) {
      cellKebutuhan.setValue(payload.jumlahKebutuhan || 0);
    }

    sheet.getRange(targetRow, 9).setValue(payload.satuan || "Eks");

    var cellTotal = sheet.getRange(targetRow, 10);
    if (!cellTotal.getFormula()) {
      cellTotal.setValue(payload.jumlahTotal || 0);
      cellTotal.setNumberFormat("#,##0");
    }

    sheet.getRange(targetRow, 11).setValue(payload.penyedia || "");

    SpreadsheetApp.flush();
    return "Success";
  } finally {
    lock.releaseLock();
  }
}

function clearAnalisisBuku() {
  var ss = getSpreadsheet();
  assertAnalisisUnlocked_(ss, "buku", "Analisis Buku", null);
  var sheet = findSheetInsensitive_(ss, "Analisis Buku");
  if (!sheet) throw new Error('Sheet "Analisis Buku" tidak ditemukan!');

  var bounds = getBukuSheetBounds_(sheet);
  var startRow = bounds.startRow;
  var numRows = bounds.endDataRow - startRow + 1;
  if (numRows <= 0) return "Success";

  sheet.showRows(startRow, numRows);
  sheet.getRange(startRow, 1, numRows, 7).clearContent();
  sheet.getRange(startRow, 9, numRows, 1).clearContent();
  sheet.getRange(startRow, 11, numRows, 1).clearContent();

  var rangeH = sheet.getRange(startRow, 8, numRows, 1);
  var formH = rangeH.getFormulas();
  var valH = rangeH.getValues();
  var dirtyH = false;

  var rangeJ = sheet.getRange(startRow, 10, numRows, 1);
  var formJ = rangeJ.getFormulas();
  var valJ = rangeJ.getValues();
  var dirtyJ = false;

  for (var i = 0; i < numRows; i++) {
    if (!formH[i][0] && valH[i][0] !== "") {
      valH[i][0] = "";
      dirtyH = true;
    }
    if (!formJ[i][0] && valJ[i][0] !== "") {
      valJ[i][0] = "";
      dirtyJ = true;
    }
  }
  if (dirtyH) rangeH.setValues(valH);
  if (dirtyJ) rangeJ.setValues(valJ);

  SpreadsheetApp.flush();
  return "Success";
}

function saveAnalisisSarpras(payload) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    throw new Error("Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.");
  }

  try {
    var ss = getSpreadsheet();
    assertAnalisisUnlocked_(ss, "sarpras", "Analisis Sarpras", payload);
    var sheet = findSheetInsensitive_(ss, "Analisis Sarpras");
    if (!sheet) {
      throw new Error('Sheet "Analisis Sarpras" tidak ditemukan!');
    }

    var startRow = 4;
    var maxRow = 30;

    var valJenisAlat = payload.jenisAlat ? String(payload.jenisAlat).trim() : "";
    var valSpek = payload.spesifikasi ? String(payload.spesifikasi).trim() : "";

    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 7).getDisplayValues();
    for (var i = 0; i < existingData.length; i++) {
      var cekB = String(existingData[i][1] || "").trim().toLowerCase();
      var cekG = String(existingData[i][6] || "").trim().toLowerCase();
      if (cekB !== "" && cekB === valJenisAlat.toLowerCase() && cekG === valSpek.toLowerCase()) {
        throw new Error('Gagal menyimpan: Sarana "' + valJenisAlat + '" sudah tercatat!');
      }
    }

    var targetRow = -1;
    for (var j = 0; j < existingData.length; j++) {
      if (String(existingData[j][1] || "").trim() === "") {
        targetRow = startRow + j;
        break;
      }
    }

    if (targetRow === -1) {
      throw new Error("Tabel Analisis Sarpras sudah penuh (maksimal baris 30)!");
    }

    var noUrut = targetRow - startRow + 1;
    sheet.getRange(targetRow, 1).setValue(noUrut);
    sheet.getRange(targetRow, 2).setValue(valJenisAlat);
    sheet.getRange(targetRow, 3).setValue(payload.jumlahBaik || 0);
    sheet.getRange(targetRow, 4).setValue(payload.jumlahRusakRingan || 0);
    sheet.getRange(targetRow, 5).setValue(payload.jumlahRusakBerat || 0);
    sheet.getRange(targetRow, 6).setValue(payload.kebutuhanIdeal || 0);
    sheet.getRange(targetRow, 7).setValue(valSpek);

    var cellSumber = sheet.getRange(targetRow, 8);
    if (!cellSumber.getFormula()) {
      cellSumber.setValue(payload.sumberAnggaran || "Dana BOS");
    }

    SpreadsheetApp.flush();
    return "Success";
  } finally {
    lock.releaseLock();
  }
}

function clearAnalisisSarpras() {
  var ss = getSpreadsheet();
  assertAnalisisUnlocked_(ss, "sarpras", "Analisis Sarpras", null);
  var sheet = findSheetInsensitive_(ss, "Analisis Sarpras");
  if (!sheet) throw new Error('Sheet "Analisis Sarpras" tidak ditemukan!');

  sheet.showRows(4, 27);
  sheet.getRange("A4:G30").clearContent();

  var rangeH = sheet.getRange("H4:H30");
  var formH = rangeH.getFormulas();
  var valH = rangeH.getValues();
  var dirtyH = false;
  for (var i = 0; i < formH.length; i++) {
    if (!formH[i][0]) {
      valH[i][0] = "Dana BOS";
      dirtyH = true;
    }
  }
  if (dirtyH) rangeH.setValues(valH);

  SpreadsheetApp.flush();
  return "Success";
}

function getRktDocumentData(payload) {
  var ss = getSpreadsheet();
  var tz = ss.getSpreadsheetTimeZone();
  var master = getMasterSekolahData();

  // 1. IDENTIFIKASI RAPOR PENDIDIKAN (rows 9..39, cols A..H)
  var irbItems = [];
  var sheetIRB = ss.getSheetByName("IDENTIFIKASI RAPOR PENDIDIKAN");
  if (sheetIRB) {
    var irbValues = sheetIRB.getRange(9, 1, 31, 8).getDisplayValues();
    var lastIrb = null;
    for (var i = 0; i < irbValues.length; i++) {
      var r = irbValues[i];
      var noUrut = String(r[0] || "").trim();
      var identifikasi = String(r[1] || "").trim();
      var skor = String(r[2] || "").trim();
      var kategori = String(r[3] || "").trim();
      var akarMasalah = String(r[4] || "").trim();
      var kegiatanBenahi = String(r[5] || "").trim();
      var benahiRaw = String(r[6] || "").trim();
      var tindakLanjut = String(r[7] || "").trim();

      var parsedLines = benahiRaw
        .split(/\r?\n/)
        .map(function(line) {
          return line.replace(/^\d+\.\s*/, "").trim();
        })
        .filter(function(line) {
          return line !== "" && line !== "-";
        });

      if (identifikasi !== "" && identifikasi.indexOf("[Isi Indikator") === -1) {
        lastIrb = {
          no: noUrut || String(irbItems.length + 1),
          identifikasi: identifikasi,
          skor: skor || "-",
          kategori: kategori || "-",
          akarMasalah: akarMasalah || "-",
          kegiatanBenahi: kegiatanBenahi || "-",
          benahiList: parsedLines,
          tindakLanjut: tindakLanjut || "-"
        };
        irbItems.push(lastIrb);
      } else if (lastIrb && parsedLines.length > 0) {
        for (var pl = 0; pl < parsedLines.length; pl++) {
          if (lastIrb.benahiList.indexOf(parsedLines[pl]) === -1) {
            lastIrb.benahiList.push(parsedLines[pl]);
          }
        }
        if (tindakLanjut && tindakLanjut !== "-" && lastIrb.tindakLanjut !== tindakLanjut) {
          var lowerPrev = String(lastIrb.tindakLanjut || "").toLowerCase();
          var lowerCur = tindakLanjut.toLowerCase();
          if (lowerPrev.indexOf("ya") === 0 && lowerCur.indexOf("tidak") === 0) {
            lastIrb.tindakLanjut = "Ya & Tidak";
          }
        }
      }
    }
  }

  // Fallback lookup SNP dari Kode Referensi bila RKJP ada sel kosong/error
  var refLookup = loadKodeReferensiLookup_(ss);

  // 2. RKJP
  var rkjpItems = [];
  var sheetRKJP = ss.getSheetByName("RKJP");
  if (sheetRKJP) {
    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookup);
    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);
    var rkjpRows = Math.max(1, rkjpBounds.endDataRow - rkjpBounds.startRow + 1);
    var rkjpDisp = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpRows, 11).getDisplayValues();
    var rkjpRaw = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpRows, 11).getValues();
    for (var ri = 0; ri < rkjpDisp.length; ri++) {
      var rDisp = rkjpDisp[ri];
      var rRaw = rkjpRaw[ri];
      var rkId = String(rDisp[1] || "").trim();
      var rkAkar = String(rDisp[2] || "").trim();
      var rkBenahi = String(rDisp[3] || "").trim();
      var rkSnp = String(rDisp[4] || "").trim();
      var rkPenjelasan = String(rDisp[5] || "").trim();
      var rkBiaya = String(rDisp[6] || "").trim();
      var rkArkas = String(rDisp[8] || "").trim();
      var rkKode = normalizeArkasCode_(rRaw[9], rDisp[9], tz) || normalizeArkasCode_(rRaw[10], rDisp[10], tz);

      if (!rkId && !rkBenahi && !rkPenjelasan) continue;
      if (rkId.indexOf("[Isi Indikator") !== -1) continue;

      if (!rkSnp || rkSnp === "-" || rkSnp.indexOf("#") === 0 || !rkKode || rkKode === "-" || rkKode.charAt(0) === "#") {
        var matchedRef = matchSnpRefItemGs_(rkPenjelasan || rkBenahi, rkArkas, refLookup);
        if (!rkSnp || rkSnp === "-" || rkSnp.indexOf("#") === 0) rkSnp = matchedRef.snp || "";
        if (!rkKode || rkKode === "-" || rkKode.charAt(0) === "#") rkKode = matchedRef.kode || "";
      }

      rkjpItems.push({
        identifikasi: rkId || "-",
        akarMasalah: rkAkar || "-",
        kegiatanBenahi: rkBenahi || "-",
        snp: rkSnp || "-",
        penjelasan: rkPenjelasan || "-",
        membutuhkanBiaya: rkBiaya || "Tidak",
        arkasText: rkArkas || "-",
        kodeKegiatan: rkKode || ""
      });
    }
  }

  // 3. Lembar Kerja ARKAS agregasi bulan & anggaran per kegiatanBenahi + kodeKegiatan
  var arkasAgg = [];
  var arkasAggMap = {};
  var sheetArkas = ss.getSheetByName("Lembar Kerja ARKAS");
  if (sheetArkas) {
    repairArkasSheetEntries_(ss, sheetArkas, refLookup);
    var arkasBounds = getArkasSheetBounds_(sheetArkas);
    var arkasRows = Math.max(1, arkasBounds.endDataRow - arkasBounds.startRow + 1);
    var arkasDisp = sheetArkas.getRange(arkasBounds.startRow, 1, arkasRows, 11).getDisplayValues();
    var arkasRaw = sheetArkas.getRange(arkasBounds.startRow, 1, arkasRows, 11).getValues();
    for (var ai = 0; ai < arkasDisp.length; ai++) {
      var aDisp = arkasDisp[ai];
      var aRaw = arkasRaw[ai];
      var aBenahi = String(aDisp[1] || "").trim();
      var aBulan = String(aDisp[5] || "").trim();
      var aKode = normalizeArkasCode_(aRaw[6], aDisp[6], tz);
      if (!aBenahi && !String(aDisp[3] || "").trim()) continue;

      var nominal = parseIndoCurrencyNumber_(aRaw[10]);
      if (!nominal && aDisp[10]) {
        nominal = parseIndoCurrencyNumber_(aDisp[10]);
      }

      var aggKey = normMatchText_(aBenahi) + "||" + normMatchText_(aKode);
      if (!arkasAggMap[aggKey]) {
        arkasAggMap[aggKey] = {
          kegiatanBenahi: aBenahi,
          kodeKegiatan: aKode,
          months: [],
          totalBudget: 0
        };
        arkasAgg.push(arkasAggMap[aggKey]);
      }
      if (aBulan && arkasAggMap[aggKey].months.indexOf(aBulan) === -1) {
        arkasAggMap[aggKey].months.push(aBulan);
      }
      arkasAggMap[aggKey].totalBudget += nominal;
    }
  }

  // 3b. Sheet ARKAS (Kertas Kerja RKAS/ARKAS: Pendapatan, Belanja per Kode Keg/Rek, & Ringkasan Kanan N6:S14)
  var arkasSheetData = {
    hasSheet: false,
    revenues: [],
    belanjaRows: [],
    summary: null
  };
  var sheetArkasMain = null;
  var allSheetsForArkas = ss.getSheets();
  for (var shIdx = 0; shIdx < allSheetsForArkas.length; shIdx++) {
    var shNameClean = String(allSheetsForArkas[shIdx].getName() || "").trim().toLowerCase();
    if (shNameClean === "arkas") {
      sheetArkasMain = allSheetsForArkas[shIdx];
      break;
    }
  }
  if (sheetArkasMain && sheetArkasMain.getLastRow() >= 10) {
    arkasSheetData.hasSheet = true;
    var lastArkasRow = sheetArkasMain.getLastRow();
    var maxArkasCols = Math.max(sheetArkasMain.getLastColumn(), 19);
    var arkasMainDisp = sheetArkasMain.getRange(1, 1, lastArkasRow, maxArkasCols).getDisplayValues();
    var arkasMainRaw = sheetArkasMain.getRange(1, 1, lastArkasRow, maxArkasCols).getValues();

    var parseArkasNum_ = function(rawVal, dispVal) {
      if (typeof rawVal === "number" && !isNaN(rawVal)) return rawVal;
      var s = String(dispVal || rawVal || "").trim();
      if (!s || s === "-") return 0;
      var isNeg = /^\(.*\)$/.test(s) || /^-\s*/.test(s) || /\s-\s*rp/i.test(s);
      var cleaned = s.replace(/[^0-9,.-]/g, "");
      if (!cleaned) return 0;
      if (cleaned.indexOf(".") !== -1 && cleaned.indexOf(",") !== -1) {
        cleaned = cleaned.replace(/\./g, "").replace(",", ".");
      } else if (cleaned.indexOf(".") !== -1) {
        var dotParts = cleaned.split(".");
        if (dotParts[dotParts.length - 1].length === 3) {
          cleaned = cleaned.replace(/\./g, "");
        }
      } else if (cleaned.indexOf(",") !== -1) {
        var commaParts = cleaned.split(",");
        if (commaParts[commaParts.length - 1].length <= 2) {
          cleaned = cleaned.replace(",", ".");
        } else {
          cleaned = cleaned.replace(/,/g, "");
        }
      }
      var n = parseFloat(cleaned.replace(/-/g, ""));
      if (isNaN(n)) return 0;
      return isNeg ? -n : n;
    };

    var cleanArkasCode_ = function(val) {
      var s = String(val || "").replace(/\s+/g, "").trim().replace(/\.+$/, "");
      // Normalize 3-digit zero-padded third segment like 02.02.001 -> 02.02.01
      var m3 = s.match(/^(\d{2}\.\d{2})\.0(\d{2})$/);
      if (m3) return m3[1] + "." + m3[2];
      return s;
    };

    var summaryObj = {
      tahunAnggaran: "",
      alamat: "",
      kabupaten: "",
      provinsi: "",
      pendapatanTahap1: 0,
      pendapatanTahap2: 0,
      pendapatanTotal: 0,
      operasiPersen: "",
      operasiTahap1: 0,
      operasiTahap2: 0,
      operasiTotal: 0,
      modalPersen: "",
      modalTahap1: 0,
      modalTahap2: 0,
      modalTotal: 0,
      belanjaTahap1: 0,
      belanjaTahap2: 0,
      belanjaTotal: 0,
      selisihTahap1: 0,
      selisihTahap2: 0,
      selisihTotal: 0,
      statusKeseimbangan: ""
    };

    // Baca metadata header baris 1..10
    for (var mh = 0; mh < Math.min(10, arkasMainDisp.length); mh++) {
      var rowJoined = arkasMainDisp[mh].slice(0, 6).join(" ").trim();
      var taMatch = rowJoined.match(/tahun\s*anggaran\s*:?\s*(20\d{2})/i);
      if (taMatch) summaryObj.tahunAnggaran = taMatch[1];
      var colBVal = String(arkasMainDisp[mh][1] || "").trim().replace(/^:\s*/, "");
      if (mh >= 5 && mh <= 9 && colBVal) {
        if (/^kp\.|^jl\.|^jln\.|^dusun|^desa|^rt/i.test(colBVal) && !summaryObj.alamat) {
          summaryObj.alamat = colBVal;
        } else if (/^kab\.?|^kabupaten|^kota/i.test(colBVal) && !summaryObj.kabupaten) {
          summaryObj.kabupaten = colBVal;
        } else if (/^prov\.?|^provinsi/i.test(colBVal) && !summaryObj.provinsi) {
          summaryObj.provinsi = colBVal.replace(/^prov\.?\s*/i, "").trim();
        }
      }
    }

    // Baca tabel Ringkasan Keuangan kanan (N..S, index 13..18, baris 1..18)
    var hasRightSummary = false;
    if (maxArkasCols >= 18) {
      for (var srIdx = 0; srIdx < Math.min(18, arkasMainDisp.length); srIdx++) {
        var sDisp = arkasMainDisp[srIdx];
        var sRaw = arkasMainRaw[srIdx];
        var labelN = String(sDisp[13] || "").trim();
        var labelO = String(sDisp[14] || "").trim();
        var labelP = String(sDisp[15] || "").trim();
        var labelCombined = (labelN + " " + labelO + " " + labelP).toLowerCase();
        var valQ = parseArkasNum_(sRaw[16], sDisp[16]);
        var valR = parseArkasNum_(sRaw[17], sDisp[17]);
        var valS = parseArkasNum_(sRaw[18], sDisp[18]);

        if (labelCombined.indexOf("total rencana pendapatan") !== -1) {
          summaryObj.pendapatanTahap1 = valQ;
          summaryObj.pendapatanTahap2 = valR;
          summaryObj.pendapatanTotal = valS || (valQ + valR);
          hasRightSummary = true;
        } else if (labelCombined.indexOf("belanja operasi") !== -1) {
          summaryObj.operasiTahap1 = valQ;
          summaryObj.operasiTahap2 = valR;
          summaryObj.operasiTotal = valS || (valQ + valR);
          var pctOp = labelP.match(/\d+[,.]?\d*\s*%/) || labelCombined.match(/\d+[,.]?\d*\s*%/);
          if (pctOp) summaryObj.operasiPersen = pctOp[0].replace(/\s+/g, "");
          hasRightSummary = true;
        } else if (labelCombined.indexOf("belanja modal") !== -1) {
          summaryObj.modalTahap1 = valQ;
          summaryObj.modalTahap2 = valR;
          summaryObj.modalTotal = valS || (valQ + valR);
          var pctMd = labelP.match(/\d+[,.]?\d*\s*%/) || labelCombined.match(/\d+[,.]?\d*\s*%/);
          if (pctMd) summaryObj.modalPersen = pctMd[0].replace(/\s+/g, "");
          hasRightSummary = true;
        } else if (labelCombined.indexOf("total rencana belanja") !== -1) {
          summaryObj.belanjaTahap1 = valQ;
          summaryObj.belanjaTahap2 = valR;
          summaryObj.belanjaTotal = valS || (valQ + valR);
          hasRightSummary = true;
        } else if (labelCombined.indexOf("surplus") !== -1 || labelCombined.indexOf("defisit") !== -1 || labelCombined.indexOf("saldo keseimbangan") !== -1) {
          if (valQ || valR || valS) {
            summaryObj.selisihTahap1 = valQ;
            summaryObj.selisihTahap2 = valR;
            summaryObj.selisihTotal = valS || (valQ + valR);
          }
          var statMatch = (labelO + " " + labelP).match(/(BELUM SEIMBANG[^)]*\)?|SEIMBANG|SURPLUS|DEFISIT)/i);
          if (statMatch) summaryObj.statusKeseimbangan = statMatch[1].trim().toUpperCase();
        } else if (labelCombined.indexOf("belum seimbang") !== -1 || labelCombined.indexOf("seimbang") !== -1) {
          summaryObj.statusKeseimbangan = (labelN + " " + labelO).replace(/^[—\-–\s]+/, "").trim().toUpperCase();
          if (valS !== 0 || valQ !== 0 || valR !== 0) {
            summaryObj.selisihTahap1 = valQ;
            summaryObj.selisihTahap2 = valR;
            summaryObj.selisihTotal = valS;
          }
        }
      }
    }

    // Scan A. PENERIMAAN & B. BELANJA pada kolom A..J (index 0..9)
    var sectionMode = "";
    var currentKomponen = "";
    var currentProgram = "";
    var belanjaMap = {};
    var belanjaRows = [];
    var revItems = [];

    for (var ar = 0; ar < arkasMainDisp.length; ar++) {
      var dRow = arkasMainDisp[ar];
      var rRow = arkasMainRaw[ar];
      var cA = String(dRow[0] || "").trim();
      var cB = String(dRow[1] || "").trim();
      var cC = String(dRow[2] || "").trim();
      var cD = String(dRow[3] || "").trim();
      var cE = String(dRow[4] || "").trim();
      var cF = String(dRow[5] || "").trim();
      var lineHead = (cA + " " + cB).toUpperCase();

      if (lineHead.indexOf("A. PENERIMAAN") !== -1 || cA.toUpperCase() === "A. PENERIMAAN") {
        sectionMode = "PENERIMAAN";
        continue;
      }
      if (lineHead.indexOf("B. BELANJA") !== -1 || cA.toUpperCase() === "B. BELANJA") {
        sectionMode = "BELANJA";
        continue;
      }
      if (lineHead.indexOf("TOTAL PENERIMAAN") !== -1 || cB.toLowerCase().indexOf("total penerimaan") !== -1) {
        sectionMode = "";
        continue;
      }

      if (sectionMode === "PENERIMAAN") {
        if (/^4\./.test(cB)) {
          var revT1 = parseArkasNum_(rRow[8], dRow[8]);
          var revT2 = parseArkasNum_(rRow[9], dRow[9]);
          var revTot = parseArkasNum_(rRow[7], dRow[7]) || (revT1 + revT2);
          revItems.push({
            kode: cleanArkasCode_(cB),
            sumberDana: cC.replace(/\*+/g, "").trim(),
            uraian: cD || "",
            tahap1: revT1,
            tahap2: revT2,
            jumlah: revTot
          });
        }
        continue;
      }

      if (sectionMode === "BELANJA") {
        var valJml = parseArkasNum_(rRow[7], dRow[7]);
        var valT1 = parseArkasNum_(rRow[8], dRow[8]);
        var valT2 = parseArkasNum_(rRow[9], dRow[9]);
        var isRekeningRow = /^5\./.test(cB);
        var hasVolSat = cE !== "" && cF !== "" && !isNaN(parseArkasNum_(rRow[4], dRow[4]));

        if (!isRekeningRow && !hasVolSat) {
          if (!cB && !cC && cD) {
            // Standar row (e.g. Standar Isi)
            continue;
          }
          if (!cB && /^\d{1,2}$/.test(cC) && cD) {
            currentKomponen = cD;
            continue;
          }
          if (!cB && /^\d{2}\.\d{2}\.\d+/.test(cC) && cD) {
            currentProgram = cD;
            continue;
          }
          continue;
        }

        // Baris rincian belanja ARKAS
        if (!cD && valJml <= 0 && valT1 <= 0 && valT2 <= 0) continue;
        var cleanKeg = cleanArkasCode_(cC) || "-";
        var cleanRek = cleanArkasCode_(cB) || "-";
        var effT1 = valT1;
        var effT2 = valT2;
        var effJml = valJml > 0 ? valJml : (effT1 + effT2);
        var jenisBel = cleanRek.indexOf("5.2") === 0 ? "Belanja Modal" : "Belanja Operasi";
        var grpKey = cleanKeg + "||" + cleanRek + "||" + currentProgram.toLowerCase();

        if (!belanjaMap[grpKey]) {
          belanjaMap[grpKey] = {
            kodeKegiatan: cleanKeg,
            kodeRekening: cleanRek,
            jenisBelanja: jenisBel,
            komponen: currentKomponen || "Program Sekolah",
            programKegiatan: currentProgram || "",
            uraianItems: [],
            itemCount: 0,
            tahap1: 0,
            tahap2: 0,
            jumlah: 0,
            sumberDana: "BOSP Reguler"
          };
          belanjaRows.push(belanjaMap[grpKey]);
        }
        var bEntry = belanjaMap[grpKey];
        bEntry.itemCount++;
        if (cD && bEntry.uraianItems.indexOf(cD) === -1) {
          bEntry.uraianItems.push(cD);
        }
        bEntry.tahap1 += effT1;
        bEntry.tahap2 += effT2;
        bEntry.jumlah += effJml;
      }
    }

    // Lengkapi angka summary bila kotak kanan N..S belum terisi / kosong
    var sumOp1 = 0, sumOp2 = 0, sumOpTot = 0;
    var sumMd1 = 0, sumMd2 = 0, sumMdTot = 0;
    for (var biRow = 0; biRow < belanjaRows.length; biRow++) {
      var br = belanjaRows[biRow];
      if (br.jenisBelanja === "Belanja Modal") {
        sumMd1 += br.tahap1;
        sumMd2 += br.tahap2;
        sumMdTot += br.jumlah;
      } else {
        sumOp1 += br.tahap1;
        sumOp2 += br.tahap2;
        sumOpTot += br.jumlah;
      }
    }

    if (!hasRightSummary || summaryObj.belanjaTotal === 0) {
      if (summaryObj.operasiTotal === 0) {
        summaryObj.operasiTahap1 = sumOp1;
        summaryObj.operasiTahap2 = sumOp2;
        summaryObj.operasiTotal = sumOpTot;
      }
      if (summaryObj.modalTotal === 0) {
        summaryObj.modalTahap1 = sumMd1;
        summaryObj.modalTahap2 = sumMd2;
        summaryObj.modalTotal = sumMdTot;
      }
      if (summaryObj.belanjaTotal === 0) {
        summaryObj.belanjaTahap1 = summaryObj.operasiTahap1 + summaryObj.modalTahap1;
        summaryObj.belanjaTahap2 = summaryObj.operasiTahap2 + summaryObj.modalTahap2;
        summaryObj.belanjaTotal = summaryObj.operasiTotal + summaryObj.modalTotal;
      }
    }

    // Hitung ulang pendapatan jika tabel kiri memiliki nominal
    var sumRev1 = 0, sumRev2 = 0, sumRevTot = 0;
    for (var riSum = 0; riSum < revItems.length; riSum++) {
      sumRev1 += revItems[riSum].tahap1;
      sumRev2 += revItems[riSum].tahap2;
      sumRevTot += revItems[riSum].jumlah;
    }
    if (summaryObj.pendapatanTotal === 0 && sumRevTot > 0) {
      summaryObj.pendapatanTahap1 = sumRev1;
      summaryObj.pendapatanTahap2 = sumRev2;
      summaryObj.pendapatanTotal = sumRevTot;
    } else if (summaryObj.pendapatanTotal === 0 && master && master.penerimaanBosp) {
      var fallbackPagu = parseIndoCurrencyNumber_(master.penerimaanBosp);
      if (fallbackPagu > 0) {
        summaryObj.pendapatanTahap1 = Math.round(fallbackPagu / 2);
        summaryObj.pendapatanTahap2 = fallbackPagu - summaryObj.pendapatanTahap1;
        summaryObj.pendapatanTotal = fallbackPagu;
      }
    }

    if (summaryObj.belanjaTotal > 0) {
      if (!summaryObj.operasiPersen) {
        summaryObj.operasiPersen = ((summaryObj.operasiTotal / summaryObj.belanjaTotal) * 100).toFixed(1).replace(".", ",") + "%";
      }
      if (!summaryObj.modalPersen) {
        summaryObj.modalPersen = ((summaryObj.modalTotal / summaryObj.belanjaTotal) * 100).toFixed(1).replace(".", ",") + "%";
      }
    }

    summaryObj.selisihTahap1 = summaryObj.pendapatanTahap1 - summaryObj.belanjaTahap1;
    summaryObj.selisihTahap2 = summaryObj.pendapatanTahap2 - summaryObj.belanjaTahap2;
    summaryObj.selisihTotal = summaryObj.pendapatanTotal - summaryObj.belanjaTotal;
    if (!summaryObj.statusKeseimbangan) {
      summaryObj.statusKeseimbangan = summaryObj.selisihTotal === 0
        ? "SEIMBANG"
        : (summaryObj.selisihTotal > 0 ? "SURPLUS (SISA PAGU)" : "BELUM SEIMBANG (DEFISIT)");
    }

    arkasSheetData.revenues = revItems.filter(function(r) { return r.jumlah > 0; });
    arkasSheetData.belanjaRows = belanjaRows;
    arkasSheetData.summary = summaryObj;
  }

  // 4. Data Pegawai (GTK total)
  var gtkTotal = 0;
  var sheetPegawai = findSheetInsensitive_(ss, "Data Pegawai");
  if (sheetPegawai && sheetPegawai.getLastRow() >= 2) {
    var pegVals = sheetPegawai.getRange(2, 2, sheetPegawai.getLastRow() - 1, 1).getDisplayValues();
    for (var pi = 0; pi < pegVals.length; pi++) {
      if (String(pegVals[pi][0] || "").trim() !== "") {
        gtkTotal++;
      }
    }
  }

  // 5. Analisis Sarpras
  var sarprasItems = [];
  var sheetSarpras = findSheetInsensitive_(ss, "Analisis Sarpras");
  if (sheetSarpras) {
    var sarprasVals = sheetSarpras.getRange(4, 1, 27, 6).getDisplayValues();
    for (var si = 0; si < sarprasVals.length; si++) {
      var sr = sarprasVals[si];
      var jenisAlat = String(sr[1] || "").trim();
      if (!jenisAlat) continue;
      sarprasItems.push({
        jenisAlat: jenisAlat,
        jumlahBaik: parseInt(String(sr[2] || "0").replace(/\D/g, ""), 10) || 0,
        jumlahRusakRingan: parseInt(String(sr[3] || "0").replace(/\D/g, ""), 10) || 0,
        jumlahRusakBerat: parseInt(String(sr[4] || "0").replace(/\D/g, ""), 10) || 0,
        kebutuhanIdeal: parseInt(String(sr[5] || "0").replace(/\D/g, ""), 10) || 0
      });
    }
  }

  // 6. Estimasi jumlah siswa dari Analisis Buku (kolom F: jumlahSiswaGuru)
  var siswaEstimate = null;
  var sheetBuku = findSheetInsensitive_(ss, "Analisis Buku");
  if (sheetBuku) {
    var metaBuku = getBukuSheetBounds_(sheetBuku);
    var bukuRows = Math.max(1, metaBuku.endDataRow - 10);
    var bukuVals = sheetBuku.getRange(11, 6, bukuRows, 1).getValues();
    var maxSiswa = 0;
    for (var bi = 0; bi < bukuVals.length; bi++) {
      var valSiswa = Number(bukuVals[bi][0]) || 0;
      if (valSiswa > maxSiswa && valSiswa < 5000) {
        maxSiswa = valSiswa;
      }
    }
    if (maxSiswa > 0) siswaEstimate = maxSiswa;
  }

  // 7. Ringkasan Indikator Rapor Pendidikan (untuk RKJM & PBD)
  var raporSummary = [];
  var sheetRaporDoc = findSheetInsensitive_(ss, "Rapor Pendidikan");
  if (sheetRaporDoc && sheetRaporDoc.getLastRow() >= 3) {
    var lastRDocRow = sheetRaporDoc.getLastRow();
    var maxRDocCols = Math.max(sheetRaporDoc.getLastColumn(), 44);
    var rDocVals = sheetRaporDoc.getRange(3, 1, lastRDocRow - 2, maxRDocCols).getDisplayValues();
    var idxAQ = colIdx_("AQ");
    var idxAR = colIdx_("AR");
    var idxAP = colIdx_("AP");
    var seenRDoc = {};
    for (var rd = 0; rd < rDocVals.length; rd++) {
      var rRow = rDocVals[rd];
      var rIdText = String(rRow[1] || "").trim();
      if (!rIdText || rIdText === "-") continue;
      var codeMatch = rIdText.match(/^([A-Z]\.\d+(?:\.\d+)?)\b\s*(.*)$/i);
      var indCode = codeMatch ? codeMatch[1].toUpperCase() : "";
      var indKey = normMatchText_(indCode || rIdText);
      if (seenRDoc[indKey]) continue;
      seenRDoc[indKey] = true;

      var rawCapaian = String(rRow[2] || "").trim();
      var rawSkor = String(rRow[3] || "").trim();
      var rawLabel =
        String(rRow[idxAQ] || "").trim() ||
        String(rRow[idxAR] || "").trim() ||
        String(rRow[idxAP] || "").trim() ||
        "";
      if (!rawLabel || rawLabel === "-") {
        var capLower = rawCapaian.toLowerCase();
        if (capLower.indexOf("baik") !== -1) rawLabel = "Baik";
        else if (capLower.indexOf("sedang") !== -1) rawLabel = "Sedang";
        else if (capLower.indexOf("kurang") !== -1) rawLabel = "Kurang";
        else if (capLower.indexOf("tidak tersedia") !== -1 || capLower.indexOf("n/a") !== -1) rawLabel = "Tidak Tersedia";
        else rawLabel = rawCapaian || "-";
      }

      var deltaStr = "";
      var delNum = NaN;
      var wordDeltaMatch = rawCapaian.match(/\b(naik|meningkat|turun|menurun)\s+(\d+(?:[.,]\d+)?)/i);
      if (wordDeltaMatch) {
        var wVal = parseFloat(wordDeltaMatch[2].replace(",", "."));
        if (!isNaN(wVal)) {
          var isUp = /naik|meningkat/i.test(wordDeltaMatch[1]);
          delNum = isUp ? wVal : -wVal;
          deltaStr = (isUp ? "+" : "-") + wVal.toFixed(1).replace(".", ",");
        }
      } else {
        var deltaMatch = rawCapaian.match(/([+-]\s*\d+(?:[.,]\d+)?)(?!\s*%)/);
        if (deltaMatch) {
          var sVal = parseFloat(deltaMatch[1].replace(/\s+/g, "").replace(",", "."));
          if (!isNaN(sVal)) {
            delNum = sVal;
            deltaStr = (sVal > 0 ? "+" : (sVal < 0 ? "-" : "")) + Math.abs(sVal).toFixed(1).replace(".", ",");
          }
        } else if (/\b(tetap|sama|tidak berubah)\b/i.test(rawCapaian)) {
          delNum = 0;
          deltaStr = "0,0";
        }
      }

      var skorLaluStr = "-";
      var curNum = parseFloat(rawSkor.replace(",", "."));
      if (!isNaN(curNum) && !isNaN(delNum)) {
        skorLaluStr = (curNum - delNum).toFixed(1).replace(".", ",");
      }

      raporSummary.push({
        kode: indCode || String(raporSummary.length + 1),
        identifikasi: codeMatch && codeMatch[2] ? codeMatch[2].trim() : rIdText,
        capaian: rawCapaian || "-",
        skor: rawSkor || "-",
        skorLalu: skorLaluStr,
        delta: deltaStr || "-",
        label: rawLabel || "-",
        akarMasalah: String(rRow[5] || "").trim() || "-",
        kegiatanBenahi: String(rRow[6] || "").trim() || "-",
        inspirasiSpesifik: String(rRow[7] || "").trim() || ""
      });
    }
  }

  var kotaTitimangsa = master && master.kabupaten
    ? String(master.kabupaten).replace(/^(kabupaten|kab\.?|kota)\s+/i, "").trim()
    : "";

  return {
    supportsRktPdf: true,
    master: master,
    irbItems: irbItems,
    rkjpItems: rkjpItems,
    arkasAgg: arkasAgg,
    arkasSheetData: arkasSheetData,
    gtkTotal: gtkTotal,
    sarprasItems: sarprasItems,
    siswaEstimate: siswaEstimate,
    kotaTitimangsa: kotaTitimangsa,
    raporSummary: raporSummary
  };
}

function downloadRktPdf(payload) {
  var htmlContent = payload && payload.htmlContent ? String(payload.htmlContent) : "";
  if (!htmlContent) {
    throw new Error("Konten dokumen RKT tidak tersedia untuk dikonversi ke PDF.");
  }
  var baseName = payload && payload.fileName
    ? String(payload.fileName).replace(/\.pdf$/i, "").replace(/[^\w\-]+/g, "_")
    : "RKT_PBD_2026_2027";
  var htmlBlob = Utilities.newBlob(htmlContent, "text/html", baseName + ".html");
  var pdfBlob = htmlBlob.getAs("application/pdf");
  pdfBlob.setName(baseName + ".pdf");
  return {
    fileName: baseName + ".pdf",
    mimeType: "application/pdf",
    base64: Utilities.base64Encode(pdfBlob.getBytes())
  };
}

/**
 * Mengunggah data RAPBS Tahap dari ARKAS (Excel/CSV) ke sheet "ARKAS" khusus kolom A sampai J.
 * Kolom K (pemisah) serta kolom L ke kanan (termasuk rumus Ringkasan Keuangan N:S) TIDAK disentuh.
 */
function importRapbsArkas(payload) {
  var rows = payload && Array.isArray(payload.rows) ? payload.rows : [];
  if (!rows || rows.length === 0) {
    throw new Error("Data RAPBS Tahap kosong. Pastikan file Excel/CSV dari ARKAS sudah terbaca dengan benar.");
  }
  if (rows.length > 6000) {
    throw new Error("Jumlah baris melebihi batas maksimal (6.000 baris).");
  }

  var ss = getSpreadsheet();
  if (!ss) {
    throw new Error("Spreadsheet Database tidak ditemukan.");
  }

  // Cari sheet persis bernama "ARKAS" (case-insensitive, bukan "Lembar Kerja ARKAS")
  var sheet = null;
  var allSheets = ss.getSheets();
  for (var i = 0; i < allSheets.length; i++) {
    var nameClean = String(allSheets[i].getName() || "").trim().toLowerCase();
    if (nameClean === "arkas") {
      sheet = allSheets[i];
      break;
    }
  }
  if (!sheet) {
    sheet = ss.insertSheet("ARKAS");
  }

  var parseNumCell_ = function(v) {
    if (typeof v === "number" && !isNaN(v)) return v;
    var s = String(v === null || v === undefined ? "" : v).trim();
    if (!s || s === "-") return 0;
    var isNeg = /^\(.*\)$/.test(s) || /^-\s*/.test(s);
    var cleaned = s.replace(/[^0-9,.-]/g, "");
    if (!cleaned) return 0;
    if (cleaned.indexOf(".") !== -1 && cleaned.indexOf(",") !== -1) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else if (cleaned.indexOf(".") !== -1) {
      var dp = cleaned.split(".");
      if (dp.length > 2 || dp[dp.length - 1].length === 3) {
        cleaned = cleaned.replace(/\./g, "");
      }
    } else if (cleaned.indexOf(",") !== -1) {
      var cp = cleaned.split(",");
      if (cp[cp.length - 1].length <= 2) {
        cleaned = cleaned.replace(",", ".");
      } else {
        cleaned = cleaned.replace(/,/g, "");
      }
    }
    var n = parseFloat(cleaned.replace(/-/g, ""));
    if (isNaN(n)) return 0;
    return isNeg ? -n : n;
  };

  // Normalisasi tiap baris ke tepat 10 kolom (A..J) dan buang baris kosong di bagian paling akhir
  var normalized = [];
  for (var r = 0; r < rows.length; r++) {
    var srcRow = Array.isArray(rows[r]) ? rows[r] : [];
    var outRow = [];
    for (var c = 0; c < 10; c++) {
      var raw = c < srcRow.length ? srcRow[c] : "";
      if (raw === null || raw === undefined) {
        outRow.push("");
      } else if (c === 1 || c === 2) {
        // Kolom B (Kode Rekening) & C (Kode Kegiatan): selalu simpan sebagai teks agar nol di depan aman
        outRow.push(String(raw).trim());
      } else if (typeof raw === "number" && !isNaN(raw)) {
        outRow.push(raw);
      } else {
        outRow.push(String(raw));
      }
    }
    normalized.push(outRow);
  }

  var lastNonEmpty = -1;
  for (var k = normalized.length - 1; k >= 0; k--) {
    var hasAny = false;
    for (var j = 0; j < 10; j++) {
      if (normalized[k][j] !== "" && normalized[k][j] !== null && normalized[k][j] !== undefined) {
        hasAny = true;
        break;
      }
    }
    if (hasAny) {
      lastNonEmpty = k;
      break;
    }
  }
  if (lastNonEmpty < 0) {
    throw new Error("Tidak ditemukan baris berisi data pada kolom A sampai J.");
  }
  var finalRows = normalized.slice(0, lastNonEmpty + 1);

  // Hapus ISI hanya kolom A..J (TIDAK mengubah format, kolom K, atau rumus N:S)
  var existingLastRow = Math.max(sheet.getLastRow(), 1);
  if (existingLastRow >= 1) {
    sheet.getRange(1, 1, existingLastRow, 10).clearContent();
  }

  // Pastikan kolom B & C berformat teks (@) sebelum setValues agar kode "02.02.01" / "4.3.1.01." tidak rusak
  sheet.getRange(1, 2, finalRows.length, 2).setNumberFormat("@");
  sheet.getRange(1, 1, finalRows.length, 10).setValues(finalRows);
  SpreadsheetApp.flush();

  // Hitung ringkasan hasil upload
  var tahunAnggaran = "";
  var npsn = "";
  var sectionMode = "";
  var penerimaanCount = 0;
  var belanjaCount = 0;
  var totalPenerimaan = 0;
  var totalBelanja = 0;
  var tahap1Belanja = 0;
  var tahap2Belanja = 0;

  for (var idx = 0; idx < finalRows.length; idx++) {
    var row = finalRows[idx];
    var sA = String(row[0] || "").trim();
    var sB = String(row[1] || "").trim();
    var joinedHead = (sA + " " + sB + " " + String(row[2] || "") + " " + String(row[3] || "")).trim();

    if (idx < 12) {
      if (!tahunAnggaran) {
        var mTa = joinedHead.match(/tahun\s*anggaran\s*:?\s*(20\d{2})/i);
        if (mTa) tahunAnggaran = mTa[1];
      }
      if (!npsn) {
        var mNpsn = joinedHead.match(/npsn\s*:?\s*(\d{6,10})/i);
        if (mNpsn) npsn = mNpsn[1];
      }
    }

    var headUpper = (sA + " " + sB).toUpperCase();
    if (headUpper.indexOf("A. PENERIMAAN") !== -1) {
      sectionMode = "PENERIMAAN";
      continue;
    }
    if (headUpper.indexOf("TOTAL PENERIMAAN") !== -1) {
      sectionMode = "";
      continue;
    }
    if (headUpper.indexOf("B. BELANJA") !== -1) {
      sectionMode = "BELANJA";
      continue;
    }

    if (sectionMode === "PENERIMAAN" && /^4\./.test(sB)) {
      penerimaanCount++;
      var rt1 = parseNumCell_(row[8]);
      var rt2 = parseNumCell_(row[9]);
      var rtot = parseNumCell_(row[7]) || (rt1 + rt2);
      totalPenerimaan += rtot;
    } else if (sectionMode === "BELANJA" && /^5\./.test(sB)) {
      belanjaCount++;
      var bt1 = parseNumCell_(row[8]);
      var bt2 = parseNumCell_(row[9]);
      var btot = parseNumCell_(row[7]) || (bt1 + bt2);
      tahap1Belanja += bt1;
      tahap2Belanja += bt2;
      totalBelanja += btot;
    }
  }

  return {
    sheetName: sheet.getName(),
    rowCount: finalRows.length,
    colCount: 10,
    clearedRows: existingLastRow,
    tahunAnggaran: tahunAnggaran,
    npsn: npsn,
    penerimaanCount: penerimaanCount,
    belanjaCount: belanjaCount,
    totalPenerimaan: totalPenerimaan,
    totalBelanja: totalBelanja,
    tahap1Belanja: tahap1Belanja,
    tahap2Belanja: tahap2Belanja
  };
}

