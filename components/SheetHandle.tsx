"use client";
import { useEffect, useRef } from "react";
import { attachSheet } from "@/lib/gestures";
export function SheetHandle() {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => attachSheet(ref.current!), []);
  return (
    <button
      ref={ref}
      type="button"
      className="sheet-handle"
      aria-label="ลากลงหรือแตะเพื่อปิดแผง"
    />
  );
}
