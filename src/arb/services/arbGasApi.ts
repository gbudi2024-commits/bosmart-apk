import {
  AnalisisGugusData,
  AnalisisLocks,
  AnalisisWorkshopData,
  AnalisisWorkshopItem,
  ArbDownloadLinks,
  ArbGasConfig,
  ArbGrafikProporsi,
  ArbSnpBucketItem,
  ArbSnpChartData,
  IrbRecordItem,
  LastIrbEntry,
  LastLkaEntry,
  LastPetaBenahiEntry,
  MasterSekolahData,
  RaporIdentifikasiItem,
  RkjpItem,
  SnpRefItem,
} from '../types';
import {
  extractArkasExplanationTail,
  extractShortArkasActivityTitle,
  matchRefItemScored,
} from '../utils/arkasReferenceMatcher';

export const DEFAULT_ARB_GAS_URL =
  'https://script.google.com/macros/s/AKfycbz-6Mp3GhGiqGUl3k_kqhwVC5ucxXaGv6N7i42UXusnkcAlcEf5t0Q5eYCWDUn2gLU2/exec';

const ARB_GAS_CONFIG_KEY = 'arb_rkas_2027_gas_config';

export function getArbGasConfig(): ArbGasConfig {
  try {
    const raw = localStorage.getItem(ARB_GAS_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ArbGasConfig>;
      return {
        gasApiUrl: parsed.gasApiUrl ?? DEFAULT_ARB_GAS_URL,
        schoolId: parsed.schoolId || 'SDN 2 Cisomang',
        schoolName: parsed.schoolName || 'SDN 2 Cisomang',
        apiSecretToken: parsed.apiSecretToken || '',
        isDemoMode: parsed.isDemoMode ?? false,
      };
    }
  } catch {
    // ignore storage errors
  }

  return {
    gasApiUrl: DEFAULT_ARB_GAS_URL,
    schoolId: 'SDN 2 Cisomang',
    schoolName: 'SDN 2 Cisomang',
    apiSecretToken: '',
    isDemoMode: false,
  };
}

