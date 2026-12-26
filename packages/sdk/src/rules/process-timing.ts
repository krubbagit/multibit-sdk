// Progress and completion maths for a running process.
// `nowMs` is the backend clock; `observedAtMs` is when this client first saw the process (used
// only when the server gave neither resumedAt nor createdOn). Pure.

import type { AdvanceProcessRequest, Process, WorkflowDef } from '../domain';
import type { ConfigIndex } from './config-index';

export interface ProcessProgress {
  elapsedSeconds: number;
  fraction: number;
  due: boolean;
}

function startMs(p: Process, observedAtMs: number): number {
  return p.resumedAtMs ?? p.createdOnMs ?? observedAtMs - p.completedSeconds * 1000;
}

/**
 * The process's own totals, else its workflow's durations. The server fills `totalSeconds` only for
 * Build and decides completion from `workflow.DurationSecs` itself,
 * so a client-timed process comes back with 0.
 */
export function effectiveTotals(p: Process, workflow: WorkflowDef | undefined): { totalSeconds: number; totalTurns: number } {
  return {
    totalSeconds: p.totalSeconds > 0 ? p.totalSeconds : (workflow?.durationSecs ?? 0),
    totalTurns: p.totalTurns > 0 ? p.totalTurns : (workflow?.durationTurns ?? 0),
  };
}

/** The workflow a process runs, if the config knows it. */
export function workflowOf(p: Process, idx: ConfigIndex): WorkflowDef | undefined {
  return p.workflowGuid ? idx.workflow(p.workflowGuid) : undefined;
}

export function processProgress(
  p: Process,
  nowMs: number,
  observedAtMs: number,
  workflow?: WorkflowDef,
): ProcessProgress {
  const elapsedSeconds = Math.max(0, (nowMs - startMs(p, observedAtMs)) / 1000);
  const total = effectiveTotals(p, workflow).totalSeconds;
  if (!(total > 0)) return { elapsedSeconds, fraction: 1, due: true };
  return { elapsedSeconds, fraction: Math.min(1, elapsedSeconds / total), due: elapsedSeconds >= total };
}

/** A process waits for the player to unpack it when its workflow does not auto-award. */
export function requiresUnpack(p: Process, idx: ConfigIndex): boolean {
  if (!p.workflowGuid) return false;
  const wf = idx.workflow(p.workflowGuid);
  return wf ? !wf.autoAward : false;
}

/**
 * The advance request for a due (or tapped) process. An auto-award process that is due sets
 * `userUnpacking` itself; otherwise only a tap unpacks.
 */
export function completionRequest(
  p: Process,
  idx: ConfigIndex,
  nowMs: number,
  observedAtMs: number,
  tapped: boolean,
): AdvanceProcessRequest {
  const { elapsedSeconds, due } = processProgress(p, nowMs, observedAtMs, workflowOf(p, idx));
  const userUnpacking = !requiresUnpack(p, idx) && due ? true : tapped;
  return { completedSeconds: Math.round(elapsedSeconds), userUnpacking };
}
