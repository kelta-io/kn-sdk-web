import '../harness/harness.css';
import type { GlobalProvider } from '@ladle/react';
import { HarnessProviders } from '../harness/providers.tsx';

/** Every Ladle story renders inside the harness providers; the theme addon sets data-theme. */
export const Provider: GlobalProvider = ({ children, globalState }) => {
  document.documentElement.dataset.theme = globalState.theme === 'dark' ? 'dark' : 'light';
  return <HarnessProviders>{children}</HarnessProviders>;
};
