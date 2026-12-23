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
      case "ambilUrlRekapPajak":
        return jsonResponse(ambilUrlRekapPajak());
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

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
