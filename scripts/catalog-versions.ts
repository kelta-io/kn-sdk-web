/**
 * K8 (spec p2/09 → Versions): each component's `version` against the catalog at the latest `v*`
 * tag. A descriptor whose contract (`propsSchema`, `events`, `slots`, `placements`, `testIds`)
 * changed needs a higher version; a breaking change (a removed prop, event, slot, placement or
 * test-id part, a changed root test id, a newly required prop, a narrowed `type` or `enum`) needs
 * a higher major. A new descriptor starts at `1.0.0`.
 *
 *   pnpm run catalog:versions          # against the latest v* tag (fetched when missing)
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ComponentDescriptor } from '../packages/sdk/src/protocol.ts';
import { CATALOGS, canonicalPretty } from './catalog.ts';

type Json = Record<string, unknown>;

const CONTRACT = ['propsSchema', 'events', 'slots', 'placements', 'testIds'] as const;

function semver(version: string): [number, number, number] {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
  return [major, minor, patch];
}

function compareVersions(a: string, b: string): number {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i += 1) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

function isObject(value: unknown): value is Json {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Every prop of a props-dialect schema by dotted path (`routes.list`, `filters[].field`). */
function propsByPath(schema: unknown, path = '', out = new Map<string, Json>()): Map<string, Json> {
  if (!isObject(schema)) {
    return out;
  }
  if (isObject(schema.properties)) {
    for (const [name, prop] of Object.entries(schema.properties)) {
      const here = path === '' ? name : `${path}.${name}`;
      if (isObject(prop)) {
        out.set(here, prop);
        propsByPath(prop, here, out);
      }
    }
  }
  if (isObject(schema.items)) {
    out.set(`${path}[]`, schema.items);
    propsByPath(schema.items, `${path}[]`, out);
  }
  if (isObject(schema.additionalProperties)) {
    out.set(`${path}{}`, schema.additionalProperties);
    propsByPath(schema.additionalProperties, `${path}{}`, out);
  }
  return out;
}

function requiredByPath(schema: unknown): Set<string> {
  const required = new Set<string>();
  const add = (node: unknown, path: string): void => {
    if (isObject(node) && Array.isArray(node.required)) {
      for (const name of node.required) {
        required.add(path === '' ? String(name) : `${path}.${String(name)}`);
      }
    }
  };
  add(schema, '');
  for (const [path, prop] of propsByPath(schema)) {
    add(prop, path);
  }
  return required;
}

function typesOf(prop: Json): Set<string> | null {
  if (prop.type === undefined) {
    return null;
  }
  return new Set(Array.isArray(prop.type) ? prop.type.map(String) : [String(prop.type)]);
}

function names(list: unknown, key: string): Set<string> {
  return new Set(Array.isArray(list) ? list.filter(isObject).map((item) => String(item[key])) : []);
}

/** The breaking changes from `before` to `after`, each a sentence. */
export function breakingChanges(before: ComponentDescriptor, after: ComponentDescriptor): string[] {
  const found: string[] = [];
  const oldProps = propsByPath(before.propsSchema);
  const newProps = propsByPath(after.propsSchema);
  for (const [path, prop] of oldProps) {
    const next = newProps.get(path);
    if (next === undefined) {
      found.push(`prop ${path} removed`);
      continue;
    }
    const [oldTypes, newTypes] = [typesOf(prop), typesOf(next)];
    if (newTypes !== null && (oldTypes === null || [...oldTypes].some((type) => !newTypes.has(type)))) {
      found.push(`prop ${path}'s type narrowed`);
    }
    if (Array.isArray(next.enum)) {
      const allowed = new Set(next.enum.map((value) => JSON.stringify(value)));
      const was = Array.isArray(prop.enum) ? prop.enum.map((value) => JSON.stringify(value)) : null;
      if (was === null || was.some((value) => !allowed.has(value))) {
        found.push(`prop ${path}'s enum narrowed`);
      }
    }
  }
  const oldRequired = requiredByPath(before.propsSchema);
  for (const path of requiredByPath(after.propsSchema)) {
    if (!oldRequired.has(path)) {
      found.push(`prop ${path} newly required`);
    }
  }
  const removed = (what: string, a: Set<string>, b: Set<string>): void => {
    for (const name of a) {
      if (!b.has(name)) {
        found.push(`${what} ${name} removed`);
      }
    }
  };
  removed('event', names(before.events, 'name'), names(after.events, 'name'));
  removed('slot', names(before.slots, 'name'), names(after.slots, 'name'));
  removed('test-id part', names(before.testIds.parts, 'id'), names(after.testIds.parts, 'id'));
  removed('placement', new Set(before.placements), new Set(after.placements));
  if (before.testIds.root !== after.testIds.root) {
    found.push(`root test id changed from ${String(before.testIds.root)} to ${String(after.testIds.root)}`);
  }
  return found;
}

