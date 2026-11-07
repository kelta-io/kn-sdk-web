import type { UiThemeTokens } from '@kn/sdk';
import { COLOR_TOKENS, CONTRAST_PAIRS, contrastRatio, DARK, LIGHT, tokenVar } from '@kn/ui';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeTokens } from './ThemeTokens.tsx';
import { renderBlock } from './testing/render.tsx';

const BUILT_IN: UiThemeTokens = { light: LIGHT, dark: DARK };

function Parent() {
  const [value, setValue] = useState<UiThemeTokens>(BUILT_IN);
  return (
    <>
      <button type="button" onClick={() => setValue({ light: { ...LIGHT, bg: '#fafafa' }, dark: DARK })}>
        load
      </button>
      <ThemeTokens value={value} onChange={setValue} />
    </>
  );
}

describe('ThemeTokens', () => {
  it('starts from the built-in maps with one labelled input per token and mode', () => {
    renderBlock(<ThemeTokens />);
    expect(screen.getByTestId('theme-tokens')).toBeInTheDocument();
    for (const mode of ['light', 'dark'] as const) {
      for (const token of COLOR_TOKENS) {
        expect(screen.getByLabelText(`${token}, ${mode}`)).toHaveValue(BUILT_IN[mode][token]);
      }
    }
    expect(screen.getAllByRole('textbox', { name: /, (light|dark)$/ })).toHaveLength(COLOR_TOKENS.length * 2);
  });

  it('emits both complete maps when a typed color is accepted, normalized to lower case', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderBlock(<ThemeTokens value={BUILT_IN} onChange={onChange} />);
    const input = screen.getByLabelText('primary, dark');
    await user.clear(input);
    await user.type(input, '#ABCDEF');
    expect(onChange).toHaveBeenLastCalledWith({ light: LIGHT, dark: { ...DARK, primary: '#abcdef' } });
    expect(input).toHaveValue('#abcdef');
  });

  it('keeps a value that is not a color as a draft with an error, and emits nothing', () => {
    const onChange = vi.fn();
    renderBlock(<ThemeTokens value={BUILT_IN} onChange={onChange} />);
    const input = screen.getByLabelText('fg, light');
    fireEvent.change(input, { target: { value: 'red' } });
    expect(input).toHaveValue('red');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a color as #rrggbb');
    fireEvent.change(input, { target: { value: 'url(x)' } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('follows a new value from its parent', () => {
    renderBlock(<Parent />);
    fireEvent.click(screen.getByRole('button', { name: 'load' }));
    expect(screen.getByLabelText('bg, light')).toHaveValue('#fafafa');
  });

  it('fills a token a value lacks with the built-in one', () => {
    const { primary: _, ...partial } = LIGHT;
    renderBlock(<ThemeTokens value={{ light: partial as typeof LIGHT, dark: DARK }} />);
    expect(screen.getByLabelText('primary, light')).toHaveValue(LIGHT.primary);
  });

  it('reads out every pair in each mode with two decimals and its result', () => {
    renderBlock(<ThemeTokens />);
    for (const mode of ['light', 'dark'] as const) {
      for (const { fg, bg, min } of CONTRAST_PAIRS) {
        const row = screen.getByTestId(`contrast-${fg}-${bg}-${mode}`);
        const ratio = contrastRatio(BUILT_IN[mode][fg], BUILT_IN[mode][bg]).toFixed(2);
        expect(row).toHaveTextContent(`${ratio}:1`);
        expect(row).toHaveTextContent(`Passes (minimum ${min}:1)`);
        expect(row).toHaveAttribute('data-pass', 'true');
      }
    }
  });

  it('fails a pair below its minimum as the user types', () => {
    renderBlock(<ThemeTokens />);
    fireEvent.change(screen.getByLabelText('primary-fg, light'), { target: { value: '#6a60d8' } });
    const row = screen.getByTestId('contrast-primary-fg-primary-light');
    expect(row).toHaveAttribute('data-pass', 'false');
    expect(row).toHaveTextContent('Too low (minimum 4.5:1)');
    expect(screen.getByTestId('contrast-primary-fg-primary-dark')).toHaveAttribute('data-pass', 'true');
  });

  it("applies each mode's map to its preview only, through CSSOM, with no style element", () => {
    const styles = document.querySelectorAll('style').length;
    renderBlock(<ThemeTokens value={{ light: { ...LIGHT, primary: '#123456' }, dark: DARK }} />);
    const light = screen.getByTestId('theme-preview-light');
    const dark = screen.getByTestId('theme-preview-dark');
    expect(light.style.getPropertyValue(tokenVar('primary'))).toBe('#123456');
    expect(dark.style.getPropertyValue(tokenVar('primary'))).toBe(DARK.primary);
    for (const token of COLOR_TOKENS) {
      expect(dark.style.getPropertyValue(tokenVar(token)), token).toBe(DARK[token]);
    }
    expect(document.documentElement.style.getPropertyValue(tokenVar('primary'))).toBe('');
    expect(document.querySelectorAll('style').length).toBe(styles);
    expect(within(light).getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(within(light).getByRole('textbox', { name: 'Sample field, Light' })).toBeInTheDocument();
    expect(within(light).getByText('This field is required')).toHaveClass('text-danger');
    expect(within(light).getByText('Saved')).toHaveClass('text-success');
    fireEvent.change(screen.getByLabelText('primary, light'), { target: { value: '#654321' } });
    expect(light.style.getPropertyValue(tokenVar('primary'))).toBe('#654321');
  });

  it("warns for each mode's logo whose origin is not an image origin", () => {
    const { rerender } = renderBlock(
      <ThemeTokens
        logo={{ light: 'https://cdn.example.com/a.svg', dark: 'https://other.example.org/b.svg' }}
        imageOrigins={['https://cdn.example.com']}
      />,
    );
    expect(screen.queryByTestId('theme-logo-warning-light')).not.toBeInTheDocument();
    expect(screen.getByTestId('theme-logo-warning-dark')).toHaveTextContent('https://other.example.org');
    rerender(<ThemeTokens logo={{ light: 'https://cdn.example.com/a.svg' }} imageOrigins={[]} />);
    expect(screen.getByTestId('theme-logo-warning-light')).toBeInTheDocument();
    expect(screen.queryByTestId('theme-logo-warning-dark')).not.toBeInTheDocument();
    rerender(<ThemeTokens logo={null} imageOrigins={[]} />);
    expect(screen.queryByTestId('theme-logo-warning-light')).not.toBeInTheDocument();
  });
});
