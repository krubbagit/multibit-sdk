import { describe, expect, it } from 'vitest';
import { EntityStatus } from '../../domain';
import { applyProcess } from '../process-model';
import { inv, proc } from '../../rules/__tests__/helpers';

describe('applyProcess', () => {
  it('appends a new process and replaces an existing one in place', () => {
    const a = proc({ processGuid: 'a', status: EntityStatus.Active });
    const b = proc({ processGuid: 'b', status: EntityStatus.Active });
    const list = applyProcess(applyProcess([], a), b);
    expect(list.map(p => p.processGuid)).toEqual(['a', 'b']);
    const next = applyProcess(list, { ...a, status: EntityStatus.Awarded });
    expect(next.map(p => [p.processGuid, p.status])).toEqual([['a', EntityStatus.Awarded], ['b', EntityStatus.Active]]);
  });

  it('stores Reactivated as Active', () => {
    const [p] = applyProcess([], proc({ processGuid: 'a', status: EntityStatus.Reactivated }));
    expect(p.status).toBe(EntityStatus.Active);
  });

  it('strips the response baggage (changes and modifiedProcesses) from the stored copy', () => {
    const incoming = proc({
      processGuid: 'a',
      changes: [{ ...inv({ resourceLevelId: 1 }), qtyChg: 1 }],
      modifiedProcesses: [proc({ processGuid: 'child' })],
      errMsg: 'e',
      errCode: 'c',
      warnMsg: 'w',
      infoMsg: 'i',
    });
    const [stored] = applyProcess([], incoming);
    expect(stored.changes).toEqual([]);
    expect(stored.modifiedProcesses).toEqual([]);
    expect(incoming.changes).toHaveLength(1); // the input is untouched
    expect(stored.errMsg).toBeUndefined();
    expect(stored.errCode).toBeUndefined();
    expect(stored.warnMsg).toBeUndefined();
    expect(stored.infoMsg).toBeUndefined();
  });

  it('does not mutate the previous list', () => {
    const list = [proc({ processGuid: 'a' })];
    applyProcess(list, proc({ processGuid: 'a', status: EntityStatus.Failed }));
    expect(list[0].status).toBe(EntityStatus.Awarded);
  });
});
