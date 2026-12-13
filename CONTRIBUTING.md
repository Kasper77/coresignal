# Contributing to CoreSignal

Fork the repository and create a topic branch from main. Use Node.js 24 and pnpm 10.22.0. Install dependencies with `pnpm install --frozen-lockfile`. Use a disposable local PostgreSQL database for integration tests. See [development](docs/development.md).

Run `pnpm format:check`, `pnpm lint`, `pnpm typecheck` and `pnpm test`. In your pull request, explain the change, list checks you ran and identify any skipped tests. Include regression coverage for behavior changes. Upstream CI does not run on pull requests. The maintainer reviews changes before merging.

Use synthetic examples. Leave credentials, provider output, unpublished drafts, real feed bodies and third-party media out of commits and PRs. Submit only material you can contribute under the [MIT license](LICENSE). See [security reporting](SECURITY.md) for sensitive findings.
