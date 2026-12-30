// PENTING: JANGAN HAPUS / MENIMPA isi file Code.gs Anda yang sudah ada!
// 1. Buka Google Sheets Anda -> menu Ekstensi (Extensions) -> Apps Script.
// 2. Scroll ke bagian PALING BAWAH file Code.gs Anda, lalu tempelkan doPost(e) & jsonResponse(obj) ini.
// 3. Ubah fungsi doGet() lama menjadi return jsonResponse(...) di bawah ini.
// 4. Klik Deploy -> Manage deployments -> Edit (ikon pensil) -> Version: New version -> Deploy
//    (Execute as: Me, Who has access: Anyone).

function doGet(e) {
  return jsonResponse({ success: true, message: "BOSMART Web App API aktif dan siap diakses Netlify." });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");
    var action = body.action || "";
    var data = null;

    if (action !== "ping" && typeof getDataFromSpreadsheet !== "function") {
      return jsonResponse({
        success: false,
        message: "Fungsi Code.gs tidak ditemukan! Tempel kode router ini di bagian paling bawah Code.gs milik Google Sheets Anda (jangan menimpa isi Code.gs lama atau membuat project Apps Script terpisah)."
      });
    }

    switch (action) {
      case "ping":
        return jsonResponse({ success: true, message: "Koneksi GAS Web App berhasil!" });
      case "verifikasiLoginSekolah":
        data = { valid: verifikasiLoginSekolah(body.username, body.password) };
        break;
      case "gantiPasswordSekolah":
        return jsonResponse(gantiPasswordSekolah(body.idSekolah || body.schoolId, body.passLama, body.passBaru));
      case "getDataFromSpreadsheet":
        data = getDataFromSpreadsheet();
        break;
      case "saveAllDataToSpreadsheet":
        return jsonResponse(saveAllDataToSpreadsheet(body.data || []));
      case "kosongkanBKU":
        return jsonResponse(kosongkanBKU());
      case "getSummaryCustomBKU":
        data = getSummaryCustomBKU();
        break;
      case "simpanRapbsKeSheets":
        return jsonResponse(simpanRapbsKeSheets(body.dataRapbs || []));
      case "simpanPtkKeSheets":
        return jsonResponse(simpanPtkKeSheets(body.dataPtk || []));
      case "getDaftarPtkFromSheets":
        data = getDaftarPtkFromSheets();
        break;
      case "getDatabaseToko":
        data = getDatabaseToko();
        break;
      case "simpanPengaturanToko":
        simpanPengaturanToko(body.dataForm || {});
        data = { saved: true };
        break;
      case "getMenuMakan":
        data = getMenuMakan();
        break;
      case "getDaftarMenuMakan":
        data = getDaftarMenuMakan();
        break;
      case "simpanMenuMakan":
        simpanMenuMakan(body.dataMenu || {});
        data = { saved: true };
        break;
      case "ambilIdentitasDariSheets":
        var idData = ambilIdentitasDariSheets(body.idSekolah || body.schoolId);
        var lockStatus = cekStatusKunciIdentitas(body.idSekolah || body.schoolId);
        idData.terkunci = lockStatus.terkunci;
        data = idData;
        break;
      case "simpanIdentitasKeSheets":
        return jsonResponse(simpanIdentitasKeSheets(body.dataSekolah || {}));
      case "getDataRegisterBulanan":
        data = getDataRegisterBulanan(body.idSekolah || body.schoolId, body.bulanPilihan);
        break;
      case "ambilUrlRekonsiliasi":
        return jsonResponse(ambilUrlRekonsiliasi());
      case "getRekonsiliasiFromSheets":
        data = getRekonsiliasiFromSheets(body.sheetUrl, body.sheetNames || body.sheetName);
        break;
      case "ambilUrlRekapPajak":
        return jsonResponse(ambilUrlRekapPajak());
      case "getRekapPajakFromSheets":
        data = getRekapPajakFromSheets(body.sheetUrl, body.sheetNames || body.sheetName);
        break;
      case "getDataEnrichmentFromSheets":
        data = getDataEnrichmentFromSheets(body.sheetNames || body.sheetName);
        break;
      case "ambilUrlKomponenPenggunaan":
        return jsonResponse(ambilUrlKomponenPenggunaan());
      default:
        return jsonResponse({ success: false, message: "Action tidak dikenali: " + action });
    }
    return jsonResponse({ success: true, data: data });
  } catch (err) {
    return jsonResponse({ success: false, message: err.toString() });
  }
}

