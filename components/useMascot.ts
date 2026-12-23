"use client";
import { useEffect, useRef } from "react";
import { attachMascot } from "@/lib/gestures";
export function useMascot() {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => attachMascot(ref.current!), []);
  return ref;
}
