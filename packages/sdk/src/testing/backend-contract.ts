// Shared contract every GameBackend must satisfy. Not a test file itself (no `.test` suffix): each
// backend's test file calls `runBackendContract`.
import { describe, it, expect } from 'vitest';
import type { GameBackend, ProcessApi, SessionApi, WorldApi } from '../port';

type PortMethod = keyof SessionApi | keyof ProcessApi | keyof WorldApi;

export const PORT_METHODS = [
  'getGameConfig',
  'newGame',
  'loadGame',
  'resetGame',
  'latestGame',
  'saveState',
  'saveItems',
  'catchUp',
  'startProcess',
  'advanceProcess',
  'endTurn',
  'inventoryForLocation',
  'setSlot',
  'storiesForLocation',
  'story',
  'addOnceStory',
  'chooseStory',
  'locationStories',
  'mapsOfGame',
  'mapOfNode',
  'nodesOfMap',
  'scene',
] as const satisfies readonly PortMethod[];

// Compile-time proof that PORT_METHODS lists every method of the port (a missing one is a type error).
type Uncovered = Exclude<PortMethod, (typeof PORT_METHODS)[number]>;
export const portMethodListIsExhaustive: [Uncovered] extends [never] ? true : never = true;

export function runBackendContract(name: string, create: () => GameBackend): void {
  describe(`GameBackend contract: ${name}`, () => {
    it('exposes every port method as a function', () => {
      const backend = create();
      for (const method of PORT_METHODS) {
        expect(typeof backend[method], method).toBe('function');
      }
    });

    it('has a string id, an API root, a numeric clock and an auth port', () => {
      const backend = create();
      expect(backend.id.length).toBeGreaterThan(0);
      expect(backend.baseUrl).toMatch(/^https?:.*[^/]$/);
      expect(Number.isFinite(backend.clock.now())).toBe(true);
      expect(typeof backend.auth.hasCredentials()).toBe('boolean');
      expect(typeof backend.auth.clear).toBe('function');
    });
  });
}