function getRekapPajakFromSheets(sheetUrlOverride, sheetNameHint) {
  var activeSs = SpreadsheetApp.getActiveSpreadsheet();
  var targetSheet = null;
  var resolvedUrl = sheetUrlOverride ? String(sheetUrlOverride).trim() : "";

  var nameCandidates = ["Ohjdury4k51%?;", "0hjdury4k51%?;"];
  if (Array.isArray(sheetNameHint)) {
    for (var h = sheetNameHint.length - 1; h >= 0; h--) {
      var hn = String(sheetNameHint[h] || "").trim();
      if (hn && nameCandidates.indexOf(hn) === -1) nameCandidates.unshift(hn);
    }
  } else if (sheetNameHint && String(sheetNameHint).trim() !== "") {
    var singleHint = String(sheetNameHint).trim();
    if (nameCandidates.indexOf(singleHint) === -1) nameCandidates.unshift(singleHint);
  }

  var activeSheets = activeSs.getSheets();
  for (var n = 0; n < nameCandidates.length && !targetSheet; n++) {
    var wanted = nameCandidates[n].trim().toLowerCase();
    var exact = activeSs.getSheetByName(nameCandidates[n]);
    if (exact) {
      targetSheet = exact;
      break;
    }
    for (var idx = 0; idx < activeSheets.length; idx++) {
      if (activeSheets[idx].getName().trim().toLowerCase() === wanted) {
        targetSheet = activeSheets[idx];
        break;
      }
    }
  }

  if (!targetSheet) {
    for (var s = 0; s < activeSheets.length; s++) {
      var sh = activeSheets[s];
      var lastRow = Math.min(sh.getLastRow(), 3);
      var lastCol = Math.min(sh.getLastColumn(), 10);
      if (lastRow > 0 && lastCol > 0) {
        var topText = sh.getRange(1, 1, lastRow, lastCol).getDisplayValues()
          .map(function(row) { return row.join(" "); })
          .join(" ")
          .toUpperCase();
        if (topText.indexOf("REKAP PAJAK") !== -1) {
          targetSheet = sh;
          break;
        }
      }
    }
  }

  if (!targetSheet) {
    if (!resolvedUrl && typeof ambilUrlRekapPajak === "function") {
      var urlRes = ambilUrlRekapPajak();
      if (urlRes && urlRes.success && urlRes.url) {
        resolvedUrl = urlRes.url;
      }
    }
    if (resolvedUrl) {
      var idMatch = resolvedUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      var gidMatch = resolvedUrl.match(/[?&#]gid=(\d+)/);
      var targetSs = activeSs;
      if (idMatch && idMatch[1] !== activeSs.getId()) {
        try {
          targetSs = SpreadsheetApp.openByUrl(resolvedUrl);
        } catch (openErr) {
          Logger.log("Tidak dapat openByUrl rekap pajak: " + openErr.message);
        }
      }
      if (gidMatch && targetSs) {
        var targetGid = Number(gidMatch[1]);
        var allSheets = targetSs.getSheets();
        for (var i = 0; i < allSheets.length; i++) {
          if (allSheets[i].getSheetId() === targetGid) {
            targetSheet = allSheets[i];
            break;
          }
        }
      }
    }
  }

  if (!targetSheet) {
    return { sheetName: "", sheetUrl: resolvedUrl || activeSs.getUrl(), matrix: [] };
  }

  var lr = targetSheet.getLastRow();
  var lc = Math.max(targetSheet.getLastColumn(), 10);
  var matrix = lr > 0 ? targetSheet.getRange(1, 1, lr, lc).getDisplayValues() : [];
  return {
    sheetName: targetSheet.getName(),
    sheetUrl: activeSs.getUrl() + "#gid=" + targetSheet.getSheetId(),
    matrix: matrix
  };
}

function getDaftarMenuMakan() {
  var sheet = getBkuSheet();
  var values = sheet.getRange("BQ17:BQ25").getDisplayValues();
  var seen = {};
  var options = [];
  for (var i = 0; i < values.length; i++) {
    var item = String(values[i][0] || "").trim();
    if (!item || seen[item]) continue;
    seen[item] = true;
    options.push(item);
  }
  return options;
}

function getRekonsiliasiFromSheets(sheetUrlOverride, sheetNameHint) {
  var activeSs = SpreadsheetApp.getActiveSpreadsheet();
  var targetSheet = null;
  var resolvedUrl = sheetUrlOverride ? String(sheetUrlOverride).trim() : "";

  var nameCandidates = ["Kcvmerop&%$?"];
  if (Array.isArray(sheetNameHint)) {
    for (var h = sheetNameHint.length - 1; h >= 0; h--) {
      var hn = String(sheetNameHint[h] || "").trim();
      if (hn && nameCandidates.indexOf(hn) === -1) nameCandidates.unshift(hn);
    }
  } else if (sheetNameHint && String(sheetNameHint).trim() !== "") {
    var singleHint = String(sheetNameHint).trim();
    if (nameCandidates.indexOf(singleHint) === -1) nameCandidates.unshift(singleHint);
  }

  var activeSheets = activeSs.getSheets();
  for (var n = 0; n < nameCandidates.length && !targetSheet; n++) {
    var wanted = nameCandidates[n].trim().toLowerCase();
    var exact = activeSs.getSheetByName(nameCandidates[n]);
    if (exact) {
      targetSheet = exact;
      break;
    }
    for (var idx = 0; idx < activeSheets.length; idx++) {
      if (activeSheets[idx].getName().trim().toLowerCase() === wanted) {
        targetSheet = activeSheets[idx];
        break;
      }
    }
  }

  if (!targetSheet) {
    for (var s = 0; s < activeSheets.length; s++) {
      var sh = activeSheets[s];
      var lastRow = Math.min(sh.getLastRow(), 5);
      var lastCol = Math.min(sh.getLastColumn(), 6);
      if (lastRow > 0 && lastCol > 0) {
        var topText = sh.getRange(1, 1, lastRow, lastCol).getDisplayValues()
          .map(function(row) { return row.join(" "); })
          .join(" ")
          .toUpperCase();
        if (topText.indexOf("KOMPONEN PENGGUNAAN") !== -1) {
          targetSheet = sh;
          break;
        }
      }
    }
  }

  if (!targetSheet) {
    return { sheetName: "", sheetUrl: resolvedUrl || activeSs.getUrl(), matrix: [] };
  }

  var lr = targetSheet.getLastRow();
  var lc = Math.max(targetSheet.getLastColumn(), 5);
  var matrix = lr > 0 ? targetSheet.getRange(1, 1, lr, lc).getDisplayValues() : [];
  return {
    sheetName: targetSheet.getName(),
    sheetUrl: activeSs.getUrl() + "#gid=" + targetSheet.getSheetId(),
    matrix: matrix
  };
}

function getDataEnrichmentFromSheets(sheetNameHint) {
  var activeSs = SpreadsheetApp.getActiveSpreadsheet();
  var targetSheet = null;

  var nameCandidates = ["Lkbvyri%*@#"];
  if (Array.isArray(sheetNameHint)) {
    for (var h = sheetNameHint.length - 1; h >= 0; h--) {
      var hn = String(sheetNameHint[h] || "").trim();
      if (hn && nameCandidates.indexOf(hn) === -1) nameCandidates.unshift(hn);
    }
  } else if (sheetNameHint && String(sheetNameHint).trim() !== "") {
    var singleHint = String(sheetNameHint).trim();
    if (nameCandidates.indexOf(singleHint) === -1) nameCandidates.unshift(singleHint);
  }

  var activeSheets = activeSs.getSheets();
  for (var n = 0; n < nameCandidates.length && !targetSheet; n++) {
    var wanted = nameCandidates[n].trim().toLowerCase();
    var exact = activeSs.getSheetByName(nameCandidates[n]);
    if (exact) {
      targetSheet = exact;
      break;
    }
    for (var idx = 0; idx < activeSheets.length; idx++) {
      if (activeSheets[idx].getName().trim().toLowerCase() === wanted) {
        targetSheet = activeSheets[idx];
        break;
      }
    }
  }

  if (!targetSheet) {
    return { sheetName: "", sheetUrl: activeSs.getUrl(), matrix: [] };
  }

  var lr = targetSheet.getLastRow();
  var lc = Math.max(targetSheet.getLastColumn(), 8);
  var matrix = lr > 0 ? targetSheet.getRange(1, 1, lr, lc).getDisplayValues() : [];

  return {
    sheetName: targetSheet.getName(),
    sheetUrl: activeSs.getUrl() + "#gid=" + targetSheet.getSheetId(),
    matrix: matrix
  };
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
