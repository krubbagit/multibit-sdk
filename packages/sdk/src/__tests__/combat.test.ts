// Fights, quests and what a result reports, on a small game written here. Shapes follow live answers of game 2424.
import { describe, expect, it } from 'vitest';
import { createSaves } from '../client';
import { generateContract } from '../contract/generate';
import { EntityStatus, ResourceType, SpecType, WorkflowType } from '../domain';
import type { Inventory, InventoryChange, Process, ResourceTagDef, StartProcessRequest } from '../domain';
import { LOC, PLAYER, inv, proc } from '../rules/__tests__/helpers';
import { settle, shownDuring } from '../testing/deferred';
import { FakeBackend, sampleState } from '../testing/fake-backend';
import { mapGameConfig } from '../wire-config';

const HEALTH = { tagId: 24, name: 'Health', group: 'attribute' };
const XP = { tagId: 23, name: 'XP', group: 'attribute' };
const L = { place: 1, home: 2, hero1: 3, hero2: 4, wisp: 5, club: 6, quest1: 7, quest2: 8, marks: 9, prize: 10, recipe: 11, lore: 12, chat: 13 };

const wf = (guid: string, workflowType: number, name: string, workflowSpecs: object[] = [], extra: object = {}) => ({
  workflowGuid: guid, workflowType, name, status: 2, durationSecs: 0, durationTurns: 0, cooldown: 0, sysTrigger: 0, autoExec: false, autoAward: true, workflowSpecs, ...extra,
});
const level = (resourceLevelId: number, n: number, name: string, workflows: object[] = [], tags: object[] = []) => ({ resourceLevelId, level: n, name, status: 2, workflows, tags });
const resource = (resourceId: number, rscType: number, name: string, resourceLevels: object[]) => ({ resourceId, rscType, name, status: 2, resourceLevels });
const damage = (quantity: number) => ({ specType: SpecType.ModTargetAttr, tagId: 24, tagName: 'Health', tagOperator: '-', quantity });
const heal = { specType: SpecType.ModCharAttr, tagId: 24, tagName: 'Health', tagOperator: '+', quantity: 15 };

const raw = {
  gameConfigId: 7, organizationId: 19, name: 'Fight', playerRscLvlId: L.hero1, isTurnBased: false,
  resources: [
    resource(101, ResourceType.Location, 'Road', [level(L.place, 1, 'Road')]),
    resource(102, ResourceType.Location, 'Home', [level(L.home, 1, 'Home')]),
    resource(103, ResourceType.Character, 'Hero', [
      level(L.hero1, 1, 'Novice', [
        wf('strike', WorkflowType.CombatMove, 'Strike', [damage(6), heal]),
        wf('grow', WorkflowType.Upgrade, 'Grow'),
      ], [{ ...HEALTH, value: 100, max: 100 }, { ...XP, value: 0, max: 60 }]),
      level(L.hero2, 2, 'Veteran', [wf('strike2', WorkflowType.CombatMove, 'Strike', [damage(8)])]),
    ]),
    resource(104, ResourceType.Enemy, 'Wisp', [
      level(L.wisp, 1, 'Wisp', [
        wf('attack', WorkflowType.Attack, 'Attack'),
        wf('chill', WorkflowType.CombatMove, 'Chill', [damage(4)]),
        wf('old', WorkflowType.CombatMove, 'Old move', [damage(99)], { status: 1 }),
      ], [{ ...HEALTH, value: 15, max: 15 }]),
    ]),
    resource(105, ResourceType.Gear, 'Club', [level(L.club, 1, 'Club', [wf('swing', WorkflowType.CombatMove, 'Swing', [damage(12)])])]),
    resource(106, ResourceType.Quest, 'Guild', [
      level(L.quest1, 1, 'First Light', [wf('turnIn', WorkflowType.Complete, 'Complete')]),
      level(L.quest2, 2, 'Tools', [wf('turnIn2', WorkflowType.Complete, 'Complete')]),
    ]),
    resource(107, ResourceType.Currency, 'Marks', [level(L.marks, 1, 'Marks')]),
    resource(108, ResourceType.Achievement, 'Prize', [level(L.prize, 1, 'Prize')]),
    resource(109, ResourceType.Recipe, 'Recipe', [level(L.recipe, 1, 'Recipe', [wf('craft', WorkflowType.Craft, 'Craft', [{ specType: SpecType.InputResource, resourceLevelId: L.marks, quantity: 0, tagOperator: '<=', whichInv: 2 }])])]),
    resource(110, ResourceType.Research, 'Lore', [level(L.lore, 1, 'Lore', [wf('study', WorkflowType.Research, 'Study')])]),
  ],
};
const contract = generateContract(raw);

