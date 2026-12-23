import type { Bag } from "@/types/database";

// Bangkok is UTC+07. Keep comparisons independent of the customer's time zone.
export function pickupEnd(b: Bag) {
  return Date.parse(b.pickup_date + "T" + b.pickup_end_time + "+07:00");
}
export function bangkokDay(now = Date.now()) {
  return new Date(now + 7 * 3600000).toISOString().slice(0, 10);
}
export function canBookToday(b: Bag, now: number) {
  return Boolean(
    b.allergens?.trim() &&
    b.storage_instructions?.trim() &&
    b.best_before &&
    b.best_before >= b.pickup_date &&
    b.pickup_date === bangkokDay(now) &&
    now < pickupEnd(b),
  );
}
export function thaiDate(date: string) {
  return new Date(date + "T00:00:00+07:00").toLocaleDateString("th-TH", {
    dateStyle: "medium",
    timeZone: "Asia/Bangkok",
  });
}
let timeBase: { server: number; local: number } | undefined;
export function syncDatabaseTime(server: string) {
  const ms = Date.parse(server);
  if (Number.isFinite(ms)) timeBase = { server: ms, local: performance.now() };
}
export function databaseTime() {
  return timeBase
    ? timeBase.server + performance.now() - timeBase.local
    : Date.now();
}
export function validWindow(
  start: string,
  end: string,
  day: string,
  now = databaseTime(),
) {
  return (
    /^\d\d:\d\d$/.test(start) &&
    /^\d\d:\d\d$/.test(end) &&
    start < end &&
    day === bangkokDay(now) &&
    Date.parse(day + "T" + end + ":00+07:00") > now
  );
}
