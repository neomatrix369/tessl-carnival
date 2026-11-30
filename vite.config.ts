import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import { collectBuildInfo } from './src/build-info.ts';

function git(args: string): string | undefined {
  try {
    return execSync(`git ${args}`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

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
