"use client";
import { useParams, useRouter } from "next/navigation";
import { useApp } from "@/components/LiffProvider";
import { useState, useEffect, useRef } from "react";
import { paymentQR, uploadSlip, cancelPending } from "@/app/payment";
import ShopContact from "@/components/ShopContact";
import { databaseTime, thaiDate } from "@/lib/pickup";
import { demo, money, hours } from "@/lib/config";
import { validate } from "@/lib/slip";
import Link from "next/link";
export default function Checkout() {
  const { orderId } = useParams<{ orderId: string }>();
  const { orders, user, token, refresh, stores } = useApp();
  const order = orders.find((o) => o.id === orderId && o.user_id === user.id);
  const [left, set] = useState<number>();
  const [qr, show] = useState<string>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const submitting = useRef(false);
  const cancel = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState("");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const routed = useRef(false);
  const router = useRouter();
  const expires = order?.expires_at;
  const status = order?.status;
  const retry = status === "slip_rejected";
  useEffect(() => {
    if (!expires || (status !== "pending_payment" && !retry)) return;
    let alive = true;
    const startQR = setTimeout(() => {
      if (alive && !retry)
        paymentQR(token, orderId)
          .then((url) => {
            if (alive) {
              show(url);
              if (!url) fail("รายการนี้ไม่พร้อมชำระ โปรดตรวจเวลาและสถานะการจอง");
            }
          })
          .catch(() => {
            if (alive) {
              show("");
              fail("โหลดคิวอาร์โค้ดไม่สำเร็จ โปรดเปิดรายการใหม่");
            }
          });
    }, 0);
    const tick = () => {
      const seconds = Math.max(
        0,
        Math.ceil((Date.parse(expires) - databaseTime()) / 1000),
      );
      set(seconds);
      if (!seconds && !routed.current && !retry && !submitting.current) {
        routed.current = true;
        alert("หมดเวลาชำระเงินแล้ว กรุณาจองใหม่");
        router.replace("/");
        void refresh();
      }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => {
      alive = false;
      clearTimeout(startQR);
      clearInterval(timer);
    };
  }, [token, orderId, expires, status, router, refresh, retry]);
  if (!order || (status !== "pending_payment" && !retry))
    return (
      <Link href="/orders" className="block p-6">
        รายการนี้ไม่รอชำระแล้ว · กลับไปดูการจอง
      </Link>
    );
  return (
    <main className="p-5 space-y-4 text-center">
      <Link className="block text-left" href="/orders">
        ← การจองของฉัน
      </Link>
      <h1 className="text-xl">
        {retry ? "ส่งหลักฐานใหม่" : "ชำระเงิน"}
        <br />
        {order.order_code}
      </h1>
      <p>
        {stores.find((s) => s.id === order.store_id)?.name} · {order.quantity}{" "}
        ถุง
      </p>
      <p className="text-sm">
        รับ {thaiDate(order.pickup_date)} · {hours(order)}
      </p>
      <div className="bg-amber-100 text-amber-950 rounded-xl p-3">
        {retry ? "ส่งหลักฐานใหม่ภายใน" : "ชำระและแนบสลิปภายใน"}{" "}
        <strong className="tabular-nums">
          {left === undefined
            ? "--:--"
            : String(Math.floor(left / 60)).padStart(2, "0") +
              ":" +
              String(left % 60).padStart(2, "0")}
        </strong>{" "}
        นาที
        <div className="h-1 mt-2 rounded-full bg-amber-200 overflow-hidden">
          <div
            className="timer-bar bg-amber-600 h-full origin-left"
            style={{
              transform: "scaleX(" + Math.min(1, (left ?? 300) / 300) + ")",
            }}
          />
        </div>
      </div>
      {retry ? (
        <section className="card p-4 space-y-3 text-left">
          <h2 className="text-rose-800">
            สลิปถูกปฏิเสธ · {money(order.total_price)}
          </h2>
          <p className="break-words">{order.rejection_reason}</p>
          <p>ตรวจสอบยอดและติดต่อร้านก่อน อย่าโอนเงินซ้ำ</p>
          {left === 0 && (
            <p className="text-rose-700">
              หมดเวลาส่งหลักฐานแล้ว ติดต่อร้านให้ตรวจสอบยอดกับผู้ดูแล ระบบยังไม่คืนถุง
            </p>
          )}
          <ShopContact store={stores.find((s) => s.id === order.store_id)!} />
        </section>
      ) : (
        <div className="card py-4">
          <h2>พร้อมเพย์</h2>
          <p className="text-3xl font-bold text-emerald-700">
            {money(order.total_price)}
          </p>
          {qr && left ? (
            <img
              className="mx-auto w-52 aspect-square"
              alt="คิวอาร์โค้ดชำระเงิน"
              src={qr}
            />
          ) : (
            <p>
              {qr === undefined ? "กำลังสร้างคิวอาร์โค้ด" : "ร้านยังไม่ได้ตั้งค่ารับเงิน"}
            </p>
          )}
          {demo && <p className="text-amber-800">โหมดทดลอง ห้ามโอนเงินจริง</p>}
        </div>
      )}
      <form
        className="space-y-3 text-left"
        onSubmit={async (e) => {
          e.preventDefault();
          if (submitting.current) return;
          const form = new FormData(e.currentTarget);
          if (order.current_attempt) form.set("prior", order.current_attempt);
          const msg = validate(form.get("slip") as File);
          if (msg) return fail(msg);
          submitting.current = true;
          wait(true);
          try {
            const err = await uploadSlip(token, orderId, form);
            if (err) {
              fail(err);
              void refresh();
              return;
            }
            routed.current = true;
            await refresh();
            router.replace("/orders");
          } catch {
            fail("ตรวจสอบสถานะการจองก่อนส่งหลักฐานอีกครั้ง");
            void refresh();
          } finally {
            submitting.current = false;
            wait(false);
          }
        }}
      >
        <label className="block">
          แนบสลิป JPG หรือ PNG ไม่เกิน 5 MB
          <span className="block text-xs mt-1 text-slate-600">
            หลังส่งสลิป กรุณารอร้านตรวจยอดเงินเข้า
          </span>
          <input
            className="field mt-2 text-sm file:bg-emerald-50 file:rounded-xl file:text-emerald-700 file:border-none file:p-2"
            type="file"
            name="slip"
            accept="image/jpeg,image/png"
            required
            onChange={(e) => {
              const file = e.target.files?.[0];
              const msg = file ? validate(file) : "";
              fail(msg);
              setPreview(file && !msg ? URL.createObjectURL(file) : "");
            }}
          />
        </label>
        {preview && (
          <img
            src={preview}
            alt="ตัวอย่างสลิป"
            className="card object-contain w-full h-48"
          />
        )}
        <p role="alert" className="text-red-700">
          {error}
        </p>
        <button
          disabled={busy || !left || (!retry && !qr) || !preview}
          className="primary"
        >
          {busy ? "กำลังส่ง…" : retry ? "ส่งหลักฐานใหม่" : "ส่งสลิปการชำระเงิน"}
        </button>
      </form>
      {!retry && (
        <button
          disabled={busy}
          className="py-2 text-rose-700 font-semibold"
          onClick={() => cancel.current?.showModal()}
        >
          ยกเลิกการจอง
        </button>
      )}
      <dialog ref={cancel} className="sheet text-left space-y-4">
        <h2 className="text-xl">คืนถุงให้คนอื่นจองไหม?</h2>
        <p>หากโอนเงินแล้ว โปรดส่งสลิปแทนการยกเลิก ระบบไม่คืนเงินอัตโนมัติ</p>
        <button className="primary" onClick={() => cancel.current?.close()}>
          กลับไปชำระเงิน
        </button>
        <button
          className="w-full text-rose-700 font-semibold py-3"
          onClick={async () => {
            cancel.current?.close();
            wait(true);
            try {
              if (!(await cancelPending(token, orderId))) {
                fail("รายการนี้ไม่สามารถยกเลิกได้");
                await refresh();
                return;
              }
              routed.current = true;
              await refresh();
              router.replace("/orders");
            } catch {
              fail("ยกเลิกไม่สำเร็จ โปรดตรวจสอบรายการอีกครั้ง");
            } finally {
              wait(false);
            }
          }}
        >
          ยืนยันยกเลิกการจอง
        </button>
      </dialog>
    </main>
  );
}
