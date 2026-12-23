"use client";
import { useRef, useState } from "react";
import { useApp } from "@/components/LiffProvider";
import { Stepper } from "@/components/Stepper";
import Live from "@/components/Live";
import NewBag from "@/components/NewBag";
import { inventory, complete, slip, reviewPayment } from "@/app/portal";
import {
  canBookToday,
  thaiDate,
  validWindow,
  databaseTime,
} from "@/lib/pickup";
import { usePickupTime } from "@/components/usePickupTime";
import { money, hours } from "@/lib/config";
import type { Bag } from "@/types/database";
function Stock({
  bag,
  busy,
  update,
}: {
  bag: Bag;
  busy: boolean;
  update: (change: Parameters<typeof inventory>[2]) => void;
}) {
  const [start, setStart] = useState(bag.pickup_start_time.slice(0, 5));
  const [end, setEnd] = useState(bag.pickup_end_time.slice(0, 5));
  const valid = validWindow(start, end, bag.pickup_date);
  return (
    <div className="space-y-3 border-t pt-4">
      <h3>{bag.title}</h3>
      <div className="flex items-center justify-between">
        ถุงที่เหลือ
        <Stepper
          value={bag.quantity_available}
          disabled={busy}
          change={(v) =>
            update({ bag: bag.id, delta: v - bag.quantity_available })
          }
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label>
          เริ่มรับ
          <input
            className="field"
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          รับถึง
          <input
            className="field"
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      {!valid && (
        <p className="text-red-700">เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่มและยังไม่ผ่านไป</p>
      )}
      {(start !== bag.pickup_start_time.slice(0, 5) ||
        end !== bag.pickup_end_time.slice(0, 5)) && (
        <button
          className="primary"
          disabled={busy || !valid}
          onClick={() => update({ bag: bag.id, start, end })}
        >
          บันทึกเวลารับ
        </button>
      )}
    </div>
  );
}
export default function Merchant() {
  const { user, stores, bags, orders, token, refresh } = useApp();
  const [tab, setTab] = useState("slip_submitted");
  const now = usePickupTime(bags);
  const [query, search] = useState("");
  const [busy, wait] = useState(false);
  const [reject, setReject] = useState<{
    id: string;
    attempt: string;
    code: string;
  }>();
  const rejection = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [image, setImage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  if (user.role !== "merchant") return <p className="p-6">เฉพาะบัญชีร้านค้า</p>;
  const owned = stores.filter((s) => s.owner_id === user.id);
  const list = orders.filter((o) => owned.some((s) => s.id === o.store_id));
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" });
  const today = day.format(new Date(databaseTime()));
  const completed = list.filter(
    (o) =>
      o.status === "completed" &&
      o.completed_at &&
      day.format(new Date(o.completed_at)) === today,
  );
  const visible = list.filter(
    (o) =>
      o.status === tab &&
      (o.order_code + " " + o.customer)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  async function run(fn: () => Promise<boolean>) {
    wait(true);
    try {
      const ok = await fn();
      if (!ok) alert("รายการเปลี่ยนแล้วหรือเวลารับใหม่ไม่ครอบคลุมการจองเดิม");
      await refresh();
      return ok;
    } catch {
      alert("ดำเนินการไม่สำเร็จ ตรวจสอบสิทธิ์และเชื่อมต่อใหม่");
      void refresh();
    } finally {
      wait(false);
    }
  }
  return (
    <main className="p-4 space-y-4 text-lg">
      <Live />
      <h1 className="text-2xl">จัดการร้านของฉัน</h1>
      <div className="hero grid grid-cols-2 text-sm">
        <div>
          ยอดขายวันนี้
          <p className="text-2xl font-bold mt-1 text-amber-200">
            {money(completed.reduce((sum, o) => sum + o.total_price, 0))}
          </p>
        </div>
        <div>
          ส่งมอบวันนี้
          <p className="text-2xl font-bold mt-1">
            {completed.reduce((sum, o) => sum + o.quantity, 0)} ถุง
          </p>
        </div>
      </div>
      {!owned.length && <p>ยังไม่มีร้านที่ได้รับมอบหมาย</p>}
      {owned.map((s) => (
        <section key={s.id} className="card p-4 space-y-4">
          <div className="flex gap-2 justify-between items-center">
            <h2>{s.name}</h2>
            <button
              role="switch"
              aria-checked={s.is_active}
              disabled={busy}
              className={
                "rounded-full text-white px-4 py-3 whitespace-nowrap " +
                (s.is_active ? "bg-emerald-700" : "bg-slate-600")
              }
              onClick={() =>
                run(() => inventory(token, s.id, { active: !s.is_active }))
              }
            >
              {s.is_active ? "● เปิดร้าน" : "○ ปิดร้าน"}
            </button>
          </div>
          {bags
            .filter((b) => b.store_id === s.id)
            .map((b) =>
              canBookToday(b, now) ? (
                <Stock
                  key={b.id + b.pickup_start_time + b.pickup_end_time}
                  busy={busy}
                  bag={b}
                  update={(change) => run(() => inventory(token, s.id, change))}
                />
              ) : (
                <div
                  key={b.id}
                  className="border-t pt-3 text-sm text-slate-600"
                >
                  <h3>
                    {b.title} · {thaiDate(b.pickup_date)}
                  </h3>
                  {!b.best_before || !b.allergens || !b.storage_instructions
                    ? "ข้อมูลอาหารไม่ครบ"
                    : "หมดเวลารับแล้ว"}{" "}
                  · หากต้องการขายวันนี้ให้เพิ่มถุงใหม่
                </div>
              ),
            )}
          <NewBag store={s.id} />
        </section>
      ))}
      <div className="grid grid-cols-2 gap-2 text-base">
        {[
          ["slip_submitted", "รอตรวจเงิน"],
          ["slip_rejected", "ปฏิเสธ"],
          ["paid", "รอรับของ"],
          ["completed", "รับแล้ว"],
        ].map(([key, label]) => (
          <button
            key={key}
            className={
              "px-1 py-3 rounded-2xl font-bold flex-1 " +
              (tab === key ? "bg-emerald-800 text-white" : "bg-white")
            }
            onClick={() => setTab(key)}
          >
            {label} ({list.filter((o) => o.status === key).length})
          </button>
        ))}
      </div>
      <input
        type="search"
        className="field"
        placeholder="ค้นหารหัสจองหรือชื่อลูกค้า"
        aria-label="ค้นหารหัสจองหรือชื่อลูกค้า"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {!visible.length && <p className="text-center p-6">ยังไม่มีรายการ</p>}
      {visible.map((o) => (
        <article key={o.id} className="card p-4 space-y-3">
          <p className="text-sm">
            {owned.find((s) => s.id === o.store_id)?.name} ·{" "}
            {bags.find((b) => b.id === o.bag_id)?.title}
          </p>
          <h2 className="text-xl break-words">{o.order_code}</h2>
          <p className="text-sm">
            รับ {thaiDate(o.pickup_date)} · {hours(o)}
          </p>
          {o.status === "slip_rejected" && (
            <p className="text-rose-800 break-words">
              ปฏิเสธสลิป · {o.rejection_reason}
            </p>
          )}
          {o.status === "slip_submitted" && (
            <p className="bg-amber-50 text-amber-900 rounded-xl p-3 text-sm">
              ลูกค้าส่งสลิปแล้ว ตรวจยอดเข้าในบัญชีรับเงินจริงก่อนยืนยัน
            </p>
          )}
          {o.status === "paid" && (
            <p className="text-emerald-700 font-semibold">ตรวจเงินเข้าแล้ว</p>
          )}
          <p>
            {o.customer} · {o.quantity} ถุง · {money(o.total_price)}
          </p>
          <button
            className="field font-semibold"
            onClick={async () => {
              try {
                const url = await slip(token, o.id, o.current_attempt!);
                if (!url) throw Error();
                setImage(url);
                dialog.current?.showModal();
              } catch {
                alert("เปิดสลิปไม่ได้");
              }
            }}
          >
            ตรวจสอบสลิป
          </button>
          {o.status === "slip_submitted" && (
            <button
              className="primary"
              disabled={busy || o.user_id === user.id}
              onClick={async () => {
                if (
                  confirm(
                    "ตรวจรายการเงินเข้าในบัญชีแล้ว ยืนยันว่าได้รับ " +
                      money(o.total_price) +
                      " สำหรับ " +
                      o.order_code +
                      " ใช่ไหม?",
                  )
                ) {
                  if (
                    await run(() =>
                      reviewPayment(token, o.id, o.current_attempt!, true, ""),
                    )
                  )
                    setTab("paid");
                }
              }}
            >
              ยืนยันตรวจเงินเข้าแล้ว
            </button>
          )}
          {o.status === "slip_submitted" &&
            o.current_attempt &&
            o.user_id !== user.id && (
              <button
                className="field text-rose-700 font-bold"
                disabled={busy}
                onClick={() => {
                  setReason("");
                  setReject({
                    id: o.id,
                    code: o.order_code,
                    attempt: o.current_attempt!,
                  });
                  rejection.current?.showModal();
                }}
              >
                ปฏิเสธสลิป
              </button>
            )}
          {o.status === "paid" && (
            <button
              disabled={busy}
              className="primary !py-5"
              onClick={() => {
                if (confirm("ลูกค้ารับสินค้า " + o.order_code + " แล้วใช่ไหม"))
                  void run(() => complete(token, o.id));
              }}
            >
              ยืนยันลูกค้ามารับของแล้ว
            </button>
          )}
        </article>
      ))}
      <dialog ref={rejection}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!reject || !reason.trim() || busy) return;
            if (
              await run(() =>
                reviewPayment(token, reject.id, reject.attempt, false, reason),
              )
            )
              rejection.current?.close();
          }}
        >
          <h2>ปฏิเสธสลิป {reject?.code}</h2>
          <label className="block">
            เหตุผลที่แจ้งลูกค้า
            <textarea
              className="field"
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <p className="text-sm">
            ลูกค้าส่งใหม่ได้ภายใน 5 นาทีหรือก่อนสิ้นสุดเวลารับ ระบบจะยังไม่คืนถุง
          </p>
          <button
            className="primary !bg-rose-700"
            disabled={!reason.trim() || busy}
          >
            ยืนยันปฏิเสธสลิป
          </button>
          <button type="button" onClick={() => rejection.current?.close()}>
            กลับ
          </button>
        </form>
      </dialog>
      <dialog ref={dialog} onClose={() => setImage("")}>
        {image && (
          <img
            alt="สลิปโอนเงิน"
            className="max-h-[70vh] object-contain"
            src={image}
          />
        )}
        <form method="dialog">
          <button className="primary mt-3">ปิด</button>
        </form>
      </dialog>
    </main>
  );
}
