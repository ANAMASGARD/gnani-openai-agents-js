import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pkg from "../package.json" with { type: "json" };

const destination = resolve(process.argv[2] ?? ".");
const compatibility = mkdtempSync(join(tmpdir(), "gnani-compat-package-"));
function pack(cwd) {
  execFileSync("npm", ["pack", "--ignore-scripts", "--silent", "--pack-destination", destination], {
    cwd,
    stdio: "inherit",
  });
}

try {
  pack(process.cwd());
  // Keep the original entry points, but load the primary package's one implementation.
  const { scripts, devDependencies, ...metadata } = pkg;
  const manifest = {
    ...metadata,
    name: "gnani-openai-agents",
    description: "Compatibility exports for gnani-agents",
    dependencies: { [pkg.name]: pkg.version },
  };
  writeFileSync(join(compatibility, "package.json"), JSON.stringify(manifest, null, 2));
  copyFileSync("LICENSE", join(compatibility, "LICENSE"));
  writeFileSync(
    join(compatibility, "README.md"),
    "# Gnani Agents\n\nKeep existing imports from `gnani-openai-agents`. This package loads the " +
      "matching version of [gnani-agents](https://www.npmjs.com/package/gnani-agents). " +
      "Use `gnani-agents` for new projects.\n",
  );
  const dist = join(compatibility, "dist");
  mkdirSync(dist);
  for (const file of ["index.mjs", "index.d.mts", "index.d.cts"]) {
    writeFileSync(join(dist, file), 'export * from "gnani-agents";\n');
  }
  writeFileSync(join(dist, "index.cjs"), 'module.exports = require("gnani-agents");\n');
  pack(compatibility);
} finally {
  rmSync(compatibility, { recursive: true, force: true });
}
