import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { Button } from './Button.tsx';
import { Icon } from './Icon.tsx';
import { Menu, MenuLabel, MenuRadioGroup, MenuSeparator, Popover, Tabs, TabsPanel, Tooltip } from './overlays.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Overlays',
  meta: {
    components: [
      'kn.menu',
      'kn.menu-label',
      'kn.menu-radio-group',
      'kn.menu-separator',
      'kn.popover',
      'kn.tabs',
      'kn.tabs-panel',
      'kn.tooltip',
    ],
  },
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