const tag = (t: typeof HEALTH, value: number, max: number, qtyChg?: number): ResourceTagDef => ({ resourceTagId: 1, ...t, value, max, ...(qtyChg ? { qtyChg } : {}) });
const heroRow = (hp = 100, partial: Partial<Inventory> = {}): Inventory =>
  inv({ inventoryGuid: PLAYER, resourceLevelId: L.hero1, rscType: ResourceType.Character, parentInvGuid: LOC, tags: [tag(XP, 0, 60), tag(HEALTH, hp, 100)], ...partial });
const wisp = (guid: string, parentInvGuid: string, hp = 15, partial: Partial<Inventory> = {}): Inventory =>
  inv({ inventoryGuid: guid, resourceLevelId: L.wisp, rscType: ResourceType.Enemy, parentInvGuid, tags: [tag(HEALTH, hp, 15)], ...partial });
const bag = (resourceLevelId: number, rscType: number, partial: Partial<Inventory> = {}): Inventory => inv({ resourceLevelId, rscType: rscType as ResourceType, parentInvGuid: PLAYER, ...partial });
const chg = (row: Inventory, partial: Partial<InventoryChange> = {}): InventoryChange => ({ ...row, qtyChg: 0, ...partial });

async function open(items: Inventory[], answer: (req: StartProcessRequest) => Partial<Process> = () => ({})) {
  const backend = new FakeBackend();
  const all = [
    inv({ inventoryGuid: LOC, resourceLevelId: L.place, rscType: ResourceType.Location }),
    inv({ inventoryGuid: 'home-guid', resourceLevelId: L.home, rscType: ResourceType.Location }),
    ...(items.some(i => i.inventoryGuid === PLAYER) ? [] : [heroRow()]),
    ...items,
  ];
  const sent: StartProcessRequest[] = [];
  const here = (i: Inventory): boolean => i.parentInvGuid === LOC && i.inventoryGuid !== PLAYER;
  backend.handlers.getGameConfig = async () => mapGameConfig(raw);
  backend.handlers.newGame = async () => sampleState({ inventory: all.filter(i => !here(i)) });
  backend.handlers.inventoryForLocation = async guid => (guid === LOC ? all.filter(here) : []);
  backend.handlers.startProcess = async req => {
    sent.push(req);
    return proc({ processGuid: req.processGuid, ...answer(req) });
  };
  const saves = createSaves(contract, backend, { resume: async () => false });
  const save = await saves.new();
  return { save, saves, sent, backend, offered: () => save.available().map(a => a.action) };
}

