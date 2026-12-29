// Builds a game's contract from the public config read (`GET /GameConfig/{id}`) and the public scenes of
// the places its navigation items lead to. Pure apart from the hash, and deterministic: the order of rows
// in the responses does not change any key.

import { createHash } from 'node:crypto';
import { EntityStatus, ResourceType, SpecType, SysTriggerType, WorkflowType } from '../domain';
import type { ResourceDef, ResourceLevelDef, ResourceTagDef, WorkflowDef, WorkflowSpecDef } from '../domain';
import { buildConfigIndex } from '../rules/config-index';
import { specParentInvGuid } from '../rules/requirements';
import { mapGameConfig } from '../wire';
import { FIXED_LOCATION } from '../wire-places';
import { isWire, list, optStr, type Wire } from '../wire-util';
import { camelKey, uniqueKeys } from './keys';
import type {
  ContractAction,
  ContractEffect,
  ContractInput,
  ContractNav,
  ContractOutput,
  ContractPlace,
  ContractRequirement,
  ContractResource,
  ContractStat,
  GameContract,
} from './types';

/** Types the engine starts itself; a player never does. */
const ENGINE_TYPES: readonly WorkflowType[] = [
  WorkflowType.HandleEvent,
  WorkflowType.ProcessAwards,
  WorkflowType.Agro,
  WorkflowType.EnemyDefeated,
  WorkflowType.PlayerDefeated,
];

const nameIn = (names: Readonly<Record<string, number>>, value: number): string =>
  Object.keys(names).find(k => names[k] === value) ?? String(value);

/** Rows with no status (older data) count as active. */
const isActive = (w: Wire): boolean => w.status === undefined || w.status === EntityStatus.Active;

