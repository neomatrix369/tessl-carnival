import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import { collectBuildInfo } from './src/build-info.ts';

function git(args: string): string | undefined {
  try {
    return execSync(`git ${args}`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 30_000,
    }).trim();
  } catch {
    return undefined;
  }
}

// CI checks out one commit. Fetch some history, so the build panel can list
// the changes before it. Without the network, the panel just lists none.
if (git('rev-parse --is-shallow-repository') === 'true') git('fetch --quiet --deepen=50');

export default defineConfig({
  // Relative asset paths, so the build works on any fork's GitHub Pages URL.
  base: './',
  // The commit and CI run this build came from, for the midway's build badge.
  define: {
    __BUILD_INFO__: JSON.stringify(collectBuildInfo(process.env, git)),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
