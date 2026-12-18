"use client";
import Link from "next/link";
import { useMemo,useState } from "react";
import { ArrowLeft, Bike, CircleDollarSign, Clock3, ListFilter, PackageCheck, Wallet } from "lucide-react";
type Order={id:string;order_number:string|null;status:string;captain_due:number|null;captain_earning:number|null;delivery_fee:number;created_at:string};
type Tx={id:string;amount:number;direction:string;kind:string;description:string;created_at:string};
const money=(n:number)=>new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(Number(n||0));
const status:Record<string,string>={assigned:"مهمة مسندة",accepted:"تم القبول",preparing:"قيد التجهيز",ready:"جاهز للاستلام",picked_up:"تم الاستلام",on_the_way:"في الطريق",delivered:"تم التسليم",cancelled:"ملغي",rejected:"مرفوض"};
export function CaptainOperationsOverview({orders,wallet,transactions}:{orders:Order[];wallet:{balance:number;currency:string}|null;transactions:Tx[]}){
 const [filter,setFilter]=useState("all");
 const active=useMemo(()=>orders.filter(o=>!["delivered","cancelled","rejected"].includes(o.status)),[orders]);
 const delivered=useMemo(()=>orders.filter(o=>o.status==="delivered"),[orders]);
 const earned=useMemo(()=>delivered.reduce((s,o)=>s+Number(o.captain_due??o.captain_earning??o.delivery_fee??0),0),[delivered]);
 const visible=useMemo(()=>filter==="all"?orders:orders.filter(o=>filter==="active"?!["delivered","cancelled","rejected"].includes(o.status):filter==="delivered"?o.status==="delivered":["cancelled","rejected"].includes(o.status)),[filter,orders]);
 return <section className="captain-command-center">
  <div className="captain-command-heading"><div><span className="eyebrow">مركز أداء الكابتن</span><h3>ملخص شغلك اليوم</h3><p>مؤشرات مستخرجة من طلباتك ومحفظتك في مِرسال.</p></div><Link href="/portal/wallet">تفاصيل المستحقات <ArrowLeft size={15}/></Link></div>
  <div className="captain-command-metrics"><article><span><Wallet size={18}/></span><small>رصيد المحفظة</small><strong>{wallet?money(wallet.balance):"غير متاح"}</strong></article><article><span><Bike size={18}/></span><small>مهام نشطة</small><strong>{active.length}</strong></article><article><span><PackageCheck size={18}/></span><small>طلبات مسلّمة</small><strong>{delivered.length}</strong></article><article><span><CircleDollarSign size={18}/></span><small>مستحقات الطلبات المسلّمة ضمن القائمة</small><strong>{money(earned)}</strong></article></div>
  <div className="captain-live-orders"><div className="captain-command-heading"><div><h3>مركز متابعة المهام</h3><p>فلتر الطلبات حسب حالتها، وتابع آخر الحركات المالية.</p></div><ListFilter size={19}/></div>
   <div className="captain-filter-tabs" role="group" aria-label="تصفية الطلبات"><button className={filter==="all"?"active":""} onClick={()=>setFilter("all")}>الكل ({orders.length})</button><button className={filter==="active"?"active":""} onClick={()=>setFilter("active")}>نشطة ({active.length})</button><button className={filter==="delivered"?"active":""} onClick={()=>setFilter("delivered")}>مسلّمة ({delivered.length})</button><button className={filter==="closed"?"active":""} onClick={()=>setFilter("closed")}>مغلقة ({orders.filter(o=>["cancelled","rejected"].includes(o.status)).length})</button></div>
   {visible.length? <div className="captain-filter-list">{visible.slice(0,8).map(o=><article key={o.id}><div><b>طلب {o.order_number||o.id.slice(0,8)}</b><small>{new Date(o.created_at).toLocaleString("ar-PS")}</small></div><span className="state-pill">{status[o.status]||o.status}</span><strong>{money(Number(o.captain_due??o.captain_earning??o.delivery_fee??0))}</strong></article>)}</div>:<div className="account-empty-state"><Clock3 size={22}/><p>لا توجد طلبات ضمن هذا التصنيف.</p></div>}
  </div>
  <div className="captain-recent-transactions"><div className="captain-command-heading"><div><h3>آخر حركات محفظتك</h3><p>الحركات المسجلة فعليًا في سجل المحفظة.</p></div><Link href="/portal/wallet">كشف الحساب <ArrowLeft size={14}/></Link></div>{transactions.length?transactions.slice(0,5).map(t=><div className="captain-transaction-row" key={t.id}><div><b>{t.description||t.kind}</b><small>{new Date(t.created_at).toLocaleString("ar-PS")}</small></div><strong className={t.direction==="credit"?"credit":""}>{t.direction==="credit"?"+":"−"}{money(t.amount)}</strong></div>):<p className="muted">لا توجد حركات مالية مسجلة بعد.</p>}</div>
 </section>;
}
