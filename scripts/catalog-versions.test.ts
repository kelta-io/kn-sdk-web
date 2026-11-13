/** K8 (spec p2/09 → Versions): component versions against the catalog at the latest `v*` tag. */
import { describe, expect, it } from 'vitest';
import { recordListDescriptor } from '../packages/blocks/src/descriptors/record-list.ts';
import type { ComponentDescriptor } from '../packages/sdk/src/protocol.ts';
import compat from '../packages/sdk/src/schemas/component-compat-vectors.json' with { type: 'json' };
import { buttonDescriptor as currentButton } from '../packages/ui/src/descriptors/button.ts';
import {
  breakingChanges,
  checkAgainstLatestTag,
  contractChanges,
  k8Verdict,
  versionProblems,
} from './catalog-versions.ts';

/** The fixture's released button: these cases fix its version, whatever the current one is. */
const buttonDescriptor: ComponentDescriptor = { ...currentButton, version: '1.0.0' };

function changed(
  base: ComponentDescriptor,
  version: string,
  edit: (copy: ComponentDescriptor) => void,
): ComponentDescriptor {
  const copy = structuredClone(base);
  copy.version = version;
  edit(copy);
  return copy;
}

const props = (descriptor: ComponentDescriptor): Record<string, Record<string, unknown>> =>
  descriptor.propsSchema.properties as Record<string, Record<string, unknown>>;

describe('component versions', () => {
  it('a new entry starts at 1.0.0', () => {
    expect(versionProblems([], [buttonDescriptor])).toEqual([]);
    expect(versionProblems([], [changed(buttonDescriptor, '1.1.0', () => {})])).toEqual([
      'kn.button: a new descriptor starts at 1.0.0, not 1.1.0',
    ]);
  });

  it('an unchanged contract keeps its version; a description is not contract', () => {
    const edited = changed(buttonDescriptor, '1.0.0', (copy) => {
      copy.description = 'Another sentence.';
    });
    expect(versionProblems([buttonDescriptor], [edited])).toEqual([]);
  });

  it('a changed contract without a bump fails', () => {
    const added = changed(buttonDescriptor, '1.0.0', (copy) => {
      props(copy).tooltip = { type: 'string' };
    });
    expect(versionProblems([buttonDescriptor], [added])).toEqual([
      'kn.button: propsSchema changed; raise version 1.0.0',
    ]);
    expect(versionProblems([buttonDescriptor], [{ ...added, version: '1.1.0' }])).toEqual([]);
  });

  it('a required member of a new prop is not a breaking change; of an existing prop it is', () => {
    const added = changed(buttonDescriptor, '1.1.0', (copy) => {
      props(copy).tooltip = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] };
    });
    expect(versionProblems([buttonDescriptor], [added])).toEqual([]);
    const released = changed(added, '1.1.0', (copy) => {
      delete props(copy).tooltip?.required;
    });
    expect(versionProblems([released], [changed(added, '1.2.0', () => {})])[0]).toContain(
      'prop tooltip.text newly required',
    );
  });

  it('a lower version fails', () => {
    const released = changed(buttonDescriptor, '2.0.0', () => {});
    expect(versionProblems([released], [buttonDescriptor])).toEqual([
      'kn.button: version 1.0.0 is lower than the released 2.0.0',
    ]);
  });

  it.each([
    [
      'a removed prop',
      (copy: ComponentDescriptor) => {
        delete props(copy).asChild;
      },
      'prop asChild removed',
    ],
    [
      'a removed nested prop',
      (copy: ComponentDescriptor) => {
        delete (props(copy).routes as { properties: Record<string, unknown> }).properties.edit;
      },
      'prop routes.edit removed',
    ],
    [
      'a removed event',
      (copy: ComponentDescriptor) => {
        copy.events = [];
      },
      'event click removed',
    ],
    [
      'a removed slot',
      (copy: ComponentDescriptor) => {
        copy.slots = [];
      },
      'slot children removed',
    ],
    [
      'a removed test-id part',
      (copy: ComponentDescriptor) => {
        copy.testIds.parts = copy.testIds.parts.filter((part) => part.id !== 'row-{index}');
      },
      'test-id part row-{index} removed',
    ],
    [
      'a newly required prop',
      (copy: ComponentDescriptor) => {
        copy.propsSchema.required = [...(copy.propsSchema.required ?? []), 'disabled'];
      },
      'prop disabled newly required',
    ],
    [
      'a narrowed enum',
      (copy: ComponentDescriptor) => {
        props(copy).variant = { ...props(copy).variant, enum: ['primary', 'secondary'] };
      },
      "prop variant's enum narrowed",
    ],
    [
      'a narrowed type',
      (copy: ComponentDescriptor) => {
        props(copy).disabled = { ...props(copy).disabled, type: 'null' };
      },
      "prop disabled's type narrowed",
    ],
  ])('%s needs a higher major', (_, edit, reason) => {
    const descriptor = reason.includes('routes') || reason.includes('row-') ? recordListDescriptor : buttonDescriptor;
    const base = changed(descriptor, '1.0.0', () => {});
    const minor = changed(base, '1.1.0', edit);
    const problems = versionProblems([base], [minor]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(reason);
    expect(problems[0]).toContain('needs a higher major than 1.0.0');
    expect(versionProblems([base], [{ ...minor, version: '2.0.0' }])).toEqual([]);
  });

  it('the committed catalogs agree with the latest release', { timeout: 120_000 }, () => {
    const { problems } = checkAgainstLatestTag();
    expect(problems).toEqual([]);
  });
});

// kn-protocol's compat vectors (kn-dev spec p4/08 C17), shared with kn-core's module upgrade plan.
describe("kn-protocol's component compat vectors", () => {
  it.each(compat.vectors.map((vector) => [vector.name, vector] as const))('%s', (_name, vector) => {
    const before = vector.before as unknown as ComponentDescriptor;
    const after = vector.after as unknown as ComponentDescriptor;
    expect(contractChanges(before, after)).toEqual(vector.verdict.changed);
    expect(breakingChanges(before, after)).toEqual(vector.verdict.breaking);
    expect(k8Verdict(before, after)).toBe(vector.verdict.k8);
    expect(versionProblems([before], [after]).length === 0).toBe(vector.verdict.k8 === 'ok');
  });
});
