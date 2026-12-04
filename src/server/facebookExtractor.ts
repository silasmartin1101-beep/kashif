import type { DiscoveredVideo, ScanResponse } from '../types/video.ts';

const ALLOWED_PAGE_HOSTS = new Set<string>([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'mbasic.facebook.com',
  'web.facebook.com',
  'touch.facebook.com',
  'business.facebook.com',
  'fb.watch',
  'l.facebook.com',
]);

const ALLOWED_MEDIA_DOMAINS = ['fbcdn.net', 'fbsbx.com', 'facebook.com'] as const;

const MAX_HTML_BYTES = 12 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 5;

const DESKTOP_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Upgrade-Insecure-Requests': '1',
};

function isIpLiteral(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) return true;
  if (clean.includes(':')) return true;
  return false;
}

export function validateFacebookPageUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('Please enter a valid Facebook page URL.');
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid URL format. Example: https://www.facebook.com/nasa/videos');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http/https URLs are supported.');
  }
  parsed.protocol = 'https:';

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing credentials are not permitted.');
  }

  const host = parsed.hostname.toLowerCase();
  if (isIpLiteral(host) || !ALLOWED_PAGE_HOSTS.has(host)) {
    throw new Error(
      'Only Facebook URLs (facebook.com, m.facebook.com, fb.watch) are allowed.'
    );
  }

  return parsed;
}

export function validateMediaCdnUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 4096) {
    throw new Error('Invalid media URL.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Malformed media URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS media streams are allowed.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Credentials in media URL are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (isIpLiteral(host) || host === 'localhost') {
    throw new Error('Disallowed media host.');
  }

  const allowed = ALLOWED_MEDIA_DOMAINS.some(
    (domain) => host === domain || host.endsWith(`.${domain}`)
  );
  if (!allowed) {
    throw new Error('Media URL must originate from Facebook CDN.');
  }

  return parsed;
}

export function sanitizeCookieHeader(rawCookie?: string): string | undefined {
  if (!rawCookie || typeof rawCookie !== 'string') return undefined;
  const trimmed = rawCookie.trim();
  if (!trimmed) return undefined;

  // Support Netscape cookie format lines if pasted directly
  const lines = trimmed.split(/\r?\n/);
  const pairs: string[] = [];

  for (const line of lines) {
    const cleanLine = line.trim();
    if (!cleanLine || cleanLine.startsWith('#')) continue;
    if (cleanLine.includes('\t')) {
      const cols = cleanLine.split('\t');
      if (cols.length >= 7) {
        const name = cols[5]?.trim();
        const val = cols[6]?.trim();
        if (name && val !== undefined) {
          pairs.push(`${name}=${val}`);
        }
        continue;
      }
    }
    pairs.push(cleanLine);
  }

  const joined = pairs.join('; ').replace(/[\r\n\0]/g, '');
  if (!joined || joined.length > 16384) return undefined;
  return joined;
}

export function sanitizeDownloadFilename(title: string, id: string): string {
  const base = title
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);

  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'video';
  const finalBase = base.length >= 2 ? `${base}_${safeId}` : `fb_video_${safeId}`;
  return `${finalBase.replace(/\s+/g, '_')}.mp4`;
}

