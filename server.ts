import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import {
  parseFacebookHtml,
  resolveSingleVideo,
  sanitizeDownloadFilename,
  scanFacebookPage,
  validateMediaCdnUrl,
} from './src/server/facebookExtractor.ts';
import { generateDesktopPythonApp } from './src/server/desktopScriptGenerator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/scan', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { url?: unknown; cookies?: unknown };
      if (typeof body.url !== 'string' || !body.url.trim()) {
        res.status(400).json({
          status: 'error',
          pageTitle: 'Invalid Request',
          normalizedUrl: '',
          videos: [],
          needsResolutionCount: 0,
          message: 'Please provide a valid Facebook page URL.',
        });
        return;
      }

      const cookies = typeof body.cookies === 'string' ? body.cookies : undefined;
      const result = await scanFacebookPage(body.url, cookies);
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to scan Facebook page.';
      res.status(400).json({
        status: 'error',
        pageTitle: 'Scan Error',
        normalizedUrl: '',
        videos: [],
        needsResolutionCount: 0,
        message,
      });
    }
  });

  app.post('/api/scan-html', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { htmlContent?: unknown; sourceUrl?: unknown };
      if (typeof body.htmlContent !== 'string' || body.htmlContent.trim().length < 50) {
        res.status(400).json({
          status: 'error',
          pageTitle: 'Invalid HTML',
          normalizedUrl: '',
          videos: [],
          needsResolutionCount: 0,
          message: 'Please paste or upload valid Facebook page HTML content.',
        });
        return;
      }

      const sourceUrl =
        typeof body.sourceUrl === 'string' && body.sourceUrl.trim()
          ? body.sourceUrl.trim()
          : 'https://www.facebook.com/';

      const result = parseFacebookHtml(body.htmlContent, sourceUrl);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not parse HTML.';
      res.status(400).json({
        status: 'error',
        pageTitle: 'Parse Error',
        normalizedUrl: '',
        videos: [],
        needsResolutionCount: 0,
        message,
      });
    }
  });

  app.post('/api/resolve-video', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { videoUrl?: unknown; cookies?: unknown };
      if (typeof body.videoUrl !== 'string' || !body.videoUrl.trim()) {
        res.status(400).json({ error: 'Missing videoUrl parameter.' });
        return;
      }
      const cookies = typeof body.cookies === 'string' ? body.cookies : undefined;
      const resolved = await resolveSingleVideo(body.videoUrl, cookies);
      res.json({ video: resolved });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to resolve video stream.';
      res.status(422).json({ error: message });
    }
  });

  app.get('/api/download', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      const rawTitle = typeof req.query.title === 'string' ? req.query.title : 'video';
      const rawId = typeof req.query.id === 'string' ? req.query.id : 'fb';

      let currentUrl = validateMediaCdnUrl(rawUrl);

      let upstream: globalThis.Response | null = null;
      for (let hop = 0; hop <= 3; hop++) {
        const candidate = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Referer: 'https://www.facebook.com/',
          },
          signal: AbortSignal.timeout(30000),
        });

        if (candidate.status >= 300 && candidate.status < 400) {
          const loc = candidate.headers.get('location');
          if (!loc) break;
          currentUrl = validateMediaCdnUrl(new URL(loc, currentUrl).toString());
          continue;
        }

        upstream = candidate;
        break;
      }

      if (!upstream || !upstream.ok || !upstream.body) {
        res.status(502).json({ error: 'Upstream video CDN returned an error.' });
        return;
      }

      const filename = sanitizeDownloadFilename(rawTitle, rawId);
      const contentLength = upstream.headers.get('content-length');
      const contentType = upstream.headers.get('content-type') || 'video/mp4';

      res.setHeader('Content-Type', contentType.includes('video') ? contentType : 'video/mp4');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      if (contentLength && /^\d+$/.test(contentLength)) {
        res.setHeader('Content-Length', contentLength);
      }

      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).end();
        } else {
          res.end();
        }
      });
      nodeStream.pipe(res);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Download stream failed.';
      if (!res.headersSent) {
        res.status(400).json({ error: message });
      }
    }
  });

  app.get('/api/desktop-app', (_req: Request, res: Response) => {
    const scriptContent = generateDesktopPythonApp();
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="PageVault_Desktop.py"');
    res.send(scriptContent);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PageVault server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
