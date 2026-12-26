import { describe, expect, it } from 'vitest';
import { L579, LOC, PLAYER, inv, start579, withItems } from './helpers';
import { buildList, buyList, sellList } from '../lists';

const names = (w: ReturnType<typeof start579>, rows: { resourceLevelId: number }[]) =>
  rows.map(r => w.idx.level(r.resourceLevelId)?.name ?? '?');

describe('lists on the 579 start state', () => {
  it('buy = [Axe, Wood (20)]: shop stacks only, nothing from the location', () => {
    const w = start579();
    const rows = buyList(w.view, w.idx);
    expect(names(w, rows)).toEqual(['Axe', 'Wood']);
    expect(rows.map(r => r.quantity)).toEqual([1, 20]);
  });

  it('sell = [] because the player holds nothing sellable', () => {
    const w = start579();
    expect(sellList(w.view, w.idx)).toEqual([]);
  });

  it('build = [Sawmill 35417] straight from the config (no inventory row needed)', () => {
    const w = start579();
    expect(buildList(w.idx).map(l => l.resourceLevelId)).toEqual([L579.sawmill]);
  });

  it('after a bought Wood the sell list is [Wood]', () => {
    const w = withItems(start579(), [inv({ resourceLevelId: L579.wood, quantity: 1, parentInvGuid: PLAYER })]);
    const rows = sellList(w.view, w.idx);
    expect(names(w, rows)).toEqual(['Wood']);
  });
});

describe('list edge cases', () => {
  it('a sold-out shop stack (0) and a deleted row are not offered', () => {
    const w = start579();
    const gone = w.items.map(i => (i.inShop && i.resourceLevelId === L579.axe1 ? { ...i, quantity: 0 } : i.resourceLevelId === L579.wood && i.inShop ? { ...i, status: 3 as const } : i));
    const view = { ...w.view, items: gone };
    expect(buyList(view, w.idx)).toEqual([]);
  });

  it('an unlimited stack (quantity < 0) stays on the buy list ', () => {
    const w = start579();
    const unlimited = w.items.map(i => (i.inShop && i.resourceLevelId === L579.wood ? { ...i, quantity: -1 } : i));
    expect(names(w, buyList({ ...w.view, items: unlimited }, w.idx))).toEqual(['Axe', 'Wood']);
  });

  it('a non-shop location row with a Buy workflow is not for sale; a parentless row is', () => {
    const w = withItems(start579(), [
      inv({ resourceLevelId: L579.axe1, parentInvGuid: LOC }),
      inv({ resourceLevelId: L579.axe1, quantity: 3 }), // parentless, not flagged inShop
    ]);
    const qs = buyList(w.view, w.idx).filter(r => r.resourceLevelId === L579.axe1).map(r => r.quantity);
    expect(qs).toEqual([1, 3]);
  });

  it('player-held rows with a Buy workflow are not on the buy list', () => {
    const w = withItems(start579(), [inv({ resourceLevelId: L579.axe1, parentInvGuid: PLAYER })]);
    expect(buyList(w.view, w.idx).filter(r => r.parentInvGuid === PLAYER)).toEqual([]);
  });

  it('the sell list only counts the player\'s own rows with a positive quantity', () => {
    const w = withItems(start579(), [
      inv({ resourceLevelId: L579.wood, quantity: 0, parentInvGuid: PLAYER }),
      inv({ resourceLevelId: L579.wood, quantity: 4, parentInvGuid: LOC }),
    ]);
    expect(sellList(w.view, w.idx)).toEqual([]);
  });
});
