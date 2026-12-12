# Development

Use Node 24 and npm. Run `npm ci`, `npm run format`, `npm run check` and
`npm run test:pack`. The last command installs a tarball in a temporary directory.
Keep model calls out of regular tests. Use synthetic audio for live verification.
Never commit keys, recordings or private transcripts. Sign off commits with `git commit -s`.

The default suite uses mocks and no live key. Run the
[compatibility harness](docs/compatibility.md) for consumer changes.
Authenticated checks incur costs and require [explicit opt-in](docs/validation.md).
Follow the [release guide](docs/releasing.md) for public distribution.
