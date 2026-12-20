import React, { useEffect, useMemo, useRef } from 'react';
import { Download, ExternalLink, Printer, X } from 'lucide-react';

interface PrintPreviewModalProps {
  html: string | null;
  title?: string;
  onClose: () => void;
}

function buildStandalonePrintableHtml(rawHtml: string): string {
  const toolbarStyle = `
    <style>
      @media print {
        .bosmart-standalone-bar { display: none !important; }
        body { padding-top: 0 !important; }
      }
      .bosmart-standalone-bar {
        position: sticky;
        top: 0;
        z-index: 9999;
        background: #0f172a;
        color: #f8fafc;
        padding: 10px 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 13px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.15);
      }
      .bosmart-standalone-btn {
        background: #4f46e5;
        color: #ffffff;
        border: none;
        padding: 8px 14px;
        border-radius: 8px;
        font-weight: 600;
        cursor: pointer;
        font-size: 12px;
      }
      .bosmart-standalone-btn:hover { background: #4338ca; }
    </style>
  `;

  const toolbarHtml = `
    <div class="bosmart-standalone-bar">
      <span><strong>BOSMART</strong> — Siap Dicetak / Simpan sebagai PDF (Ctrl+P)</span>
      <button type="button" class="bosmart-standalone-btn" onclick="window.print()">Cetak / Simpan PDF</button>
    </div>
    <script>
      window.addEventListener('load', function() {
        setTimeout(function() {
          try { window.focus(); window.print(); } catch (e) {}
        }, 350);
      });
    </script>
  `;

  let enhanced = rawHtml;
  if (enhanced.includes('</head>')) {
    enhanced = enhanced.replace('</head>', `${toolbarStyle}</head>`);
  } else {
    enhanced = toolbarStyle + enhanced;
  }

  if (/<body[^>]*>/i.test(enhanced)) {
    enhanced = enhanced.replace(/<body([^>]*)>/i, `<body$1>${toolbarHtml}`);
  } else {
    enhanced = toolbarHtml + enhanced;
  }

  return enhanced;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  html,
  title = 'Pratinjau Cetak Dokumen',
  onClose,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const blobUrl = useMemo(() => {
    if (!html) return '';
    const standalone = buildStandalonePrintableHtml(html);
    const blob = new Blob([standalone], { type: 'text/html;charset=utf-8' });
    return URL.createObjectURL(blob);
  }, [html]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  if (!html) return null;

  const handleDirectPrint = () => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
    } catch {
      // Fallback below
    }
    try {
      window.print();
    } catch {
      // ignore
    }
  };

  const cleanFileName =
    title
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .replace(/\s+/g, '_') || 'Dokumen_BOSMART';

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex flex-col p-2 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col w-full max-w-5xl mx-auto h-full overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900 text-sm truncate">{title}</h3>
            <p className="text-[11px] text-slate-500">
              Jika dialog cetak browser diblokir di mode pratinjau, gunakan tombol{' '}
              <strong>Buka Tab Baru (Cetak)</strong>.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleDirectPrint}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / Simpan PDF</span>
            </button>

            {blobUrl && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Tab Baru (Cetak)</span>
              </a>
            )}

            {blobUrl && (
              <a
                href={blobUrl}
                download={`${cleanFileName}.html`}
                className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh</span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau cetak"
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-xl transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-200/70 p-2 sm:p-4 overflow-hidden">
          <iframe
            ref={iframeRef}
            title={title}
            srcDoc={html}
            className="w-full h-full bg-white rounded-xl border border-slate-300 shadow-sm"
          />
        </div>
      </div>
    </div>
  );
};
