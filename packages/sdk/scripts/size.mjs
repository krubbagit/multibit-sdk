// Fails the build when a browser entry, with every chunk it loads, outgrows its budget (gzip bytes).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const budgets = { 'index.js': 25_040, 'rules.js': 8_150, 'multibit.global.js': 22_490, 'coords.js': 450 };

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
// It is copied by itself, so it must not need another file.
if (/\b(?:import|from)\b\s*["'({*\w]/.test(readFileSync(new URL('coords.js', dist), 'utf8'))) {
  console.log('coords.js: must not import anything');
  over = true;
}
if (over) process.exit(1);
