export type VideoQualityPreference = 'hd' | 'sd';

export type VideoItemStatus =
  | 'queued'
  | 'resolving'
  | 'downloading'
  | 'completed'
  | 'failed'
  | 'paused';

export interface DiscoveredVideo {
  id: string;
  title: string;
  pageUrl: string;
  hdUrl?: string;
  sdUrl?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  resolved: boolean;
}

export interface QueueVideoItem extends DiscoveredVideo {
  queueIndex: number;
  status: VideoItemStatus;
  progressPercent: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  selectedQuality?: 'hd' | 'sd';
  errorMessage?: string;
  savedFilename?: string;
}

export interface ScanResponse {
  status: 'ok' | 'login_required' | 'empty' | 'error';
  pageTitle: string;
  normalizedUrl: string;
  videos: DiscoveredVideo[];
  message?: string;
  needsResolutionCount: number;
}

export interface HistoryEntry {
  id: string;
  pageTitle: string;
  url: string;
  videoCount: number;
  downloadedCount: number;
  scannedAt: string;
}

export type AppLanguage = 'ur' | 'en';
export type WorkspaceTab = 'queue' | 'cookies' | 'desktop' | 'history';
export type QueueFilter = 'all' | 'queued' | 'downloading' | 'completed' | 'failed';
