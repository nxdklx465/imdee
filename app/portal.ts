"use server";
import { actor, rpc, cloud } from "@/lib/server";
import { demo } from "@/lib/config";
import { readFile } from "node:fs/promises";
import type { Attempt } from "@/types/database";
export async function newBag(
  token: string,
  store: string,
  form: FormData,
): Promise<boolean> {
  const get = (field: string) => String(form.get(field) || "").trim();
  return rpc("new_bag", {
    p_actor: await actor(token),
    p_store: store,
    p_title: get("title"),
    p_description: get("description"),
    p_original: Number(get("original")),
    p_discount: Number(get("discount")),
    p_qty: Number(get("quantity")),
    p_start: get("start"),
    p_end: get("end"),
    p_allergens: get("allergens"),
    p_best_before: get("best_before"),
    p_storage: get("storage_instructions"),
  });
}
export async function reviewPayment(
  token: string,
  id: string,
  attempt: string,
  approve: boolean,
  reason: string,
) {
  if (!approve && !reason.trim()) return false;
  return rpc("review_slip", {
    p_actor: await actor(token),
    p_order: id,
    p_attempt: attempt,
    p_approve: approve,
    p_reason: reason.trim(),
  });
}
export async function audit(token: string, id: string): Promise<Attempt[]> {
  return rpc("attempt_log", { p_actor: await actor(token), p_order: id });
}
export async function reconcile(
  token: string,
  id: string,
  attempt: string | null,
  note: string,
): Promise<boolean> {
  if (!note.trim()) return false;
  return rpc("resolve_unpaid", {
    p_actor: await actor(token),
    p_order: id,
    p_attempt: attempt,
    p_reason: note.trim(),
  });
}
export async function complete(token: string, order: string): Promise<boolean> {
  return rpc("complete_pickup", {
    p_actor: await actor(token),
    p_order: order,
  });
}
export async function inventory(
  token: string,
  store: string,
  change: {
    active?: boolean;
    bag?: string;
    delta?: number;
    start?: string;
    end?: string;
  },
): Promise<boolean> {
  return rpc("inventory", {
    p_actor: await actor(token),
    p_store: store,
    p_bag: change.bag ?? null,
    p_delta: change.delta ?? 0,
    p_start: change.start ?? null,
    p_end: change.end ?? null,
    p_active: change.active ?? null,
  });
}
export async function slip(
  token: string,
  id: string,
  attempt: string,
): Promise<string> {
  const path = await rpc("slip_path", {
    p_actor: await actor(token),
    p_order: id,
    p_attempt: attempt,
  });
  if (!path || !/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png)$/i.test(path))
    return "";
  // Keep storage links server-side. Each read must pass the actor/attempt check.
  let bytes: Buffer;
  if (demo) bytes = await readFile(".demo/" + path);
  else {
    const { data } = await cloud().storage.from("payment-slips").download(path);
    if (!data || data.size > 5 * 1024 * 1024) return "";
    bytes = Buffer.from(await data.arrayBuffer());
  }
  const type = path.toLowerCase().endsWith(".png") ? "png" : "jpeg";
  return "data:image/" + type + ";base64," + bytes.toString("base64");
}
export async function saveStore(
  token: string,
  form: FormData,
): Promise<boolean> {
  const field = (key: string) => String(form.get(key) || "").trim();
  const map = field("map"),
    image = field("image");
  if (
    !["name", "category", "owner", "zone", "address"].every((k) => field(k)) ||
    !/^https:\/\/(www\.google\.com|maps\.google\.com|maps\.app\.goo\.gl|goo\.gl)\//i.test(
      map,
    ) ||
    !/^https:\/\/|^\/images\//i.test(image)
  )
    return false;
  return rpc("manage_store", {
    p_phone: field("phone"),
    p_actor: await actor(token),
    p_store: field("id") || null,
    p_owner: field("owner"),
    p_name: field("name"),
    p_category: field("category"),
    p_zone: field("zone"),
    p_address: field("address"),
    p_map: map,
    p_image: image,
  });
}
