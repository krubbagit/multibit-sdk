// Player-facing text for unmet requirements. Plain lines: render them as text.

import { ResourceType, SpecType } from '../domain';
import type { WorkflowSpecDef } from '../domain';
import type { ConfigIndex } from './config-index';
import type { MissingRequirement } from './requirements';

export const REQUIREMENTS_NOT_MET_TITLE = 'Requirements Not Met';

/** The sentence the built-in client puts before the missing lines. */
export const REQUIREMENTS_INTRO = 'You do not have the required resources to do this.';

const DEFAULT_OPERATOR = '>=';

function displayOperator(spec: WorkflowSpecDef): string {
  return spec.tagOperator && spec.tagOperator.trim() !== '' ? spec.tagOperator : DEFAULT_OPERATOR;
}

/** Quantity-0 gates: "Must not have X" for <= / =, and a note that < 0 can never pass. */
function zeroQuantityText(spec: WorkflowSpecDef, name: string): string | undefined {
  if (spec.quantity !== 0) return undefined;
  const op = displayOperator(spec);
  if (op === '<=' || op === '=') return `Must not have ${name}`;
  if (op === '<') return `${name} (requirement can never be met)`;
  return undefined;
}

function resourceName(spec: WorkflowSpecDef, idx: ConfigIndex): string {
  if (spec.resourceName) return spec.resourceName;
  const level = spec.resourceLevelId === undefined ? undefined : idx.level(spec.resourceLevelId);
  return (level && idx.resource(level.resourceId)?.name) || level?.name || 'item';
}

export function requirementLines(missing: readonly MissingRequirement[], idx: ConfigIndex): string[] {
  return missing.map(({ spec }) => {
    if (
      spec.specType === SpecType.InputResource ||
      spec.specType === SpecType.ReqSkill ||
      spec.specType === SpecType.ReqResearch
    ) {
      const name = resourceName(spec, idx);
      const level = spec.resourceLevelId === undefined ? undefined : idx.level(spec.resourceLevelId);
      if (level?.rscType === ResourceType.Skill) return `Skill ${name}`;
      const op = displayOperator(spec);
      return zeroQuantityText(spec, name) ?? `${op !== DEFAULT_OPERATOR ? op : ''}${spec.quantity} ${name}`;
    }
    const char = spec.specType === SpecType.ReqCharAttr;
    const tag = spec.tagName ?? 'attribute';
    if (spec.tagOperator === 'y') return `${char ? 'Character has ' : 'Gear with '}${tag}`;
    return `${char ? 'Character has ' : 'Gear has '}${tag} ${spec.tagOperator ?? ''} ${spec.quantity}`.replace(/\s+/g, ' ');
  });
}

/** The server's wording, for debug output and tests. */
export function serverStyleMessage(spec: WorkflowSpecDef): string {
  const what = `'${spec.tagGroup ?? ''} ${spec.tagName ?? ''}'`;
  return spec.tagOperator === 'y'
    ? `Missing required item with: ${what}.`
    : `Missing required item with: ${what} ${spec.tagOperator ?? ''} ${spec.quantity}.`;
}
