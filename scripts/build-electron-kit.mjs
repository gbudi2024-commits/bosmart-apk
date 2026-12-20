import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const rootDir = process.cwd();
const offlineSuitePath = path.join(rootDir, 'public', 'gmf-desktop-offline.html');
const kitDir = path.join(rootDir, 'dist-electron-kit');
const zipOutPath = path.join(rootDir, 'public', 'gmf-desktop-electron.zip');

if (!fs.existsSync(offlineSuitePath)) {
  console.error('File public/gmf-desktop-offline.html belum tersedia. Jalankan build:suite terlebih dahulu.');
  process.exit(1);
}

const mainJs = `const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Give Me Five - Aplikasi Desktop Sekolah (Offline)',
    autoHideMenuBar: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const menu = Menu.buildFromTemplate([
    {
      label: 'Aplikasi',
      submenu: [
        { label: 'Muat Ulang', accelerator: 'Ctrl+R', click: () => win.reload() },
        { label: 'Cetak / PDF', accelerator: 'Ctrl+P', click: () => win.webContents.print() },
        { type: 'separator' },
        { label: 'Keluar', accelerator: 'Alt+F4', click: () => app.quit() },
      ],
    },
    {
      label: 'Tampilan',
      submenu: [
        { role: 'zoomIn', label: 'Perbesar' },
        { role: 'zoomOut', label: 'Perkecil' },
        { role: 'resetZoom', label: 'Ukuran Normal' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Layar Penuh' },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);

  win.loadFile(path.join(__dirname, 'app.html'));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;

const electronPkg = JSON.stringify(
  {
    name: 'givemefive-sekolah-desktop',
    version: '1.0.0',
    description: 'Aplikasi Desktop & Offline BOSMART, ARB & RKAS 2027, dan Cendekia Library',
    main: 'main.js',
    scripts: {
      start: 'electron .',
      'dist:win': 'electron-builder --win nsis portable',
    },
    devDependencies: {
      electron: '^33.2.0',
      'electron-builder': '^25.1.8',
    },
    build: {
      appId: 'id.givemefive.sekolah.desktop',
      productName: 'Give Me Five Sekolah',
      files: ['main.js', 'app.html', 'package.json'],
      win: {
        target: ['nsis', 'portable'],
      },
      nsis: {
        oneClick: false,
        allowToChangeInstallationDirectory: true,
      },
    },
  },
  null,
  2
);

const runBat = `@echo off
title Give Me Five Desktop Sekolah
cd /d "%~dp0"
if not exist node_modules (
  echo Menginstal komponen desktop pertama kali...
  call npm install
)
call npm start
`;

const buildExeBat = `@echo off
title Build Installer EXE - Give Me Five Sekolah
cd /d "%~dp0"
echo Memasang dependensi Electron...
call npm install
echo Membangun file .EXE Windows (Installer & Portable)...
call npm run dist:win
echo Selesai! Cek folder "dist" di dalam direktori ini.
pause
`;

const readmeTxt = `GIVE ME FIVE - DESKTOP SUITE (.EXE BUILDER)
Berisi 3 Aplikasi Sekolah (BOSMART + ARB & RKAS 2027 + Cendekia Library)

CARA 1 — TANPA INSTALL NODE.JS (LANGSUNG OFFLINE):
- Cukup klik 2x file "app.html" untuk membuka langsung di browser laptop
  meskipun tanpa internet.

CARA 2 — JALANKAN SEBAGAI APLIKASI DESKTOP WINDOWS / BUAT FILE .EXE:
1. Pastikan Node.js (https://nodejs.org) sudah terpasang di Windows.
2. Untuk langsung membuka jendela desktop: klik 2x "JALANKAN-DESKTOP.bat".
3. Untuk menghasilkan file installer ".exe" asli: klik 2x "BUILD-JADI-EXE.bat".
   Hasil installer & versi portable ".exe" akan muncul di folder "dist".

Tips Keamanan Data Offline:
Gunakan tombol "Offline & Backup -> Ekspor Cadangan (.json)" secara berkala
untuk menyimpan salinan data ke flashdisk atau Google Drive.
`;

fs.mkdirSync(kitDir, { recursive: true });
const entries = [
  { name: 'package.json', data: Buffer.from(electronPkg, 'utf8') },
  { name: 'main.js', data: Buffer.from(mainJs, 'utf8') },
  { name: 'app.html', data: fs.readFileSync(offlineSuitePath) },
  { name: 'JALANKAN-DESKTOP.bat', data: Buffer.from(runBat.replace(/\n/g, '\r\n'), 'utf8') },
  { name: 'BUILD-JADI-EXE.bat', data: Buffer.from(buildExeBat.replace(/\n/g, '\r\n'), 'utf8') },
  { name: 'CARA-PAKAI.txt', data: Buffer.from(readmeTxt.replace(/\n/g, '\r\n'), 'utf8') },
];

for (const e of entries) {
  fs.writeFileSync(path.join(kitDir, e.name), e.data);
}

// Pure Node PKZIP builder (DEFLATE)
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(fileEntries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of fileEntries) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const raw = file.data;
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const crc = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBuf, compressed);
    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(fileEntries.length, 8);
  eocd.writeUInt16LE(fileEntries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

const zipBuffer = buildZip(entries);
fs.writeFileSync(zipOutPath, zipBuffer);
const sizeKb = (zipBuffer.length / 1024).toFixed(1);
console.log(`Paket Desktop Electron (.zip) berhasil dibuat (${sizeKb} KB): ${zipOutPath}`);
