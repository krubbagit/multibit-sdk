import { describe, expect, it } from 'vitest';
import { findWorkflow } from '../../testing/config-fixtures';
import { WorkflowType } from '../../domain';
import { affordableExecutions } from '../affordability';
import { L579, LOC, PLAYER, inv, start579, synthetic, makeView, withItems } from './helpers';

describe('affordableExecutions', () => {
  it('Buy Axe at Gold 30 is 1 (25 each); at Gold 50 is 2; at 24 is 0', () => {
    const buyAxe = (gold: number) => {
      const w = start579({ gold });
      return affordableExecutions(findWorkflow(w.config, L579.axe1, WorkflowType.Buy), w.idx, w.view);
    };
    expect(buyAxe(30)).toBe(1);
    expect(buyAxe(50)).toBe(2);
    expect(buyAxe(24)).toBe(0);
  });

  it('is floor(available / quantity) of the location Wood: 1 + 5 = 6 Wood, 2 per run, is 3', () => {
    const w = withItems(start579(), [inv({ resourceLevelId: L579.wood, quantity: 5, parentInvGuid: LOC })]);
    expect(affordableExecutions(findWorkflow(w.config, L579.sawmill, WorkflowType.Produce), w.idx, w.view)).toBe(3); // 6 wood in location (1 + 5)
  });

  it('non-consumed inputs and requirement specs are ignored', () => {
    const { config, idx } = synthetic();
    const cook = findWorkflow(config, 1401, WorkflowType.Produce); // skill (not consumed), optional salt, 2 gold consumed
    const view = makeView([inv({ resourceLevelId: 1101, quantity: 9, parentInvGuid: PLAYER })]);
    expect(affordableExecutions(cook, idx, view)).toBe(4);
  });

  it('a workflow with no consumed inputs is MAX_SAFE_INTEGER', () => {
    const w = start579();
    expect(affordableExecutions(findWorkflow(w.config, L579.journal, WorkflowType.Open), w.idx, w.view)).toBe(Number.MAX_SAFE_INTEGER);
  });
});
