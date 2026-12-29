// Fails the build when a browser entry, with every chunk it loads, outgrows its budget (gzip bytes).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const budgets = { 'index.js': 28_900, 'rules.js': 8_200, 'multibit.global.js': 26_330, 'coords.js': 450, 'walk.js': 780 };

function bundle(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const text = readFileSync(new URL(file, dist), 'utf8');
  for (const [, dep] of text.matchAll(/(?:from|import)\s*["']\.\/([^"']+)["']/g)) bundle(dep, seen);
  return seen;
}

let over = false;
for (const [entry, budget] of Object.entries(budgets)) {
  const bytes = [...bundle(entry)].reduce((sum, f) => sum + gzipSync(readFileSync(new URL(f, dist))).length, 0);
  console.log(`${entry}: ${bytes} bytes gzip (budget ${budget})`);
  over ||= bytes > budget;
}
// These are copied by themselves, so they must not need another file.
for (const file of ['coords.js', 'walk.js']) {
  if (!/\b(?:import|from)\b\s*["'({*\w]/.test(readFileSync(new URL(file, dist), 'utf8'))) continue;
  console.log(`${file}: must not import anything`);
  over = true;
}
if (over) process.exit(1);
