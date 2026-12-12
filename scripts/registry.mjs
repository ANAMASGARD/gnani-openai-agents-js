import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runServer } from "verdaccio";
import pkg from "../package.json" with { type: "json" };

// Register exactly one packed archive on loopback. No npm credentials or public write path.
export async function registry(root, archive) {
  const file = join(root, "config.yaml");
  writeFileSync(
    file,
    JSON.stringify({
      storage: join(root, "storage"),
      web: { enable: false },
      log: { type: "stdout", format: "pretty", level: "error" },
      uplinks: { npmjs: { url: "https://registry.npmjs.org/", timeout: "45s" } },
      packages: {
        [pkg.name]: { access: "$all", publish: "$all" },
        "**": { access: "$all", proxy: "npmjs" },
      },
    }),
  );
  const app = await runServer(file);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}`;
  const data = readFileSync(archive);
  const filename = `${pkg.name}-${pkg.version}.tgz`;
  const tarball = `${url}/${pkg.name}/-/${filename}`;
  const dist = {
    tarball,
    shasum: createHash("sha1").update(data).digest("hex"),
    integrity: `sha512-${createHash("sha512").update(data).digest("base64")}`,
  };
  try {
    const response = await fetch(`${url}/${pkg.name}`, {
      method: "PUT",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        _id: pkg.name,
        name: pkg.name,
        "dist-tags": { latest: pkg.version },
        versions: { [pkg.version]: { ...pkg, dist, _id: `${pkg.name}@${pkg.version}` } },
        _attachments: {
          [filename]: {
            content_type: "application/octet-stream",
            data: data.toString("base64"),
            length: data.length,
          },
        },
      }),
    });
    if (!response.ok) throw new Error(await response.text());
    const downloaded = await fetch(tarball);
    if (!data.equals(Buffer.from(await downloaded.arrayBuffer())))
      throw new Error("Registry byte mismatch");
    console.log("Verified local registry", dist.integrity);
    return { url, close: () => server.close() };
  } catch (error) {
    server.close();
    throw error;
  }
}
