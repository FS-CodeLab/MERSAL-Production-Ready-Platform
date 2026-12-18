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
const customer = [...common,{href:"discover",label:"اكتشف المتاجر",icon:Store},{href:"addresses",label:"عناويني",icon:Truck},{href:"notifications",label:"الإشعارات",icon:Bell},{href:"support",label:"الدعم والمساعدة",icon:Headset},{href:"profile",label:"ملفي الشخصي",icon:UserCircle},{href:"applications",label:"طلبات الانضمام",icon:FileText}];
const operator = [...common,{href:"products",label:"المنتجات والمخزون",icon:Package},{href:"business",label:"لوحة المنشأة",icon:Store},{href:"captain",label:"مهام التوصيل",icon:Truck},{href:"documents",label:"الوثائق والتوثيق",icon:FileText}];
const admin = [...common,{href:"users",label:"المستخدمون",icon:Users},{href:"businesses",label:"المنشآت والكباتن",icon:Store},{href:"documents",label:"مراجعة الوثائق",icon:FileText},{href:"accounting",label:"المحاسبة",icon:ReceiptText},{href:"payments",label:"مزودو الدفع",icon:CreditCard},{href:"coupons",label:"الكوبونات",icon:Tags},{href:"support",label:"الدعم",icon:Headset},{href:"security",label:"الصلاحيات والتدقيق",icon:ShieldCheck},{href:"settings",label:"الإعدادات",icon:Settings}];

export function PortalShell({kind,session,children}:{kind:"customer"|"portal"|"admin";session:SessionContext;children:ReactNode}) {
 const employee = session.roles.includes("employee") && !session.roles.includes("admin");
 const grants = new Set(session.employeePermissions);
 const employeeNav = [
  {href:"",label:"الرئيسية",icon:LayoutDashboard},
  ...(grants.has("orders.read")||grants.has("orders.assign")||grants.has("orders.manage")?[{href:"orders",label:"الطلبات",icon:ShoppingBag}]:[]),
  ...(grants.has("finance.read")||grants.has("finance.approve")?[{href:"accounting",label:"المحاسبة",icon:ReceiptText},{href:"payments",label:"المدفوعات",icon:CreditCard}]:[]),
  ...(grants.has("users.manage")?[{href:"users",label:"المستخدمون",icon:Users}]:[]),
  ...(grants.has("businesses.manage")||grants.has("applications.review")||grants.has("captains.review")||grants.has("businesses.review")?[{href:"businesses",label:"المنشآت والكباتن",icon:Store}]:[]),
  ...(grants.has("jobs.review")?[{href:"jobs",label:"طلبات التوظيف",icon:Users}]:[]),
  ...(grants.has("documents.review")?[{href:"documents",label:"مراجعة الوثائق",icon:FileText}]:[]),
  ...(grants.has("coupons.manage")?[{href:"coupons",label:"الكوبونات",icon:Tags}]:[]),
  ...(grants.has("support.manage")?[{href:"support",label:"الدعم",icon:Headset}]:[]),
  ...(grants.has("settings.manage")?[{href:"settings",label:"الإعدادات التشغيلية",icon:Settings}]:[])
 ];
 const captainOnly = session.roles.includes("captain") && !session.roles.includes("business");
 const businessOnly = session.roles.includes("business") && !session.roles.includes("captain");
 const navGroups = kind === "customer"
  ? [
    {label:"الخدمات والطلبات",items:[customer[0],customer[3],customer[1],customer[4],customer[8]]},
    {label:"حساب المواطن",items:[customer[2],customer[5],customer[6],customer[7]]}
   ]
  : kind === "portal" && captainOnly
   ? [
     {label:"عمليات التوصيل",items:[{href:"captain",label:"مركز الكابتن",icon:Truck},{href:"orders",label:"سجل المهام",icon:ShoppingBag}]},
     {label:"المحفظة والملف",items:[{href:"wallet",label:"المحفظة والمستحقات",icon:Wallet},{href:"documents",label:"الوثائق والتوثيق",icon:FileText}]}
    ]
   : kind === "portal" && businessOnly
    ? [
      {label:"تشغيل المنشأة",items:[operator[0],operator[1],operator[3],operator[4]]},
      {label:"الحساب والامتثال",items:[operator[2],operator[6]]}
     ]
    : kind === "portal"
     ? [
       {label:"مساحة التشغيل",items:operator.slice(0,6)},
       {label:"الحساب والوثائق",items:operator.slice(6)}
      ]
     : employee
      ? [{label:"المهام المصرح بها",items:employeeNav}]
      : [
        {label:"نظرة عامة",items:[admin[0],admin[1],admin[2]]},
        {label:"إدارة المستخدمين والتشغيل",items:[admin[3],admin[4],admin[5]]},
        {label:"المالية والمدفوعات",items:[admin[6],admin[7]]},
        {label:"المنصة والرقابة",items:[admin[8],admin[9],admin[10],admin[11]]}
       ];
 const title=kind==="customer"?"بوابة العملاء":kind==="portal"?(session.roles.includes("business")&&!session.roles.includes("captain")?"بوابة المنشآت":session.roles.includes("captain")&&!session.roles.includes("business")?"بوابة الكابتن":"بوابة التشغيل"):"الإدارة المركزية";
 const roleLabels:Record<AppRole,string>={citizen:"عميل",captain:"كابتن",business:"منشأة",employee:"موظف",admin:"مدير النظام"};
 const base=kind==="customer"?"/customer":kind==="portal"?"/portal":"/admin";
 return <div className="app-shell" dir="rtl">
  <aside className="sidebar">
   <Link className="brand" href={base}><img className="brand-logo-small" src="https://i.postimg.cc/ZYH8CRgX/Gemini-Generated-Image-8f89947a9bcbd28f-(1).jpg" alt="شعار مِرسال"/><span><b>مِرسال</b><small>للنقليات والخدمات اللوجستية</small></span></Link>
   <div className="side-caption">{title}</div>
   <nav aria-label="التنقل الرئيسي">{navGroups.map(group=><div className="nav-group" key={group.label}><div className="nav-group-label">{group.label}</div><div className="nav-group-links">{group.items.map(item=>{const Icon=item.icon;return <Link key={item.href} href={item.href?base+"/"+item.href:base} className="nav-link"><Icon size={18}/><span>{item.label}</span></Link>})}</div></div>)}</nav>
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
