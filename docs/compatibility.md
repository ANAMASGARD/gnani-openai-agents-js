# Compatibility

Test host on 12 December 2026 was Fedora Linux 44, x86_64. npm 11.21.3 on
Node 24.24.0 built the package with TypeScript 7.0.2 and tsdown 0.23.10.
The source targets ES2022. All tested installations used the same local
registry archive. Recheck public installs after each release.

## Installers

| Client                    | Executed with                              | Module tests     | TypeScript                                         |
| ------------------------- | ------------------------------------------ | ---------------- | -------------------------------------------------- |
| npm 11.21.3               | Node 22.12.0, 22.24.0, 24.24.0 and 26.15.0 | ESM and CommonJS | Type checking on Node 24 and execution on all four |
| pnpm 11.25.0              | Node 24.24.0                               | ESM and CommonJS | Checked and executed                               |
| Yarn 4.19.0, node_modules | Node 24.24.0                               | ESM and CommonJS | Checked and executed                               |
| Yarn 4.19.0, Plug'n'Play  | Node 24.24.0                               | ESM and CommonJS | Checked and executed                               |
| Bun 1.4.0                 | Native Bun                                 | ESM and CommonJS | Checked with tsc and executed in Bun               |
| Deno 2.9.4                | Native Deno with npm dependencies          | ESM              | deno check and deno run                            |

JavaScript ESM consumers run a real Agents Runner with local HTTP fixtures and
a loopback WebSocket server. The fixture checks the auth header, exact frame
sizes, a late final after commit, all three synthesis transports, and a forced
disconnect. The CommonJS test loads exports and constructs a model.
The consumer type checker uses TypeScript 5.9.3 with strict NodeNext resolution
for .ts and .cts and checks literal output format inference. Yarn reports its
ESM loader as experimental. Node 22.12 needs `--experimental-strip-types` for
direct TypeScript execution. No flag is needed for the built JavaScript.

## Versions

| Dependency            | Tested floor and latest compatible at verification |
| --------------------- | -------------------------------------------------- |
| `@openai/agents` peer | 0.23.2                                             |
| `zod` peer            | 4.6.7                                              |
| `gnani-ai`            | 0.2.2                                              |
| `openai`              | 7.74.0                                             |

The minimum and range-based installs resolved the same direct versions.
The clean npm tree had one Agents SDK version and deduplicated Zod and
OpenAI packages. Recheck the matrix as new versions enter these ranges.
The tests cover Linux server runtimes, with no claim about browser bundles,
native mobile apps, edge isolates, Windows or macOS.

## Reproduce

Install the listed tools on PATH. Use Node 24 in the repository.

```sh
npm ci
npm run check
npm run pack:pair
npm run test:pack -- .
npm run test:compat -- ./gnani-agents-*.tgz
```

Optional trailing arguments select `minimum`, `npm`, `pnpm`, `yarn`, `pnp`,
`bun` or `deno`. Set `GNANI_NODE_RUNTIMES` to colon-separated absolute paths
to additional Node binaries for the npm consumer. For the hosted equivalent,
dispatch **Packed consumers** from main. This workflow has no publication job.

The harness creates a temporary Verdaccio 7.2.0 registry on loopback with an npm
read-through proxy. It compares the retrieved tarball byte for byte and installs
in separate temporary projects. Package age rules are relaxed only in these
projects because the locally created archive is brand new. In particular Deno
initially rejected it under the default 24-hour policy. Consumers can wait for
their configured minimum age after the public release.

Deno uses `nodeModulesDir: "auto"`. After `deno add`, the tested run uses
`--cached-only --allow-read=. --allow-env --allow-sys=hostname` and
`--allow-net=127.0.0.1` for fixtures. The live harness adds `api.vachana.ai`
to that host list. It passes a small isolated environment to the child.
For your own app, avoid exposing unrelated secrets and omit loopback if unused.
Use [the live test guide](validation.md) only if billable requests are intended.

## Live scope

The clean npm consumer on Node 24 ran the full English and Hindi suite.
With the same archive, pnpm, both Yarn modes, Bun, Deno, Node 22.12 and
Node 26 ran an English sample through Evon and both versions of all speech
transports. REST and WebSocket speech went back through the corresponding
Prisma model for a word check. SSE output was checked for valid sample
boundaries, duration and energy. Node 22.24 ran the simulated transport
suite. See [validation](validation.md) for the separate content checks.
