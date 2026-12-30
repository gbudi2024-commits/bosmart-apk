// @OnlyCurrentDoc
// DriveApp.getFiles() // Baris pemicu otorisasi pembacaan gambar logo

/**
 * Mendapatkan objek sheet BKU secara aman
 */
function getBkuSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("BKU") || ss.getSheetByName("BKU ");
  if (!sheet) {
    sheet = ss.insertSheet("BKU");
    sheet.appendRow([
      "id_sekolah",
      "Tanggal",
      "Kode Kegiatan",
      "Kode Rekening",
      "No. Bukti",
      "Uraian",
      "Penerimaan",
      "Pengeluaran",
      "Saldo"
    ]);
  }
  return sheet;
}

/**
 * Menyimpan atau memperbarui data BKU dengan validasi modern
 */
function simpanDataBkuSistem(dataBaru) {
  try {
    const sheet = getBkuSheet();
    // Validasi input kosong
    if (!dataBaru || !dataBaru.tanggal) {
      return { success: false, message: "Tanggal transaksi tidak boleh kosong!" };
    }
    sheet.appendRow([
      dataBaru.id_sekolah || dataBaru.idSekolah || "DEFAULT",
      dataBaru.tanggal,
      dataBaru.kode_kegiatan || dataBaru.kodeKegiatan || "",
      dataBaru.kode_rekening || dataBaru.kodeRekening || "",
      dataBaru.no_bukti || dataBaru.noBukti || "",
      dataBaru.uraian || "",
      dataBaru.penerimaan || 0,
      dataBaru.pengeluaran || 0,
      dataBaru.saldo || 0
    ]);
    return { success: true, message: "Data transaksi berhasil disimpan." };
  } catch (error) {
    Logger.log(error.toString());
    return { success: false, message: "Terjadi kesalahan server: " + error.message };
  }
}

/**
 * FUNGSI MEMBACA DATA BKU DARI GOOGLE SHEETS (Dinamis Berbasis Header)
 */
function getDataFromSpreadsheet() {
  try {
    const sheet = getBkuSheet();
    const data = sheet.getDataRange().getDisplayValues();
    if (data.length <= 1) return [];
    // 1. Pemetaan Indeks Kolom Berdasarkan Header (Baris Pertama)
    const headers = data[0].map((h) => String(h).trim().toLowerCase());
    const findCol = (possibleNames, defaultIdx) => {
      for (let name of possibleNames) {
        let idx = headers.indexOf(name.toLowerCase());
        if (idx !== -1) return idx;
      }
      return defaultIdx;
    };
    const colIdx = {
      id_sekolah: findCol(["id_sekolah", "id sekolah"], 0),
      tanggal: findCol(["tanggal", "tgl"], 1),
      kode_kegiatan: findCol(["kode kegiatan", "kode_kegiatan"], 2),
      kode_rekening: findCol(["kode rekening", "kode_rekening"], 3),
      no_bukti: findCol(["no. bukti", "no_bukti", "no bukti"], 4),
      uraian: findCol(["uraian", "uraian transaksi"], 5),
      penerimaan: findCol(["penerimaan", "debet"], 6),
      pengeluaran: findCol(["pengeluaran", "kredit"], 7),
      saldo: findCol(["saldo"], 8),
      uraianL: findCol(["uraian detail", "uraian_l", "uraian barang"], 12),
      qty: findCol(["qty", "kuantitas", "jumlah barang"], 13),
      satuan: findCol(["satuan"], 14),
      hargaSatuan: findCol(["harga satuan", "harga_satuan"], 15),
      tipeDokumen: findCol(["tipe dokumen", "tipe_dokumen", "jenis dokumen"], 30)
    };
    const jsonRows = [];
    const bersihkanUang = function (val) {
      if (!val) return "0";
      let str = String(val)
        .replace(/[^0-9,.\-]/g, "")
        .trim();
      if (str.includes(".") && !str.includes(",")) {
        if (str.split(".").pop().length === 3) {
          str = str.replace(/\./g, "");
        }
      } else if (str.includes(",") && str.includes(".")) {
        str = str.replace(/\./g, "").replace(",", ".");
      } else if (str.includes(",")) {
        str = str.replace(",", ".");
      }
      return str;
    };
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0) continue;
      const getVal = (idx) => (idx < row.length && row[idx] ? String(row[idx]).trim() : "");
      // Lewati jika tanggal, no bukti, dan uraian utama kosong
      if (!getVal(colIdx.tanggal) && !getVal(colIdx.no_bukti) && !getVal(colIdx.uraian)) continue;
      let pen = bersihkanUang(getVal(colIdx.penerimaan));
      let peng = bersihkanUang(getVal(colIdx.pengeluaran));
      let sal = bersihkanUang(getVal(colIdx.saldo));
      let uraianL = getVal(colIdx.uraianL);
      let rawQty = getVal(colIdx.qty);
      let rawSatuan = getVal(colIdx.satuan);
      let hargaSat = bersihkanUang(getVal(colIdx.hargaSatuan));
      let tipeDokumenVal = getVal(colIdx.tipeDokumen) || "INVOICE";
      // Lewati baris total/jumlah di bawah laporan BKU
      let cekTeks = getVal(colIdx.uraian).toLowerCase();
      if (cekTeks.includes("jumlah") || cekTeks.includes("total") || cekTeks.includes("sisa kas")) {
        continue;
      }
      let uraianFinal = uraianL || getVal(colIdx.uraian) || "";
      let parsedQty = parseFloat(rawQty.replace(",", "."));
      let qtyFinal = !isNaN(parsedQty) ? parsedQty : rawQty || 1;
      jsonRows.push({
        id_sekolah: getVal(colIdx.id_sekolah),
        tanggal: getVal(colIdx.tanggal),
        kode_kegiatan: getVal(colIdx.kode_kegiatan),
        kode_rekening: getVal(colIdx.kode_rekening),
        no_bukti: getVal(colIdx.no_bukti),
        uraian: uraianFinal,
        penerimaan: parseFloat(pen) || 0,
        pengeluaran: parseFloat(peng) || 0,
        saldo: parseFloat(sal) || 0,
        qty: qtyFinal,
        satuan: rawSatuan,
        harga_satuan: parseFloat(hargaSat) || 0,
        tipe_dokumen: tipeDokumenVal.toUpperCase()
      });
    }
    return jsonRows;
  } catch (e) {
    throw new Error("Gagal memuat database:" + e.message);
  }
}

