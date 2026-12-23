"use server";
import { actor, rpc, SessionExpired } from "@/lib/server";
import type { User, Bag, Store, Order } from "@/types/database";
export type Snapshot = {
  user: User;
  server_now: string;
  stores: Store[];
  bags: Bag[];
  orders: (Omit<Order, "slip_image_url"> & {
    customer: string;
    has_slip: boolean;
  })[];
  owners: Pick<User, "id" | "display_name">[];
  payouts: {
    store_id: string;
    day: string;
    gross: number;
    gp: number;
    net: number;
  }[];
};
export async function load(
  token: string,
): Promise<Snapshot | { error: "session" | "network" | "config" }> {
  try {
    const p_actor = await actor(token);
    if (process.env.NODE_ENV === "development")
      await rpc("release_expired_orders");
    const snapshot = await rpc("app_snapshot", { p_actor });
    // Never present a legacy upload as verified if a database upgrade is pending.
    for (const order of snapshot.orders) {
      // Do not disclose private reconciliation notes or internal request keys.
      if (snapshot.user.role !== "admin") {
        order.resolution_note = null;
        order.resolved_by = null;
      }
      order.request_id = null;
      if (
        order.status === "paid" &&
        (!order.payment_verified_at || !order.payment_verified_by)
      )
        order.status = "slip_submitted";
    }
    snapshot.payouts =
      snapshot.user.role === "admin"
        ? await rpc("payout_summary", { p_actor })
        : [];
    return snapshot;
  } catch (e) {
    return {
      error:
        e instanceof SessionExpired
          ? "session"
          : e instanceof Error && e.message === "CONFIG"
            ? "config"
            : "network",
    };
  }
}
