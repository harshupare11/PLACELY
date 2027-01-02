import type { Request } from 'express';

/**
 * Shared admin session cookie + CSRF constants used by the admin module and the
 * workspace (profile) auth middleware so browser sessions survive page refreshes
 * without ever persisting bearer tokens in web storage.
 */
export const ADMIN_SESSION_COOKIE_NAME = 'placely_admin_session';
export const CSRF_HEADER_NAME = 'x-placely-csaf';
export const CSRF_HEADER_VALUE = '1';

const MUTATING_METHODS: ReadonlySet<string> = new Set([
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

export function readAdminSessionCookieToken(req: Request): string {
  const rawCookie = req.headers.cookie;
  if (typeof rawCookie !== 'string' || rawCookie.length === 0) {
    return '';
  }

  for (const part of rawCookie.split(';')) {
    const separatorIndex = part.indexOf('=');
    if (separatorIndex === -1) {
      continue;
    }
    const name = part.slice(0, separatorIndex).trim();
    if (name === ADMIN_SESSION_COOKIE_NAME) {
      return part.slice(separatorIndex + 1).trim();
    }
  }

  return '';
}

export function isMutatingRequest(req: Request): boolean {
  return MUTATING_METHODS.has(req.method.toUpperCase());
}

export function hasValidCsrfHeader(req: Request): boolean {
  return req.header(CSRF_HEADER_NAME) === CSRF_HEADER_VALUE;
}
