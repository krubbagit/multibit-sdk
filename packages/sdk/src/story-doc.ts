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
