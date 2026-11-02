/**
 * The descriptor test suite of one package (spec p2/09 §6 → Internal: K1–K4, K6), run by
 * `packages/{ui,blocks}/src/descriptors/descriptors.test.ts` with the package's own globs.
 */
import { act, cleanup, render } from '@testing-library/react';
import type { ComponentType } from 'react';
import { describe, expect, it } from 'vitest';
import { HarnessProviders } from '../harness/providers.tsx';
import type { ComponentDescriptor } from '../packages/sdk/src/protocol.ts';
import {
  componentExports,
  componentValidator,
  handWrittenA11y,
  kebab,
  propsAgreement,
  storyComponents,
} from './descriptor-checks.ts';

export interface DescriptorSuiteOptions {
  readonly module: '@kn/ui' | '@kn/blocks';
  /** `packages/<name>/src/index.ts`, absolute. */
  readonly entry: string;
  readonly runtime: Readonly<Record<string, unknown>>;
  readonly descriptors: readonly ComponentDescriptor[];
  /** The package's story modules and their sources, by path. */
  readonly stories: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly storySources: Readonly<Record<string, string>>;
  /** Sources whose test-id literals a story may pass (the package's story providers). */
  readonly providerSources?: readonly string[];
  readonly codeOnly?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

function partPattern(id: string): RegExp {
  const literal = (text: string): string => text.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
  return new RegExp(
    `^${id
      .split(/\{[a-zA-Z]+\}/)
      .map(literal)
      .join('.+')}$`,
  );
}

/** Test ids a source passes literally: quoted strings, and template literals by their prefix. */
function literalIds(source: string): { readonly exact: Set<string>; readonly prefixes: string[] } {
  const exact = new Set([...source.matchAll(/["'`]([a-z][a-z0-9-]*)["'`]/g)].map((match) => match[1] ?? ''));
  const prefixes = [
    ...[...source.matchAll(/`([a-z][a-z0-9-]*-)\$\{/g)].map((match) => match[1] ?? ''),
    ...[...exact].filter((id) => id.endsWith('-')),
  ];
  return { exact, prefixes };
}

async function settle(): Promise<void> {
  for (let round = 0; round < 8; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
  }
}

export function describeDescriptors(options: DescriptorSuiteOptions): void {
  const { module, descriptors } = options;
  const byKey = new Map(descriptors.map((descriptor) => [descriptor.key, descriptor]));

  describe(`${module} descriptors`, () => {
    it('every exported component has one descriptor', () => {
      // K1
      const exported = componentExports(options.runtime);
      const named = descriptors.map((descriptor) => descriptor.codeExport?.name ?? '').sort();
      expect({
        withoutDescriptor: exported.filter((name) => !named.includes(name)),
        notExported: named.filter((name) => !exported.includes(name)),
      }).toEqual({ withoutDescriptor: [], notExported: [] });
      expect(named).toEqual(exported);
      for (const descriptor of descriptors) {
        expect(descriptor.codeExport?.module, descriptor.key).toBe(module);
      }
    });

    it('descriptors validate against component.v1', () => {
      // K2
      const validate = componentValidator();
      for (const descriptor of descriptors) {
        expect(validate(descriptor), descriptor.key).toEqual([]);
      }
    });

    it('keys follow export names', () => {
      // K2
      const keys = descriptors.map((descriptor) => descriptor.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const descriptor of descriptors) {
        expect(descriptor.key).toBe(`kn.${kebab(descriptor.codeExport?.name ?? '')}`);
        expect(descriptor.events.map((event) => event.name)).toEqual(
          descriptor.events.map((event) => event.name).sort(),
        );
        expect(descriptor.slots.map((slot) => slot.name)).toEqual(descriptor.slots.map((slot) => slot.name).sort());
        const parts = descriptor.testIds.parts.map((part) => part.id);
        expect(parts).toEqual([...parts].sort());
      }
    });

    it('props agree with the TypeScript props', { timeout: 120_000 }, () => {
      // K3
      expect(propsAgreement({ entry: options.entry, descriptors, codeOnly: options.codeOnly ?? {} })).toEqual([]);
    });

    it('stories read a11y from the descriptor', () => {
      // K6: every story file names its components; none carries its own keyboard or ARIA notes
      const listed = new Set<string>();
      for (const [path, story] of Object.entries(options.stories)) {
        const components = storyComponents(story);
        expect(components, `${path}: meta.components`).not.toBeNull();
        for (const key of components ?? []) {
          expect(byKey.has(key), `${path} names ${key}`).toBe(true);
          listed.add(key);
        }
        expect(handWrittenA11y(options.storySources[path] ?? ''), path).toEqual([]);
      }
      expect(
        [...byKey.keys()].filter((key) => !listed.has(key)),
        'descriptors without a story',
      ).toEqual([]);
    });

    describe('default test ids match testIds', () => {
      // K4: blocks render without a testId prop; every id a story renders is the root, a part, or
      // one the story (or its providers) passes
      const providers = (options.providerSources ?? []).map(literalIds);
      for (const [path, story] of Object.entries(options.stories)) {
        const keys = storyComponents(story) ?? [];
        if (keys.length === 0) {
          continue;
        }
        it(path, { timeout: 60_000 }, async () => {
          const listed = keys.flatMap((key) => {
            const descriptor = byKey.get(key);
            return descriptor === undefined ? [] : [descriptor];
          });
          const patterns = listed.flatMap((descriptor) => [
            ...(descriptor.testIds.root === null ? [] : [new RegExp(`^${descriptor.testIds.root}$`)]),
            ...descriptor.testIds.parts.map((part) => partPattern(part.id)),
          ]);
          const literals = [literalIds(options.storySources[path] ?? ''), ...providers];
          const passed = (id: string): boolean =>
            literals.some(({ exact, prefixes }) => exact.has(id) || prefixes.some((prefix) => id.startsWith(prefix)));
          const seen = new Set<string>();
          for (const [name, value] of Object.entries(story)) {
            if (name === 'default' || typeof value !== 'function') {
              continue;
            }
            const Story = value as ComponentType;
            render(
              <HarnessProviders>
                <Story />
              </HarnessProviders>,
            );
            await settle();
            for (const element of document.body.querySelectorAll('[data-testid]')) {
              const id = element.getAttribute('data-testid') ?? '';
              seen.add(id);
              expect(
                patterns.some((pattern) => pattern.test(id)) || passed(id),
                `${path} › ${name}: data-testid "${id}" is no root or part of ${keys.join(', ')}`,
              ).toBe(true);
            }
            cleanup();
          }
          for (const descriptor of listed) {
            if (descriptor.testIds.root !== null) {
              expect(seen.has(descriptor.testIds.root), `${descriptor.key} renders its root`).toBe(true);
            }
          }
        });
      }
    });
  });
}
