// Checked by `npm run typecheck`, which `npm test` runs first: a `@ts-expect-error` that finds no error fails it.
import { expect, it } from 'vitest';
import type { Client } from '../../client';
import { createClient } from '../../client';
import type { GameContract, SlotKey } from '../types';
import { contract, type ActionKey } from './game-579.contract';

export async function typeLevel(client: Client<typeof contract>): Promise<void> {
  const save = await client.saves.latestOrNew();
  await save.run('wood.buy', { quantity: 2 });
  save.inventory.count('gold');
  // @ts-expect-error a typo in an action does not compile
  await save.run('wood.by');
  // @ts-expect-error nor does an unknown resource
  save.inventory.count('platinum');
  await save.travel('toOverlook.travel');
  // @ts-expect-error only a navigation item can be travelled with
  await save.travel('wood.buy');
}

/** Contracts written before slots, and with some. */
const { slots: _none, ...older } = contract;
const newer = { ...contract, slots: { tank: { tagId: 9, name: 'Tank' } } } as const;
const slotOf = <C extends GameContract>(_contract: C, slot: SlotKey<C>): string => slot;

it('a contract made before slots goes on working, and knows no slot', () => {
  expect(createClient({ contract: older }).contract).toBe(older);
  // @ts-expect-error there is no slot to name
  slotOf(older, 'tank');
});

it('the name of a slot is checked', () => {
  expect(slotOf(newer, 'tank')).toBe('tank');
  // @ts-expect-error a typo does not compile
  slotOf(newer, 'tnak');
  // @ts-expect-error this game has none
  slotOf(contract, 'tank');
});

it('a contract of a 3D game fits, as does one made before there were any', () => {
  const solid = { ...contract, is3d: true } as const;
  expect(createClient({ contract: solid }).contract.is3d).toBe(true);
  expect(createClient({ contract }).contract).not.toHaveProperty('is3d');
});

it('createClient keeps the literal keys of a generated contract', () => {
  const client = createClient({ contract });
  const key: ActionKey = 'tree.harvest';
  expect(client.contract.actions[key].type).toBe('Harvest');
});
