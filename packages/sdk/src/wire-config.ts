// Wire -> domain mapping for the game-config tree (resources -> levels -> workflows -> specs,
// tags, ui elements). Defensive like wire.ts: a malformed entry is skipped or defaulted, never
// thrown, because a designer's half-finished row must not stop the player loading.

import type {
  GameConfig,
  ResourceDef,
  ResourceLevelDef,
  ResourceMeta,
  ResourceTagDef,
  ResourceType,
  SpecType,
  SysTriggerType,
  TagDef,
  TagSource,
  UiDetails,
  UiElementDef,
  UiElementType,
  UiLocationType,
  WorkflowDef,
  WorkflowSpecDef,
  WorkflowType,
} from './domain';
import { EntityStatus, WhichInventory } from './domain';
import { bool, compact, isWire, list, num, optNum, optStr, requireNumber, requireWire, type Wire } from './wire-util';

const wires = (v: unknown): Wire[] => list(v).filter(isWire);

export function mapGameConfig(raw: unknown): GameConfig {
  const w = requireWire(raw, 'game config');
  return compact({
    gameConfigId: requireNumber(w, 'gameConfigId', 'game config'),
    organizationId: num(w.organizationId),
    name: optStr(w.name) ?? '',
    desc: optStr(w.desc),
    imgPath: optStr(w.imgPath),
    playerRscLvlId: optNum(w.playerRscLvlId),
    isTurnBased: bool(w.isTurnBased),
    is3d: bool(w.is3d) || undefined,
    hoursPerTurn: num(w.hoursPerTurn),
    secPerHour: num(w.secPerHour),
    screenWidth: num(w.screenWidth),
    screenHeight: num(w.screenHeight),
    isPublic: bool(w.isPublic),
    pubLvl: num(w.pubLvl),
    uiDetails: optStr(w.uiDetails),
    cssVars: optStr(w.cssVars),
    fontPath: optStr(w.fontPath),
    uiDetailsParsed: parseUiDetails(w.uiDetails),
    resources: mapResources(w.resources),
    tags: mapTags(w.tags),
    uiElements: mapUiElements(w.uiElements),
    startResources: list(w.startResources),
    connections: list(w.connections),
  });
}

/** Parses the wire `meta` JSON string. Anything that is not a JSON object becomes `undefined`. */
export function parseResourceMeta(raw: unknown): ResourceMeta | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isWire(parsed) ? (parsed as ResourceMeta) : undefined;
  } catch {
    return undefined;
  }
}

const flag = (v: unknown): boolean => (typeof v === 'boolean' ? v : true);

/** Shop tab flags; each defaults to true. Never throws. */
export function parseUiDetails(raw: unknown): UiDetails {
  let obj: Wire = {};
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isWire(parsed)) obj = parsed;
    } catch {
      // fall through to defaults
    }
  }
  return {
    showBuyTab: flag(obj.showBuyTab),
    showSellTab: flag(obj.showSellTab),
    showBuildTab: flag(obj.showBuildTab),
  };
}

function mapTagSources(raw: unknown): TagSource[] | undefined {
  const sources = wires(raw).flatMap(w => {
    const inventoryGuid = optStr(w.inventoryGuid);
    return inventoryGuid ? [compact({ inventoryGuid, resourceLevelId: num(w.resourceLevelId), name: optStr(w.name), value: num(w.value) })] : [];
  });
  return sources.length > 0 ? sources : undefined;
}

export function mapResourceTag(w: Wire): ResourceTagDef {
  return compact({
    resourceTagId: num(w.resourceTagId),
    tagId: optNum(w.tagId),
    resourceLevelId: optNum(w.resourceLevelId),
    value: num(w.value),
    max: num(w.max),
    base: optNum(w.base),
    sources: mapTagSources(w.sources),
    name: optStr(w.name),
    group: optStr(w.group),
    qtyChg: num(w.qtyChg) || undefined,
  });
}

export function mapResourceTags(raw: unknown): ResourceTagDef[] {
  return wires(raw).map(mapResourceTag);
}

