// What the SDK has to know of a story's document. How it is drawn is the player's business.

/** The document's own numbers: the type of a layer of text, and what its actions are for. */
const TEXT = 2;
const CHOOSE_ONE = 1;
const AUTO_CONTINUE = 4;

/**
 * Whether a story asks the player to choose, or goes on to another story by itself. The server finishes such a story, with
 * `save.chooseStory`; any other is finished with `save.markStorySeen`. `doc` is that of `save.storyDocument`.
 */
export function storyHasChoices(doc: unknown): boolean {
  const layers = (doc as { layers?: unknown } | null | undefined)?.layers;
  return (
    Array.isArray(layers) &&
    layers.some(
      layer =>
        layer?.type === TEXT &&
        layer.actions?.length > 0 &&
        [CHOOSE_ONE, AUTO_CONTINUE].includes(layer.text?.actionsType ?? CHOOSE_ONE), // the editor need not write the first
    )
  );
}

/** Whether there is anything in it to see or hear. The server counts the layers only, and so takes one with only sound for empty. */
export function storyHasContent(doc: unknown): boolean {
  const { layers, audioTracks } = (doc ?? {}) as { layers?: unknown[]; audioTracks?: unknown[] };
  return !!layers?.length || !!audioTracks?.length;
}

/** Whether it plays more than once, or without end. */
export const storyLoops = ({ loopMode, loopCount = 0 }: { readonly loopMode?: number; readonly loopCount?: number }): boolean =>
  loopMode === 1 || (loopMode === 2 && loopCount >= 2);
