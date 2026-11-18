import { spawnSync } from 'node:child_process';

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    encoding: 'utf8',
    stdio: 'inherit',
    ...options,
  });
}

const stagedResult = spawnSync(
  'git',
  ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'],
  { encoding: 'buffer' },
);

if (stagedResult.status !== 0) {
  console.error('Pre-commit formatting: unable to read staged files.');
  process.exit(stagedResult.status ?? 1);
}

const stagedFiles = stagedResult.stdout
  .toString('utf8')
  .split('\0')
  .filter(Boolean);

if (stagedFiles.length === 0) {
  process.exit(0);
}

// Avoid accidentally staging unrelated, unstaged edits when Prettier rewrites a file.
for (const file of stagedFiles) {
  const diff = spawnSync('git', ['diff', '--quiet', '--', file]);
  if (diff.status === 1) {
    console.error(
      `Pre-commit formatting: "${file}" also has unstaged changes. Stage or stash those changes before committing.`,
    );
    process.exit(1);
  }
  if (diff.status !== 0) {
    console.error(
      `Pre-commit formatting: unable to inspect "${file}".`,
    );
    process.exit(diff.status ?? 1);
  }
}

console.log(
  `Pre-commit formatting: checking ${stagedFiles.length} staged file(s) with Prettier.`,
);

const format = run('pnpm', [
  'exec',
  'prettier',
  '--write',
  '--ignore-unknown',
  '--',
  ...stagedFiles,
]);

if (format.status !== 0) {
  process.exit(format.status ?? 1);
}

const stage = run('git', ['add', '--', ...stagedFiles]);
if (stage.status !== 0) {
  process.exit(stage.status ?? 1);
}

console.log('Pre-commit formatting: formatted files are staged.');
