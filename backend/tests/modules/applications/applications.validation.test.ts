import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestError } from '../../../src/common/errors.js';
import {
  validateCreateApplicationInput,
  validateCreateChecklistInput,
  validateCreateNoteInput,
  validateListApplicationsQuery,
  validateUpdateApplicationInput,
  validateUpdateChecklistInput,
  validateUpdateStatusInput,
} from '../../../src/modules/applications/applications.validation.js';

describe('applications validation', () => {
  it('validates application creation payloads, dates, URLs, and recruiter details', () => {
    const valid = validateCreateApplicationInput({
      company: '  Acme Corp ',
      role: ' Senior Frontend Engineer ',
      location: '',
      appliedDate: '2026-12-18',
      followUpDate: '',
      status: 'Shortlisted',
      jobUrl: 'https://acme.example/jobs/1',
      salaryRange: '$150k - $180k',
      notes: 'Strong referral',
      recruiter: {
        name: 'Jane Doe',
        role: 'Technical Recruiter',
        email: 'Jane@Acme.Example',
      },
    });

    assert.equal(valid.company, 'Acme Corp');
    assert.equal(valid.location, 'Remote');
    assert.equal(valid.status, 'Shortlisted');
    assert.equal(valid.recruiter?.email, 'jane@acme.example');

    assert.throws(
      () => validateCreateApplicationInput({ company: '', role: 'Dev', appliedDate: '2026-12-18' }),
      BadRequestError
    );
    assert.throws(
      () =>
        validateCreateApplicationInput({
          company: 'Acme',
          role: 'Dev',
          appliedDate: '2026-02-31',
        }),
      BadRequestError
    );
    assert.throws(
      () =>
        validateCreateApplicationInput({
          company: 'Acme',
          role: 'Dev',
          appliedDate: '2026-12-18',
          jobUrl: 'ftp://invalid-scheme.example',
        }),
      BadRequestError
    );
    assert.throws(
      () =>
        validateCreateApplicationInput({
          company: 'Acme',
          role: 'Dev',
          appliedDate: '2026-12-18',
          status: 'Offer',
        }),
      BadRequestError
    );
  });

  it('validates list queries, partial updates, status transitions, notes, and checklists', () => {
    const query = validateListApplicationsQuery({
      status: 'Interview',
      q: 'tech',
      sort: 'company',
      page: '2',
      limit: '5',
    });
    assert.deepEqual(query, {
      status: 'Interview',
      q: 'tech',
      sort: 'company',
      page: 2,
      limit: 5,
    });

    assert.throws(() => validateListApplicationsQuery({ sort: 'salary' }), BadRequestError);
    assert.throws(() => validateListApplicationsQuery({ limit: '101' }), BadRequestError);
    assert.throws(() => validateUpdateApplicationInput({}), BadRequestError);
    assert.throws(() => validateUpdateStatusInput({ status: 'Unknown' }), BadRequestError);
    assert.throws(() => validateCreateNoteInput({ text: '   ' }), BadRequestError);
    assert.throws(() => validateCreateChecklistInput({ text: '' }), BadRequestError);
    assert.throws(() => validateUpdateChecklistInput({}), BadRequestError);
    assert.throws(() => validateUpdateChecklistInput({ completed: 'true' }), BadRequestError);
  });
});
