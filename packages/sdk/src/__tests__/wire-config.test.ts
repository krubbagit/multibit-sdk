import { describe, expect, it } from 'vitest';
import game579 from '../testing/fixtures/game-579.config.json';
import synthetic from '../testing/fixtures/synthetic-rules.config.json';
import { EntityStatus, ResourceType, SpecType, UiElementType, UiLocationType, WorkflowType } from '../domain';
import { mapGameConfig, mapInventory, mapProcess } from '../wire';
import { parseResourceMeta, parseUiDetails } from '../wire-config';

const cfg = mapGameConfig(game579);
const level = (id: number) => cfg.resources.flatMap(r => r.levels).find(l => l.resourceLevelId === id)!;

describe('game 579 (real wire payload)', () => {
  it('maps 13 resources with their levels', () => {
    expect(cfg.resources).toHaveLength(13);
    const axe = cfg.resources.find(r => r.name === 'Axe')!;
    expect(axe.levels.map(l => l.resourceLevelId)).toEqual([43582, 43583]);
    expect(axe.isUnique).toBe(true);
    expect(axe.rscType).toBe(ResourceType.Gear);
  });

  it('maps the 9 active workflows and their 13 specs', () => {
    const workflows = cfg.resources.flatMap(r => r.levels).flatMap(l => l.workflows);
    expect(workflows).toHaveLength(9);
    expect(workflows.flatMap(w => w.specs)).toHaveLength(13);
    expect(workflows.every(w => w.status === EntityStatus.Active && w.durationSecs === 0 && w.autoAward)).toBe(true);
  });

  it('maps the Harvest specs including the conditional output', () => {
    const harvest = level(43581).workflows.find(w => w.workflowType === WorkflowType.Harvest)!;
    expect(harvest.specs.map(s => s.specType)).toEqual([
      SpecType.ReqGearAttr,
      SpecType.OutputResource,
      SpecType.RscConditionalOutput,
    ]);
    const req = harvest.specs[0];
    expect(req).toMatchObject({ tagId: 837, tagOperator: 'y', tagName: 'Wood Cutting', tagGroup: 'capability' });
    const bonus = harvest.specs[2];
    expect(bonus.calcFromRscLvlId).toBe(43583);
    expect(bonus.tagValue).toBe(1);
    expect(bonus.tagOperator).toBe('>=');
  });

  it('puts tag 837 on both Axe levels as level tags', () => {
    expect(level(43582).tags).toEqual([expect.objectContaining({ tagId: 837, value: 1, name: 'Wood Cutting', group: 'capability' })]);
    expect(level(43583).tags.map(t => t.tagId)).toEqual([837]);
  });

  it('maps resource meta from its JSON string', () => {
    const lore = cfg.resources.find(r => r.name === "The Woodcutter's Dream")!;
    expect(lore.meta).toEqual({ canDrag: 1, canTx: 1 });
    expect(cfg.resources.find(r => r.name === 'Gold')!.meta).toBeUndefined();
  });

  it('maps the four ui elements and applies uiDetails defaults for {}', () => {
    expect(cfg.uiElements).toHaveLength(4);
    expect(cfg.uiElements.map(u => u.type)).toEqual([
      UiElementType.Shop,
      UiElementType.PlayerInventory,
      UiElementType.Journal,
      UiElementType.PlayerInventoryItem,
    ]);
    expect(cfg.uiElements[0].loc).toBe(UiLocationType.BottomLeft);
    expect(cfg.uiElements[3].resourceId).toBe(42006);
    expect(cfg.uiDetailsParsed).toEqual({ showBuyTab: true, showSellTab: true, showBuildTab: true });
  });

  it('keeps the raw uiDetails string and the config tags', () => {
    expect(cfg.uiDetails).toBe('{}');
    expect(cfg.tags.find(t => t.tagId === 837)).toMatchObject({ name: 'Wood Cutting', group: 'capability' });
  });
});

describe('synthetic config', () => {
  const s = mapGameConfig(synthetic);
  it('reads explicit uiDetails flags', () => {
    expect(s.uiDetailsParsed).toEqual({ showBuyTab: true, showSellTab: false, showBuildTab: false });
  });
  it('maps draft and sysTrigger workflows verbatim', () => {
    const wfs = s.resources.flatMap(r => r.levels).flatMap(l => l.workflows);
    expect(wfs.find(w => w.name === 'Draft Harvest')!.status).toBe(EntityStatus.Draft);
    expect(wfs.find(w => w.name === 'Auto Reaction')!.sysTrigger).toBe(1);
    expect(wfs.find(w => w.name === 'Cook')!.cooldown).toBe(30);
  });
});

