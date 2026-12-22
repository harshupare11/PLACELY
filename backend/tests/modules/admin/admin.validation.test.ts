import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestError } from '../../../src/common/errors.js';
import {
  parseAuditLogLimit,
  validateChangePasswordInput,
  validateLoginInput,
  validateSetupInput,
  validateUpdateConfigInput,
} from '../../../src/modules/admin/admin.validation.js';

describe('admin validation', () => {
  it('normalizes email and validates setup password bounds', () => {
    const valid = validateSetupInput({
      email: '  Admin@Placely.Dev ',
      password: 'Password123!',
    });
    assert.deepEqual(valid, {
      email: 'admin@placely.dev',
      password: 'Password123!',
    });

    assert.throws(() => validateSetupInput(null), BadRequestError);
    assert.throws(() => validateSetupInput([]), BadRequestError);
    assert.throws(() => validateSetupInput({ email: 'bad-email', password: 'Password123!' }), BadRequestError);
    assert.throws(() => validateSetupInput({ email: 'a@b.co', password: 'short' }), BadRequestError);
    assert.throws(
      () => validateSetupInput({ email: 'a@b.co', password: 'x'.repeat(129) }),
      BadRequestError
    );
  });

  it('validates login input', () => {
    const valid = validateLoginInput({ email: 'ADMIN@example.com', password: 'pw' });
    assert.equal(valid.email, 'admin@example.com');
    assert.throws(() => validateLoginInput({ email: 'admin@example.com', password: '' }), BadRequestError);
  });

  it('validates partial config updates and rejects invalid types or empty payloads', () => {
    const valid = validateUpdateConfigInput({
      requireLoginOnLaunch: true,
      accountTierOverride: '  Enterprise Cohort ',
      systemAnnouncement: `  ${'A'.repeat(260)}  `,
    });

    assert.equal(valid.requireLoginOnLaunch, true);
    assert.equal(valid.accountTierOverride, 'Enterprise Cohort');
    assert.equal(valid.systemAnnouncement?.length, 240);

    assert.throws(() => validateUpdateConfigInput({}), BadRequestError);
    assert.throws(() => validateUpdateConfigInput({ requireLoginOnLaunch: 'yes' }), BadRequestError);
    assert.throws(() => validateUpdateConfigInput({ accountTierOverride: '   ' }), BadRequestError);
    assert.throws(
      () => validateUpdateConfigInput({ accountTierOverride: 'x'.repeat(41) }),
      BadRequestError
    );
    assert.throws(() => validateUpdateConfigInput({ systemAnnouncement: 123 }), BadRequestError);
  });

  it('validates password rotation rules and audit log limits', () => {
    assert.throws(
      () =>
        validateChangePasswordInput({
          currentPassword: 'Password123!',
          newPassword: 'Password123!',
        }),
      BadRequestError
    );
    assert.throws(
      () => validateChangePasswordInput({ currentPassword: '', newPassword: 'NewPassword123!' }),
      BadRequestError
    );
    assert.throws(
      () => validateChangePasswordInput({ currentPassword: 'OldPassword123!', newPassword: '123' }),
      BadRequestError
    );

    assert.equal(parseAuditLogLimit(undefined), 50);
    assert.equal(parseAuditLogLimit('25'), 25);
    assert.throws(() => parseAuditLogLimit('0'), BadRequestError);
    assert.throws(() => parseAuditLogLimit('101'), BadRequestError);
    assert.throws(() => parseAuditLogLimit('abc'), BadRequestError);
  });
});
