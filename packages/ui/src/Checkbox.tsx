import { Checkbox as RadixCheckbox, Switch as RadixSwitch } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from './cn.ts';
import { Icon } from './Icon.tsx';

export interface CheckboxProps extends ComponentPropsWithRef<typeof RadixCheckbox.Root> {
  readonly testId?: string | undefined;
}

/**
 * A checkbox (Radix Checkbox). Keyboard: Space toggles. ARIA: `role="checkbox"` with
 * `aria-checked`; label it with `Label htmlFor` or `aria-label`.
 */
export function Checkbox({ className, testId, ...rest }: CheckboxProps): ReactNode {
  return (
    <RadixCheckbox.Root
      data-testid={testId}
      className={cn(
        'peer inline-flex size-5 shrink-0 items-center justify-center rounded-sm border border-input-border bg-bg text-primary-fg disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        className,
      )}
      {...rest}
    >
      <RadixCheckbox.Indicator>
        <Icon name="check" className="size-3.5" />
      </RadixCheckbox.Indicator>
    </RadixCheckbox.Root>
  );
}

export interface SwitchProps extends ComponentPropsWithRef<typeof RadixSwitch.Root> {
  readonly testId?: string | undefined;
}

/**
 * An on/off switch (Radix Switch). Keyboard: Space and Enter toggle. ARIA: `role="switch"` with
 * `aria-checked`.
 */
export function Switch({ className, testId, ...rest }: SwitchProps): ReactNode {
  return (
    <RadixSwitch.Root
      data-testid={testId}
      className={cn(
        'peer inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-input-border bg-muted transition-colors disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        className,
      )}
      {...rest}
    >
      <RadixSwitch.Thumb className="block size-4 translate-x-1 rounded-full bg-fg transition-transform data-[state=checked]:translate-x-6 data-[state=checked]:bg-primary-fg" />
    </RadixSwitch.Root>
  );
}
