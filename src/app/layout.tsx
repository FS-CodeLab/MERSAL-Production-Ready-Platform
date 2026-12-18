import type { Metadata } from "next";
import "./globals.css";
import "./mersal-interactions.css";
import { PwaRegister } from "@/components/pwa-register";
import { NotificationCenter } from "@/components/notification-center";
export const metadata: Metadata = {title:"مِرسال | للنقليات والخدمات اللوجستية",description:"مِرسال… طريقك الأسرع للوصول",applicationName:"مِرسال",manifest:"/manifest.webmanifest",appleWebApp:{capable:true,title:"مِرسال",statusBarStyle:"black-translucent"},themeColor:"#101d32"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ar" dir="rtl"><body><PwaRegister/><NotificationCenter/>{children}</body></html>}