export function saveArbGasConfig(config: ArbGasConfig): void {
  try {
    localStorage.setItem(ARB_GAS_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export const EMPTY_GRAFIK: ArbGrafikProporsi = {
  pemeliharaan: 0,
  buku: 0,
  honor: 0,
  raporPendidikan: 0,
  lainnya: 0,
  total: 0,
  persenPemeliharaan: 0,
  persenBuku: 0,
  persenHonor: 0,
  persenRapor: 0,
  persenLainnya: 0,
};

interface MockDbState {
  masterSekolah: MasterSekolahData;
  grafik: ArbGrafikProporsi;
  raporList: RaporIdentifikasiItem[];
  irbList: IrbRecordItem[];
  snpRefList: SnpRefItem[];
  rkjpList: RkjpItem[];
  uraianList: string[];
  lastIrbEntry: LastIrbEntry | null;
  lastLkaEntry: LastLkaEntry | null;
  lastPetaBenahiEntry: LastPetaBenahiEntry | null;
  lombaMap: Record<string, string[]>;
  kodeList: Array<{ kode: string; rekening: string; uraian: string }>;
  workshopList: AnalisisWorkshopItem[];
}

const mockDb: MockDbState = {
  masterSekolah: {
    npsn: '20206789',
    sekolah: 'SDN Demo PBD 2027 (Mode Simulasi)',
    kepala: 'Drs. Ahmad Hidayat, M.Pd.',
    nipKepala: '197005121995121001',
    bendahara: 'Siti Aminah, S.Pd.',
    nipBendahara: '198508172010012014',
    komite: 'H. Dedi Supriadi',
    pengawas: 'Dra. Hj. Nining Suryani, M.Pd.',
    nipPengawas: '196803201993032005',
    kecamatan: 'Kec. Cikalongwetan',
    kabupaten: 'Kab. Bandung Barat',
    penerimaanBosp: 140160000,
    identityUnlocked: false,
    analisisLocks: {
      honor: false,
      gugus: false,
      workshop: false,
      buku: false,
      sarpras: false,
    },
    analisisLockNote: '',
    raporUploaded: false,
    raporUploadUnlocked: true,
  },
  grafik: {
    pemeliharaan: 14016000,
    buku: 21024000,
    honor: 28032000,
    raporPendidikan: 42048000,
    lainnya: 35040000,
    total: 140160000,
    persenPemeliharaan: 10.0,
    persenBuku: 15.0,
    persenHonor: 20.0,
    persenRapor: 30.0,
    persenLainnya: 25.0,
  },
  raporList: [
    {
      identifikasi: 'A.1 Kemampuan Literasi',
      capaian: 'Sedang (62,5% peserta didik mencapai kompetensi minimum)',
      skor: '62.5',
      labelKategori: 'Kategori / Status',
      kategoriAP: 'Sedang',
      akarMasalah: 'D.1 Kualitas Pembelajaran - Metode pembelajaran interaktif',
      kegiatanBenahi: 'Peningkatan kompetensi guru dalam literasi terintegrasi',
      inspirasiSpesifik: 'Pelatihan dan pendampingan penyusunan modul ajar berbasis literasi',
      inspirasiList: [
        'Pelatihan guru tentang strategi pembelajaran literasi',
        'Pengadaan buku pengayaan dan pojok baca kelas',
      ],
      arkasList: [
        '03.03.01 - Pengembangan Perpustakaan dan Pojok Baca (Standar Sarana dan Prasarana)',
      ],
    },
    {
      identifikasi: 'A.2 Kemampuan Numerasi',
      capaian: 'Kurang (44,0% peserta didik mencapai kompetensi minimum)',
      skor: '44.0',
      labelKategori: 'Kategori / Status',
      kategoriAP: 'Kurang',
      akarMasalah: 'D.1.3 Metode pembelajaran numerasi kontekstual',
      kegiatanBenahi: 'Penguatan pembelajaran numerasi melalui KKG dan alat peraga',
      inspirasiSpesifik: 'Workshop pembelajaran numerasi berbasis pemecahan masalah',
      inspirasiList: [
        'Workshop peningkatan kompetensi numerasi guru di KKG',
        'Pengadaan alat peraga matematika manipulatif',
      ],
      arkasList: [
        '04.06.02 - Peningkatan Kompetensi Guru Numerasi (Standar Tenaga Kependidikan)',
      ],
    },
  ],
  irbList: [
    {
      identifikasi: 'A.2 Kemampuan Numerasi',
      skor: '44.0',
      kategori: 'Kurang',
      refleksi: 'D.1.3 Metode pembelajaran numerasi kontekstual',
      kegiatanBenahi: 'Penguatan pembelajaran numerasi melalui KKG dan alat peraga',
      inspirasiList: [
        'Peningkatan Kompetensi Guru Numerasi',
        'Pengadaan alat peraga matematika manipulatif',
      ],
      padananRWList: [
        '04.06.02 - Peningkatan Kompetensi Guru Numerasi (Standar Tenaga Kependidikan)',
      ],
      tindakLanjut: 'Ya (Dianggarkan pada RKAS)',
    },
    {
      identifikasi: 'A.2 Kemampuan Numerasi',
      skor: '44.0',
      kategori: 'Kurang',
      refleksi: 'D.1.3 Metode pembelajaran numerasi kontekstual',
      kegiatanBenahi: 'Penguatan pembelajaran numerasi melalui KKG dan alat peraga',
      inspirasiList: [
        'Peningkatan kompetensi pendidik untuk pembelajaran berorientasi pada murid',
        'Pelatihan pembelajaran mendalam',
      ],
      padananRWList: [],
      tindakLanjut: 'Tidak',
    },
  ],
  snpRefList: [
    {
      kode: '03.03.10',
      snp: 'Pengelolaan',
      program: 'Pelaksanaan kegiatan pembelajaran dan ekstrakurikuler',
      uraian: 'Pengembangan program pencegahan dan penanganan kekerasan di satuan pendidikan (termasuk Program Roots)',
    },
    {
      kode: '04.06.05',
      snp: 'PTK',
      program: 'Pengembangan profesi guru dan tenaga kependidikan',
      uraian: 'Peningkatan Kompetensi Guru',
    },
    {
      kode: '04.06.14',
      snp: 'PTK',
      program: 'Pengembangan profesi guru dan tenaga kependidikan',
      uraian: 'Peningkatan Kompetensi Guru untuk memperkuat literasi',
    },
    {
      kode: '04.06.02',
      snp: 'Standar Tenaga Kependidikan',
      program: 'Pengembangan profesi guru dan tenaga kependidikan',
      uraian: 'Peningkatan Kompetensi Guru Numerasi',
    },
    {
      kode: '05.02.01',
      snp: 'Standar Sarana dan Prasarana',
      program: 'Pengembangan sarana prasarana sekolah',
      uraian: 'Pengadaan alat peraga matematika manipulatif',
    },
    {
      kode: '03.03.01',
      snp: 'Standar Sarana dan Prasarana',
      program: 'Pelaksanaan kegiatan pembelajaran dan ekstrakurikuler',
      uraian: 'Pengembangan Perpustakaan dan Pojok Baca',
    },
    {
      kode: '08.04.01',
      snp: 'Standar Penilaian Pendidikan',
      program: 'Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran',
      uraian: 'Pelaksanaan Evaluasi/Asesmen Pembelajaran',
    },
  ],
  rkjpList: [
    {
      kegiatanBenahi: 'Penguatan pembelajaran numerasi melalui KKG dan alat peraga',
      penjelasan: 'Kepala satuan pendidikan dan pendidik meningkatkan kompetensi dengan mempelajari tentang domain bilangan melalui pelatihan dan diskusi KKG.',
      penjelasanOptions: [
        'Kepala satuan pendidikan dan pendidik meningkatkan kompetensi dengan mempelajari tentang domain bilangan melalui pelatihan, diskusi pada kelompok belajar, dan belajar mandiri.',
        'Kepala satuan pendidikan dan pendidik merencanakan pembelajaran dan mengimplementasikan pengetahuan tentang domain bilangan melalui intrakurikuler, kokurikuler, dan ekstrakurikuler.',
        'Pendidik mengembangkan dan menerapkan berbagai strategi pembelajaran, seperti penggunaan alat peraga matematika manipulatif dan pemecahan masalah kontekstual.',
      ],
      arkasOptions: [
        {
          kode: '04.06.02',
          snp: 'Standar Tenaga Kependidikan',
          program: 'Pengembangan profesi guru dan tenaga kependidikan',
          uraian: 'Peningkatan Kompetensi Guru Numerasi',
        },
        {
          kode: '05.02.01',
          snp: 'Standar Sarana dan Prasarana',
          program: 'Pengembangan sarana prasarana sekolah',
          uraian: 'Pengadaan alat peraga matematika manipulatif',
        },
        {
          kode: '04.06.05',
          snp: 'PTK',
          program: 'Pengembangan profesi guru dan tenaga kependidikan',
          uraian: 'Peningkatan Kompetensi Guru',
        },
      ],
      kegiatanArkas: 'Peningkatan Kompetensi Guru Numerasi',
      kodeKegiatan: '04.06.02',
      programArkas: 'Pengembangan profesi guru dan tenaga kependidikan',
      snp: 'Standar Tenaga Kependidikan',
    },
    {
      kegiatanBenahi: 'Pengembangan perpustakaan dan pojok baca kelas',
      penjelasan: 'Pengadaan buku pengayaan non-teks dan penataan sudut baca literasi pada setiap ruang kelas.',
      penjelasanOptions: [
        'Pengadaan buku pengayaan non-teks bermutu dan penataan sudut baca literasi pada setiap ruang kelas.',
        'Satuan pendidikan mengoptimalkan layanan perpustakaan sekolah dengan jadwal kunjungan mingguan tiap kelas.',
      ],
      arkasOptions: [
        {
          kode: '03.03.01',
          snp: 'Standar Sarana dan Prasarana',
          program: 'Pelaksanaan kegiatan pembelajaran dan ekstrakurikuler',
          uraian: 'Pengembangan Perpustakaan dan Pojok Baca',
        },
        {
          kode: '04.06.14',
          snp: 'PTK',
          program: 'Pengembangan profesi guru dan tenaga kependidikan',
          uraian: 'Peningkatan Kompetensi Guru untuk memperkuat literasi',
        },
      ],
      kegiatanArkas: 'Pengembangan Perpustakaan dan Pojok Baca',
      kodeKegiatan: '03.03.01',
      programArkas: 'Pelaksanaan kegiatan pembelajaran dan ekstrakurikuler',
      snp: 'Standar Sarana dan Prasarana',
    },
    {
      kegiatanBenahi: 'Pendampingan asesmen diagnostik awal semester',
      penjelasan: 'Penyusunan instrumen asesmen formatif literasi dan numerasi untuk memetakan kesiapan belajar siswa.',
      penjelasanOptions: [
        'Penyusunan instrumen asesmen diagnostik awal dan asesmen formatif literasi-numerasi untuk memetakan kesiapan belajar murid.',
        'Guru melaksanakan analisis hasil asesmen kelas dan menindaklanjutinya melalui program remedial serta pengayaan terarah.',
      ],
      arkasOptions: [
        {
          kode: '08.04.01',
          snp: 'Standar Penilaian Pendidikan',
          program: 'Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran',
          uraian: 'Pelaksanaan Evaluasi/Asesmen Pembelajaran',
        },
      ],
      kegiatanArkas: 'Pelaksanaan Evaluasi/Asesmen Pembelajaran',
      kodeKegiatan: '08.04.01',
      programArkas: 'Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran',
      snp: 'Standar Penilaian Pendidikan',
    },
  ],
  uraianList: [
    'Kertas HVS A4 70 gram',
    'Spidol Whiteboard Hitam',
    'Konsumsi Rapat / Workshop KKG',
    'Buku Pengayaan Literasi & Numerasi',
    'Honorarium Guru Tidak Tetap (GTT)',
    'Alat Peraga Matematika SD',
  ],
  lastIrbEntry: null as LastIrbEntry | null,
  lastLkaEntry: null as LastLkaEntry | null,
  lastPetaBenahiEntry: null as LastPetaBenahiEntry | null,
  lombaMap: {
    FLS2N: ['Menyanyi Tunggal', 'Seni Tari', 'Gambar Bercerita', 'Pantomim'],
    O2SN: ['Atletik Kids', 'Renang', 'Bulu Tangkis', 'Pencak Silat'],
    OSN: ['Matematika', 'Ilmu Pengetahuan Alam (IPA)'],
    FTBI: ['Ngadongeng', 'Biantara', 'Maca Sajak', 'Nulis Carpon'],
  },
  kodeList: [
    {
      kode: '03.03.11',
      rekening: '5.1.02.01.01.0055',
      uraian: 'Pelaksanaan Lomba-Lomba Tingkat Gugus / Kecamatan',
    },
    {
      kode: '04.06.05',
      rekening: '5.1.02.04.01.0001',
      uraian: 'Kegiatan Pengembangan Minat dan Bakat Peserta Didik',
    },
  ],
  workshopList: [
    {
      nama: 'Workshop Implementasi Kurikulum & Pembelajaran Mendalam',
      bentuk: 'Workshop',
      peserta: 'Guru Kelas & Guru Mapel',
      jumlahKegiatan: 2,
      biayaPeserta: 150000,
      kodeKegiatan: '04.06.05',
    },
    {
      nama: 'Kegiatan Rutin KKG Gugus',
      bentuk: 'KKG',
      peserta: 'Seluruh Guru SD',
      jumlahKegiatan: 4,
      biayaPeserta: 100000,
      kodeKegiatan: '04.06.27',
    },
    {
      nama: 'Bimtek Penyusunan ARKAS & Pelaporan BOSP',
      bentuk: 'Bimtek',
      peserta: 'Kepala Sekolah & Bendahara',
      jumlahKegiatan: 1,
      biayaPeserta: 150000,
      kodeKegiatan: '06.05.01',
    },
  ],
};

function resolveMockArkasMatch(
  kegiatanArkasText?: string,
  penjelasanText?: string,
  explicitCode?: string
): { kegiatanArkas: string; kodeKegiatan: string; programArkas: string; snp: string } {
  const shortArkas = extractShortArkasActivityTitle(kegiatanArkasText);
  const shortPenj = extractShortArkasActivityTitle(penjelasanText);
  const cleanExplicitCode = String(explicitCode || '').trim();
  const hasValidExplicitCode = /^\d{2}\.\d{2}\.\d{2}$/.test(cleanExplicitCode);

  const byArkas = shortArkas
    ? matchRefItemScored(shortArkas, mockDb.snpRefList, 0.55)
    : { item: null, score: 0 };
  const byPenj =
    !hasValidExplicitCode && shortPenj
      ? matchRefItemScored(shortPenj, mockDb.snpRefList, 0.45)
      : { item: null, score: 0 };
  const byExplicitRef = cleanExplicitCode
    ? mockDb.snpRefList.find((r) => r.kode === cleanExplicitCode) || null
    : null;

  const matched =
    byArkas.item && (!byPenj.item || byArkas.score >= byPenj.score)
      ? byArkas.item
      : hasValidExplicitCode
        ? byExplicitRef
        : byPenj.item || byExplicitRef;

  const codeFromText =
    `${String(kegiatanArkasText || '')} ${String(penjelasanText || '')}`.match(/\b\d{2}\.\d{2}\.\d{2}\b/)?.[0] ||
    '';

  const preserveCustomTitle = hasValidExplicitCode && shortArkas !== '' && !byArkas.item;

  return {
    kegiatanArkas: preserveCustomTitle
      ? shortArkas
      : matched?.uraian || shortArkas || shortPenj || String(kegiatanArkasText || '').trim(),
    kodeKegiatan: preserveCustomTitle
      ? cleanExplicitCode
      : matched?.kode || cleanExplicitCode || codeFromText,
    programArkas: matched?.program || byExplicitRef?.program || '',
    snp: matched?.snp || byExplicitRef?.snp || '',
  };
}

async function handleMockArbApi(action: string, payload: Record<string, unknown>): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 180));
  switch (action) {
    case 'verifyLogin': {
      const uname = String(payload.username || '').trim();
      return {
        success: true,
        nama: uname ? `${uname} (Demo)` : 'Operator Sekolah (Demo)',
        role: 'operator',
      };
    }
    case 'getNamaSekolahMaster':
      return mockDb.masterSekolah.sekolah;
    case 'getMasterSekolahData':
      return {
        ...mockDb.masterSekolah,
        identityUnlocked: Boolean(mockDb.masterSekolah.identityUnlocked),
        analisisLocks: mockDb.masterSekolah.analisisLocks || {
          honor: false,
          gugus: false,
          workshop: false,
          buku: false,
          sarpras: false,
        },
        analisisLockNote: mockDb.masterSekolah.analisisLockNote || '',
        raporUploaded: Boolean(mockDb.masterSekolah.raporUploaded),
        raporUploadUnlocked: mockDb.masterSekolah.raporUploadUnlocked !== false,
      };
    case 'saveMasterSekolahData': {
      Object.assign(mockDb.masterSekolah, payload);
      if (payload.penerimaanBosp) {
        const bosp = Number(payload.penerimaanBosp) || 140160000;
        mockDb.grafik.total = bosp;
        mockDb.grafik.pemeliharaan = Math.round(bosp * 0.1);
        mockDb.grafik.buku = Math.round(bosp * 0.15);
        mockDb.grafik.honor = Math.round(bosp * 0.2);
        mockDb.grafik.raporPendidikan = Math.round(bosp * 0.3);
        mockDb.grafik.lainnya =
          bosp -
          (mockDb.grafik.pemeliharaan +
            mockDb.grafik.buku +
            mockDb.grafik.honor +
            mockDb.grafik.raporPendidikan);
      }
      return 'Berhasil';
    }
    case 'setIdentityLockStatus':
      mockDb.masterSekolah.identityUnlocked = Boolean(payload.unlocked);
      return { identityUnlocked: mockDb.masterSekolah.identityUnlocked };
    case 'getAnalisisLockConfig':
      return {
        analisisLocks: mockDb.masterSekolah.analisisLocks || {
          honor: false,
          gugus: false,
          workshop: false,
          buku: false,
          sarpras: false,
        },
        analisisLockNote: mockDb.masterSekolah.analisisLockNote || '',
      };
    case 'setAnalisisLockConfig': {
      const incoming = (payload.locks || {}) as Partial<AnalisisLocks>;
      mockDb.masterSekolah.analisisLocks = {
        honor: Boolean(incoming.honor),
        gugus: Boolean(incoming.gugus),
        workshop: Boolean(incoming.workshop),
        buku: Boolean(incoming.buku),
        sarpras: Boolean(incoming.sarpras),
      };
      mockDb.masterSekolah.analisisLockNote = String(payload.note || '').trim();
      return {
        analisisLocks: mockDb.masterSekolah.analisisLocks,
        analisisLockNote: mockDb.masterSekolah.analisisLockNote,
      };
    }
    case 'getRaporLockConfig':
      return {
        raporUploaded: Boolean(mockDb.masterSekolah.raporUploaded),
        raporUploadUnlocked: mockDb.masterSekolah.raporUploadUnlocked !== false,
      };
    case 'setRaporLockStatus': {
      const unlocked = Boolean(
        payload.unlocked === true ||
          String(payload.raporStatus || '').trim().toLowerCase() === 'unlocked' ||
          payload.locked === false
      );
      mockDb.masterSekolah.raporUploadUnlocked = unlocked;
      return {
        raporUploaded: Boolean(mockDb.masterSekolah.raporUploaded),
        raporUploadUnlocked: unlocked,
      };
    }
    case 'getGrafikProporsi':
      return { ...mockDb.grafik };
    case 'importDataPegawaiFromCSV':
      return 'Berhasil';
    case 'importRaporPendidikan': {
      if (!payload.forceUnlock && mockDb.masterSekolah.raporUploadUnlocked === false) {
        throw new Error(
          'Upload Rapor Pendidikan sedang dikunci (sudah pernah diunggah atau dikunci oleh Superuser). Hubungi Superuser untuk membuka kunci upload.'
        );
      }
      mockDb.masterSekolah.raporUploaded = true;
      mockDb.masterSekolah.raporUploadUnlocked = false;
      return {
        success: true,
        message: 'Berhasil',
        raporUploaded: true,
        raporUploadUnlocked: false,
      };
    }
    case 'importRapbsArkas': {
      const rows = Array.isArray(payload.rows) ? payload.rows : [];
      return {
        sheetName: 'ARKAS',
        rowCount: rows.length,
        colCount: 10,
        clearedRows: rows.length,
        penerimaanCount: Number(payload.penerimaanCount || 0),
        belanjaCount: Number(payload.belanjaCount || 0),
        totalPenerimaan: Number(payload.totalPenerimaan || 0),
        totalBelanja: Number(payload.totalBelanja || 0),
        tahap1Belanja: Number(payload.tahap1Belanja || 0),
        tahap2Belanja: Number(payload.tahap2Belanja || 0),
        tahunAnggaran: String(payload.tahunAnggaran || '2027'),
        npsn: String(payload.npsn || mockDb.masterSekolah.npsn || ''),
      };
    }
    case 'getIdentifikasiList': {
      const latestIrb =
        mockDb.lastIrbEntry ||
        (mockDb.irbList.length > 0
          ? {
              noUrut: String(mockDb.irbList.length),
              identifikasi: mockDb.irbList[mockDb.irbList.length - 1].identifikasi,
              skor: mockDb.irbList[mockDb.irbList.length - 1].skor,
              kategori: mockDb.irbList[mockDb.irbList.length - 1].kategori,
              akarMasalah: mockDb.irbList[mockDb.irbList.length - 1].refleksi,
              kegiatanBenahi: mockDb.irbList[mockDb.irbList.length - 1].kegiatanBenahi,
              tindakLanjut: mockDb.irbList[mockDb.irbList.length - 1].tindakLanjut,
            }
          : null);
      if (payload?.withLastEntry) {
        return {
          list: mockDb.raporList,
          lastEntry: latestIrb,
        };
      }
      return mockDb.raporList;
    }
    case 'saveIdentifikasiRapor': {
      const pushRow = (benahiStr: string, tindakStr: string) => {
        mockDb.irbList.push({
          identifikasi: String(payload.identifikasi || ''),
          skor: String(payload.skor || '-'),
          kategori: String(payload.kategori || '-'),
          refleksi: String(payload.refleksi || '-'),
          kegiatanBenahi: String(payload.kegiatanBenahi || '-'),
          inspirasiSpesifik: String(payload.inspirasiSpesifik || ''),
          inspirasiList: String(benahiStr || '')
            .split('\n')
            .map((s) => s.replace(/^\d+\.\s*/, '').trim())
            .filter(Boolean),
          padananRWList: ['04.06.02 - Peningkatan Kompetensi Guru'],
          tindakLanjut: tindakStr,
        });
      };
      pushRow(String(payload.benahi || ''), String(payload.tindakLanjut || 'Tidak'));
      if (payload.benahiTidakDianggarkan) {
        pushRow(
          String(payload.benahiTidakDianggarkan || ''),
          String(payload.tindakLanjutTidakDianggarkan || 'Tidak')
        );
      }

      let addedCount = 0;
      let skippedCount = 0;
      let skippedNonBudgetCount = 0;
      if (payload.autoSyncRkjp !== false) {
        const autoItems = Array.isArray(payload.rkjpAutoItems)
          ? (payload.rkjpAutoItems as Array<Record<string, unknown>>)
          : [];
        autoItems.forEach((item) => {
          const keg = String(item.kegiatanBenahi || payload.kegiatanBenahi || '');
          const penj = String(item.penjelasanImplementasi || item.inspirasiText || '');
          const arkasText = String(item.arkasText || '-');
          const biaya = String(item.membutuhkanBiaya || 'Tidak');
          if (biaya.toLowerCase() !== 'ya') {
            skippedNonBudgetCount++;
            return;
          }
          const resolved = resolveMockArkasMatch(arkasText, penj, String(item.kodeKegiatan || ''));
          const cleanPenj = extractArkasExplanationTail(penj, arkasText) || penj;
          const exists = mockDb.rkjpList.some(
            (r) =>
              r.kegiatanBenahi === keg &&
              r.kegiatanArkas.toLowerCase() === resolved.kegiatanArkas.toLowerCase()
          );
          if (exists) {
            skippedCount++;
          } else {
            addedCount++;
            mockDb.rkjpList.push({
              kegiatanBenahi: keg,
              penjelasan: cleanPenj,
              kegiatanArkas: resolved.kegiatanArkas,
              kodeKegiatan: resolved.kodeKegiatan || '04.06.02',
              programArkas: resolved.programArkas,
              snp: resolved.snp,
            });
          }
        });
      }

      mockDb.lastIrbEntry = {
        noUrut: String(mockDb.irbList.length),
        identifikasi: String(payload.identifikasi || ''),
        skor: String(payload.skor || '-'),
        kategori: String(payload.kategori || '-'),
        akarMasalah: String(payload.refleksi || '-'),
        kegiatanBenahi: String(payload.kegiatanBenahi || '-'),
        tindakLanjut: payload.benahiTidakDianggarkan
          ? 'Ya & Tidak'
          : String(payload.tindakLanjut || 'Tidak'),
      };

      return {
        status: 'Success',
        irbSaved: true,
        lastEntry: mockDb.lastIrbEntry,
        rkjpAddedCount: addedCount,
        rkjpSkippedCount: skippedCount,
        skippedNonBudgetCount,
        rkjpOverflowCount: 0,
      };
    }
    case 'syncIRBToRKJP': {
      let addedCount = 0;
      let skippedCount = 0;
      let skippedNonBudgetCount = 0;
      mockDb.irbList.forEach((irb) => {
        const tl = String(irb.tindakLanjut || '').toLowerCase();
        const butuhBiaya = !tl.startsWith('tidak') && tl.includes('dianggarkan') ? 'Ya' : 'Tidak';
        (irb.inspirasiList || []).forEach((insp) => {
          if (butuhBiaya !== 'Ya' || insp.toLowerCase().includes('(tidak dianggarkan)')) {
            skippedNonBudgetCount++;
            return;
          }
          const resolved = resolveMockArkasMatch(irb.padananRWList?.[0] || insp, insp);
          const cleanPenj = extractArkasExplanationTail(insp, irb.padananRWList?.[0] || '');
          const exists = mockDb.rkjpList.some(
            (r) =>
              r.kegiatanBenahi === irb.kegiatanBenahi &&
              (r.kegiatanArkas.toLowerCase() === resolved.kegiatanArkas.toLowerCase() ||
                r.penjelasan.toLowerCase().includes(cleanPenj.toLowerCase()))
          );
          if (exists) {
            skippedCount++;
          } else {
            addedCount++;
            mockDb.rkjpList.push({
              kegiatanBenahi: irb.kegiatanBenahi,
              penjelasan: cleanPenj || insp,
              kegiatanArkas: resolved.kegiatanArkas || extractShortArkasActivityTitle(insp),
              kodeKegiatan: resolved.kodeKegiatan || '04.06.02',
              programArkas: resolved.programArkas,
              snp: resolved.snp,
            });
          }
        });
      });
      return {
        status: 'Success',
        totalCandidates: addedCount + skippedCount,
        addedCount,
        skippedCount,
        skippedNonBudgetCount,
        overflowCount: 0,
      };
    }
    case 'getIRBForPetaBenahi':
      return {
        irbList: mockDb.irbList,
        snpRefList: mockDb.snpRefList,
        lastEntry: mockDb.lastPetaBenahiEntry,
      };
    case 'savePetaBenahiToRKJP': {
      const arkasText = String(payload.arkasText || '');
      const inspirasiText = String(payload.inspirasiText || '');
      const penjelasanImplementasi = String(
        payload.penjelasanImplementasi || inspirasiText || ''
      );
      const explicitCode = String(payload.kodeKegiatan || '').trim();
      const resolved = resolveMockArkasMatch(arkasText, inspirasiText, explicitCode);
      const resolvedKode = resolved.kodeKegiatan || explicitCode;
      mockDb.lastPetaBenahiEntry = {
        identifikasi: String(payload.identifikasi || ''),
        akarMasalah: String(payload.akarMasalah || ''),
        kegiatanBenahi: String(payload.kegiatanBenahi || ''),
        snp: String(payload.snp || resolved.snp || ''),
        inspirasiText,
        penjelasanImplementasi,
        membutuhkanBiaya: String(payload.membutuhkanBiaya || ''),
        arkasText,
        kodeKegiatan: resolvedKode,
      };
      if (payload.membutuhkanBiaya === 'Ya') {
        const cleanPenj =
          extractArkasExplanationTail(penjelasanImplementasi, arkasText) || penjelasanImplementasi;
        mockDb.rkjpList.push({
          kegiatanBenahi: String(payload.kegiatanBenahi || ''),
          penjelasan: cleanPenj,
          kegiatanArkas:
            resolved.kegiatanArkas ||
            extractShortArkasActivityTitle(inspirasiText) ||
            extractShortArkasActivityTitle(arkasText),
          kodeKegiatan: resolvedKode || '04.06.02',
          programArkas: resolved.programArkas,
          snp: String(payload.snp || resolved.snp || ''),
        });
      }
      return 'Berhasil';
    }
    case 'getDataForRKASForm': {
      const groupedMap = new Map<string, RkjpItem>();
      mockDb.rkjpList.forEach((rk) => {
        const resolved = resolveMockArkasMatch(rk.kegiatanArkas, rk.penjelasan, rk.kodeKegiatan);
        const matchingIrbs = mockDb.irbList.filter(
          (irb) => irb.kegiatanBenahi.toLowerCase() === rk.kegiatanBenahi.toLowerCase()
        );
        const swOpts = Array.from(
          new Set([
            ...(rk.penjelasanOptions || []),
            ...matchingIrbs.flatMap((irb) => irb.padananRWList || []),
          ].map((s) => String(s || '').trim()).filter(Boolean))
        );
        const rawPenj = String(rk.penjelasan || '').trim();
        const hasSep = /\r?\n|\s+—\s+|\s+–\s+/.test(rawPenj);
        const shortHead = extractShortArkasActivityTitle(rawPenj);
        const shortTitle =
          (hasSep && shortHead) ||
          extractShortArkasActivityTitle(rk.kegiatanArkas) ||
          resolved.kegiatanArkas ||
          rk.kegiatanBenahi;

        const baseOpt: SnpRefItem = {
          kode: resolved.kodeKegiatan || rk.kodeKegiatan || '',
          snp: resolved.snp || rk.snp || '',
          program: resolved.programArkas || rk.programArkas || '',
          uraian: shortTitle,
        };
        const rkjpOpts =
          rk.arkasOptions && rk.arkasOptions.length > 0 ? rk.arkasOptions : [baseOpt];

        const key = rk.kegiatanBenahi.trim().toLowerCase();
        const existing = groupedMap.get(key);
        if (!existing) {
          groupedMap.set(key, {
            kegiatanBenahi: rk.kegiatanBenahi,
            penjelasan: extractArkasExplanationTail(rk.penjelasan, '') || rk.penjelasan,
            penjelasanOptions: swOpts,
            arkasOptions: [...rkjpOpts],
            kegiatanArkas: shortTitle,
            kodeKegiatan: baseOpt.kode,
            programArkas: baseOpt.program,
            snp: baseOpt.snp,
          });
        } else {
          const seenOpt = new Set(
            (existing.arkasOptions || []).map((o) => `${o.uraian.toLowerCase()}||${o.kode}`)
          );
          rkjpOpts.forEach((opt) => {
            const k = `${opt.uraian.toLowerCase()}||${opt.kode}`;
            if (!seenOpt.has(k)) {
              seenOpt.add(k);
              existing.arkasOptions = [...(existing.arkasOptions || []), opt];
            }
          });
          const mergedSw = new Set([...(existing.penjelasanOptions || []), ...swOpts]);
          existing.penjelasanOptions = Array.from(mergedSw);
        }
      });
      return {
        rkjpList: Array.from(groupedMap.values()),
        uraianList: mockDb.uraianList,
        kodeReferensiList: mockDb.snpRefList,
        lastEntry: mockDb.lastLkaEntry,
      };
    }
    case 'saveLembarRKAS': {
      const months = Array.isArray(payload.bulanList) && payload.bulanList.length > 0
        ? payload.bulanList.map((m) => String(m || '').trim()).filter(Boolean)
        : payload.bulan
          ? [String(payload.bulan).trim()]
          : [];
      const monthCount = Math.max(1, months.length);
      const perBulanHarga = Number(payload.totalHarga) || 0;
      const tambah = perBulanHarga * monthCount;
      mockDb.grafik.raporPendidikan += tambah;
      mockDb.grafik.total += tambah;
      const tot = mockDb.grafik.total || 1;
      mockDb.grafik.persenPemeliharaan = Number(
        ((mockDb.grafik.pemeliharaan / tot) * 100).toFixed(1)
      );
      mockDb.grafik.persenBuku = Number(((mockDb.grafik.buku / tot) * 100).toFixed(1));
      mockDb.grafik.persenHonor = Number(((mockDb.grafik.honor / tot) * 100).toFixed(1));
      mockDb.grafik.persenRapor = Number(
        ((mockDb.grafik.raporPendidikan / tot) * 100).toFixed(1)
      );
      mockDb.grafik.persenLainnya = Number(((mockDb.grafik.lainnya / tot) * 100).toFixed(1));

      const resolvedSave = resolveMockArkasMatch(
        String(payload.kegiatanArkas || ''),
        String(payload.penjelasan || ''),
        String(payload.kodeKegiatan || '')
      );
      const cleanPenj =
        extractArkasExplanationTail(
          String(payload.penjelasan || ''),
          String(payload.kegiatanArkas || '')
        ) || String(payload.penjelasan || '');

      mockDb.lastLkaEntry = {
        kodeKegiatan: resolvedSave.kodeKegiatan || String(payload.kodeKegiatan || ''),
        kegiatanBenahi: String(payload.kegiatanBenahi || ''),
        penjelasan: cleanPenj,
        kegiatanArkas:
          resolvedSave.kegiatanArkas ||
          extractShortArkasActivityTitle(String(payload.kegiatanArkas || '')),
        uraianArkas: String(payload.uraianArkas || ''),
        bulan: months[months.length - 1] || String(payload.bulan || ''),
        bulanList: months,
        jumlahBarang: String(payload.jumlahBarang ?? ''),
        satuanBarang: String(payload.satuanBarang || ''),
        hargaSatuan: String(payload.hargaSatuan ?? ''),
        totalHarga: perBulanHarga,
      };
      return {
        status: 'Success',
        savedMonths: months,
        savedCount: months.length || 1,
        lastEntry: mockDb.lastLkaEntry,
        grafik: { ...mockDb.grafik },
      };
    }
    case 'clearTabelRKJPFromWeb': {
      const target = String(payload.target || 'all').trim().toLowerCase();
      const isResetPbdAll = target === 'all' || target === 'irb' || target === 'pbd';
      const shouldClearRkjp = isResetPbdAll || target === 'rkjp';
      const shouldClearArkas = isResetPbdAll || target === 'rkjp' || target === 'arkas';
      if (isResetPbdAll) {
        mockDb.irbList = [];
        mockDb.lastIrbEntry = null;
      }
      if (shouldClearRkjp) {
        mockDb.rkjpList = [];
        mockDb.lastPetaBenahiEntry = null;
      }
      if (shouldClearArkas) {
        mockDb.lastLkaEntry = null;
        mockDb.grafik.raporPendidikan = 0;
        mockDb.grafik.total =
          mockDb.grafik.pemeliharaan +
          mockDb.grafik.buku +
          mockDb.grafik.honor +
          mockDb.grafik.lainnya;
        const tot = mockDb.grafik.total || 1;
        mockDb.grafik.persenPemeliharaan = Number(
          ((mockDb.grafik.pemeliharaan / tot) * 100).toFixed(1)
        );
        mockDb.grafik.persenBuku = Number(((mockDb.grafik.buku / tot) * 100).toFixed(1));
        mockDb.grafik.persenHonor = Number(((mockDb.grafik.honor / tot) * 100).toFixed(1));
        mockDb.grafik.persenRapor = 0;
        mockDb.grafik.persenLainnya = Number(
          ((mockDb.grafik.lainnya / tot) * 100).toFixed(1)
        );
      }
      return 'Berhasil';
    }
    case 'getDownloadLinks':
      return {
        supportsPrivateDownload: false,
        irb: { pdf: '#demo-pdf-irb', xlsx: '#demo-xlsx-irb' },
        rkjp: { pdf: '#demo-pdf-rkjp', xlsx: '#demo-xlsx-rkjp' },
        arkas: { pdf: '#demo-pdf-arkas', xlsx: '#demo-xlsx-arkas' },
        honor: { pdf: '#demo-pdf-honor', xlsx: '#demo-xlsx-honor' },
        kegiatanGugus: { pdf: '#demo-pdf-gugus', xlsx: '#demo-xlsx-gugus' },
        buku: { pdf: '#demo-pdf-buku', xlsx: '#demo-xlsx-buku' },
        sarpras: { pdf: '#demo-pdf-sarpras', xlsx: '#demo-xlsx-sarpras' },
      } satisfies ArbDownloadLinks;
    case 'downloadDocumentFile':
      throw new Error('Hubungkan Database aktif untuk mengunduh dokumen PDF/Excel.');
    case 'saveAnalisisHonor':
    case 'clearAnalisisHonor':
    case 'saveAnalisisGugus':
    case 'clearAnalisisLombaGugus':
    case 'saveAnalisisBuku':
    case 'clearAnalisisBuku':
    case 'saveAnalisisSarpras':
    case 'clearAnalisisSarpras':
      return 'Success';
    case 'saveAnalisisWorkshop': {
      const targetRow = Number(payload.rowNumber);
      const jmlPeserta =
        payload.jumlahPeserta !== '' && payload.jumlahPeserta !== undefined
          ? Number(payload.jumlahPeserta) || 0
          : '';
      const biaya =
        payload.biayaPeserta !== '' && payload.biayaPeserta !== undefined
          ? Number(payload.biayaPeserta) || 0
          : '';
      const jmlKegiatan =
        payload.jumlahKegiatan !== '' && payload.jumlahKegiatan !== undefined
          ? Number(payload.jumlahKegiatan) || 1
          : 1;
      const total =
        jmlPeserta !== '' && biaya !== '' ? Number(jmlPeserta) * Number(biaya) * jmlKegiatan : 0;
      const existingIdx = targetRow
        ? mockDb.workshopList.findIndex((w) => w.rowNumber === targetRow)
        : mockDb.workshopList.findIndex(
            (w) => w.nama.toLowerCase() === String(payload.namaKegiatan || '').trim().toLowerCase()
          );
      const nextItem: AnalisisWorkshopItem = {
        rowNumber: targetRow || 51 + mockDb.workshopList.length,
        no: existingIdx >= 0 ? mockDb.workshopList[existingIdx].no : mockDb.workshopList.length + 1,
        nama: String(payload.namaKegiatan || ''),
        peserta: String(payload.pesertaKegiatan || ''),
        bentuk: String(payload.bentukKegiatan || ''),
        jumlahKegiatan: jmlKegiatan,
        jumlahPeserta: jmlPeserta,
        biayaPeserta: biaya,
        jumlahTotal: total,
        waktuPelaksanaan: String(payload.waktuPelaksanaan || ''),
        kodeKegiatan: String(payload.kodeKegiatan || ''),
      };
      if (existingIdx >= 0) {
        mockDb.workshopList[existingIdx] = nextItem;
      } else {
        mockDb.workshopList.push(nextItem);
      }
      return 'Success';
    }
    case 'clearAnalisisWorkshopGugus':
      mockDb.workshopList = mockDb.workshopList.map((w) => ({
        ...w,
        jumlahPeserta: '',
        jumlahTotal: '',
        waktuPelaksanaan: '',
      }));
      return 'Success';
    case 'getDataForAnalisisGugus':
      return { lombaMap: mockDb.lombaMap, kodeList: mockDb.kodeList } satisfies AnalisisGugusData;
    case 'getDataForAnalisisWorkshop': {
      const dianggarkan = mockDb.workshopList.reduce(
        (sum, w) => sum + (Number(w.jumlahTotal) || 0),
        0
      );
      const targetAnggaran = 1500000;
      return {
        items: mockDb.workshopList.map((w, idx) => ({
          ...w,
          rowNumber: w.rowNumber ?? 51 + idx,
          no: w.no ?? idx + 1,
        })),
        anggaranWorkshop: targetAnggaran,
        dianggarkan,
        targetAnggaran: targetAnggaran - dianggarkan,
      } satisfies AnalisisWorkshopData;
    }
    case 'changeUserPassword':
    case 'gantiPasswordSekolah': {
      const username = String(payload.username || '').trim();
      const passLama = String(payload.passLama || '').trim();
      const passBaru = String(payload.passBaru || '').trim();
      if (!username) {
        return { success: false, message: 'Username akun wajib diisi.' };
      }
      if (!passLama) {
        return { success: false, message: 'Password lama wajib diisi.' };
      }
      if (passBaru.length < 4) {
        return { success: false, message: 'Password baru minimal 4 karakter.' };
      }
      return {
        success: true,
        username,
        message: 'Password simulasi berhasil diperbarui (Mode Demo).',
      };
    }
    case 'getSnpChartData': {
      const defs = [
        { key: 'skl', label: 'Standar Kompetensi Lulusan', shortLabel: 'Kompetensi Lulusan' },
        { key: 'isi', label: 'Standar Isi', shortLabel: 'Standar Isi' },
        { key: 'proses', label: 'Standar Proses', shortLabel: 'Standar Proses' },
        { key: 'penilaian', label: 'Standar Penilaian Pendidikan', shortLabel: 'Penilaian Pendidikan' },
        { key: 'ptk', label: 'Standar Pendidik dan Tenaga Kependidikan', shortLabel: 'Pendidik & Tendik' },
        { key: 'sarpras', label: 'Standar Sarana dan Prasarana', shortLabel: 'Sarana & Prasarana' },
        { key: 'pengelolaan', label: 'Standar Pengelolaan', shortLabel: 'Pengelolaan' },
        { key: 'pembiayaan', label: 'Standar Pembiayaan', shortLabel: 'Pembiayaan' },
      ];
      const buckets: Record<string, ArbSnpBucketItem> = {};
      defs.forEach((d) => {
        buckets[d.key] = {
          key: d.key,
          label: d.label,
          shortLabel: d.shortLabel,
          totalCount: 0,
          costCount: 0,
          nonCostCount: 0,
          totalBudget: 0,
          rkasItemCount: 0,
          percentCount: 0,
          percentBudget: 0,
          activities: [],
        };
      });

      const resolveMockSnp = (item: RkjpItem): string => {
        const ref = mockDb.snpRefList.find(
          (r) =>
            (item.kodeKegiatan && r.kode === item.kodeKegiatan) ||
            r.uraian.toLowerCase() === item.kegiatanArkas.toLowerCase()
        );
        const raw = `${ref?.snp || ''} ${item.penjelasan} ${item.kegiatanArkas}`.toLowerCase();
        if (raw.includes('pendidik') || raw.includes('tenaga kependidikan') || raw.includes('04.')) return 'ptk';
        if (raw.includes('sarana') || raw.includes('prasarana') || raw.includes('perpustakaan') || raw.includes('03.03') || raw.includes('05.')) return 'sarpras';
        if (raw.includes('asesmen') || raw.includes('evaluasi') || raw.includes('penilaian') || raw.includes('08.')) return 'penilaian';
        if (raw.includes('lulusan')) return 'skl';
        if (raw.includes('standar isi')) return 'isi';
        if (raw.includes('proses')) return 'proses';
        if (raw.includes('pengelolaan')) return 'pengelolaan';
        if (raw.includes('pembiayaan')) return 'pembiayaan';
        return 'proses';
      };

      mockDb.rkjpList.forEach((item, idx) => {
        const key = resolveMockSnp(item);
        const b = buckets[key] || buckets.proses;
        const matchedBudget =
          key === 'ptk'
            ? Math.round(mockDb.grafik.raporPendidikan * 0.45)
            : key === 'sarpras'
            ? Math.round(mockDb.grafik.raporPendidikan * 0.35)
            : key === 'penilaian'
            ? Math.round(mockDb.grafik.raporPendidikan * 0.2)
            : 0;
        const needsCost = matchedBudget > 0 || Boolean(item.kodeKegiatan);
        b.totalCount += 1;
        if (needsCost) b.costCount += 1;
        else b.nonCostCount += 1;
        b.totalBudget += matchedBudget;
        if (matchedBudget > 0) b.rkasItemCount += 1;
        b.activities.push({
          rowNumber: 10 + idx,
          identifikasi: idx === 0 ? 'A.2 Kemampuan Numerasi' : idx === 1 ? 'A.1 Kemampuan Literasi' : 'D.1 Kualitas Pembelajaran',
          akarMasalah: item.kegiatanBenahi,
          kegiatanBenahi: item.kegiatanBenahi,
          penjelasan: item.penjelasan,
          arkasText: item.kegiatanArkas,
          membutuhkanBiaya: needsCost,
          totalBudget: matchedBudget,
          rkasItemCount: matchedBudget > 0 ? 1 : 0,
        });
      });

      const standards = defs.map((d) => buckets[d.key]);
      const totalActivities = standards.reduce((acc, s) => acc + s.totalCount, 0);
      const costActivities = standards.reduce((acc, s) => acc + s.costCount, 0);
      const nonCostActivities = standards.reduce((acc, s) => acc + s.nonCostCount, 0);
      const totalBudget = standards.reduce((acc, s) => acc + s.totalBudget, 0);
      const filledStandards = standards.filter((s) => s.totalCount > 0 || s.totalBudget > 0).length;

      standards.forEach((s) => {
        s.percentCount = totalActivities > 0 ? Number(((s.totalCount / totalActivities) * 100).toFixed(1)) : 0;
        s.percentBudget = totalBudget > 0 ? Number(((s.totalBudget / totalBudget) * 100).toFixed(1)) : 0;
      });

      return {
        filledStandards,
        totalStandards: 8,
        totalActivities,
        costActivities,
        nonCostActivities,
        totalBudget,
        standards,
      } satisfies ArbSnpChartData;
    }
    case 'getRktDocumentData': {
      const arkasAggMap = new Map<
        string,
        { kegiatanBenahi: string; kodeKegiatan: string; months: string[]; totalBudget: number }
      >();
      mockDb.rkjpList.forEach((rk, idx) => {
        const key = `${rk.kegiatanBenahi}||${rk.kodeKegiatan || ''}`;
        if (!arkasAggMap.has(key)) {
          const sampleMonths =
            idx === 0
              ? ['Juli', 'Agustus', 'September']
              : idx === 1
              ? ['Agustus', 'Oktober', 'November']
              : ['September', 'Januari'];
          const sampleBudget =
            idx === 0
              ? Math.round(mockDb.grafik.raporPendidikan * 0.45)
              : idx === 1
              ? Math.round(mockDb.grafik.raporPendidikan * 0.35)
              : 0;
          arkasAggMap.set(key, {
            kegiatanBenahi: rk.kegiatanBenahi,
            kodeKegiatan: rk.kodeKegiatan || '',
            months: sampleMonths,
            totalBudget: sampleBudget,
          });
        }
      });

      const irbItems = mockDb.irbList.map((irb, idx) => ({
        no: String(idx + 1),
        identifikasi: irb.identifikasi,
        skor: irb.skor,
        kategori: irb.kategori,
        akarMasalah: irb.refleksi,
        kegiatanBenahi: irb.kegiatanBenahi,
        benahiList: irb.inspirasiList || [],
        tindakLanjut: irb.tindakLanjut,
      }));

      const rkjpItems = mockDb.rkjpList.map((rk) => {
        const ref = mockDb.snpRefList.find(
          (r) =>
            (rk.kodeKegiatan && r.kode === rk.kodeKegiatan) ||
            r.uraian.toLowerCase() === rk.kegiatanArkas.toLowerCase()
        );
        return {
          identifikasi:
            irbItems[0]?.identifikasi || 'A.2 Kemampuan Numerasi',
          akarMasalah: irbItems[0]?.akarMasalah || rk.kegiatanBenahi,
          kegiatanBenahi: rk.kegiatanBenahi,
          snp: rk.snp || ref?.snp || 'Standar Proses',
          penjelasan: rk.penjelasan,
          membutuhkanBiaya: 'Ya',
          arkasText: rk.kegiatanArkas,
          kodeKegiatan: rk.kodeKegiatan || ref?.kode || '',
        };
      });

      const raporSummary = mockDb.raporList.map((r, idx) => {
        const m = String(r.identifikasi || '').match(/^([A-Z]\.\d+(?:\.\d+)?)\b\s*(.*)$/i);
        return {
          kode: m ? m[1].toUpperCase() : String(idx + 1),
          identifikasi: m && m[2] ? m[2].trim() : r.identifikasi,
          capaian: r.capaian || '-',
          skor: r.skor || '-',
          skorLalu: '-',
          delta: '-',
          label: r.kategoriAP || '-',
          akarMasalah: r.akarMasalah || '-',
          kegiatanBenahi: r.kegiatanBenahi || '-',
          inspirasiSpesifik: r.inspirasiSpesifik || '',
        };
      });

      const totalPaguDemo = mockDb.grafik.raporPendidikan || 116977100;
      const demoT1 = Math.round(totalPaguDemo / 2);
      const demoT2 = totalPaguDemo - demoT1;
      const demoBelanjaRows = [
        {
          kodeKegiatan: '02.02.01',
          kodeRekening: '5.1.02.01.01.0024',
          jenisBelanja: 'Belanja Operasi' as const,
          komponen: 'Pengembangan Perpustakaan',
          programKegiatan: 'Kegiatan Pemberdayaan Perpustakaan Terutama Untuk Pengembangan Minat Baca Peserta Didik',
          uraianItems: ['Buku Tulis-Isi 58 Lembar, 10 Pcs', 'Double Tape Ukuran 1 Inch'],
          itemCount: 2,
          tahap1: Math.round(demoT1 * 0.12),
          tahap2: Math.round(demoT2 * 0.1),
          jumlah: Math.round(demoT1 * 0.12) + Math.round(demoT2 * 0.1),
          sumberDana: 'BOSP Reguler',
        },
        {
          kodeKegiatan: '02.03.01',
          kodeRekening: '5.1.02.01.01.0025',
          jenisBelanja: 'Belanja Operasi' as const,
          komponen: 'Pembelajaran & Ekstrakurikuler',
          programKegiatan: 'Penyusunan Kurikulum',
          uraianItems: ['Kertas HVS A4 80 Gsm', 'Kertas HVS F4 80 Gsm'],
          itemCount: 2,
          tahap1: Math.round(demoT1 * 0.25),
          tahap2: 0,
          jumlah: Math.round(demoT1 * 0.25),
          sumberDana: 'BOSP Reguler',
        },
        {
          kodeKegiatan: '03.03.02',
          kodeRekening: '5.1.02.02.01.0003',
          jenisBelanja: 'Belanja Operasi' as const,
          komponen: 'Pembelajaran & Ekstrakurikuler',
          programKegiatan: 'Pengembangan Kegiatan Literasi dan Numerasi',
          uraianItems: ['Honorarium Narasumber / Pembahas'],
          itemCount: 1,
          tahap1: 0,
          tahap2: Math.round(demoT2 * 0.28),
          jumlah: Math.round(demoT2 * 0.28),
          sumberDana: 'BOSP Reguler',
        },
        {
          kodeKegiatan: '05.08.02',
          kodeRekening: '5.2.02.05.02.0006',
          jenisBelanja: 'Belanja Modal' as const,
          komponen: 'Pemeliharaan Sarana Prasarana',
          programKegiatan: 'Pengadaan Alat Multimedia Pembelajaran',
          uraianItems: ['Sound System - 1 Unit Mixer, 2 Speaker 10 inch'],
          itemCount: 1,
          tahap1: Math.round(demoT1 * 0.15),
          tahap2: 0,
          jumlah: Math.round(demoT1 * 0.15),
          sumberDana: 'BOSP Reguler',
        },
        {
          kodeKegiatan: '07.12.02',
          kodeRekening: '5.1.02.02.01.0013',
          jenisBelanja: 'Belanja Operasi' as const,
          komponen: 'Pembayaran Honor & Rutin',
          programKegiatan: 'Pembayaran Honor Tenaga Kependidikan',
          uraianItems: ['Honor Tenaga Kependidikan'],
          itemCount: 1,
          tahap1: Math.round(demoT1 * 0.48),
          tahap2: Math.round(demoT2 * 0.62),
          jumlah: Math.round(demoT1 * 0.48) + Math.round(demoT2 * 0.62),
          sumberDana: 'BOSP Reguler',
        },
      ];
      const op1 = demoBelanjaRows
        .filter((r) => r.jenisBelanja === 'Belanja Operasi')
        .reduce((s, r) => s + r.tahap1, 0);
      const op2 = demoBelanjaRows
        .filter((r) => r.jenisBelanja === 'Belanja Operasi')
        .reduce((s, r) => s + r.tahap2, 0);
      const md1 = demoBelanjaRows
        .filter((r) => r.jenisBelanja === 'Belanja Modal')
        .reduce((s, r) => s + r.tahap1, 0);
      const md2 = demoBelanjaRows
        .filter((r) => r.jenisBelanja === 'Belanja Modal')
        .reduce((s, r) => s + r.tahap2, 0);
      const belTot = op1 + op2 + md1 + md2;
      const selTot = totalPaguDemo - belTot;

      return {
        supportsRktPdf: false,
        master: { ...mockDb.masterSekolah },
        irbItems,
        rkjpItems,
        arkasAgg: Array.from(arkasAggMap.values()),
        arkasSheetData: {
          hasSheet: true,
          revenues: [
            {
              kode: '4.3.1.01',
              sumberDana: 'Dana BOSP Reguler',
              uraian: 'Penyaluran Dana BOSP Reguler sesuai pagu Tahun Anggaran 2027',
              tahap1: demoT1,
              tahap2: demoT2,
              jumlah: totalPaguDemo,
            },
          ],
          belanjaRows: demoBelanjaRows,
          summary: {
            tahunAnggaran: '2027',
            pendapatanTahap1: demoT1,
            pendapatanTahap2: demoT2,
            pendapatanTotal: totalPaguDemo,
            operasiPersen: `${belTot > 0 ? (((op1 + op2) / belTot) * 100).toFixed(1).replace('.', ',') : '0'}%`,
            operasiTahap1: op1,
            operasiTahap2: op2,
            operasiTotal: op1 + op2,
            modalPersen: `${belTot > 0 ? (((md1 + md2) / belTot) * 100).toFixed(1).replace('.', ',') : '0'}%`,
            modalTahap1: md1,
            modalTahap2: md2,
            modalTotal: md1 + md2,
            belanjaTahap1: op1 + md1,
            belanjaTahap2: op2 + md2,
            belanjaTotal: belTot,
            selisihTahap1: demoT1 - (op1 + md1),
            selisihTahap2: demoT2 - (op2 + md2),
            selisihTotal: selTot,
            statusKeseimbangan:
              selTot === 0
                ? 'SEIMBANG'
                : selTot > 0
                ? 'BELUM SEIMBANG (SISA PAGU)'
                : 'BELUM SEIMBANG (DEFISIT)',
          },
        },
        gtkTotal: 9,
        sarprasItems: [
          {
            jenisAlat: 'Ruang Kelas',
            jumlahBaik: 6,
            jumlahRusakRingan: 0,
            jumlahRusakBerat: 0,
            kebutuhanIdeal: 6,
          },
          {
            jenisAlat: 'Laptop Chromebook ANBK',
            jumlahBaik: 15,
            jumlahRusakRingan: 1,
            jumlahRusakBerat: 0,
            kebutuhanIdeal: 16,
          },
        ],
        siswaEstimate: 168,
        kotaTitimangsa: String(mockDb.masterSekolah.kabupaten || '')
          .replace(/^(kabupaten|kab\.?|kota)\s+/i, '')
          .trim(),
        raporSummary,
      };
    }
    case 'downloadRktPdf':
      throw new Error(
        'Konversi PDF server tidak aktif pada Mode Demo. Gunakan fitur cetak PDF dari browser.'
      );
    default:
      return 'OK';
  }
}

