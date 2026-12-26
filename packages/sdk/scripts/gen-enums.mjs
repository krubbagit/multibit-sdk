// Generates src/domain/enums.generated.ts from the C# enums of a WorkshopAPI checkout beside this repo,
// so the integers the rules compare against cannot drift from the server's.
//
// Every C# member must carry an explicit value: this parser does not know C#'s counting rules, and
// stopping is better than writing a wrong number.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const GEN_ENUMS_COMMAND = 'npm run gen:enums';
export const GENERATED_REL = 'src/domain/enums.generated.ts';

const ENUMS_CS = 'src/Models/ClientModels/Enums.cs';
const PROCESS_CS = 'src/Models/ClientModels/GameState/ClientProcess.cs';

/** Output order is the order of this list. Paths are relative to the WorkshopAPI repo root. */
export const ENUM_SOURCES = [
  { name: 'EntityStatus', file: ENUMS_CS },
  { name: 'ProcessType', file: PROCESS_CS },
  { name: 'WorkflowType', file: ENUMS_CS },
  { name: 'SpecType', file: ENUMS_CS },
  { name: 'WhichInventory', file: ENUMS_CS },
  { name: 'ResourceType', file: ENUMS_CS },
  { name: 'SysTriggerType', file: ENUMS_CS },
  { name: 'UiElementType', file: ENUMS_CS },
  { name: 'UiLocationType', file: ENUMS_CS },
];

function stripComments(source) {
  return source
    .replace(/^﻿/, '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ');
}

/** Parse `enum <name> { A = 1, B = 2 }` out of C# source. Returns [{ name, value }] in source order. */
export function parseCSharpEnum(source, enumName) {
  const text = stripComments(source);
  const header = new RegExp(`\\benum\\s+${enumName}\\b\\s*(?::\\s*[A-Za-z]+\\s*)?\\{`);
  const match = header.exec(text);
  if (!match) throw new Error(`enum ${enumName} not found in the C# source`);
  const bodyStart = match.index + match[0].length;
  const bodyEnd = text.indexOf('}', bodyStart);
  if (bodyEnd < 0) throw new Error(`enum ${enumName} has no closing brace`);
  const body = text.slice(bodyStart, bodyEnd);

  const members = [];
  for (const raw of body.split(',')) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(-?\d+)$/.exec(part);
    if (!m) {
      const nameOnly = /^([A-Za-z_][A-Za-z0-9_]*)$/.exec(part);
      if (nameOnly) {
        throw new Error(`${enumName}.${nameOnly[1]} has no explicit value; give every member an explicit integer`);
      }
      throw new Error(`${enumName}: cannot parse member "${part}" (explicit integer values only)`);
    }
    members.push({ name: m[1], value: Number(m[2]) });
  }
  if (members.length === 0) throw new Error(`enum ${enumName} has no members`);
  return members;
}

const HEADER = [
  '/**',
  ' * GENERATED from WorkshopAPI src/Models/ClientModels/Enums.cs (and ProcessType in',
  ' * GameState/ClientProcess.cs) - do not edit by hand.',
  ` * Regenerate: ${GEN_ENUMS_COMMAND} (in packages/sdk), then commit this file.`,
  ' */',
  '',
].join('\n');

/** @param {{ name: string, members: { name: string, value: number }[] }[]} enums */
export function renderEnums(enums) {
  const blocks = enums.map(({ name, members }) => {
    const body = members.map(m => `${m.name}: ${m.value}`).join(', ');
    return [
      `export const ${name} = { ${body} } as const;`,
      `export type ${name} = (typeof ${name})[keyof typeof ${name}];`,
      '',
    ].join('\n');
  });
  return `${HEADER}\n${blocks.join('\n')}`;
}

export function generateFromWorkshopApi(workshopRoot) {
  const cache = new Map();
  const read = file => {
    if (!cache.has(file)) cache.set(file, readFileSync(path.join(workshopRoot, file), 'utf8'));
    return cache.get(file);
  };
  return renderEnums(
    ENUM_SOURCES.map(({ name, file }) => ({ name, members: parseCSharpEnum(read(file), name) })),
  );
}

function main() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const workshopRoot = process.env.WORKSHOP_API_DIR ?? path.resolve(root, '../../../WorkshopAPI');
  if (!existsSync(path.join(workshopRoot, ENUMS_CS))) {
    console.error(`WorkshopAPI not found at ${workshopRoot}; cannot generate enums.`);
    process.exit(1);
  }
  const out = generateFromWorkshopApi(workshopRoot);
  const target = path.join(root, GENERATED_REL);
  if (process.argv.includes('--check')) {
    const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
    if (current !== out) {
      console.error(`${GENERATED_REL} is stale. Fix: ${GEN_ENUMS_COMMAND} (then commit it)`);
      process.exit(1);
    }
    console.log(`${GENERATED_REL} is up to date.`);
    return;
  }
  writeFileSync(target, out);
  console.log(`Wrote ${GENERATED_REL}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
