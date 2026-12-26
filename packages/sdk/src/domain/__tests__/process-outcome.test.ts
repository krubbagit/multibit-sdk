import { describe, it, expect } from 'vitest';
import { classifyProcess, FAILED_PROCESS_FALLBACK_MESSAGE } from '../process-outcome';
import { EntityStatus } from '../enums.generated';

describe('classifyProcess', () => {
  it.each([EntityStatus.Active, EntityStatus.Completed, EntityStatus.Awarded, EntityStatus.Paused])(
    'status %i is ok',
    status => {
      expect(classifyProcess({ status })).toEqual({ kind: 'ok', status });
    },
  );

  it('classifies Failed as failed and carries errMsg', () => {
    expect(classifyProcess({ status: EntityStatus.Failed, errMsg: 'Not enough wood' })).toEqual({
      kind: 'failed',
      message: 'Not enough wood',
    });
  });

  it('uses a fallback message when a Failed process has no errMsg', () => {
    expect(classifyProcess({ status: EntityStatus.Failed })).toEqual({
      kind: 'failed',
      message: FAILED_PROCESS_FALLBACK_MESSAGE,
    });
    expect(classifyProcess({ status: EntityStatus.Failed, errMsg: '  ' })).toEqual({
      kind: 'failed',
      message: FAILED_PROCESS_FALLBACK_MESSAGE,
    });
  });
});
