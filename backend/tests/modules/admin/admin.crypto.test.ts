import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  constantTimeCompareHex,
  constantTimeCompareStrings,
  generateSalt,
  hashPassword,
  signSessionToken,
  verifySessionToken,
} from '../../../src/modules/admin/admin.crypto.js';

describe('admin crypto utilities', () => {
  it('hashes passwords with unique salts and verifies in constant time', () => {
    const saltA = generateSalt();
    const saltB = generateSalt();
    assert.notEqual(saltA, saltB);

    const hashA = hashPassword('CorrectHorseBatteryStaple', saltA);
    const hashA2 = hashPassword('CorrectHorseBatteryStaple', saltA);
    const hashWrong = hashPassword('WrongPassword', saltA);

    assert.equal(constantTimeCompareHex(hashA, hashA2), true);
    assert.equal(constantTimeCompareHex(hashA, hashWrong), false);
    assert.equal(constantTimeCompareHex('abc', hashA), false);
    assert.equal(constantTimeCompareStrings('secret-passcode', 'secret-passcode'), true);
    assert.equal(constantTimeCompareStrings('secret-passcode', 'other-passcode'), false);
  });

  it('signs and verifies session tokens and rejects tampered or expired tokens', () => {
    const secret = '0123456789abcdef0123456789abcdef';
    const now = 1_700_000_000_000;

    const token = signSessionToken({
      email: 'admin@placely.dev',
      secret,
      ttlMs: 60_000,
      nowMs: now,
    });

    const verified = verifySessionToken(token, secret, now + 10_000);
    assert.ok(verified);
    assert.equal(verified.email, 'admin@placely.dev');
    assert.equal(verified.role, 'admin');

    // Expired
    assert.equal(verifySessionToken(token, secret, now + 60_000), null);

    // Wrong secret
    assert.equal(verifySessionToken(token, 'ffffffffffffffffffffffffffffffff', now + 1_000), null);

    // Tampered payload
    const [, sig] = token.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({
        sub: 'admin',
        email: 'hacker@placely.dev',
        role: 'admin',
        jti: 'forged',
        iat: now,
        exp: now + 60_000,
      })
    ).toString('base64url');
    assert.equal(verifySessionToken(`${forgedPayload}.${sig}`, secret, now + 1_000), null);

    // Malformed
    assert.equal(verifySessionToken('not-a-token', secret, now), null);
  });
});
