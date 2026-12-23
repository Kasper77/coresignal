import { chmodSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

if (process.env.CI === 'true') {
  process.exit(0);
}

let repositoryRoot;
try {
  repositoryRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
    encoding: 'utf8',
  }).trim();
} catch {
  console.log('Skipping Git hook setup outside a Git working tree.');
  process.exit(0);
}

process.chdir(repositoryRoot);
const hookPath = '.githooks/pre-commit';
if (!existsSync(hookPath)) {
  console.warn(`Git hook setup skipped: ${hookPath} was not found.`);
  process.exit(0);
}

chmodSync(hookPath, 0o755);
execFileSync('git', ['config', 'core.hooksPath', '.githooks']);
console.log('Git pre-commit formatting hook enabled.');
