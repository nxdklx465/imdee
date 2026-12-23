"use client";
import { useEffect, useState } from "react";
import { pickupEnd, databaseTime } from "@/lib/pickup";
import type { Bag } from "@/types/database";

// Re-evaluate at the next cutoff even if the feed stays open and no orders change.
export function usePickupTime(bags: Bag[]) {
  const [now, set] = useState(databaseTime);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      clearTimeout(timer);
      const time = databaseTime();
      set(time);
      let next = Infinity;
      for (const b of bags) {
        const end = pickupEnd(b);
        if (end > time && end < next) next = end;
      }
      if (Number.isFinite(next))
        timer = setTimeout(schedule, Math.min(next - time, 86400000));
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("focus", schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("focus", schedule);
    };
  }, [bags]);
  return now;
}
