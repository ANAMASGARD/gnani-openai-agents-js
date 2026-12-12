# Validation of the original 0.1.0 build

The results and digest below belong to the original distribution before the
rename. The `gnani-agents` archive has its own digest and must be tested separately.

Checked on 12 December 2026. The tested package source is
[2b8a9d3](https://github.com/ANAMASGARD/gnani-openai-agents-js/commit/2b8a9d36f9485ec693bd5877410652cdffc8a8a8).
The final release-preparation commit only changes repository documentation and
the manual publish workflow. The digest below identifies the actual tested bytes.

| Evidence                                                                                          | Result                                                                                                                                   |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [CI](https://github.com/ANAMASGARD/gnani-openai-agents-js/actions/runs/48975166732)               | Passed. Clean npm install, Biome, strict TypeScript, Vitest, build, example types, publint, Are the Types Wrong, pack and clean imports. |
| [Packed consumers](https://github.com/ANAMASGARD/gnani-openai-agents-js/actions/runs/48975168227) | Passed in GitHub Actions. Downloaded artifact matched local bytes.                                                                       |
| Offline suite                                                                                     | 40 tests passed. V8 measured 91.71% statements, 88.14% branches, 97.67% functions and 94.28% lines.                                      |
| Local registry                                                                                    | npm, pnpm, Yarn node_modules, Yarn PnP, Bun and Deno installed the archive. See the [runtime matrix](compatibility.md).                  |
| Archive                                                                                           | 17,876 bytes packed, 58,789 unpacked. Seven files comprising the two builds, two declarations, README, MIT license and package manifest. |
| SHA-256                                                                                           | `5b2dc80b6575f53f4064754bd8d4ce6d753413645f64e4218cbea9ddfdd5d112`                                                                       |

## Authenticated acceptance

With network tests explicitly enabled, the local machine ran 24 live checks
in the clean Node 24 npm consumer. Only the Gnani key was extracted from the
authorized environment file. Test clients used no OpenAI key. Runner tracing
was disabled and the live fetch guard rejected destinations outside the Gnani
API. Requests ran serially with spacing and no automatic test reruns.

| Tests      | Observed result                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Evon (5)   | Passed normal chat and session recall, streamed text and usage, function result replay, Zod-validated JSON and agent handoff.   |
| Prisma (9) | Passed English and Hindi over REST and WebSocket on v2.5 and v3.0. The additional v3.0 automatic language check reported Hindi. |
| Timbre (7) | Both models returned PCM over REST, SSE and WebSocket. v3.0 also returned WAV for tagged input.                                 |
| Voice (3)  | Buffered English, buffered Hindi and a streamed English conversation with two distinct turns passed.                            |

A further seven checks per runtime configuration passed with pnpm, Yarn in
each mode, native Bun, native Deno, Node 22.12 and Node 26. These cover an
Evon answer, six synthesis paths and four recognition paths by reusing the
synthesized speech. Three standalone cancellation checks passed for a pending
Prisma input and interrupted Timbre SSE and WebSocket playback.

An independent, local Whisper large-v3-turbo transcription of ten synthetic
outputs from the implementation tests recovered the Mumbai greeting from all
six Timbre paths, Tokyo in English, Delhi in Hindi and the ordered Tokyo and
Paris answers. This checks intelligibility of these samples. It does not
establish word error rates, accent quality or pronunciation across the catalog.

## Failure and integration boundaries

- Offline cases cover bad configuration, 401, 429, 500, timeout, retry count,
  malformed data, premature EOF, rejected settings, concurrent conversations,
  cancellation and bounded audio consumption. The loopback fixture verifies
  delayed final delivery and abnormal WebSocket closure.
- The JS and TS chat examples and the buffered, REST and SSE audio examples
  also ran against HTTP fixtures. The Next.js handler was type-checked and
  invoked with mock requests, including a 401. No Next.js deployment was made.
- A separate launch with a dummy key and no opt-in exited before inference.
  No key, real conversations or generated audio are included in the package.
- Scope excludes exhaustive voice and language permutations, every compressed
  format, physical microphone devices, telephony and long-duration load tests.
  This report covers the prepublication checks.

## Reproduce on a server

Run `npm ci && npm run check && npm run test:pack`. As a separate step with
a billable test key, set `GNANI_API_KEY` through your secret manager, remove
`OPENAI_API_KEY`, and set `GNANI_LIVE_TESTS=1` for the intended command only.

```sh
GNANI_LIVE_TESTS=1 npm run test:live
GNANI_LIVE_TESTS=1 node tests/integration/cancellation.mjs
```

For release verification use the packed harness instead. It runs the Node
acceptance suite, cancellation and the representative tests on the other
installers. Avoid running the two approaches concurrently. See
[compatibility](compatibility.md) for prerequisites.

```sh
npm pack
GNANI_LIVE_TESTS=1 npm run test:compat -- ./gnani-agents-*.tgz
sha256sum gnani-agents-*.tgz
```

To retain synthetic WAVs for independent listening in standalone tests,
set `GNANI_OUTPUT_DIR` to an existing private directory outside the checkout.
Review failures before repeating requests. Normal CI has no live credentials.

## First short-name publication

[CI for 1ea392c](https://github.com/ANAMASGARD/gnani-openai-agents-js/actions/runs/48992444299)
and [packed consumer tests](https://github.com/ANAMASGARD/gnani-openai-agents-js/actions/runs/48992445159)
passed. The [public gnani-agents 0.1.0 archive](https://www.npmjs.com/package/gnani-agents/v/0.1.0)
matched the CI artifact byte for byte. Its SHA-256 is
`2cc5cb67e7a6cb64a40f17195125e88a4b6ee0cd5072b396f401155f3aa8f1ac`.
The initial publication used npm CLI authentication. Its 27 live checks
passed on the packed npm install. The original 0.1.0 JavaScript builds
and declarations match after substituting the package name.
