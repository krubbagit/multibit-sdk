import { defineConfig } from 'tsup';

const shared = { target: 'es2020', sourcemap: true, minify: true, treeshake: true } as const;

export default defineConfig([
  { ...shared, entry: { index: 'src/index.ts', rules: 'src/rules.ts' }, format: 'esm', platform: 'browser', splitting: true, dts: true },
  { ...shared, entry: { multibit: 'src/index.ts' }, format: 'iife', platform: 'browser', globalName: 'MultiBit' },
  { ...shared, entry: { cli: 'src/cli.ts' }, format: 'esm', platform: 'node', target: 'node20', minify: false },
]);
