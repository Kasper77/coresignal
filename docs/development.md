# Development workflow

## Formatting

Prettier is the repository's single formatting authority. Its rules live in `.prettierrc.json`, and `.prettierignore` contains the intentional exclusions.

After cloning the repository, run:

```sh
pnpm install
```

The install lifecycle installs a local Git `pre-commit` hook. On each commit, the hook:

1. Reads only added, copied, modified, or renamed files already staged for commit.
2. Refuses to proceed if one of those files also has unstaged edits, so it cannot accidentally stage unrelated work.
3. Runs the repository's installed Prettier version on those staged files.
4. Stages the formatting changes automatically.

The hook does not format the entire repository on every commit. Unsupported file types and files listed in `.prettierignore` are skipped by Prettier.

If the hook was not installed during setup, run `pnpm run prepare`. An existing non-CoreSignal pre-commit hook is never overwritten automatically.

## Useful commands

- `pnpm format:check` — check formatting across the repository; this is also enforced by CI.
- `pnpm exec prettier --write path/to/file` — format a specific file manually.
- `pnpm format` — format the repository (use deliberately; it can touch many files).

The pre-commit hook is a developer convenience, not a replacement for CI. CI remains the authoritative check for every pull request and push.
