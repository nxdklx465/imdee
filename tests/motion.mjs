// Measures browser callback intervals only. Real panel FPS depends on the device.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await page.goto(process.env.IMDEE_TEST_URL);
  await page.locator("article").first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  await page.waitForTimeout(500);
  for (const width of [320, 360, 390, 428, 448]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const measurements = await page.evaluate(async () => {
    const track = async (action) => {
      const timestamps = [];
      let start;
      do {
        const now = await new Promise(requestAnimationFrame);
        start ??= now;
        timestamps.push(now);
        action((now - start) / 3000);
      } while (timestamps.at(-1) - start < 3000);
      const gaps = timestamps
        .slice(1)
        .map((t, i) => t - timestamps[i])
        .sort((a, b) => a - b);
      return {
        callbacksPerSecond: Math.round(
          (gaps.length * 1000) / (timestamps.at(-1) - start),
        ),
        p95ms: +gaps[Math.floor(gaps.length * 0.95)].toFixed(2),
        over16_8ms: gaps.filter((t) => t > 16.8).length,
      };
    };
    const height = document.documentElement.scrollHeight - innerHeight;
    const scroll = await track((t) =>
      scrollTo(0, (height * (1 - Math.cos(4 * Math.PI * t))) / 2),
    );
    const sheet = document.querySelector("dialog.sheet");
    const button = document.querySelector('button[aria-label="ตัวกรอง"]');
    const filters = await track((t) => {
      if (t >= 1 || Math.floor(t * 6) % 2) {
        if (sheet.open) sheet.close();
      } else if (!sheet.open) button.click();
    });
    return { scroll, filters };
  });
  console.log("requestAnimationFrame · Edge · mobile viewport", measurements);
  const art = page.locator(".market-art");
  const bounds = await art.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const waitForRise = () =>
    page.waitForFunction(
      () =>
        new DOMMatrix(
          getComputedStyle(document.querySelector(".mascot")).transform,
        ).f < -10 &&
        Number(
          getComputedStyle(document.querySelector(".bag-shadow")).opacity,
        ) < 0.25,
      undefined,
      { timeout: 1800 },
    );
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 48, y, { steps: 5 });
  await page.waitForFunction(
    () => {
      const bag = new DOMMatrix(
        getComputedStyle(document.querySelector(".mascot")).transform,
      );
      return bag.e > 8 && bag.a > 1.05;
    },
    undefined,
    { timeout: 1800 },
  );
  await page.mouse.up();
  await waitForRise();
  await page.waitForFunction(
    () => {
      const bag = new DOMMatrix(
        getComputedStyle(document.querySelector(".mascot")).transform,
      );
      return (
        Math.abs(bag.e) < 0.05 && bag.f === 0 && Math.abs(bag.a - 1) < 0.001
      );
    },
    undefined,
    { timeout: 2200 },
  );
  await art.tap();
  await waitForRise();
  const favorite = page.locator(".favorite").first();
  await favorite.tap();
  await page.locator(".flying-heart").waitFor({ timeout: 1200 });
  await page
    .locator(".flying-heart")
    .waitFor({ state: "detached", timeout: 1500 });
  assert.equal(await favorite.getAttribute("aria-pressed"), "true");
  await favorite.tap();
  assert.equal(await page.locator(".flying-heart").count(), 0);

  const sheet = page.locator("dialog[open].sheet");
  await page.getByRole("button", { name: "ตัวกรอง", exact: true }).tap();
  await sheet.evaluate(async (el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  const box = await sheet.boundingBox();
  assert.ok(Math.abs(box.y + box.height - 844) < 1);
  const drag = async (distance) => {
    await page.mouse.move(190, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(190, box.y + 20 + distance, { steps: 8 });
    assert.ok(Math.abs((await sheet.boundingBox()).y - box.y - distance) < 1);
    await page.waitForTimeout(110);
    await page.mouse.up();
  };
  await drag(60);
  await page.waitForFunction(
    () => document.querySelector("dialog[open].sheet")?.style.translate === "",
    undefined,
    { timeout: 1800 },
  );
  assert.ok(Math.abs((await sheet.boundingBox()).y - box.y) < 1);
  await drag(box.height * 0.42);
  await sheet.waitFor({ state: "hidden", timeout: 1800 });
  console.log(
    "PASS drag, tap, gravity, settling, heart flight and sheet snap/dismiss",
  );
  await page.getByRole("button", { name: "ตัวกรอง", exact: true }).click();
  await page.getByText("ไม่เกิน ฿50").click();
  await page.getByText("ดูผลลัพธ์").click();
  await page.getByText("ครัวป้าอิ่ม").waitFor();
  const prices = await page.locator("article b").allTextContents();
  assert.ok(
    prices.length &&
      prices.every((text) => Number(text.replace(/[฿,]/g, "")) <= 50),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(
    () =>
      new DOMMatrix(
        getComputedStyle(document.querySelector(".mascot")).transform,
      ).isIdentity,
  );
  await art.tap();
  await page.waitForTimeout(130);
  assert.equal(
    await page
      .locator(".mascot")
      .evaluate(
        (el) => new DOMMatrix(getComputedStyle(el).transform).isIdentity,
      ),
    true,
  );
  await favorite.tap();
  assert.equal(await page.locator(".flying-heart").count(), 0);
  assert.equal(
    await page
      .locator(".mascot")
      .evaluate((e) => getComputedStyle(e).animationName),
    "none",
  );
  console.log("OK: 320–448 px, budget and reduced motion");
} finally {
  await browser.close();
}
