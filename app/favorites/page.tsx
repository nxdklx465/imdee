"use client";
import { useState } from "react";
import Link from "next/link";
import { Heart, History } from "lucide-react";
import { useApp } from "@/components/LiffProvider";
import { BagGrid, availableBags, useMarket } from "@/components/Market";
import Live from "@/components/Live";
import { usePickupTime } from "@/components/usePickupTime";
export default function Favorites() {
  const [history, set] = useState(false);
  const { stores, bags } = useApp();
  const { saved, recent } = useMarket();
  const ids = history ? recent : saved;
  const now = usePickupTime(bags);
  const items = availableBags(stores, bags, now)
    .filter(({ b }) => ids.includes(b.id))
    .sort(
      (a, b) =>
        Number(!a.b.quantity_available) - Number(!b.b.quantity_available) ||
        ids.indexOf(a.b.id) - ids.indexOf(b.b.id),
    );
  return (
    <main className="p-4 space-y-5">
      <Live />
      <h1 className="text-2xl mt-2">ถุงของฉัน</h1>
      <div className="flex gap-2">
        <button
          className="pill flex items-center gap-2"
          aria-pressed={!history}
          onClick={() => set(false)}
        >
          <Heart size={16} />
          ที่บันทึก
        </button>
        <button
          className="pill flex items-center gap-2"
          aria-pressed={history}
          onClick={() => set(true)}
        >
          <History size={16} />
          ดูล่าสุด
        </button>
      </div>
      {items.length ? (
        <BagGrid items={items} />
      ) : (
        <section className="card p-6 text-center space-y-4">
          <img className="w-32 mx-auto" src="/bag.svg" alt="" />
          <h2>{history ? "ยังไม่มีถุงที่เปิดดู" : "แตะหัวใจเพื่อเก็บถุงที่สนใจ"}</h2>
          <p className="text-slate-500 text-sm">
            รายการนี้เก็บไว้ในอุปกรณ์นี้และแสดงเฉพาะร้านที่เปิดอยู่
          </p>
          <Link className="primary" href="/">
            ค้นหาถุงใกล้คุณ
          </Link>
        </section>
      )}
    </main>
  );
}
