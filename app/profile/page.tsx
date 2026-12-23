"use client";
import { PwaSettings } from "@/components/Pwa";
import { useApp } from "@/components/LiffProvider";
import { demo, money } from "@/lib/config";
import { Award, Leaf, Heart, ChevronRight, ReceiptText } from "lucide-react";
import { useMarket } from "@/components/Market";
import Link from "next/link";
export default function Profile() {
  const { user, orders } = useApp();
  const { saved } = useMarket();
  const n = user.saved_meals_count;
  const goal = n < 5 ? 5 : n < 10 ? 10 : (Math.floor(n / 25) + 1) * 25;
  return (
    <main className="p-5 space-y-5">
      <h1 className="text-2xl">บัญชีของฉัน</h1>
      <div className="flex gap-4 items-center">
        {user.picture_url ? (
          <img className="rounded-full size-16" alt="" src={user.picture_url} />
        ) : (
          <div className="bg-amber-200 size-16 rounded-full grid place-items-center text-2xl font-bold">
            {user.display_name[0]}
          </div>
        )}
        <div>
          <h2 className="text-xl">{user.display_name}</h2>
          <p className="text-sm text-slate-600">
            {
              { customer: "ลูกค้า", merchant: "ร้านค้า", admin: "ผู้ดูแลระบบ" }[
                user.role
              ]
            }{" "}
            · นครปฐม
          </p>
        </div>
      </div>
      <section className="hero space-y-3">
        <Award
          size={84}
          className="absolute -right-2 top-1 text-emerald-200/30"
        />
        <h2 className="flex gap-2 items-center text-amber-200">
          <Leaf size={18} />
          เป้าหมายถัดไป {goal} มื้อ
        </h2>
        <p className="font-bold text-2xl">ช่วยไว้แล้ว {n} มื้อ</p>
        <p>ประหยัดไป {money(user.saved_money_total)}</p>
        <div className="rounded-full overflow-hidden bg-white/20 h-2 !mr-5">
          <div
            className="h-full origin-left bg-amber-200"
            style={{ transform: "scaleX(" + n / goal + ")" }}
          />
        </div>
        <p className="text-sm">อีก {goal - n} มื้อก็ถึงเป้าหมายแล้ว</p>
      </section>
      <div className="card divide-y">
        <Link className="p-4 flex items-center gap-3" href="/favorites">
          <Heart className="text-rose-500" />
          ที่บันทึก ({saved.length})<ChevronRight className="ml-auto" />
        </Link>
        <Link className="p-4 flex items-center gap-3" href="/orders">
          <ReceiptText className="text-emerald-600" />
          การจองทั้งหมด ({orders.filter((o) => o.user_id === user.id).length})
          <ChevronRight className="ml-auto" />
        </Link>
      </div>
      <PwaSettings />
      {demo && (
        <label className="block p-4 rounded-2xl bg-amber-50">
          โหมดทดลอง · สลับบทบาท
          <select
            aria-label="จำลองบทบาท"
            className="field mt-2"
            value={user.role}
            onChange={(e) => {
              localStorage.setItem("role", e.target.value);
              location.href =
                { customer: "/", merchant: "/merchant", admin: "/admin" }[
                  e.target.value
                ] || "/";
            }}
          >
            <option value="customer">ลูกค้า</option>
            <option value="merchant">ร้านค้า</option>
            <option value="admin">แอดมิน</option>
          </select>
        </label>
      )}
    </main>
  );
}
