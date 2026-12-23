"use client";
import { useRef, useState, useDeferredValue, useMemo } from "react";
import {
  MapPin,
  SlidersHorizontal,
  Search,
  X,
  ArrowRight,
  ChevronDown,
  ShoppingBag,
  QrCode,
  Store,
  ArrowUpDown,
  Leaf,
  SearchX,
} from "lucide-react";
import { Brand } from "@/components/Brand";
import { useApp } from "@/components/LiffProvider";
import { MarketArt } from "@/components/MarketArt";
import { SheetHandle } from "@/components/SheetHandle";
import {
  useMarket,
  defaults,
  discount,
  availableBags,
  BagGrid,
} from "@/components/Market";
import { zones, money } from "@/lib/config";
import Link from "next/link";
import Live from "@/components/Live";
import { usePickupTime } from "@/components/usePickupTime";
import { PwaInstallBanner } from "@/components/Pwa";

const sorts = ["แนะนำ", "ราคาต่ำสุด", "ลดมากสุด", "รับได้เร็วสุด"];
function Options({
  values,
  selected,
  choose,
}: {
  values: string[];
  selected: string;
  choose: (v: string) => void;
}) {
  return (
    <div className="flex gap-2 flex-wrap">
      {values.map((v) => (
        <button
          key={v}
          className="pill"
          aria-pressed={v === selected}
          onClick={() => choose(v)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
export default function Home() {
  const { stores, bags, user } = useApp();
  const { filters: f, filter } = useMarket();
  const [draft, setDraft] = useState(f);
  const modal = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const query = useDeferredValue(f.query.trim().toLowerCase());
  const now = usePickupTime(bags);
  const all = useMemo(
    () => availableBags(stores, bags, now),
    [stores, bags, now],
  );
  const categories = ["ทุกประเภท", ...new Set(all.map(({ s }) => s.category))];
  const items = useMemo(
    () =>
      all
        .filter(
          ({ b, s }) =>
            (f.zone === "ทั้งหมด" || s.zone === f.zone) &&
            (f.category === "ทุกประเภท" || s.category === f.category) &&
            (!f.available || b.quantity_available > 0) &&
            (!f.budget || b.discount_price <= f.budget) &&
            (!f.period ||
              (f.period === 1
                ? b.pickup_start_time < "18:00"
                : b.pickup_start_time >= "18:00")) &&
            [b.title, b.description, s.name, s.category, s.zone].some((v) =>
              v.toLowerCase().includes(query),
            ),
        )
        .sort(
          ({ b: a }, { b }) =>
            Number(!a.quantity_available) - Number(!b.quantity_available) ||
            (f.sort === sorts[1]
              ? a.discount_price - b.discount_price
              : f.sort === sorts[2]
                ? discount(b) - discount(a)
                : f.sort === sorts[3]
                  ? a.pickup_start_time.localeCompare(b.pickup_start_time)
                  : 0),
        ),
    [all, query, f.zone, f.category, f.available, f.budget, f.period, f.sort],
  );
  const count = [
    f.category !== defaults.category,
    f.budget,
    f.available,
    f.period,
  ].filter(Boolean).length;
  const open = () => {
    setDraft(f);
    modal.current?.showModal();
  };
  return (
    <main className="space-y-4 pt-4">
      <Live />
      <header className="flex justify-between items-center px-4">
        <Brand />
        <div className="flex items-center gap-3">
          <button
            className="flex gap-1 items-center font-semibold text-sm"
            onClick={open}
          >
            <MapPin size={17} className="text-emerald-600" />
            เมืองนครปฐม
            <ChevronDown size={14} />
          </button>
          <Link
            aria-label="บัญชีของฉัน"
            href="/profile"
            className="grid place-items-center rounded-full bg-[#ffdf8e] text-[#72420a] font-bold size-10"
          >
            {user.picture_url ? (
              <img
                className="size-full rounded-full"
                src={user.picture_url}
                alt=""
              />
            ) : (
              user.display_name[0]
            )}
          </Link>
        </div>
      </header>
      <PwaInstallBanner />
      <div className="px-4 flex gap-2">
        <label className="search flex items-center gap-2 bg-white rounded-2xl px-3 flex-1 min-w-0">
          <Search size={20} className="text-emerald-700 shrink-0" />
          <input
            type="search"
            aria-label="ค้นหาร้านหรืออาหาร"
            className="w-full min-w-0 bg-transparent py-3 outline-none"
            placeholder="ค้นหาร้านหรืออาหารที่ชอบ"
            value={f.query}
            onChange={(e) => filter({ ...f, query: e.target.value })}
          />
        </label>
        <button
          aria-label="ตัวกรอง"
          className="relative bg-emerald-600 size-12 text-white rounded-2xl grid place-items-center"
          onClick={open}
        >
          <SlidersHorizontal size={21} />
          {count > 0 && (
            <span className="absolute -top-1 -right-1 text-xs bg-amber-200 rounded-full size-5 text-emerald-950 grid place-items-center">
              {count}
            </span>
          )}
        </button>
      </div>
      {!f.query && (
        <div className="px-4">
          <section className="hero">
            <MarketArt />
            <div className="relative pointer-events-none">
              <p className="flex gap-1 items-center text-xs text-[#c7f7d9]">
                <Leaf size={15} />
                ลดอาหารเหลือไปด้วยกัน
              </p>
              <h1 className="mt-2 text-[clamp(22px,6.6vw,28px)] leading-[1.25]">
                อิ่มอร่อยสุดคุ้ม
                <br />
                <span className="text-[#ffe07d]">ลุ้นทุกถุง!</span>
              </h1>
              <button
                onClick={() => help.current?.showModal()}
                className="pointer-events-auto mt-3 inline-flex items-center gap-2 px-3 py-2 rounded-full bg-[#ffe07d] text-emerald-950 font-bold text-xs"
              >
                จองยังไง <ArrowRight size={15} />
              </button>
            </div>
          </section>
        </div>
      )}
      <div className="rail">
        {["ทั้งหมด", ...zones].map((z) => (
          <button
            className="pill shrink-0"
            aria-pressed={f.zone === z}
            onClick={() => filter({ ...f, zone: z })}
            key={z}
          >
            {z}
          </button>
        ))}
      </div>
      <div className="px-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl" aria-live="polite">
            {f.query ? "ผลการค้นหา" : "ถุงใกล้คุณ"}{" "}
            <span className="text-sm font-semibold text-emerald-700">
              ({items.length})
            </span>
          </h2>
          <label className="flex gap-1.5 items-center relative text-sm font-semibold py-1">
            <ArrowUpDown size={15} />
            {f.sort}
            <ChevronDown size={14} />
            <select
              aria-label="เรียงตาม"
              value={f.sort}
              className="absolute inset-0 w-full opacity-0"
              onChange={(e) => filter({ ...f, sort: e.target.value })}
            >
              {sorts.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        {!!count && (
          <button
            className="text-sm text-emerald-700 flex gap-1 items-center text-left"
            onClick={() =>
              filter({
                ...defaults,
                zone: f.zone,
                query: f.query,
                sort: f.sort,
              })
            }
          >
            {[
              f.category !== defaults.category && f.category,
              f.budget > 0 && "ไม่เกิน " + money(f.budget),
              f.period > 0 && (f.period === 1 ? "ก่อน 18 น." : "ตั้งแต่ 18 น."),
              f.available && "มีของ",
            ]
              .filter(Boolean)
              .join(" · ")}{" "}
            <X size={16} />
          </button>
        )}
        <BagGrid items={items} />
        {!items.length && (
          <div className="text-center card p-8 space-y-4">
            <SearchX className="mx-auto text-emerald-600" size={36} />
            <h2>{all.length ? "ไม่พบถุงที่ตรงกัน" : "ตอนนี้ไม่มีถุงที่เปิดรับจอง"}</h2>
            {all.length ? (
              <button className="primary" onClick={() => filter(defaults)}>
                ดูถุงทั้งหมด
              </button>
            ) : (
              <p className="text-sm text-slate-600">
                ลองกลับมาดูอีกครั้งเมื่อร้านลงถุงรอบใหม่
              </p>
            )}
          </div>
        )}
      </div>
      <dialog ref={modal} className="sheet" aria-label="เลือกตัวกรอง">
        <SheetHandle />
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl">ตัวกรอง</h2>
            <button
              className="round"
              aria-label="ปิด"
              onClick={() => modal.current?.close()}
            >
              <X />
            </button>
          </div>
          <h3>พื้นที่รับอาหาร</h3>
          <Options
            values={["ทั้งหมด", ...zones]}
            selected={draft.zone}
            choose={(zone) => setDraft({ ...draft, zone })}
          />
          <h3>ประเภทอาหาร</h3>
          <Options
            values={categories}
            selected={draft.category}
            choose={(category) => setDraft({ ...draft, category })}
          />
          <h3>ราคาต่อถุง</h3>
          <Options
            values={["ไม่จำกัด", "ไม่เกิน ฿50", "ไม่เกิน ฿80", "ไม่เกิน ฿100"]}
            selected={draft.budget ? "ไม่เกิน " + money(draft.budget) : "ไม่จำกัด"}
            choose={(v) =>
              setDraft({ ...draft, budget: Number(v.split("฿")[1] || 0) })
            }
          />
          <h3>เวลาเริ่มรับ</h3>
          <Options
            values={["ทุกเวลา", "ก่อน 18 น.", "ตั้งแต่ 18 น."]}
            selected={["ทุกเวลา", "ก่อน 18 น.", "ตั้งแต่ 18 น."][draft.period]}
            choose={(v) =>
              setDraft({
                ...draft,
                period: ["ทุกเวลา", "ก่อน 18 น.", "ตั้งแต่ 18 น."].indexOf(v),
              })
            }
          />
          <label className="flex gap-2 items-center">
            <input
              className="size-5 accent-emerald-600"
              type="checkbox"
              checked={draft.available}
              onChange={(e) =>
                setDraft({ ...draft, available: e.target.checked })
              }
            />
            เฉพาะถุงที่ยังจองได้
          </label>
          <div className="flex gap-4 items-center">
            <button
              className="whitespace-nowrap"
              onClick={() => setDraft({ ...defaults, query: f.query })}
            >
              ล้างตัวกรอง
            </button>
            <button
              className="primary"
              onClick={() => {
                filter(draft);
                modal.current?.close();
              }}
            >
              ดูผลลัพธ์
            </button>
          </div>
        </div>
      </dialog>
      <dialog ref={help} aria-label="วิธีจอง" className="sheet">
        <SheetHandle />
        <h2 className="text-xl mb-5">รับถุงเซอร์ไพรส์ใน 3 ขั้นตอน</h2>
        {(
          [
            [ShoppingBag, "เลือกถุง", "ดูเวลารับและสอบถามร้านหากแพ้อาหาร"],
            [
              QrCode,
              "จองและชำระเงิน",
              "แนบสลิปก่อนหมดเวลาที่แสดง แล้วรอร้านตรวจเงินเข้า",
            ],
            [Store, "ไปรับที่ร้าน", "แสดงรหัสการจองให้ร้านค้ายืนยันรับของ"],
          ] as const
        ).map(([Icon, title, text]) => (
          <div className="flex gap-3 mb-6" key={title}>
            <Icon className="text-emerald-600 shrink-0" />
            <div>
              <h3>{title}</h3>
              <p className="text-sm text-slate-600">{text}</p>
            </div>
          </div>
        ))}
        <form method="dialog">
          <button className="primary">เริ่มเลือกถุง</button>
        </form>
      </dialog>
    </main>
  );
}
