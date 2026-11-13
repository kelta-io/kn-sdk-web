import { forwardRef, lazy, memo, type ReactNode } from 'react';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  type ModuleComponent,
  type ModuleComponentProps,
  type RecordAction,
  type RecordActionProps,
  registerComponent,
} from './index.ts';

function PlanCard({ testId }: ModuleComponentProps): ReactNode {
  return <div data-testid={testId} />;
}

function ResendDialog({ close }: RecordActionProps): ReactNode {
  return <button type="button" onClick={close} />;
}

const resend: RecordAction = { key: 'acc-example.resend', labelKey: 'module.acc-example.resend', Dialog: ResendDialog };

describe('registerComponent', () => {
  it('registers a function component as a frozen block', () => {
    const registered = registerComponent('acc-example.plan-card', PlanCard);
    expect(registered).toEqual({ key: 'acc-example.plan-card', kind: 'block', value: PlanCard });
    expect(Object.isFrozen(registered)).toBe(true);
    expect(() => {
      (registered as { key: string }).key = 'other.key';
    }).toThrow(TypeError);
  });

  it.each([
    ['memo', memo(PlanCard)],
    [
      'forwardRef',
      forwardRef<HTMLDivElement, ModuleComponentProps>((props, ref) => <div ref={ref} data-testid={props.testId} />),
    ],
    ['lazy', lazy(async () => ({ default: PlanCard }))],
  ])('registers a %s component as a block', (_name, component) => {
    expect(registerComponent('acc-example.plan-card', component).kind).toBe('block');
  });

  it('registers a RecordAction as a frozen action', () => {
    const registered = registerComponent('acc-example.resend', resend);
    expect(registered).toEqual({ key: 'acc-example.resend', kind: 'action', value: resend });
    expect(Object.isFrozen(registered)).toBe(true);
  });

  it.each([
    ['a string', 'PlanCard'],
    ['null', null],
    ['a number', 1],
    ['a plain object', { render: PlanCard }],
    [
      'an element',
      <PlanCard key="x" testId="t" nodeId="n" storageKey="s" props={{}} slots={{}} on={{}} pending={false} />,
    ],
    ['an action without a Dialog', { key: 'acc-example.resend', labelKey: 'module.acc-example.resend' }],
    ['an action with a string visible', { ...resend, visible: 'yes' }],
  ])('rejects %s', (_name, value) => {
    expect(() => registerComponent('acc-example.resend', value as never)).toThrow(TypeError);
  });

  it("rejects a RecordAction whose own key is not the registration's", () => {
    expect(() => registerComponent('acc-example.other', resend)).toThrow(/is not acc-example.other/);
  });

  it('rejects an empty key', () => {
    expect(() => registerComponent('', PlanCard)).toThrow(TypeError);
  });

  it('types its result by kind', () => {
    expectTypeOf(registerComponent('a.b', PlanCard)).toEqualTypeOf<import('./index.ts').ModuleBlock>();
    expectTypeOf(registerComponent('acc-example.resend', resend)).toEqualTypeOf<import('./index.ts').ModuleAction>();
    expectTypeOf<ModuleComponent['kind']>().toEqualTypeOf<'block' | 'action'>();
  });
});
