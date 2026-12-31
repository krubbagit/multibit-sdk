// Test fixtures: raw game-config payloads run through the real mappers, so rules and state tests read
// the same domain shape a game gets at run time.
//
//  - game 579 "Designer FTUE": captured from a live API, authorship fields removed.
//  - synthetic: hand-written wire for the branches 579 lacks (numeric attribute ops, skills at two
//    levels, optional input, cooldown, chests, menus, drafts, system-triggered workflows).

import game579 from './fixtures/game-579.config.json';
import synthetic from './fixtures/synthetic-rules.config.json';
import type { GameConfig, ResourceLevelDef, WorkflowDef } from '../domain';
import { mapGameConfig } from '../wire-config';

export const game579Raw: unknown = game579;
export const syntheticRaw: unknown = synthetic;

/**
 * `GET /LocationNodes/sceneSnapshot/{game}/{node}` for the one place a navigation item of 579 leads to, cut
 * down to the fields the contract reads. Written by hand from the game's rows: a Draft game's scenes are not readable.
 */
export const game579Scenes: readonly unknown[] = [
  { gameConfigId: 579, locationNodeId: 5342, nodeName: 'Overlook', nodeType: 2, resourceId: 29610, resourceName: 'Overlook', items: [] },
];

export function game579Config(): GameConfig {
  return mapGameConfig(game579Raw);
}

export function syntheticConfig(): GameConfig {
  return mapGameConfig(syntheticRaw);
}

export function findLevel(config: GameConfig, resourceLevelId: number): ResourceLevelDef {
  const level = config.resources.flatMap(r => r.levels).find(l => l.resourceLevelId === resourceLevelId);
  if (!level) throw new Error(`fixture has no resource level ${resourceLevelId}`);
  return level;
}

/** The first workflow of `workflowType` on a level (fixture lookups only). */
export function findWorkflow(config: GameConfig, resourceLevelId: number, workflowType: number): WorkflowDef {
  const wf = findLevel(config, resourceLevelId).workflows.find(w => w.workflowType === workflowType);
  if (!wf) throw new Error(`level ${resourceLevelId} has no workflow of type ${workflowType}`);
  return wf;
}
