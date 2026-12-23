"use client";
import { useEffect } from "react";
import { demo } from "@/lib/config";
import { supabase } from "@/lib/supabase";
import { useApp } from "./LiffProvider";
export default function Live() {
  const { refresh } = useApp();
  useEffect(() => {
    let queued: ReturnType<typeof setTimeout>;
    let disposed = false;
    const tick = () => {
      if (!disposed && !document.hidden && navigator.onLine) {
        clearTimeout(queued);
        queued = setTimeout(() => {
          if (!document.hidden && navigator.onLine) void refresh();
        }, 140);
      }
    };
    const timer = setInterval(tick, demo ? 5000 : 60000);
    if (demo)
      return () => {
        disposed = true;
        clearTimeout(queued);
        clearInterval(timer);
      };
    const client = supabase();
    const channel = client
      .channel("order-events")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_events" },
        tick,
      )
      .subscribe();
    return () => {
      disposed = true;
      clearTimeout(queued);
      clearInterval(timer);
      void client.removeChannel(channel);
    };
  }, [refresh]);
  return null;
}
