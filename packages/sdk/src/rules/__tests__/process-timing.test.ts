import { describe, expect, it } from 'vitest';
import { findWorkflow } from '../../testing/config-fixtures';
import { EntityStatus, WorkflowType } from '../../domain';
import { completionRequest, effectiveTotals, processProgress, requiresUnpack } from '../process-timing';
import { proc, start579, synthetic } from './helpers';
import type { WorkflowDef } from '../../domain';

const T0 = Date.UTC(2026, 9, 25, 10, 0, 0);

describe('processProgress', () => {
  it('starts from resumedAt, else createdOn, else observedAt - completedSeconds', () => {
    const base = proc({ processGuid: 'p', status: EntityStatus.Active, totalSeconds: 10, completedSeconds: 4 });
    expect(processProgress({ ...base, resumedAtMs: T0, createdOnMs: T0 - 99_000 }, T0 + 5_000, T0 + 77_000).elapsedSeconds).toBe(5);
    expect(processProgress({ ...base, createdOnMs: T0 }, T0 + 6_000, T0 + 77_000).elapsedSeconds).toBe(6);
    expect(processProgress(base, T0 + 3_000, T0).elapsedSeconds).toBe(7); // start = T0 - 4 s
  });

  it('fraction clamps to 0..1 and due flips at total', () => {
    const p = proc({ processGuid: 'p', status: EntityStatus.Active, totalSeconds: 10, createdOnMs: T0 });
    expect(processProgress(p, T0 - 5_000, T0)).toMatchObject({ elapsedSeconds: 0, fraction: 0, due: false });
    expect(processProgress(p, T0 + 5_000, T0)).toMatchObject({ elapsedSeconds: 5, fraction: 0.5, due: false });
    expect(processProgress(p, T0 + 9_999, T0).due).toBe(false);
    expect(processProgress(p, T0 + 10_000, T0)).toMatchObject({ fraction: 1, due: true });
    expect(processProgress(p, T0 + 60_000, T0)).toMatchObject({ fraction: 1, due: true });
  });

  it('a zero-length process is due immediately with fraction 1', () => {
    const p = proc({ processGuid: 'p', status: EntityStatus.Active, totalSeconds: 0, createdOnMs: T0 });
    expect(processProgress(p, T0, T0)).toMatchObject({ fraction: 1, due: true });
  });
});

describe('effective total (server leaves totalSeconds 0 for client-timed workflows)', () => {
  const wf = { durationSecs: 30, durationTurns: 2 } as WorkflowDef;
  const zero = proc({ processGuid: 'p', status: EntityStatus.Active, totalSeconds: 0, createdOnMs: T0 });

  it('uses the workflow durationSecs when the process total is 0', () => {
    expect(processProgress(zero, T0 + 10_000, T0, wf)).toMatchObject({ elapsedSeconds: 10, fraction: 1 / 3, due: false });
    expect(processProgress(zero, T0 + 29_999, T0, wf).due).toBe(false);
    expect(processProgress(zero, T0 + 30_000, T0, wf)).toMatchObject({ fraction: 1, due: true });
  });

  it('prefers the process total when the server set one', () => {
    const set = { ...zero, totalSeconds: 5 };
    expect(processProgress(set, T0 + 5_000, T0, wf).due).toBe(true);
    expect(processProgress(set, T0 + 4_000, T0, wf).due).toBe(false);
  });

  it('with neither a total nor a duration the process is due at once', () => {
    expect(processProgress(zero, T0, T0, { durationSecs: 0 } as WorkflowDef)).toMatchObject({ fraction: 1, due: true });
    expect(processProgress(zero, T0, T0, undefined)).toMatchObject({ fraction: 1, due: true });
  });

  it('effectiveTotals falls back per field', () => {
    expect(effectiveTotals(zero, wf)).toEqual({ totalSeconds: 30, totalTurns: 2 });
    expect(effectiveTotals({ ...zero, totalSeconds: 7, totalTurns: 3 }, wf)).toEqual({ totalSeconds: 7, totalTurns: 3 });
    expect(effectiveTotals(zero, undefined)).toEqual({ totalSeconds: 0, totalTurns: 0 });
  });

  it('completionRequest looks the workflow up in the index', () => {
    const w = start579();
    const harvest = { ...findWorkflow(w.config, 43581, WorkflowType.Harvest), durationSecs: 12 };
    const idx = { ...w.idx, workflow: () => harvest };
    const p = proc({ processGuid: 'p', status: EntityStatus.Active, totalSeconds: 0, createdOnMs: T0, workflowGuid: harvest.workflowGuid });
    expect(completionRequest(p, idx, T0 + 11_000, T0, false)).toEqual({ completedSeconds: 11, userUnpacking: false });
    expect(completionRequest(p, idx, T0 + 12_000, T0, false)).toEqual({ completedSeconds: 12, userUnpacking: true });
  });
});

describe('requiresUnpack', () => {
  it('is the opposite of the workflow autoAward flag; no workflow means no unpack', () => {
    const { config, idx } = synthetic();
    const cook = findWorkflow(config, 1401, WorkflowType.Produce);
    const manual = { ...cook, autoAward: false };
    const idxManual = { ...idx, workflow: (g: string) => (g === cook.workflowGuid ? manual : idx.workflow(g)) };
    expect(requiresUnpack(proc({ processGuid: 'p', workflowGuid: cook.workflowGuid }), idx)).toBe(false);
    expect(requiresUnpack(proc({ processGuid: 'p', workflowGuid: cook.workflowGuid }), idxManual)).toBe(true);
    expect(requiresUnpack(proc({ processGuid: 'p' }), idx)).toBe(false);
    expect(requiresUnpack(proc({ processGuid: 'p', workflowGuid: 'unknown' }), idx)).toBe(false);
  });
});

describe('completionRequest', () => {
  const w = start579();
  const auto = proc({ processGuid: 'p', status: EntityStatus.Active, totalSeconds: 5, createdOnMs: T0, workflowGuid: findWorkflow(w.config, 43581, WorkflowType.Harvest).workflowGuid });

  it('auto-award and due: userUnpacking true even though nobody tapped', () => {
    expect(completionRequest(auto, w.idx, T0 + 5_000, T0, false)).toEqual({ completedSeconds: 5, userUnpacking: true });
  });

  it('auto-award and not due: userUnpacking follows the tap flag', () => {
    expect(completionRequest(auto, w.idx, T0 + 2_000, T0, false).userUnpacking).toBe(false);
    expect(completionRequest(auto, w.idx, T0 + 2_000, T0, true).userUnpacking).toBe(true);
  });

  it('requires-unpack: only a tap unpacks, even when due', () => {
    const manualIdx = { ...w.idx, workflow: () => ({ ...findWorkflow(w.config, 43581, WorkflowType.Harvest), autoAward: false }) };
    expect(completionRequest(auto, manualIdx, T0 + 9_000, T0, false)).toEqual({ completedSeconds: 9, userUnpacking: false });
    expect(completionRequest(auto, manualIdx, T0 + 9_000, T0, true)).toEqual({ completedSeconds: 9, userUnpacking: true });
  });

  it('rounds completedSeconds to a whole number', () => {
    expect(completionRequest(auto, w.idx, T0 + 5_400, T0, false).completedSeconds).toBe(5);
    expect(completionRequest(auto, w.idx, T0 + 5_600, T0, false).completedSeconds).toBe(6);
  });
});
