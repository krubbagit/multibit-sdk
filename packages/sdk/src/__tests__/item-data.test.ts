// The page's data of single items through the whole client, with the server of `world3d`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOC } from '../rules/__tests__/helpers';
import { jsonResponse } from '../testing/fake-fetch';
import { LAB, NODES, axe, inBag, lost, offline, open, stone } from '../testing/world3d';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);
const PUT = 'PUT /GameState/1/itemClientData';

async function start(rows = [axe(inBag), stone('stones', 3)], optimistic = true) {
  const w = await open(rows, { optimistic });
  const layout = await w.save.layout();
  await seconds(0);
  w.s.calls.length = 0;
  const find = () => [...w.save.inventory.list(), ...w.save.inventory.list('place')].find(i => i.id === 'axe');
  const enter = (guid: string) => w.save.enterPlace(layout.find(p => p.id === String(NODES[guid]))!);
  return { ...w, find, enter, puts: () => w.s.calls.filter(c => c.route === PUT) };
}

describe('saveItemClientData', () => {
  it('sends it as the contract says, and shows it at once', async () => {
    const { save, find, puts, world } = await start();
    expect(find()).not.toHaveProperty('clientData');
    const data = { colour: 'réd' };
    save.saveItemClientData(find()!, data);
    data.colour = 'blue';
    expect(find()!.clientData).toEqual({ colour: 'réd' });
    await seconds(0);
    expect(puts().map(c => c.body)).toEqual(['{"items":[{"inventoryGuid":"axe","clientData":{"colour":"réd"}}]}']);
    expect([world.rows.get('axe')!.clientData, save.pending]).toEqual([{ colour: 'réd' }, 0]);
  });

  it('is there after loading, frozen, and null forgets it', async () => {
    const { client, save } = await start();
    save.saveItemClientData('axe', { seen: [1] });
    let again = await client.saves.load(save.id); // which waits for what was not sent yet
    const [item] = again.inventory.list().filter(i => i.id === 'axe');
    expect(item.clientData).toEqual({ seen: [1] });
    expect(() => (item.clientData as any).seen.push(2)).toThrow(TypeError);
    again.saveItemClientData(item, null);
    expect(again.inventory.list().find(i => i.id === 'axe')).not.toHaveProperty('clientData');
    again = await client.saves.load(save.id);
    expect(again.inventory.list().find(i => i.id === 'axe')).not.toHaveProperty('clientData');
  });

  it.each([true, false])('stays with the item when it is dropped, moved and picked up (optimistic: %s)', async optimistic => {
    const { save, find } = await start(undefined, optimistic);
    save.saveItemClientData('axe', 7);
    const calls = [() => save.drop('axe', { at: { x: 1, y: 1 } }), () => save.move('axe', { x: 2, y: 2 }), () => save.pickUp('axe')];
    for (const call of calls) {
      const done = call();
      expect(find()?.clientData).toBe(7);
      expect((await done).status).toBe('awarded');
      expect(find()?.clientData).toBe(7);
    }
  });

  it('an answer or a read that is older does not bring the old value back', async () => {
    const { save, find, control } = await start([axe({ ...inBag, clientData: 'old' })]);
    expect(find()!.clientData).toBe('old');
    control.saving = offline;
    save.saveItemClientData('axe', 'new');
    await save.drop('axe');
    expect(find()!.clientData).toBe('new');
    save['stale'] = true;
    await save.catchUp();
    expect(find()!.clientData).toBe('new');
  });

  it('works for something in another place, which `peek` shows', async () => {
    const { save, enter, world } = await start([axe({ x: 1, y: 1 })]);
    await enter(LAB);
    const preview = () => save.peek({ id: String(NODES[LOC]), key: undefined, name: '' })!.items.find(i => i.id === 'axe')!;
    expect(preview()).not.toHaveProperty('clientData');
    save.saveItemClientData(preview().id!, 'left here');
    expect(preview().clientData).toBe('left here');
    await seconds(5);
    expect(world.rows.get('axe')!.clientData).toBe('left here');
  });

  it('a mistake throws at the call and sends nothing', async () => {
    const { save, s } = await start();
    const deep = (n: number): unknown => (n === 0 ? 1 : [deep(n - 1)]);
    const wrong: [string, unknown][] = [['axe', undefined], ['axe', NaN], ['axe', 'é'.repeat(1024)], ['axe', deep(9)], ['stones', 1], ['gold', 1]];
    for (const [id, data] of wrong) expect(() => save.saveItemClientData(id, data), `${id}`).toThrow(expect.objectContaining({ kind: 'precondition' }));
    await seconds(60);
    expect(s.calls).toEqual([]);
    save.saveItemClientData('axe', deep(8));
    save.saveItemClientData('axe', 'é'.repeat(1023));
  });

  it('does nothing for an item that is gone, or when the save is closed', async () => {
    const { client, save, s } = await start();
    save.saveItemClientData('nothing', 1);
    await client.saves.load(save.id);
    s.calls.length = 0;
    save.saveItemClientData('axe', 1);
    await seconds(60);
    expect(s.calls).toEqual([]);
  });

  it('goes when the item is used up: another that comes back with its id has none', async () => {
    const { save, find } = await start();
    save.saveItemClientData('axe', 1);
    const row = save['store'].confirmed.row('axe')!;
    save['store'].applyRows([{ ...row, quantity: 0 }]);
    save['store'].applyRows([row]);
    save['publish']();
    expect(find()).toMatchObject({ id: 'axe', quantity: 1 });
    expect(find()).not.toHaveProperty('clientData');
  });

  it('when the game refuses it, the value from before is back, and `change` tells', async () => {
    const { save, find, control } = await start([axe({ ...inBag, clientData: 'old' })]);
    const changed = vi.fn();
    save.on('change', changed);
    control.saving = () => jsonResponse(200, { data: { saved: [], refused: [{ inventoryGuid: 'axe', code: 'invalid_client_data' }] } });
    save.saveItemClientData('axe', 'new');
    await seconds(0);
    expect([find()!.clientData, changed.mock.calls.length]).toEqual(['old', 1]);
  });

  it('a lost answer: it is sent again', async () => {
    const { save, puts, control } = await start();
    control.saving = lost;
    save.saveItemClientData('axe', 1);
    await seconds(0);
    control.saving = undefined;
    await seconds(60);
    expect(puts().length).toBe(2);
  });

  it('an engine without it: one request, then silence, and the data of the save still works', async () => {
    const { save, puts, world, control, find } = await start();
    control.saving = (act, body) => ('items' in body ? jsonResponse(404, {}) : act());
    for (let n = 0; n < 30; n++) {
      save.saveItemClientData('axe', n);
      save.saveClientData(n);
      await seconds(1);
    }
    expect([puts().length, find()!.clientData, world.kept.clientData]).toEqual([1, 29, 29]);
  });
});
