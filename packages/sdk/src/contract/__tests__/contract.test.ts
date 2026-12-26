import { describe, expect, it } from 'vitest';
import { game579Raw, game579Scenes, syntheticRaw } from '../../testing/config-fixtures';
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