/** What is wrong with the versions of `current` against the released `baseline`. */
export function versionProblems(
  baseline: readonly ComponentDescriptor[],
  current: readonly ComponentDescriptor[],
): string[] {
  const released = new Map(baseline.map((entry) => [entry.key, entry]));
  const problems: string[] = [];
  for (const entry of current) {
    const before = released.get(entry.key);
    if (before === undefined) {
      if (entry.version !== '1.0.0') {
        problems.push(`${entry.key}: a new descriptor starts at 1.0.0, not ${entry.version}`);
      }
      continue;
    }
    const order = compareVersions(entry.version, before.version);
    if (order < 0) {
      problems.push(`${entry.key}: version ${entry.version} is lower than the released ${before.version}`);
      continue;
    }
    const changed = CONTRACT.filter((member) => canonicalPretty(before[member]) !== canonicalPretty(entry[member]));
    if (changed.length === 0) {
      continue;
    }
    if (order === 0) {
      problems.push(`${entry.key}: ${changed.join(', ')} changed; raise version ${entry.version}`);
      continue;
    }
    const breaking = breakingChanges(before, entry);
    if (breaking.length > 0 && semver(entry.version)[0] <= semver(before.version)[0]) {
      problems.push(
        `${entry.key}: ${breaking.join('; ')}: a breaking change needs a higher major than ${before.version}`,
      );
    }
  }
  return problems;
}

const root = `${join(import.meta.dirname, '..')}/`;

function git(args: readonly string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 });
}

/** The latest `v*` tag, fetching the tags first when none is local (a shallow CI checkout). */
export function latestTag(): string | null {
  const list = (): string[] =>
    git(['tag', '--list', 'v*', '--sort=-v:refname'])
      .split('\n')
      .filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
  let tags = list();
  if (tags.length === 0) {
    git(['fetch', '--quiet', '--depth=1', 'origin', '+refs/tags/v*:refs/tags/v*']);
    tags = list();
  }
  return tags[0] ?? null;
}

/** A package's catalog at `tag`; empty when the tag has none (catalogs start after v0.3.0). */
export function catalogAt(tag: string, path: string): ComponentDescriptor[] {
  try {
    return JSON.parse(git(['show', `${tag}:${path}`])) as ComponentDescriptor[];
  } catch {
    return [];
  }
}

/** Every package's problems against the latest tag. */
export function checkAgainstLatestTag(): { readonly tag: string | null; readonly problems: string[] } {
  const tag = latestTag();
  const problems = CATALOGS.flatMap((catalog) => {
    const current = JSON.parse(readFileSync(`${root}${catalog.path}`, 'utf8')) as ComponentDescriptor[];
    return versionProblems(tag === null ? [] : catalogAt(tag, catalog.path), current);
  });
  return { tag, problems };
}

if (process.argv[1] === import.meta.filename) {
  const { tag, problems } = checkAgainstLatestTag();
  for (const problem of problems) {
    console.error(problem);
  }
  if (problems.length > 0) {
    process.exitCode = 1;
  } else {
    console.log(`component versions agree with ${tag ?? 'no release'}`);
  }
}