describe('a fight', () => {
  it('says what a move does in the contract', () => {
    expect(contract.actions['hero.strike'].effects).toEqual([
      { stat: 'health', change: -6, on: 'target' },
      { stat: 'health', change: 15, on: 'user' },
    ]);
    expect(contract.actions['wisp.attack']).not.toHaveProperty('effects');
  });

  it('offers no combat move while nobody is fighting, and never a move of the foe', async () => {
    const { save, sent, offered } = await open([wisp('w', LOC), bag(L.club, ResourceType.Gear)]);
    expect(offered()).toContain('wisp.attack');
    expect(offered()).not.toContain('hero.strike');
    expect(offered()).not.toContain('club.swing');
    expect(offered()).not.toContain('wisp.chill');
    expect(save.foes()).toEqual([]);
    expect((await save.run('hero.strike')).reason?.code).toBe('no_foe');
    expect(sent).toEqual([]);
  });

  it('shows the foe with its health once the attack put it on the player', async () => {
    const foe = wisp('w', LOC);
    const { save, offered } = await open([foe], () => ({ changes: [chg({ ...foe, parentInvGuid: PLAYER }, { qtyChg: 1 })] }));
    expect((await save.run('wisp.attack')).status).toBe('awarded');
    expect(save.foes()).toMatchObject([{ id: 'w', key: 'wisp', stats: { health: { value: 15, max: 15 } } }]);
    expect(offered()).toContain('hero.strike');
    expect(offered()).not.toContain('hero.strike_2');
  });

  it('aims a move at a foe, not at the player, and reports the damage', async () => {
    const w = await open([wisp('w1', PLAYER), wisp('w2', PLAYER), bag(L.club, ResourceType.Gear)], req => ({
      changes: [chg(wisp(req.targetInvGuid, PLAYER, 9, { tags: [tag(HEALTH, 9, 15, -6)] }))],
    }));
    const result = await w.save.run('hero.strike');
    expect(w.sent[0]).toMatchObject({ targetInvGuid: 'w1', playerInvGuid: PLAYER });
    expect(w.sent[0].isEnMv).toBeUndefined();
    expect(result.stats).toEqual([{ stat: 'health', delta: -6, of: 'w1', name: 'Wisp' }]);
    expect(w.save.foes().find(f => f.id === 'w1')?.stats?.health?.value).toBe(9);
    await w.save.run('club.swing', { target: 'w2' });
    expect(w.sent[1].targetInvGuid).toBe('w2');
  });

  it('refuses a second attack during a fight', async () => {
    const { save, offered } = await open([wisp('w1', PLAYER), wisp('w2', LOC)]);
    expect(offered()).not.toContain('wisp.attack');
    expect((await save.run('wisp.attack')).reason?.code).toBe('in_fight');
  });

  it('ends the fight when the foe is beaten, and does not offer the corpse again', async () => {
    const dead = { quantity: 0, status: EntityStatus.Completed };
    const { save, offered } = await open([wisp('w', PLAYER)], () => ({
      changes: [chg(wisp('w', PLAYER, 0, dead)), chg(wisp('w', LOC, 0, { ...dead, quantity: 1 }))],
    }));
    const result = await save.run('hero.strike');
    expect(result.finished).toEqual([{ key: 'wisp', name: 'Wisp', level: 1 }]);
    expect(save.foes()).toEqual([]);
    expect(save.inventory.list('place')).toMatchObject([{ key: 'wisp', done: true }]);
    expect(offered()).not.toContain('wisp.attack');
  });

  it('foeTurn() lets every foe make a live move at the player', async () => {
    const w = await open([wisp('w1', PLAYER), wisp('w2', PLAYER)], () => ({ changes: [chg(heroRow(96, { tags: [tag(XP, 0, 60), tag(HEALTH, 96, 100, -4)] }))] }));
    const moves = await w.save.foeTurn();
    expect(w.sent.map(r => [r.playerInvGuid, r.targetInvGuid, r.workflowGuid, r.isEnMv])).toEqual([
      ['w1', PLAYER, 'chill', true],
      ['w2', PLAYER, 'chill', true],
    ]);
    expect(moves[0]).toMatchObject({ foe: { id: 'w1' }, action: 'wisp.chill', name: 'Chill' });
    expect(moves[0].result.stats).toEqual([{ stat: 'health', delta: -4, of: PLAYER, name: 'Novice' }]);
    expect(w.save.player?.stats?.health).toEqual({ value: 96, max: 100 });
  });

  it('foeTurn() does nothing without a fight', async () => {
    const w = await open([wisp('w', LOC)]);
    expect(await w.save.foeTurn()).toEqual([]);
    expect(w.sent).toEqual([]);
  });

  it('foeTurn() shows each move when it is answered', async () => {
    let health = 100;
    const w = await open([wisp('w1', PLAYER), wisp('w2', PLAYER)], () => {
      health -= 4;
      return { changes: [chg(heroRow(health))] };
    });
    const told: unknown[] = [];
    w.save.on('change', () => told.push(w.save.player?.stats?.health?.value));
    await w.save.foeTurn();
    await settle();
    expect(told).toEqual([96, 92]);
  });

  it('a second foeTurn() while the first is on its way does nothing', async () => {
    const w = await open([wisp('w', PLAYER)]);
    const [first, second] = await Promise.all([w.save.foeTurn(), w.save.foeTurn()]);
    expect([first.length, second.length, w.sent.length]).toEqual([1, 0, 1]);
  });

  it('foeTurn() stops when another save is opened in the middle of it', async () => {
    const w = await open([wisp('w1', PLAYER), wisp('w2', PLAYER)]);
    const { startProcess } = w.backend.handlers;
    w.backend.handlers.startProcess = async req => {
      const answer = await startProcess(req);
      await w.saves.new();
      return answer;
    };
    await expect(w.save.foeTurn()).rejects.toMatchObject({ kind: 'precondition' });
    expect(w.sent).toHaveLength(1);
  });

  it('a defeat moves the player and stops the other foes', async () => {
    const w = await open([wisp('w1', PLAYER), wisp('w2', PLAYER)], () => ({
      changes: [
        chg(heroRow(0, { quantity: 0 })),
        chg(heroRow(50, { parentInvGuid: 'home-guid', status: EntityStatus.Completed })),
        ...['w1', 'w2'].flatMap(g => [chg(wisp(g, PLAYER, 15, { quantity: 0 })), chg(wisp(g, LOC, 15))]),
      ],
    }));
    const moves = await w.save.foeTurn();
    expect(moves).toHaveLength(1);
    expect(moves[0].result.place?.key).toBe('home');
    expect(w.save.place?.key).toBe('home');
    expect(w.save.foes()).toEqual([]);
    expect(w.save.player?.stats?.health?.value).toBe(50);
  });
});

