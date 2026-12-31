// Fails the build when a browser entry, with every chunk it loads at once, outgrows its budget (gzip bytes).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const PLAYER = 'mb-timeline-player.js'; // loaded with the first story
const core = { 'index.js': 33_740, 'rules.js': 7_000, 'multibit.global.js': 31_270, 'coords.js': 450, 'walk.js': 780 };
const budgets = { ...core, 'story.js': 3_270, 'story.global.js': 3_360, [PLAYER]: 73_000 };
const read = file => readFileSync(new URL(file, dist), 'utf8');

function bundle(file, pattern, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, dep] of read(file).matchAll(pattern)) bundle(dep, pattern, seen);
  return seen;
}
const AT_ONCE = /(?:from|import)\s*["']\.\/([^"']+)["']/g;
const EVER = /(?:from|import)\s*\(?\s*["'`]\.\/([^"'`]+)["'`]/g;

let over = false;
const fail = message => {
  console.log(message);
  over = true;
};
for (const [entry, budget] of Object.entries(budgets)) {
  const bytes = [...bundle(entry, AT_ONCE)].reduce((sum, f) => sum + gzipSync(read(f)).length, 0);
  console.log(`${entry}: ${bytes} bytes gzip (budget ${budget})`);
  over ||= bytes > budget;
}
// A game without stories must not pay for them. The name of the element is in all of their code.
for (const entry of Object.keys(core)) {
  for (const file of bundle(entry, EVER)) {
    if (read(file).includes('mb-timeline-player')) fail(`${entry}: reaches the story code, in ${file}`);
  }
}
if (bundle('story.js', AT_ONCE).has(PLAYER) || !bundle('story.js', EVER).has(PLAYER)) fail(`story.js: must load ${PLAYER} with the first story, not before`);
// These are copied by themselves, so they must not need another file.
for (const file of ['coords.js', 'walk.js']) {
  if (/\b(?:import|from)\b\s*["'({*\w]/.test(read(file))) fail(`${file}: must not import anything`);
}
if (over) process.exit(1);
