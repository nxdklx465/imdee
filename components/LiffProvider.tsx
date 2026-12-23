"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { load, type Snapshot } from "@/app/actions";
import { syncDatabaseTime } from "@/lib/pickup";
import { demo } from "@/lib/config";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Heart,
  UserRound,
  ReceiptText,
  Store,
  Settings,
  LoaderCircle,
} from "lucide-react";
import { MarketProvider } from "./Market";
import { Brand } from "./Brand";
const Context = createContext<
  (Snapshot & { token: string; refresh: () => Promise<void> }) | null
>(null);
export const useApp = () => useContext(Context)!;
let login: Promise<string> | undefined;
async function signIn() {
  if (demo) return localStorage.getItem("role") || "customer";
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  if (!liffId) throw Error("กรุณาตั้งค่า LIFF ID");
  const liff = (await import("@line/liff")).default;
  await liff.init({ liffId });
  if (!liff.isLoggedIn()) {
    liff.login({ redirectUri: location.href });
    throw Error("LINE_LOGIN_REDIRECT");
  }
  const { userId, displayName } = await liff.getProfile();
  const token = liff.getIDToken();
  // Only the independently verified ID token is sent to the server.
  if (!userId || !displayName || !token)
    throw Error("กรุณาเปิดสิทธิ์โปรไฟล์และ OpenID");
  return token;
}
export default function LiffProvider({ children }: { children: ReactNode }) {
  const [data, set] = useState<Snapshot>();
  const [token, save] = useState("");
  const [error, fail] = useState("");
  const [suspended, suspend] = useState(false);
  const path = usePathname();
  const lastSnapshot = useRef("");
  const outstanding = useRef<Promise<void> | null>(null);
  const refresh = useCallback(async () => {
    if (outstanding.current) await outstanding.current;
    if (outstanding.current) return outstanding.current;
    const operation = async () => {
      let watchdog: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        watchdog = setTimeout(() => reject(Error("timeout")), 22000);
      });
      try {
        const t = await Promise.race([(login ??= signIn()), timeout]);
        if (t) {
          const next = await Promise.race([load(t), timeout]);
          if ("error" in next) {
            if (next.error === "session") {
              login = undefined;
              lastSnapshot.current = "";
              set(undefined);
              save("");
              fail("เซสชัน LINE หมดอายุ เปิดแอปใหม่เพื่อเข้าสู่ระบบอีกครั้ง");
              const liff = (await import("@line/liff")).default;
              if (!liff.isInClient() && liff.isLoggedIn()) liff.logout();
            } else
              fail(
                next.error === "config"
                  ? "ระบบยังตั้งค่าไม่ครบ โปรดติดต่อผู้ดูแล"
                  : "เชื่อมต่อระบบไม่ได้ โปรดลองอีกครั้ง",
              );
            return;
          }
          save(t);
          syncDatabaseTime(next.server_now);
          // Avoid rerendering the feed on unchanged background polls.
          const fingerprint = JSON.stringify({
            ...next,
            server_now: undefined,
          });
          if (lastSnapshot.current !== fingerprint) {
            lastSnapshot.current = fingerprint;
            set(next);
          }
          fail("");
        }
      } catch (e) {
        login = undefined;
        fail("เชื่อมต่อระบบไม่ได้ โปรดเปิดใหม่หรือตรวจการเชื่อมต่อ");
      } finally {
        clearTimeout(watchdog);
      }
    };
    outstanding.current = operation().finally(() => {
      outstanding.current = null;
    });
    return outstanding.current;
  }, []);
  useEffect(() => {
    const background = () => {
      if (navigator.onLine && !document.hidden && !outstanding.current)
        void refresh();
    };
    background();
    window.addEventListener("focus", background);
    return () => window.removeEventListener("focus", background);
  }, [refresh, path]);
  useEffect(() => {
    // Keep an in-progress file selection mounted, but recheck the session and
    // current order before revealing it after a disconnect or history restore.
    let generation = 0;
    const hide = () => {
      generation++;
      suspend(true);
    };
    const resume = async () => {
      if (document.hidden || !navigator.onLine) return hide();
      const current = ++generation;
      suspend(true);
      await refresh();
      if (generation === current) suspend(false);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) void resume();
    };
    window.addEventListener("offline", hide);
    window.addEventListener("online", resume);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", resume);
    return () => {
      generation++;
      window.removeEventListener("offline", hide);
      window.removeEventListener("online", resume);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [refresh]);
  if (error || !data)
    return (
      <div className="p-8 space-y-5">
        <Brand />
        {error ? (
          <>
            <p>{error}</p>
            <button className="primary" onClick={() => location.reload()}>
              ลองอีกครั้ง
            </button>
          </>
        ) : (
          <LoaderCircle className="animate-spin text-emerald-600" />
        )}
      </div>
    );
  const role = data.user.role;
  const links = [
    ["/", "ค้นหาถุง", Compass],
    ["/favorites", "ที่บันทึก", Heart],
    ["/orders", "การจองของฉัน", ReceiptText],
    ...(role === "merchant"
      ? [["/merchant", "ร้านค้า", Store] as const]
      : role === "admin"
        ? [["/admin", "จัดการ", Settings] as const]
        : []),
    ["/profile", "บัญชี", UserRound],
  ] as const;
  const position = links.findIndex(([url]) => url === path);
  const active = data.orders.filter(
    (o) =>
      o.user_id === data.user.id &&
      ["paid", "pending_payment", "slip_submitted", "slip_rejected"].includes(
        o.status,
      ),
  ).length;
  return (
    <Context.Provider value={{ ...data, token, refresh }}>
      {suspended && (
        <p role="status" className="p-5">
          กำลังตรวจสอบข้อมูลล่าสุด
        </p>
      )}
      <div hidden={suspended}>
        <MarketProvider id={data.user.id} key={data.user.id}>
          <div className="pb-28">{children}</div>
        </MarketProvider>
        {!/^\/(store|checkout)\//.test(path) && (
          <nav className="bar tabbar">
            <span
              aria-hidden="true"
              className="slider"
              style={{
                width: 100 / links.length + "%",
                transform: "translateX(" + position * 100 + "%)",
              }}
            />
            {links.map(([url, label, Icon]) => (
              <Link
                key={url}
                href={url}
                aria-current={path === url ? "page" : undefined}
                className={
                  "tab " +
                  (path === url ? "text-emerald-600" : "text-slate-500")
                }
              >
                <span className="relative">
                  <Icon size={22} />
                  {url === "/orders" && active > 0 && (
                    <b className="absolute -top-1 -right-3 bg-orange-500 rounded-full text-white px-1 text-[10px]">
                      {active}
                    </b>
                  )}
                </span>
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </Context.Provider>
  );
}
