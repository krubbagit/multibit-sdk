import { describe, expect, it } from 'vitest';
import { game579Raw, game579Scenes, syntheticRaw } from '../../testing/config-fixtures';
import { SpecType, WorkflowType } from '../../domain';
import { destinationNodes, generateContract } from '../generate';
import { camelKey, uniqueKeys } from '../keys';
import { renderJson, renderTypeScript } from '../render';

type Raw = { resources: { resourceLevels: { workflows?: unknown[] }[] }[] };
const copy = (raw: unknown): Raw => structuredClone(raw) as Raw;

describe('keys', () => {
  it('makes camelCase ASCII names', () => {
    expect(camelKey("The Woodcutter's Dream")).toBe('theWoodcuttersDream');
    expect(camelKey('XP')).toBe('xp');
    expect(camelKey('Épée du Roi')).toBe('epeeDuRoi');
    expect(camelKey('3 Coins')).toBe('_3Coins');
    expect(camelKey('森')).toBe('');
  });

  it('numbers repeats', () => {
    const next = uniqueKeys();
    expect([next('ore'), next('ore'), next('ore')]).toEqual(['ore', 'ore_2', 'ore_3']);
  });
});

describe('generateContract', () => {
  it('matches the committed contract of game 579', async () => {
    await expect(renderTypeScript(generateContract(game579Raw, game579Scenes))).toMatchFileSnapshot('./game-579.contract.ts');
  });

  it('says that a game is 3D, and nothing of a 2D one: that contract and its hash stay as they were', () => {
    const flat = generateContract(game579Raw, game579Scenes);
    for (const is3d of [false, null]) expect(generateContract({ ...(game579Raw as object), is3d }, game579Scenes)).toStrictEqual(flat);
    expect(flat).not.toHaveProperty('is3d');
    const solid = generateContract({ ...(game579Raw as object), is3d: true }, game579Scenes);
    expect(solid).toStrictEqual({ ...flat, is3d: true, contractHash: expect.not.stringMatching(flat.contractHash) });
    expect(renderTypeScript(solid)).toContain('"is3d": true');
  });

  it('does not depend on the order of rows in the response', () => {
    const shuffled = copy(game579Raw);
    shuffled.resources.reverse();
    for (const r of shuffled.resources) for (const l of r.resourceLevels) l.workflows?.reverse();
    expect(renderJson(generateContract(shuffled))).toBe(renderJson(generateContract(game579Raw)));
  });

  it('leaves out drafts and what only the engine starts', () => {
    const actions = Object.keys(generateContract(syntheticRaw).actions);
    expect(actions).toEqual(['stew.cook', 'machine.openLid', 'journalIcon.openJournal', 'strongDoor.break', 'hut.buildHut']);
  });

  it('describes cooldowns, optional inputs, skills, stats and gear', () => {
    const { actions, stats } = generateContract(syntheticRaw);
    expect(actions['stew.cook']).toMatchObject({
      cooldown: 30,
      inputs: expect.arrayContaining([expect.objectContaining({ resource: 'salt', optional: true })]),
      requires: [{ kind: 'skill', resource: 'cooking', op: '>=', quantity: 1 }],
    });
    expect(actions['strongDoor.break'].requires.map(r => r.kind)).toEqual(['character', 'gear']);
    expect(stats.strength.tagId).toBe(5);
  });

  it('says when an input must lie at the place', () => {
    const { actions } = generateContract(game579Raw);
    expect(actions['sawmill.produce'].inputs).toEqual([{ resource: 'wood', at: 'place', quantity: 2 }]);
    expect(actions['wood.buy'].inputs[0]).not.toHaveProperty('at');
  });

  it('carries no author notes or prompts', () => {
    const raw = copy(game579Raw) as unknown as { resources: Record<string, unknown>[] };
    raw.resources[0].notes = 'SECRET-NOTE';
    raw.resources[0].imgPrompt = 'SECRET-PROMPT';
    expect(renderJson(generateContract(raw))).not.toContain('SECRET');
  });
});