describe('what a defeat says about health', () => {
  it('tells the blow and the recovery apart instead of one netted gain', async () => {
    // Seen live: at 6 Health a Maul beat the player, who woke with 50. The answer said only health +44.
    const beaten = { ...heroRow(50, { parentInvGuid: 'home-guid', status: EntityStatus.Completed }) };
    beaten.tags = [tag(XP, 0, 60), { ...tag(HEALTH, 50, 100), qtyChg: 44 }];
    const w = await open([heroRow(6), wisp('w', PLAYER)], () => ({
      changes: [chg(beaten), chg(wisp('w', PLAYER, 15, { quantity: 0 })), chg(wisp('w', LOC, 15))],
    }));
    const [move] = await w.save.foeTurn();
    expect(move.result.place?.key).toBe('home');
    expect(move.result.stats.filter(s => s.of === PLAYER).map(s => [s.stat, s.delta, s.restored])).toEqual([
      ['health', -6, undefined],
      ['health', 50, true],
    ]);
  });
});

describe('a defeat answered without the new place', () => {
  it('reads the save, so the result and the save know the place', async () => {
    const w = await open([wisp('w', PLAYER)], () => ({
      changes: [chg(heroRow(50, { parentInvGuid: 'far-guid', status: EntityStatus.Completed })), chg(wisp('w', PLAYER, 15, { quantity: 0 }))],
    }));
    w.backend.handlers.loadGame = async () =>
      sampleState({
        inventory: [
          inv({ inventoryGuid: 'far-guid', resourceLevelId: L.home, rscType: ResourceType.Location }),
          heroRow(50, { parentInvGuid: 'far-guid', status: EntityStatus.Completed }),
        ],
      });
    const [move] = await w.save.foeTurn();
    expect(move.result.place?.key).toBe('home');
    expect(w.save.place?.key).toBe('home');
    expect(w.save.foes()).toEqual([]);
  });

  it('is shown in one step, place and foes together', async () => {
    const far = inv({ inventoryGuid: 'far-guid', resourceLevelId: L.home, rscType: ResourceType.Location });
    const beaten = heroRow(50, { parentInvGuid: 'far-guid', status: EntityStatus.Completed });
    const w = await open([wisp('w', PLAYER)], () => ({ changes: [chg(beaten), chg(wisp('w', PLAYER, 15, { quantity: 0 }))] }));
    w.backend.handlers.loadGame = async () => sampleState({ inventory: [far, beaten] });
    w.backend.handlers.inventoryForLocation = async () => [bag(L.marks, ResourceType.Currency, { parentInvGuid: 'far-guid' })];
    const look = () => [w.save.place?.key, w.save.inventory.list('place').length, w.save.foes().length, w.save.player?.stats?.health?.value];
    expect(await shownDuring(w.save.foeTurn(), look)).toEqual([['road', 0, 1, 100], ['home', 1, 0, 50]]);
  });
});

