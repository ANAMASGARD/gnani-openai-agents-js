# Releasing gnani-openai-agents

There is no automatic publish on push, tag creation or package build.
The 0.1.0 candidate is unpublished. See the [validated digest](validation.md).

1. Start from a clean main commit with green CI. Follow the
   [packed acceptance steps](validation.md). Keep the archive that passed.
   Inspect `tar -tzf gnani-openai-agents-0.1.0.tgz` and record its SHA-256.
   Stop on any failed model, transport, consumer check or digest mismatch.
2. Check the npm name again. A registry 404 does not reserve it. Confirm
   the publishing identity and access using `npm whoami`. If a first
   publication requires an authenticated maintainer, follow the current
   [npm publication instructions](https://docs.npmjs.com/cli/v11/commands/npm-publish/)
   with account 2FA and the verified .tgz as input. Keep npm credentials out of GitHub.
3. When npm allows it, configure
   [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) for
   `ANAMASGARD/gnani-openai-agents-js`, workflow `publish.yml`, environment
   `npm`. Register it when ready to publish because validation can expire.
4. For an OIDC release, manually dispatch **Publish to npm** on main with the
   verified digest and the live-test confirmation. Review the commit and
   artifact before approving the protected npm environment. The validation
   job builds and tests on the selected commit. The only job with an OIDC
   permission downloads the same run's archive and enforces the entered
   digest before uploading. Never publish a version twice.
5. After the registry reports success, verify the registry integrity and
   download the exact version in clean consumers with all five installers.
   Compare bytes, repeat the consumer checks and verify provenance. Only then
   tag the validated commit and create the corresponding GitHub release.
