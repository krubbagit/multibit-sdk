// For a page without a bundler: `MultiBitStory.playStory`, beside `multibit.global.js`. The player is the file next to this one.
import { storyPlayer } from './story/host';

/** Only known while this file runs. An `import()` from a script of another origin would not know it either. */
const here = (globalThis.document?.currentScript as HTMLScriptElement | null | undefined)?.src || globalThis.document?.baseURI;

export const playStory = storyPlayer({ load: async () => import(new URL('mb-timeline-player.js', here).href) });
