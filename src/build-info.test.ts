import { describe, expect, it } from 'vitest';
import {
  buildDetails,
  buildSummary,
  changeDetails,
  changeTitle,
  collectBuildInfo,
  historyArgs,
  parseHistory,
  referencedNumbers,
  repoUrlFromRemote,
  shortSha,
  type BuildInfo,
  type Git,
} from './build-info';

const SHA = '1287323510ef49e374baf5c9d977723c7f075fc2';
const NOW = new Date('2026-11-30T19:30:00Z');

function fakeGit(outputs: Record<string, string>): Git {
  return (args) => outputs[args];
}

const git = fakeGit({
  'rev-parse HEAD': SHA,
  'remote get-url origin': 'git@github.com:someone/tessl-carnival.git',
  [`log -1 --format=%cI ${SHA}`]: '2026-11-30T19:10:07Z',
  [`log -1 --format=%s ${SHA}`]: 'Merge pull request #2 from someone/tessl/issue-1',
  [`log -1 --format=%b ${SHA}`]: '#1: Add a splash screen',
  'rev-parse --abbrev-ref HEAD': 'main',
  'status --porcelain': '',
  [historyArgs(SHA)]: [
    'fc4a926aaaa1111bbbb2222cccc3333dddd4444\x1f2026-11-29T10:00:00Z\x1fBring the billboard back (#49)\x1f\x1e',
    '0bed898aaaa1111bbbb2222cccc3333dddd4444\x1f2026-11-28T09:00:00Z\x1fRemove references\x1fAnd tidy up.\n\x1e',
  ].join('\n'),
});

describe('repoUrlFromRemote', () => {
  it('reads https and ssh remotes on GitHub', () => {
    expect(repoUrlFromRemote('https://github.com/a/b.git')).toBe('https://github.com/a/b');
    expect(repoUrlFromRemote('https://github.com/a/b')).toBe('https://github.com/a/b');
    expect(repoUrlFromRemote('git@github.com:a/b.c.git\n')).toBe('https://github.com/a/b.c');
  });

  it('ignores remotes elsewhere, or none', () => {
    expect(repoUrlFromRemote('https://gitlab.com/a/b.git')).toBeUndefined();
    expect(repoUrlFromRemote(undefined)).toBeUndefined();
  });
});

describe('collectBuildInfo', () => {
  it('reads a local build from git', () => {
    expect(collectBuildInfo({}, git, NOW)).toEqual({
      sha: SHA,
      commitDate: '2026-11-30T19:10:07Z',
      subject: 'Merge pull request #2 from someone/tessl/issue-1',
      title: 'Add a splash screen',
      branch: 'main',
      dirty: false,
      builtAt: '2026-11-30T19:30:00.000Z',
      repoUrl: 'https://github.com/someone/tessl-carnival',
      run: undefined,
      history: [
        {
          sha: 'fc4a926aaaa1111bbbb2222cccc3333dddd4444',
          commitDate: '2026-11-29T10:00:00Z',
          subject: 'Bring the billboard back (#49)',
          title: 'Bring the billboard back',
        },
        {
          sha: '0bed898aaaa1111bbbb2222cccc3333dddd4444',
          commitDate: '2026-11-28T09:00:00Z',
          subject: 'Remove references',
          title: 'Remove references',
        },
      ],
    });
  });

  it('marks a local build with uncommitted changes as dirty', () => {
    const dirtyGit: Git = (args) => (args === 'status --porcelain' ? ' M src/main.ts' : git(args));
    expect(collectBuildInfo({}, dirtyGit, NOW).dirty).toBe(true);
  });

  it('prefers the GitHub Actions environment and links the run', () => {
    const env = {
      GITHUB_SHA: SHA,
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_REPOSITORY: 'owner/carnival',
      GITHUB_REF_NAME: 'main',
      GITHUB_RUN_ID: '991',
      GITHUB_RUN_NUMBER: '17',
      GITHUB_WORKFLOW: 'Deploy to GitHub Pages',
      GITHUB_ACTOR: 'mani',
    };
    const info = collectBuildInfo(env, () => undefined, NOW);
    expect(info.sha).toBe(SHA);
    expect(info.branch).toBe('main');
    expect(info.repoUrl).toBe('https://github.com/owner/carnival');
    expect(info.run).toEqual({
      url: 'https://github.com/owner/carnival/actions/runs/991',
      number: '17',
      workflow: 'Deploy to GitHub Pages',
      actor: 'mani',
    });
    expect(info.dirty).toBe(false);
  });

  it('names a pull request build by its head branch', () => {
    const env = { GITHUB_REF_NAME: '4/merge', GITHUB_HEAD_REF: 'tessl/issue-3' };
    expect(collectBuildInfo(env, git, NOW).branch).toBe('tessl/issue-3');
  });

  it('still builds without git', () => {
    const info = collectBuildInfo({}, () => undefined, NOW);
    expect(info.sha).toBeUndefined();
    expect(shortSha(info)).toBe('unknown');
    expect(info.history).toEqual([]);
    expect(buildDetails(info)[0]).toEqual({ label: 'Commit', value: 'unknown', href: undefined });
  });
});

