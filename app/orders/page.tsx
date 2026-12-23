"use client";
import { useApp } from "@/components/LiffProvider";
import ShopContact from "@/components/ShopContact";
import { useState } from "react";
import { Clock, MapPin, History, TicketCheck } from "lucide-react";
import Link from "next/link";
import Live from "@/components/Live";
import { hours, money } from "@/lib/config";
import { canBookToday, thaiDate } from "@/lib/pickup";
import { usePickupTime } from "@/components/usePickupTime";
export default function Orders() {
  const { user, orders, bags, stores } = useApp();
  const [history, change] = useState(false);
  const now = usePickupTime(bags);
  const past = orders.filter(
    (o) =>
      o.user_id === user.id && ["completed", "cancelled"].includes(o.status),
  );
  const active = orders.filter(
    (o) =>
      o.user_id === user.id &&
      ["slip_submitted", "slip_rejected", "paid", "pending_payment"].includes(
        o.status,
      ),
  );
  return (
    <main className="p-5 space-y-5">
      <Live />
      <h1 className="text-2xl">การจองของฉัน</h1>
      <div className="hero">
        <h2>ผลลัพธ์จากการช่วยลดอาหารเหลือ</h2>
        <div className="grid grid-cols-2 mt-4">
          <div>
            ช่วยไว้แล้ว
            <p className="text-2xl font-bold">{user.saved_meals_count} มื้อ</p>
          </div>
          <div>
            ประหยัดไป
            <p className="text-2xl font-bold">
              {money(user.saved_money_total)}
            </p>
          </div>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          className="pill flex items-center gap-1"
          aria-pressed={!history}
          onClick={() => change(false)}
        >
          <TicketCheck size={16} />
          กำลังจอง ({active.length})
        </button>
        <button
          className="pill flex items-center gap-1"
          aria-pressed={history}
          onClick={() => change(true)}
        >
          <History size={16} />
          ประวัติ ({past.length})
        </button>
      </div>
      {history &&
        past.map((o) => {
          const s = stores.find((s) => s.id === o.store_id)!;
          return (
            <article key={o.id} className="card p-4 space-y-3">
              <div className="flex items-center gap-3">
                <img
                  className="size-16 rounded-xl object-cover"
                  alt=""
                  src={s.image_url}
                />
                <div>
                  <h2>{s.name}</h2>
                  <p className="text-sm">
                    {o.order_code} · {money(o.total_price)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(o.created_at).toLocaleDateString("th-TH", {
                      dateStyle: "medium",
                      timeZone: "Asia/Bangkok",
                    })}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>
                  {o.status === "completed"
                    ? "รับแล้ว · ประหยัด " +
                      money(o.original_total - o.total_price)
                    : "ยกเลิกแล้ว"}
                </span>
                {s.is_active &&
                  s.owner_id !== user.id &&
                  bags.some(
                    (b) =>
                      b.id === o.bag_id &&
                      b.quantity_available > 0 &&
                      canBookToday(b, now),
                  ) && (
                    <Link
                      className="pill text-emerald-700"
                      href={"/store/" + o.bag_id}
                    >
                      จองอีกครั้ง
                    </Link>
                  )}
              </div>
            </article>
          );
        })}
      {history && !past.length && (
        <p className="text-center py-8">ยังไม่มีประวัติการจอง</p>
      )}
      {!history &&
        active.map((o) => (
          <section className="card p-5 space-y-3" key={o.id}>
            <h2>
              {stores.find((s) => s.id === o.store_id)?.name} · {o.quantity} ถุง
            </h2>
            <div className="border-y border-dashed py-3">
              <p className="text-xs text-emerald-700">
                {o.status === "paid"
                  ? "ร้านตรวจเงินเข้าแล้ว · รอรับสินค้า"
                  : o.status === "slip_rejected"
                    ? "สลิปถูกปฏิเสธ"
                    : o.status === "slip_submitted"
                      ? "ส่งสลิปแล้ว · รอร้านตรวจเงินเข้า"
                      : "รอชำระเงิน"}
              </p>
              <p className="text-xl font-bold break-words">{o.order_code}</p>
            </div>
            <a
              className="flex items-center gap-1 text-emerald-700 text-sm"
              target="_blank"
              rel="noreferrer"
              href={stores.find((s) => s.id === o.store_id)?.google_maps_url}
            >
              <MapPin size={16} />
              นำทางไปร้าน
            </a>
            <p className="flex items-center gap-1">
              <Clock size={16} /> รับ{" "}
              {o.pickup_inferred ? "เวลาเดิมโดยประมาณ " : ""}
              {thaiDate(o.pickup_date)} · {hours(o)}
            </p>
            {o.status === "slip_rejected" ? (
              <div className="space-y-3">
                <p className="text-rose-800 break-words">
                  เหตุผล · {o.rejection_reason}
                </p>
                <p className="text-amber-900">ตรวจยอดก่อน อย่าโอนเงินซ้ำ</p>
                <ShopContact store={stores.find((s) => s.id === o.store_id)!} />
                <Link className="primary" href={"/checkout/" + o.id}>
                  ตรวจเวลาและส่งหลักฐานใหม่
                </Link>
              </div>
            ) : o.status === "pending_payment" ? (
              <Link className="primary" href={"/checkout/" + o.id}>
                ชำระเงิน {money(o.total_price)}
              </Link>
            ) : o.status === "slip_submitted" ? (
              <p className="p-3 rounded-xl text-sm bg-amber-50 text-amber-900">
                ร้านยังไม่ได้ยืนยันยอดเงิน กรุณาอย่าโอนซ้ำ
                หากใกล้หมดเวลารับให้ติดต่อร้านพร้อมรหัสจอง
              </p>
            ) : (
              <>
                <button
                  className="primary"
                  onClick={() =>
                    (
                      document.getElementById(o.id) as HTMLDialogElement
                    ).showModal()
                  }
                >
                  ยื่นให้ร้านค้ากดยืนยันรับของ
                </button>
                <dialog id={o.id} className="text-center">
                  <h2>รับสินค้า {o.quantity} ถุง</h2>
                  <p className="text-2xl font-bold my-6 break-words">
                    {o.order_code}
                  </p>
                  <p>ให้ร้านค้ายืนยันรหัสนี้ในหน้าร้านค้า</p>
                  <form method="dialog">
                    <button className="primary mt-4">ปิด</button>
                  </form>
                </dialog>
              </>
            )}
          </section>
        ))}
      {!history && !active.length && (
        <Link className="card p-6 block text-center" href="/">
          ยังไม่มีรายการ · ค้นหาถุงใกล้คุณ
        </Link>
      )}
    </main>
  );
}
