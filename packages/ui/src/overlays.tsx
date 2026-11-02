import { DropdownMenu, Popover as RadixPopover, Tabs as RadixTabs, Tooltip as RadixTooltip } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from './cn.ts';
import { Icon } from './Icon.tsx';

const floating = 'z-50 rounded-md border border-border bg-surface p-1 text-fg shadow-lg';

export interface PopoverProps {
  /** The element that opens it (a `Button`). */
  readonly trigger: ReactNode;
  readonly children: ReactNode;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly testId?: string | undefined;
  readonly className?: string;
}

/**
 * Non-modal floating content (Radix Popover). Keyboard: the trigger toggles it; Escape closes
 * and returns focus. ARIA: the trigger has `aria-expanded` and `aria-controls`; the content is
 * a `dialog`.
 */
export function Popover({ trigger, children, open, onOpenChange, testId, className }: PopoverProps): ReactNode {
  return (
    <RadixPopover.Root
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
    >
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content data-testid={testId} sideOffset={4} className={cn(floating, 'p-3', className)}>
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}

export interface MenuItem {
  readonly key: string;
  readonly label: string;
  readonly onSelect: () => void;
  readonly icon?: string;
  readonly testId?: string | undefined;
  readonly tone?: 'danger';
  readonly disabled?: boolean;
}

export interface MenuProps {
  /** The button that opens it; give an icon-only trigger an `aria-label`. */
  readonly trigger: ReactNode;
  readonly items: readonly MenuItem[];
  /** Extra content after the items (a radio group, a label). */
  readonly children?: ReactNode;
  readonly align?: 'start' | 'end';
  readonly testId?: string | undefined;
}

/**
 * An action menu (Radix DropdownMenu, the WAI-ARIA menu button pattern). Keyboard: Enter, Space
 * or Down opens it on the first item; arrows move; Enter chooses; Escape closes and returns
 * focus; typing jumps. ARIA: `aria-haspopup="menu"` trigger, `role="menu"`, `role="menuitem"`.
 */
export function Menu({ trigger, items, children, align = 'end', testId }: MenuProps): ReactNode {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content data-testid={testId} align={align} sideOffset={4} className={cn(floating, 'min-w-44')}>
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.key}
              data-testid={item.testId}
              {...(item.disabled === undefined ? {} : { disabled: item.disabled })}
              onSelect={item.onSelect}
              className={cn(
                'flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent',
                item.tone === 'danger' ? 'text-danger' : null,
              )}
            >
              {item.icon === undefined ? null : <Icon name={item.icon} />}
              {item.label}
            </DropdownMenu.Item>
          ))}
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export const MenuSeparator = (): ReactNode => <DropdownMenu.Separator className="my-1 h-px bg-border" />;
export const MenuLabel = ({ children }: { readonly children: ReactNode }): ReactNode => (
  <DropdownMenu.Label className="px-2 py-1.5 text-muted-fg text-xs">{children}</DropdownMenu.Label>
);

export interface MenuRadioGroupProps {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly options: readonly { readonly value: string; readonly label: string; readonly testId?: string }[];
}

/** A choice inside a `Menu` (`role="menuitemradio"`, `aria-checked`). */
export function MenuRadioGroup({ value, onValueChange, options }: MenuRadioGroupProps): ReactNode {
  return (
    <DropdownMenu.RadioGroup value={value} onValueChange={onValueChange}>
      {options.map((option) => (
        <DropdownMenu.RadioItem
          key={option.value}
          value={option.value}
          data-testid={option.testId}
          className="flex cursor-default select-none items-center gap-2 rounded-sm py-1.5 pr-2 pl-7 text-sm outline-none data-[highlighted]:bg-accent"
        >
          <DropdownMenu.ItemIndicator className="absolute left-2 inline-flex">
            <Icon name="check" />
          </DropdownMenu.ItemIndicator>
          {option.label}
        </DropdownMenu.RadioItem>
      ))}
    </DropdownMenu.RadioGroup>
  );
}

export interface TabsProps {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly tabs: readonly { readonly value: string; readonly label: string; readonly testId?: string }[];
  readonly label: string;
  readonly testId?: string | undefined;
  readonly children?: ReactNode;
}

/**
 * Tabs (Radix Tabs). Keyboard: Left and Right move between tabs and select them; Home and End
 * jump. ARIA: `tablist` (labelled), `tab` with `aria-selected`, `tabpanel`.
 */
export function Tabs({ value, onValueChange, tabs, label, testId, children }: TabsProps): ReactNode {
  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange} data-testid={testId}>
      <RadixTabs.List
        aria-label={label}
        className="inline-flex max-w-full gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-1"
      >
        {tabs.map((tab) => (
          <RadixTabs.Trigger
            key={tab.value}
            value={tab.value}
            data-testid={tab.testId}
            className="whitespace-nowrap rounded-md px-3 py-1 font-medium text-muted-fg text-sm transition-colors hover:text-fg data-[state=active]:bg-surface data-[state=active]:text-fg data-[state=active]:shadow-xs"
          >
            {tab.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {children}
    </RadixTabs.Root>
  );
}

export const TabsPanel = ({ value, children }: { readonly value: string; readonly children: ReactNode }): ReactNode => (
  <RadixTabs.Content value={value} className="mt-2">
    {children}
  </RadixTabs.Content>
);

export interface TooltipProps {
  readonly content: string;
  readonly children: ReactNode;
}

/**
 * A short hint on hover and focus (Radix Tooltip). Never the only label of a control. Keyboard:
 * shown while the trigger has focus; Escape hides it. ARIA: `role="tooltip"`, tied by
 * `aria-describedby`.
 */
export function Tooltip({ content, children }: TooltipProps): ReactNode {
  return (
    <RadixTooltip.Provider delayDuration={300}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content sideOffset={4} className="z-50 rounded-md bg-fg px-2 py-1 text-bg text-xs">
            {content}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}
