/**
 * Where a build of the carnival came from: the commit it was built from, and
 * the CI run that built it. `vite.config.ts` collects it once, at build time,
 * and the midway shows it behind the build badge.
 */
export interface BuildInfo {
  /** Full git sha of the commit the build came from. */
  sha?: string;
  /** When that commit was made, as an ISO 8601 time. */
  commitDate?: string;
  /** First line of that commit's message. */
  subject?: string;
  /** What the change does, in words: the pull request's title when it was a merge. */
  title?: string;
  branch?: string;
  /** True when the build had uncommitted changes on top of `sha`. */
  dirty: boolean;
  /** When the build itself ran, as an ISO 8601 time. */
  builtAt: string;
  /** The repository on GitHub, e.g. https://github.com/owner/name. */
  repoUrl?: string;
  /** The GitHub Actions run that built it, when one did. */
  run?: { url: string; number: string; workflow?: string; actor?: string };
  /** The changes before `sha` on its branch, newest first. */
  history: Change[];
}

/** One earlier change on the branch: a commit, when it was made, its message and its title. */
export interface Change {
  sha: string;
  commitDate: string;
  subject: string;
  /** What the change does, in words, from `changeTitle`. */
  title: string;
}

/** How many earlier changes the build panel lists. */
export const HISTORY_LENGTH = 10;

/** Runs `git <args>` and returns its trimmed output, or undefined if it fails. */
export type Git = (args: string) => string | undefined;

