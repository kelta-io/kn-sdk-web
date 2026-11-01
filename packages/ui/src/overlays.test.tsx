import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button.tsx';
import { Menu, MenuRadioGroup, Popover, Tabs, TabsPanel, Tooltip } from './overlays.tsx';

describe('Menu', () => {
  it('opens from its button and runs the chosen item', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(
      <Menu
        trigger={<Button aria-label="More actions">…</Button>}
        items={[
          { key: 'edit', label: 'Edit', onSelect: () => {} },
          { key: 'delete', label: 'Delete', onSelect: onDelete, testId: 'delete-item', tone: 'danger' },
        ]}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'More actions' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    await user.click(trigger);
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    await user.click(screen.getByTestId('delete-item'));
    expect(onDelete).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('offers a radio group', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Menu trigger={<Button>Theme</Button>} items={[]}>
        <MenuRadioGroup
          value="light"
          onValueChange={onChange}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </Menu>,
    );
    await user.click(screen.getByRole('button', { name: 'Theme' }));
    expect(await screen.findByRole('menuitemradio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
    expect(onChange).toHaveBeenCalledWith('dark');
  });
});

function Example() {
  const [value, setValue] = useState('a');
  return (
    <Tabs
      value={value}
      onValueChange={setValue}
      label="Groups"
      tabs={[
        { value: 'a', label: 'All', testId: 'tab-a' },
        { value: 'b', label: 'Core', testId: 'tab-b' },
      ]}
    >
      <TabsPanel value="a">Panel A</TabsPanel>
      <TabsPanel value="b">Panel B</TabsPanel>
    </Tabs>
  );
}

describe('Tabs', () => {
  it('moves between tabs with the arrows', async () => {
    const user = userEvent.setup();
    render(<Example />);
    expect(screen.getByRole('tablist', { name: 'Groups' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
    screen.getByRole('tab', { name: 'All' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Core' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel B');
  });
});

describe('Popover and Tooltip', () => {
  it('shows popover content when open', () => {
    render(
      <Popover open trigger={<Button>Details</Button>} testId="pop">
        More
      </Popover>,
    );
    expect(screen.getByTestId('pop')).toHaveTextContent('More');
  });

  it('shows a tooltip while the trigger has focus', async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Copies the id">
        <Button>Copy</Button>
      </Tooltip>,
    );
    await user.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Copies the id');
  });
});
