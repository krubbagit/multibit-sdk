import { describe, expect, it } from 'vitest';
import { SpecType, WhichInventory } from '../../domain';
import type { WorkflowSpecDef } from '../../domain';
import { REQUIREMENTS_INTRO, REQUIREMENTS_NOT_MET_TITLE, requirementLines, serverStyleMessage } from '../requirement-message';
import { synthetic, start579 } from './helpers';
import { findWorkflow } from '../../testing/config-fixtures';
import { WorkflowType } from '../../domain';
import { missingRequirements } from '../requirements';

const s = (over: Partial<WorkflowSpecDef>): WorkflowSpecDef => ({
  workflowSpecId: 1,
  specType: SpecType.InputResource,
  quantity: 1,
  isConsumed: true,
  whichInv: WhichInventory.Player,
  chance: 100,
  ...over,
});
const lines = (spec: WorkflowSpecDef, idx = synthetic().idx) => requirementLines([{ spec, available: 0 }], idx);

describe('requirementLines', () => {
  it('exports the title the built-in client uses', () => {
    expect(REQUIREMENTS_NOT_MET_TITLE).toBe('Requirements Not Met');
    expect(REQUIREMENTS_INTRO).toBe('You do not have the required resources to do this.');
  });

  it('prints quantity and name, hiding the default >= operator', () => {
    expect(lines(s({ resourceLevelId: 1101, resourceName: 'Gold', quantity: 40 }))).toEqual(['40 Gold']);
    expect(lines(s({ resourceLevelId: 1101, resourceName: 'Gold', quantity: 3, tagOperator: '>=' }))).toEqual(['3 Gold']);
  });

  it('prints other operators in front of the quantity', () => {
    expect(lines(s({ resourceLevelId: 1101, resourceName: 'Gold', quantity: 3, tagOperator: '>' }))).toEqual(['>3 Gold']);
  });

  it('<= 0 and = 0 read "Must not have X"; < 0 can never be met', () => {
    expect(lines(s({ resourceLevelId: 1101, resourceName: 'Gold', quantity: 0, tagOperator: '<=' }))).toEqual(['Must not have Gold']);
    expect(lines(s({ resourceLevelId: 1101, resourceName: 'Gold', quantity: 0, tagOperator: '=' }))).toEqual(['Must not have Gold']);
    expect(lines(s({ resourceLevelId: 1101, resourceName: 'Gold', quantity: 0, tagOperator: '<' }))).toEqual(['Gold (requirement can never be met)']);
  });

  it('a missing skill reads "Skill <name>"', () => {
    expect(lines(s({ specType: SpecType.ReqSkill, resourceLevelId: 1301, resourceName: 'Cooking' }))).toEqual(['Skill Cooking']);
  });

  it('gear capability with y reads "Gear with <tag>"; character reads "Character has <tag>"', () => {
    expect(lines(s({ specType: SpecType.ReqGearAttr, tagOperator: 'y', tagName: 'Wood Cutting' }))).toEqual(['Gear with Wood Cutting']);
    expect(lines(s({ specType: SpecType.ReqCharAttr, tagOperator: 'y', tagName: 'Hero' }))).toEqual(['Character has Hero']);
  });

  it('numeric attribute requirements print the operator and quantity', () => {
    expect(lines(s({ specType: SpecType.ReqCharAttr, tagOperator: '>=', tagName: 'Strength', quantity: 5 }))).toEqual(['Character has Strength >= 5']);
    expect(lines(s({ specType: SpecType.ReqGearAttr, tagOperator: '>=', tagName: 'Strength', quantity: 5 }))).toEqual(['Gear has Strength >= 5']);
  });

  it('falls back to the resource name from the config when the spec has none', () => {
    expect(lines(s({ resourceLevelId: 1101, quantity: 2 }))).toEqual(['2 Gold']);
  });

  it('returns plain text with no HTML', () => {
    const out = lines(s({ resourceLevelId: 1101, resourceName: '<b>Gold</b>', quantity: 2 }));
    expect(out.join('')).not.toContain('<br>');
  });

  it('matches the 579 Upgrade lines: "40 Gold" and "1 Sharpening Stone" (config spec order)', () => {
    const w = start579();
    const m = missingRequirements(findWorkflow(w.config, 43582, WorkflowType.Upgrade), w.idx, w.view);
    expect(requirementLines(m, w.idx)).toEqual(['40 Gold', '1 Sharpening Stone']);
  });
});

describe('serverStyleMessage', () => {
  it('mirrors WorkflowAttributesService wording', () => {
    expect(serverStyleMessage(s({ specType: SpecType.ReqGearAttr, tagOperator: 'y', tagGroup: 'capability', tagName: 'Wood Cutting' }))).toBe(
      "Missing required item with: 'capability Wood Cutting'.",
    );
    expect(serverStyleMessage(s({ specType: SpecType.ReqCharAttr, tagOperator: '>=', quantity: 5, tagGroup: 'attribute', tagName: 'Strength' }))).toBe(
      "Missing required item with: 'attribute Strength' >= 5.",
    );
  });
});