function mapSpec(w: Wire): WorkflowSpecDef {
  return compact({
    workflowSpecId: num(w.workflowSpecId),
    specType: num(w.specType) as SpecType,
    resourceLevelId: optNum(w.resourceLevelId),
    quantity: num(w.quantity),
    tagId: optNum(w.tagId),
    tagValue: optNum(w.tagValue),
    tagOperator: optStr(w.tagOperator),
    isConsumed: bool(w.isConsumed),
    whichInv: num(w.whichInv, WhichInventory.Default) as WhichInventory,
    chance: num(w.chance, 100),
    max: optNum(w.max),
    calcFromRscLvlId: optNum(w.calcFromRscLvlId),
    resourceName: optStr(w.resourceName),
    tagName: optStr(w.tagName),
    tagGroup: optStr(w.tagGroup),
  });
}

function mapWorkflow(w: Wire, fallbackLevelId: number): WorkflowDef | undefined {
  const workflowGuid = optStr(w.workflowGuid);
  if (!workflowGuid) return undefined;
  return compact({
    workflowGuid,
    resourceLevelId: num(w.resourceLevelId, fallbackLevelId),
    name: optStr(w.name) ?? '',
    workflowType: num(w.workflowType) as WorkflowType,
    status: num(w.status, EntityStatus.Active) as EntityStatus,
    durationSecs: num(w.durationSecs),
    durationTurns: num(w.durationTurns),
    cooldown: num(w.cooldown),
    sysTrigger: num(w.sysTrigger) as SysTriggerType,
    autoExec: bool(w.autoExec),
    autoAward: bool(w.autoAward),
    quickAction: bool(w.quickAction),
    destNodeId: optNum(w.destNodeId),
    destNodeName: optStr(w.destNodeName),
    specs: wires(w.workflowSpecs).map(mapSpec),
  });
}

function mapLevel(w: Wire, resourceId: number, rscType: ResourceType, resourceUnique: boolean): ResourceLevelDef {
  const resourceLevelId = num(w.resourceLevelId);
  return compact({
    resourceLevelId,
    resourceId: num(w.resourceId, resourceId),
    level: num(w.level, 1),
    name: optStr(w.effName) ?? optStr(w.name),
    description: optStr(w.effDescription) || optStr(w.description) || undefined,
    cap: num(w.cap),
    rscType: num(w.rscType, rscType) as ResourceType,
    isUnique: typeof w.isUnique === 'boolean' ? w.isUnique : resourceUnique,
    imgPath: optStr(w.effImgPath) ?? optStr(w.imgPath),
    workflows: wires(w.workflows)
      .map(x => mapWorkflow(x, resourceLevelId))
      .filter((x): x is WorkflowDef => x !== undefined),
    tags: mapResourceTags(w.tags),
    slots: wires(w.slots).flatMap(s => {
      const tagId = optNum(s.tagId);
      return tagId === undefined ? [] : [compact({ tagId, count: num(s.count), name: optStr(s.tagName) })];
    }),
  });
}

function mapResource(w: Wire): ResourceDef {
  const resourceId = num(w.resourceId);
  const rscType = num(w.rscType) as ResourceType;
  const isUnique = bool(w.isUnique);
  return compact({
    resourceId,
    name: optStr(w.name) ?? '',
    rscType,
    isUnique,
    meta: parseResourceMeta(w.meta),
    invSpace: optNum(w.invSpace),
    imgPath: optStr(w.imgPath),
    tags: w.tags ? mapResourceTags(w.tags) : undefined,
    levels: wires(w.resourceLevels)
      .map(l => mapLevel(l, resourceId, rscType, isUnique))
      .sort((a, b) => a.level - b.level),
  });
}

export function mapResources(raw: unknown): ResourceDef[] {
  return wires(raw).map(mapResource);
}

export function mapTags(raw: unknown): TagDef[] {
  return wires(raw).map(w => compact({ tagId: num(w.tagId), name: optStr(w.name) ?? '', group: optStr(w.group) }));
}

export function mapUiElements(raw: unknown): UiElementDef[] {
  return wires(raw).map(w =>
    compact({
      uiElementId: num(w.uiElementId),
      // the server declares `Type`/`Loc` with swapped C# types; the wire integers
      // are what they say: `type` is the element type, `loc` the screen location.
      type: num(w.type) as UiElementType,
      loc: num(w.loc) as UiLocationType,
      resourceId: optNum(w.resourceId),
      label: optStr(w.label),
      imgPath: optStr(w.imgPath),
      sort: num(w.sort),
    }),
  );
}
