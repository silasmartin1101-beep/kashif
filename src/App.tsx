import {
  AlertCircle,
  ClipboardPaste,
  Download,
  FileCode2,
  FolderDown,
  History,
  Link2,
  Loader2,
  MonitorDown,
  Pause,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CookiesHtmlPanel } from './components/CookiesHtmlPanel.tsx';
import { DesktopAppPanel } from './components/DesktopAppPanel.tsx';
import { VideoQueueRow } from './components/VideoQueueRow.tsx';
import { TRANSLATIONS } from './i18n/translations.ts';
import type {
  AppLanguage,
  DiscoveredVideo,
  HistoryEntry,
  QueueFilter,
  QueueVideoItem,
  ScanResponse,
  VideoQualityPreference,
  WorkspaceTab,
} from './types/video.ts';

const HISTORY_STORAGE_KEY = 'pagevault_scan_history_v1';

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(entries: HistoryEntry[]) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }
}

function buildSafeFilename(title: string, id: string): string {
  const clean = title
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, '_')
    .trim()
    .slice(0, 80);
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'video';
  return `${clean || 'fb_video'}_${safeId}.mp4`;
}

export default function App() {
  const [language, setLanguage] = useState<AppLanguage>('ur');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('queue');

  const [pageUrl, setPageUrl] = useState('');
  const [cookies, setCookies] = useState('');
  const [quality, setQuality] = useState<VideoQualityPreference>('hd');
  const [delaySeconds, setDelaySeconds] = useState<number>(1);
  const [autoDownload, setAutoDownload] = useState<boolean>(true);

  const [isScanning, setIsScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<{
    kind: 'error' | 'login_required' | 'info';
    text: string;
  } | null>(null);

  const [activePageTitle, setActivePageTitle] = useState<string>('');
  const [queue, setQueue] = useState<QueueVideoItem[]>([]);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isQueueRunning, setIsQueueRunning] = useState(false);
  const [isQueuePaused, setIsQueuePaused] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());

  const queueRef = useRef<QueueVideoItem[]>(queue);
  const qualityRef = useRef<VideoQualityPreference>(quality);
  const delayRef = useRef<number>(delaySeconds);
  const cookiesRef = useRef<string>(cookies);
  const isRunningRef = useRef<boolean>(false);
  const pauseRequestedRef = useRef<boolean>(false);
  const stopRequestedRef = useRef<boolean>(false);
  const activeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    qualityRef.current = quality;
  }, [quality]);

  useEffect(() => {
    delayRef.current = delaySeconds;
  }, [delaySeconds]);

  useEffect(() => {
    cookiesRef.current = cookies;
  }, [cookies]);

  const t = TRANSLATIONS[language];

  const stats = useMemo(() => {
    let queued = 0;
    let downloading = 0;
    let completed = 0;
    let failed = 0;

    for (const item of queue) {
      if (item.status === 'queued' || item.status === 'paused') queued++;
      else if (item.status === 'downloading' || item.status === 'resolving') downloading++;
      else if (item.status === 'completed') completed++;
      else if (item.status === 'failed') failed++;
    }

    return {
      total: queue.length,
      queued,
      downloading,
      completed,
      failed,
    };
  }, [queue]);

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return queue.filter((item) => {
      if (filter === 'queued' && item.status !== 'queued' && item.status !== 'paused') {
        return false;
      }
      if (
        filter === 'downloading' &&
        item.status !== 'downloading' &&
        item.status !== 'resolving'
      ) {
        return false;
      }
      if (filter === 'completed' && item.status !== 'completed') return false;
      if (filter === 'failed' && item.status !== 'failed') return false;

      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [queue, filter, searchQuery]);

  const updateQueueItem = useCallback(
    (id: string, updater: (prev: QueueVideoItem) => QueueVideoItem) => {
      setQueue((prev) => {
        const next = prev.map((item) => (item.id === id ? updater(item) : item));
        queueRef.current = next;
        return next;
      });
    },
    []
  );

  const downloadSingleItem = useCallback(
    async (targetId: string): Promise<boolean> => {
      let current = queueRef.current.find((v) => v.id === targetId);
      if (!current) return false;

      const controller = new AbortController();
      activeAbortRef.current = controller;

      try {
        // Step 1: Resolve direct stream URL if only the video ID / permalink was discovered
        if (!current.resolved || (!current.hdUrl && !current.sdUrl)) {
          updateQueueItem(targetId, (item) => ({
            ...item,
            status: 'resolving',
            errorMessage: undefined,
          }));

          const resolveRes = await fetch('/api/resolve-video', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              videoUrl: current.pageUrl,
              cookies: cookiesRef.current || undefined,
            }),
            signal: controller.signal,
          });

          const resolveJson = (await resolveRes.json()) as {
            video?: DiscoveredVideo;
            error?: string;
          };

          if (!resolveRes.ok || !resolveJson.video) {
            throw new Error(resolveJson.error || 'Could not resolve video stream.');
          }

          const resolved = resolveJson.video;
          updateQueueItem(targetId, (item) => ({
            ...item,
            title:
              item.title.includes('Video ') && resolved.title
                ? resolved.title
                : item.title,
            hdUrl: resolved.hdUrl ?? item.hdUrl,
            sdUrl: resolved.sdUrl ?? item.sdUrl,
            thumbnailUrl: resolved.thumbnailUrl ?? item.thumbnailUrl,
            durationSeconds: resolved.durationSeconds ?? item.durationSeconds,
            resolved: true,
          }));

          current = {
            ...current,
            hdUrl: resolved.hdUrl ?? current.hdUrl,
            sdUrl: resolved.sdUrl ?? current.sdUrl,
            resolved: true,
          };
        }

        const streamUrl =
          qualityRef.current === 'hd'
            ? current.hdUrl ?? current.sdUrl
            : current.sdUrl ?? current.hdUrl;

        if (!streamUrl) {
          throw new Error('No playable MP4 stream found for this video.');
        }

        updateQueueItem(targetId, (item) => ({
          ...item,
          status: 'downloading',
          progressPercent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          speedBytesPerSec: 0,
          errorMessage: undefined,
          selectedQuality:
            qualityRef.current === 'hd' && current?.hdUrl ? 'hd' : 'sd',
        }));

        const params = new URLSearchParams({
          url: streamUrl,
          title: current.title,
          id: current.id,
        });

        const dlRes = await fetch(`/api/download?${params.toString()}`, {
          signal: controller.signal,
        });

        if (!dlRes.ok || !dlRes.body) {
          let errMsg = `HTTP ${dlRes.status}`;
          try {
            const errJson = (await dlRes.json()) as { error?: string };
            if (errJson.error) errMsg = errJson.error;
          } catch {
            // Non-JSON error
          }
          throw new Error(errMsg);
        }

        const totalHeader = dlRes.headers.get('content-length');
        const totalBytes = totalHeader ? Number.parseInt(totalHeader, 10) || 0 : 0;

        const reader = dlRes.body.getReader();
        const chunks: BlobPart[] = [];
        let downloadedBytes = 0;
        const startedAt = performance.now();
        let lastUiUpdate = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            downloadedBytes += value.byteLength;

            const now = performance.now();
            if (now - lastUiUpdate > 120) {
              lastUiUpdate = now;
              const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
              const speed = Math.round(downloadedBytes / elapsedSec);
              const pct =
                totalBytes > 0
                  ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100))
                  : 50;

              updateQueueItem(targetId, (item) => ({
                ...item,
                downloadedBytes,
                totalBytes,
                speedBytesPerSec: speed,
                progressPercent: pct,
              }));
            }
          }
        }

        const blob = new Blob(chunks, { type: 'video/mp4' });
        const objectUrl = URL.createObjectURL(blob);
        const filename = buildSafeFilename(current.title, current.id);

        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 2500);

        updateQueueItem(targetId, (item) => ({
          ...item,
          status: 'completed',
          progressPercent: 100,
          downloadedBytes,
          totalBytes: totalBytes || downloadedBytes,
          speedBytesPerSec: 0,
          savedFilename: filename,
        }));

        return true;
      } catch (err) {
        if (controller.signal.aborted) {
          updateQueueItem(targetId, (item) => ({
            ...item,
            status: stopRequestedRef.current ? 'queued' : 'paused',
            speedBytesPerSec: 0,
          }));
          return false;
        }

        const msg = err instanceof Error ? err.message : 'Download failed';
        updateQueueItem(targetId, (item) => ({
          ...item,
          status: 'failed',
          speedBytesPerSec: 0,
          errorMessage: msg,
        }));
        return false;
      } finally {
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
      }
    },
    [updateQueueItem]
  );

  const runSequentialQueue = useCallback(async () => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    pauseRequestedRef.current = false;
    stopRequestedRef.current = false;
    setIsQueueRunning(true);
    setIsQueuePaused(false);

    while (true) {
      if (stopRequestedRef.current || pauseRequestedRef.current) break;

      const nextItem = queueRef.current.find(
        (item) => item.status === 'queued' || item.status === 'paused'
      );
      if (!nextItem) break;

      await downloadSingleItem(nextItem.id);

      if (stopRequestedRef.current || pauseRequestedRef.current) break;

      const hasMore = queueRef.current.some(
        (item) => item.status === 'queued' || item.status === 'paused'
      );
      if (hasMore && delayRef.current > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayRef.current * 1000));
      }
    }

    isRunningRef.current = false;
    setIsQueueRunning(false);
    setIsQueuePaused(pauseRequestedRef.current && !stopRequestedRef.current);
  }, [downloadSingleItem]);

  const handlePauseQueue = () => {
    pauseRequestedRef.current = true;
    activeAbortRef.current?.abort();
    setIsQueuePaused(true);
    setIsQueueRunning(false);
  };

  const handleStopQueue = () => {
    stopRequestedRef.current = true;
    pauseRequestedRef.current = false;
    activeAbortRef.current?.abort();
    setIsQueueRunning(false);
    setIsQueuePaused(false);
  };

  const applyScanResult = useCallback(
    (result: ScanResponse, sourceUrl: string) => {
      setActivePageTitle(result.pageTitle);

      if (result.status === 'login_required') {
        setScanNotice({
          kind: 'login_required',
          text: t.loginRequiredHint,
        });
        setQueue([]);
        return;
      }

      if (result.status === 'error' || result.videos.length === 0) {
        setScanNotice({
          kind: result.status === 'error' ? 'error' : 'info',
          text: result.message || 'No videos found on this page.',
        });
        setQueue([]);
        return;
      }

      const items: QueueVideoItem[] = result.videos.map((v, index) => ({
        ...v,
        queueIndex: index + 1,
        status: 'queued',
        progressPercent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        speedBytesPerSec: 0,
      }));

      queueRef.current = items;
      setQueue(items);
      setFilter('all');
      setScanNotice(null);

      const entry: HistoryEntry = {
        id: `${Date.now()}`,
        pageTitle: result.pageTitle,
        url: sourceUrl,
        videoCount: items.length,
        downloadedCount: 0,
        scannedAt: new Date().toLocaleDateString(),
      };
      setHistory((prev) => {
        const filtered = prev.filter((h) => h.url !== sourceUrl);
        const updated = [entry, ...filtered].slice(0, 20);
        saveHistory(updated);
        return updated;
      });

      if (autoDownload && items.length > 0) {
        setTimeout(() => {
          void runSequentialQueue();
        }, 120);
      }
    },
    [autoDownload, runSequentialQueue, t.loginRequiredHint]
  );

  const handleScanPage = async (e?: FormEvent, overrideUrl?: string) => {
    if (e) e.preventDefault();
    const target = (overrideUrl ?? pageUrl).trim();
    if (!target) return;

    if (overrideUrl) setPageUrl(overrideUrl);
    setActiveTab('queue');
    handleStopQueue();
    setIsScanning(true);
    setScanNotice(null);

    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: target,
          cookies: cookiesRef.current || undefined,
        }),
      });
      const data = (await res.json()) as ScanResponse;
      applyScanResult(data, target);
    } catch (err) {
      setScanNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Network error while scanning page.',
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanHtmlFile = async (htmlContent: string, filename: string) => {
    setIsScanning(true);
    setScanNotice(null);
    setActiveTab('queue');

    try {
      const res = await fetch('/api/scan-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          htmlContent,
          sourceUrl: pageUrl || `https://www.facebook.com/${filename}`,
        }),
      });
      const data = (await res.json()) as ScanResponse;
      applyScanResult(data, pageUrl || filename);
    } catch (err) {
      setScanNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to parse HTML file.',
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setPageUrl(text.trim());
    } catch {
      // Clipboard read permission denied
    }
  };

  const handleDownloadSingleClick = (id: string) => {
    void downloadSingleItem(id);
  };

  const handleRemoveRow = (id: string) => {
    setQueue((prev) =>
      prev
        .filter((item) => item.id !== id)
        .map((item, idx) => ({ ...item, queueIndex: idx + 1 }))
    );
  };

  const handleRetryFailed = () => {
    setQueue((prev) => {
      const next = prev.map((item) =>
        item.status === 'failed'
          ? { ...item, status: 'queued' as const, errorMessage: undefined, progressPercent: 0 }
          : item
      );
      queueRef.current = next;
      return next;
    });
    if (!isRunningRef.current) {
      void runSequentialQueue();
    }
  };

  const handleClearQueue = () => {
    handleStopQueue();
    setQueue([]);
    setActivePageTitle('');
    setScanNotice(null);
  };

  const handleTopCta = () => {
    if (isQueueRunning) {
      handlePauseQueue();
      return;
    }
    setActiveTab('queue');
    if (queue.length > 0) {
      void runSequentialQueue();
    }
  };

  const activeDownloadingItem = queue.find(
    (item) => item.status === 'downloading' || item.status === 'resolving'
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            PageVault
          </button>

          {/* Zone 2: 4 single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'queue'
                  ? 'text-slate-900 border-b-2 border-blue-600'
                  : 'hover:text-slate-900'
              }`}
            >
              {t.navDownloader}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cookies')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'cookies'
                  ? 'text-slate-900 border-b-2 border-blue-600'
                  : 'hover:text-slate-900'
              }`}
            >
              {t.navCookiesHtml}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('desktop')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'desktop'
                  ? 'text-slate-900 border-b-2 border-blue-600'
                  : 'hover:text-slate-900'
              }`}
            >
              {t.navDesktopApp}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'history'
                  ? 'text-slate-900 border-b-2 border-blue-600'
                  : 'hover:text-slate-900'
              }`}
            >
              {t.navHistory}
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleTopCta}
              disabled={!isQueueRunning && stats.queued === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isQueueRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>{t.ctaPauseQueue}</span>
                </>
              ) : (
                <>
                  <FolderDown className="h-3.5 w-3.5" />
                  <span>{t.ctaDownloadAll}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Bar (visible < md) */}
      <div className="flex md:hidden items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2">
        {(
          [
            ['queue', t.navDownloader],
            ['cookies', t.navCookiesHtml],
            ['desktop', t.navDesktopApp],
            ['history', t.navHistory],
          ] as const
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setActiveTab(tabKey)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              activeTab === tabKey
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Desktop Workspace Layout */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-6 px-6 py-6 lg:flex-row">
        {/* Left Sidebar (260px) */}
        <aside className="w-full shrink-0 space-y-5 lg:w-[264px]">
          {/* Settings Panel */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">{t.sidebarSettings}</h2>

            {/* Language Switch */}
            <div>
              <span className="block text-xs font-medium text-slate-600">
                {t.languageLabel}
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setLanguage('ur')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    language === 'ur'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Roman Urdu
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    language === 'en'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            {/* Quality Selector */}
            <div>
              <span className="block text-xs font-medium text-slate-600">
                {t.qualityLabel}
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setQuality('hd')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    quality === 'hd'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.qualityHd}
                </button>
                <button
                  type="button"
                  onClick={() => setQuality('sd')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    quality === 'sd'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.qualitySd}
                </button>
              </div>
            </div>

            {/* Sequential Delay */}
            <div>
              <label
                htmlFor="delay-select"
                className="block text-xs font-medium text-slate-600"
              >
                {t.delayLabel}
              </label>
              <select
                id="delay-select"
                value={delaySeconds}
                onChange={(e) => setDelaySeconds(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value={1}>1 second</option>
                <option value={2}>2 seconds</option>
                <option value={4}>4 seconds</option>
              </select>
            </div>

            {/* Auto-start toggle */}
            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={autoDownload}
                onChange={(e) => setAutoDownload(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span className="text-xs leading-relaxed text-slate-700">
                {t.autoDownloadLabel}
              </span>
            </label>
          </section>

          {/* Current Page Summary */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900">{t.sidebarSummary}</h2>
            <dl className="mt-3 space-y-2.5 text-xs">
              {activePageTitle && (
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">{t.activePage}</dt>
                  <dd className="truncate font-medium text-slate-900 max-w-[140px]">
                    {activePageTitle}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.videosFound}</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900">
                  {stats.total}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.downloadedCount}</dt>
                <dd className="font-mono tabular-nums font-semibold text-emerald-700">
                  {stats.completed}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.failedCount}</dt>
                <dd className="font-mono tabular-nums font-semibold text-red-700">
                  {stats.failed}
                </dd>
              </div>
            </dl>
          </section>

          {/* Recent Pages */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">{t.recentPages}</h2>
              <History className="h-3.5 w-3.5 text-slate-400" />
            </div>
            {history.length === 0 ? (
              <p className="mt-2.5 text-xs text-slate-500">{t.noRecentPages}</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {history.slice(0, 5).map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => void handleScanPage(undefined, entry.url)}
                      className="w-full text-left rounded-lg px-2.5 py-2 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <p className="truncate text-xs font-medium text-slate-800">
                        {entry.pageTitle}
                      </p>
                      <p className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500">
                        {entry.videoCount} videos · {entry.scannedAt}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        {/* Main Viewport */}
        <main className="min-w-0 flex-1 space-y-6">
          {activeTab === 'queue' && (
            <>
              {/* Focal URL Input Card */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="max-w-3xl">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
                    {t.heroTitle}
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {t.heroSubtitle}
                  </p>
                </div>

                <form onSubmit={(e) => void handleScanPage(e)} className="mt-5">
                  <label
                    htmlFor="fb-page-url"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t.inputLabel}
                  </label>
                  <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="fb-page-url"
                        type="url"
                        required
                        value={pageUrl}
                        onChange={(e) => setPageUrl(e.target.value)}
                        placeholder={t.inputPlaceholder}
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-24 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                        {pageUrl && (
                          <button
                            type="button"
                            onClick={() => setPageUrl('')}
                            aria-label="Clear link"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handlePasteFromClipboard()}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                        >
                          <ClipboardPaste className="h-3 w-3" />
                          <span>{t.pasteBtn}</span>
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isScanning || !pageUrl.trim()}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isScanning ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{t.scanningBtn}</span>
                        </>
                      ) : (
                        <>
                          <Search className="h-4 w-4" />
                          <span>{t.findVideosBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* Notice Banner (Error / Login Required / Empty info) */}
                {scanNotice && (
                  <div
                    className={`mt-4 flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between ${
                      scanNotice.kind === 'error'
                        ? 'border-red-200 bg-red-50/70 text-red-900'
                        : 'border-amber-200 bg-amber-50/70 text-amber-950'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 text-xs leading-relaxed">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{scanNotice.text}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab('cookies')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <FileCode2 className="h-3.5 w-3.5" />
                        <span>{t.openCookiesHtml}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('desktop')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <MonitorDown className="h-3.5 w-3.5" />
                        <span>{t.downloadDesktopFile}</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Queue Container */}
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                {/* Queue Toolbar */}
                <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3.5 xl:flex-row xl:items-center xl:justify-between">
                  {/* Left: Segmented Status Filter */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                      {(
                        [
                          ['all', t.filterAll, stats.total],
                          ['queued', t.filterQueued, stats.queued],
                          ['downloading', t.filterDownloading, stats.downloading],
                          ['completed', t.filterCompleted, stats.completed],
                          ['failed', t.filterFailed, stats.failed],
                        ] as const
                      ).map(([key, label, count]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setFilter(key)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            filter === key
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <span>{label}</span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-400">
                            {count}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="relative w-full sm:w-56">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t.queueToolbarSearch}
                        className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Right: Sequential Batch Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {!isQueueRunning ? (
                      <button
                        type="button"
                        disabled={stats.queued === 0}
                        onClick={() => void runSequentialQueue()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>
                          {isQueuePaused ? t.resumeSequential : t.startSequential}
                        </span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handlePauseQueue}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Pause className="h-3.5 w-3.5" />
                          <span>{t.pauseSequential}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleStopQueue}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Square className="h-3.5 w-3.5" />
                          <span>{t.stopSequential}</span>
                        </button>
                      </>
                    )}

                    {stats.failed > 0 && (
                      <button
                        type="button"
                        onClick={handleRetryFailed}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{t.retryFailed}</span>
                      </button>
                    )}

                    {queue.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearQueue}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.clearQueue}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Active Sequential Progress Strip */}
                {isQueueRunning && activeDownloadingItem && (
                  <div className="flex items-center justify-between gap-4 border-b border-blue-100 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-950">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0" />
                      <span className="truncate font-medium">
                        {activeDownloadingItem.title}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums text-[11px] font-semibold shrink-0">
                      {stats.completed + 1} / {stats.total} ·{' '}
                      {activeDownloadingItem.progressPercent}%
                    </div>
                  </div>
                )}

                {/* Queue Body: Loading Skeleton / Empty / Populated */}
                {isScanning ? (
                  <div className="divide-y divide-slate-100 p-4">
                    {[1, 2, 3, 4].map((row) => (
                      <div key={row} className="flex items-center gap-4 py-3 animate-pulse">
                        <div className="h-4 w-6 rounded bg-slate-200" />
                        <div className="h-11 w-[76px] rounded bg-slate-200" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 w-2/3 rounded bg-slate-200" />
                          <div className="h-3 w-1/3 rounded bg-slate-100" />
                        </div>
                        <div className="h-4 w-24 rounded bg-slate-200" />
                      </div>
                    ))}
                  </div>
                ) : filteredQueue.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                      <Download className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-slate-900">
                      {t.emptyTitle}
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                      {t.emptyDesc}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveTab('cookies')}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <FileCode2 className="h-3.5 w-3.5" />
                        <span>{t.emptyActionCookies}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('desktop')}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <MonitorDown className="h-3.5 w-3.5" />
                        <span>{t.emptyActionDesktop}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <div className="min-w-[680px]">
                      {/* Table Column Headers */}
                      <div className="grid grid-cols-[40px_76px_minmax(0,1fr)_180px_148px] items-center gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500">
                        <div className="text-center">#</div>
                        <div>Preview</div>
                        <div>Video</div>
                        <div>Status</div>
                        <div className="text-right">Action</div>
                      </div>
                      {filteredQueue.map((item) => (
                        <VideoQueueRow
                          key={item.id}
                          item={item}
                          t={t}
                          onDownloadSingle={handleDownloadSingleClick}
                          onRemove={handleRemoveRow}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === 'cookies' && (
            <CookiesHtmlPanel
              t={t}
              cookies={cookies}
              onSaveCookies={setCookies}
              onScanHtmlFile={handleScanHtmlFile}
              isScanning={isScanning}
            />
          )}

          {activeTab === 'desktop' && <DesktopAppPanel t={t} />}

          {activeTab === 'history' && (
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {t.historyTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">{t.historySubtitle}</p>
                </div>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistory([]);
                      saveHistory([]);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t.clearHistory}</span>
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  {t.noRecentPages}
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {history.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {entry.pageTitle}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                          {entry.url} · {entry.videoCount} videos · {entry.scannedAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleScanPage(undefined, entry.url)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{t.rescanPage}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