const atLevel = (level: number): { level?: number } => (level === 1 ? {} : { level });

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** JSON with sorted keys, so the hash depends on content only. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    return `{${entries.sort(([a], [b]) => compareText(a, b)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const isNavTravel = (rscType: ResourceType, wf: WorkflowDef): boolean =>
  rscType === ResourceType.Navigation && wf.workflowType === WorkflowType.Travel;

/** Ids of the places the game's navigation items lead to: the scenes `generateContract` can use. */
export function destinationNodes(raw: unknown): number[] {
  const nodes = new Set<number>();
  for (const resource of mapGameConfig(raw).resources) {
    for (const wf of resource.levels.flatMap(l => l.workflows)) {
      if (wf.destNodeId && wf.status === EntityStatus.Active && isNavTravel(resource.rscType, wf)) nodes.add(wf.destNodeId);
    }
  }
  return [...nodes].sort((a, b) => a - b);
}

/**
 * @param raw the `data` of the config response
 * @param scenes the `data` of `GET /LocationNodes/sceneSnapshot/{game}/{node}` for every node, or at least for
 *   `destinationNodes(raw)`, as far as they could be read. The config names a destination by node id only; the
 *   scene says which place that is.
 */
export function generateContract(raw: unknown, scenes: readonly unknown[] = []): GameContract {
  const config = mapGameConfig(raw);
  const activeResources = new Set<number>();
  const activeLevels = new Set<number>();
  for (const r of list((raw as Wire).resources).filter(isWire).filter(isActive)) {
    activeResources.add(r.resourceId as number);
    for (const l of list(r.resourceLevels).filter(isWire).filter(isActive)) activeLevels.add(l.resourceLevelId as number);
  }

  const resources: Record<string, ContractResource> = {};
  const actions: Record<string, ContractAction> = {};
  const navs: Record<string, ContractNav> = {};
  const places: Record<string, ContractPlace> = {};
  const stories: Record<string, { resourceId: number }> = {};
  const stats: Record<string, ContractStat> = {};
  const slots: Record<string, { tagId: number; name: string }> = {};

  const refs = new Map<number, { key: string; level: number }>(); // by resource level id
  const levelsOf = new Map<string, ResourceLevelDef[]>();
  const nextResource = uniqueKeys();
  const ordered = config.resources.filter(r => activeResources.has(r.resourceId)).sort((a, b) => a.resourceId - b.resourceId);

  const activeOf = (r: ResourceDef): ResourceLevelDef[] => r.levels.filter(l => activeLevels.has(l.resourceLevelId));
  const index = buildConfigIndex(config);

  const start = index.level(config.playerRscLvlId ?? -1);
  const player = index.resource(start?.resourceId ?? -1);
  const nextStat = uniqueKeys();
  const addStats = (tags: Iterable<ResourceTagDef>, isPlayers: (tagId: number) => boolean): void => {
    for (const { tagId, name, max } of [...tags].sort((a, b) => (a.tagId ?? 0) - (b.tagId ?? 0))) {
      if (tagId === undefined) continue;
      stats[nextStat(camelKey(name ?? '') || `stat${tagId}`)] = { tagId, max, ...(isPlayers(tagId) ? {} : { itemOnly: true as const }) };
    }
  };
  // Those the player starts with come first, so that nothing added to the game later changes their keys.
  addStats((start?.tags ?? []).filter(t => t.group !== 'system'), () => true);
  const known = new Set(Object.values(stats).map(s => s.tagId));
  const numbersOf = (r: ResourceDef): ResourceTagDef[] =>
    [...(r.tags ?? []), ...activeOf(r).flatMap(l => l.tags)].filter(t => t.group === 'attribute' || t.group === 'custom-attribute');
  const others = new Map<number | undefined, ResourceTagDef>();
  const ofPlayer = player ? numbersOf(player) : [];
  for (const tag of [...ofPlayer, ...ordered.flatMap(numbersOf)]) {
    if (!others.has(tag.tagId) && !known.has(tag.tagId ?? -1)) others.set(tag.tagId, tag);
  }
  addStats(others.values(), tagId => ofPlayer.some(t => t.tagId === tagId));

  // Of all resources: a save can be started as another character.
  const nextSlot = uniqueKeys();
  const found = new Map(ordered.flatMap(activeOf).flatMap(l => l.slots ?? []).map(s => [s.tagId, s.name]));
  for (const [tagId, own] of [...found].sort(([a], [b]) => a - b)) {
    const tag = index.tag(tagId);
    if (tag?.group === 'system') continue; // "Party Member", an old use of slots
    const name = own ?? tag?.name;
    const key = nextSlot(camelKey(name ?? '') || `slot${tagId}`);
    slots[key] = { tagId, name: name || key };
  }

  const statOf = new Map(Object.entries(stats).map(([key, stat]) => [stat.tagId, key]));

  // Keys first: an action may name a resource that comes later.
  for (const r of ordered) {
    const levels = activeOf(r);
    const type = nameIn(ResourceType, r.rscType);
    const key = nextResource(camelKey(r.name) || `${camelKey(type) || 'resource'}${r.resourceId}`);
    levelsOf.set(key, levels);
    resources[key] = {
      id: r.resourceId,
      type,
      levels: levels.map(l => ({ level: l.level, id: l.resourceLevelId, name: l.name ?? r.name })),
    };
    for (const l of levels) refs.set(l.resourceLevelId, { key, level: l.level });
    if (r.rscType === ResourceType.Location) places[key] = { resourceId: r.resourceId };
    if (r.rscType === ResourceType.Lore) stories[key] = { resourceId: r.resourceId };
  }

  const resourceOf = (spec: WorkflowSpecDef) => {
    const ref = spec.resourceLevelId === undefined ? undefined : refs.get(spec.resourceLevelId);
    return ref && { resource: ref.key, ...atLevel(ref.level) };
  };

  // The rule that finds inputs in a real save, asked with stand-in ids for the two places it can answer.
  const spots = { playerCharInvGuid: 'player', locationInvGuid: 'place', items: [], processes: [], currentTurn: 0, isTurnBased: false };
  const where = (spec: WorkflowSpecDef): { at?: 'place' } =>
    specParentInvGuid(spec, index, spots) === 'place' ? { at: 'place' } : {};

  function describe(wf: WorkflowDef, on: string, level: number): ContractAction {
    const inputs: ContractInput[] = [];
    const outputs: ContractOutput[] = [];
    const requires: ContractRequirement[] = [];
    const effects: ContractEffect[] = [];
    const op = (s: WorkflowSpecDef): string => s.tagOperator?.trim() || '>=';
    for (const s of wf.specs) {
      const item = resourceOf(s);
      if (s.specType === SpecType.ReqGearAttr || s.specType === SpecType.ReqCharAttr) {
        const kind = s.specType === SpecType.ReqGearAttr ? 'gear' : 'character';
        requires.push({ kind, tag: s.tagName ?? String(s.tagId), op: op(s), quantity: s.quantity });
      } else if (s.specType === SpecType.ModCharAttr || s.specType === SpecType.ModTargetAttr) {
        const stat = statOf.get(s.tagId ?? -1);
        const sign = { '+': 1, '-': -1 }[s.tagOperator?.trim() ?? ''];
        if (stat && sign) effects.push({ stat, change: sign * s.quantity, on: s.specType === SpecType.ModCharAttr ? 'user' : 'target' });
      } else if (!item) {
        continue; // names something deleted, or a kind the contract does not describe
      } else if (s.specType === SpecType.InputResource && s.isConsumed) {
        inputs.push({ ...item, ...where(s), quantity: s.quantity });
      } else if (s.specType === SpecType.OptionalInputResource) {
        inputs.push({ ...item, ...where(s), quantity: s.quantity, optional: true });
      } else if (s.specType === SpecType.InputResource) {
        requires.push({ kind: 'item', ...item, ...where(s), op: op(s), quantity: s.quantity });
      } else if (s.specType === SpecType.ReqSkill || s.specType === SpecType.ReqResearch) {
        const kind = s.specType === SpecType.ReqSkill ? 'skill' : 'research';
        requires.push({ kind, ...item, op: op(s), quantity: s.quantity });
      } else if (
        s.specType === SpecType.OutputResource ||
        s.specType === SpecType.OutputResourceWeighted ||
        s.specType === SpecType.RscConditionalOutput
      ) {
        outputs.push({
          ...item,
          quantity: s.quantity,
          ...(s.chance === 100 ? {} : { chance: s.chance }),
          ...(s.specType === SpecType.OutputResourceWeighted ? { kind: 'weighted' as const } : {}),
          ...(s.specType === SpecType.RscConditionalOutput ? { kind: 'conditional' as const } : {}),
        });
      }
    }
    return {
      workflowGuid: wf.workflowGuid,
      type: nameIn(WorkflowType, wf.workflowType),
      name: wf.name,
      on,
      ...atLevel(level),
      inputs,
      outputs,
      requires,
      ...(effects.length ? { effects } : {}),
      duration: config.isTurnBased ? wf.durationTurns : wf.durationSecs,
      cooldown: wf.cooldown,
      ...(wf.autoAward ? {} : { needsCollect: true as const }),
    };
  }

  /** The server refuses a player's start of an automatic action it runs by itself. */
  const isPlayerAction = (wf: WorkflowDef, rscType: ResourceType): boolean =>
    wf.status === EntityStatus.Active &&
    wf.sysTrigger === SysTriggerType.None &&
    !ENGINE_TYPES.includes(wf.workflowType) &&
    !(isNavTravel(rscType, wf) && !wf.destNodeId) && // nowhere to go yet: the server refuses it
    !(wf.autoExec && wf.autoAward && wf.workflowType === WorkflowType.Produce && (config.isTurnBased || wf.durationSecs > 0));

  const byNode = new Map(scenes.filter(isWire).map(s => [s.locationNodeId as number, s]));
  const placeKeyOf = (scene: Wire): string | undefined =>
    scene.nodeType === FIXED_LOCATION ? Object.keys(places).find(k => places[k].resourceId === scene.resourceId) : undefined;

  function describeNav(wf: WorkflowDef, resource: string, name: string): ContractNav {
    const scene = byNode.get(wf.destNodeId as number);
    const to = scene && placeKeyOf(scene);
    const toName = optStr(scene?.nodeName) ?? wf.destNodeName;
    return { resource, name, ...(to ? { to } : {}), ...(toName ? { toName } : {}) };
  }

  const nextAction = uniqueKeys();
  for (const [key, levels] of levelsOf) {
    for (const level of levels) {
      const workflows = level.workflows
        .filter(wf => isPlayerAction(wf, level.rscType))
        .sort((a, b) => compareText(a.name, b.name) || compareText(a.workflowGuid, b.workflowGuid));
      for (const wf of workflows) {
        const verb = camelKey(wf.name) || camelKey(nameIn(WorkflowType, wf.workflowType));
        const action = nextAction(`${key}.${verb}`);
        actions[action] = describe(wf, key, level.level);
        if (isNavTravel(level.rscType, wf)) navs[action] = describeNav(wf, key, level.name ?? resources[key].levels[0].name);
      }
    }
  }

  for (const scene of byNode.values()) {
    const key = placeKeyOf(scene);
    if (!key) continue;
    const here = new Set(list(scene.items).filter(isWire).map(i => i.resourceId));
    const found = Object.keys(navs).filter(k => here.has(resources[navs[k].resource].id) || places[key].navs?.includes(k));
    places[key] = { ...places[key], navs: found };
  }

  const body = {
    gameId: config.gameConfigId,
    name: config.name,
    mode: config.isTurnBased ? ('turnBased' as const) : ('realTime' as const),
    resources,
    stats,
    slots,
    actions,
    navs,
    places,
    stories,
  };
  const contractHash = `sha256:${createHash('sha256').update(canonical(body)).digest('hex')}`;
  const { gameId, name, mode, ...rest } = body;
  return { contractVersion: 1, gameId, name, mode, contractHash, ...rest };
}
