"use client";
import { useParams, useRouter } from "next/navigation";
import { Favorite, useMarket, discount } from "@/components/Market";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  MapPin,
  Clock3,
  Share2,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { useApp } from "@/components/LiffProvider";
import { Stepper } from "@/components/Stepper";
import { hours, money } from "@/lib/config";
import { reserveBag } from "@/app/payment";
import { usePickupTime } from "@/components/usePickupTime";
import { canBookToday, thaiDate } from "@/lib/pickup";
import Live from "@/components/Live";
export default function Detail() {
  const { id } = useParams();
  const request = useRef("");
  const { stores, bags, token, refresh, user } = useApp();
  const router = useRouter();
  const [count, set] = useState(1);
  const [busy, wait] = useState(false);
  const b = bags.find((b) => b.id === id);
  const s = stores.find((s) => s.is_active && s.id === b?.store_id);
  const { seen } = useMarket();
  const now = usePickupTime(bags);
  const open = !!b && !!s && canBookToday(b, now);
  const [message, notify] = useState("");
  useEffect(() => {
    request.current = "";
    if (open && b) seen(b.id);
  }, [id, open]);
  if (!b || !s || !open)
    return (
      <Link href="/" className="block p-8">
        ถุงนี้ปิดรับจองแล้วหรือไม่พร้อมขาย · กลับหน้าหลัก
      </Link>
    );
  const own = s.owner_id === user.id;
  const max = Math.min(b.quantity_available, 2),
    q = Math.min(count, max);
  async function reserve() {
    if (own || busy) return;
    wait(true);
    try {
      const { order, error } = await reserveBag(
        token,
        String(id),
        q,
        (request.current ||= crypto.randomUUID()),
      );
      if (!order) {
        alert(error);
        await refresh();
        return;
      }
      await refresh();
      router.push("/checkout/" + order);
    } catch {
      alert("กรุณาตรวจสอบการจองของฉัน");
    } finally {
      wait(false);
    }
  }
  return (
    <main>
      <Live />
      <div className="relative">
        <img
          className="w-full h-64 object-cover"
          src={s.image_url}
          alt={s.name}
        />
        <div className="absolute inset-x-4 top-4 flex gap-2 items-center">
          <Link aria-label="กลับ" href="/" className="round mr-auto">
            <ArrowLeft size={20} />
          </Link>
          <button
            className="round"
            aria-label="แชร์ถุง"
            onClick={async () => {
              try {
                if (navigator.share)
                  await navigator.share({
                    title: s.name,
                    text: b.title,
                    url: location.href,
                  });
                else {
                  await navigator.clipboard.writeText(location.href);
                  notify("คัดลอกลิงก์แล้ว");
                }
              } catch (e) {
                if ((e as Error).name !== "AbortError")
                  notify("แชร์ไม่ได้ กรุณาคัดลอกลิงก์จากเบราว์เซอร์");
              }
            }}
          >
            <Share2 size={18} />
          </button>
          <Favorite bag={b} />
        </div>
      </div>
      <section className="bg-gray-50 rounded-t-[30px] -mt-7 relative p-5 space-y-4">
        <p role="status" className="empty:hidden text-sm text-emerald-700">
          {message}
        </p>
        <div className="flex items-center justify-between">
          <span className="font-semibold text-emerald-700">
            {s.category} · {s.zone}
          </span>
          <span className="bg-amber-100 text-amber-900 rounded-full text-xs px-3 py-1.5 font-bold">
            {b.quantity_available
              ? "เหลือ " + b.quantity_available + " ถุง"
              : "หมดแล้ว"}
          </span>
        </div>
        <div>
          <h1 className="text-2xl">{s.name}</h1>
          <p className="text-slate-600">{b.title}</p>
        </div>
        <div className="flex items-center gap-3">
          <b className="text-3xl text-emerald-600">{money(b.discount_price)}</b>
          <del className="text-slate-500">{money(b.original_price)}</del>
          <span className="rounded-lg bg-emerald-100 text-emerald-900 px-2 py-1 font-semibold text-sm">
            ลด {discount(b)}%
          </span>
        </div>
        <div className="card p-4 space-y-3 text-sm">
          <p className="flex gap-2 items-center font-semibold">
            <Clock3 size={19} className="text-emerald-600" />
            รับวันนี้ {hours(b)}
          </p>
          <a
            className="flex gap-2 items-start"
            target="_blank"
            rel="noreferrer"
            href={s.google_maps_url}
          >
            <MapPin className="text-emerald-600 shrink-0" size={19} />
            <span>
              {s.address}
              <span className="flex gap-1 text-emerald-700 mt-1 font-semibold">
                เปิดแผนที่ใน Google Maps <ExternalLink size={15} />
              </span>
            </span>
          </a>
        </div>
        <div className="space-y-2">
          <h2 className="flex gap-2 items-center">
            <Sparkles className="text-amber-500" size={18} />
            ในถุงอาจมีอะไรบ้าง
          </h2>
          <p className="text-sm">{b.description}</p>
          <dl className="card p-4 text-sm space-y-2 break-words">
            <div className="bg-amber-50 p-3 rounded-xl text-amber-950">
              <dt className="font-bold">สารก่อภูมิแพ้</dt>
              <dd>{b.allergens}</dd>
              <dd className="mt-1 text-xs">หากแพ้อาหาร โปรดสอบถามร้านก่อนจอง</dd>
            </div>
            <div>
              <dt className="font-semibold">ควรบริโภคก่อน</dt>
              <dd>{thaiDate(b.best_before!)}</dd>
            </div>
            <div>
              <dt className="font-semibold">วิธีเก็บรักษา</dt>
              <dd>{b.storage_instructions}</dd>
            </div>
          </dl>
        </div>
        <div className="flex justify-between items-center">
          <div>
            <h2>จำนวนถุง</h2>
            <p className="text-sm">
              ประหยัด {money((b.original_price - b.discount_price) * q)}
            </p>
          </div>
          <Stepper
            value={q}
            change={(v) => {
              request.current = "";
              set(v);
            }}
            disabled={busy || own}
            min={1}
            max={max}
          />
        </div>
      </section>
      <footer className="bar">
        <button
          disabled={busy || !q || own}
          onClick={reserve}
          className="primary"
        >
          {own
            ? "เจ้าของร้านจองถุงของร้านตัวเองไม่ได้"
            : busy
              ? "กำลังจอง…"
              : q
                ? "จองถุงเซอร์ไพรส์ • " + money(q * b.discount_price)
                : "หมดแล้ว"}
        </button>
      </footer>
    </main>
  );
}