function normalizePageTargetUrl(parsed: URL): URL {
  const copy = new URL(parsed.toString());
  const host = copy.hostname.toLowerCase();

  if (host === 'm.facebook.com' || host === 'mbasic.facebook.com' || host === 'web.facebook.com') {
    copy.hostname = 'www.facebook.com';
  }

  const pathname = copy.pathname.replace(/\/+$/, '');
  const isSpecificPost =
    pathname.includes('/videos') ||
    pathname.includes('/reel') ||
    pathname.includes('/watch') ||
    pathname.includes('/posts') ||
    pathname.includes('/share') ||
    copy.searchParams.has('v');

  // If user pasted a root Facebook page like https://www.facebook.com/nasa, point to /videos
  if (
    copy.hostname === 'www.facebook.com' &&
    !isSpecificPost &&
    pathname.split('/').filter(Boolean).length === 1
  ) {
    copy.pathname = `${pathname}/videos`;
  }

  return copy;
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(total > maxBytes ? maxBytes : total);
  let offset = 0;
  for (const chunk of chunks) {
    const remaining = merged.byteLength - offset;
    if (remaining <= 0) break;
    const slice = chunk.byteLength > remaining ? chunk.subarray(0, remaining) : chunk;
    merged.set(slice, offset);
    offset += slice.byteLength;
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

export async function safeFetchFacebookHtml(
  initialUrl: URL,
  cookieHeader?: string
): Promise<{ html: string; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const headers: Record<string, string> = { ...DESKTOP_HEADERS };
    if (cookieHeader) {
      headers['Cookie'] = cookieHeader;
    }

    const res = await fetch(currentUrl.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) break;
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = validateFacebookPageUrl(nextRaw);
      continue;
    }

    const html = await readLimitedText(res, MAX_HTML_BYTES);
    return { html, finalUrl: currentUrl.toString() };
  }

  throw new Error('Too many redirects while fetching the Facebook page.');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function unescapeJsonUrl(raw: string): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw
    .replace(/\\u0025/g, '%')
    .replace(/\\u0026/g, '&')
    .replace(/\\u003C/gi, '<')
    .replace(/\\u003E/gi, '>')
    .replace(/\\u002F/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"')
    .replace(/&amp;/g, '&')
    .trim();

  if (!cleaned.startsWith('https://')) {
    if (cleaned.startsWith('http://')) {
      cleaned = `https://${cleaned.slice(7)}`;
    } else {
      return undefined;
    }
  }

  try {
    const validated = validateMediaCdnUrl(cleaned);
    return validated.toString();
  } catch {
    return undefined;
  }
}

function cleanTitleText(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const decoded = decodeHtmlEntities(
    raw
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) =>
        String.fromCharCode(Number.parseInt(hex, 16))
      )
      .replace(/\\n/g, ' ')
      .replace(/\\"/g, '"')
      .replace(/\\\//g, '/')
  )
    .replace(/\s+/g, ' ')
    .trim();

  if (!decoded || decoded === 'Facebook' || decoded === 'Watch') return undefined;
  return decoded.slice(0, 140);
}

function extractPageTitle(html: string): string {
  const ogMatch = html.match(
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
  );
  if (ogMatch?.[1]) {
    const cleaned = cleanTitleText(ogMatch[1]);
    if (cleaned) return cleaned;
  }

  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch?.[1]) {
    const cleaned = cleanTitleText(titleMatch[1].replace(/\s*\|\s*Facebook\s*$/i, ''));
    if (cleaned) return cleaned;
  }

  return 'Facebook Page';
}

interface MutableVideoDraft {
  id: string;
  title?: string;
  pageUrl?: string;
  hdUrl?: string;
  sdUrl?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
}

function mergeDraft(map: Map<string, MutableVideoDraft>, draft: MutableVideoDraft) {
  const existing = map.get(draft.id) ?? { id: draft.id };
  if (draft.title && (!existing.title || existing.title.startsWith('Facebook Video'))) {
    existing.title = draft.title;
  }
  if (draft.pageUrl && !existing.pageUrl) {
    existing.pageUrl = draft.pageUrl;
  }
  if (draft.hdUrl && !existing.hdUrl) {
    existing.hdUrl = draft.hdUrl;
  }
  if (draft.sdUrl && !existing.sdUrl) {
    existing.sdUrl = draft.sdUrl;
  }
  if (draft.thumbnailUrl && !existing.thumbnailUrl) {
    existing.thumbnailUrl = draft.thumbnailUrl;
  }
  if (draft.durationSeconds && !existing.durationSeconds) {
    existing.durationSeconds = draft.durationSeconds;
  }
  if (draft.width && !existing.width) {
    existing.width = draft.width;
  }
  if (draft.height && !existing.height) {
    existing.height = draft.height;
  }
  map.set(draft.id, existing);
}

