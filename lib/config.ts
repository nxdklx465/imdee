export const demo =
  process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_DEV_BYPASS_LIFF === "true";
export const zones = ["รอบ ม.ศิลปากร", "องค์พระปฐมเจดีย์", "ถนนทรงพล"];
export const money = (value: number) =>
  "฿" + value.toLocaleString("th-TH", { maximumFractionDigits: 2 });
export const hours = (bag: {
  pickup_start_time: string;
  pickup_end_time: string;
}) =>
  bag.pickup_start_time.slice(0, 5) +
  " – " +
  bag.pickup_end_time.slice(0, 5) +
  " น.";
