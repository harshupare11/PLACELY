import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const BACKEND_URL = new URL(process.env.BACKEND_URL || 'http://127.0.0.1:4000');

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Forward all modular API traffic to the standalone Placely backend service
  // (Modules 1-4: admin auth, users/profile, applications, interviews,
  // resumes, activity feed, notifications, and Gemini AI assistance).
  app.use('/api/v1', (req: Request, res: Response) => {
    const proxyHeaders: http.OutgoingHttpHeaders = {
      ...req.headers,
      host: BACKEND_URL.host,
      'x-forwarded-for': req.ip || req.socket.remoteAddress || '',
    };

    const proxyReq = http.request(
      {
        protocol: BACKEND_URL.protocol,
        hostname: BACKEND_URL.hostname,
        port: BACKEND_URL.port || 80,
        method: req.method,
        path: req.originalUrl,
        headers: proxyHeaders,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({
          success: false,
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message:
              'Backend API service is unavailable. Ensure the backend is running on port 4000.',
          },
        });
      }
    });

    req.pipe(proxyReq);
  });

  // Health probes proxy to the backend so load balancers observe true readiness.
  app.get('/health', (req: Request, res: Response) => {
    const proxyHeaders: http.OutgoingHttpHeaders = {
      ...req.headers,
      host: BACKEND_URL.host,
    };
    const proxyReq = http.request(
      {
        protocol: BACKEND_URL.protocol,
        hostname: BACKEND_URL.hostname,
        port: BACKEND_URL.port || 80,
        method: 'GET',
        path: '/health',
        headers: proxyHeaders,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );
    proxyReq.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({ status: 'down', error: 'Backend unavailable' });
      }
    });
    proxyReq.end();
  });

  // Mount Vite in dev or serve built dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Career Hub server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

