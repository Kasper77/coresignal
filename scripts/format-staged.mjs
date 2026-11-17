import { execFileSync, spawnSync } from 'node:child_process';

const stagedOutput = execFileSync(
  'git',
  ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'],
  { encoding: 'utf8' },
);
const stagedFiles = stagedOutput.split('\0').filter(Boolean);
const prettierFiles = stagedFiles.filter((file) =>
  /\.(?:[cm]?[jt]sx?|jsonc?|mdx?|md|ya?ml|css|scss|less|html|graphql|gql|vue|svelte|svg)$/i.test(
    file,
  ),
);

if (prettierFiles.length === 0) {
  process.exit(0);
}

console.log(`Formatting ${prettierFiles.length} staged file(s) with Prettier...`);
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