/**
 * Pengosongan Data BKU (Hanya Kolom A sampai I)
 */
function kosongkanBKU() {
  try {
    const sheet = getBkuSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return { success: true, message: "Database sudah dalam kondisi kosong." };
    }
    sheet.getRange(2, 1, lastRow - 1, 9).clearContent();
    return { success: true, message: "Database berhasil dikosongkan!" };
  } catch (error) {
    return { success: false, message: "Gagal mengosongkan Database: " + error.toString() };
  }
}

/**
 * Mengambil database konfigurasi profil toko
 */
function getDatabaseToko() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName("Toko") || ss.getSheetByName("Toko ");
    if (!sheet) return [];
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];
    const headers = data[0];
    const rows = data.slice(1);
    return rows.map((row) => {
      let obj = {};
      let detectedRekening = "";
      headers.forEach((header, index) => {
        let cleanHeader = String(header).trim().toLowerCase();
        obj[cleanHeader] = row[index];
        if (!detectedRekening && cleanHeader.indexOf("reken") !== -1) {
          detectedRekening = String(row[index] === null || row[index] === undefined ? "" : row[index]).trim();
        }
      });
      if (!detectedRekening && row.length > 7) {
        detectedRekening = String(row[7] === null || row[7] === undefined ? "" : row[7]).trim();
      }
      obj.no_rekening = detectedRekening;
      let logoUrl = String(obj.logo_toko || "").trim();
      obj.logo_render_url = logoUrl;
      if (logoUrl && logoUrl.includes("drive.google.com")) {
        let fileId = "";
        try {
          if (logoUrl.includes("/d/")) {
            let parts = logoUrl.split("/d/");
            if (parts.length > 1) {
              fileId = parts[1].split("/")[0].split("?")[0];
            }
          } else if (logoUrl.includes("id=")) {
            let parts = logoUrl.split("id=");
            if (parts.length > 1) {
              fileId = parts[1].split("&")[0];
            }
          }
          if (fileId) {
            try {
              const file = DriveApp.getFileById(fileId);
              const contentType = file.getMimeType();
              const base64Data = Utilities.base64Encode(file.getBlob().getBytes());
              obj.logo_render_url = "data:" + contentType + ";base64," + base64Data;
            } catch (errDrive) {
              obj.logo_render_url = "https://docs.google.com/uc?export=view&id=" + fileId;
            }
          }
        } catch (e) {
          obj.logo_render_url = logoUrl;
        }
      }
      return obj;
    });
  } catch (e) {
    throw new Error("Gagal mengambil data konfigurasi Toko: " + e.message);
  }
}

/**
 * Menyimpan profil toko
 */
function simpanPengaturanToko(dataToko) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName("Toko") || ss.getSheetByName("Toko ");
    if (!sheet) {
      sheet = ss.insertSheet("Toko");
      sheet.appendRow([
        "id_sekolah",
        "id_toko",
        "nama_toko",
        "alamat_toko",
        "telepon_toko",
        "pemilik_toko",
        "logo_toko",
        "No. Rekening Toko"
      ]);
    }
    const targetNamaToko = (dataToko.nama_toko || "").trim();
    if (!targetNamaToko) throw new Error("Nama toko tidak boleh kosong.");
    const data = sheet.getDataRange().getValues();
    const headers = data.length > 0 ? data[0] : [];
    let rekeningColIdx = -1;
    for (let h = 0; h < headers.length; h++) {
      if (String(headers[h] || "").trim().toLowerCase().indexOf("reken") !== -1) {
        rekeningColIdx = h;
        break;
      }
    }
    if (rekeningColIdx === -1) {
      rekeningColIdx = 7; // Kolom H
      if (!String(headers[7] || "").trim()) {
        sheet.getRange(1, rekeningColIdx + 1).setValue("No. Rekening Toko");
      }
    }
    let barisDitemukan = -1;
    for (let i = 1; i < data.length; i++) {
      if (
        data[i].some((cell) => String(cell).toLowerCase().trim() === targetNamaToko.toLowerCase())
      ) {
        barisDitemukan = i + 1;
        break;
      }
    }
    const idSekolah =
      barisDitemukan !== -1
        ? data[barisDitemukan - 1][0]
        : (dataToko.id_sekolah || "SEKOLAH-01");
    const idToko =
      barisDitemukan !== -1 ? data[barisDitemukan - 1][1] : "TOKO-" + new Date().getTime();
    const noRekening = String(
      dataToko.no_rekening ||
      dataToko.no_rekening_toko ||
      dataToko.nomor_rekening ||
      dataToko.rekening ||
      ""
    ).trim();
    const barisData = [
      idSekolah,
      idToko,
      targetNamaToko,
      dataToko.alamat_toko || "",
      dataToko.telepon_toko || "",
      dataToko.pemilik_toko || "",
      dataToko.logo_toko || ""
    ];
    let targetRow = barisDitemukan;
    if (barisDitemukan !== -1) {
      sheet.getRange(barisDitemukan, 1, 1, barisData.length).setValues([barisData]);
    } else {
      sheet.appendRow(barisData);
      targetRow = sheet.getLastRow();
    }
    // Simpan No. Rekening sebagai teks agar angka nol di depan tidak hilang
    const rekCell = sheet.getRange(targetRow, rekeningColIdx + 1);
    rekCell.setNumberFormat("@");
    rekCell.setValue(noRekening);
    return true;
  } catch (e) {
    throw new Error("Gagal menyimpan profil toko: " + e.message);
  }
}

