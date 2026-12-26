import { describe, it, expect } from 'vitest';
import { runBackendContract } from '../testing/backend-contract';
import { FakeBackend } from '../testing/fake-backend';
import { BackendError } from '../errors';

runBackendContract('FakeBackend', () => new FakeBackend());

describe('BackendError', () => {
  it('carries kind, status and code and is an Error', () => {
    const e = new BackendError('rejected', 'nope', { status: 400, code: 'X' });
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('BackendError');
    expect(e.kind).toBe('rejected');
    expect(e.status).toBe(400);
    expect(e.code).toBe('X');
    expect(e.message).toBe('nope');
  });
});
