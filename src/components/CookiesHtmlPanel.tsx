import { CheckCircle2, FileCode2, KeyRound, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { Translations } from '../i18n/translations.ts';

interface CookiesHtmlPanelProps {
  t: Translations;
  cookies: string;
  onSaveCookies: (val: string) => void;
  onScanHtmlFile: (htmlContent: string, filename: string) => Promise<void>;
  isScanning: boolean;
}

export function CookiesHtmlPanel({
  t,
  cookies,
  onSaveCookies,
  onScanHtmlFile,
  isScanning,
}: CookiesHtmlPanelProps) {
  const [draftCookies, setDraftCookies] = useState(cookies);
  const [savedNotice, setSavedNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = () => {
    onSaveCookies(draftCookies.trim());
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleClear = () => {
    setDraftCookies('');
    onSaveCookies('');
    setSavedNotice(false);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await onScanHtmlFile(text, file.name);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Session Cookies */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 shrink-0">
            <KeyRound className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-slate-900">{t.cookiesTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{t.cookiesSubtitle}</p>
          </div>
        </div>

        <div className="mt-5">
          <label
            htmlFor="fb-cookies-input"
            className="block text-xs font-semibold text-slate-700"
          >
            {t.cookiesFieldLabel}
          </label>
          <textarea
            id="fb-cookies-input"
            rows={4}
            value={draftCookies}
            onChange={(e) => setDraftCookies(e.target.value)}
            placeholder={t.cookiesFieldPlaceholder}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.saveCookiesBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.clearCookiesBtn}</span>
            </button>

            {(savedNotice || cookies.trim().length > 0) && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t.cookiesSavedMsg}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Saved HTML Upload */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 shrink-0">
            <FileCode2 className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-slate-900">{t.htmlUploadTitle}</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              {t.htmlUploadDesc}
            </p>
            <div className="mt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".html,.htm,text/html"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isScanning}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t.htmlUploadBtn}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
