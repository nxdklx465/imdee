"use client";
import { useRef, useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { useApp } from "@/components/LiffProvider";
import Reconciliation from "@/components/Reconciliation";
import Live from "@/components/Live";
import { saveStore } from "@/app/portal";
import type { Store } from "@/types/database";
import { zones, money } from "@/lib/config";
export default function Admin() {
  const { user, stores, owners, payouts, token, refresh } = useApp();
  const [editing, edit] = useState<Store>();
  const [busy, wait] = useState(false);
  const [date, pick] = useState("");
  const rows = payouts.filter((p) => !date || p.day === date);
  const dialog = useRef<HTMLDialogElement>(null);
  if (user.role !== "admin") return <p className="p-6">เฉพาะผู้ดูแลระบบ</p>;
  function open(s?: Store) {
    dialog.current?.querySelector("form")?.reset();
    edit(s);
    dialog.current?.showModal();
  }
  return (
    <main className="p-4 space-y-5">
      <Live />
      <h1 className="text-2xl">ผู้ดูแลระบบ</h1>
      <section className="hero space-y-1">
        <p className="text-sm">ยอดจ่ายสุทธิ {date || "ทุกวัน"}</p>
        <p className="text-3xl text-amber-200 font-bold">
          {money(rows.reduce((sum, row) => sum + row.net, 0))}
        </p>
        <p className="text-sm">
          ค่าบริการรวม {money(rows.reduce((sum, row) => sum + row.gp, 0))}
        </p>
      </section>
      <section className="card p-4 space-y-3">
        <h2 className="text-lg">ยอดจ่ายรายวัน</h2>
        <p className="text-sm">ตามวันที่รับสินค้าในไทย · หักค่าบริการ 15%</p>
        <div className="flex items-center gap-3">
          <input
            type="date"
            aria-label="เลือกวันที่"
            className="field"
            value={date}
            onChange={(e) => pick(e.target.value)}
          />
          <button
            className="whitespace-nowrap text-emerald-700"
            onClick={() => pick("")}
          >
            ทุกวัน
          </button>
        </div>
        {!rows.length ? (
          <p>ยังไม่มีรายการที่รับแล้ว</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="text-right text-sm w-full whitespace-nowrap">
              <thead>
                <tr>
                  <th className="text-left">ร้าน / วันที่</th>
                  <th>ยอดขาย</th>
                  <th>ค่าบริการ</th>
                  <th>จ่ายสุทธิ</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.day + p.store_id} className="border-t">
                    <td className="py-3 pr-2 text-left">
                      {stores.find((s) => s.id === p.store_id)?.name}
                      <br />
                      {p.day}
                    </td>
                    <td>{money(p.gross)}</td>
                    <td className="px-2">{money(p.gp)}</td>
                    <td className="font-bold text-emerald-700">
                      {money(p.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Reconciliation />
      <div className="flex justify-between items-center">
        <h2>ร้านในนครปฐม ({stores.length})</h2>
        <button className="primary !w-auto" onClick={() => open()}>
          <Plus />
          เพิ่มร้าน
        </button>
      </div>
      {stores.map((s) => (
        <button
          className="card p-4 flex gap-3 text-left items-center w-full"
          key={s.id}
          onClick={() => open(s)}
        >
          <img
            className="size-14 rounded-xl object-cover"
            alt=""
            src={s.image_url}
          />
          <div className="flex-1">
            <h3>{s.name}</h3>
            <p className="text-sm">
              {s.zone} · {s.is_active ? "เปิด" : "ปิด"}
            </p>
          </div>
          <Pencil size={18} />
        </button>
      ))}
      <dialog ref={dialog} onClose={() => edit(undefined)}>
        <form
          key={editing?.id || "new"}
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const element = e.currentTarget;
            const form = new FormData(element);
            wait(true);
            try {
              if (!(await saveStore(token, form)))
                return alert("ตรวจสอบเบอร์โทร ผู้ดูแลร้าน ลิงก์แผนที่และรูปภาพ");
              element.reset();
              dialog.current?.close();
              await refresh();
            } catch {
              alert("บันทึกไม่สำเร็จ");
            } finally {
              wait(false);
            }
          }}
        >
          <h2 className="text-xl">{editing ? "แก้ไขร้าน" : "เพิ่มร้านใหม่"}</h2>
          <label className="block">
            เบอร์ติดต่อร้าน
            <input
              className="field"
              name="phone"
              type="tel"
              pattern="0[0-9]{8,9}"
              required
              defaultValue={editing?.contact_phone || ""}
            />
          </label>
          <input type="hidden" name="id" value={editing?.id || ""} />
          <label className="block">
            เจ้าของร้าน
            <select
              name="owner"
              className="field"
              required
              defaultValue={editing?.owner_id || ""}
            >
              <option value="">เลือกบัญชีร้านค้า</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.display_name} ({o.id.slice(0, 8)})
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            โซน
            <select name="zone" className="field" defaultValue={editing?.zone}>
              {zones.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
          {(
            [
              ["name", "ชื่อร้าน", editing?.name],
              ["category", "ประเภทอาหาร", editing?.category],
              ["address", "ที่อยู่", editing?.address],
              ["map", "ลิงก์ Google Maps", editing?.google_maps_url],
              ["image", "ลิงก์รูปภาพ HTTPS", editing?.image_url],
            ] as const
          ).map(([name, label, value]) => (
            <label className="block" key={name}>
              {label}
              <input
                required
                className="field"
                name={name}
                defaultValue={value}
              />
            </label>
          ))}
          <div className="flex gap-4">
            <button type="button" onClick={() => dialog.current?.close()}>
              ยกเลิก
            </button>
            <button disabled={busy} className="primary">
              บันทึก
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
