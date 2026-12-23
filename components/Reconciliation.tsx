"use client";
import { useRef, useState } from "react";
import { useApp } from "./LiffProvider";
import { audit, slip, reconcile } from "@/app/portal";
import { money } from "@/lib/config";
import type { Attempt } from "@/types/database";
export default function Reconciliation() {
  const { orders, stores, refresh, token } = useApp();
  const [query, find] = useState("");
  const [reason, write] = useState("");
  const [busy, wait] = useState(false);
  const [log, setLog] = useState<Attempt[]>([]);
  const [image, view] = useState("");
  const [selected, select] = useState<(typeof orders)[number]>();
  const dialog = useRef<HTMLDialogElement>(null);
  const own = (o: (typeof orders)[number]) =>
    stores.some((s) => s.id === o.store_id && s.owner_id === o.user_id);
  const queue = orders.filter(
    (o) =>
      ["slip_rejected", "slip_submitted"].includes(o.status) ||
      (own(o) && ["pending_payment", "paid"].includes(o.status)),
  );
  async function inspect(o: (typeof orders)[number]) {
    if (busy) return;
    wait(true);
    try {
      const records = await audit(token, o.id);
      setLog(records);
      select(o);
      write("");
      view("");
      dialog.current?.showModal();
    } catch {
      alert("โหลดประวัติไม่ได้ โปรดตรวจการเชื่อมต่อ");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card p-4 space-y-3">
      <h2>รายการรอตรวจสอบ ({queue.length})</h2>
      {queue.length > 0 && (
        <input
          aria-label="ค้นหารายการค้าง"
          placeholder="รหัสจองหรือชื่อลูกค้า"
          type="search"
          className="field"
          value={query}
          onChange={(e) => find(e.target.value)}
        />
      )}
      {queue
        .filter((o) =>
          (o.order_code + o.customer)
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        )
        .map((o) => (
          <button
            key={o.id}
            disabled={busy}
            className="field text-left text-sm"
            onClick={() => inspect(o)}
          >
            <b>
              {o.order_code} · {money(o.total_price)}
            </b>
            <br />
            {o.customer} · {stores.find((s) => s.id === o.store_id)?.name}
            <br />
            {own(o)
              ? "รายการเจ้าของร้าน"
              : o.status === "slip_rejected"
                ? "สลิปถูกปฏิเสธ"
                : "รอตรวจเงิน"}
          </button>
        ))}
      <dialog
        className="sheet"
        ref={dialog}
        onClose={() => {
          view("");
          select(undefined);
          setLog([]);
        }}
      >
        {selected && (
          <div className="space-y-4">
            <h2>
              {selected.order_code} · {money(selected.total_price)}
            </h2>
            {log.map((a) => (
              <div key={a.id} className="border-t pt-3 text-sm break-words">
                <p>
                  {a.submitted_at
                    ? new Date(a.submitted_at).toLocaleString("th-TH", {
                        timeZone: "Asia/Bangkok",
                      })
                    : "หลักฐานเดิม"}{" "}
                  ·{" "}
                  {a.decision
                    ? {
                        approved: "ยืนยันแล้ว",
                        rejected: "ปฏิเสธ",
                        unpaid: "ไม่พบยอด",
                      }[a.decision]
                    : "รอตรวจ"}
                </p>
                {a.reviewed_at && (
                  <p>
                    ผู้ตรวจ {a.reviewed_by} ·{" "}
                    {new Date(a.reviewed_at).toLocaleString("th-TH", {
                      timeZone: "Asia/Bangkok",
                    })}
                  </p>
                )}
                <p>{a.reason}</p>
                <button
                  className="text-emerald-800 py-2 font-bold"
                  disabled={busy}
                  onClick={async () => {
                    wait(true);
                    try {
                      const src = await slip(token, selected.id, a.id);
                      if (!src) throw Error();
                      view(src);
                    } catch {
                      alert("เปิดหลักฐานไม่ได้");
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  เปิดหลักฐาน
                </button>
              </div>
            ))}
            {image && (
              <img
                alt="หลักฐานโอนเงิน"
                className="max-h-64 mx-auto"
                src={image}
              />
            )}
            {selected.status === "paid" ? (
              <p>
                พบยอดที่ยืนยันแล้ว ให้กระทบยอดและตรวจเอกสารคืนเงินแยก ห้ามยกเลิกอัตโนมัติ
              </p>
            ) : (
              <>
                <p className="text-sm text-rose-800">
                  หากยังมีข้อพิพาทหรือพบยอดเงิน ห้ามคืนถุง ติดต่อร้านและลูกค้าเพื่อตรวจรายการก่อน
                </p>
                <label className="block">
                  บันทึกผลตรวจบัญชี
                  <textarea
                    className="field"
                    maxLength={500}
                    value={reason}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
                <button
                  className="primary !bg-rose-700"
                  disabled={!reason.trim() || busy}
                  onClick={async () => {
                    if (
                      !confirm(
                        "ยืนยันว่าตรวจบัญชีแล้ว ไม่ได้รับเงิน และปิดข้อพิพาทแล้ว จึงยกเลิกและคืนถุง?",
                      )
                    )
                      return;
                    wait(true);
                    try {
                      if (
                        !(await reconcile(
                          token,
                          selected.id,
                          selected.current_attempt,
                          reason,
                        ))
                      )
                        alert("สถานะเปลี่ยนแล้ว โปรดตรวจอีกครั้ง");
                      dialog.current?.close();
                      await refresh();
                    } catch {
                      alert("ไม่สำเร็จ โปรดตรวจรายการอีกครั้ง");
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  ไม่พบเงินเข้า · ปิดรายการและคืนถุง
                </button>
              </>
            )}
            <button
              className="field"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              ปิด
            </button>
          </div>
        )}
      </dialog>
    </section>
  );
}