/**
 * Mengambil daftar pilihan Menu Makan dari tab BKU rentang BQ17:BQ25
 */
function getDaftarMenuMakan() {
  try {
    const sheet = getBkuSheet();
    const values = sheet.getRange("BQ17:BQ25").getDisplayValues();
    const seen = {};
    const options = [];
    for (var i = 0; i < values.length; i++) {
      var item = String(values[i][0] || "").trim();
      if (!item || seen[item]) continue;
      seen[item] = true;
      options.push(item);
    }
    return options;
  } catch (e) {
    throw new Error("Gagal mengambil daftar Menu Makan: " + e.message);
  }
}

/**
 * Mengambil Menu Makan secara aman
 */
function getMenuMakan() {
  try {
    const sheet = getBkuSheet();
    const values = sheet.getRange("BQ2:BS2").getValues()[0];
    let daftarMenu = [];
    try {
      daftarMenu = getDaftarMenuMakan();
    } catch (_) {
      daftarMenu = [];
    }
    if (!values || !values[0]) {
      return [
        {
          namaMenu: "",
          harga: 0,
          keterangan: "",
          diupdate_pada: "",
          daftarMenu: daftarMenu
        }
      ];
    }
    return [
      {
        namaMenu: String(values[0] || ""),
        harga: Number(values[1]) || 0,
        keterangan: String(values[2] || ""),
        diupdate_pada: "",
        daftarMenu: daftarMenu
      }
    ];
  } catch (e) {
    throw new Error("Gagal mengambil data Menu Makan: " + e.message);
  }
}

/**
 * Menyimpan data Menu Makan
 */
function simpanMenuMakan(dataMenuBaru) {
  try {
    const sheet = getBkuSheet();
    if (!dataMenuBaru) throw new Error("Data menu tidak boleh kosong.");
    const namaMenuFix = dataMenuBaru.namaMenu || dataMenuBaru.menu || dataMenuBaru.nama_menu || "";
    const hargaFix = Number(dataMenuBaru.harga || dataMenuBaru.harga_satuan || 0);
    const keteranganFix = dataMenuBaru.keterangan || dataMenuBaru.ket || "";
    sheet.getRange("BQ2:BS2").setValues([[namaMenuFix, hargaFix, keteranganFix]]);
    return true;
  } catch (e) {
    throw new Error("Gagal menyimpan data Menu Makan: " + e.message);
  }
}

/**
 * Menyimpan data BKU secara massal
 */
function saveAllDataToSpreadsheet(dataArray) {
  try {
    const sheet = getBkuSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, 9).clearContent();
    }
    if (!dataArray || dataArray.length === 0) {
      return { success: true, message: "Spreadsheet berhasil dikosongkan." };
    }
    const barisBaru = dataArray.map((row) => [
      row.id_sekolah || "",
      row.tanggal || "",
      row.kode_kegiatan || "",
      row.kode_rekening || "",
      row.no_bukti || "",
      row.uraian || "",
      row.penerimaan || 0,
      row.pengeluaran || 0,
      row.saldo || 0
    ]);
    sheet.getRange(2, 1, barisBaru.length, 9).setValues(barisBaru);
    return { success: true, message: "Berhasil memperbarui data!" };
  } catch (e) {
    throw new Error("Gagal menyinkronkan data: " + e.message);
  }
}

/**
 * Simpan Identitas Sekolah ke Sheet Master Sekolah
 * - SK Kepsek disimpan di Kolom M (Kolom 13)
 * - SK Bendahara disimpan di Kolom N (Kolom 14)
 */
