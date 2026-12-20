import React, { useState } from 'react';
import { BarChart3, BookOpen, Calculator, Laptop } from 'lucide-react';
import App from '../App';
import { ArbApp } from '../arb/ArbApp';
import { LibraryApp } from '../library/LibraryApp';
import {
  OfflineDesktopLauncher,
  OfflineIndicator,
} from '../components/OfflineDesktopControls';

type SuiteModule = 'bosmart' | 'arb' | 'library';

export const DesktopSuiteApp: React.FC = () => {
  const [activeApp, setActiveApp] = useState<SuiteModule>('bosmart');

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Unified Desktop Switcher Bar */}
      <header className="sticky top-0 z-40 bg-slate-900 text-white border-b border-slate-800 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <Laptop className="w-4 h-4 text-white" />
          </div>
          <div className="leading-tight hidden sm:block">
            <p className="text-xs font-bold tracking-tight">
              Give Me Five · Desktop Suite
            </p>
            <p className="text-[10px] text-slate-400">
              Mode Desktop &amp; Offline Sekolah
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveApp('bosmart')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeApp === 'bosmart'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-slate-700'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>BOSMART</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveApp('arb')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeApp === 'arb'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-slate-700'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span>ARB &amp; RKAS 2027</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveApp('library')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeApp === 'library'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-slate-700'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Cendekia Library</span>
          </button>
        </nav>

        <div className="flex items-center">
          <OfflineDesktopLauncher
            currentApp={activeApp}
            onSwitchApp={(next) => setActiveApp(next)}
          />
        </div>
      </header>

      <div className="flex-1 min-w-0">
        {activeApp === 'bosmart' && <App />}
        {activeApp === 'arb' && <ArbApp />}
        {activeApp === 'library' && <LibraryApp />}
      </div>

      <OfflineIndicator />
    </div>
  );
};

export default DesktopSuiteApp;
