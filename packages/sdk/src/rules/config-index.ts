// Lookup tables over a GameConfig.
// Pure: built once per config; rules read through it instead of scanning the tree.

import type { GameConfig, Guid, ResourceDef, ResourceLevelDef, TagDef, WorkflowDef } from '../domain';

export interface ConfigIndex {
  readonly config: GameConfig;
  level(resourceLevelId: number): ResourceLevelDef | undefined;
  resource(resourceId: number): ResourceDef | undefined;
  workflow(workflowGuid: Guid): WorkflowDef | undefined;
  tag(tagId: number): TagDef | undefined;
}

export function buildConfigIndex(config: GameConfig): ConfigIndex {
  const levels = new Map<number, ResourceLevelDef>();
  const resources = new Map<number, ResourceDef>();
  const workflows = new Map<Guid, WorkflowDef>();
  const tags = new Map<number, TagDef>();

  for (const resource of config.resources) {
    resources.set(resource.resourceId, resource);
    for (const level of resource.levels) {
      levels.set(level.resourceLevelId, level);
      for (const workflow of level.workflows) workflows.set(workflow.workflowGuid, workflow);
    }
  }
  for (const tag of config.tags) tags.set(tag.tagId, tag);

  return {
    config,
    level: id => levels.get(id),
    resource: id => resources.get(id),
    workflow: guid => workflows.get(guid),
    tag: id => tags.get(id),
  };
}
