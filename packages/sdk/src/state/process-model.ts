// The process list as pure functions.

import { EntityStatus } from '../domain';
import type { Process } from '../domain';

/**
 * Upserts a process by guid (replace in place, else append). A `Reactivated` response is stored as
 * `Active` (it is stored Active on the server and only reported Reactivated), and the
 * response baggage (inventory changes, system-triggered children, messages) is not kept.
 */
export function applyProcess(list: readonly Process[], p: Process): Process[] {
  const copy: Process = {
    ...p,
    status: p.status === EntityStatus.Reactivated ? EntityStatus.Active : p.status,
    changes: [],
    modifiedProcesses: [],
  };
  delete copy.autoProcesses;
  delete copy.errMsg;
  delete copy.errCode;
  delete copy.replayed;
  delete copy.warnMsg;
  delete copy.infoMsg;
  const index = list.findIndex(x => x.processGuid === p.processGuid);
  if (index < 0) return [...list, copy];
  const next = [...list];
  next[index] = copy;
  return next;
}
