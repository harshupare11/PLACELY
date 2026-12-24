import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestError } from '../../../src/common/errors.js';
import {
  parseTargetUserId,
  validateCreateEducationInput,
  validateCreateSupportRequestInput,
  validateRegisterInput,
  validateSkillGroupsInput,
  validateSupportStatusInput,
  validateUpdateEducationInput,
  validateUpdateProfileInput,
  validateUserChangePasswordInput,
  validateUserLoginInput,
} from '../../../src/modules/users/users.validation.js';

describe('users & profile validation', () => {
  it('validates registration and login inputs', () => {
    const reg = validateRegisterInput({
      name: '  Taylor Swift  ',
      email: ' Taylor@Example.com ',
      password: 'Password123!',
      headline: ' Staff Engineer ',
      location: ' Seattle, WA ',
    });
    assert.deepEqual(reg, {
      name: 'Taylor Swift',
      email: 'taylor@example.com',
      password: 'Password123!',
      headline: 'Staff Engineer',
      location: 'Seattle, WA',
    });

    assert.throws(
      () => validateRegisterInput({ name: '   ', email: 't@e.co', password: 'Password123!' }),
      BadRequestError
    );
    assert.throws(
      () => validateRegisterInput({ name: 'Taylor', email: 'bad', password: 'Password123!' }),
      BadRequestError
    );
    assert.throws(
      () => validateRegisterInput({ name: 'Taylor', email: 't@e.co', password: 'short' }),
      BadRequestError
    );

    const login = validateUserLoginInput({ email: ' User@Test.io ', password: 'secret' });
    assert.equal(login.email, 'user@test.io');
    assert.throws(
      () => validateUserLoginInput({ email: 'user@test.io', password: '' }),
      BadRequestError
    );
  });

  it('validates profile updates, lead times, and password changes', () => {
    const update = validateUpdateProfileInput({
      name: 'Alex M.',
      darkMode: true,
      defaultLeadTime: '1 hour before interview',
    });
    assert.equal(update.name, 'Alex M.');
    assert.equal(update.darkMode, true);

    assert.throws(() => validateUpdateProfileInput({}), BadRequestError);
    assert.throws(() => validateUpdateProfileInput({ darkMode: 'yes' }), BadRequestError);
    assert.throws(
      () => validateUpdateProfileInput({ defaultLeadTime: '5 minutes before' }),
      BadRequestError
    );

    const initialPw = validateUserChangePasswordInput({ newPassword: 'NewPassword1!' });
    assert.equal(initialPw.currentPassword, undefined);
    assert.throws(
      () =>
        validateUserChangePasswordInput({
          currentPassword: 'SamePassword1!',
          newPassword: 'SamePassword1!',
        }),
      BadRequestError
    );
  });

  it('validates education, skill groups deduplication, support requests, and userId', () => {
    const edu = validateCreateEducationInput({
      degree: ' M.S. CS ',
      institution: ' MIT ',
      period: '',
      details: ' Distributed Systems ',
    });
    assert.equal(edu.period, 'Present');
    assert.throws(() => validateCreateEducationInput({ degree: '', institution: 'MIT' }), BadRequestError);
    assert.throws(() => validateUpdateEducationInput({}), BadRequestError);

    const groups = validateSkillGroupsInput({
      skillGroups: [
        {
          id: 'sg-1',
          category: 'Frontend',
          skills: ['React', 'react', 'TypeScript'],
        },
      ],
    });
    assert.deepEqual(groups[0]?.skills, ['React', 'TypeScript']);

    assert.throws(
      () =>
        validateSkillGroupsInput({
          skillGroups: [
            { category: 'Frontend', skills: ['React'] },
            { category: 'frontend', skills: ['Vue'] },
          ],
        }),
      BadRequestError
    );

    assert.throws(() => validateCreateSupportRequestInput({ message: 'hi' }), BadRequestError);
    assert.equal(validateSupportStatusInput({ status: 'resolved' }), 'resolved');
    assert.throws(() => validateSupportStatusInput({ status: 'closed' }), BadRequestError);

    assert.equal(parseTargetUserId('2'), 2);
    assert.throws(() => parseTargetUserId('0'), BadRequestError);
    assert.throws(() => parseTargetUserId('abc'), BadRequestError);
  });
});
