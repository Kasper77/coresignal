# Development workflow

## Automatic formatting before commits

The repository enables its Git pre-commit hook when you run `pnpm install`. The hook formats staged files supported by the repository's Prettier configuration and stages the formatted result before the commit is created.

If you clone the repository or change machines, run:

```bash
pnpm install
```

To format the entire repository manually:

```bash
pnpm format
```

To check formatting without changing files:

```bash
pnpm format:check
```

The Git hook is a convenience guard, not a replacement for CI. GitHub Actions continues to run `pnpm format:check` so formatting is verified even when hooks are bypassed or unavailable. Use `git commit --no-verify` only when there is a deliberate reason to bypass the local hook; CI will still enforce formatting.