describe('slots and stats', () => {
  type Row = Record<string, unknown>;
  const HERO = 1;
  const SLOT = { group: 'slot' };
  const level = (resourceLevelId: number, n: number, more: Row = {}): Row => ({ resourceLevelId, level: n, name: `L${n}`, status: 2, ...more });
  const resource = (resourceId: number, rscType: number, name: string, resourceLevels: Row[], more: Row = {}): Row => ({ resourceId, rscType, name, status: 2, resourceLevels, ...more });
  const stat = (tagId: number, name: string, max: number, group = 'custom-attribute'): Row => ({ resourceTagId: tagId, tagId, name, group, value: max, max });
  const game = (resources: Row[], tags: Row[] = []) => ({ gameConfigId: 1, name: 'G', playerRscLvlId: 11, resources, tags });
  const hero = (levels: Row[], more: Row = {}) => resource(HERO, 7, 'Hero', levels, more);
  const slot = (tagId: number, tagName: string | undefined, count = 1): Row => ({ slotId: tagId, tagId, tagName, count });

  it('lists the slots of every active level of every active resource, one per tag, by tag', () => {
    const raw = game([
      resource(2, 7, 'Other hero', [level(21, 1, { slots: [slot(31, 'Tool')] })]),
      hero([level(11, 1, { slots: [slot(41, 'Air Tank'), slot(31, 'Tool', 4)] }), level(12, 2, { slots: [slot(32, 'Hat')] })]),
      resource(3, 7, 'Gone', [level(31, 1, { slots: [slot(33, 'Gone')] })], { status: 3 }),
      resource(4, 7, 'Half', [level(41, 1), level(42, 2, { slots: [slot(34, 'Draft')], status: 1 })]),
    ]);
    const { slots } = generateContract(raw);
    expect(slots).toEqual({ tool: { tagId: 31, name: 'Tool' }, hat: { tagId: 32, name: 'Hat' }, airTank: { tagId: 41, name: 'Air Tank' } });
    raw.resources.reverse();
    expect(Object.keys(generateContract(raw).slots!)).toEqual(['tool', 'hat', 'airTank']);
  });

  it('gives a second slot of the same name a number, and one without a usable name its tag', () => {
    const slots = [slot(8, 'Ring'), slot(7, 'ring'), slot(9, '\u68ee'), slot(10, undefined), slot(12, undefined)];
    expect(generateContract(game([hero([level(11, 1, { slots })])], [{ tagId: 12, name: 'Belt', ...SLOT }])).slots).toEqual({
      ring: { tagId: 7, name: 'ring' },
      ring_2: { tagId: 8, name: 'Ring' },
      slot9: { tagId: 9, name: '\u68ee' },
      slot10: { tagId: 10, name: 'slot10' },
      belt: { tagId: 12, name: 'Belt' },
    });
  });

  it('a tag of the system is no slot', () => {
    const raw = game([hero([level(11, 1, { slots: [slot(1, 'Party Member')] })])], [{ tagId: 1, name: 'Party Member', group: 'system' }]);
    expect(generateContract(raw).slots).toEqual({});
  });

  it('a stat that only items or foes have is listed after those of the player, and marked', () => {
    const { stats } = generateContract(game([
      hero([level(11, 1, { tags: [stat(24, 'Health', 100, 'attribute')] })]),
      resource(2, 10, 'Foe', [level(21, 1, { tags: [stat(24, 'Health', 15, 'attribute'), stat(20, 'Rage', 5)] })]),
      resource(3, 3, 'Axe', [level(31, 1), level(32, 2, { tags: [stat(26, 'Sharpness', 7)] })], { tags: [stat(25, 'Durability', 10)] }),
    ]));
    expect(Object.entries(stats)).toEqual([
      ['health', { tagId: 24, max: 100 }],
      ['rage', { tagId: 20, max: 5, itemOnly: true }],
      ['durability', { tagId: 25, max: 10, itemOnly: true }],
      ['sharpness', { tagId: 26, max: 7, itemOnly: true }],
    ]);
  });

  it('one the player only has on the component, or from level 2, is not marked, and starts as the player has it', () => {
    const { stats } = generateContract(game([
      resource(0, 3, 'Axe', [level(1, 1, { tags: [stat(26, 'Mana', 3)] })]),
      hero([level(11, 1), level(12, 2, { tags: [stat(26, 'Mana', 50)] }), level(13, 3, { tags: [stat(27, 'Later', 1)], status: 1 })], { tags: [stat(25, 'Air', 90)] }),
      resource(3, 3, 'Clock', [level(31, 1, { tags: [stat(27, 'Later', 2)] })]),
    ]));
    expect(stats).toEqual({ air: { tagId: 25, max: 90 }, mana: { tagId: 26, max: 50 }, later: { tagId: 27, max: 2, itemOnly: true } });
  });

  it('keeps the keys the player had, also when an item has a stat of the same name and a lower tag', () => {
    const { stats } = generateContract(game([
      hero([level(11, 1, { tags: [stat(24, 'Power', 100)] })]),
      resource(2, 3, 'Axe', [level(21, 1, { tags: [stat(5, 'Power', 3)] })]),
    ]));
    expect(stats).toEqual({ power: { tagId: 24, max: 100 }, power_2: { tagId: 5, max: 3, itemOnly: true } });
  });

  it('also those the player only gets at a later level', () => {
    const { stats } = generateContract(game([
      hero([level(11, 1), level(12, 2, { tags: [stat(70, 'Heat', 50)] })]),
      resource(2, 3, 'Stove', [level(21, 1, { tags: [stat(60, 'Heat', 3)] })]),
    ]));
    expect(stats).toEqual({ heat: { tagId: 70, max: 50 }, heat_2: { tagId: 60, max: 3, itemOnly: true } });
  });

  it('lists no other kind of tag, no bonus row, and nothing of what is not active', () => {
    const bonus = { resourceTagId: 9, affectTagId: 25, name: 'Air', group: 'custom-attribute', value: 60, max: 0 };
    const tags = [stat(1, 'Sys', 1, 'system'), stat(2, 'Cutting', 1, 'capability'), stat(3, 'Tank', 1, 'slot'), bonus];
    const { stats } = generateContract(game([
      hero([level(11, 1)]),
      resource(2, 3, 'Axe', [level(21, 1, { tags }), level(22, 2, { tags: [stat(6, 'Draft', 1)], status: 1 })]),
      resource(3, 3, 'Gone', [level(31, 1, { tags: [stat(7, 'Gone', 1)] })], { status: 3 }),
    ]));
    expect(stats).toEqual({});
  });

  it('an action says what it does to a stat that only items have', () => {
    const wear = { specType: SpecType.ModTargetAttr, tagId: 25, tagOperator: '-', quantity: 1 };
    const chop = { workflowGuid: 'w', name: 'Chop', workflowType: WorkflowType.Craft, status: 2, workflowSpecs: [wear] };
    const { actions } = generateContract(game([hero([level(11, 1)]), resource(3, 3, 'Axe', [level(31, 1, { workflows: [chop], tags: [stat(25, 'Durability', 10)] })])]));
    expect(actions['axe.chop'].effects).toEqual([{ stat: 'durability', change: -1, on: 'target' }]);
  });
});

