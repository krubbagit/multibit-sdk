import { describe, it, expect } from 'vitest';
import * as E from '../enums.generated';

describe('generated wire enums', () => {
  it('has the integer values the server sends', () => {
    expect(E.EntityStatus.Failed).toBe(6);
    expect(E.EntityStatus.Deleted).toBe(3);
    expect(E.EntityStatus.Active).toBe(2);
    expect(E.WorkflowType.Craft).toBe(3);
    expect(E.ProcessType.IsRealTime).toBe(5);
    expect(E.ProcessType.IsTurnBased).toBe(4);
    expect(E.WhichInventory.BothPlayerFirst).toBe(5);
    expect(E.ResourceType.Hours).toBe(99);
    expect(E.SpecType.InputResource).toBe(1);
  });

  it('has no duplicate values within an enum', () => {
    for (const [name, obj] of Object.entries(E)) {
      const values = Object.values(obj as Record<string, number>);
      expect(new Set(values).size, `${name} has duplicate values`).toBe(values.length);
    }
  });
});

describe('trigger and UI enums', () => {
  it('has the C# values for SysTriggerType, UiElementType and UiLocationType', () => {
    expect(E.SysTriggerType.None).toBe(0);
    expect(E.SysTriggerType.ResourceDestroyed).toBe(4);
    expect(E.UiElementType.Shop).toBe(5);
    expect(E.UiElementType.PlayerInventoryItem).toBe(1);
    expect(E.UiElementType.PlayerInventoryItemLabeled).toBe(10);
    expect(E.UiLocationType.TopRight).toBe(3);
    expect(E.UiLocationType.BottomRight).toBe(8);
  });
});