function walkJsonNode(
  node: unknown,
  map: Map<string, MutableVideoDraft>,
  depth = 0
): void {
  if (!node || typeof node !== 'object' || depth > 30) return;

  if (Array.isArray(node)) {
    for (let i = 0; i < node.length && i < 500; i++) {
      walkJsonNode(node[i], map, depth + 1);
    }
    return;
  }

  const obj = node as Record<string, unknown>;

  const rawId =
    (typeof obj.video_id === 'string' && obj.video_id) ||
    (typeof obj.id === 'string' && /^\d{8,22}$/.test(obj.id) ? obj.id : undefined);

  const rawHd =
    (typeof obj.browser_native_hd_url === 'string' && obj.browser_native_hd_url) ||
    (typeof obj.playable_url_quality_hd === 'string' && obj.playable_url_quality_hd) ||
    (typeof obj.hd_src_no_ratelimit === 'string' && obj.hd_src_no_ratelimit) ||
    (typeof obj.hd_src === 'string' && obj.hd_src) ||
    undefined;

  const rawSd =
    (typeof obj.browser_native_sd_url === 'string' && obj.browser_native_sd_url) ||
    (typeof obj.playable_url === 'string' && obj.playable_url) ||
    (typeof obj.sd_src_no_ratelimit === 'string' && obj.sd_src_no_ratelimit) ||
    (typeof obj.sd_src === 'string' && obj.sd_src) ||
    undefined;

  // Also check progressive_urls / representations inside videoDeliveryResponseFragment
  let deliveryHd: string | undefined;
  let deliverySd: string | undefined;
  const delivery = obj.videoDeliveryResponseFragment as Record<string, unknown> | undefined;
  const result = (delivery?.videoDeliveryResponseResult ?? obj) as Record<string, unknown>;
  const progressiveUrls = result?.progressive_urls;
  if (Array.isArray(progressiveUrls)) {
    for (const item of progressiveUrls) {
      if (item && typeof item === 'object') {
        const entry = item as Record<string, unknown>;
        const progUrl = typeof entry.progressive_url === 'string' ? entry.progressive_url : undefined;
        const meta = entry.metadata as Record<string, unknown> | undefined;
        const quality = typeof meta?.quality === 'string' ? meta.quality.toUpperCase() : '';
        if (progUrl) {
          if (quality === 'HD') deliveryHd = progUrl;
          else if (!deliverySd) deliverySd = progUrl;
        }
      }
    }
  }

  const hdUrl = unescapeJsonUrl(rawHd ?? deliveryHd ?? '');
  const sdUrl = unescapeJsonUrl(rawSd ?? deliverySd ?? '');

  if ((hdUrl || sdUrl) && rawId) {
    const titleObj = obj.title as Record<string, unknown> | undefined;
    const msgObj = obj.message as Record<string, unknown> | undefined;
    const thumbObj = obj.preferred_thumbnail as Record<string, unknown> | undefined;
    const thumbImg = thumbObj?.image as Record<string, unknown> | undefined;
    const thumbUri =
      (typeof thumbImg?.uri === 'string' && thumbImg.uri) ||
      (typeof (obj.thumbnailImage as Record<string, unknown> | undefined)?.uri === 'string' &&
        ((obj.thumbnailImage as Record<string, unknown>).uri as string)) ||
      undefined;

    const durationMs =
      typeof obj.playable_duration_in_ms === 'number'
        ? Math.round(obj.playable_duration_in_ms / 1000)
        : typeof obj.length_in_second === 'number'
          ? Math.round(obj.length_in_second)
          : undefined;

    const permalink =
      typeof obj.permalink_url === 'string'
        ? obj.permalink_url
        : `https://www.facebook.com/watch/?v=${rawId}`;

    mergeDraft(map, {
      id: rawId,
      title:
        cleanTitleText(
          (typeof obj.name === 'string' && obj.name) ||
            (typeof titleObj?.text === 'string' && titleObj.text) ||
            (typeof msgObj?.text === 'string' && msgObj.text) ||
            (typeof obj.accessibility_caption === 'string' && obj.accessibility_caption) ||
            undefined
        ) ?? undefined,
      pageUrl: permalink,
      hdUrl,
      sdUrl,
      thumbnailUrl: thumbUri ? unescapeJsonUrl(thumbUri) : undefined,
      durationSeconds: durationMs,
      width: typeof obj.original_width === 'number' ? obj.original_width : undefined,
      height: typeof obj.original_height === 'number' ? obj.original_height : undefined,
    });
  }

  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val && typeof val === 'object') {
      walkJsonNode(val, map, depth + 1);
    }
  }
}

