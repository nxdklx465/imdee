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
