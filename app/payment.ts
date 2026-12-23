"use server";
import { actor, cloud, rpc } from "@/lib/server";
import { demo } from "@/lib/config";
import { validate } from "@/lib/slip";
import type { Database } from "@/types/database";
import QRCode from "qrcode";
import payload from "promptpay-qr";
import sharp from "sharp";
import { mkdir, writeFile, unlink } from "node:fs/promises";

export async function reserveBag(
  token: string,
  id: string,
  quantity: number,
  request: string,
) {
  try {
    const p_user_id = await actor(token);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2)
      return { error: "จำนวนถุงไม่ถูกต้อง" };
    const owner = await rpc("reservation_shop", { p_bag: id });
    if (!owner) return { error: "ร้านหรือถุงนี้ปิดรับจองแล้ว" };
    if (owner === p_user_id) return { error: "เจ้าของร้านจองถุงของร้านตัวเองไม่ได้" };
    await rpc("release_expired_orders");
    const order: string = await rpc("reserve_once", {
      p_user_id,
      p_bag_id: id,
      p_quantity: quantity,
      p_request: request,
    });
    return { order };
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    return {
      error: reason.includes("OWN_STORE")
        ? "เจ้าของร้านจองถุงของร้านตัวเองไม่ได้"
        : reason.includes("LOW_STOCK")
          ? "จำนวนถุงไม่พอ"
          : reason.includes("PICKUP_CLOSED")
            ? "หมดเวลารับสินค้าแล้ว"
            : "จองไม่ได้ โปรดตรวจการจองของฉันก่อนทำรายการซ้ำ",
    };
  }
}
async function state(token: string, id: string) {
  const p_actor = await actor(token);
  const order: Database["public"]["Functions"]["checkout_state"]["Returns"] =
    await rpc("checkout_state", { p_actor, p_order: id });
  return { p_actor, order };
}
export async function paymentQR(token: string, id: string) {
  const { order } = await state(token, id);
  if (!order?.allowed || order.status !== "pending_payment") return "";
  const target = process.env.PROMPTPAY_ID || "";
  if (!demo && !/^(0\d{9}|\d{13}|\d{15})$/.test(target)) return "";
  const data = demo
    ? "DEMO ONLY THB " + order.total.toFixed(2)
    : payload(target, { amount: order.total });
  return QRCode.toDataURL(data, { width: 360, margin: 4 });
}
export async function uploadSlip(token: string, id: string, form: FormData) {
  const file = form.get("slip");
  if (!(file instanceof File)) return "กรุณาแนบสลิป";
  const invalid = validate(file);
  if (invalid) return invalid;
  const { p_actor, order } = await state(token, id);
  if (!order?.allowed || order.attempt !== (form.get("prior") || null))
    return "รายการหมดเวลาหรือมีการเปลี่ยนแปลงแล้ว";
  const png = file.type === "image/png";
  const bytes = Buffer.from(await file.arrayBuffer());
  try {
    const image = sharp(bytes, {
      limitInputPixels: 25000000,
      failOn: "warning",
    });
    if ((await image.metadata()).format !== (png ? "png" : "jpeg"))
      return "ชนิดไฟล์ไม่ตรงกับรูปภาพ";
    await image.stats();
  } catch {
    return "รูปภาพไม่ถูกต้องหรือใหญ่เกินไป";
  }
  const key = p_actor + "/" + crypto.randomUUID() + (png ? ".png" : ".jpg");
  if (demo) {
    await mkdir(".demo/" + p_actor, { recursive: true });
    await writeFile(".demo/" + key, bytes);
  } else {
    const { error } = await cloud()
      .storage.from("payment-slips")
      .upload(key, bytes, { contentType: file.type, cacheControl: "0" });
    if (error) return "อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง";
  }
  // A timeout during upload must not resurrect a cancelled order.
  const submitted = await rpc("submit_evidence", {
    p_actor,
    p_prior: order.attempt,
    p_order: id,
    p_path: key,
  });
  if (!submitted) {
    if (demo) await unlink(".demo/" + key);
    else await cloud().storage.from("payment-slips").remove([key]);
    return "คำสั่งซื้อหมดเวลาหรือแนบสลิปแล้ว";
  }
  return "";
}
export async function cancelPending(
  token: string,
  id: string,
): Promise<boolean> {
  return rpc("cancel_pending", { p_actor: await actor(token), p_order: id });
}
