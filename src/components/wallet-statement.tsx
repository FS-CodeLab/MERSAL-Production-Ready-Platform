"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type StatementData = {
  profile: { id:string; full_name:string; phone:string|null; email:string|null };
  wallet: { id:string; owner_id:string; wallet_type:string; balance:number; currency:string };
  transactions: Array<{id:string;amount:number;direction:"credit"|"debit";kind:string;reference_id:string|null;description:string|null;created_at:string}>;
  total_transactions:number;
  truncated:boolean;
  generated_at:string;
  brand:{name:string;slogan:string};
};

const kindNames:Record<string,string> = {
  manual_topup:"شحن محفظة يدوي",
  internal_transfer:"تحويل داخلي",
  withdrawal_hold:"حجز طلب سحب",
  withdrawal_refund:"إرجاع طلب سحب",
  admin_wallet_reversal:"عملية عكسية إدارية",
  order_payment:"دفع طلب",
  order_earning:"مستحقات طلب",
  company_commission:"عمولة مِرسال",
  captain_earning:"مستحقات كابتن",
};

function money(value:number,currency:string) {
  return new Intl.NumberFormat("ar-PS",{style:"currency",currency:currency||"ILS",minimumFractionDigits:2}).format(value);
}
function date(value:string) {
  return new Intl.DateTimeFormat("ar-PS",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));
}

