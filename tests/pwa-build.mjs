import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = process.env.IMDEE_TEST_URL;
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  context.on("page", (page) => {
    page.on("pageerror", (e) => errors.push(e.name));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 100));
    });
  });
  const page = await context.newPage();
  const check = page.waitForResponse(base + "/version.json");
  const first = await page.goto(base);
  const headers = first.headers();
  assert.match(headers["strict-transport-security"], /max-age=31536000/);
  assert.equal(headers["x-frame-options"], "DENY");
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["referrer-policy"], "no-referrer");
  assert.match(headers["cache-control"], /no-store/);
  const policy = headers["content-security-policy"];
  assert.match(policy, /script-src [^;]*'nonce-[^']+' 'strict-dynamic'/);
  assert.doesNotMatch(policy, /script-src [^;]*unsafe-|ws:\/\//);
  assert.match(policy, /worker-src 'self';/);
  const version = await check;
  assert.match(version.headers()["cache-control"], /no-store/);
  assert.equal((await version.json()).release, process.env.IMDEE_TEST_RELEASE);
  // With no LINE credentials the application must stay signed out.
  await page.getByText("ลองอีกครั้ง").waitFor();
  assert.equal(await page.locator("nav").count(), 0);
  assert.equal(await page.getByText("อัปเดตตอนนี้").count(), 0);
  await page.waitForFunction(
    async () =>
      (await navigator.serviceWorker.getRegistration())?.active?.state ===
      "activated",
  );
  console.log(
    "PASS production build ID, security headers, service worker and closed login",
  );

  const checkout = await context.newPage();
  const checkoutUrl = base + "/checkout/test";
  const res = await checkout.goto(checkoutUrl);
  assert.match(res.headers()["cache-control"], /no-store/);
  assert.notEqual(res.headers()["content-security-policy"], policy);
  await checkout.getByText("ลองอีกครั้ง").waitFor();
  assert.ok(
    await checkout.evaluate(() => !!navigator.serviceWorker.controller),
  );
  const origin = await checkout.evaluate(() => performance.timeOrigin);
  await page.route("**/version.json", (route) =>
    route.fulfill({
      json: { release: "9585c04a-7ed6-4f00-8d51-48d3fb0a7905" },
    }),
  );
  await page.bringToFront();
  await page.reload();
  await page.getByText("อัปเดตตอนนี้").waitFor();
  await page.unroute("**/version.json");
  const reload = page.waitForResponse(base + "/version.json");
  await page.getByText("อัปเดตตอนนี้").click();
  assert.equal(
    (await (await reload).json()).release,
    process.env.IMDEE_TEST_RELEASE,
  );
  await page.getByText("ลองอีกครั้ง").waitFor();
  assert.equal(await page.getByText("อัปเดตตอนนี้").count(), 0);
  await checkout.bringToFront();
  assert.equal(checkout.url(), checkoutUrl);
  assert.equal(await checkout.evaluate(() => performance.timeOrigin), origin);
  assert.equal(await checkout.getByText("อัปเดตตอนนี้").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS production update reloads only the requesting tab, no false update after reload",
  );
} finally {
  await browser.close();
}
