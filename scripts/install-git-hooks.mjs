import { execFileSync } from 'node:child_process';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const marker = '# CoreSignal managed pre-commit hook';

if (process.env.CI) {
  process.exit(0);
}

let repositoryRoot;
let hooksDirectory;

try {
  repositoryRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
    encoding: 'utf8',
  }).trim();
  const hooksPath = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  }).trim();
  hooksDirectory = path.isAbsolute(hooksPath)
    ? hooksPath
    : path.resolve(repositoryRoot, hooksPath);
} catch {
  console.log(
    'CoreSignal: Git hooks not installed (not running inside a Git worktree).',
  );
  process.exit(0);
}

await mkdir(hooksDirectory, { recursive: true });

const hookPath = path.join(hooksDirectory, 'pre-commit');
const hookContents = `#!/bin/sh
${marker}
ROOT="$(git rev-parse --show-toplevel)" || exit 1
cd "$ROOT" || exit 1
exec node scripts/pre-commit-format.mjs
`;

try {
  const existing = await readFile(hookPath, 'utf8');
  if (!existing.includes(marker)) {
    console.warn(
      'CoreSignal: an existing pre-commit hook was left untouched. Review it and install the CoreSignal hook manually if appropriate.',
    );
    process.exit(0);
  }
} catch {
  // No existing hook; install the managed hook below.
}

await writeFile(hookPath, hookContents, { mode: 0o755 });
await chmod(hookPath, 0o755);
console.log('CoreSignal: installed the Prettier pre-commit hook.');
