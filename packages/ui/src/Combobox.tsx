import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { cn } from './cn.ts';
import { useT } from './i18n.tsx';

export interface ComboboxOption {
  readonly value: string;
  readonly label: string;
}

export interface ComboboxProps {
  readonly id?: string;
  readonly testId?: string | undefined;
  /** The selected value, or null. */
  readonly value: string | null;
  /** The selected value's label, shown while the list is closed. */
  readonly selectedLabel?: string | null;
  readonly onChange: (value: string | null, option?: ComboboxOption) => void;
  /** Options for a query; aborted when the query changes. */
  readonly search: (query: string, signal: AbortSignal) => Promise<readonly ComboboxOption[]>;
  readonly onBlur?: () => void;
  readonly debounceMs?: number;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly className?: string;
  readonly 'aria-label'?: string;
  readonly 'aria-describedby'?: string;
  readonly 'aria-invalid'?: boolean | 'true' | 'false';
  readonly 'aria-required'?: boolean | 'true' | 'false';
}

/**
 * A searchable single-choice list (WAI-ARIA 1.2 combobox with a listbox popup), for reference
 * fields. No portal and no style injection. Keyboard: typing searches (debounced); Down and Up
 * move through the options; Enter chooses; Escape closes and restores the choice; Tab leaves.
 * ARIA: `role="combobox"` on the input with `aria-expanded`, `aria-controls` and
 * `aria-activedescendant`; `role="listbox"` with `role="option"` and `aria-selected`.
 */
export function Combobox({
  id,
  testId,
  value,
  selectedLabel,
  onChange,
  search,
  onBlur,
  debounceMs = 300,
  disabled,
  placeholder,
  className,
  ...aria
}: ComboboxProps): ReactNode {
  const t = useT();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listId = `${inputId}-listbox`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [options, setOptions] = useState<readonly ComboboxOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const searchRef = useRef(search);
  searchRef.current = search;

  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(
      () => {
        searchRef
          .current(query ?? '', controller.signal)
          .then((found) => {
            if (!controller.signal.aborted) {
              setOptions(found);
              setActive(found.length > 0 ? 0 : -1);
              setLoading(false);
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) {
              setOptions([]);
              setLoading(false);
            }
          });
      },
      query === null ? 0 : debounceMs,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, debounceMs]);

  function close(): void {
    setOpen(false);
    setQuery(null);
    setActive(-1);
  }

  function choose(option: ComboboxOption): void {
    onChange(option.value, option);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!open) {
          setOpen(true);
        } else {
          setActive((index) => Math.min(options.length - 1, index + 1));
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive((index) => Math.max(0, index - 1));
        break;
      case 'Enter': {
        const option = options[active];
        if (open && option !== undefined) {
          event.preventDefault();
          choose(option);
        }
        break;
      }
      case 'Escape':
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
        break;
      default:
        break;
    }
  }

  const shown = query ?? selectedLabel ?? '';
  const activeOption = options[active];
  return (
    <div className={cn('relative', className)}>
      <input
        id={inputId}
        data-testid={testId}
        role="combobox"
        type="text"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        {...(open && activeOption !== undefined ? { 'aria-activedescendant': `${listId}-${active}` } : {})}
        {...aria}
        disabled={disabled}
        placeholder={placeholder}
        value={shown}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          if (event.target.value === '') {
            onChange(null);
          }
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          close();
          onBlur?.();
        }}
        className="h-[var(--kn-control-height)] w-full rounded-md border border-input-border bg-surface px-2.5 text-fg text-sm aria-invalid:border-danger"
      />
      <div
        hidden={!open}
        className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-bg p-1 text-fg shadow-md"
      >
        {/* The state text sits beside the listbox: a listbox holds options only. */}
        {options.length === 0 ? (
          <p role="status" className="m-0 px-2 py-1.5 text-muted-fg text-sm">
            {loading ? t('ui.combobox.loading') : t('ui.combobox.noResults')}
          </p>
        ) : null}
        {/* Named like the input: by its aria-label, else by the label with id `<id>-label` (Field gives it). */}
        <div
          id={listId}
          role="listbox"
          {...(aria['aria-label'] === undefined
            ? { 'aria-labelledby': `${inputId}-label` }
            : { 'aria-label': aria['aria-label'] })}
        >
          {options.map((option, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard works on the input (aria-activedescendant), as the combobox pattern says
            <div
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              tabIndex={-1}
              aria-selected={option.value === value}
              className={cn(
                'cursor-default rounded-sm px-2 py-1.5 text-sm',
                index === active ? 'bg-accent' : null,
                option.value === value ? 'font-medium' : null,
              )}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
              onMouseEnter={() => setActive(index)}
            >
              {option.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