export interface ArbGasCallOptions {
  gasApiUrl?: string;
  token?: string;
  forceDemo?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function callArbGasApi<T>(
  action: string,
  payload: Record<string, unknown> = {},
  options: ArbGasCallOptions = {}
): Promise<T> {
  const cfg = getArbGasConfig();
  const useDemo = options.forceDemo ?? cfg.isDemoMode ?? false;
  const targetUrl = (options.gasApiUrl ?? cfg.gasApiUrl ?? '').trim();

  if (useDemo || !targetUrl || !targetUrl.startsWith('http')) {
    return (await handleMockArbApi(action, payload)) as T;
  }

  if (targetUrl.endsWith('/dev')) {
    throw new Error('URL koneksi Database tidak valid.');
  }

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutMs = options.timeoutMs ?? 15000;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action,
        payload,
        token: options.token ?? cfg.apiSecretToken ?? '',
      }),
    });
  } catch (err) {
    if (options.signal?.aborted) {
      throw new DOMException('Permintaan dibatalkan.', 'AbortError');
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      const sec = Math.max(1, Math.round(timeoutMs / 1000));
      throw new Error(
        `Koneksi ke Database terlalu lama (timeout ${sec} detik). Silakan tekan "Sinkronkan Data" untuk mencoba ulang.`
      );
    }
    throw new Error(
      `Gagal terhubung ke Database (${
        err instanceof Error ? err.message : 'CORS/Jaringan'
      }). Pastikan URL koneksi aktif dan dapat diakses.`
    );
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Gagal menghubungi Database.`);
  }

  const rawText = (await response.text()).trim();
  if (!rawText) {
    throw new Error('Server Database mengembalikan respons kosong.');
  }

  if (rawText.startsWith('<')) {
    throw new Error(
      'Database mengembalikan halaman HTML/Login (bukan JSON). Pastikan izin akses Database sudah diaktifkan.'
    );
  }

  let json: { status?: string; data?: T; message?: string };
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new Error('Format respons dari server bukan JSON yang valid.');
  }

  if (json.status === 'error') {
    throw new Error(json.message || 'Terjadi kesalahan pada server Database.');
  }

  if (action === 'clearTabelRKJPFromWeb') {
    const target = String(payload.target || 'all').trim().toLowerCase();
    if (['all', 'irb', 'pbd', 'rkjp', 'arkas'].includes(target)) {
      try {
        localStorage.removeItem(`arb_lka_last_${targetUrl}`);
        if (target !== 'arkas') {
          localStorage.removeItem(`arb_peta_benahi_last_${targetUrl}`);
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  return json.data as T;
}

export async function pingArbEndpoint(gasApiUrl: string): Promise<{ success: boolean; message: string }> {
  try {
    const nama = await callArbGasApi<string>('getNamaSekolahMaster', {}, { gasApiUrl, timeoutMs: 12000 });
    return {
      success: true,
      message: `Terhubung ke ARB & RKAS (${nama || 'Sekolah aktif'}).`,
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi endpoint ARB.',
    };
  }
}

export type {
  AnalisisGugusData,
  AnalisisLocks,
  AnalisisWorkshopData,
  AnalisisWorkshopItem,
  ArbDownloadLinks,
  ArbGrafikProporsi,
  IrbRecordItem,
  LastLkaEntry,
  LastPetaBenahiEntry,
  MasterSekolahData,
  RaporIdentifikasiItem,
  RkjpItem,
  SnpRefItem,
};
