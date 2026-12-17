import Link from "next/link";
import { ReactNode } from "react";
import { LayoutDashboard, ShoppingBag, Package, Wallet, Users, Settings, Truck, Store, ReceiptText, Tags, CreditCard, Headset, ShieldCheck } from "lucide-react";
import { SignOutButton } from "@/components/sign-out";
import type { AppRole, SessionContext } from "@/lib/auth";

const common = [
 {href:"",label:"الرئيسية",icon:LayoutDashboard},
 {href:"orders",label:"الطلبات",icon:ShoppingBag},
 {href:"wallet",label:"المحفظة",icon:Wallet}
];
const customer = [...common,{href:"discover",label:"اكتشف المتاجر",icon:Store},{href:"addresses",label:"عناويني",icon:Truck}];
const operator = [...common,{href:"products",label:"المنتجات والمخزون",icon:Package},{href:"business",label:"إدارة المنشأة",icon:Store},{href:"captain",label:"مهام التوصيل",icon:Truck},{href:"subscriptions",label:"الاشتراكات",icon:Tags}];
const admin = [...common,{href:"users",label:"المستخدمون",icon:Users},{href:"businesses",label:"المنشآت والكباتن",icon:Store},{href:"jobs",label:"طلبات التوظيف",icon:Users},{href:"accounting",label:"المحاسبة",icon:ReceiptText},{href:"payments",label:"مزودو الدفع",icon:CreditCard},{href:"coupons",label:"الكوبونات",icon:Tags},{href:"support",label:"الدعم",icon:Headset},{href:"security",label:"الصلاحيات والتدقيق",icon:ShieldCheck},{href:"settings",label:"الإعدادات",icon:Settings}];

export function PortalShell({kind,session,children}:{kind:"customer"|"portal"|"admin";session:SessionContext;children:ReactNode}) {
 const nav=kind==="customer"?customer:kind==="portal"?operator:admin;
 const title=kind==="customer"?"بوابة العملاء":kind==="portal"?"بوابة التشغيل":"الإدارة المركزية";
 const roleLabels:Record<AppRole,string>={citizen:"عميل",captain:"كابتن",business:"منشأة",employee:"موظف",admin:"مدير النظام"};
 const base=kind==="customer"?"/customer":kind==="portal"?"/portal":"/admin";
 return <div className="app-shell" dir="rtl">
  <aside className="sidebar">
   <Link className="brand" href={base}><span className="brand-mark">م</span><span><b>مِرسال</b><small>للنقليات والخدمات اللوجستية</small></span></Link>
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
