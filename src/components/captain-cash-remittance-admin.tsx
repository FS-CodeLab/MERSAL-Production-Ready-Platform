"use client";
import { useEffect,useMemo,useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
type Receivable={captain_id:string;full_name:string;phone:string|null;currency:string;outstanding:number};
async function api(payload:Record<string,unknown>){const supabase=createSupabaseBrowserClient();const {data,error}=await supabase.functions.invoke("mersal-api",{body:payload});if(error)throw new Error(error.message);if(data?.error)throw new Error(String(data.error));return data?.data;}
const money=(n:number,currency:string)=>new Intl.NumberFormat("ar-PS",{style:"currency",currency}).format(Number(n||0));
export function CaptainCashRemittanceAdmin(){
 const [rows,setRows]=useState<Receivable[]>([]),[selected,setSelected]=useState(""),[amount,setAmount]=useState(""),[reference,setReference]=useState(""),[notes,setNotes]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const current=rows.find(x=>x.captain_id===selected)||rows[0];
 const totals=useMemo(()=>rows.reduce((a,r)=>({...a,[r.currency]:(a[r.currency]||0)+Number(r.outstanding)}),{} as Record<string,number>),[rows]);
 async function load(){setLoading(true);try{const result=await api({action:"admin.list_captain_cash_receivables"});const list=(result||[]) as Receivable[];setRows(list);setSelected(old=>list.some(x=>x.captain_id===old)?old:list[0]?.captain_id||"");}catch(e){setError(e instanceof Error?e.message:"تعذر تحميل الذمم النقدية.");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!current)return;setBusy(true);setError("");setNotice("");try{await api({action:"admin.record_captain_cash_remittance",captain_id:current.captain_id,amount:Number(amount),currency:current.currency,reference:reference.trim(),notes:notes.trim()});setNotice("تم تسجيل التوريد النقدي وتحديث حساب الخزينة والذمم.");setAmount("");setReference("");setNotes("");await load();}catch(e){setError(e instanceof Error?e.message:"تعذر تسجيل التوريد.");}finally{setBusy(false);}}
 return <section className="panel-card captain-remittance-admin"><div className="business-section-title"><div><h3>توريدات النقد من الكباتن</h3><p className="muted">تسوية النقد الذي استلمه الكابتن من العملاء بعد إيداعه في خزينة مِرسال.</p></div><button className="btn btn-secondary" onClick={()=>void load()} disabled={loading}>تحديث</button></div>
  {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
  <div className="remittance-totals">{Object.entries(totals).map(([currency,value])=><div key={currency}><small>ذمم مفتوحة • {currency}</small><strong>{money(value,currency)}</strong></div>)}</div>
  {loading?<p className="muted">جارٍ تحميل الذمم...</p>:!rows.length?<p className="muted">لا توجد ذمم نقدية مستحقة على الكباتن حاليًا.</p>:<>
   <div className="remittance-receivable-list">{rows.map(r=><div className="remittance-receivable" key={r.captain_id}><div><b>{r.full_name}</b><small>{r.phone||"لا يوجد هاتف"}</small></div><strong>{money(Number(r.outstanding),r.currency)}</strong></div>)}</div>
   <form className="remittance-form" onSubmit={submit}><h4>تسجيل توريد جديد</h4><label>الكابتن<select value={current?.captain_id||""} onChange={e=>{setSelected(e.target.value);setAmount("");}}>{rows.map(r=><option key={r.captain_id} value={r.captain_id}>{r.full_name} • {money(Number(r.outstanding),r.currency)}</option>)}</select></label><div className="remittance-available">المبلغ المستحق: <b>{money(Number(current?.outstanding||0),current?.currency||"ILS")}</b></div><label>المبلغ المورّد<input type="number" min="0.01" max={current?.outstanding||0} step="0.01" required value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>رقم إيصال/مرجع التوريد<input required minLength={3} maxLength={120} value={reference} onChange={e=>setReference(e.target.value)} placeholder="رقم الإيصال أو مرجع القبض"/></label><label>ملاحظات<textarea rows={2} maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)}/></label><button className="btn btn-primary" disabled={busy||!current||Number(amount)<=0||Number(amount)>Number(current.outstanding)}>{busy?"جارٍ تسجيل التوريد...":"تأكيد استلام النقد"}</button></form>
  </>}
 </section>;
}
