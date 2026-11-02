import '../harness/harness.css';
import type { GlobalProvider } from '@ladle/react';
import { HarnessProviders } from '../harness/providers.tsx';
import { DescriptorDoc } from './DescriptorDoc.tsx';

/**
 * Every Ladle story renders inside the harness providers; the theme addon sets data-theme. Below
 * the story: the descriptors its file names in `meta.components` (spec p2/09 K6).
 */
export const Provider: GlobalProvider = ({ children, globalState, storyMeta }) => {
  document.documentElement.dataset.theme = globalState.theme === 'dark' ? 'dark' : 'light';
  const components: unknown = storyMeta?.components;
  return (
    <HarnessProviders>
      {children}
      {Array.isArray(components) ? <DescriptorDoc keys={components.map(String)} /> : null}
    </HarnessProviders>
  );
};
