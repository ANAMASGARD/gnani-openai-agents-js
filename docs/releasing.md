# Releasing Gnani Agents

`gnani-agents` is the primary npm package. `gnani-openai-agents` remains
available for existing applications. Both 0.1.0 archives are already public
and immutable. Subsequent releases use one implementation. The longer
package re-exports the primary package and pins its exact version.

1. Bump the version once in `package.json` and update `package-lock.json`.
   CI checks both names on every push to main. Publishing requires a separate
   release approval.
2. Run **Packed consumers** on that same green commit. Download its two
   archives and `SHA256SUMS`. Check the hashes with `sha256sum --check SHA256SUMS`
   and inspect both archives. Run the [live checks](validation.md) with the
   primary archive. The workflow also tests both archives installed together,
   including export identity and ESM and CommonJS declarations.
3. Both packages use [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
   for `ANAMASGARD/gnani-openai-agents-js`, workflow `publish.yml`, protected
   environment `npm`. Keep npm credentials out of GitHub.
4. Manually dispatch **Publish to npm** on the verified main commit with
   both digests and the live-test confirmation. Review the commit and
   artifacts before approving the deployment. Only the publishing job can
   obtain an OIDC token. It checks both hashes before publishing the primary
   package followed by the compatibility package.
5. The two registry writes are separate. If one fails, inspect the registry
   before retrying. Never replace a published version. Verify each public
   download, its provenance and its installation before tagging a release.
