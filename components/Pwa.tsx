"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { Download, RefreshCw, WifiOff, Smartphone } from "lucide-react";

type InstallPrompt = Event & { prompt: () => Promise<void> };
type Check = "idle" | "checking" | "current" | "available" | "failed";
const Context = createContext<{
  installed: boolean;
  prompt?: InstallPrompt;
  install: () => void;
  check: () => void;
  status: Check;
} | null>(null);

const safePaths = ["/", "/favorites", "/profile"];
const enabled =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_TEST_PWA === "true";

async function checkVersion(): Promise<Check> {
  try {
    const result = await fetch("/version.json", {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) return "failed";
    const { release } = await result.json();
    if (
      typeof release !== "string" ||
      !/^(development|[0-9a-f-]{36})$/.test(release)
    )
      return "failed";
    return release === __IMDEE_RELEASE__ ? "current" : "available";
  } catch {
    return "failed";
  }
}

function UpdateButton() {
  return (
    <button
      type="button"
      className="pill bg-white text-emerald-900 min-h-11"
      onClick={() => {
        // Recheck at click time in case an in-app navigation has just started.
        if (navigator.onLine && safePaths.includes(location.pathname))
          location.reload();
      }}
    >
      อัปเดตตอนนี้
    </button>
  );
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const safe = safePaths.includes(path);
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(false);
  const [offline, setOffline] = useState(false);
  const [later, setLater] = useState(false);
  const [status, setStatus] = useState<Check>("idle");

  useEffect(() => {
    const online = () => setOffline(!navigator.onLine);
    online();
    const onInstall = () => {
      setInstalled(true);
      setPrompt(undefined);
    };
    if (
      matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
    )
      onInstall();
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstall);
    if (enabled && window.isSecureContext && "serviceWorker" in navigator) {
      // Some LINE webviews disallow service workers. The online app still works.
      void navigator.serviceWorker
        .register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        })
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstall);
    };
  }, []);

  useEffect(() => {
    if (!safe || !enabled || offline) return;
    let live = true;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      const result = await checkVersion();
      if (live) setStatus(result);
    };
    void poll();
    const id = setInterval(poll, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      live = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [safe, offline]);

  async function install() {
    setPrompt(undefined);
    await prompt?.prompt().catch(() => {});
  }
  async function check() {
    setStatus("checking");
    setStatus(await checkVersion());
  }
  return (
    <Context.Provider value={{ installed, prompt, install, check, status }}>
      {offline && (
        <div role="alert" className="p-5 space-y-3 text-emerald-950">
          <WifiOff />
          <h2>ไม่มีอินเทอร์เน็ต</h2>
          <p>เชื่อมต่ออีกครั้งเพื่อดูข้อมูลล่าสุด หากโอนแล้วให้ตรวจการจองก่อนโอนซ้ำ</p>
        </div>
      )}
      <div hidden={offline}>
        {safe && path !== "/profile" && !later && status === "available" && (
          <aside
            role="status"
            className="bg-emerald-900 text-white p-4 flex flex-wrap items-center gap-3"
          >
            <strong>มีอิ่มดีเวอร์ชันใหม่</strong>
            <UpdateButton />
            <button className="min-h-11" onClick={() => setLater(true)}>
              ไว้ทีหลัง
            </button>
          </aside>
        )}
        {children}
      </div>
    </Context.Provider>
  );
}

export function PwaSettings() {
  const { installed, install, prompt, check, status } = useContext(Context)!;
  return (
    <section className="card p-4 space-y-3">
      <h2 className="flex items-center gap-2 text-emerald-900">
        <Smartphone size={20} />
        {installed ? "อิ่มดีบนเครื่องนี้" : "ติดตั้งอิ่มดีบนมือถือ"}
      </h2>
      {!installed &&
        (prompt ? (
          <button className="primary" onClick={install}>
            <Download size={18} />
            ติดตั้งอิ่มดี
          </button>
        ) : (
          <details className="text-sm text-slate-700 leading-6">
            <summary className="cursor-pointer font-semibold text-emerald-800">
              วิธีเพิ่มไปยังหน้าจอโฮม
            </summary>
            <p className="mt-2">
              ถ้าเปิดใน LINE ให้เปิดเว็บไซต์ในเบราว์เซอร์ของเครื่องก่อน
            </p>
            <p>iPhone เปิด Safari → แชร์ → เพิ่มไปยังหน้าจอโฮม</p>
            <p>Android เปิด Chrome → เมนู ⋮ → เพิ่มลงในหน้าจอหลัก → ติดตั้ง</p>
          </details>
        ))}
      <p className="text-sm text-slate-600">
        ต้องเชื่อมต่ออินเทอร์เน็ตเพื่อดูและทำรายการ
      </p>
      <div aria-live="polite" className="border-t pt-3">
        {status === "available" ? (
          <div className="bg-emerald-900 p-3 rounded-xl text-white space-y-2">
            <p>มีอิ่มดีเวอร์ชันใหม่</p>
            <UpdateButton />
          </div>
        ) : (
          <>
            <button
              className="flex items-center gap-2 text-emerald-800 min-h-11 font-semibold"
              onClick={check}
              disabled={status === "checking"}
            >
              <RefreshCw size={18} />{" "}
              {status === "checking" ? "กำลังตรวจสอบ" : "ตรวจสอบการอัปเดต"}
            </button>
            {status === "current" && (
              <p className="text-sm">คุณใช้เวอร์ชันล่าสุดแล้ว</p>
            )}
            {status === "failed" && (
              <p className="text-sm">ตรวจสอบไม่สำเร็จ ลองใหม่อีกครั้ง</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function PwaInstallBanner() {
  const { installed, install, prompt } = useContext(Context)!;
  const [visible, setVisible] = useState(false);
  const [lineBrowser, setLineBrowser] = useState(false);

  useEffect(() => {
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const dismissed = localStorage.getItem("imdee-install-dismissed") === "1";
    setLineBrowser(/Line/i.test(navigator.userAgent));
    setVisible(mobile && !installed && !dismissed);
  }, [installed]);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem("imdee-install-dismissed", "1");
    setVisible(false);
  };

  return (
    <aside className="mx-4 rounded-2xl border border-emerald-100 bg-white p-3 flex items-center gap-3 shadow-sm">
      <div className="size-10 rounded-xl bg-emerald-100 text-emerald-800 grid place-items-center shrink-0">
        <Smartphone size={20} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-emerald-950">ใช้อิ่มดีเหมือนแอป</p>
        <p className="text-xs text-slate-600 leading-5">
          {lineBrowser
            ? "เปิดจากเบราว์เซอร์ของเครื่องเพื่อติดตั้ง"
            : "เพิ่มลงหน้าจอโฮมเพื่อเข้าใช้งานเร็วขึ้น"}
        </p>
      </div>
      {prompt && !lineBrowser ? (
        <button
          type="button"
          className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-bold text-white min-h-11"
          onClick={install}
        >
          ติดตั้ง
        </button>
      ) : (
        <button
          type="button"
          className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-bold text-white min-h-11"
          onClick={() => {
            dismiss();
            location.href = "/profile";
          }}
        >
          ดูวิธี
        </button>
      )}
      <button
        type="button"
        aria-label="ปิดคำแนะนำติดตั้ง"
        className="text-slate-400 px-1 min-h-11"
        onClick={dismiss}
      >
        ×
      </button>
    </aside>
  );
}
