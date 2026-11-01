import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { Button } from './Button.tsx';
import { Icon } from './Icon.tsx';
import { Menu, MenuLabel, MenuRadioGroup, MenuSeparator, Popover, Tabs, TabsPanel, Tooltip } from './overlays.tsx';

/**
 * Popover: the trigger toggles; Escape closes. Menu: the WAI-ARIA menu button (Enter, Space or
 * Down opens; arrows move; Enter chooses; Escape closes). Tabs: Left and Right move and select;
 * Home and End jump. Tooltip: shown on hover and focus, never the only label.
 */
export default {
  title: 'ui/Overlays',
  meta: { a11y: 'popover dialog; menu button; tablist with tabs; tooltip by aria-describedby' },
} satisfies StoryDefault;

export const PopoverOpen: Story = () => (
  <div className="p-4">
    <Popover open trigger={<Button variant="secondary">Details</Button>}>
      <p className="m-0 text-sm">More about this record.</p>
    </Popover>
  </div>
);

export const MenuClosed: Story = () => {
  const [theme, setTheme] = useState('system');
  return (
    <div className="p-4">
      <Menu
        trigger={
          <Button variant="secondary" size="icon" aria-label="More actions">
            <Icon name="ellipsis" />
          </Button>
        }
        items={[
          { key: 'edit', label: 'Edit', icon: 'pencil', onSelect: () => {} },
          { key: 'delete', label: 'Delete', icon: 'trash', tone: 'danger', onSelect: () => {} },
        ]}
      >
        <MenuSeparator />
        <MenuLabel>Theme</MenuLabel>
        <MenuRadioGroup
          value={theme}
          onValueChange={setTheme}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
        />
      </Menu>
    </div>
  );
};

export const TabList: Story = () => {
  const [tab, setTab] = useState('all');
  return (
    <div className="p-4">
      <Tabs
        value={tab}
        onValueChange={setTab}
        label="Groups"
        tabs={[
          { value: 'all', label: 'All' },
          { value: 'core', label: 'Core' },
        ]}
      >
        <TabsPanel value="all">Every entry</TabsPanel>
        <TabsPanel value="core">Core entries</TabsPanel>
      </Tabs>
    </div>
  );
};

export const TooltipOnButton: Story = () => (
  <div className="p-8">
    <Tooltip content="Copies the request id">
      <Button variant="secondary">Copy</Button>
    </Tooltip>
  </div>
);
