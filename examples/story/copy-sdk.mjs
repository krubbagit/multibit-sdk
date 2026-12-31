// Puts the built SDK where the page's plain <script> tags can load it. The player file has to be beside `story.global.js`.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';

const FILES = ['multibit.global.js', 'story.global.js', 'mb-timeline-player.js', 'THIRD-PARTY-NOTICES.md'];
const dist = new URL('../../packages/sdk/dist/', import.meta.url);
const lib = new URL('./lib/', import.meta.url);
if (!FILES.every(file => existsSync(new URL(file, dist)))) {
  console.error('The SDK is not built yet. Run `npm run build` in the repository root first.');
  process.exit(1);
}
mkdirSync(lib, { recursive: true });
for (const file of FILES) copyFileSync(new URL(file, dist), new URL(file, lib));
console.log(`Copied ${FILES.join(', ')} to examples/story/lib.`);
