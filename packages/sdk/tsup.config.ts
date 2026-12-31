import { copyFileSync } from 'node:fs';
import { defineConfig, type Options } from 'tsup';

const shared = { target: 'es2020', sourcemap: true, minify: true, treeshake: true } as const;

/** The story player stays a file of its own, copied as it is: only a page that shows a story loads it. */
const player: NonNullable<Options['esbuildPlugins']>[number] = {
  name: 'player',
  setup(build) {
    build.onResolve({ filter: /\/vendor\/mb-timeline-player\.js$/ }, () => ({ path: './mb-timeline-player.js', external: true }));
  },
};
const copyPlayer = async (): Promise<void> => {
  for (const file of ['mb-timeline-player.js', 'THIRD-PARTY-NOTICES.md']) copyFileSync(`vendor/${file}`, `dist/${file}`);
};

export default defineConfig([
  {
    ...shared, entry: { index: 'src/index.ts', rules: 'src/rules.ts' }, format: 'esm', platform: 'browser', splitting: true,
    // The types of the story entry are made here, so that both have the same `Save`. Its code is not, so the core stays as it is.
    dts: { entry: { index: 'src/index.ts', rules: 'src/rules.ts', story: 'src/story.ts' } },
  },
  // Files without imports, for a page that copies them beside its own Three.js. So they do not name a source map either.
  { ...shared, sourcemap: false, entry: { coords: 'src/coords.ts', walk: 'src/walk.ts' }, format: 'esm', platform: 'browser', splitting: false, dts: true },
  { ...shared, entry: { multibit: 'src/index.ts' }, format: 'iife', platform: 'browser', globalName: 'MultiBit' },
  { ...shared, entry: { story: 'src/story.ts' }, format: 'esm', platform: 'browser', splitting: false, esbuildPlugins: [player], onSuccess: copyPlayer },
  { ...shared, entry: { story: 'src/story-global.ts' }, format: 'iife', platform: 'browser', globalName: 'MultiBitStory' },
  { ...shared, entry: { cli: 'src/cli.ts' }, format: 'esm', platform: 'node', target: 'node20', minify: false },
]);
