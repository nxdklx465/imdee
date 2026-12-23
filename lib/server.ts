import "server-only";
import { productionIssues } from "./environment.mjs";
export class SessionExpired extends Error {}
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import type { PGlite } from "@electric-sql/pglite";
import { demo } from "./config";

export function cloud() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (url, init) =>
          fetch(url, {
            ...init,
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
          }),
      },
    },
  );
}
const state = globalThis as typeof globalThis & { localDBv4?: Promise<PGlite> };
const demoState = globalThis as typeof globalThis & {
  demoOrders?: Array<Record<string, unknown>>;
  demoStock?: Record<string, number>;
};
const demoIds = {
  customer: "10000000-0000-4000-8000-000000000005",
  merchant: "10000000-0000-4000-8000-000000000001",
  admin: "10000000-0000-4000-8000-000000000006",
};
demoState.demoOrders ??= [];
demoState.demoStock ??= {
  "30000000-0000-4000-8000-000000000001": 3,
  "30000000-0000-4000-8000-000000000002": 2,
  "30000000-0000-4000-8000-000000000003": 4,
  "30000000-0000-4000-8000-000000000004": 1,
};
function bangkokDate() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}
function demoStores() {
  return [
    { id: "20000000-0000-4000-8000-000000000001", owner_id: demoIds.merchant, name: "บ้านขนม สนามจันทร์", category: "เบเกอรี่", zone: "รอบ ม.ศิลปากร", address: "หน้าประตูมหาวิทยาลัยศิลปากร สนามจันทร์ นครปฐม", google_maps_url: "https://www.google.com/maps/search/?api=1&query=มหาวิทยาลัยศิลปากร+นครปฐม", image_url: "/images/1.jpg", is_active: true, contact_phone: null },
    { id: "20000000-0000-4000-8000-000000000002", owner_id: "10000000-0000-4000-8000-000000000002", name: "ละมุน คาเฟ่", category: "คาเฟ่", zone: "องค์พระปฐมเจดีย์", address: "ถนนหน้าพระ ใกล้องค์พระปฐมเจดีย์ นครปฐม", google_maps_url: "https://www.google.com/maps/search/?api=1&query=องค์พระปฐมเจดีย์+นครปฐม", image_url: "/images/2.jpg", is_active: true, contact_phone: null },
    { id: "20000000-0000-4000-8000-000000000003", owner_id: "10000000-0000-4000-8000-000000000003", name: "ซูชิ ทรงพล", category: "อาหารญี่ปุ่น", zone: "ถนนทรงพล", address: "ถนนทรงพล ตำบลสนามจันทร์ นครปฐม", google_maps_url: "https://www.google.com/maps/search/?api=1&query=ถนนทรงพล+นครปฐม", image_url: "/images/3.jpg", is_active: true, contact_phone: null },
    { id: "20000000-0000-4000-8000-000000000004", owner_id: "10000000-0000-4000-8000-000000000004", name: "ครัวป้าอิ่ม", category: "อาหารไทย", zone: "องค์พระปฐมเจดีย์", address: "ตลาดโต้รุ่งองค์พระปฐมเจดีย์ นครปฐม", google_maps_url: "https://www.google.com/maps/search/?api=1&query=ตลาดโต้รุ่ง+นครปฐม", image_url: "/images/4.jpg", is_active: true, contact_phone: null },
  ];
}
function demoBags() {
  const date = bangkokDate();
  const now = new Date().toISOString();
  return [
    { id: "30000000-0000-4000-8000-000000000001", store_id: "20000000-0000-4000-8000-000000000001", title: "ขนมปังอบสดคละรส", description: "ขนมปังเนยสด ครัวซองต์ หรือเดนิชผลไม้ 2–3 ชิ้น", original_price: 159, discount_price: 69, quantity_available: demoState.demoStock?.["30000000-0000-4000-8000-000000000001"] ?? 3, pickup_start_time: "17:00", pickup_end_time: "20:00", pickup_date: date, allergens: "แป้งสาลี นม ไข่", best_before: date, storage_instructions: "เก็บในภาชนะปิดตามคำแนะนำของร้าน", updated_at: now },
    { id: "30000000-0000-4000-8000-000000000002", store_id: "20000000-0000-4000-8000-000000000002", title: "เค้กประจำวัน", description: "ชีสเค้ก เค้กช็อกโกแลต หรือเค้กผลไม้ 2 ชิ้น", original_price: 180, discount_price: 79, quantity_available: demoState.demoStock?.["30000000-0000-4000-8000-000000000002"] ?? 2, pickup_start_time: "18:00", pickup_end_time: "20:00", pickup_date: date, allergens: "นม ไข่ แป้งสาลี อาจมีถั่ว", best_before: date, storage_instructions: "เก็บแช่เย็นตามฉลาก", updated_at: now },
    { id: "30000000-0000-4000-8000-000000000003", store_id: "20000000-0000-4000-8000-000000000003", title: "ซูชิรวมหน้า", description: "ซูชิแซลมอน ไข่หวาน หรือโรลปูอัด 6–8 คำ", original_price: 220, discount_price: 99, quantity_available: demoState.demoStock?.["30000000-0000-4000-8000-000000000003"] ?? 4, pickup_start_time: "19:00", pickup_end_time: "21:00", pickup_date: date, allergens: "ปลา ถั่วเหลือง ไข่", best_before: date, storage_instructions: "เก็บแช่เย็นและรับประทานตามคำแนะนำของร้าน", updated_at: now },
    { id: "30000000-0000-4000-8000-000000000004", store_id: "20000000-0000-4000-8000-000000000004", title: "ข้าวกล่องอิ่มคุ้ม", description: "ข้าวผัดหรือข้าวราดกับข้าวประจำวัน พร้อมไข่ดาว", original_price: 100, discount_price: 45, quantity_available: demoState.demoStock?.["30000000-0000-4000-8000-000000000004"] ?? 1, pickup_start_time: "20:00", pickup_end_time: "22:00", pickup_date: date, allergens: "ไข่ ถั่วเหลือง", best_before: date, storage_instructions: "รับประทานทันทีหลังรับสินค้า", updated_at: now },
  ];
}
function demoSnapshot(actorId: string) {
  const role =
    actorId === demoIds.admin ? "admin" :
    actorId === demoIds.merchant ? "merchant" : "customer";
  const user = {
    id: actorId,
    line_user_id: role === "admin" ? "demo-admin" : role === "merchant" ? "demo-owner-1" : "demo-customer",
    display_name: role === "admin" ? "ผู้ดูแล" : role === "merchant" ? "เจ้าของบ้านขนม สนามจันทร์" : "มะลิ",
    picture_url: null,
    role,
    saved_meals_count: 7,
    saved_money_total: 635,
    created_at: new Date().toISOString(),
  };
  const now = new Date();
  const allOrders = demoState.demoOrders ?? [];
  const orders = allOrders.filter((order) =>
    role === "admin" ||
    (role === "merchant" ? order.store_id === "20000000-0000-4000-8000-000000000001" : order.user_id === actorId),
  ).map((order) => ({ ...order, customer: "มะลิ", has_slip: Boolean(order.slip_image_url) }));
  return {
    user,
    server_now: now.toISOString(),
    stores: demoStores(),
    bags: demoBags(),
    orders,
    owners: role === "admin"
      ? [{ id: demoIds.merchant, display_name: "เจ้าของบ้านขนม สนามจันทร์" }]
      : [],
    payouts: [],
  };
}
async function init() {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  for (const file of [
    "schema",
    "seed",
    "access",
    "portals",
    "upgrade/04_integrity",
    "rpc_reserve_bag",
    "cancel",
  ]) {
    await db.exec(
      await readFile(process.cwd() + "/supabase/" + file + ".sql", "utf8"),
    );
  }
  await db.exec(
    "insert into users(line_user_id,display_name,role) values ('demo-admin','ผู้ดูแล','admin')",
  );
  return db;
}
// Function names and parameter names come exclusively from server code.
export async function rpc(name: string, args: Record<string, unknown> = {}) {
  if (demo) {
    if (name === "sync_line") return args.p_line === "demo-owner-1" ? demoIds.merchant : args.p_line === "demo-admin" ? demoIds.admin : demoIds.customer;
    if (name === "app_snapshot") return demoSnapshot(String(args.p_actor));
    if (name === "release_expired_orders") return 0;
    if (name === "payout_summary") return [];
    if (name === "reservation_shop") {
      const bag = demoBags().find((item) => item.id === args.p_bag);
      return bag?.store_id ?? null;
    }
    if (name === "reserve_once") {
      const bag = demoBags().find((item) => item.id === args.p_bag_id);
      if (!bag || bag.quantity_available < Number(args.p_quantity)) throw Error("LOW_STOCK");
      const quantity = Number(args.p_quantity);
      const id = crypto.randomUUID();
      const now = new Date();
      const stockKey = String(args.p_bag_id);
      demoState.demoStock![stockKey] = bag.quantity_available - quantity;
      demoState.demoOrders!.push({
        id,
        order_code: `NP-${bangkokDate().replaceAll("-", "")}-${String(demoState.demoOrders!.length + 1).padStart(6, "0")}`,
        user_id: String(args.p_user_id),
        bag_id: String(args.p_bag_id),
        store_id: bag.store_id,
        quantity,
        total_price: bag.discount_price * quantity,
        original_total: bag.original_price * quantity,
        slip_image_url: null,
        status: "pending_payment",
        expires_at: new Date(now.getTime() + 5 * 60 * 1000).toISOString(),
        created_at: now.toISOString(),
        pickup_date: bag.pickup_date,
        pickup_start_time: bag.pickup_start_time,
        pickup_end_time: bag.pickup_end_time,
        pickup_inferred: false,
        completed_at: null,
        payment_verified_at: null,
        payment_verified_by: null,
        request_id: null,
        current_attempt: null,
        rejection_reason: null,
        resolved_at: null,
        resolved_by: null,
        resolution_note: null,
      });
      return id;
    }
    if (name === "checkout_state") {
      const order = (demoState.demoOrders ?? []).find((item) => item.id === args.p_order);
      return order ? { allowed: order.status === "pending_payment", total: order.total_price, attempt: null, status: order.status, now: new Date().toISOString(), expires: order.expires_at } : null;
    }
    if (name === "cancel_pending") {
      const order = (demoState.demoOrders ?? []).find((item) => item.id === args.p_order);
      if (order) {
        order.status = "cancelled";
        const bag = demoBags().find((item) => item.id === order.bag_id);
        if (bag) demoState.demoStock![bag.id] = bag.quantity_available + Number(order.quantity);
      }
      return true;
    }
    if (name === "submit_evidence") {
      const order = (demoState.demoOrders ?? []).find((item) => item.id === args.p_order);
      if (order) { order.status = "slip_submitted"; order.slip_image_url = ".demo/" + String(args.p_path); }
      return Boolean(order);
    }
    if (name === "review_slip") {
      const order = (demoState.demoOrders ?? []).find((item) => item.id === args.p_order);
      if (order) order.status = args.p_approve ? "paid" : "slip_rejected";
      return Boolean(order);
    }
    if (name === "complete_pickup") {
      const order = (demoState.demoOrders ?? []).find((item) => item.id === args.p_order);
      if (order) { order.status = "completed"; order.completed_at = new Date().toISOString(); }
      return Boolean(order);
    }
    if (name === "attempt_log") return [];
    if (name === "slip_path") return null;
    if (name === "new_bag" || name === "manage_store" || name === "inventory") return true;
    const db = await (state.localDBv4 ??= init());
    const params = Object.keys(args)
      .map((key, i) => key + " => $" + (i + 1))
      .join(",");
    const r = await db.query<{ result: any }>(
      "select public." + name + "(" + params + ") as result",
      Object.values(args),
    );
    return r.rows[0].result;
  }
  const { data, error } = await cloud().rpc(name, args);
  if (error)
    throw Error(
      [
        "OWN_STORE",
        "PICKUP_CLOSED",
        "LOW_STOCK",
        "STORE_CLOSED",
        "ACTIVE_ORDERS",
      ].includes(error.message)
        ? error.message
        : "DB_UNAVAILABLE",
    );
  return data;
}
export async function actor(token: string): Promise<string> {
  if (demo) {
    const line =
      token === "merchant"
        ? "demo-owner-1"
        : token === "admin"
          ? "demo-admin"
          : "demo-customer";
    return rpc("sync_line", {
      p_line: line,
      p_name:
        token === "merchant" ? "ร้านขนม" : token === "admin" ? "ผู้ดูแล" : "มะลิ",
      p_picture: null,
    });
  }
  if (productionIssues().length) throw Error("CONFIG");
  const client_id = process.env.LINE_CHANNEL_ID;
  if (!client_id || typeof token !== "string" || !token || token.length > 8192)
    throw Error("กรุณาตั้งค่าการเข้าสู่ระบบ LINE");
  const res = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    body: new URLSearchParams({ id_token: token, client_id }),
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  const profile = await res.json();
  if (res.status >= 500 || res.status === 429) throw Error("LINE_UNAVAILABLE");
  if (
    !res.ok ||
    !profile.sub ||
    profile.aud !== client_id ||
    profile.iss !== "https://access.line.me" ||
    !Number.isFinite(profile.exp) ||
    profile.exp * 1000 <= Date.now()
  )
    throw new SessionExpired();
  return rpc("sync_line", {
    p_line: profile.sub,
    p_name: profile.name || "สมาชิก",
    p_picture: profile.picture ?? null,
  });
}
