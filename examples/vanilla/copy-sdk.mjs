// Puts the built SDK where the page's plain <script> tag can load it.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';

const built = new URL('../../packages/sdk/dist/multibit.global.js', import.meta.url);
if (!existsSync(built)) {
  console.error('The SDK is not built yet. Run `npm run build` in the repository root first.');
  process.exit(1);
}
mkdirSync(new URL('./public/', import.meta.url), { recursive: true });
copyFileSync(built, new URL('./public/multibit.global.js', import.meta.url));
