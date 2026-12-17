import Link from "next/link";
import { ReactNode } from "react";
import { LayoutDashboard, ShoppingBag, Package, Wallet, Users, Settings, Truck, Store, ReceiptText, Tags, CreditCard, Headset, ShieldCheck, Bell, UserCircle, FileText } from "lucide-react";
import { SignOutButton } from "@/components/sign-out";
import type { AppRole, SessionContext } from "@/lib/auth";

const common = [
 {href:"",label:"الرئيسية",icon:LayoutDashboard},
 {href:"orders",label:"الطلبات",icon:ShoppingBag},
 {href:"wallet",label:"المحفظة",icon:Wallet}
];
const customer = [...common,{href:"discover",label:"اكتشف المتاجر",icon:Store},{href:"addresses",label:"عناويني",icon:Truck},{href:"notifications",label:"الإشعارات",icon:Bell},{href:"support",label:"الدعم والمساعدة",icon:Headset},{href:"profile",label:"ملفي الشخصي",icon:UserCircle}];
const operator = [...common,{href:"products",label:"المنتجات والمخزون",icon:Package},{href:"business",label:"لوحة المنشأة",icon:Store},{href:"captain",label:"مهام التوصيل",icon:Truck},{href:"documents",label:"الوثائق والتوثيق",icon:FileText},{href:"subscriptions",label:"الاشتراكات",icon:Tags}];
const admin = [...common,{href:"users",label:"المستخدمون",icon:Users},{href:"businesses",label:"المنشآت والكباتن",icon:Store},{href:"jobs",label:"طلبات التوظيف",icon:Users},{href:"documents",label:"مراجعة الوثائق",icon:FileText},{href:"accounting",label:"المحاسبة",icon:ReceiptText},{href:"payments",label:"مزودو الدفع",icon:CreditCard},{href:"coupons",label:"الكوبونات",icon:Tags},{href:"support",label:"الدعم",icon:Headset},{href:"security",label:"الصلاحيات والتدقيق",icon:ShieldCheck},{href:"settings",label:"الإعدادات",icon:Settings}];

export function PortalShell({kind,session,children}:{kind:"customer"|"portal"|"admin";session:SessionContext;children:ReactNode}) {
 const nav=kind==="customer"?customer:kind==="portal"?operator.filter(item=>item.href===" "||item.href===""||item.href==="orders"||item.href==="wallet"||(session.roles.includes("captain")&&["captain","documents"].includes(item.href))||(session.roles.includes("business")&&["business","products","subscriptions","documents"].includes(item.href))):admin;
 const title=kind==="customer"?"بوابة العملاء":kind==="portal"?(session.roles.includes("business")&&!session.roles.includes("captain")?"بوابة المنشآت":session.roles.includes("captain")&&!session.roles.includes("business")?"بوابة الكابتن":"بوابة التشغيل"):"الإدارة المركزية";
 const roleLabels:Record<AppRole,string>={citizen:"عميل",captain:"كابتن",business:"منشأة",employee:"موظف",admin:"مدير النظام"};
 const base=kind==="customer"?"/customer":kind==="portal"?"/portal":"/admin";
 return <div className="app-shell" dir="rtl">
  <aside className="sidebar">
   <Link className="brand" href={base}><img className="brand-logo-small" src="https://i.postimg.cc/ZYH8CRgX/Gemini-Generated-Image-8f89947a9bcbd28f-(1).jpg" alt="شعار مِرسال"/><span><b>مِرسال</b><small>للنقليات والخدمات اللوجستية</small></span></Link>
   <div className="side-caption">{title}</div>
   <nav>{nav.map(item=>{const Icon=item.icon;return <Link key={item.href} href={item.href?base+"/"+item.href:base} className="nav-link"><Icon size={18}/><span>{item.label}</span></Link>})}</nav>
   <div className="sidebar-bottom"><span className="status-dot"/> متصل بالخدمات <small>الإصدار 1.0</small></div>
  </aside>
  <main className="main-area">
   <header className="topbar"><div><span className="eyebrow">{title}</span><h1>مرحبًا، {session.profile?.full_name || "بك"}</h1></div>
    <div className="top-actions"><span className="role-chip">{session.roles.map(r=>roleLabels[r]).join(" • ")}</span><SignOutButton/></div>
   </header>
   <section className="page-content">{children}</section>
  </main>
 </div>;
}
