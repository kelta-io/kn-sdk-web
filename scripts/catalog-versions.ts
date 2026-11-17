/**
 * K8 (spec p2/09 → Versions): each component's `version` against the catalog at the latest `v*`
 * SDK release tag (`latestTag`). A descriptor whose contract (`propsSchema`, `events`, `slots`, `placements`, `testIds`)
 * changed needs a higher version; a breaking change (a removed prop, event, slot, placement or
 * test-id part, a changed root test id, a newly required prop, a narrowed `type` or `enum`) needs
 * a higher major. A new descriptor starts at `1.0.0`.
 *
 *   pnpm run catalog:versions          # against the latest SDK release tag (fetched when missing)
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ComponentDescriptor } from '@kn/protocol';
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
    // A member of a prop that is itself new breaks nothing: no existing value holds that prop.
    const parent = path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : null;
    if (!oldRequired.has(path) && (parent === null || oldProps.has(parent))) {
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

/** The contract members (`propsSchema`, `events`, `slots`, `placements`, `testIds`) that differ. */
export function contractChanges(before: ComponentDescriptor, after: ComponentDescriptor): string[] {
  return CONTRACT.filter((member) => canonicalPretty(before[member]) !== canonicalPretty(after[member]));
}

/**
 * K8's verdict on one released descriptor and its successor (kn-protocol
 * `schemas/ui/component-compat-vectors.json` `k8`): `raise-version` when the contract changed and
 * `version` is not higher, `raise-major` when a breaking change has no higher major, else `ok`.
 */
export function k8Verdict(
  before: ComponentDescriptor,
  after: ComponentDescriptor,
): 'ok' | 'raise-version' | 'raise-major' {
  if (contractChanges(before, after).length === 0) {
    return 'ok';
  }
  if (compareVersions(after.version, before.version) <= 0) {
    return 'raise-version';
  }
  return breakingChanges(before, after).length > 0 && semver(after.version)[0] <= semver(before.version)[0]
    ? 'raise-major'
    : 'ok';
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
    const changed = contractChanges(before, entry);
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

function git(args: readonly string[], directory = root): string {
  return execFileSync('git', args, {
    cwd: directory,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60_000,
  });
}

/**
 * The latest SDK release tag: `sdk-web/v*` once the SDK is released from the monorepo
 * (spec ops/monorepo D9), before that the imported `kn-sdk-web/v*` tags; `v*` in the
 * standalone mirror (D13). Fetches the tags first when none is local (a shallow CI checkout);
 * a prefix the remote has no tag for is not an error.
 */
export function latestTag(directory = root): string | null {
  const prefixes = ['sdk-web/', 'kn-sdk-web/', ''];
  const list = (): string[] => {
    for (const prefix of prefixes) {
      const tags = git(['tag', '--list', `${prefix}v*`, '--sort=-v:refname'], directory)
        .split('\n')
        .filter((tag) => new RegExp(`^${prefix}v\\d+\\.\\d+\\.\\d+$`).test(tag));
      if (tags.length > 0) return tags;
    }
    return [];
  };
  let tags = list();
  if (tags.length === 0) {
    for (const prefix of prefixes) {
      try {
        git(['fetch', '--quiet', '--depth=1', 'origin', `+refs/tags/${prefix}v*:refs/tags/${prefix}v*`], directory);
      } catch {
        // No tag under this prefix on the remote.
      }
    }
    tags = list();
  }
  return tags[0] ?? null;
}

/** A package's catalog at `tag`; empty when the tag has none (catalogs start after v0.3.0). */
export function catalogAt(tag: string, path: string, directory = root): ComponentDescriptor[] {
  // Missing catalog at an existing old commit is legitimate; missing history/invalid JSON is
  // not proof of an empty baseline and must never silently bypass version checks.
  git(['cat-file', '-e', `${tag}^{commit}`], directory);
  if (!git(['ls-tree', '--name-only', tag, '--', path], directory).trim()) return [];
  const value: unknown = JSON.parse(git(['show', `${tag}:./${path}`], directory));
  if (!Array.isArray(value)) throw new Error(`Invalid historical catalog at ${tag}:${path}`);
  return value as ComponentDescriptor[];
}

/** Released entries retain K8's release baseline. Unreleased entries must begin1.0.0 and
 * obey the SAME comparator at every public first-parent transition and in the working tree. */
export function checkAgainstLatestTag(directory = root): { readonly tag: string | null; readonly problems: string[] } {
  const tag = latestTag(directory);
  const problems: string[] = [];
  for (const catalog of CATALOGS) {
    const current = JSON.parse(readFileSync(join(directory, catalog.path), 'utf8')) as ComponentDescriptor[];
    const released = tag === null ? [] : catalogAt(tag, catalog.path, directory);
    const releasedKeys = new Set(released.map((entry) => entry.key));
    problems.push(
      ...versionProblems(
        released,
        current.filter((entry) => releasedKeys.has(entry.key)),
      ),
    );
    const unreleased = new Set(current.filter((entry) => !releasedKeys.has(entry.key)).map((entry) => entry.key));
    if (!unreleased.size) continue;
    if (git(['rev-parse', '--is-shallow-repository'], directory).trim() === 'true') {
      git(['fetch', '--quiet', '--unshallow', 'origin'], directory);
      if (git(['rev-parse', '--is-shallow-repository'], directory).trim() !== 'false') {
        throw new Error('Complete catalog introduction history is required');
      }
    }
    const commits = git(['rev-list', '--first-parent', '--reverse', 'HEAD', '--', catalog.path], directory)
      .trim()
      .split('\n')
      .filter(Boolean);
    const previous = new Map<string, ComponentDescriptor>();
    for (const commit of commits) {
      for (const entry of catalogAt(commit, catalog.path, directory)) {
        if (!unreleased.has(entry.key)) continue;
        const before = previous.get(entry.key);
        problems.push(...versionProblems(before ? [before] : [], [entry]).map((problem) => `${commit}: ${problem}`));
        previous.set(entry.key, entry);
      }
    }
    for (const entry of current) {
      if (!unreleased.has(entry.key)) continue;
      const before = previous.get(entry.key);
      problems.push(...versionProblems(before ? [before] : [], [entry]));
    }
  }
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
