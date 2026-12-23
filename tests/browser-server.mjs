import { mkdir, cp, mkdtemp, rm, appendFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";
import { fork } from "node:child_process";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { once } from "node:events";

// Run in a fresh workspace with no .env, no external credentials and a random loopback port.
const host = "127.0.0.1";
if (process.argv[2] === "serve") {
  const production = process.argv[3] === "pwa-build";
  process.env.NODE_ENV = production ? "production" : "development";
  process.env.NEXT_PUBLIC_TEST_PWA =
    process.argv[3] === "pwa" ? "true" : "false";
  process.env.NEXT_PUBLIC_DEV_BYPASS_LIFF = production ? "false" : "true";
  process.env.NEXT_TELEMETRY_DISABLED = "1";
  for (const k of Object.keys(process.env))
    if (/SUPABASE|PROMPTPAY|LINE_CHANNEL|LIFF_ID/.test(k))
      delete process.env[k];
  if (production) {
    // Compile an isolated production bundle without any credentials or demo login.
    const cli = createRequire(import.meta.url).resolve("next/dist/bin/next");
    const build = fork(cli, ["build", "--webpack"], { windowsHide: true });
    const [code] = await once(build, "exit");
    if (code !== 0) throw Error("Production test build failed");
  }
  const next = (await import("next")).default;
  const server = createServer();
  server.listen(0, host);
  await once(server, "listening");
  const { port } = server.address();
  const app = next({
    dev: !production,
    webpack: true,
    hostname: host,
    port,
    dir: process.cwd(),
  });
  await app.prepare();
  server.on("request", app.getRequestHandler());
  server.on("upgrade", app.getUpgradeHandler());
  process.once("disconnect", () => process.exit());
  process.send(port);
} else {
  const suite = process.argv[2];
  if (!["flow", "motion", "pwa", "pwa-build"].includes(suite))
    throw Error("Unknown test");
  await mkdir(".demo", { recursive: true });
  const dir = await mkdtemp(resolve(".demo", "browser-"));
  let server;
  try {
    for (const f of [
      "app",
      "lib",
      "components",
      "types",
      "public",
      "supabase",
      "package.json",
      "tsconfig.json",
      "postcss.config.mjs",
      "tailwind.config.mjs",
      "next.config.mjs",
      "proxy.ts",
    ])
      await cp(f, resolve(dir, f), { recursive: true });
    if (suite === "motion" || suite === "pwa")
      await appendFile(
        resolve(dir, "supabase/seed.sql"),
        "\nupdate public.surprise_bags set pickup_end_time='24:00';\n",
      );
    server = fork(new URL(import.meta.url), ["serve", suite], {
      cwd: dir,
      windowsHide: true,
    });
    const [port] = await Promise.race([
      once(server, "message"),
      once(server, "exit").then(() => {
        throw Error("Test server stopped");
      }),
    ]);
    process.env.IMDEE_TEST_URL = "http://" + host + ":" + port;
    if (suite === "pwa-build")
      process.env.IMDEE_TEST_RELEASE = (
        await readFile(resolve(dir, ".next/BUILD_ID"), "utf8")
      ).trim();
    await import("./" + suite + ".mjs");
  } finally {
    if (server?.connected) {
      const done = once(server, "exit");
      server.disconnect();
      await done;
    }
    if (dir.startsWith(resolve(".demo", "browser-")))
      await rm(dir, { recursive: true, force: true, maxRetries: 4 });
  }
}
