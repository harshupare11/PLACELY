import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const BACKEND_URL = new URL(process.env.BACKEND_URL || 'http://127.0.0.1:4000');

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.resolve(DATA_DIR, 'admin-store.json');

// Verify resolved path stays strictly inside DATA_DIR
if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store file path');
}

const ENV_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

interface AdminAccountRecord {
  email: string;
  passwordHash: string;
  salt: string;
  claimedAt: string;
}

interface AdminConfig {
  requireLoginOnLaunch: boolean;
  accountTierOverride: string;
  systemAnnouncement: string;
  updatedAt: string;
}

interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  detail: string;
  createdAt: string;
}

interface AdminStoreData {
  adminAccount: AdminAccountRecord | null;
  config: AdminConfig;
  auditLogs: AuditLogEntry[];
}

interface SessionTokenPayload {
  sub: string;
  email: string;
  role: 'admin';
  jti: string;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  admin?: {
    email: string;
    jti: string;
  };
}

const DEFAULT_STORE: AdminStoreData = {
  adminAccount: null,
  config: {
    requireLoginOnLaunch: false,
    accountTierOverride: 'Pro Account',
    systemAnnouncement: '',
    updatedAt: new Date().toISOString(),
  },
  auditLogs: [],
};

function ensureStoreLoaded(): AdminStoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_FILE)) {
      fs.writeFileSync(STORE_FILE, JSON.stringify(DEFAULT_STORE, null, 2), {
        mode: 0o600,
      });
      return structuredClone(DEFAULT_STORE);
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AdminStoreData>;
    return {
      adminAccount: parsed.adminAccount ?? null,
      config: { ...DEFAULT_STORE.config, ...(parsed.config ?? {}) },
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

function saveStore(data: AdminStoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = path.resolve(DATA_DIR, `admin-store.${process.pid}.tmp`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp store path');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmpFile, STORE_FILE);
}

let store: AdminStoreData = ensureStoreLoaded();

function appendAuditLog(actor: string, action: string, detail: string): void {
  const entry: AuditLogEntry = {
    id: `aud-${crypto.randomUUID()}`,
    actor,
    action,
    detail,
    createdAt: new Date().toISOString(),
  };
  store.auditLogs = [entry, ...store.auditLogs].slice(0, 50);
  saveStore(store);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function constantTimeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function constantTimeCompareHex(hexA: string, hexB: string): boolean {
  if (hexA.length !== hexB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(hexA, 'hex'), Buffer.from(hexB, 'hex'));
}

// Token signing & revocation
const revokedTokens = new Map<string, number>();

function pruneRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) revokedTokens.delete(jti);
  }
}

function signSessionToken(email: string): string {
  const now = Date.now();
  const payload: SessionTokenPayload = {
    sub: 'admin',
    email,
    role: 'admin',
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (
      decoded.role !== 'admin' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now() ||
      !decoded.jti ||
      !decoded.email
    ) {
      return null;
    }
    pruneRevokedTokens();
    if (revokedTokens.has(decoded.jti)) return null;
    return decoded;
  } catch {
    return null;
  }
}

// Simple in-memory rate limiter for login attempts
const loginFailures = new Map<string, { count: number; resetAt: number }>();
const MAX_LOGIN_ATTEMPTS = 10;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry) return true;
  if (entry.resetAt <= now) {
    loginFailures.delete(ip);
    return true;
  }
  return entry.count < MAX_LOGIN_ATTEMPTS;
}