describe('parseHistory', () => {
  it('lists the earlier changes on the branch, not the commits inside each pull request', () => {
    expect(historyArgs(SHA)).toMatch(/^log --first-parent --skip=1 /);
  });

  it('keeps a message that has spaces and colons, and skips records it cannot read', () => {
    const log = `${SHA}\x1f2026-11-30T19:10:07Z\x1f#3: Import build-info: with its extension\x1f\x1e\nnot a change\x1e`;
    expect(parseHistory(log)).toEqual([
      {
        sha: SHA,
        commitDate: '2026-11-30T19:10:07Z',
        subject: '#3: Import build-info: with its extension',
        title: 'Import build-info: with its extension',
      },
    ]);
    expect(parseHistory(undefined)).toEqual([]);
  });
});

describe('changeTitle', () => {
  it("names a merged pull request by its title, from the message's body", () => {
    expect(
      changeTitle(
        'Merge pull request #23 from someone/tessl/issue-22',
        '#22: Widen the conditions badge across the top\n',
      ),
    ).toBe('Widen the conditions badge across the top');
  });

  it('skips trailers, and falls back to the pull request when its body has no title', () => {
    const subject = 'Merge pull request #17 from someone/tessl/issue-15';
    expect(changeTitle(subject, 'Co-authored-by: A <a@b.c>\nCo-authored-by: B <b@c.d>')).toBe(
      'Pull request #17',
    );
    expect(changeTitle(subject, undefined)).toBe('Pull request #17');
  });

  it('drops numbers and a conventional commit prefix from a plain commit', () => {
    expect(changeTitle('fix(ci): also bump deploy-pages from v4 to v5')).toBe(
      'Also bump deploy-pages from v4 to v5',
    );
    expect(changeTitle('Add a game (#7)')).toBe('Add a game');
    expect(changeTitle('Remove references')).toBe('Remove references');
  });
});

describe('changeDetails', () => {
  it('links an earlier change and the issue or PR it names', () => {
    const change = { sha: SHA, commitDate: '2026-11-29T10:00:00Z', subject: 'Add a game (#7)' };
    expect(changeDetails(change, 'https://github.com/o/c')).toEqual([
      { label: 'Commit', value: SHA, href: `https://github.com/o/c/commit/${SHA}` },
      { label: 'Committed', value: '2026-11-29T10:00:00Z', time: true },
      { label: 'Message', value: 'Add a game (#7)' },
      { label: 'Issue or PR', value: '#7', href: 'https://github.com/o/c/issues/7' },
    ]);
  });
});

describe('referencedNumbers', () => {
  it('finds each issue or pull request a message names, once', () => {
    expect(referencedNumbers('#1: Add splash (#1, closes #12)')).toEqual([1, 12]);
    expect(referencedNumbers('Merge pull request #2 from a/b')).toEqual([2]);
  });

  it('skips anchors and other repositories', () => {
    expect(referencedNumbers('see owner/repo#4 and page.html#5')).toEqual([]);
    expect(referencedNumbers(undefined)).toEqual([]);
  });
});

describe('buildDetails', () => {
  const info: BuildInfo = {
    sha: SHA,
    commitDate: '2026-11-30T19:10:07Z',
    subject: 'Merge pull request #2 from someone/tessl/issue-1',
    title: 'Add a splash screen',
    branch: 'main',
    dirty: false,
    builtAt: '2026-11-30T19:30:00.000Z',
    repoUrl: 'https://github.com/o/c',
    run: { url: 'https://github.com/o/c/actions/runs/9', number: '17', actor: 'mani' },
    history: [],
  };

  it('says what the change does, then links the commit, the issue or PR, the branch and the run', () => {
    expect(buildDetails(info)).toEqual([
      { label: 'Change', value: 'Add a splash screen' },
      { label: 'Commit', value: SHA, href: `https://github.com/o/c/commit/${SHA}` },
      { label: 'Committed', value: '2026-11-30T19:10:07Z', time: true },
      { label: 'Message', value: 'Merge pull request #2 from someone/tessl/issue-1' },
      { label: 'Issue or PR', value: '#2', href: 'https://github.com/o/c/issues/2' },
      { label: 'Branch', value: 'main', href: 'https://github.com/o/c/tree/main' },
      { label: 'Built', value: '2026-11-30T19:30:00.000Z', time: true },
      {
        label: 'Built by',
        value: 'GitHub Actions run #17 for mani',
        href: 'https://github.com/o/c/actions/runs/9',
      },
    ]);
  });

  it('says when a build is local and has uncommitted changes', () => {
    const local = { ...info, dirty: true, run: undefined };
    const rows = buildDetails(local);
    expect(rows[1].value).toBe(`${SHA} (with uncommitted changes)`);
    expect(rows.find((r) => r.label === 'Branch')?.href).toBeUndefined();
    expect(rows.at(-1)).toEqual({ label: 'Built by', value: 'A local build, not CI' });
    expect(shortSha(local)).toBe('1287323+');
  });

  it('copies as one line per row, with its link', () => {
    expect(buildSummary(buildDetails(info).slice(0, 2))).toBe(
      `Change: Add a splash screen\nCommit: ${SHA} (https://github.com/o/c/commit/${SHA})`,
    );
  });
});