function simpanIdentitasKeSheets(data) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName("Master Sekolah");
    if (!sheet) {
      sheet = ss.insertSheet("Master Sekolah");
      sheet.appendRow([
        "id_sekolah",
        "NPSN",
        "Nama Sekolah",
        "Kepala Sekolah",
        "NIP Kepala Sekolah",
        "Bendahara",
        "NIP Bendahara",
        "Penerima Barang/PBJ",
        "NIP PBJ",
        "Kecamatan",
        "Username",
        "Password",
        "SK Kepala Sekolah",
        "SK Bendahara"
      ]);
    }
    const cleanIdSekolah = String(data.id_sekolah || "").trim();
    const lastRow = sheet.getLastRow();
    let targetRow = 2;
    let barisDitemukan = false;
    if (lastRow >= 2) {
      const dataRows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
      for (let i = 0; i < dataRows.length; i++) {
        if (cleanIdSekolah !== "" && String(dataRows[i][0]).trim() === cleanIdSekolah) {
          targetRow = i + 2;
          barisDitemukan = true;
          break;
        }
      }
    }
    // 1. Simpan identitas utama (Kolom A - I / Kolom 1 - 9)
    const rowValuesIdentitas = [
      data.id_sekolah || (barisDitemukan ? sheet.getRange(targetRow, 1).getValue() : "SEKOLAH-01"),
      data.npsn || (barisDitemukan ? sheet.getRange(targetRow, 2).getValue() : ""),
      data.namaSekolah || "",
      data.namaKepsek || "",
      data.nipKepsek || "",
      data.namaBendahara || "",
      data.nipBendahara || "",
      data.namaPbj || "",
      data.nipPbj || ""
    ];
    sheet.getRange(targetRow, 1, 1, rowValuesIdentitas.length).setValues([rowValuesIdentitas]);
    // 2. Simpan SK Kepala Sekolah ke Kolom M (Kolom ke-13)
    sheet.getRange(targetRow, 13).setValue(data.skKepsek || "");
    // 3. Simpan SK Bendahara ke Kolom N (Kolom ke-14)
    sheet.getRange(targetRow, 14).setValue(data.skBendahara || "");
    return { success: true, message: "Identitas sekolah & Nomor SK berhasil disimpan!" };
  } catch (e) {
    throw new Error("Gagal menyimpan identitas: " + e.message);
  }
}

/**
 * Mengambil Identitas Sekolah dari Sheet Master Sekolah
 * (Membaca SK Kepsek di Kolom M & SK Bendahara di Kolom N)
 */
function ambilIdentitasDariSheets(idSekolah) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("Master Sekolah");
    if (!sheet) throw new Error("Database tidak ditemukan!");
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) throw new Error("Data master sekolah kosong.");
    // Ambil data dari baris 2 sampai kolom N (14 kolom)
    const dataRows = sheet.getRange(2, 1, lastRow - 1, 14).getDisplayValues();
    const cleanIdLogin = String(idSekolah || "").trim();
    let rowValues = dataRows[0];
    if (cleanIdLogin !== "") {
      for (let i = 0; i < dataRows.length; i++) {
        if (String(dataRows[i][0]).trim() === cleanIdLogin) {
          rowValues = dataRows[i];
          break;
        }
      }
    }
    return {
      id_sekolah: rowValues[0] || "",
      npsn: rowValues[1] || "",
      namaSekolah: rowValues[2] || "SD Negeri ...",
      namaKepsek: rowValues[3] || "",
      nipKepsek: rowValues[4] || "",
      namaBendahara: rowValues[5] || "",
      nipBendahara: rowValues[6] || "",
      namaPbj: rowValues[7] || "",
      nipPbj: rowValues[8] || "",
      skKepsek: rowValues[12] || "",
      skBendahara: rowValues[13] || ""
    };
  } catch (e) {
    return {
      namaSekolah: "SD Negeri ...",
      namaKepsek: "",
      nipKepsek: "",
      skKepsek: "",
      namaBendahara: "",
      nipBendahara: "",
      skBendahara: "",
      namaPbj: "",
      nipPbj: ""
    };
  }
}

/**
 * Mengecek status kunci identitas apakah sudah terisi di Sheets
 */
function cekStatusKunciIdentitas(idSekolah) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName("Master Sekolah");
    if (!sheet) return { terkunci: false };
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return { terkunci: false };
    const dataRows = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
    const cleanId = String(idSekolah || "").trim();
    for (let i = 0; i < dataRows.length; i++) {
      if (String(dataRows[i][0]).trim() === cleanId) {
        let namaSekolah = String(dataRows[i][2]).trim();
        if (namaSekolah !== "" && namaSekolah !== "SD Negeri ...") {
          return { terkunci: true };
        }
      }
    }
    return { terkunci: false };
  } catch (e) {
    return { terkunci: false };
  }
}

/**
 * Helper untuk menghasilkan hash SHA-256 dari string teks
 */
function hashPassword(text) {
  if (!text) return "";
  const rawHash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text).trim());
  let txtHash = "";
  for (let i = 0; i < rawHash.length; i++) {
    let byte = rawHash[i];
    if (byte < 0) byte += 256;
    let byteStr = byte.toString(16);
    if (byteStr.length == 1) byteStr = "0" + byteStr;
    txtHash += byteStr;
  }
  return txtHash;
}

/**
 * Verifikasi login sekolah (Mendukung Plain Text & SHA-256 Hash)
 */
