import crypto from 'node:crypto';
import type { UserSessionTokenPayload } from './users.types.js';

export {
  constantTimeCompareHex,
  generateSalt,
  hashPassword,
} from '../admin/admin.crypto.js';

export function signUserSessionToken(params: {
  userId: number;
  email: string;
  secret: string;
  ttlMs: number;
  nowMs?: number;
}): string {
  const now = params.nowMs ?? Date.now();
  const payload: UserSessionTokenPayload = {
    sub: String(params.userId),
    userId: params.userId,
    email: params.email,
    role: 'user',
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + params.ttlMs,
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', params.secret)
    .update(payloadB64)
    .digest('base64url');

  return `${payloadB64}.${sigB64}`;
}

export function verifyUserSessionToken(
  token: string,
  secret: string,
  nowMs = Date.now()
): UserSessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<UserSessionTokenPayload>;

    if (
      decoded.role !== 'user' ||
      typeof decoded.userId !== 'number' ||
      !Number.isInteger(decoded.userId) ||
      decoded.userId <= 0 ||
      decoded.sub !== String(decoded.userId) ||
      typeof decoded.email !== 'string' ||
      decoded.email.length === 0 ||
      typeof decoded.jti !== 'string' ||
      decoded.jti.length === 0 ||
      typeof decoded.iat !== 'number' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= nowMs
    ) {
      return null;
    }

    return decoded as UserSessionTokenPayload;
  } catch {
    return null;
  }
}