function recordFailure(ip: string): void {
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginFailures.set(ip, { count: 1, resetAt: now + LOCK_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailures(ip: string): void {
  loginFailures.delete(ip);
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Session is invalid or has expired.' });
    return;
  }
  req.admin = { email: verified.email, jti: verified.jti };
  next();
}

function isValidEmail(email: unknown): email is string {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  return (
    trimmed.length >= 3 &&
    trimmed.length <= 120 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Forward modular /api/v1 requests to the standalone backend service before body parsing/Vite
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
            message: 'Backend API service is unavailable. Ensure backend is running on port 4000.',
          },
        });
      }
    });

    req.pipe(proxyReq);
  });

  app.use(express.json({ limit: '100kb' }));

  // Public auth status endpoint (exposes zero credentials or hashes)
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const configuredViaEnv = ENV_ADMIN_PASSCODE.length > 0;
    const needsSetup = !configuredViaEnv && !store.adminAccount;
    res.json({
      configuredViaEnv,
      needsSetup,
      requireLoginOnLaunch: store.config.requireLoginOnLaunch,
      accountTierOverride: store.config.accountTierOverride,
      systemAnnouncement: store.config.systemAnnouncement,
    });
  });

  // One-time first-run admin claim endpoint (only active when no env passcode and unclaimed)
  app.post('/api/admin/setup', (req: Request, res: Response) => {
    if (ENV_ADMIN_PASSCODE.length > 0) {
      res.status(403).json({
        error: 'Admin passcode is managed via server environment configuration.',
      });
      return;
    }
    if (store.adminAccount) {
      res.status(403).json({ error: 'Admin account has already been claimed.' });
      return;
    }

    const { email, password } = req.body ?? {};
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid admin email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({
        error: 'Password must be between 8 and 128 characters.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    store.adminAccount = {
      email: normalizedEmail,
      passwordHash,
      salt,
      claimedAt: new Date().toISOString(),
    };
    saveStore(store);
    appendAuditLog(
      normalizedEmail,
      'Admin Account Claimed',
      'Initial admin credentials configured on server.'
    );

    const token = signSessionToken(normalizedEmail);
    res.status(201).json({
      token,
      admin: { email: normalizedEmail, role: 'admin' },
    });
  });

  // Admin Login endpoint
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many failed login attempts. Please try again in 15 minutes.',
      });
      return;
    }

    const { email, password } = req.body ?? {};
    if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    if (ENV_ADMIN_PASSCODE.length > 0) {
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid admin email address.' });
        return;
      }
      const ok = constantTimeCompareStrings(password, ENV_ADMIN_PASSCODE);
      if (!ok) {
        recordFailure(clientIp);
        res.status(401).json({ error: 'Invalid admin credentials.' });
        return;
      }
      clearFailures(clientIp);
      const normalizedEmail = email.trim().toLowerCase();
      appendAuditLog(normalizedEmail, 'Admin Sign-In', 'Authenticated via environment passcode.');
      const token = signSessionToken(normalizedEmail);
      res.json({ token, admin: { email: normalizedEmail, role: 'admin' } });
      return;
    }

    if (!store.adminAccount) {
      res.status(400).json({
        error: 'Admin account has not been configured yet. Complete first-run setup.',
      });
      return;
    }

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid admin email address.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const candidateHash = hashPassword(password, store.adminAccount.salt);
    const emailMatches = constantTimeCompareStrings(
      normalizedEmail,
      store.adminAccount.email
    );
    const hashMatches = constantTimeCompareHex(
      candidateHash,
      store.adminAccount.passwordHash
    );

    if (!emailMatches || !hashMatches) {
      recordFailure(clientIp);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    clearFailures(clientIp);
    appendAuditLog(normalizedEmail, 'Admin Sign-In', 'Session started via password.');
    const token = signSessionToken(normalizedEmail);
    res.json({ token, admin: { email: normalizedEmail, role: 'admin' } });
  });

  // Admin Logout endpoint
  app.post('/api/admin/logout', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified) {
      revokedTokens.set(verified.jti, verified.exp);
      appendAuditLog(verified.email, 'Admin Sign-Out', 'Session terminated.');
    }
    res.json({ ok: true });
  });

  // Protected Admin Session & Dashboard Data
  app.get('/api/admin/session', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      admin: { email: req.admin!.email, role: 'admin' },
      configuredViaEnv: ENV_ADMIN_PASSCODE.length > 0,
      config: store.config,
      auditLogs: store.auditLogs,
    });
  });

  // Protected Admin Configuration Update
  app.patch('/api/admin/config', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body ?? {};
    const nextConfig: AdminConfig = { ...store.config };

    if (typeof body.requireLoginOnLaunch === 'boolean') {
      nextConfig.requireLoginOnLaunch = body.requireLoginOnLaunch;
    }
    if (
      typeof body.accountTierOverride === 'string' &&
      body.accountTierOverride.trim().length > 0 &&
      body.accountTierOverride.trim().length <= 40
    ) {
      nextConfig.accountTierOverride = body.accountTierOverride.trim();
    }
    if (typeof body.systemAnnouncement === 'string') {
      nextConfig.systemAnnouncement = body.systemAnnouncement.trim().slice(0, 240);
    }
    nextConfig.updatedAt = new Date().toISOString();

    store.config = nextConfig;
    saveStore(store);
    appendAuditLog(
      req.admin!.email,
      'Updated Admin Settings',
      `Startup gate: ${nextConfig.requireLoginOnLaunch ? 'On' : 'Off'} · Tier: ${nextConfig.accountTierOverride}`
    );

    res.json({ config: store.config, auditLogs: store.auditLogs });
  });

  // Protected Admin Password Rotation (for claimed accounts)
  app.post(
    '/api/admin/change-password',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      if (ENV_ADMIN_PASSCODE.length > 0) {
        res.status(400).json({
          error: 'Passcode is controlled by the ADMIN_PASSCODE server secret.',
        });
        return;
      }
      if (!store.adminAccount) {
        res.status(400).json({ error: 'No claimed admin account found.' });
        return;
      }

      const { currentPassword, newPassword } = req.body ?? {};
      if (
        typeof currentPassword !== 'string' ||
        typeof newPassword !== 'string' ||
        newPassword.length < 8 ||
        newPassword.length > 128
      ) {
        res.status(400).json({
          error: 'New password must be between 8 and 128 characters.',
        });
        return;
      }

      const currentHash = hashPassword(currentPassword, store.adminAccount.salt);
      if (!constantTimeCompareHex(currentHash, store.adminAccount.passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const newSalt = crypto.randomBytes(16).toString('hex');
      store.adminAccount = {
        ...store.adminAccount,
        salt: newSalt,
        passwordHash: hashPassword(newPassword, newSalt),
      };
      saveStore(store);
      appendAuditLog(
        req.admin!.email,
        'Password Rotated',
        'Admin password updated with fresh salt.'
      );

      res.json({ ok: true, auditLogs: store.auditLogs });
    }
  );

  // Protected Audit Log Clear
  app.delete(
    '/api/admin/audit-logs',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      store.auditLogs = [];
      saveStore(store);
      appendAuditLog(req.admin!.email, 'Audit Log Cleared', 'Previous entries cleared.');
      res.json({ auditLogs: store.auditLogs });
    }
  );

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