describe('quests and one-time things', () => {
  it('marks a turned-in stage as done, offers it no more, and reports it', async () => {
    const first = bag(L.quest1, ResourceType.Quest);
    const w = await open([first], () => ({
      changes: [chg({ ...first, status: EntityStatus.Completed }), chg(bag(L.quest2, ResourceType.Quest), { qtyChg: 1 })],
    }));
    const result = await w.save.run('guild.complete');
    expect(result.finished).toEqual([{ key: 'guild', name: 'First Light', level: 1 }]);
    expect(w.save.inventory.list().map(i => [i.name, i.level, i.done])).toEqual([['First Light', 1, true], ['Tools', 2, undefined]]);
    expect(w.offered().filter(a => a.startsWith('guild'))).toEqual(['guild.complete_2']);
    expect((await w.save.run('guild.complete')).reason?.code).toBe('target_missing');
  });

  it('crafts only from a recipe the player has', async () => {
    expect((await open([])).offered()).not.toContain('recipe.craft');
    expect((await open([bag(L.recipe, ResourceType.Recipe)])).offered()).toContain('recipe.craft');
  });

  it('words a thing the player must not have as such', async () => {
    const w = await open([bag(L.recipe, ResourceType.Recipe), bag(L.marks, ResourceType.Currency)]);
    expect((await w.save.run('recipe.craft')).reason?.message).toBe('Must not have Marks.');
  });

  it('does not offer research that is done', async () => {
    expect((await open([])).offered()).toContain('lore.study');
    const w = await open([bag(L.lore, ResourceType.Research)]);
    expect(w.offered()).not.toContain('lore.study');
    expect((await w.save.run('lore.study')).reason?.code).toBe('already_done');
  });

  it('does not offer a level-up that comes with experience', async () => {
    const w = await open([]);
    expect(w.offered()).not.toContain('hero.grow');
    expect((await w.save.run('hero.grow')).reason?.code).toBe('automatic');
  });
});

