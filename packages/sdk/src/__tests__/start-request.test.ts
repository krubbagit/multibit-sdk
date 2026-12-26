import { describe, expect, it } from 'vitest';
import { findWorkflow } from '../testing/config-fixtures';
import { NULL_GUID, ProcessType, ResourceType, WorkflowType } from '../domain';
import { L579, LOC, PLAYER, inv, start579, withItems } from '../rules/__tests__/helpers';
import { buildStartRequest } from '../start-request';

const w = start579();
const input = (levelId: number, type: number, target: ReturnType<typeof inv> | undefined, quantity = 1, inputs?: ReturnType<typeof inv>[]) => ({
  workflow: findWorkflow(w.config, levelId, type),
  target,
  quantity,
  playerInvGuid: PLAYER,
  locationInvGuid: LOC as string | undefined,
  inputs,
});

describe('buildStartRequest', () => {
  it('Open Old Journal: target is the row, quantity 1, IsWorkflow, a fresh guid, no coordinates', () => {
    const journal = w.byLevel(L579.journal);
    const req = buildStartRequest(input(L579.journal, WorkflowType.Open, journal));
    expect(req).toMatchObject({
      procType: ProcessType.IsWorkflow,
      workflowType: WorkflowType.Open,
      workflowGuid: input(L579.journal, WorkflowType.Open, journal).workflow.workflowGuid,
      targetInvGuid: journal.inventoryGuid,
      playerInvGuid: PLAYER,
      locationInvGuid: LOC,
      quantity: 1,
    });
    expect(req.processGuid).toMatch(/^[0-9a-f-]{36}$/);
    expect('locX' in req).toBe(false);
    expect('locY' in req).toBe(false);
    expect('inputs' in req).toBe(false);
  });

  it('Build has no target row: the null GUID goes out and the quantity is 1', () => {
    const req = buildStartRequest(input(L579.sawmill, WorkflowType.Build, undefined, 4));
    expect(req.targetInvGuid).toBe(NULL_GUID);
    expect(req.quantity).toBe(1);
    expect('locX' in req).toBe(false);
  });

  it('Buy from the shop targets the shop row; quantity clamps to its stock', () => {
    const axeShop = w.byLevel(L579.axe1);
    expect(buildStartRequest(input(L579.axe1, WorkflowType.Buy, axeShop, 5)).quantity).toBe(1);
    const woodShop = w.byLevel(L579.wood, i => i.inShop);
    expect(buildStartRequest(input(L579.wood, WorkflowType.Buy, woodShop, 3)).quantity).toBe(3);
  });

  it('Sell targets the player-held row', () => {
    const wood = inv({ resourceLevelId: L579.wood, quantity: 2, parentInvGuid: PLAYER, rscType: ResourceType.Material });
    const req = buildStartRequest(input(L579.wood, WorkflowType.Sell, wood, 1));
    expect(req.targetInvGuid).toBe(wood.inventoryGuid);
  });

  it('Harvest carries the chosen gear as an input', () => {
    const axe = inv({ resourceLevelId: L579.axe1, parentInvGuid: PLAYER });
    const world = withItems(w, [axe]);
    const tree = world.byLevel(L579.tree);
    const req = buildStartRequest(input(L579.tree, WorkflowType.Harvest, tree, 1, [axe]));
    expect(req.inputs).toEqual([axe]); // the full row, not a sparse ref
    expect(req.inputs?.[0]).not.toBe(axe); // a copy
  });

  it('carries the workflow duration hints and the current turn (display hints, server-authoritative)', () => {
    const journal = w.byLevel(L579.journal);
    const wf = input(L579.journal, WorkflowType.Open, journal).workflow;
    const req = buildStartRequest({ ...input(L579.journal, WorkflowType.Open, journal), currentTurn: 7 });
    expect(req.totalSeconds).toBe(wf.durationSecs);
    expect(req.totalTurns).toBe(wf.durationTurns);
    expect(req.startTurn).toBe(7);
  });

  it('startTurn defaults to 0 when the turn is unknown', () => {
    expect(buildStartRequest(input(L579.journal, WorkflowType.Open, w.byLevel(L579.journal))).startTurn).toBe(0);
  });

  it('uses the null GUID when the location is unknown and mints a new process guid per call', () => {
    const a = buildStartRequest({ ...input(L579.journal, WorkflowType.Open, w.byLevel(L579.journal)), locationInvGuid: undefined });
    const b = buildStartRequest(input(L579.journal, WorkflowType.Open, w.byLevel(L579.journal)));
    expect(a.locationInvGuid).toBe(NULL_GUID);
    expect(a.processGuid).not.toBe(b.processGuid);
  });

  it('accepts an explicit process guid', () => {
    expect(buildStartRequest(input(L579.journal, WorkflowType.Open, w.byLevel(L579.journal)), 'fixed').processGuid).toBe('fixed');
  });
});
