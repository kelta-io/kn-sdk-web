import './policy.ts';
import './harness.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HarnessProviders } from './providers.tsx';
import { STORIES } from './stories.ts';

/**
 * The story harness (spec p1/11, Catalog v0): `?story=<id>` renders one story under the shell
 * CSP; `?theme=dark` renders it in the dark theme; no `story` lists every id in
 * `#story-index` (JSON) for the browser tests.
 */
const params = new URLSearchParams(window.location.search);
const theme = params.get('theme');
if (theme === 'dark' || theme === 'light') {
  document.documentElement.dataset.theme = theme;
}

const root = document.getElementById('root');
if (root === null) {
  throw new Error('no #root');
}
const id = params.get('story');
const story = STORIES.find((entry) => entry.id === id);

if (story === undefined) {
  const index = document.createElement('pre');
  index.id = 'story-index';
  index.textContent = JSON.stringify(STORIES.map((entry) => entry.id));
  root.append(index);
} else {
  const Story = story.component;
  createRoot(root).render(
    <StrictMode>
      <HarnessProviders>
        <Story />
      </HarnessProviders>
    </StrictMode>,
  );
}
