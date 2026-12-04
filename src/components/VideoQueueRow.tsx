import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Film,
  Loader2,
  PauseCircle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { Translations } from '../i18n/translations.ts';
import type { QueueVideoItem } from '../types/video.ts';

interface VideoQueueRowProps {
  item: QueueVideoItem;
  t: Translations;
  onDownloadSingle: (id: string) => void;
  onRemove: (id: string) => void;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '--:--';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx >= 2 ? 1 : 0)} ${units[idx]}`;
}

export function VideoQueueRow({
  item,
  t,
  onDownloadSingle,
  onRemove,
}: VideoQueueRowProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const renderStatus = () => {
    switch (item.status) {
      case 'resolving':
        return (
          <div className="flex items-center gap-1.5 text-xs font-medium text-blue-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span className="truncate">{t.statusResolving}</span>
          </div>
        );
      case 'downloading':
        return (
          <div className="flex flex-col gap-1 min-w-[140px]">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-700">
              <span className="flex items-center gap-1.5 truncate">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span>{t.statusDownloading}</span>
              </span>
              <span className="font-mono tabular-nums text-[11px]">
                {item.progressPercent}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${Math.min(100, Math.max(4, item.progressPercent))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
              <span>
                {item.totalBytes > 0
                  ? `${formatBytes(item.downloadedBytes)} / ${formatBytes(item.totalBytes)}`
                  : formatBytes(item.downloadedBytes)}
              </span>
              {item.speedBytesPerSec > 0 && (
                <span>{formatBytes(item.speedBytesPerSec)}/s</span>
              )}
            </div>
          </div>
        );
      case 'completed':
        return (
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.statusCompleted}</span>
          </div>
        );
      case 'failed':
        return (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-red-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.statusFailed}</span>
            </div>
            {item.errorMessage && (
              <span className="text-[11px] text-red-600/80 line-clamp-1">
                {item.errorMessage}
              </span>
            )}
          </div>
        );
      case 'paused':
        return (
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <PauseCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{t.statusPaused}</span>
          </div>
        );
      default:
        return (
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{t.statusQueued}</span>
          </div>
        );
    }
  };

  const qualityLabel = item.hdUrl ? 'HD MP4' : item.sdUrl ? 'SD MP4' : 'Auto MP4';

  return (
    <div className="group grid grid-cols-[40px_76px_minmax(0,1fr)_180px_148px] items-center gap-4 px-4 py-3 border-b border-slate-200/80 last:border-b-0 hover:bg-slate-50/90 transition-colors">
      {/* Queue Index */}
      <div className="font-mono tabular-nums text-xs font-medium text-slate-400 text-center">
        {String(item.queueIndex).padStart(2, '0')}
      </div>

      {/* Thumbnail */}
      <div className="relative h-11 w-[76px] shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
        {item.thumbnailUrl && !imgFailed ? (
          <img
            src={item.thumbnailUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400">
            <Film className="h-4 w-4" />
          </div>
        )}
        {item.durationSeconds ? (
          <span className="absolute bottom-0.5 right-0.5 rounded bg-slate-900/80 px-1 py-px font-mono tabular-nums text-[10px] font-medium text-white">
            {formatDuration(item.durationSeconds)}
          </span>
        ) : null}
      </div>

      {/* Title & Unboxed Metadata */}
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900" title={item.title}>
          {item.title}
        </p>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
          <span className="font-mono tabular-nums">{qualityLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">ID {item.id}</span>
          {item.totalBytes > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatBytes(item.totalBytes)}</span>
            </>
          )}
        </div>
      </div>

      {/* Status / Live Progress */}
      <div className="min-w-0">{renderStatus()}</div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-1.5">
        {item.status !== 'downloading' && item.status !== 'resolving' && (
          <button
            type="button"
            onClick={() => onDownloadSingle(item.id)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {item.status === 'failed' || item.status === 'completed' ? (
              <RefreshCw className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{item.status === 'failed' ? t.retrySingle : t.downloadSingle}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleCopy}
          title={copied ? t.copied : t.copyLink}
          aria-label={copied ? t.copied : t.copyLink}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-slate-400 hover:border-slate-200 hover:bg-white hover:text-slate-700 transition-colors cursor-pointer"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onRemove(item.id)}
          disabled={item.status === 'downloading'}
          title={t.removeRow}
          aria-label={t.removeRow}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
