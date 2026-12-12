import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pkg from "../package.json" with { type: "json" };

const cwd = mkdtempSync(join(tmpdir(), "gnani-consumer-"));
const options = { cwd, stdio: "inherit" };
try {
  // Release CI supplies the directory containing the exact artifacts it will upload.
  const archives = process.argv[2] ? resolve(process.argv[2]) : cwd;
  if (!process.argv[2]) execFileSync(process.execPath, ["scripts/pack-pair.mjs", archives]);
  execFileSync(
    "npm",
    [
      "install",
      "--ignore-scripts",
      "--prefer-offline",
      "--no-audit",
      "--no-fund",
      join(archives, `gnani-agents-${pkg.version}.tgz`),
      join(archives, `gnani-openai-agents-${pkg.version}.tgz`),
      ...Object.entries(pkg.peerDependencies).map(([name, range]) => `${name}@${range}`),
    ],
    options,
  );
  for (const statement of [
    "import * as pkg from 'gnani-agents'; import * as legacy from 'gnani-openai-agents';",
    "const pkg=require('gnani-agents'); const legacy=require('gnani-openai-agents');",
  ]) {
    execFileSync(
      process.execPath,
      [
        "-e",
        statement +
          `
      if (pkg.PACKAGE_NAME !== 'gnani-agents') throw Error('Unexpected package');
      for (const name of Object.keys(pkg)) {
        if (legacy[name] !== pkg[name]) throw Error('Different export: ' + name);
      }
    `,
      ],
      options,
    );
  }

  for (const ext of ["mts", "cts"]) {
    writeFileSync(
      join(cwd, `consumer.${ext}`),
      `
      import { GnaniSTT } from 'gnani-openai-agents';
      import type { GnaniSTT as Primary } from 'gnani-agents';
      const recognizer: Primary = new GnaniSTT({apiKey: 'offline'});
    `,
    );
  }
  execFileSync(
    process.execPath,
    [
      resolve("node_modules/typescript/bin/tsc"),
      "--module",
      "NodeNext",
      "--target",
      "ES2022",
      "--noEmit",
      "--skipLibCheck",
      "--strict",
      "consumer.mts",
      "consumer.cts",
    ],
    options,
  );
} finally {
  rmSync(cwd, { force: true, recursive: true });
}