export function WalletStatementButton({walletId,userId,walletType,label="إصدار كشف حساب"}:{
  walletId?:string;userId?:string;walletType?:string;label?:string;
}) {
  const [statement,setStatement]=useState<StatementData|null>(null);
  const printRef=useRef<HTMLElement|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  function printOnly(){document.querySelectorAll(".statement-print-root").forEach(node=>node.classList.remove("statement-print-active"));printRef.current?.classList.add("statement-print-active");window.print();}
  async function load() {
    setBusy(true);setError("");setStatement(null);
    try {
      const supabase=createSupabaseBrowserClient();
      const {data,error}=await supabase.functions.invoke("mersal-api",{body:{
        action:"wallet.statement",...(walletId?{wallet_id:walletId}:{}),...(userId?{user_id:userId}:{}),...(walletType?{wallet_type:walletType}:{})
      }});
      if(error)throw new Error(error.message);
      if(data?.error)throw new Error(String(data.error));
      setStatement(data?.data as StatementData);
    } catch(e) {
      setError(e instanceof Error?e.message:"تعذر تجهيز كشف الحساب.");
    } finally {setBusy(false);}
  }

  const summary=useMemo(()=>{
    if(!statement)return null;
    const credit=statement.transactions.filter(x=>x.direction==="credit").reduce((n,x)=>n+Number(x.amount),0);
    const debit=statement.transactions.filter(x=>x.direction==="debit").reduce((n,x)=>n+Number(x.amount),0);
    const opening=Number(statement.wallet.balance)-credit+debit;
    let running=opening;
    const rows=statement.transactions.map(tx=>{
      running += tx.direction==="credit"?Number(tx.amount):-Number(tx.amount);
      return {...tx,running};
    });
    return {credit,debit,opening,rows};
  },[statement]);

  return <div className="statement-control">
    <button type="button" className="statement-open-btn" onClick={load} disabled={busy}>{busy?"جارٍ تجهيز الكشف...":label}</button>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {statement&&summary&&<>
      <div className="statement-actions"><span className="muted">{statement.total_transactions.toLocaleString("ar-PS")} حركة مسجلة</span><button type="button" className="btn btn-primary" onClick={printOnly}>طباعة / حفظ PDF</button></div>
      <section ref={printRef} className="statement-print-root" dir="rtl" lang="ar">
        <header className="statement-brand">
          <Image src="/icons/mersal.svg" alt="شعار مِرسال" width={58} height={58} unoptimized/>
          <div><h1>{statement.brand.name}</h1><p>{statement.brand.slogan}</p></div>
          <div className="statement-stamp">كشف حساب رسمي</div>
        </header>
        <div className="statement-title"><h2>كشف حساب المحفظة</h2><span>رقم الكشف: MS-{statement.wallet.id.slice(0,8).toUpperCase()}</span></div>
        <div className="statement-meta">
          <div><small>اسم صاحب الحساب</small><b>{statement.profile.full_name||"—"}</b></div>
          <div><small>رقم الجوال</small><b>{statement.profile.phone||"—"}</b></div>
          <div><small>نوع المحفظة</small><b>{statement.wallet.wallet_type==="citizen"?"محفظة مواطن":statement.wallet.wallet_type==="captain"?"محفظة كابتن":"محفظة متجر"}</b></div>
          <div><small>تاريخ الإصدار</small><b>{date(statement.generated_at)}</b></div>
        </div>
        <div className="statement-summary">
          <div><small>إجمالي الإيداعات</small><b>{money(summary.credit,statement.wallet.currency)}</b></div>
          <div><small>إجمالي الخصومات</small><b>{money(summary.debit,statement.wallet.currency)}</b></div>
          <div><small>الرصيد الحالي</small><b>{money(Number(statement.wallet.balance),statement.wallet.currency)}</b></div>
        </div>
        {statement.truncated&&<p className="statement-warning">تنبيه: عدد الحركات يتجاوز حد العرض في هذا الكشف؛ راجع الإدارة لاستخراج تقرير تفصيلي بفترة محددة.</p>}
        <table className="statement-table">
          <thead><tr><th>#</th><th>التاريخ والوقت</th><th>البيان</th><th>نوع الحركة</th><th>إيداع</th><th>خصم</th><th>الرصيد بعد الحركة</th></tr></thead>
          <tbody>{summary.rows.map((tx,index)=><tr key={tx.id}>
            <td>{(index+1).toLocaleString("ar-PS")}</td><td>{date(tx.created_at)}</td>
            <td>{tx.description||kindNames[tx.kind]||"حركة مالية"}{tx.reference_id&&<small className="statement-ref">مرجع: {tx.reference_id.slice(0,8)}</small>}</td>
            <td>{kindNames[tx.kind]||tx.kind}</td>
            <td className="statement-credit">{tx.direction==="credit"?money(Number(tx.amount),statement.wallet.currency):"—"}</td>
            <td className="statement-debit">{tx.direction==="debit"?money(Number(tx.amount),statement.wallet.currency):"—"}</td>
            <td>{statement.truncated?"—":money(tx.running,statement.wallet.currency)}</td>
          </tr>)}</tbody>
        </table>
        {!statement.transactions.length&&<p className="statement-empty">لا توجد حركات مالية مسجلة لهذه المحفظة.</p>}
        <footer className="statement-footer"><div><b>مِرسال للنقليات والخدمات اللوجستية</b><span>مِرسال… طريقك الأسرع للوصول</span></div><small>كشف إلكتروني صادر من نظام مِرسال. يُرجى الاحتفاظ به للرجوع إليه.</small></footer>
      </section>
    </>}
  </div>;
}


type TreasuryData = {
  account:{id:string;account_code:string;account_name:string;currency:string;balance:number};
  transactions:Array<{id:string;amount:number;direction:"credit"|"debit";kind:string;reference_id:string|null;description:string;created_at:string}>;
  total_transactions:number;truncated:boolean;generated_at:string;
  brand:{name:string;slogan:string};
};

