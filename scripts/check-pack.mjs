import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cwd = mkdtempSync(join(tmpdir(), "gnani-consumer-"));
try {
  const file = execFileSync("npm", ["pack", "--silent", "--pack-destination", cwd], {
    encoding: "utf8",
  }).trim();
  execFileSync(
    "npm",
    [
      "install",
      "--prefix",
      cwd,
      "--ignore-scripts",
      "--prefer-offline",
      "--no-audit",
      "--no-fund",
      join(cwd, file),
      "@openai/agents@^0.23.2",
      "zod@^4.6.7",
    ],
    { cwd, stdio: "inherit" },
  );
  for (const statement of [
    "import * as pkg from 'gnani-openai-agents';",
    "const pkg=require('gnani-openai-agents');",
  ]) {
    execFileSync(
      process.execPath,
      [
        "-e",
        statement +
          "if(pkg.PACKAGE_NAME!=='gnani-openai-agents') throw Error('Unexpected exports')",
      ],
      { cwd, stdio: "inherit" },
    );
  }
} finally {
  rmSync(cwd, { force: true, recursive: true });
}