/** The GitHub page for a git remote, or undefined when it isn't on GitHub. */
export function repoUrlFromRemote(remote: string | undefined): string | undefined {
  const match = remote?.trim().match(/github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  return match ? `https://github.com/${match[1]}/${match[2]}` : undefined;
}

/**
 * Collects the build's provenance from the GitHub Actions environment when it
 * runs there, and from git otherwise.
 */
export function collectBuildInfo(
  env: Record<string, string | undefined>,
  git: Git,
  now: Date = new Date(),
): BuildInfo {
  const sha = env.GITHUB_SHA || git('rev-parse HEAD');
  const repoUrl =
    env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY
      ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}`
      : repoUrlFromRemote(git('remote get-url origin'));
  const run =
    repoUrl && env.GITHUB_RUN_ID
      ? {
          url: `${repoUrl}/actions/runs/${env.GITHUB_RUN_ID}`,
          number: env.GITHUB_RUN_NUMBER ?? env.GITHUB_RUN_ID,
          workflow: env.GITHUB_WORKFLOW || undefined,
          actor: env.GITHUB_ACTOR || undefined,
        }
      : undefined;
  const subject = sha ? git(`log -1 --format=%s ${sha}`) : undefined;
  return {
    sha,
    commitDate: sha ? git(`log -1 --format=%cI ${sha}`) : undefined,
    subject,
    title: subject ? changeTitle(subject, git(`log -1 --format=%b ${sha}`)) : undefined,
    branch: env.GITHUB_HEAD_REF || env.GITHUB_REF_NAME || git('rev-parse --abbrev-ref HEAD'),
    dirty: !run && Boolean(git('status --porcelain')),
    builtAt: now.toISOString(),
    repoUrl,
    run,
    history: sha ? parseHistory(git(historyArgs(sha))) : [],
  };
}

const FIELD = '\x1f';
const RECORD = '\x1e';

/**
 * The `git log` arguments for the changes before `sha`. `--first-parent`
 * keeps each merged pull request as one change, not the commits inside it.
 * Each change ends with a record separator, since its body can span lines.
 */
export function historyArgs(sha: string): string {
  return `log --first-parent --skip=1 -n ${HISTORY_LENGTH} --format=%H%x1f%cI%x1f%s%x1f%b%x1e ${sha}`;
}

/** Reads the output of `historyArgs` into changes, skipping records it can't read. */
export function parseHistory(log: string | undefined): Change[] {
  return (log ?? '')
    .split(RECORD)
    .map((record) => record.trim().split(FIELD))
    .filter((fields) => fields.length === 4 && /^[0-9a-f]{7,}$/.test(fields[0]))
    .map(([sha, commitDate, subject, body]) => ({
      sha,
      commitDate,
      subject,
      title: changeTitle(subject, body),
    }));
}

const MERGE = /^Merge pull request #(\d+) from \S+$/;
const TRAILER = /^[\w-]+-by: /i;

/**
 * What a change does, in words, for the build panel. A merged pull request's
 * commit message only names its number and branch, so its title comes from
 * the message's body, where GitHub puts the pull request's title. Issue and
 * pull request numbers and a `fix(ci):` style prefix are left for the details.
 */
export function changeTitle(subject: string, body?: string): string {
  const merge = subject.match(MERGE);
  const line = merge
    ? body
        ?.split('\n')
        .map((l) => l.trim())
        .find((l) => l && !TRAILER.test(l))
    : subject;
  if (!line) return `Pull request #${merge![1]}`;
  const words = line
    .replace(/^#\d+:\s*/, '')
    .replace(/\s*\(#\d+\)$/, '')
    .replace(/^\w+(\([\w-]+\))?!?:\s+/, '')
    .trim();
  return words ? words[0].toUpperCase() + words.slice(1) : line;
}

/** The issue and pull request numbers a commit message names, like #12. */
export function referencedNumbers(subject: string | undefined): number[] {
  const numbers = [...(subject ?? '').matchAll(/(?<![\w/])#(\d+)\b/g)].map((m) => Number(m[1]));
  return [...new Set(numbers)];
}

/** The short sha the build badge shows, e.g. 1287323 or 1287323+ when dirty. */
export function shortSha(info: BuildInfo): string {
  return info.sha ? `${info.sha.slice(0, 7)}${info.dirty ? '+' : ''}` : 'unknown';
}

export interface BuildDetail {
  label: string;
  value: string;
  href?: string;
  /** True when `value` is an ISO 8601 time, to show in the reader's own time zone. */
  time?: boolean;
}

/** The rows that describe one change: its commit, when, its message and what it names. */
export function changeDetails(
  change: Partial<Change>,
  repo: string | undefined,
  dirty = false,
): BuildDetail[] {
  const rows: BuildDetail[] = [
    {
      label: 'Commit',
      value: change.sha ? `${change.sha}${dirty ? ' (with uncommitted changes)' : ''}` : 'unknown',
      href: repo && change.sha ? `${repo}/commit/${change.sha}` : undefined,
    },
  ];
  if (change.commitDate) rows.push({ label: 'Committed', value: change.commitDate, time: true });
  if (change.subject) rows.push({ label: 'Message', value: change.subject });
  for (const n of referencedNumbers(change.subject)) {
    // GitHub sends /issues/<n> on to the pull request when <n> is one.
    rows.push({ label: 'Issue or PR', value: `#${n}`, href: repo && `${repo}/issues/${n}` });
  }
  return rows;
}

/** The rows of the build panel, in the order they show. */
export function buildDetails(info: BuildInfo): BuildDetail[] {
  const repo = info.repoUrl;
  const rows = changeDetails(info, repo, info.dirty);
  if (info.title) rows.unshift({ label: 'Change', value: info.title });
  if (info.branch) {
    rows.push({
      label: 'Branch',
      value: info.branch,
      href: repo && !info.dirty ? `${repo}/tree/${info.branch}` : undefined,
    });
  }
  rows.push({ label: 'Built', value: info.builtAt, time: true });
  rows.push(
    info.run
      ? {
          label: 'Built by',
          value: [`${info.run.workflow ?? 'GitHub Actions'} run #${info.run.number}`]
            .concat(info.run.actor ? `for ${info.run.actor}` : [])
            .join(' '),
          href: info.run.url,
        }
      : { label: 'Built by', value: 'A local build, not CI' },
  );
  return rows;
}

/** The build panel as plain text, to paste into an issue or a bug report. */
export function buildSummary(rows: BuildDetail[]): string {
  return rows
    .map((row) => `${row.label}: ${row.value}${row.href ? ` (${row.href})` : ''}`)
    .join('\n');
}
