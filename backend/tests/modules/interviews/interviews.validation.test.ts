import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  validateCreateInterviewInput,
  validateUpdateInterviewInput,
} from '../../../src/modules/interviews/interviews.validation.js';

describe('interviews input validation', () => {
  it('rejects missing applicationId and invalid enum values', () => {
    assert.throws(
      () =>
        validateCreateInterviewInput({
          roundType: 'Technical',
          format: 'Video',
          scheduledDate: '2026-12-30',
          scheduledTime: '09:00',
        }),
      /applicationId/
    );

    assert.throws(
      () =>
        validateCreateInterviewInput({
          applicationId: 'app-1',
          roundType: 'Screening',
          format: 'Video',
          scheduledDate: '2026-12-30',
          scheduledTime: '09:00',
        }),
      /roundType must be one of/
    );

    assert.throws(
      () =>
        validateCreateInterviewInput({
          applicationId: 'app-1',
          roundType: 'Technical',
          format: 'Phone',
          scheduledDate: '2026-12-30',
          scheduledTime: '09:00',
        }),
      /format must be one of/
    );
  });

  it('rejects malformed dates, times, and lead times', () => {
    assert.throws(
      () =>
        validateCreateInterviewInput({
          applicationId: 'app-1',
          roundType: 'Technical',
          format: 'Video',
          scheduledDate: '2026-13-45',
          scheduledTime: '09:00',
        }),
      /scheduledDate is not a valid calendar date/
    );

    assert.throws(
      () =>
        validateCreateInterviewInput({
          applicationId: 'app-1',
          roundType: 'Technical',
          format: 'Video',
          scheduledDate: '2026-12-30',
          scheduledTime: '9:00',
        }),
      /scheduledTime must use 24-hour HH:MM format/
    );

    assert.throws(
      () =>
        validateUpdateInterviewInput({ reminderLeadTime: '3 hours before' }),
      /reminderLeadTime must be one of/
    );
  });

  it('normalizes optional fields and rejects empty update payloads', () => {
    const parsed = validateCreateInterviewInput({
      applicationId: 'app-1',
      roundType: 'Assessment',
      format: 'Take-home',
      scheduledDate: '2026-12-30',
      scheduledTime: '23:59',
      prepNotes: '  Focus on WebSockets.  ',
    });
    assert.equal(parsed.prepNotes, 'Focus on WebSockets.');
    assert.equal(parsed.reminderLeadTime, undefined);

    assert.throws(() => validateUpdateInterviewInput({}), /Provide at least one interview field/);
  });
});

