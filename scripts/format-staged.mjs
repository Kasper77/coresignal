import { execFileSync, spawnSync } from 'node:child_process';

const stagedOutput = execFileSync(
  'git',
  ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'],
  { encoding: 'utf8' },
);
const stagedFiles = stagedOutput.split('\0').filter(Boolean);
const prettierExtensions = [
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.json',
  '.jsonc',
  '.md',
  '.mdx',
  '.yaml',
  '.yml',
  '.css',
  '.scss',
  '.less',
  '.html',
  '.graphql',
  '.gql',
  '.vue',
  '.svelte',
  '.svg',
];
const prettierFiles = stagedFiles.filter((file) =>
  prettierExtensions.some((extension) =>
    file.toLowerCase().endsWith(extension),
  ),
);

if (prettierFiles.length === 0) {
  process.exit(0);
}

const filesWithUnstagedChanges = prettierFiles.filter(
  (file) =>
    spawnSync('git', ['diff', '--quiet', '--', file]).status !== 0,
);

if (filesWithUnstagedChanges.length > 0) {
  console.error(
    'Cannot format staged files that also have unstaged changes. Stage or stash these files first:',
  );
  for (const file of filesWithUnstagedChanges) {
    console.error(`  - ${file}`);
  }
  process.exit(1);
}

console.log(
  `Formatting ${prettierFiles.length} staged file(s) with Prettier...`,
);
const formatResult = spawnSync(
  'pnpm',
  ['exec', 'prettier', '--write', '--ignore-unknown', '--', ...prettierFiles],
  { stdio: 'inherit' },
);

if (formatResult.error) {
  console.error(formatResult.error.message);
  process.exit(1);
}
if (formatResult.status !== 0) {
  process.exit(formatResult.status ?? 1);
}

execFileSync('git', ['add', '--', ...prettierFiles], { stdio: 'inherit' });
console.log('Formatted files have been re-staged.');
