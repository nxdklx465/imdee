// Exercise the actual Rust module and UI assets extracted from the signed APK.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { chromium } from "@playwright/test";

const jdk =
  process.env.JAVA_HOME ||
  join(process.env.ProgramFiles, "Android", "Android Studio", "jbr");
await mkdir(".demo", { recursive: true });
const dir = await mkdtemp(resolve(".demo/verify-android-"));
execFileSync(
  join(jdk, "bin", "jar.exe"),
  ["xf", resolve("artifacts/imdee-preview.apk"), "assets"],
  { cwd: dir },
);
const assets = join(dir, "assets");
const raw = await readFile(join(assets, "imdee.wasm"));
const wasm = (await WebAssembly.instantiate(raw, {})).instance.exports;
function command(input) {
  const data = new TextEncoder().encode(input);
  new Uint8Array(wasm.memory.buffer, wasm.input(), data.length).set(data);
  const n = wasm.dispatch(data.length);
  return new TextDecoder().decode(
    new Uint8Array(wasm.memory.buffer, wasm.output(), n),
  );
}
assert.equal(wasm.dispatch(4097), 0);
command("route:/store/3");
assert.equal(command("reserve"), "none");
command("plus");
assert.equal(command("review"), "review");
assert.equal(command("reserve"), "booked");
assert.equal(command("reserve"), "none");
const saved = command("snapshot");
command("restore:" + saved + saved);
assert.equal(command("snapshot"), saved);
assert.equal(command("review"), "none");
assert.equal(command("cancel:0"), "cancelled");
assert.equal(command("snapshot"), "");
command("query:<b>test</b>");
command("route:/");
assert.ok(command("page").includes("&lt;b&gt;test&lt;/b&gt;"));
console.log(
  "PASS compiled Rust: stock guard, duplicate confirmation, cancel, restore, escaping",
);

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(5500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const origin = "https://appassets.androidplatform.net";
  await p.route("**/*", (route) => {
    const uri = new URL(route.request().url());
    if (
      uri.origin !== origin ||
      !/^\/[a-zA-Z0-9/.-]+$/.test(uri.pathname) ||
      uri.pathname.includes("..")
    ) {
      errors.push("Unexpected request");
      return route.abort();
    }
    return route.fulfill({ path: join(assets, uri.pathname) });
  });
  const click = (key) =>
    p
      .locator('[data-act="' + key + '"]')
      .first()
      .click();
  await p.goto(origin + "/index.html");
  await p.locator("#launch").waitFor();
  await p.locator("#launch").waitFor({ state: "detached" });
  assert.equal(await p.locator("article").count(), 4);
  for (const width of [320, 360, 390, 428, 448]) {
    await p.setViewportSize({ width, height: 844 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await click("filter");
  await p.getByText("ไม่เกิน ฿50").click();
  await click("apply");
  assert.equal(await p.locator("article").count(), 1);
  await click("clear");
  await p.locator("input[type=search]").fill("ขนมปัง");
  await click("save");
  await p.locator("article a").first().click();
  await click("plus");
  await click("review");
  await p.getByText("รวม ฿138").waitFor();
  await click("reserve");
  await click("collect");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.reload();
  await p.getByText("จำลองการรับถุงสำเร็จ").waitFor();
  await p.locator('nav a[href="#/profile"]').click();
  await p.getByText("ประหยัด ฿180").waitFor();
  await p.getByText("ช่วยไว้ 2 มื้อ").waitFor();
  await click("ask-reset");
  await click("reset");
  await p.locator('nav a[href="#/favorites"]').click();
  assert.equal(await p.locator("article").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "PASS APK UI: launch, filters, favorites, review, saved impact, reset, reduced motion",
  );
} finally {
  await browser.close();
}