function verifikasiLoginSekolah(usernameInput, passwordInput) {
  try {
    if (!usernameInput || !passwordInput) {
      return false;
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("Master Sekolah");
    if (!sheet) throw new Error("Database 'Master Sekolah' tidak ditemukan!");
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return false;
    // Ambil data Username (Kolom K / Ke-11) dan Password (Kolom L / Ke-12)
    const creds = sheet.getRange(2, 11, lastRow - 1, 2).getValues();
    const cleanUser = String(usernameInput).trim().toLowerCase();
    const cleanPass = String(passwordInput).trim();
    const hashedPassInput = hashPassword(cleanPass);
    return creds.some((row) => {
      const userDB = String(row[0] || "")
        .trim()
        .toLowerCase();
      const passDB = String(row[1] || "").trim();
      if (userDB === cleanUser && userDB !== "") {
        return passDB === cleanPass || passDB.toLowerCase() === hashedPassInput.toLowerCase();
      }
      return false;
    });
  } catch (e) {
    Logger.log("Error verifikasiLoginSekolah: " + e.message);
    throw new Error("Gagal verifikasi login: " + e.message);
  }
}

/**
 * Menyimpan data RAPBS
 */
function simpanRapbsKeSheets(dataRapbsArray) {
  try {
    const sheet = getBkuSheet();
    if (!dataRapbsArray || dataRapbsArray.length === 0) {
      return { success: false, message: "Data RAPBS kosong." };
    }
    const matriksRapbs = dataRapbsArray.map((row) => [
      row.bu || 0,
      row.bv || 0,
      row.bw || 0,
      row.bx || 0,
      row.by || 0,
      row.bz || 0,
      row.ca || 0,
      row.cb || 0,
      row.cc || 0,
      row.cd || 0,
      row.ce || 0,
      row.cf || 0
    ]);
    sheet.getRange(2, 74, matriksRapbs.length, 12).setValues(matriksRapbs);
    return { success: true, message: "Data RAPBS berhasil disalin!" };
  } catch (e) {
    return { success: false, message: "Gagal menyimpan RAPBS: " + e.message };
  }
}

/**
 * PTK & SPPD Operasi
 */
function simpanPtkKeSheets(dataPtk) {
  try {
    const sheet = getBkuSheet();
    if (!dataPtk || dataPtk.length === 0) {
      return { success: false, message: "Data PTK kosong." };
    }
    const lastRowCI = sheet.getLastRow();
    if (lastRowCI >= 5) {
      sheet.getRange(5, 87, lastRowCI - 4, 3).clearContent();
    }
    const data = dataPtk.map((ptk) => [ptk.nama || "", ptk.nip || "", ptk.jabatan || ""]);
    sheet.getRange(5, 87, data.length, 3).setValues(data);
    return { success: true, message: data.length + " data PTK berhasil disimpan." };
  } catch (e) {
    Logger.log(e);
    return { success: false, message: e.message };
  }
}

function getDaftarPtkFromSheets() {
  try {
    const sheet = getBkuSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow < 5) return [];
    const values = sheet.getRange(5, 87, lastRow - 4, 3).getValues();
    return values
      .filter((r) => String(r[0]).trim() !== "")
      .map((r) => ({
        nama: r[0],
        nip: r[1],
        jabatan: r[2]
      }));
  } catch (e) {
    Logger.log(e);
    throw new Error("Gagal mengambil data PTK : " + e.message);
  }
}

function getDaftarPetugasSPPD() {
  try {
    return getDaftarPtkFromSheets();
  } catch (e) {
    Logger.log(e);
    return [];
  }
}

/**
 * Mengambil data Register / Rekapitulasi
 */
function getRegisterBkuFromSheets(idSekolah, bulanPilihan) {
  try {
    const sheet = getBkuSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];
    const dataRange = sheet.getRange(2, 1, lastRow - 1, 105).getDisplayValues();
    const cleanIdLogin = String(idSekolah || "").trim();
    let hasilRegister = [];
    for (let i = 0; i < dataRange.length; i++) {
      let row = dataRange[i];
      let rowIdSekolah = String(row[0]).trim();
      if (cleanIdLogin && rowIdSekolah !== cleanIdLogin) {
        continue;
      }
      let rowRegister = {
        kolom_cn: row[91] || "",
        kolom_co: row[92] || "",
        kolom_cp: row[93] || "",
        kolom_cq: row[94] || "",
        kolom_cr: row[95] || "",
        kolom_cs: row[96] || "",
        kolom_ct: row[97] || "",
        kolom_cu: row[98] || "",
        kolom_cv: row[99] || "",
        kolom_cw: row[100] || "",
        kolom_cx: row[101] || "",
        kolom_cy: row[102] || ""
      };
      hasilRegister.push(rowRegister);
    }
    return hasilRegister;
  } catch (e) {
    throw new Error("Gagal mengambil data Register BKU: " + e.message);
  }
}

/**
 * Helper untuk mengambil sheet Buku Bank
 */
function getBukuBankSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Buku Bank");
  if (!sheet) {
    sheet = ss.getSheetByName("BANK");
  }
  return sheet;
}

/**
 * Mengambil Saldo Buku Bank berdasarkan kolom bulan yang dipilih
 */
function getSaldoBankBulanan(nomorBulan) {
  try {
    const sheet = getBukuBankSheet();
    if (!sheet) return 0;
    const data = sheet.getDataRange().getDisplayValues();
    const bulanNum = parseInt(nomorBulan);
    const colIndex = 91 + (bulanNum - 1);
    const rowIndex = 14;
    if (data[rowIndex] && data[rowIndex][colIndex] !== undefined) {
      let val = data[rowIndex][colIndex];
      return val !== "" ? val : 0;
    }
    return 0;
  } catch (e) {
    return 0;
  }
}

/**
 * Mengambil data detail Register Penutupan Kas
 */
