"use client";
import Link from "next/link";
import { useMemo,useState } from "react";
import { ArrowLeft, Bell, Headset, MapPin, PackageCheck, ShoppingBag, Wallet, UserRound, Store, CreditCard } from "lucide-react";
import { CustomerProfileWorkspace } from "@/components/customer-self-service";

type Order={id:string;status:string;total:number;created_at:string;order_number?:string|null};
type WalletData={balance:number;currency:string}|null;
type Profile={full_name?:string|null;phone?:string|null};
type PaymentMethod={id:string;name:string;account_name:string|null;account_number:string|null;instructions:string|null;logo_path?:string|null};
const money=(v:number,c="ILS")=>new Intl.NumberFormat("ar-PS",{style:"currency",currency:c}).format(Number(v||0));
const labels:Record<string,string>={pending_payment:"بانتظار الدفع",placed:"طلب جديد",accepted:"تم قبول الطلب",preparing:"قيد التجهيز",ready_for_pickup:"جاهز للاستلام",assigned:"تم إسناد الكابتن",picked_up:"تم الاستلام",on_the_way:"في الطريق",delivered:"تم التسليم",completed:"مكتمل",cancelled:"ملغي",rejected:"مرفوض"};
export function CustomerAccountHub({profile,wallet,orders,paymentMethods}:{profile:Profile|null;wallet:WalletData;orders:Order[];paymentMethods:PaymentMethod[]}){
 const [copied,setCopied]=useState("");
 const active=useMemo(()=>orders.filter(o=>!["delivered","completed","cancelled","rejected"].includes(o.status)),[orders]);
 const completed=useMemo(()=>orders.filter(o=>["delivered","completed"].includes(o.status)),[orders]);
 const latest=orders[0];
 const links=[{href:"/customer/orders",label:"طلباتي",desc:"تابع كل طلباتك",icon:ShoppingBag},{href:"/customer/wallet",label:"محفظتي",desc:"الرصيد والشحن والتحويل",icon:Wallet},{href:"/customer/discover",label:"اكتشف المتاجر",desc:"مطاعم ومتاجر وخدمات",icon:Store},{href:"/customer/addresses",label:"عناويني",desc:"إدارة عناوين التوصيل",icon:MapPin},{href:"/customer/notifications",label:"الإشعارات",desc:"آخر تحديثات حسابك",icon:Bell},{href:"/customer/support",label:"الدعم والمساعدة",desc:"تواصل مع فريق مِرسال",icon:Headset}];
 return <div className="dashboard-stack mersal-account-hub">
  <section className="account-hero-motion">
   <div className="account-hero-copy"><span className="eyebrow">MERSAL • حساب المواطن</span><h2>أهلاً {profile?.full_name?.trim()||"بك في مِرسال"} 👋</h2><p>كل طلباتك ومحفظتك وعناوينك في مساحة واحدة، وتجربتك تتحدث مع عمليات مِرسال الفعلية.</p><div className="account-hero-actions"><Link className="btn btn-gold" href="/customer/discover">ابدأ طلبًا جديدًا <ArrowLeft size={16}/></Link><Link className="account-hero-link" href="/customer/profile"><UserRound size={16}/> بيانات حسابي</Link></div></div>
   <div className="account-hero-wallet"><span>رصيد محفظتك</span><strong>{wallet?money(wallet.balance,wallet.currency||"ILS"):"غير متاح"}</strong><small>{profile?.phone||"رقم الهاتف المسجل"}</small><Link href="/customer/wallet">إدارة المحفظة <ArrowLeft size={14}/></Link></div>
  </section>
  <section className="account-stat-grid">
   <article><span className="account-stat-icon"><ShoppingBag size={18}/></span><small>إجمالي الطلبات الظاهرة</small><strong>{orders.length}</strong></article>
   <article><span className="account-stat-icon"><PackageCheck size={18}/></span><small>طلبات قيد التنفيذ</small><strong>{active.length}</strong></article>
   <article><span className="account-stat-icon"><CreditCard size={18}/></span><small>طلبات مكتملة</small><strong>{completed.length}</strong></article>
  </section>
  <section className="account-shortcuts"><div className="account-section-head"><div><span className="eyebrow">مساحتك</span><h3>خدمات حساب المواطن</h3><p>اختر الخدمة وانتقل مباشرة إليها.</p></div></div><div className="account-shortcut-grid">{links.map(item=>{const Icon=item.icon;return <Link className="account-shortcut-card" href={item.href} key={item.href}><span className="account-shortcut-icon"><Icon size={20}/></span><span className="account-shortcut-text"><b>{item.label}</b><small>{item.desc}</small></span><ArrowLeft size={16}/></Link>})}</div></section>
  <section className="account-last-order panel-card"><div className="account-section-head"><div><span className="eyebrow">آخر حركة</span><h3>آخر طلب لك</h3></div><Link href="/customer/orders">عرض كل الطلبات <ArrowLeft size={14}/></Link></div>{latest?<div className="account-last-order-row"><div><b>طلب {latest.order_number||latest.id.slice(0,8).toUpperCase()}</b><small>{new Date(latest.created_at).toLocaleString("ar-PS")}</small></div><span className="state-pill">{labels[latest.status]||latest.status}</span><strong>{money(latest.total)}</strong></div>:<div className="account-empty-state"><ShoppingBag size={24}/><b>لسه ما عندك طلبات</b><p>اكتشف المتاجر وابدأ أول تجربة توصيل مع مِرسال.</p><Link className="btn btn-primary" href="/customer/discover">تصفح المتاجر</Link></div>}</section>
  <section className="account-payment-methods panel-card"><div className="account-section-head"><div><span className="eyebrow">طرق الدفع المتاحة</span><h3>اشحن محفظتك بالطريقة المناسبة</h3><p>الحسابات المفعّلة من إدارة مِرسال فقط تظهر هنا.</p></div><Link href="/customer/wallet">عرض كل التفاصيل <ArrowLeft size={14}/></Link></div>{paymentMethods.length? <div className="account-payment-grid">{paymentMethods.map(method=><article key={method.id}><div><b>{method.name}</b><small>{method.account_name||"حساب التحويل"}</small></div><strong dir="ltr">{method.account_number||"—"}</strong>{method.instructions&&<p>{method.instructions}</p>}<button type="button" className="btn btn-secondary" disabled={!method.account_number} onClick={()=>{if(method.account_number&&navigator.clipboard){void navigator.clipboard.writeText(method.account_number).then(()=>setCopied(method.id));}}}>{copied===method.id?"تم نسخ الرقم":"نسخ رقم الحساب"}</button></article>)}</div>:<div className="account-empty-state"><CreditCard size={22}/><b>لا توجد وسائل دفع مفعّلة حاليًا</b><p>ستظهر حسابات التحويل هنا فور اعتمادها من الإدارة.</p></div>}</section>
  <section className="account-profile-section"><div className="account-section-head"><div><span className="eyebrow">إعدادات الحساب</span><h3>بياناتك الشخصية</h3><p>حدّث اسمك وبيانات التواصل المرتبطة بحسابك.</p></div></div><CustomerProfileWorkspace/></section>
 </div>;
}
