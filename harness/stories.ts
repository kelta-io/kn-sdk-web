import type { ComponentType } from 'react';

/** A story module in Ladle's CSF shape: a default `{ title }` and one export per state. */
interface StoryModule {
  readonly default?: { readonly title?: string };
  readonly [name: string]: unknown;
}

export interface StoryEntry {
  /** `<title, kebab case>--<export, kebab case>`, as Ladle names it. */
  readonly id: string;
  readonly title: string;
  readonly name: string;
  readonly component: ComponentType;
}

function kebab(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

const modules = import.meta.glob<StoryModule>('../packages/*/src/**/*.stories.tsx', { eager: true });

export const STORIES: readonly StoryEntry[] = Object.entries(modules).flatMap(([path, module]) => {
  const title = module.default?.title ?? path;
  return Object.entries(module)
    .filter(([name, value]) => name !== 'default' && typeof value === 'function')
    .map(([name, value]) => ({
      id: `${kebab(title)}--${kebab(name)}`,
      title,
      name,
      component: value as ComponentType,
    }));
});
