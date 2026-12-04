import { MonitorDown, Terminal } from 'lucide-react';
import type { Translations } from '../i18n/translations.ts';

interface DesktopAppPanelProps {
  t: Translations;
}

export function DesktopAppPanel({ t }: DesktopAppPanelProps) {
  const handleDownloadScript = () => {
    const link = document.createElement('a');
    link.href = '/api/desktop-app';
    link.download = 'PageVault_Desktop.py';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-xl font-semibold text-slate-900">{t.desktopTitle}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {t.desktopSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadScript}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MonitorDown className="h-4 w-4" />
            <span>{t.desktopDownloadBtn}</span>
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 md:grid-cols-3">
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-900">{t.desktopStep1Title}</h3>
            <p className="text-xs leading-relaxed text-slate-600">{t.desktopStep1Desc}</p>
            <div className="mt-2 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800">
              <Terminal className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="truncate">pip install yt-dlp</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-900">{t.desktopStep2Title}</h3>
            <p className="text-xs leading-relaxed text-slate-600">{t.desktopStep2Desc}</p>
            <div className="mt-2 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800">
              <Terminal className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="truncate">python PageVault_Desktop.py</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-900">{t.desktopStep3Title}</h3>
            <p className="text-xs leading-relaxed text-slate-600">{t.desktopStep3Desc}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
