// Cooldown since the last completed run of the same workflow on the same target.
// The server enforces it too (400 on start); this is the hint.
// `nowMs` is a parameter: callers pass the backend clock.

import { EntityStatus, NULL_GUID } from '../domain';
import type { Guid, WorkflowDef } from '../domain';
import { effectiveTotals } from './process-timing';
import type { InventoryView } from './view';

export interface CooldownInfo {
  remaining: number;
  unit: 'seconds' | 'turns';
}

/** An undefined target (a Build has no row) is compared as the null GUID. */
export function cooldownRemaining(
  wf: WorkflowDef,
  targetInvGuid: Guid | undefined,
  view: InventoryView,
  nowMs: number,
): CooldownInfo {
  const unit = view.isTurnBased ? 'turns' : 'seconds';
  if (!wf.workflowGuid || wf.workflowGuid === NULL_GUID || !(wf.cooldown > 0)) return { remaining: 0, unit };

  const target = targetInvGuid ?? NULL_GUID;
  let last: (typeof view.processes)[number] | undefined;
  for (const p of view.processes) {
    if (
      p.workflowGuid === wf.workflowGuid &&
      p.targetInvGuid === target &&
      (p.status === EntityStatus.Completed || p.status === EntityStatus.Awarded) &&
      (last === undefined || (p.createdOnMs ?? 0) > (last.createdOnMs ?? 0))
    ) {
      last = p;
    }
  }
  if (!last) return { remaining: 0, unit };

  if (view.isTurnBased) {
    const availableTurn = last.startTurn + effectiveTotals(last, wf).totalTurns + wf.cooldown;
    return { remaining: Math.max(0, availableTurn - view.currentTurn), unit };
  }
  if (last.createdOnMs === undefined) return { remaining: 0, unit };
  const availableAtMs = last.createdOnMs + effectiveTotals(last, wf).totalSeconds * 1000 + wf.cooldown * 1000;
  return { remaining: Math.max(0, Math.ceil((availableAtMs - nowMs) / 1000)), unit };
}
