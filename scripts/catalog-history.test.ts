/** Actual Git histories, including public merge boundaries: no fabricated baseline provider. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ComponentDescriptor } from '../packages/sdk/src/protocol.ts';
import { buttonDescriptor as currentButton } from '../packages/ui/src/descriptors/button.ts';
import { checkAgainstLatestTag } from './catalog-versions.ts';

/** The fixture's button: these histories fix its version, whatever the current one is. */
const buttonDescriptor: ComponentDescriptor = { ...currentButton, version: '1.0.0' };

function fixture(
  run: (repo: string, git: (...args: string[]) => string, save: (entries: ComponentDescriptor[]) => void) => void,
) {
  const repo = mkdtempSync(join(tmpdir(), 'kn-catalog-history-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: 'pipe' });
  const save = (entries: ComponentDescriptor[]) =>
    writeFileSync(join(repo, 'packages/ui/catalog.json'), JSON.stringify(entries));
  try {
    mkdirSync(join(repo, 'packages/ui'), { recursive: true });
    mkdirSync(join(repo, 'packages/blocks'), { recursive: true });
    save([]);
    writeFileSync(join(repo, 'packages/blocks/catalog.json'), '[]');
    git('init', '-b', 'main');
    git('config', 'user.email', 'test@example.test');
    git('config', 'user.name', 'Catalog fixture');
    git('add', '.');
    git('commit', '-m', 'release base');
    git('tag', 'v0.4.0');
    run(repo, git, save);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
}
function additive(version: string): ComponentDescriptor {
  const next = structuredClone(buttonDescriptor);
  next.version = version;
  next.propsSchema.properties.extra = { type: 'string' };
  return next;
}
describe('unreleased component public Git history', () => {
  it('rejects first committed introduction at1.1', () =>
    fixture((repo, git, save) => {
      save([additive('1.1.0')]);
      git('add', '.');
      git('commit', '-m', 'bad introduction');
      expect(checkAgainstLatestTag(repo).problems.join('\n')).toContain('a new descriptor starts at 1.0.0');
    }));
  it('allows1.0 introduction followed by1.1 additive change', () =>
    fixture((repo, git, save) => {
      save([buttonDescriptor]);
      git('add', '.');
      git('commit', '-m', 'introduction');
      save([additive('1.1.0')]);
      git('add', '.');
      git('commit', '-m', 'additive');
      expect(checkAgainstLatestTag(repo).problems).toEqual([]);
    }));
  it('rejects a public no-bump contract change', () =>
    fixture((repo, git, save) => {
      save([buttonDescriptor]);
      git('add', '.');
      git('commit', '-m', 'introduction');
      save([additive('1.0.0')]);
      git('add', '.');
      git('commit', '-m', 'missing bump');
      expect(checkAgainstLatestTag(repo).problems.join('\n')).toContain('raise version 1.0.0');
    }));
  it('rejects minor breaking change and checks dirty working tree', () =>
    fixture((repo, git, save) => {
      save([buttonDescriptor]);
      git('add', '.');
      git('commit', '-m', 'introduction');
      const broken = additive('1.1.0');
      delete broken.propsSchema.properties.variant;
      save([broken]);
      expect(checkAgainstLatestTag(repo).problems.join('\n')).toContain('higher major');
      git('add', '.');
      git('commit', '-m', 'breaking minor');
      expect(checkAgainstLatestTag(repo).problems.join('\n')).toContain('higher major');
    }));
  it('checks synthetic/public first-parent merge transition', () =>
    fixture((repo, git, save) => {
      save([buttonDescriptor]);
      git('add', '.');
      git('commit', '-m', 'introduction');
      git('checkout', '-b', 'feature');
      save([additive('1.1.0')]);
      git('add', '.');
      git('commit', '-m', 'feature change');
      git('checkout', 'main');
      writeFileSync(join(repo, 'other.txt'), 'other');
      git('add', '.');
      git('commit', '-m', 'base advanced');
      git('merge', '--no-ff', 'feature', '-m', 'synthetic merge');
      expect(checkAgainstLatestTag(repo).problems).toEqual([]);
    }));
  it('keeps released entry comparison against latest tag', () =>
    fixture((repo, git, save) => {
      save([buttonDescriptor]);
      git('add', '.');
      git('commit', '-m', 'released');
      git('tag', 'v0.5.0');
      save([additive('1.0.0')]);
      git('add', '.');
      git('commit', '-m', 'missing released bump');
      expect(checkAgainstLatestTag(repo).problems.join('\n')).toContain('raise version 1.0.0');
    }));
});

it('fetches complete history for a shallow checkout instead of accepting an unproven1.1 introduction', () =>
  fixture((repo, git, save) => {
    save([buttonDescriptor]);
    git('add', '.');
    git('commit', '-m', 'introduction');
    save([additive('1.1.0')]);
    git('add', '.');
    git('commit', '-m', 'additive');
    const clone = mkdtempSync(join(tmpdir(), 'kn-catalog-shallow-'));
    try {
      execFileSync('git', ['clone', '--quiet', '--depth=1', pathToFileURL(repo).href, clone], { stdio: 'pipe' });
      const run = (...args: string[]) => execFileSync('git', args, { cwd: clone, encoding: 'utf8', stdio: 'pipe' });
      // Same tag-fetch boundary as the existing checker, followed by required ancestry fetch.
      run('fetch', '--quiet', '--depth=1', 'origin', 'tag', 'v0.4.0');
      expect(run('rev-parse', '--is-shallow-repository').trim()).toBe('true');
      expect(checkAgainstLatestTag(clone).problems).toEqual([]);
      expect(run('rev-parse', '--is-shallow-repository').trim()).toBe('false');
    } finally {
      rmSync(clone, { recursive: true, force: true });
    }
  }));
it('fails closed when shallow introduction history cannot be obtained', () =>
  fixture((repo, git, save) => {
    save([buttonDescriptor]);
    git('add', '.');
    git('commit', '-m', 'introduction');
    const clone = mkdtempSync(join(tmpdir(), 'kn-catalog-missing-'));
    try {
      execFileSync('git', ['clone', '--quiet', '--depth=1', pathToFileURL(repo).href, clone], { stdio: 'pipe' });
      const run = (...args: string[]) => execFileSync('git', args, { cwd: clone, stdio: 'pipe' });
      run('fetch', '--quiet', '--depth=1', 'origin', 'tag', 'v0.4.0');
      run('remote', 'remove', 'origin');
      expect(() => checkAgainstLatestTag(clone)).toThrow();
    } finally {
      rmSync(clone, { recursive: true, force: true });
    }
  }));