function extractVideosViaRegex(html: string, map: Map<string, MutableVideoDraft>): void {
  // 1. Direct JSON script blocks
  const scriptRegex = /<script[^>]+type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let scriptMatch: RegExpExecArray | null;
  while ((scriptMatch = scriptRegex.exec(html)) !== null) {
    const rawJson = scriptMatch[1]?.trim();
    if (!rawJson || rawJson.length > 4 * 1024 * 1024) continue;
    if (
      !rawJson.includes('playable_url') &&
      !rawJson.includes('browser_native_') &&
      !rawJson.includes('progressive_url') &&
      !rawJson.includes('video_id')
    ) {
      continue;
    }
    try {
      const parsed = JSON.parse(rawJson);
      walkJsonNode(parsed, map, 0);
    } catch {
      // Ignore partial/malformed script blocks
    }
  }

  // 2. Fallback regex sweep for direct stream URLs near video IDs
  const hdMatches = [
    ...html.matchAll(/"(?:browser_native_hd_url|playable_url_quality_hd|hd_src(?:_no_ratelimit)?)"\s*:\s*"(https?:[^"]+)"/g),
  ];
  const sdMatches = [
    ...html.matchAll(/"(?:browser_native_sd_url|playable_url|sd_src(?:_no_ratelimit)?)"\s*:\s*"(https?:[^"]+)"/g),
  ];

  const extractNearId = (index: number): string | undefined => {
    const windowSlice = html.slice(Math.max(0, index - 1600), Math.min(html.length, index + 1600));
    const idMatch = windowSlice.match(/"(?:video_id|id)"\s*:\s*"(\d{8,22})"/);
    return idMatch?.[1];
  };

  for (const m of hdMatches) {
    const url = unescapeJsonUrl(m[1] ?? '');
    if (!url) continue;
    const id = extractNearId(m.index ?? 0) ?? `stream_${Math.abs(hashString(url))}`;
    mergeDraft(map, { id, hdUrl: url, pageUrl: `https://www.facebook.com/watch/?v=${id}` });
  }

  for (const m of sdMatches) {
    const url = unescapeJsonUrl(m[1] ?? '');
    if (!url) continue;
    const id = extractNearId(m.index ?? 0) ?? `stream_${Math.abs(hashString(url))}`;
    mergeDraft(map, { id, sdUrl: url, pageUrl: `https://www.facebook.com/watch/?v=${id}` });
  }

  // 3. OpenGraph single-video meta tags
  const ogVideoMatch = html.match(
    /<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/i
  );
  if (ogVideoMatch?.[1]) {
    const ogVideo = unescapeJsonUrl(ogVideoMatch[1]);
    if (ogVideo) {
      const ogThumb = html.match(
        /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
      )?.[1];
      const ogTitle = extractPageTitle(html);
      const idMatch = html.match(/(?:\/videos\/|\/reel\/|\?v=|video_id":")(\d{8,22})/);
      const id = idMatch?.[1] ?? `og_${Math.abs(hashString(ogVideo))}`;
      mergeDraft(map, {
        id,
        title: ogTitle,
        sdUrl: ogVideo,
        thumbnailUrl: ogThumb ? unescapeJsonUrl(ogThumb) : undefined,
        pageUrl: `https://www.facebook.com/watch/?v=${id}`,
      });
    }
  }

  // 4. Discover video/reel links listed on the page grid even if stream URL requires per-video resolution
  const linkPatterns = [
    /(?:https?:\\?\/\\?\/(?:www\.|m\.|web\.)?facebook\.com)?(?:\\?\/[^"'\s<>]+)?\\?\/videos\\?\/(\d{8,22})/g,
    /(?:https?:\\?\/\\?\/(?:www\.|m\.|web\.)?facebook\.com)?\\?\/reel\\?\/(\d{8,22})/g,
    /\/watch\/?\?v=(\d{8,22})/g,
    /"video_id"\s*:\s*"(\d{8,22})"/g,
  ];

  for (const pattern of linkPatterns) {
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(html)) !== null) {
      const id = m[1];
      if (!id || map.size >= 80) continue;
      if (!map.has(id)) {
        mergeDraft(map, {
          id,
          pageUrl: `https://www.facebook.com/watch/?v=${id}`,
        });
      }
    }
  }

  // 5. mbasic video_redirect links
  const redirectMatches = html.matchAll(/href=["'][^"']*\/video_redirect\/\?src=([^"'&]+)/gi);
  for (const m of redirectMatches) {
    try {
      const decoded = decodeURIComponent(m[1] ?? '');
      const valid = unescapeJsonUrl(decoded);
      if (valid) {
        const id = `mbasic_${Math.abs(hashString(valid))}`;
        mergeDraft(map, { id, sdUrl: valid });
      }
    } catch {
      // Ignore invalid URI encoding
    }
  }
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

function isLoginWalledHtml(html: string, finalUrl: string): boolean {
  if (finalUrl.includes('/login') || finalUrl.includes('/checkpoint')) return true;
  const lower = html.slice(0, 60000).toLowerCase();
  const hasLoginForm =
    lower.includes('id="login_form"') ||
    lower.includes('action="/login/') ||
    lower.includes('you must log in to continue') ||
    lower.includes('log in to facebook');
  const hasAnyVideoHints =
    html.includes('playable_url') ||
    html.includes('browser_native_') ||
    /\/videos\/\d{8,}/.test(html) ||
    /\/reel\/\d{8,}/.test(html);
  return hasLoginForm && !hasAnyVideoHints;
}