describe('defensive parsing', () => {
  it('a bad meta string is undefined and never throws', () => {
    expect(parseResourceMeta('{not json')).toBeUndefined();
    expect(parseResourceMeta('[1,2]')).toBeUndefined();
    expect(parseResourceMeta('"text"')).toBeUndefined();
    expect(parseResourceMeta(undefined)).toBeUndefined();
    expect(parseResourceMeta('{"canTx":1}')).toEqual({ canTx: 1 });
  });

  it('bad or partial uiDetails fall back to true per flag', () => {
    expect(parseUiDetails('garbage')).toEqual({ showBuyTab: true, showSellTab: true, showBuildTab: true });
    expect(parseUiDetails(undefined)).toEqual({ showBuyTab: true, showSellTab: true, showBuildTab: true });
    expect(parseUiDetails('{"showSellTab":false}')).toEqual({ showBuyTab: true, showSellTab: false, showBuildTab: true });
    expect(parseUiDetails('{"showSellTab":"no"}').showSellTab).toBe(true);
  });

  it('a config with empty or malformed collections maps to empty arrays', () => {
    const c = mapGameConfig({ gameConfigId: 1, resources: [null, 5, { resourceId: 3 }], tags: 'x', uiElements: {} });
    expect(c.tags).toEqual([]);
    expect(c.uiElements).toEqual([]);
    expect(c.resources).toHaveLength(1);
    expect(c.resources[0]).toMatchObject({ resourceId: 3, name: '', levels: [] });
  });
});

describe('what equipment needs', () => {
  it('maps the tags of a component and the slots of a level', () => {
    const [{ tags, levels }] = mapGameConfig({
      gameConfigId: 1,
      resources: [
        {
          resourceId: 3,
          tags: [{ resourceTagId: 1, tagId: 9, value: 1, name: 'Tank', group: 'slot' }],
          resourceLevels: [{ resourceLevelId: 4, slots: [{ slotId: 1, rscLvlId: 4, tagId: 9, tagName: 'Tank', count: 2 }, { tagId: 10, count: 1 }, { count: 1 }, null] }],
        },
      ],
    }).resources;
    expect(tags).toEqual([{ resourceTagId: 1, tagId: 9, value: 1, max: 0, name: 'Tank', group: 'slot' }]);
    expect(levels[0].slots).toStrictEqual([{ tagId: 9, count: 2, name: 'Tank' }, { tagId: 10, count: 1 }]);
  });
});

describe('inventory and process additions', () => {
  it('maps status, inShop, slot, group, tags and the full image', () => {
    const inv = mapInventory({
      inventoryGuid: 'g1',
      resourceLevelId: 5,
      quantity: 1,
      status: 2,
      inShop: true,
      slotTagId: 9,
      uiGroup: 'bag',
      fullImgPath: 'full.png',
      tags: [{ resourceTagId: 1, tagId: 837, value: 1, max: 100, name: 'Wood Cutting' }],
    });
    expect(inv).toMatchObject({ status: 2, inShop: true, slotTagId: 9, uiGroup: 'bag', fullImgPath: 'full.png' });
    expect(inv.tags).toEqual([expect.objectContaining({ tagId: 837, value: 1 })]);
  });

  it('defaults a missing status to Active and tags to []', () => {
    const inv = mapInventory({ inventoryGuid: 'g1' });
    expect(inv.status).toBe(EntityStatus.Active);
    expect(inv.inShop).toBe(false);
    expect(inv.tags).toEqual([]);
  });

  it('maps the base and the sources of a stat; without them there are no such keys', () => {
    const tagsOf = (more: object) => mapInventory({ inventoryGuid: 'g1', tags: [{ resourceTagId: 1, tagId: 2, value: 90, max: 150, ...more }] }).tags;
    const source = { inventoryGuid: 'tank', resourceLevelId: 501, value: 60 };
    expect(tagsOf({ base: 90, sources: [{ ...source, name: 'Air tank', other: 1 }, null, { value: 5 }, source] })).toEqual([
      { resourceTagId: 1, tagId: 2, value: 90, max: 150, base: 90, sources: [{ ...source, name: 'Air tank' }, source] },
    ]);
    for (const more of [{}, { base: 'x', sources: 'x' }, { sources: [] }]) {
      expect(tagsOf(more)).toStrictEqual([{ resourceTagId: 1, tagId: 2, value: 90, max: 150 }]);
    }
  });

  it('maps process createdOn to epoch ms', () => {
    const p = mapProcess({ processGuid: 'p', status: 2, createdOn: '2026-10-24T12:30:15' });
    expect(p.createdOnMs).toBe(Date.parse('2026-10-24T12:30:15Z'));
    expect(mapProcess({ processGuid: 'p', status: 2 }).createdOnMs).toBeUndefined();
  });
});