describe('what a result adds up to', () => {
  const marks = bag(L.marks, ResourceType.Currency, { quantity: 3 });
  const prize = chg(bag(L.prize, ResourceType.Achievement, { quantity: 0, status: EntityStatus.Completed }));
  const answer = (outer: Partial<InventoryChange>, inner: Partial<InventoryChange>) => () => ({
    changes: [chg(marks, outer), prize],
    modifiedProcesses: [proc({ processGuid: 'child', changes: [chg(marks, inner), prize] })],
  });
  const strike = async (outer: Partial<InventoryChange>, inner: Partial<InventoryChange>) => {
    const w = await open([marks, wisp('w', PLAYER)], answer(outer, inner));
    const result = await w.save.run('hero.strike');
    return { delta: result.changes.find(c => c.key === 'marks')?.delta, now: w.save.inventory.count('marks'), finished: result.finished };
  };

  it('counts a row once that a triggered process brought in', async () => {
    expect(await strike({ quantity: 6, qtyChg: 3 }, { quantity: 6, qtyChg: 3 })).toMatchObject({ delta: 3, now: 6 });
  });

  it('adds what a triggered process gave on top', async () => {
    expect((await strike({ quantity: 16, qtyChg: 3 }, { quantity: 16, qtyChg: 10 })).delta).toBe(13);
    expect((await strike({ quantity: 9, qtyChg: 3 }, { quantity: 9, qtyChg: 3 })).delta).toBe(6);
  });

  it('keeps the outer quantity when the triggered process saw an older one', async () => {
    expect((await strike({ quantity: 20, qtyChg: 14 }, { quantity: 6, qtyChg: 3 })).now).toBe(20);
  });

  it('names an achievement the game completed by itself, once', async () => {
    expect((await strike({ quantity: 6, qtyChg: 3 }, { quantity: 6, qtyChg: 3 })).finished).toEqual([{ key: 'prize', name: 'Prize', level: 1 }]);
  });

  it('says when something was left at the place', async () => {
    const ore = (parentInvGuid: string) => chg(bag(L.marks, ResourceType.Currency, { parentInvGuid, quantity: 2 }), { qtyChg: 2 });
    const w = await open([wisp('w', PLAYER)], () => ({ changes: [ore(PLAYER), ore(LOC)] }));
    expect((await w.save.run('hero.strike')).changes).toEqual([
      { key: 'marks', name: 'Marks', delta: 2 },
      { key: 'marks', name: 'Marks', delta: 2, at: 'place' },
    ]);
  });

  it('reports a building when it stands, not when work on it starts', async () => {
    const site = chg(bag(L.club, ResourceType.Gear, { parentInvGuid: LOC, status: EntityStatus.Draft }), { qtyChg: 1 });
    const w = await open([wisp('w', PLAYER)], () => ({ status: EntityStatus.Active, changes: [site] }));
    expect((await w.save.run('hero.strike')).changes).toEqual([]);
  });

  it('never reports a bigger loss than there was, nor a level-up as one more', async () => {
    const w = await open([marks, wisp('w', PLAYER)], () => ({
      changes: [
        chg(marks, { quantity: 0, qtyChg: -6 }),
        chg(heroRow(110, { resourceLevelId: L.hero2 }), { qtyChg: 1, leveledUpTo: 2 }),
      ],
    }));
    const { changes } = await w.save.run('hero.strike');
    expect(changes).toMatchObject([{ key: 'marks', delta: -3 }, { key: 'hero', delta: 0, leveledUpTo: 2 }]);
    expect(w.save.player?.level).toBe(2);
  });
});

describe('what items add to a stat', () => {
  const club = { inventoryGuid: 'c', resourceLevelId: L.club, value: 50 };
  const health = (more: Partial<ResourceTagDef>): Inventory => heroRow(100, { tags: [{ ...tag(HEALTH, 100, 100), ...more }] });

  it('gives the limit without items, and what changes it, by key and name', async () => {
    const { save } = await open([health({ max: 155, base: 100, sources: [{ ...club, name: 'Old club' }, { ...club, value: 5 }, { ...club, resourceLevelId: 999, value: 0 }] })]);
    expect(save.player?.stats?.health).toEqual({
      value: 100,
      max: 155,
      base: 100,
      sources: [
        { id: 'c', key: 'club', name: 'Old club', value: 50 },
        { id: 'c', key: 'club', name: 'Club', value: 5 }, // without a name of its own: that of the rules
        { id: 'c', key: undefined, name: '', value: 0 },
      ],
    });
  });

  it('is not set when nothing does, as from an older server', async () => {
    const { save } = await open([health({})]);
    expect(save.player?.stats?.health).toStrictEqual({ value: 100, max: 100 });
  });

  it('an answer without them takes them away, and is told', async () => {
    const { save } = await open([health({ max: 150, base: 100, sources: [club] })], () => ({ changes: [chg(health({ value: 90 }))] }));
    let told = 0;
    save.on('change', () => told++);
    await save.run('hero.grow');
    await settle();
    expect(save.player?.stats?.health).toStrictEqual({ value: 90, max: 100 });
    expect(told).toBe(1);
  });

  it('the row of the item that says what it adds is no stat of the item', async () => {
    const bonus: ResourceTagDef = { resourceTagId: 9, value: 50, max: 0, name: 'Health', group: 'attribute' };
    const { save } = await open([bag(L.club, ResourceType.Gear, { tags: [bonus] })]);
    expect(save.inventory.list()[0].stats).toBeUndefined();
  });
});
