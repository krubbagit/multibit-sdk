import { describe, expect, it } from 'vitest';
import { game579Raw, syntheticRaw } from '../../testing/config-fixtures';
import { generateContract } from '../generate';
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
    await expect(renderTypeScript(generateContract(game579Raw))).toMatchFileSnapshot('./game-579.contract.ts');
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
