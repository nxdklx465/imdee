"use client";
import {
  createContext,
  memo,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Heart, Clock3, MapPin, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { money } from "@/lib/config";
import { useApp } from "./LiffProvider";
import type { Bag, Store } from "@/types/database";
import { canBookToday } from "@/lib/pickup";
import { flyToFavorites } from "@/lib/motion";

export const defaults = {
  query: "",
  category: "ทุกประเภท",
  zone: "ทั้งหมด",
  sort: "แนะนำ",
  budget: 0,
  available: false,
  period: 0,
};
export type Filters = typeof defaults;
type Library = { saved: string[]; recent: string[] };
const Market = createContext<
  | (Library & {
      toggle: (id: string) => void;
      seen: (id: string) => void;
      filters: Filters;
      filter: (f: Filters) => void;
    })
  | null
>(null);
export const useMarket = () => useContext(Market)!;
export function MarketProvider({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const key = "imdee:v1:" + id;
  const [filters, filter] = useState(defaults);
  const [library, update] = useState<Library>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || "null");
      if (Array.isArray(stored?.saved) && Array.isArray(stored?.recent))
        return stored;
    } catch {}
    return { saved: [], recent: [] };
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(library));
    } catch {}
  }, [key, library]);
  const toggle = (id: string) =>
    update((prev) => ({
      ...prev,
      saved: prev.saved.includes(id)
        ? prev.saved.filter((v) => v !== id)
        : [id, ...prev.saved],
    }));
  const seen = (id: string) =>
    update((prev) =>
      prev.recent[0] === id
        ? prev
        : {
            ...prev,
            recent: [id, ...prev.recent.filter((v) => v !== id)].slice(0, 8),
          },
    );
  return (
    <Market.Provider value={{ ...library, toggle, seen, filters, filter }}>
      {children}
    </Market.Provider>
  );
}
export function Favorite({ bag }: { bag: Bag }) {
  const { saved, toggle } = useMarket();
  const active = saved.includes(bag.id);
  const flight = useRef<Animation | undefined>(undefined);
  useEffect(() => () => flight.current?.cancel(), []);
  return (
    <button
      className={
        "round favorite " + (active ? "text-rose-500" : "text-slate-700")
      }
      aria-pressed={active}
      aria-label={(active ? "เลิกบันทึก " : "บันทึก ") + bag.title}
      onClick={(event) => {
        toggle(bag.id);
        flight.current?.cancel();
        if (!active) flight.current = flyToFavorites(event.currentTarget);
      }}
    >
      <Heart
        strokeWidth={2.2}
        size={19}
        fill={active ? "currentColor" : "none"}
      />
    </button>
  );
}
export const discount = (bag: Bag) =>
  Math.round(100 * (1 - bag.discount_price / bag.original_price));
export const BagGrid = memo(function BagGrid({
  items,
}: {
  items: { b: Bag; s: Store }[];
}) {
  const { user } = useApp();
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map(({ b, s }, index) => (
        <article
          key={b.id}
          style={{ animationDelay: Math.min(index, 5) * 35 + "ms" }}
          className={
            "food-card card relative " +
            (!b.quantity_available ? "grayscale opacity-60" : "")
          }
        >
          <Link href={"/store/" + b.id} className="block h-full">
            <div className="aspect-[1.3] relative overflow-hidden bg-emerald-50">
              <img
                decoding="async"
                loading={index < 4 ? "eager" : "lazy"}
                alt=""
                src={s.image_url}
                className="size-full object-cover"
              />
              {discount(b) > 0 && (
                <span className="absolute left-2 top-2 rounded-lg px-2 py-1 text-xs font-bold bg-[#ffe179] text-[#573407]">
                  ลด {discount(b)}%
                </span>
              )}
              <span className="absolute bottom-2 left-2 flex items-center gap-1 bg-[#0f291fcc] text-white py-1 px-2 text-[11px] rounded-lg">
                <ShoppingBag size={12} />
                {b.quantity_available
                  ? "เหลือ " + b.quantity_available + " ถุง"
                  : "หมดแล้ว"}
              </span>
            </div>
            <div className="p-3">
              {s.owner_id === user.id && (
                <p className="text-xs text-amber-800">ร้านของคุณ · จองไม่ได้</p>
              )}
              <h3 title={s.name} className="text-[15px] truncate">
                {s.name}
              </h3>
              <p className="text-xs truncate text-slate-600 mt-0.5">
                {b.title}
              </p>
              <div className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                <MapPin className="shrink-0" size={12} />
                <span className="truncate">{s.zone}</span>
              </div>
              <p className="flex gap-1 items-center text-[11px] mt-1 font-semibold text-emerald-800">
                <Clock3 size={12} />
                {b.pickup_start_time.slice(0, 5)} –{" "}
                {b.pickup_end_time.slice(0, 5)} น.
              </p>
              <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                <b className="text-[22px] leading-tight text-emerald-600">
                  {money(b.discount_price)}
                </b>
                <del className="text-xs text-slate-500">
                  {money(b.original_price)}
                </del>
              </div>
            </div>
          </Link>
          <div className="absolute top-1 right-1">
            <Favorite bag={b} />
          </div>
        </article>
      ))}
    </div>
  );
});
export function availableBags(stores: Store[], bags: Bag[], now: number) {
  const active = new Map(
    stores.filter((s) => s.is_active).map((s) => [s.id, s]),
  );
  return bags.flatMap((b) => {
    const s = active.get(b.store_id);
    return s && canBookToday(b, now) ? [{ b, s }] : [];
  });
}
