import { useRef, useState } from "react";
import { useApp } from "./LiffProvider";
import { newBag } from "@/app/portal";
import { bangkokDay, databaseTime, validWindow } from "@/lib/pickup";
export default function NewBag({ store }: { store: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { token, refresh } = useApp();
  const [busy, wait] = useState(false);
  return (
    <>
      <button
        className="field text-emerald-800 font-semibold"
        onClick={() => dialog.current?.showModal()}
      >
        + เพิ่มถุงใหม่
      </button>
      <dialog ref={dialog}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = e.currentTarget;
            const values = new FormData(form);
            if (
              !validWindow(
                String(values.get("start")),
                String(values.get("end")),
                bangkokDay(databaseTime()),
              )
            )
              return alert("ตรวจเวลาเริ่มและสิ้นสุดรับสินค้าในวันนี้");
            wait(true);
            try {
              if (!(await newBag(token, store, values))) throw Error();
              dialog.current?.close();
              form.reset();
              await refresh();
            } catch {
              alert(
                "เพิ่มถุงไม่ได้ โปรดตรวจข้อมูลอาหาร ราคา จำนวน และเวลาสิ้นสุดการรับวันนี้",
              );
            } finally {
              wait(false);
            }
          }}
        >
          <h2>เพิ่มถุงใหม่สำหรับวันนี้</h2>
          <label className="block">
            ชื่อถุง
            <input className="field" name="title" required />
          </label>
          <label className="block">
            ในถุงอาจมี
            <input className="field" name="description" required />
          </label>
          <label className="block">
            สารก่อภูมิแพ้
            <textarea
              name="allergens"
              required
              rows={2}
              className="field"
              placeholder="ระบุส่วนผสมที่อาจก่อภูมิแพ้ รวมถึงการปนเปื้อนที่อาจเกิดขึ้น"
            />
          </label>
          <label className="block">
            ควรบริโภคก่อน
            <input
              name="best_before"
              type="date"
              min={bangkokDay(databaseTime())}
              required
              className="field"
            />
          </label>
          <label className="block">
            วิธีเก็บรักษา
            <textarea
              name="storage_instructions"
              required
              rows={2}
              className="field"
              placeholder="ระบุวิธีเก็บที่เหมาะกับอาหารในถุง"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {["original", "discount"].map((name) => (
              <label key={name}>
                {name === "original" ? "ราคาเต็ม" : "ราคาขาย"} (บาท)
                <input
                  className="field"
                  name={name}
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>
            ))}
            <label>
              เริ่มรับ
              <input
                type="time"
                className="field"
                name="start"
                required
                defaultValue="17:00"
              />
            </label>
            <label>
              รับถึง
              <input
                type="time"
                className="field"
                name="end"
                required
                defaultValue="20:00"
              />
            </label>
          </div>
          <label className="block">
            จำนวนถุง
            <input
              type="number"
              className="field"
              name="quantity"
              required
              min={0}
              max={9999}
              defaultValue={1}
            />
          </label>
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
    </>
  );
}
