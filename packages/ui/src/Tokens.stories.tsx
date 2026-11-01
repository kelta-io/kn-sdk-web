import type { Story, StoryDefault } from '@ladle/react';
import { COLOR_TOKENS, tokenVar } from './tokens.ts';

export default { title: 'ui/Tokens' } satisfies StoryDefault;

/** The token sheet (visual baseline in both themes, spec Q18). */
export const Sheet: Story = () => (
  <div className="grid grid-cols-4 gap-3 p-4 font-sans">
    {COLOR_TOKENS.map((token) => (
      <figure key={token} className="m-0 rounded-md border border-border bg-surface p-2 text-fg">
        <div className="h-10 rounded-sm border border-border" style={{ background: `var(${tokenVar(token)})` }} />
        <figcaption className="mt-1 text-xs">{token}</figcaption>
      </figure>
    ))}
  </div>
);
