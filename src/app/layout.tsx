import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "مِرسال | MERSAL Logistics",
  description: "مِرسال… طريقك الأسرع للوصول.",
  applicationName: "MERSAL",
  themeColor: "#FAF9F6"
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="ar" dir="rtl"><body>{children}</body></html>;
}