function getDataRegisterBulanan(idSekolah, nomorBulan) {
  try {
    const sheet = getBkuSheet();
    const data = sheet.getDataRange().getDisplayValues();
    const bulanNum = parseInt(nomorBulan);
    const colIndex = 91 + (bulanNum - 1);
    const identitas = ambilIdentitasDariSheets(idSekolah);
    const tahunSekarang = new Date().getFullYear();
    let tanggalLaluTeks = "";
    if (bulanNum === 1) {
      tanggalLaluTeks = "31 Desember " + (tahunSekarang - 1);
    } else {
      const namaBulanArr = [
        "",
        "Januari",
        "Februari",
        "Maret",
        "April",
        "Mei",
        "Juni",
        "Juli",
        "Agustus",
        "September",
        "Oktober",
        "November",
        "Desember"
      ];
      const bulanSebelumnya = bulanNum - 1;
      const tglAkhir = new Date(tahunSekarang, bulanSebelumnya, 0).getDate();
      tanggalLaluTeks = tglAkhir + " " + namaBulanArr[bulanSebelumnya] + " " + tahunSekarang;
    }
    const val = (rowIndex) => {
      if (data[rowIndex] && data[rowIndex][colIndex] !== undefined) {
        let v = data[rowIndex][colIndex];
        return v !== "" ? v : "0";
      }
      return "0";
    };
    const parseNumber = (str) => {
      if (!str) return 0;
      let clean = String(str)
        .replace(/[^0-9,.\-]/g, "")
        .trim();
      if (clean.includes(".") && !clean.includes(",")) {
        let parts = clean.split(".");
        if (parts.length > 1 && parts[parts.length - 1].length === 3) {
          clean = clean.replace(/\./g, "");
        }
      } else if (clean.includes(",") && clean.includes(".")) {
        clean = clean.replace(/\./g, "").replace(",", ".");
      } else if (clean.includes(",")) {
        clean = clean.replace(",", ".");
      }
      let num = parseFloat(clean);
      return isNaN(num) ? 0 : num;
    };
    const formatAngka = (num) => {
      if (isNaN(num)) return "0";
      return num.toLocaleString("id-ID");
    };
    let numD = parseNumber(val(5));
    let numK = parseNumber(val(6));
    let numSaldoBuku = numD - numK;
    let nilaiKasBaris15Raw = val(14);
    let numSaldoKasB = parseNumber(nilaiKasBaris15Raw);
    let sisaPecahan = numSaldoKasB;
    const hitungPecahan = (nominal) => {
      let lembar = Math.floor(sisaPecahan / nominal);
      sisaPecahan %= nominal;
      return { lembar: lembar, subtotal: lembar * nominal };
    };
    let p100k = hitungPecahan(100000);
    let p50k = hitungPecahan(50000);
    let p20k = hitungPecahan(20000);
    let p10k = hitungPecahan(10000);
    let p5k = hitungPecahan(5000);
    let p2k = hitungPecahan(2000);
    let p1k = hitungPecahan(1000);
    let subKertasVal = numSaldoKasB - sisaPecahan;
    let p500 = hitungPecahan(500);
    let p200 = hitungPecahan(200);
    let p100 = hitungPecahan(100);
    let subLogamVal = p500.subtotal + p200.subtotal + p100.subtotal;
    let numSaldoBank = parseNumber(val(21));
    let totalRincianFisik123 = subKertasVal + subLogamVal + numSaldoBank;
    let numSelisih = numSaldoBuku - totalRincianFisik123;
    return {
      identitas: identitas,
      bulanKe: nomorBulan,
      tanggalLalu: tanggalLaluTeks,
      jumlahpenerimaan: formatAngka(numD),
      jumlahpengeluaran: formatAngka(numK),
      saldobuku: formatAngka(numSaldoBuku),
      kasTunai: nilaiKasBaris15Raw !== "0" ? formatAngka(numSaldoKasB) : "0",
      bank: formatAngka(numSaldoBank),
      suratBerharga: val(16),
      jumlahKas: formatAngka(totalRincianFisik123),
      selisih: formatAngka(numSelisih),
      rincianUang: {
        k100k: p100k,
        k50k: p50k,
        k20k: p20k,
        k10k: p10k,
        k5k: p5k,
        k2k: p2k,
        k1k: p1k,
        subKertas: formatAngka(subKertasVal),
        l500: p500,
        l200: p200,
        l100: p100,
        subLogam: formatAngka(subLogamVal)
      }
    };
  } catch (e) {
    throw new Error("Gagal mengambil data register: " + e.message);
  }
}

/**
 * Mengubah password sekolah/user (Menimpa password lama di Kolom L)
 */
