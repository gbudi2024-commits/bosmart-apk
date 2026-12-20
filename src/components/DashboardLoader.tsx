import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BosmartLogo } from './BosmartLogo';

interface DashboardLoaderProps {
  isVisible: boolean;
  schoolName?: string;
}

const LOADING_MESSAGES = [
  'Memuat data Buku Kas Umum...',
  'Menyinkronkan ringkasan penerimaan & pengeluaran...',
  'Menyiapkan identitas sekolah & dokumen siap cetak...',
];

export const DashboardLoader: React.FC<DashboardLoaderProps> = ({
  isVisible,
  schoolName,
}) => {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!isVisible) {
      setStepIndex(0);
      return;
    }

    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 1100);

    return () => window.clearInterval(timer);
  }, [isVisible]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="bosmart-dashboard-loader"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 bg-slate-50/95 backdrop-blur-md flex items-center justify-center p-6"
          role="status"
          aria-live="polite"
          aria-label="Memuat dasbor BOSMART"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm"
          >
            {/* Orbital logo mark */}
            <div className="relative w-24 h-24 mx-auto mb-6 flex items-center justify-center">
              <motion.div
                aria-hidden="true"
                animate={{ rotate: 360 }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
                className="absolute inset-0 rounded-full border-2 border-slate-100 border-t-indigo-600 border-r-indigo-300"
              />
              <motion.div
                aria-hidden="true"
                animate={{ rotate: -360 }}
                transition={{ duration: 3.4, repeat: Infinity, ease: 'linear' }}
                className="absolute inset-2 rounded-full border border-slate-100 border-b-emerald-500/70"
              />
              <div className="relative z-10 w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center p-2">
                <BosmartLogo className="w-10 h-10" />
              </div>
            </div>

            {/* Heading & School subtitle */}
            <div className="space-y-1.5 mb-6">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Menyiapkan Dasbor BOSMART
              </h2>
              <p className="text-xs text-slate-500 truncate px-2">
                {schoolName || 'Aplikasi Pembantu Laporan BOSP'} &middot; Tahun Anggaran{' '}
                {new Date().getFullYear()}
              </p>
            </div>

            {/* Smooth compositor progress bar */}
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-4">
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 0.12 }}
                animate={{ scaleX: [0.15, 0.65, 0.92] }}
                transition={{
                  duration: 2.4,
                  repeat: Infinity,
                  repeatType: 'reverse',
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{ transformOrigin: 'left center' }}
                className="h-full w-full bg-indigo-600 rounded-full"
              />
            </div>

            {/* Rotating descriptive loading message */}
            <div className="h-5 relative overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.p
                  key={stepIndex}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="text-xs font-medium text-slate-600"
                >
                  {LOADING_MESSAGES[stepIndex]}
                </motion.p>
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
