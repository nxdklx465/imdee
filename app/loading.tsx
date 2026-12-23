export default function Loading() {
  return (
    <div className="p-4 space-y-4 motion-safe:animate-pulse" role="status">
      <span className="sr-only">กำลังโหลด</span>
      <div className="rounded-2xl bg-emerald-100 h-48" />
      <div className="rounded-full bg-slate-200 h-5 w-2/3" />
      <div className="rounded-full bg-slate-200 h-3 w-1/2" />
      <div className="rounded-2xl bg-white h-36" />
    </div>
  );
}
