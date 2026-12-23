// Run against a fresh local demo server only.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  await page.goto(process.env.IMDEE_TEST_URL);

  const widths = async (section) => {
    for (const width of [320, 360, 390, 428, 448]) {
      await page.setViewportSize({ width, height: 844 });
      const size = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      assert.equal(size, width, section + " overflow at " + width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  const click = (t) => page.getByText(t, { exact: false }).first().click();
  const role = async (r) => {
    await page.locator("nav a[href='/profile']").click();
    await page.getByLabel("จำลองบทบาท").waitFor();
    await widths("profile");
    await page.getByLabel("จำลองบทบาท").selectOption(r);
  };
  const today = () =>
    new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const thaiTime = () =>
    new Date(Date.now() + 7 * 3600000).toISOString().slice(11, 16);
  const addFood = async () => {
    await page.fill("textarea[name=allergens]", "แป้งสาลี นม ไข่");
    await page.fill("input[name=best_before]", today());
    await page.fill("textarea[name=storage_instructions]", "เก็บในกล่องปิด");
    await page.fill("input[name=end]", "23:59");
  };
  if (thaiTime() >= "20:00") {
    // No time bypass: make a real, later pickup window via the merchant form.
    await page.getByText("ถุงใกล้คุณ").waitFor();
    assert.equal(await page.getByText("บ้านขนม สนามจันทร์").count(), 0);
    await role("merchant");
    await page.getByRole("button", { name: /เพิ่มถุงใหม่/ }).click();
    await page.fill("input[name=title]", "ขนมปังอบสดคละรส");
    await page.fill("input[name=description]", "ขนมปัง");
    await page.fill("input[name=original]", "159");
    await page.fill("input[name=discount]", "69");
    await page.fill("input[name=quantity]", "3");
    await addFood();
    await page.locator("dialog[open]").getByText("บันทึก").click();
    await page.getByLabel("เพิ่มจำนวน").first().waitFor();
    await role("customer");
  }
  if (thaiTime() < "20:00") {
    await page.getByRole("button", { name: "ถนนทรงพล" }).click();
    assert.equal(await page.locator("article a").count(), 1);
    await page.getByRole("button", { name: "ทั้งหมด" }).click();
    await page.getByLabel("ค้นหาร้านหรืออาหาร").fill("ซูชิ");
    await page.getByText("ซูชิ ทรงพล").waitFor();
    await page.getByLabel("ค้นหาร้านหรืออาหาร").clear();
  }
  await page.getByLabel("บันทึก ขนมปังอบสดคละรส").click();
  await page.locator("nav a[href='/favorites']").click();
  await page.waitForURL("**/favorites");
  await page.getByText("บ้านขนม สนามจันทร์").waitFor();
  await widths("favorites");
  await page.getByRole("link", { name: /บ้านขนม/ }).click();
  await page.waitForURL("**/store/*");
  await page.getByText(/แป้งสาลี นม ไข่/).waitFor();
  await page.getByText("ควรบริโภคก่อน").waitFor();
  await page.getByText("วิธีเก็บรักษา").waitFor();
  await widths("detail");
  await click("จองถุง");
  await click("ยกเลิกการจอง");
  await click("ยืนยันยกเลิกการจอง");
  await click("ประวัติ (1)");
  await click("จองอีกครั้ง");
  await click("จองถุง");
  await page.locator("img[alt*=คิว]").waitFor();
  await widths("checkout");
  await page.locator("input").setInputFiles({
    name: "wrong.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("invalid image"),
  });
  await page.getByRole("button", { name: "ส่งสลิปการชำระเงิน" }).click();
  await page.getByText(/รูปภาพไม่ถูกต้อง/).waitFor();
  await page.locator("input").setInputFiles("public/images/1.jpg");
  await page.getByRole("button", { name: "ส่งสลิปการชำระเงิน" }).click();
  await page.getByText(/ส่งสลิปแล้ว · รอร้านตรวจเงินเข้า/).waitFor();
  assert.equal(await page.getByText(/ยื่นให้/).count(), 0);
  await widths("orders");
  await role("merchant");
  await page.getByText("ตรวจสอบสลิป").waitFor();
  await widths("merchant");
  await click("ตรวจสอบสลิป");
  assert.equal(await page.getByText(/ยืนยันลูกค้า/).count(), 0);
  await page.locator("dialog img").waitFor();
  await page.locator("dialog[open] button").click();
  page.on("dialog", (d) => (d.type() === "confirm" ? d.accept() : d.dismiss()));
  await page.getByRole("button", { name: "ปฏิเสธสลิป", exact: true }).click();
  const confirmReject = page.getByRole("button", { name: "ยืนยันปฏิเสธสลิป" });
  assert.equal(await confirmReject.isDisabled(), true);
  await page.locator("dialog[open] textarea").fill("ยอดไม่ตรงกับรายการ");
  await confirmReject.click();
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await role("customer");
  await click("การจองของฉัน");
  await page.getByText(/ยอดไม่ตรงกับรายการ/).waitFor();
  await click("ตรวจเวลาและส่งหลักฐานใหม่");
  await page.getByText(/อย่าโอนเงินซ้ำ/).waitFor();
  assert.equal(await page.locator("img[alt*=คิว]").count(), 0);
  await page.locator("input").setInputFiles("public/images/2.jpg");
  await page.getByRole("button", { name: "ส่งหลักฐานใหม่", exact: true }).click();
  await page
    .getByText(/รอร้านตรวจเงินเข้า/)
    .first()
    .waitFor();
  await role("merchant");
  await click("ยืนยันตรวจเงินเข้าแล้ว");
  await page.getByText("ตรวจเงินเข้าแล้ว", { exact: true }).waitFor();
  await role("customer");
  await click("การจองของฉัน");
  await page.getByText(/ร้านตรวจเงินเข้าแล้ว/).waitFor();
  await page.getByText(/ยื่นให้/).first().waitFor();
  await role("merchant");
  await click("รอรับของ");
  await click("ยืนยันลูกค้า");
  await page.getByText(/รับแล้ว .1/).waitFor();
  await page.getByLabel("เพิ่มจำนวน").first().click();
  await page.getByText("3", { exact: true }).first().waitFor();
  await page.getByRole("button", { name: /เพิ่มถุงใหม่/ }).click();
  await page.fill("input[name=title]", "ขนมทดสอบ");
  await page.fill("input[name=description]", "ขนมปัง");
  await page.fill("input[name=original]", "99");
  await page.fill("input[name=discount]", "45");
  assert.equal(
    await page
      .locator("dialog[open] form")
      .evaluate((form) => form.checkValidity()),
    false,
  );
  await addFood();
  await page.locator("dialog[open]").getByText("บันทึก").click();
  await page.getByText("ขนมทดสอบ").waitFor();
  await role("admin");
  await page.getByRole("cell", { name: "฿58.65" }).waitFor();
  await widths("admin");
  await page.getByRole("button", { name: /บ้านขนม/ }).click();
  await page.fill("input[name=name]", "บ้านขนม ทดลอง");
  await page.fill("input[name=phone]", "0000000000");
  await page.locator("dialog[open]").getByText("บันทึก").click();
  await page.getByText("บ้านขนม ทดลอง").first().waitFor();
  await role("customer");
  await click("การจองของฉัน");
  await page.getByText("1 มื้อ").waitFor();
  await page.getByText("฿90").waitFor();
  await page.locator("nav a[href='/']").click();
  await page
    .getByRole("link", { name: /บ้านขนม/ })
    .first()
    .click();
  await click("จองถุง");
  await page.locator("img[alt*=คิว]").waitFor();
  await page.locator("input").setInputFiles("public/images/1.jpg");
  await page.getByRole("button", { name: "ส่งสลิปการชำระเงิน" }).click();
  await page.getByText(/ส่งสลิปแล้ว · รอร้านตรวจเงินเข้า/).waitFor();
  await role("admin");
  await page.getByRole("button", { name: /#NP-/ }).click();
  await click("เปิดหลักฐาน");
  await page.locator("dialog[open] img").waitFor();
  await page.locator("dialog[open] textarea").fill("ตรวจไม่พบยอดในฐานทดสอบ");
  await click("ไม่พบเงินเข้า");
  await page.getByText("รายการรอตรวจสอบ (0)").waitFor();
  await page.getByRole("cell", { name: "฿58.65" }).waitFor();
  console.log("PASS admin audit, resolution and unchanged payout");
  await role("merchant");
  await page.locator("nav a[href='/']").click();
  await page
    .getByRole("link", { name: /บ้านขนม/ })
    .first()
    .click();
  const blocked = page.getByRole("button", { name: /เจ้าของร้านจองถุง/ });
  await blocked.waitFor();
  assert.equal(await blocked.isDisabled(), true);
  await page.getByLabel("กลับ", { exact: true }).click();
  if (thaiTime() < "20:00") {
    await page.getByRole("link", { name: /ละมุน/ }).first().click();
    await click("จองถุง");
    await page.locator("img[alt*=คิว]").waitFor();
  }
  console.log(
    "OK: owner rules, rejection, resubmission, food details, reserve, upload, verification, pickup, stock, listing, admin, payout, impact",
  );
} finally {
  await browser.close();
}
