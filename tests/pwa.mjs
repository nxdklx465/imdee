import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = process.env.IMDEE_TEST_URL;
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const context = await browser.newContext({
    viewport: { width: 360, height: 780 },
  });
  // Compile lazy routes before connecting the first Next dev HMR socket.
  // Otherwise opening a second tab broadcasts a new webpack hash to the first.
  for (const path of [
    "/profile",
    "/",
    "/version.json",
    "/manifest.webmanifest",
    "/store/test",
    "/checkout/test",
    "/orders",
  ]) {
    assert.equal((await context.request.get(base + path)).status(), 200);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const errors = [];
  const actions = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /Content Security Policy/i.test(msg.text()))
      errors.push(msg.text().slice(0, 120));
  });
  page.on("response", (response) => {
    if (response.request().method() === "POST")
      actions.push(response.headers()["cache-control"]);
  });
  const first = await page.goto(base + "/profile");
  assert.match(first.headers()["cache-control"], /no-store/);
  const csp = first.headers()["content-security-policy"];
  assert.match(csp, /frame-ancestors 'none'/);
  const nonce = csp.match(/'nonce-([^']+)'/)[1];
  assert.equal(
    await page
      .locator("script[nonce]")
      .first()
      .evaluate((s) => s.nonce),
    nonce,
  );
  await page.getByText("คุณใช้เวอร์ชันล่าสุดแล้ว").waitFor();
  const manifests = await page
    .locator('link[rel="manifest"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  assert.deepEqual([...new Set(manifests)], ["/manifest.webmanifest"]);
  const manifest = await (
    await context.request.get(base + "/manifest.webmanifest")
  ).json();
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/");
  for (const icon of manifest.icons) {
    const response = await context.request.get(base + icon.src);
    assert.equal(response.status(), 200);
    const img = await response.body();
    assert.equal(img.readUInt32BE(16) + "x" + img.readUInt32BE(20), icon.sizes);
  }
  const sw = await context.request.get(base + "/sw.js");
  assert.match(sw.headers()["content-security-policy"], /connect-src 'self'/);
  assert.match(sw.headers()["cache-control"], /no-store/);
  await page.waitForFunction(
    async () =>
      (await navigator.serviceWorker.getRegistration())?.active?.state ===
      "activated",
  );
  const second = await page.goto(base + "/");
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller));
  assert.ok(!second.headers()["content-security-policy"].includes(nonce));
  console.log(
    "PASS manifest, icons, service worker, unique CSP nonces and no-store",
  );

  await page
    .getByRole("link", { name: /บ้านขนม/ })
    .first()
    .click();
  await page.getByText("จองถุง", { exact: false }).first().click();
  await page.locator("img[alt*=คิว]").waitFor();
  await page.locator("input[type=file]").setInputFiles("public/images/1.jpg");
  await page.getByAltText("ตัวอย่างสลิป").waitFor();
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  const checkout = page.url();
  assert.match(checkout, /\/checkout\//);
  const other = await context.newPage();
  await other.goto(base + "/profile");
  await other.getByText("คุณใช้เวอร์ชันล่าสุดแล้ว").waitFor();
  await context.route("**/version.json", (route) =>
    route.fulfill({
      json: { release: "36d5b682-48a5-4c6d-9218-7b9304f6e001" },
    }),
  );
  await other.getByText("ตรวจสอบการอัปเดต").click();
  await other.getByText("มีอิ่มดีเวอร์ชันใหม่").waitFor();
  await Promise.all([
    other.waitForEvent("load"),
    other.getByText("อัปเดตตอนนี้").click(),
  ]);
  await page.bringToFront();
  assert.equal(page.url(), checkout);
  assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
  assert.equal(await page.getByText("อัปเดตตอนนี้").count(), 0);
  await page.getByAltText("ตัวอย่างสลิป").waitFor();
  await other.close();
  await context.setOffline(true);
  await page.getByText("ไม่มีอินเทอร์เน็ต").waitFor();
  assert.equal(await page.getByAltText("ตัวอย่างสลิป").isVisible(), false);
  assert.equal(await page.locator("img[alt*=คิว]").isVisible(), false);
  const verified = page.waitForResponse(
    (response) => response.request().method() === "POST" && response.ok(),
  );
  await context.setOffline(false);
  await verified;
  await page.getByAltText("ตัวอย่างสลิป").waitFor();
  assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
  assert.equal(
    await page
      .locator("input[type=file]")
      .evaluate((input) => input.files[0]?.name),
    "1.jpg",
  );
  await page.getByRole("button", { name: "ส่งสลิปการชำระเงิน" }).click();
  await page.getByText(/ส่งสลิปแล้ว · รอร้านตรวจเงินเข้า/).waitFor();
  assert.ok(
    actions.length > 1 && actions.every((value) => /no-store/.test(value)),
    JSON.stringify(actions),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS update in a second tab preserves checkout, file selection and submission",
  );

  await context.setOffline(true);
  await page.getByText("ไม่มีอินเทอร์เน็ต").waitFor();
  assert.equal(
    await page.getByText(/ส่งสลิปแล้ว · รอร้านตรวจเงินเข้า/).isVisible(),
    false,
  );
  const fallback = await page.goto(checkout);
  assert.equal(fallback.status(), 503);
  assert.match(fallback.headers()["cache-control"], /no-store/);
  await page.getByText("เชื่อมต่ออิ่มดีไม่ได้").waitFor();
  assert.doesNotMatch(
    await page.content(),
    /#NP-|data:image|payment-slips|<script/,
  );
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  console.log(
    "PASS offline checkout is generic, with no Cache Storage entries",
  );
} finally {
  await browser.close();
}
