// Builds a game's contract from the public config read (`GET /GameConfig/{id}`). Pure apart from the
// hash, and deterministic: the order of rows in the response does not change any key.

import { createHash } from 'node:crypto';
import { EntityStatus, ResourceType, SpecType, SysTriggerType, WorkflowType } from '../domain';
import type { ResourceLevelDef, WorkflowDef, WorkflowSpecDef } from '../domain';
import { buildConfigIndex } from '../rules/config-index';
import { specParentInvGuid } from '../rules/requirements';
import { mapGameConfig } from '../wire';
import { isWire, list, type Wire } from '../wire-util';
import { camelKey, uniqueKeys } from './keys';
import type { ContractAction, ContractInput, ContractOutput, ContractRequirement, ContractResource, GameContract } from './types';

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

/** @param raw the `data` of the config response */
export function generateContract(raw: unknown): GameContract {
  const config = mapGameConfig(raw);
  const activeResources = new Set<number>();
  const activeLevels = new Set<number>();
  for (const r of list((raw as Wire).resources).filter(isWire).filter(isActive)) {
    activeResources.add(r.resourceId as number);
    for (const l of list(r.resourceLevels).filter(isWire).filter(isActive)) activeLevels.add(l.resourceLevelId as number);
  }

  const resources: Record<string, ContractResource> = {};
  const actions: Record<string, ContractAction> = {};
  const places: Record<string, { resourceId: number }> = {};
  const stories: Record<string, { resourceId: number }> = {};
  const stats: Record<string, { tagId: number; max: number }> = {};

  const refs = new Map<number, { key: string; level: number }>(); // by resource level id
  const levelsOf = new Map<string, ResourceLevelDef[]>();
  const nextResource = uniqueKeys();
  const ordered = config.resources.filter(r => activeResources.has(r.resourceId)).sort((a, b) => a.resourceId - b.resourceId);

  // Keys first: an action may name a resource that comes later.
  for (const r of ordered) {
    const levels = r.levels.filter(l => activeLevels.has(l.resourceLevelId));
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
  const index = buildConfigIndex(config);
  const spots = { playerCharInvGuid: 'player', locationInvGuid: 'place', items: [], processes: [], currentTurn: 0, isTurnBased: false };
  const where = (spec: WorkflowSpecDef): { at?: 'place' } =>
    specParentInvGuid(spec, index, spots) === 'place' ? { at: 'place' } : {};

  function describe(wf: WorkflowDef, on: string, level: number): ContractAction {
    const inputs: ContractInput[] = [];
    const outputs: ContractOutput[] = [];
    const requires: ContractRequirement[] = [];
    const op = (s: WorkflowSpecDef): string => s.tagOperator?.trim() || '>=';
    for (const s of wf.specs) {
      const item = resourceOf(s);
      if (s.specType === SpecType.ReqGearAttr || s.specType === SpecType.ReqCharAttr) {
        const kind = s.specType === SpecType.ReqGearAttr ? 'gear' : 'character';
        requires.push({ kind, tag: s.tagName ?? String(s.tagId), op: op(s), quantity: s.quantity });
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
      duration: config.isTurnBased ? wf.durationTurns : wf.durationSecs,
      cooldown: wf.cooldown,
      ...(wf.autoAward ? {} : { needsCollect: true as const }),
    };
  }

  /** The server refuses a player's start of an automatic action it runs by itself. */
  const isPlayerAction = (wf: WorkflowDef): boolean =>
    wf.status === EntityStatus.Active &&
    wf.sysTrigger === SysTriggerType.None &&
    !ENGINE_TYPES.includes(wf.workflowType) &&
    !(wf.autoExec && wf.autoAward && wf.workflowType === WorkflowType.Produce && (config.isTurnBased || wf.durationSecs > 0));

  const nextAction = uniqueKeys();
  for (const [key, levels] of levelsOf) {
    for (const level of levels) {
      const workflows = level.workflows
        .filter(isPlayerAction)
        .sort((a, b) => compareText(a.name, b.name) || compareText(a.workflowGuid, b.workflowGuid));
      for (const wf of workflows) {
        const verb = camelKey(wf.name) || camelKey(nameIn(WorkflowType, wf.workflowType));
        actions[nextAction(`${key}.${verb}`)] = describe(wf, key, level.level);
      }
    }
  }

  const player = config.resources.flatMap(r => r.levels).find(l => l.resourceLevelId === config.playerRscLvlId);
  const nextStat = uniqueKeys();
  for (const tag of [...(player?.tags ?? [])].sort((a, b) => (a.tagId ?? 0) - (b.tagId ?? 0))) {
    if (tag.tagId === undefined || tag.group === 'system') continue;
    stats[nextStat(camelKey(tag.name ?? '') || `stat${tag.tagId}`)] = { tagId: tag.tagId, max: tag.max };
  }

  const body = {
    gameId: config.gameConfigId,
    name: config.name,
    mode: config.isTurnBased ? ('turnBased' as const) : ('realTime' as const),
    resources,
    stats,
    actions,
    places,
    stories,
  };
  const contractHash = `sha256:${createHash('sha256').update(canonical(body)).digest('hex')}`;
  const { gameId, name, mode, ...rest } = body;
  return { contractVersion: 1, gameId, name, mode, contractHash, ...rest };
}