export function parseFacebookHtml(html: string, sourceUrl: string): ScanResponse {
  const pageTitle = extractPageTitle(html);
  const drafts = new Map<string, MutableVideoDraft>();
  extractVideosViaRegex(html, drafts);

  const videos: DiscoveredVideo[] = [];
  let idx = 1;
  for (const draft of drafts.values()) {
    const resolved = Boolean(draft.hdUrl || draft.sdUrl);
    videos.push({
      id: draft.id,
      title: draft.title || `${pageTitle} — Video ${idx}`,
      pageUrl: draft.pageUrl || `https://www.facebook.com/watch/?v=${draft.id}`,
      hdUrl: draft.hdUrl,
      sdUrl: draft.sdUrl,
      thumbnailUrl: draft.thumbnailUrl,
      durationSeconds: draft.durationSeconds,
      width: draft.width,
      height: draft.height,
      resolved,
    });
    idx++;
  }

  // Sort resolved videos first so immediate downloads begin right away
  videos.sort((a, b) => Number(b.resolved) - Number(a.resolved));

  const needsResolutionCount = videos.filter((v) => !v.resolved).length;

  if (videos.length === 0) {
    if (isLoginWalledHtml(html, sourceUrl)) {
      return {
        status: 'login_required',
        pageTitle,
        normalizedUrl: sourceUrl,
        videos: [],
        needsResolutionCount: 0,
        message:
          'Facebook asked for login to view this page. Paste your Facebook session cookies, upload a saved page HTML file, or use the Desktop App.',
      };
    }

    return {
      status: 'empty',
      pageTitle,
      normalizedUrl: sourceUrl,
      videos: [],
      needsResolutionCount: 0,
      message:
        'No public videos were detected in the initial page response. Try pasting the direct /videos URL, adding session cookies, or dropping a saved Page HTML file.',
    };
  }

  return {
    status: 'ok',
    pageTitle,
    normalizedUrl: sourceUrl,
    videos,
    needsResolutionCount,
  };
}

export async function scanFacebookPage(
  rawUrl: string,
  rawCookies?: string
): Promise<ScanResponse> {
  const validated = validateFacebookPageUrl(rawUrl);
  const normalized = normalizePageTargetUrl(validated);
  const cookieHeader = sanitizeCookieHeader(rawCookies);

  const { html, finalUrl } = await safeFetchFacebookHtml(normalized, cookieHeader);
  const primary = parseFacebookHtml(html, finalUrl);

  // If primary desktop page yielded 0 videos and wasn't already mbasic, try mbasic fallback
  if (primary.videos.length === 0 && !normalized.pathname.includes('/watch')) {
    try {
      const mbasicUrl = new URL(normalized.toString());
      mbasicUrl.hostname = 'mbasic.facebook.com';
      const fallback = await safeFetchFacebookHtml(mbasicUrl, cookieHeader);
      const parsedFallback = parseFacebookHtml(fallback.html, fallback.finalUrl);
      if (parsedFallback.videos.length > 0) {
        return parsedFallback;
      }
    } catch {
      // Keep primary result if fallback fails
    }
  }

  return primary;
}

export async function resolveSingleVideo(
  videoUrlOrId: string,
  rawCookies?: string
): Promise<DiscoveredVideo> {
  const cookieHeader = sanitizeCookieHeader(rawCookies);
  const isNumericId = /^\d{8,22}$/.test(videoUrlOrId.trim());
  const targetUrl = isNumericId
    ? validateFacebookPageUrl(`https://www.facebook.com/watch/?v=${videoUrlOrId.trim()}`)
    : validateFacebookPageUrl(videoUrlOrId);

  const { html, finalUrl } = await safeFetchFacebookHtml(targetUrl, cookieHeader);
  const parsed = parseFacebookHtml(html, finalUrl);

  const resolvedMatch = parsed.videos.find((v) => v.resolved);
  if (resolvedMatch) {
    return resolvedMatch;
  }

  // Fallback to mobile watch page which often exposes sd_src / hd_src cleanly
  const mobileUrl = new URL(targetUrl.toString());
  mobileUrl.hostname = 'm.facebook.com';
  const mobileRes = await safeFetchFacebookHtml(mobileUrl, cookieHeader);
  const mobileParsed = parseFacebookHtml(mobileRes.html, mobileRes.finalUrl);
  const mobileResolved = mobileParsed.videos.find((v) => v.resolved);
  if (mobileResolved) {
    return mobileResolved;
  }

  throw new Error(
    parsed.status === 'login_required'
      ? 'Login required to access this video stream.'
      : 'Could not extract direct MP4 stream for this video.'
  );
}
