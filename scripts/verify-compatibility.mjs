import { spawn } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pkg from "../package.json" with { type: "json" };
import { mockSpeech } from "./mock-server.mjs";
import { registry } from "./registry.mjs";

const root = mkdtempSync(join(tmpdir(), "gnani-compat-"));
const archive = resolve(process.argv[2] ?? `${pkg.name}-${pkg.version}.tgz`);
const live = process.env.GNANI_LIVE_TESTS === "1";
const options = process.argv.slice(3);
const supported = ["minimum", "npm", "pnpm", "yarn", "pnp", "bun", "deno"];
if (options.some((manager) => !supported.includes(manager))) throw new Error("Unknown installer");
const managers = options.length ? options : supported;
if (live && !process.env.GNANI_API_KEY) throw new Error("Missing GNANI_API_KEY");
const local = await registry(root, archive);
const mock = await mockSpeech();
const env = {
  HOME: root,
  PATH: process.env.PATH,
  LANG: "C.UTF-8",
  CI: "true",
  DENO_DIR: join(root, "deno-cache"),
  npm_config_registry: local.url,
  NPM_CONFIG_REGISTRY: local.url,
};
const write = (cwd, file, contents) =>
  writeFileSync(
    join(cwd, file),
    typeof contents === "string" ? contents : JSON.stringify(contents),
  );
function run(cwd, command, args, extra = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...env, ...extra },
      stdio: "inherit",
      timeout: 180000,
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args[0]} failed: ${code}`)),
    );
  });
}
async function verify(manager) {
  console.log("Checking", manager);
  const cwd = join(root, manager);
  mkdirSync(cwd);
  cpSync("tests/compatibility", cwd, { recursive: true });
  copyFileSync(join(cwd, "consumer.ts"), join(cwd, "consumer.cts"));
  cpSync("tests/integration", join(cwd, "integration"), { recursive: true });
  const yarn = manager === "yarn" || manager === "pnp";
  const deno = manager === "deno",
    bun = manager === "bun",
    min = manager === "minimum";
  const dependencies = { [pkg.name]: pkg.version, ...pkg.peerDependencies, ...pkg.dependencies };
  if (min)
    for (const [name, value] of Object.entries(dependencies))
      dependencies[name] = value.replace(/^\^/, "");
  write(cwd, "package.json", {
    name: "consumer",
    private: true,
    type: "module",
    dependencies: deno ? {} : dependencies,
    ...(!deno && { devDependencies: { typescript: "5.9.3", "@types/node": "24.19.5" } }),
  });
  write(cwd, ".npmrc", `registry=${local.url}/\n`);
  write(cwd, "tsconfig.json", {
    compilerOptions: {
      target: "ES2022",
      strict: true,
      module: "NodeNext",
      skipLibCheck: true,
      noEmit: true,
    },
    include: ["consumer.ts", "consumer.cts"],
  });
  if (yarn) {
    write(
      cwd,
      ".yarnrc.yml",
      [
        `nodeLinker: ${manager === "pnp" ? "pnp" : "node-modules"}`,
        "enableScripts: false",
        `npmRegistryServer: ${local.url}`,
        "unsafeHttpWhitelist: ['127.0.0.1']",
        "enableImmutableInstalls: false",
        "npmMinimalAgeGate: 0",
      ].join("\n"),
    );
    await run(cwd, "yarn", ["install"]);
  } else if (deno) {
    write(cwd, "deno.json", { nodeModulesDir: "auto", minimumDependencyAge: 0 });
    await run(cwd, "deno", [
      "add",
      "--minimum-dependency-age=0",
      "--quiet",
      ...Object.entries(dependencies).map(([name, v]) => `npm:${name}@${v}`),
    ]);
  } else if (bun) await run(cwd, "bun", ["install", "--ignore-scripts", "--registry", local.url]);
  else if (manager === "pnpm") {
    write(cwd, "pnpm-workspace.yaml", "minimumReleaseAge: 0\n");
    await run(cwd, "pnpm", ["install", "--ignore-scripts", "--reporter=append-only"]);
  } else await run(cwd, "npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit"]);
  const command = deno ? "deno" : bun ? "bun" : yarn ? "yarn" : "node";
  const args = yarn
    ? ["node"]
    : deno
      ? [
          "run",
          "--cached-only",
          "--allow-env",
          "--allow-read=.",
          "--allow-sys=hostname",
          `--allow-net=127.0.0.1${live ? ",api.vachana.ai" : ""}`,
        ]
      : [];
  const execute = (file, extra = {}, params = []) =>
    run(cwd, command, [...args, file, ...params], extra);
  await execute("consumer.mjs", {}, [mock.url]);
  if (!deno) await execute("consumer.cjs");
  if (deno) await run(cwd, "deno", ["check", "consumer.ts"]);
  else if (yarn) await run(cwd, "yarn", ["tsc"]);
  else await run(cwd, "node", ["node_modules/typescript/bin/tsc"]);
  await execute("consumer.ts");
  if (manager === "npm") {
    for (const executable of process.env.GNANI_NODE_RUNTIMES?.split(":") ?? []) {
      await run(cwd, executable, ["--version"]);
      await run(cwd, executable, ["consumer.mjs", mock.url]);
      await run(cwd, executable, ["consumer.cjs"]);
      await run(cwd, executable, ["--experimental-strip-types", "consumer.ts"]);
    }
  }
  if (live && !min) {
    const suites =
      manager === "npm" ? ["evon", "prisma", "timbre", "voice", "cancellation"] : ["runtime"];
    for (const suite of suites)
      await execute(`integration/${suite}.mjs`, {
        GNANI_LIVE_TESTS: "1",
        GNANI_API_KEY: process.env.GNANI_API_KEY,
        OPENAI_AGENTS_DISABLE_TRACING: "1",
      });
  }
  console.log("PASS", manager);
}
try {
  for (const manager of managers) await verify(manager);
} finally {
  mock.close();
  local.close();
  rmSync(root, { recursive: true, force: true });
}
