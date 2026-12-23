import { Minus, Plus } from "lucide-react";
export function Stepper({
  value,
  min = 0,
  max = 9999,
  change,
  disabled = false,
}: {
  value: number;
  min?: number;
  max?: number;
  change: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex gap-4 items-center text-xl font-bold">
      <button
        aria-label="ลดจำนวน"
        disabled={disabled || value <= min}
        className="p-3 rounded-2xl bg-emerald-50 text-emerald-800"
        onClick={() => change(value - 1)}
      >
        <Minus />
      </button>
      <span key={value} className="quantity tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        aria-label="เพิ่มจำนวน"
        disabled={disabled || value >= max}
        className="p-3 rounded-2xl bg-emerald-600 text-white"
        onClick={() => change(value + 1)}
      >
        <Plus />
      </button>
    </div>
  );
}
