// Builds the request that starts a workflow. Pure; the only impurity is the
// client-minted process guid, which tests can pass in.

import { NULL_GUID, ProcessType, newGuid } from './domain';
import type { Guid, Inventory, StartProcessRequest, WorkflowDef } from './domain';
import { clampQuantity } from './rules/eligibility';

export interface StartRequestInput {
  workflow: WorkflowDef;
  /** The row acted on; none for a Build, which has no row yet (the server uses the workflow's level). */
  target: Inventory | undefined;
  quantity: number;
  playerInvGuid: Guid;
  locationInvGuid: Guid | undefined;
  /** Specific gear to use, e.g. the axe for a Harvest. */
  inputs?: readonly Inventory[];
  /** A foe's move in a fight: `playerInvGuid` is then the foe and `target` the player. */
  isEnMv?: boolean;
  /** The current turn, sent as the `startTurn` display hint. */
  currentTurn?: number;
}

/**
 * No `locX`/`locY` (the server reuses a unique slot or places the build unplaced). Carries the display
 * hints `totalSeconds` / `totalTurns` / `startTurn` that the built-in client pre-fills;
 * the server stores them but stays authoritative.
 */
export function buildStartRequest(input: StartRequestInput, processGuid: Guid = newGuid()): StartProcessRequest {
  const req: StartProcessRequest = {
    processGuid,
    procType: ProcessType.IsWorkflow,
    workflowType: input.workflow.workflowType,
    workflowGuid: input.workflow.workflowGuid,
    targetInvGuid: input.target?.inventoryGuid ?? NULL_GUID,
    playerInvGuid: input.playerInvGuid,
    locationInvGuid: input.locationInvGuid ?? NULL_GUID,
    quantity: clampQuantity(input.quantity, input.target),
    totalSeconds: input.workflow.durationSecs,
    totalTurns: input.workflow.durationTurns,
    startTurn: input.currentTurn ?? 0,
  };
  if (input.isEnMv) req.isEnMv = true;
  if (input.inputs && input.inputs.length > 0) req.inputs = input.inputs.map(i => ({ ...i }));
  return req;
}
