import "@fontsource/noto-sans-thai/400.css";
import "@fontsource/noto-sans-thai/600.css";
import "@fontsource/noto-sans-thai/700.css";
import "./globals.css";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { PwaProvider } from "@/components/Pwa";
export const viewport = { themeColor: "#065f46" };
export const metadata = {
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "อิ่มดี" },
  title: "อิ่มดี • นครปฐม",
  description: "อร่อยคุ้ม ช่วยลดอาหารเหลือในนครปฐม",
};
import LiffProvider from "@/components/LiffProvider";
export default async function Layout({ children }: { children: ReactNode }) {
  // Each HTML response needs its own CSP nonce.
  await connection();
  return (
    <html lang="th">
      <body>
        <div className="max-w-md mx-auto bg-gray-50 min-h-screen">
          <PwaProvider>
            <LiffProvider>{children}</LiffProvider>
          </PwaProvider>
        </div>
      </body>
    </html>
  );
}