export function TreasuryStatementButton() {
  const [data,setData]=useState<TreasuryData|null>(null);
  const printRef=useRef<HTMLElement|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  function printOnly(){document.querySelectorAll(".statement-print-root").forEach(node=>node.classList.remove("statement-print-active"));printRef.current?.classList.add("statement-print-active");window.print();}
  async function load() {
    setBusy(true);setError("");setData(null);
    try {
      const supabase=createSupabaseBrowserClient();
      const {data:response,error}=await supabase.functions.invoke("mersal-api",{body:{action:"admin.platform_statement"}});
      if(error)throw new Error(error.message);
      if(response?.error)throw new Error(String(response.error));
      setData(response?.data as TreasuryData);
    } catch(e) {setError(e instanceof Error?e.message:"تعذر تجهيز كشف خزينة مِرسال.");}
    finally {setBusy(false);}
  }
  const summary=useMemo(()=>{
    if(!data)return null;
    const credit=data.transactions.filter(x=>x.direction==="credit").reduce((n,x)=>n+Number(x.amount),0);
    const debit=data.transactions.filter(x=>x.direction==="debit").reduce((n,x)=>n+Number(x.amount),0);
    let running=Number(data.account.balance)-credit+debit;
    const rows=data.transactions.map(tx=>{
      running+=tx.direction==="credit"?Number(tx.amount):-Number(tx.amount);
      return {...tx,running};
    });
    return {credit,debit,rows};
  },[data]);
  return <div className="statement-control">
    <button type="button" className="statement-open-btn" onClick={load} disabled={busy}>{busy?"جارٍ تجهيز الكشف...":"كشف حساب خزينة مِرسال"}</button>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {data&&summary&&<>
      <div className="statement-actions"><span className="muted">{data.total_transactions.toLocaleString("ar-PS")} حركة مسجلة في الخزينة</span><button type="button" className="btn btn-primary" onClick={printOnly}>طباعة / حفظ PDF</button></div>
      <section ref={printRef} className="statement-print-root" dir="rtl" lang="ar">
        <header className="statement-brand"><Image src="/icons/mersal.svg" alt="شعار مِرسال" width={58} height={58} unoptimized/><div><h1>{data.brand.name}</h1><p>{data.brand.slogan}</p></div><div className="statement-stamp">كشف خزينة رسمي</div></header>
        <div className="statement-title"><h2>كشف حساب خزينة الشركة</h2><span>رقم الحساب: {data.account.account_code}</span></div>
        <div className="statement-meta"><div><small>اسم الحساب</small><b>{data.account.account_name}</b></div><div><small>العملة</small><b>{data.account.currency}</b></div><div><small>عدد الحركات</small><b>{data.total_transactions.toLocaleString("ar-PS")}</b></div><div><small>تاريخ الإصدار</small><b>{date(data.generated_at)}</b></div></div>
        <div className="statement-summary"><div><small>إجمالي الوارد</small><b>{money(summary.credit,data.account.currency)}</b></div><div><small>إجمالي الصادر</small><b>{money(summary.debit,data.account.currency)}</b></div><div><small>الرصيد الحالي</small><b>{money(Number(data.account.balance),data.account.currency)}</b></div></div>
        {data.truncated&&<p className="statement-warning">تنبيه: عدد الحركات يتجاوز حد العرض في هذا الكشف؛ راجع الإدارة لاستخراج تقرير تفصيلي بفترة محددة.</p>}
        <table className="statement-table"><thead><tr><th>#</th><th>التاريخ والوقت</th><th>البيان</th><th>نوع الحركة</th><th>وارد</th><th>صادر</th><th>الرصيد بعد الحركة</th></tr></thead><tbody>{summary.rows.map((tx,index)=><tr key={tx.id}><td>{(index+1).toLocaleString("ar-PS")}</td><td>{date(tx.created_at)}</td><td>{tx.description||"حركة خزينة"}{tx.reference_id&&<small className="statement-ref">مرجع: {tx.reference_id.slice(0,8)}</small>}</td><td>{tx.kind}</td><td className="statement-credit">{tx.direction==="credit"?money(Number(tx.amount),data.account.currency):"—"}</td><td className="statement-debit">{tx.direction==="debit"?money(Number(tx.amount),data.account.currency):"—"}</td><td>{data.truncated?"—":money(tx.running,data.account.currency)}</td></tr>)}</tbody></table>
        {!data.transactions.length&&<p className="statement-empty">لا توجد حركات مسجلة في حساب الخزينة حتى الآن.</p>}
        <footer className="statement-footer"><div><b>مِرسال للنقليات والخدمات اللوجستية</b><span>مِرسال… طريقك الأسرع للوصول</span></div><small>كشف خزينة إلكتروني صادر من نظام مِرسال.</small></footer>
      </section>
    </>}
  </div>;
}
