import { describe, expect, it } from 'vitest';
import { EntityStatus, ProcessType } from '../domain';
import { FAILED_PROCESS_FALLBACK_MESSAGE } from '../domain/process-outcome';
import { LOC, PLAYER, inv, proc } from '../rules/__tests__/helpers';
import { transferOutcome, transferRefusal, type ReadyTransfer } from '../transfers';

describe('transferRefusal', () => {
  const FULL = 'Destination has no space. Needs 1, 0 free of 20.';
  // A server without `errCode` repeats the status it was sent, which is 0, in none of the names of the enum.
  const ECHOED = 0 as EntityStatus;
  const refusal = (partial: Partial<Parameters<typeof proc>[0]>) => transferRefusal(proc({ processGuid: 'p', ...partial }));

  it('is undefined for a move that happened, also with blank texts', () => {
    expect(refusal({ status: EntityStatus.Awarded })).toBeUndefined();
    expect(refusal({ status: EntityStatus.Awarded, errMsg: ' ', errCode: '' })).toBeUndefined();
  });

  it('reads a server that sends only a text', () => {
    expect(refusal({ status: ECHOED, errMsg: FULL })).toEqual({ code: 'rejected', message: FULL });
  });

  it('reads a server that sends a code', () => {
    expect(refusal({ status: EntityStatus.Failed, errCode: 'no_space', errMsg: FULL })).toEqual({ code: 'no_space', message: FULL });
    expect(refusal({ status: ECHOED, errCode: 'no_space' })).toEqual({ code: 'no_space', message: FAILED_PROCESS_FALLBACK_MESSAGE });
  });

  it('has one code for a thing that is not there', () => {
    expect(refusal({ status: EntityStatus.Failed, errCode: 'item_not_found', errMsg: 'Source inventory not found.' })).toEqual({
      code: 'target_missing',
      message: 'Source inventory not found.',
    });
  });

  it('hands on a code it does not know, but not its text, which may not be for players', () => {
    for (const errCode of ['too_heavy', 'transfer_failed']) {
      expect(refusal({ status: EntityStatus.Failed, errCode, errMsg: 'Object reference not set.' })).toEqual({
        code: errCode,
        message: FAILED_PROCESS_FALLBACK_MESSAGE,
      });
    }
  });

  it('a failure without any text still has a message', () => {
    expect(refusal({ status: EntityStatus.Failed })).toEqual({ code: 'rejected', message: FAILED_PROCESS_FALLBACK_MESSAGE });
  });
});

describe('transferOutcome', () => {
  const ready = (destParentInvGuid: string): ReadyTransfer => ({
    row: inv({ resourceLevelId: 1 }),
    request: {
      processGuid: 'p',
      procType: ProcessType.IsTransfer,
      targetInvGuid: 'item',
      destParentInvGuid,
      playerInvGuid: PLAYER,
      locationInvGuid: LOC,
      quantity: 3,
    },
  });

  it('is what the bag gained or lost: the quantity asked for', () => {
    expect(transferOutcome(proc({ processGuid: 'p' }), ready(PLAYER))).toEqual({ bagDelta: 3 });
    expect(transferOutcome(proc({ processGuid: 'p' }), ready(LOC))).toEqual({ bagDelta: -3 });
  });

  it('is the reason when the server refused', () => {
    const refused = proc({ processGuid: 'p', status: EntityStatus.Failed, errCode: 'none_left', errMsg: 'None left.' });
    expect(transferOutcome(refused, ready(PLAYER))).toEqual({ code: 'none_left', message: 'None left.' });
  });
});