describe('navigation items', () => {
  const NAV = 29611;
  type Workflow = { workflowGuid: string; name: string; status: number; destNodeId?: number; destNodeName?: string };
  const travelOf = (raw: unknown): Workflow =>
    (raw as { resources: { resourceId: number; resourceLevels: { workflows: Workflow[] }[] }[] }).resources.find(
      r => r.resourceId === NAV,
    )!.resourceLevels[0].workflows[0];
  const scene = (partial: Record<string, unknown>) => ({ ...(game579Scenes[0] as object), ...partial });

  it('says where each one goes, by place key and by name', () => {
    expect(generateContract(game579Raw, game579Scenes).navs).toEqual({
      'toOverlook.travel': { resource: 'toOverlook', name: 'To Overlook', to: 'overlook', toName: 'Overlook' },
    });
  });

  it('without the scene the name is still known, the place is not guessed', () => {
    const { navs, places } = generateContract(game579Raw);
    expect(navs['toOverlook.travel']).toEqual({ resource: 'toOverlook', name: 'To Overlook', toName: 'Overlook' });
    expect(places.overlook).toEqual({ resourceId: 29610 });
  });

  it('a place that picks its location at random has a name and no key', () => {
    const { navs, places } = generateContract(game579Raw, [scene({ nodeType: 1, nodeName: 'Somewhere' })]);
    expect(navs['toOverlook.travel']).toEqual({ resource: 'toOverlook', name: 'To Overlook', toName: 'Somewhere' });
    expect(places.overlook).not.toHaveProperty('navs');
  });

  it('lists the navigation items of every place whose scene was read, and only of those', () => {
    const items = [{ resourceId: 1, rscType: 23 }, { resourceId: NAV, rscType: 24 }, { resourceId: NAV, rscType: 24 }];
    const { places } = generateContract(game579Raw, [scene({ items })]);
    expect(places.overlook.navs).toEqual(['toOverlook.travel']);
    expect(places.startLocation).not.toHaveProperty('navs'); // unknown, which is not the same as none
    expect(generateContract(game579Raw, game579Scenes).places.overlook.navs).toEqual([]);
  });

  it('two nodes of one location add up', () => {
    const second = scene({ locationNodeId: 5343, items: [{ resourceId: NAV, rscType: 24 }] });
    expect(generateContract(game579Raw, [game579Scenes[0], second]).places.overlook.navs).toEqual(['toOverlook.travel']);
  });

  it('one component can lead to several places', () => {
    const raw = structuredClone(game579Raw);
    const level = (raw as { resources: { resourceId: number; resourceLevels: { workflows: Workflow[] }[] }[] }).resources
      .find(r => r.resourceId === NAV)!.resourceLevels[0];
    level.workflows.push({ ...travelOf(raw), workflowGuid: 'back', name: 'Go Back', destNodeId: 5341, destNodeName: 'Start' });
    expect(generateContract(raw, game579Scenes).navs).toMatchObject({
      'toOverlook.goBack': { toName: 'Start' },
      'toOverlook.travel': { to: 'overlook' },
    });
    expect(destinationNodes(raw)).toEqual([5341, 5342]);
  });

  it('leaves out one with no destination yet: the server refuses it', () => {
    const raw = structuredClone(game579Raw);
    delete travelOf(raw).destNodeId;
    const { actions, navs } = generateContract(raw);
    expect(actions).not.toHaveProperty(['toOverlook.travel']);
    expect(navs).toEqual({});
    expect(destinationNodes(raw)).toEqual([]);
  });

  it('does not read scenes for a draft travel', () => {
    const raw = structuredClone(game579Raw);
    travelOf(raw).status = 1;
    expect(destinationNodes(raw)).toEqual([]);
  });
});
