import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"مِرسال | للنقليات والخدمات اللوجستية",description:"مِرسال… طريقك الأسرع للوصول",applicationName:"مِرسال"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ar" dir="rtl"><body>{children}</body></html>}
