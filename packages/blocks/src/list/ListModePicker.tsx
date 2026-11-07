import { Button, Icon, Menu, MenuRadioGroup, useT } from '@kn/ui';
import type { ReactNode } from 'react';
import { isListMode, LIST_MODES, type ListMode } from './state.ts';

export interface ListModePickerProps {
  /** The list's mode. */
  readonly value?: ListMode | undefined;
  /** The modes offered, in order; default every mode. */
  readonly modes?: readonly ListMode[] | undefined;
  /** The mode picked. */
  readonly onChange?: ((value: ListMode) => void) | undefined;
  readonly testId?: string | undefined;
}

const ICONS: Readonly<Record<ListMode, string>> = {
  table: 'table',
  kanban: 'layers',
  calendar: 'calendar',
  gallery: 'layout-grid',
};

/**
 * The list's mode switcher (spec p2/28 → Mode switcher): a menu of the table, board, calendar and
 * gallery. Test ids: `mode-switcher` (the button that opens it), `mode-<mode>`.
 */
export function ListModePicker({
  value = 'table',
  modes = LIST_MODES,
  onChange,
  testId = 'mode-switcher',
}: ListModePickerProps): ReactNode {
  const t = useT();
  return (
    <Menu
      align="end"
      items={[]}
      trigger={
        <Button
          variant="secondary"
          size="sm"
          testId={testId}
          aria-label={t('blocks.mode.switch', { mode: t(`blocks.mode.${value}`) })}
        >
          <Icon name={ICONS[value]} />
          {t(`blocks.mode.${value}`)}
          <Icon name="chevron-down" />
        </Button>
      }
    >
      <MenuRadioGroup
        value={value}
        onValueChange={(next) => {
          if (isListMode(next)) onChange?.(next);
        }}
        options={modes.map((mode) => ({ value: mode, label: t(`blocks.mode.${mode}`), testId: `mode-${mode}` }))}
      />
    </Menu>
  );
}
