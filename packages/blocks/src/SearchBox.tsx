import { Icon, Input } from '@kn/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';

export interface SearchBoxProps {
  /** Called with the trimmed text once typing pauses. */
  readonly onSearch: (text: string) => void;
  /** The accessible name. */
  readonly label: string;
  readonly placeholder?: string | undefined;
  readonly initialValue?: string | undefined;
  readonly debounceMs?: number | undefined;
  readonly testId?: string | undefined;
}

/**
 * A search input that reports its text after a pause (300 ms; spec p1/11 → Record list).
 * Keyboard: a native `type="search"` input (Escape clears it). ARIA: named by `label`.
 */
export function SearchBox({
  onSearch,
  label,
  placeholder,
  initialValue = '',
  debounceMs = 300,
  testId = 'search-input',
}: SearchBoxProps): ReactNode {
  const [text, setText] = useState(initialValue);
  const reported = useRef(initialValue.trim());
  const callback = useRef(onSearch);
  callback.current = onSearch;

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === reported.current) {
      return;
    }
    const timer = setTimeout(() => {
      reported.current = trimmed;
      callback.current(trimmed);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [text, debounceMs]);

  return (
    <div className="relative w-full max-w-sm">
      <Icon
        name="search"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-fg"
      />
      <Input
        type="search"
        testId={testId}
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="pl-8"
      />
    </div>
  );
}