function gantiPasswordSekolah(idSekolah, passwordLama, passwordBaru) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName("Master Sekolah");
    if (!sheet) {
      return { success: false, message: "Database Master Sekolah tidak ditemukan!" };
    }
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return { success: false, message: "Data master sekolah kosong." };
    }
    const dataRows = sheet.getRange(2, 1, lastRow - 1, 12).getValues();
    const cleanId = String(idSekolah || "").trim().toLowerCase();
    const cleanPassLama = String(passwordLama || "").trim();
    const cleanPassBaru = String(passwordBaru || "").trim();
    if (cleanPassBaru.length < 4) {
      return { success: false, message: "Password baru minimal 4 karakter!" };
    }
    let barisDitemukan = -1;
    // 1. Cocokkan ID Sekolah di Kolom A (case-insensitive)
    for (let i = 0; i < dataRows.length; i++) {
      if (cleanId && String(dataRows[i][0] || "").trim().toLowerCase() === cleanId) {
        barisDitemukan = i + 2;
        break;
      }
    }
    // 2. Fallback: cocokkan NPSN di Kolom B
    if (barisDitemukan === -1 && cleanId) {
      for (let i = 0; i < dataRows.length; i++) {
        if (String(dataRows[i][1] || "").trim().toLowerCase() === cleanId) {
          barisDitemukan = i + 2;
          break;
        }
      }
    }
    // 3. Fallback: cocokkan Username di Kolom K
    if (barisDitemukan === -1 && cleanId) {
      for (let i = 0; i < dataRows.length; i++) {
        if (String(dataRows[i][10] || "").trim().toLowerCase() === cleanId) {
          barisDitemukan = i + 2;
          break;
        }
      }
    }
    // 4. Fallback: jika hanya ada 1 baris akun aktif (baris riwayat tanpa username/password diabaikan)
    if (barisDitemukan === -1) {
      const activeAccountRows = [];
      for (let i = 0; i < dataRows.length; i++) {
        const u = String(dataRows[i][10] || "").trim();
        const p = String(dataRows[i][11] || "").trim();
        if (u !== "" || p !== "") {
          activeAccountRows.push(i + 2);
        }
      }
      if (activeAccountRows.length === 1) {
        barisDitemukan = activeAccountRows[0];
      }
    }
    if (barisDitemukan === -1) {
      return { success: false, message: "ID Sekolah tidak ditemukan di database." };
    }
    let passwordAktif = String(dataRows[barisDitemukan - 2][11] || "").trim();
    const isSha256 = /^[a-f0-9]{64}$/i.test(passwordAktif);
    const hashedLama = hashPassword(cleanPassLama).toLowerCase();
    if (
      passwordAktif !== "" &&
      passwordAktif !== cleanPassLama &&
      passwordAktif.toLowerCase() !== hashedLama
    ) {
      return { success: false, message: "Password lama yang Anda masukkan salah!" };
    }
    if (passwordAktif !== "" && cleanPassLama === cleanPassBaru) {
      return { success: false, message: "Password baru harus berbeda dari password lama!" };
    }
    const passUntukDisimpan = isSha256 ? hashPassword(cleanPassBaru) : cleanPassBaru;
    sheet.getRange(barisDitemukan, 12).setValue(passUntukDisimpan);
    return {
      success: true,
      message:
        "Password berhasil diperbarui! Silakan gunakan password baru untuk login selanjutnya."
    };
  } catch (e) {
    return { success: false, message: "Gagal mengganti password: " + e.message };
  }
}

/**
 * Mengambil Total Penerimaan (BR12), Total Pengeluaran (BR13),
 * dan Saldo Akhir (BR14) langsung dari sheet BKU
 */
function getSummaryCustomBKU() {
  try {
    const sheet = getBkuSheet();
    const parseMoney = function(val) {
      if (typeof val === "number" && !isNaN(val)) return val;
      let cleanVal = String(val || "0")
        .replace(/[^0-9,.\-]/g, "")
        .trim();
      if (cleanVal.includes(",") && cleanVal.includes(".")) {
        cleanVal = cleanVal.replace(/\./g, "").replace(",", ".");
      } else if (cleanVal.includes(",")) {
        cleanVal = cleanVal.replace(",", ".");
      } else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleanVal)) {
        cleanVal = cleanVal.replace(/\./g, "");
      }
      const num = parseFloat(cleanVal);
      return isNaN(num) ? 0 : num;
    };

    const values = sheet.getRange("BR12:BR14").getValues();
    const penerimaan = parseMoney(values[0][0]);
    const pengeluaran = parseMoney(values[1][0]);
    const rawSaldo = values[2][0];
    const saldo =
      rawSaldo !== "" && rawSaldo !== null && rawSaldo !== undefined
        ? parseMoney(rawSaldo)
        : penerimaan - pengeluaran;

    return {
      penerimaan: penerimaan,
      pengeluaran: pengeluaran,
      saldo: saldo
    };
  } catch (e) {
    Logger.log("Gagal mengambil summary BKU: " + e.message);
    return { penerimaan: 0, pengeluaran: 0, saldo: 0 };
  }
}

function ambilUrlRekonsiliasi() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetMaster = ss.getSheetByName("Master Sekolah");
    if (!sheetMaster) {
      return { success: false, message: "Sheet 'Master Sekolah' tidak ditemukan!" };
    }
    const cellO2 = sheetMaster.getRange("O2");
    let urlRekon = cellO2.getValue();
    const richText = cellO2.getRichTextValue();
    if (richText && richText.getLinkUrl()) {
      urlRekon = richText.getLinkUrl();
    }
    if (!urlRekon || String(urlRekon).trim() === "") {
      return { success: false, message: "Hubungi Admin!" };
    }
    return { success: true, url: String(urlRekon).trim() };
  } catch (error) {
    return { success: false, message: "Terjadi kesalahan server: " + error.message };
  }
}

function ambilUrlRekapPajak() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetMaster = ss.getSheetByName("Master Sekolah");
    if (!sheetMaster) {
      return { success: false, message: "Sheet 'Master Sekolah' tidak ditemukan!" };
    }
    const cellP2 = sheetMaster.getRange("P2");
    let urlPajak = cellP2.getValue();
    const richText = cellP2.getRichTextValue();
    if (richText && richText.getLinkUrl()) {
      urlPajak = richText.getLinkUrl();
    }
    if (!urlPajak || String(urlPajak).trim() === "") {
      return { success: false, message: "Hubungi Admin!" };
    }
    return { success: true, url: String(urlPajak).trim() };
  } catch (error) {
    Logger.log("Error ambilUrlRekapPajak: " + error.toString());
    return { success: false, message: "Terjadi kesalahan server: " + error.message };
  }
}

