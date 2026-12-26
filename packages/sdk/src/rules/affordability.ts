// How many times the player could run a workflow given what it consumes.

import { SpecType } from '../domain';
import type { WorkflowDef } from '../domain';
import type { ConfigIndex } from './config-index';
import { availableQuantity } from './requirements';
import type { InventoryView } from './view';

/** Minimum over consumed inputs of floor(available / quantity); no consumed input is unbounded. */
export function affordableExecutions(wf: WorkflowDef, idx: ConfigIndex, view: InventoryView): number {
  let runs = Number.MAX_SAFE_INTEGER;
  for (const spec of wf.specs) {
    if (spec.specType !== SpecType.InputResource || !spec.isConsumed || !(spec.quantity > 0)) continue;
    runs = Math.min(runs, Math.floor(availableQuantity(spec, idx, view) / spec.quantity));
  }
  return runs;
}
