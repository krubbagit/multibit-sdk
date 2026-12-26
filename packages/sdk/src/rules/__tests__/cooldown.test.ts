import { describe, expect, it } from 'vitest';
import { findWorkflow } from '../../testing/config-fixtures';
import { EntityStatus, WorkflowType } from '../../domain';
import type { WorkflowDef } from '../../domain';
import { pseudoWorkflow } from '../eligibility';
import { cooldownRemaining } from '../cooldown';
import { makeView, proc, synthetic } from './helpers';

const { config } = synthetic();
const cook: WorkflowDef = findWorkflow(config, 1401, WorkflowType.Produce); // cooldown 30
const T0 = Date.UTC(2026, 9, 25, 10, 0, 0);

const done = (over = {}) =>
  proc({ processGuid: 'p1', workflowGuid: cook.workflowGuid, targetInvGuid: 'tgt', status: EntityStatus.Awarded, createdOnMs: T0, totalSeconds: 0, ...over });

describe('cooldownRemaining (real time)', () => {
  it('counts down from createdOn + totalSeconds + cooldown, rounding up', () => {
    const view = makeView([], { processes: [done()] });
    expect(cooldownRemaining(cook, 'tgt', view, T0 + 10_000)).toEqual({ remaining: 20, unit: 'seconds' });
    expect(cooldownRemaining(cook, 'tgt', view, T0 + 10_500)).toEqual({ remaining: 20, unit: 'seconds' }); // 19.5 -> 20
    expect(cooldownRemaining(cook, 'tgt', view, T0 + 30_000).remaining).toBe(0);
    expect(cooldownRemaining(cook, 'tgt', view, T0 + 99_000).remaining).toBe(0);
  });

  it('starts at completion for a timed workflow (totalSeconds added)', () => {
    const view = makeView([], { processes: [done({ totalSeconds: 60 })] });
    expect(cooldownRemaining(cook, 'tgt', view, T0 + 60_000).remaining).toBe(30);
  });

  it('a process stored with totalSeconds 0 falls back to the workflow duration', () => {
    const timed = { ...cook, durationSecs: 20 };
    const view = makeView([], { processes: [done()] });
    expect(cooldownRemaining(timed, 'tgt', view, T0 + 20_000).remaining).toBe(30);
  });

  it('uses the latest Completed/Awarded process only', () => {
    const view = makeView([], { processes: [done({ processGuid: 'old', createdOnMs: T0 - 1_000_000 }), done({ processGuid: 'new', createdOnMs: T0 })] });
    expect(cooldownRemaining(cook, 'tgt', view, T0).remaining).toBe(30);
  });

  it('ignores Active, Failed and Cancelled processes, other targets and other workflows', () => {
    for (const status of [EntityStatus.Active, EntityStatus.Failed, EntityStatus.Cancelled]) {
      expect(cooldownRemaining(cook, 'tgt', makeView([], { processes: [done({ status })] }), T0).remaining).toBe(0);
    }
    expect(cooldownRemaining(cook, 'tgt', makeView([], { processes: [done({ targetInvGuid: 'other' })] }), T0).remaining).toBe(0);
    expect(cooldownRemaining(cook, 'tgt', makeView([], { processes: [done({ workflowGuid: 'other' })] }), T0).remaining).toBe(0);
  });

  it('is 0 when there is no previous run, or the run has no createdOn', () => {
    expect(cooldownRemaining(cook, 'tgt', makeView([]), T0).remaining).toBe(0);
    expect(cooldownRemaining(cook, 'tgt', makeView([], { processes: [done({ createdOnMs: undefined })] }), T0).remaining).toBe(0);
  });

  it('a Completed (awaiting unpack) process also starts the cooldown', () => {
    expect(cooldownRemaining(cook, 'tgt', makeView([], { processes: [done({ status: EntityStatus.Completed })] }), T0).remaining).toBe(30);
  });
});

describe('cooldownRemaining (turn based)', () => {
  const tb = (over = {}) => makeView([], { isTurnBased: true, currentTurn: 12, processes: [done({ startTurn: 10, totalTurns: 1, ...over })] });
  it('counts turns: startTurn + totalTurns + cooldown - currentTurn', () => {
    expect(cooldownRemaining(cook, 'tgt', tb(), 0)).toEqual({ remaining: 29, unit: 'turns' }); // 10 + 1 + 30 - 12
    expect(cooldownRemaining(cook, 'tgt', { ...tb(), currentTurn: 41 }, 0).remaining).toBe(0);
    expect(cooldownRemaining(cook, 'tgt', { ...tb(), currentTurn: 99 }, 0).remaining).toBe(0);
  });
});

describe('cooldownRemaining (no cooldown)', () => {
  it('a pseudo workflow and a zero-cooldown workflow are always 0', () => {
    const view = makeView([], { processes: [done()] });
    expect(cooldownRemaining(pseudoWorkflow(WorkflowType.Pickup), 'tgt', view, T0).remaining).toBe(0);
    expect(cooldownRemaining({ ...cook, cooldown: 0 }, 'tgt', view, T0).remaining).toBe(0);
  });

  it('reports the unit for the game mode even when 0', () => {
    expect(cooldownRemaining(cook, 'tgt', makeView([], { isTurnBased: true }), 0).unit).toBe('turns');
    expect(cooldownRemaining(cook, 'tgt', makeView([]), 0).unit).toBe('seconds');
  });
});