function getRekapPajakFromSheets(sheetUrlOverride, sheetNameHint) {
  try {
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

    // 1) Prioritas utama: buka tab Ohjdury4k51%?; (atau 0hjdury4k51%?;) langsung di spreadsheet sekolah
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

    // 2) Fallback: cari tab di spreadsheet aktif yang judul A1:J3 mengandung "REKAP PAJAK"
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

    // 3) Fallback terakhir: cek URL / gid pada Master Sekolah!P2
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
      return {
        sheetName: "",
        sheetUrl: resolvedUrl || activeSs.getUrl(),
        matrix: []
      };
    }

    var lr = targetSheet.getLastRow();
    var lc = Math.max(targetSheet.getLastColumn(), 10);
    var matrix = lr > 0 ? targetSheet.getRange(1, 1, lr, lc).getDisplayValues() : [];

    return {
      sheetName: targetSheet.getName(),
      sheetUrl: activeSs.getUrl() + "#gid=" + targetSheet.getSheetId(),
      matrix: matrix
    };
  } catch (error) {
    Logger.log("Error getRekapPajakFromSheets: " + error.toString());
    throw error;
  }
}

function ambilUrlKomponenPenggunaan() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetMaster = ss.getSheetByName("Master Sekolah");
    if (!sheetMaster) {
      return { success: false, message: "Data tidak ditemukan!" };
    }
    const cellQ2 = sheetMaster.getRange("Q2");
    let urlPenggunaan = cellQ2.getValue();
    const richText = cellQ2.getRichTextValue();
    if (richText && richText.getLinkUrl()) {
      urlPenggunaan = richText.getLinkUrl();
    }
    if (!urlPenggunaan || String(urlPenggunaan).trim() === "") {
      return { success: false, message: "Hubungi Admin!" };
    }
    return { success: true, url: String(urlPenggunaan).trim() };
  } catch (error) {
    Logger.log("Error ambilUrlKomponenPenggunaan: " + error.toString());
    return { success: false, message: "Terjadi kesalahan server: " + error.message };
  }
}

/**
 * Fungsi untuk menghapus sel K2:L9 pada sheet Master Sekolah secara otomatis
 * berdasarkan tanggal kadaluarsa yang diinput pada sel R2 (Masa Berlaku)
 */
function hapusSelOtomatis() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Master Sekolah");
  var targetDateValue = sheet.getRange("R2").getValue();
  if (!targetDateValue) {
    Logger.log("Sel R2 (Masa Berlaku) kosong.");
    return;
  }
  var targetDate = Utilities.formatDate(
    new Date(targetDateValue),
    Session.getScriptTimeZone(),
    "yyyy-MM-dd"
  );
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  Logger.log("Hari ini: " + today);
  Logger.log("Masa Berlaku di R2: " + targetDate);
  if (today >= targetDate) {
    sheet.getRange("K2:L9").clearContent();
    Logger.log(
      "Sel K2:L9 berhasil dihapus karena tanggal hari ini (" +
        today +
        ") telah melewati Masa Berlaku (" +
        targetDate +
        ")."
    );
  } else {
    Logger.log("Belum waktunya dihapus. Masa berlaku di R2 adalah: " + targetDate);
  }
}

// ============================================================================
// ROUTER WEB APP BOSMART (Tunggal - Tidak Duplikat)
// Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy
// (Execute as: Me, Who has access: Anyone)
// ============================================================================

function doGet(e) {
  return jsonResponse({ success: true, message: "BOSMART Web App API aktif dan siap diakses." });
}

function doPost(e) {
  try {
    var body = JSON.parse(e && e.postData && e.postData.contents ? e.postData.contents : "{}");
    var action = body.action || "";
    var data = null;

    switch (action) {
      case "ping":
        return jsonResponse({ success: true, message: "Koneksi GAS Web App berhasil!" });
      case "verifikasiLoginSekolah":
        data = { valid: verifikasiLoginSekolah(body.username, body.password) };
        break;
      case "gantiPasswordSekolah":
        return jsonResponse(
          gantiPasswordSekolah(body.idSekolah || body.schoolId, body.passLama, body.passBaru)
        );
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
      case "simpanIdentitas":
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

function getRekonsiliasiFromSheets(sheetUrlOverride, sheetNameHint) {
  try {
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

    // Fallback: cari tab yang mengandung "KOMPONEN PENGGUNAAN DANA BOS"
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

    // Fallback terakhir: URL/gid dari ambilUrlRekonsiliasi
    if (!targetSheet) {
      if (!resolvedUrl && typeof ambilUrlRekonsiliasi === "function") {
        var urlRes = ambilUrlRekonsiliasi();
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
            Logger.log("Tidak dapat openByUrl rekonsiliasi: " + openErr.message);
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
      return {
        sheetName: "",
        sheetUrl: resolvedUrl || activeSs.getUrl(),
        matrix: []
      };
    }

    var lr = targetSheet.getLastRow();
    var lc = Math.max(targetSheet.getLastColumn(), 5);
    var matrix = lr > 0 ? targetSheet.getRange(1, 1, lr, lc).getDisplayValues() : [];

    return {
      sheetName: targetSheet.getName(),
      sheetUrl: activeSs.getUrl() + "#gid=" + targetSheet.getSheetId(),
      matrix: matrix
    };
  } catch (e) {
    throw new Error("Gagal mengambil data rekonsiliasi: " + e.message);
  }
}

function getDataEnrichmentFromSheets(sheetNameHint) {
  try {
    var activeSs = SpreadsheetApp.getActiveSpreadsheet();
    var targetSheet = null;

    var nameCandidates = ["Lkbvyri%*@#" ];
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
  } catch (e) {
    throw new Error("Gagal mengambil data enrichment: " + e.message);
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
