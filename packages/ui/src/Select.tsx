import { Select as RadixSelect } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from './cn.ts';
import { Icon } from './Icon.tsx';
import { useT } from './i18n.tsx';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface SelectProps {
  readonly options: readonly SelectOption[];
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly id?: string;
  readonly 'aria-label'?: string;
  readonly 'aria-describedby'?: string;
  readonly testId?: string | undefined;
  readonly className?: string;
}

/**
 * A styled listbox (Radix Select). Phase 1 pages use `NativeSelect`; this one is in the catalog
 * for later pages, and its injected style is on the Trusted Types list. Keyboard: Space, Enter
 * and the arrows open it; arrows move; Enter selects; Escape closes; typing jumps. ARIA:
 * `combobox` trigger, `listbox` with `option`s.
 */
export function Select({
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  disabled,
  id,
  testId,
  className,
  ...aria
}: SelectProps): ReactNode {
  const t = useT();
  return (
    <RadixSelect.Root
      {...(value === undefined ? {} : { value })}
      {...(defaultValue === undefined ? {} : { defaultValue })}
      {...(onValueChange === undefined ? {} : { onValueChange })}
      {...(disabled === undefined ? {} : { disabled })}
    >
      <RadixSelect.Trigger
        id={id}
        data-testid={testId}
        className={cn(
          'inline-flex h-[var(--kn-control-height)] w-full items-center justify-between gap-2 rounded-md border border-input-border bg-surface px-2.5 text-fg text-sm disabled:opacity-50',
          className,
        )}
        {...aria}
      >
        <RadixSelect.Value placeholder={placeholder ?? t('ui.select.placeholder')} />
        <RadixSelect.Icon>
          <Icon name="chevron-down" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-72 min-w-[8rem] overflow-hidden rounded-md border border-border bg-bg text-fg shadow-md"
        >
          <RadixSelect.Viewport className="p-1">
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                {...(option.disabled === undefined ? {} : { disabled: option.disabled })}
                className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pr-2 pl-7 text-sm outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent"
              >
                <RadixSelect.ItemIndicator className="absolute left-2 inline-flex items-center">
                  <Icon name="check" />
                </RadixSelect.ItemIndicator>
                <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
