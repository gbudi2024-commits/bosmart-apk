import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  CookingPot,
  Download,
  FileArchive,
  FileSearch,
  FileSpreadsheet,
  FileUp,
  GitCompare,
  Image as ImageIcon,
  ImagePlus,
  KeyRound,
  LogOut,
  PenTool,
  PieChart,
  Receipt,
  School,
  Store,
  Users,
} from 'lucide-react';
import { BosmartLogo } from './BosmartLogo';

interface SidebarProps {
  schoolName: string;
  onImportBku: (file: File) => void;
  onImportRapbs: (file: File) => void;
  onImportPtk: (file: File) => void;
  onUploadKop: (file: File) => void;
  onOpenRekonsiliasi: () => void;
  onOpenTaxRecap: () => void;
  onOpenComponentUsage: () => void;
  onOpenDataEnrichment: () => void;
  onOpenShopProfile: () => void;
  onOpenMenuMakan: () => void;
  onOpenIdentitas: () => void;
  onOpenSignatures: () => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  schoolName,
  onImportBku,
  onImportRapbs,
  onImportPtk,
  onUploadKop,
  onOpenRekonsiliasi,
  onOpenTaxRecap,
  onOpenComponentUsage,
  onOpenDataEnrichment,
  onOpenShopProfile,
  onOpenMenuMakan,
  onOpenIdentitas,
  onOpenSignatures,
  onOpenChangePassword,
  onLogout,
}) => {
  const [laporanOpen, setLaporanOpen] = useState(false);
  const [showBackupButton, setShowBackupButton] = useState(
    () => new URLSearchParams(window.location.search).get('backup') === '1'
  );
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setShowBackupButton((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    try {
      const res = await fetch('/bosmart-backup.html', { cache: 'no-store' });
      const htmlText = await res.text();
      if (!res.ok || htmlText.length < 50000) {
        throw new Error('File backup belum tersedia.');
      }
      const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bosmart-backup.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      const a = document.createElement('a');
      a.href = '/bosmart-backup.html';
      a.download = 'bosmart-backup.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    handler: (file: File) => void
  ) => {
    const file = e.target.files?.[0];
    if (file) handler(file);
    e.target.value = '';
  };

  return (
    <aside className="w-full lg:w-64 xl:w-72 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-4 sm:p-5 xl:p-6 flex flex-col justify-between shrink-0">
      <div className="space-y-6">
        <div
          className="flex items-center gap-3 select-none"
          onDoubleClick={() => setShowBackupButton((prev) => !prev)}
        >
          <div className="p-1.5 bg-slate-50 border border-slate-100 rounded-xl shrink-0">
            <BosmartLogo className="h-10 w-10" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">
              BOSMART 2026
            </h1>
            <p className="text-[11px] text-slate-500 truncate" title={schoolName}>
              {schoolName || 'BOS Management & Reporting'}
            </p>
          </div>
        </div>

        <hr className="border-slate-100" />

        <div className="space-y-3">
          <p className="text-[11px] font-semibold text-slate-400 px-1">Aksi Utama</p>
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
            <label className="w-full px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer whitespace-nowrap">
              <FileUp className="w-4 h-4 text-indigo-100 shrink-0" />
              <span>Impor BKU</span>
              <input
                type="file"
                className="hidden"
                accept=".xlsx,.xls"
                onChange={(e) => handleFileChange(e, onImportBku)}
              />
            </label>

            <label className="w-full px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer whitespace-nowrap">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Impor RAPBS</span>
              <input
                type="file"
                className="hidden"
                accept=".xlsx,.xls"
                onChange={(e) => handleFileChange(e, onImportRapbs)}
              />
            </label>

            <label className="w-full px-3.5 py-2.5 bg-cyan-50 hover:bg-cyan-100/80 text-cyan-800 border border-cyan-200 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer whitespace-nowrap">
              <Users className="w-4 h-4 text-cyan-600 shrink-0" />
              <span>Impor Daftar PTK</span>
              <input
                type="file"
                className="hidden"
                accept=".xlsx,.xls"
                onChange={(e) => handleFileChange(e, onImportPtk)}
              />
            </label>

            <label className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer whitespace-nowrap">
              <ImageIcon className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Upload Header</span>
              <input
                type="file"
                className="hidden"
                accept="image/png,image/jpeg,image/jpg"
                onChange={(e) => handleFileChange(e, onUploadKop)}
              />
            </label>

            <a
              href="https://drive.google.com/uc?export=download&id=1HkEYsydQCzBbln-0vjrDJCGCKsbQPS0c"
              target="_blank"
              rel="noopener noreferrer"
              className="col-span-2 lg:col-span-1 w-full px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-medium flex items-center gap-2.5 transition whitespace-nowrap"
            >
              <FileArchive className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Unduh Template (.zip)</span>
            </a>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-400 px-1">Pengaturan & Fitur</p>
          <nav className="flex flex-col gap-1">
            <div>
              <button
                type="button"
                onClick={() => setLaporanOpen((prev) => !prev)}
                className={`w-full px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition text-left cursor-pointer ${
                  laporanOpen
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'hover:bg-slate-50 text-slate-700 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <BarChart3
                    className={`w-4 h-4 shrink-0 ${laporanOpen ? 'text-indigo-600' : 'text-slate-400'}`}
                  />
                  <span>Laporan</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    laporanOpen ? 'rotate-180 text-indigo-600' : 'text-slate-400'
                  }`}
                />
              </button>

              {laporanOpen && (
                <div className="mt-1 ml-3 pl-3 border-l border-slate-200 flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={onOpenRekonsiliasi}
                    className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-lg text-xs font-medium flex items-center gap-2.5 transition text-left cursor-pointer"
                  >
                    <GitCompare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Rekonsiliasi</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenTaxRecap}
                    className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-lg text-xs font-medium flex items-center gap-2.5 transition text-left cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                    <span>Rekap Pajak</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenComponentUsage}
                    className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-lg text-xs font-medium flex items-center gap-2.5 transition text-left cursor-pointer"
                  >
                    <PieChart className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                    <span>Penggunaan</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenDataEnrichment}
                    className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-lg text-xs font-medium flex items-center gap-2.5 transition text-left cursor-pointer"
                  >
                    <FileSearch className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Data Enrichment</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenShopProfile}
              className="w-full px-3.5 py-2 hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-medium flex items-center gap-3 transition text-left cursor-pointer"
            >
              <Store className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Profil Toko</span>
            </button>

            <button
              type="button"
              onClick={onOpenMenuMakan}
              className="w-full px-3.5 py-2 hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-medium flex items-center gap-3 transition text-left cursor-pointer"
            >
              <CookingPot className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Menu Makan</span>
            </button>

            <button
              type="button"
              onClick={onOpenIdentitas}
              className="w-full px-3.5 py-2 hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-medium flex items-center gap-3 transition text-left cursor-pointer"
            >
              <School className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Identitas Sekolah</span>
            </button>

            <button
              type="button"
              onClick={onOpenSignatures}
              className="w-full px-3.5 py-2 hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-medium flex items-center gap-3 transition text-left cursor-pointer"
            >
              <PenTool className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Tanda Tangan</span>
            </button>

            {showBackupButton && (
              <button
                type="button"
                disabled={downloadingBackup}
                onClick={handleDownloadBackup}
                className="w-full px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center gap-3 transition text-left cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>{downloadingBackup ? 'Menyiapkan Backup...' : 'Unduh Backup (.html)'}</span>
              </button>
            )}

            <a
              href="https://imgbb.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full px-3.5 py-2 hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-medium flex items-center gap-3 transition"
            >
              <ImagePlus className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Upload Logo (Link)</span>
            </a>

            <button
              type="button"
              onClick={onOpenChangePassword}
              className="w-full px-3.5 py-2 hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-medium flex items-center gap-3 transition text-left cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Ganti Password</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="w-full px-3.5 py-2 hover:bg-rose-50 text-rose-600 rounded-xl text-xs font-medium flex items-center gap-3 transition text-left cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-500 shrink-0" />
              <span>Log Out</span>
            </button>
          </nav>
        </div>
      </div>

      <div
        className="pt-6 border-t border-slate-100 hidden lg:block text-[11px] text-slate-400 select-none"
        onDoubleClick={() => setShowBackupButton((prev) => !prev)}
      >
        <p className="font-medium">&copy; {new Date().getFullYear()} BOSMART</p>
        <p>by Give Me Five</p>
      </div>
    </aside>
  );
};
