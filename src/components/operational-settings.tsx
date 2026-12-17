"use client";
import { useMemo,useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Zone={id:string;name:string;active:boolean;parent_id:string|null;zone_level:"city"|"area"|"neighborhood"|"street";accepting_orders:boolean;service_paused:boolean;pause_reason?:string|null};
type Settings=Record<string,unknown>;
const switches=[
 ["cash_on_delivery_enabled","الدفع النقدي عند الاستلام","السماح للعميل باختيار الدفع نقدًا عند الاستلام."],
 ["wallet_payments_enabled","الدفع من محفظة العميل","السماح بخصم قيمة الطلب من محفظة العميل."],
 ["manual_topups_enabled","شحن المحافظ اليدوي","السماح بإرسال طلب شحن مع إيصال للتحقق."],
 ["online_payments_enabled","الدفع الإلكتروني","لا يعمل إلا بعد اعتماد موائم مزود الدفع وإعداداته."],
 ["platform_orders_enabled","استقبال الطلبات","إيقاف استقبال طلبات جديدة من المنصة بالكامل."],
 ["maintenance_mode","وضع الصيانة","تعطيل العمليات الجديدة مؤقتًا أثناء الصيانة."]
] as const;
const levels=[["city","مدينة"],["area","منطقة"],["neighborhood","حي"],["street","شارع"]] as const;
async function action(payload:Record<string,unknown>){const supabase=createSupabaseBrowserClient();const {data,error}=await supabase.functions.invoke("mersal-api",{body:payload});if(error)throw new Error(error.message);if(data?.error)throw new Error(String(data.error));return data?.data;}
export function OperationalSettingsPanel({settings,zones}:{settings:Settings;zones:Zone[]}){
 const router=useRouter();const [values,setValues]=useState<Record<string,boolean>>(()=>Object.fromEntries(switches.map(([key])=>[key,settings[key]===true||settings[key]==="true"])));
 const [busy,setBusy]=useState("");const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const [name,setName]=useState("");const [level,setLevel]=useState<Zone["zone_level"]>("area");const [parent,setParent]=useState("");const [zoneBusy,setZoneBusy]=useState(false);
 const parents=useMemo(()=>zones.filter(z=>z.active),[zones]);
 async function toggle(key:string){const next=!values[key];setBusy(key);setError("");setNotice("");try{await action({action:"admin.update_operational_settings",settings:{[key]:next}});setValues(v=>({...v,[key]:next}));setNotice("تم حفظ الإعداد وتطبيقه على الخدمة.");router.refresh();}catch(e){setError(e instanceof Error?e.message:"تعذر حفظ الإعداد.");}finally{setBusy("");}}
 async function updateZone(zone:Zone,patch:Record<string,unknown>){setBusy(zone.id);setError("");setNotice("");try{await action({action:"admin.set_zone_operations",id:zone.id,...patch});setNotice("تم تحديث إعداد المنطقة.");router.refresh();}catch(e){setError(e instanceof Error?e.message:"تعذر تحديث المنطقة.");}finally{setBusy("");}}
 async function addZone(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setZoneBusy(true);setError("");setNotice("");try{await action({action:"admin.upsert_delivery_zone",name:name.trim(),zone_level:level,parent_id:parent||null,active:true,accepting_orders:true});setName("");setParent("");setNotice("تمت إضافة المنطقة بنجاح.");router.refresh();}catch(e){setError(e instanceof Error?e.message:"تعذر إضافة المنطقة.");}finally{setZoneBusy(false);}}
 return <div className="operational-stack">
  <section className="panel-card"><div className="section-heading"><div><h3>مفاتيح التشغيل العامة</h3><p>تغييرات فورية تُحفظ في قاعدة البيانات وتُسجل في سجل التدقيق.</p></div></div>
   <div className="ops-switch-list">{switches.map(([key,label,desc])=><div className="ops-switch-row" key={key}><div className="ops-switch-copy"><b>{label}</b><small>{desc}</small><span className={values[key]?"ops-state on":"ops-state off"}>{values[key]?"مفعّل":"متوقف"}</span></div><button type="button" className={values[key]?"switch-control is-on":"switch-control"} disabled={!!busy} onClick={()=>toggle(key)} aria-label={values[key]?"إيقاف "+label:"تفعيل "+label}><span/></button></div>)}</div>
   {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
   <p className="muted">تنبيه: تفعيل الدفع الإلكتروني يتطلب موائم API رسميًا معتمدًا ومختبرًا؛ إدخال مفاتيح المزود وحده لا يفعّل التحصيل الحقيقي.</p>
  </section>
  <section className="panel-card"><div className="section-heading"><div><h3>المناطق ونطاق التغطية</h3><p>أوقف مدينة أو منطقة أو حيًا أو شارعًا دون حذف سجلاته أو الطلبات السابقة.</p></div><span className="count-chip">{zones.length} منطقة</span></div>
   <form className="zone-create-form" onSubmit={addZone}><label>اسم المكان<input value={name} onChange={e=>setName(e.target.value)} required maxLength={100} placeholder="مثال: غزة / الرمال / شارع الجلاء"/></label><label>المستوى<select value={level} onChange={e=>setLevel(e.target.value as Zone["zone_level"])}>{levels.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>يتبع إلى<select value={parent} onChange={e=>setParent(e.target.value)}><option value="">بدون — مستوى رئيسي</option>{parents.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label><button className="btn btn-primary" disabled={zoneBusy||!name.trim()}>{zoneBusy?"جارٍ الإضافة...":"إضافة مكان"}</button></form>
   <div className="zone-list">{zones.map(z=><div className="zone-row" key={z.id}><div className="zone-main"><b>{z.name}</b><small>{levels.find(x=>x[0]===z.zone_level)?.[1]||z.zone_level}{z.parent_id?" • منطقة فرعية":""}</small><span className={z.active&&!z.service_paused&&z.accepting_orders?"ops-state on":"ops-state off"}>{z.active&&!z.service_paused&&z.accepting_orders?"تستقبل طلبات":"متوقفة"}</span></div><div className="zone-controls"><button type="button" disabled={!!busy} onClick={()=>updateZone(z,{active:!z.active})}>{z.active?"إيقاف المكان":"تفعيل المكان"}</button><button type="button" disabled={!!busy} onClick={()=>updateZone(z,{accepting_orders:!z.accepting_orders})}>{z.accepting_orders?"إيقاف الطلبات":"فتح الطلبات"}</button><button type="button" disabled={!!busy} onClick={()=>updateZone(z,{service_paused:!z.service_paused})}>{z.service_paused?"إنهاء الإيقاف المؤقت":"إيقاف مؤقت"}</button></div></div>)}</div>
  </section>
 </div>;
}

export function MerchantOperationsPanel({businesses}:{businesses:Array<{user_id:string;business_name:string;business_type:string;city:string|null;accepting_orders:boolean;service_paused:boolean;pause_reason:string|null}>}){
 const router=useRouter();const [busy,setBusy]=useState("");const [error,setError]=useState("");const [notice,setNotice]=useState("");
 async function setState(id:string,patch:Record<string,unknown>){setBusy(id);setError("");setNotice("");try{const supabase=createSupabaseBrowserClient();const {data,error}=await supabase.functions.invoke("mersal-api",{body:{action:"admin.set_business_operations",business_id:id,...patch}});if(error)throw new Error(error.message);if(data?.error)throw new Error(String(data.error));setNotice("تم تحديث حالة المنشأة.");router.refresh();}catch(e){setError(e instanceof Error?e.message:"تعذر تحديث المنشأة.");}finally{setBusy("");}}
 return <section className="panel-card"><div className="section-heading"><div><h3>التحكم في المتاجر والمنشآت</h3><p>أوقف استقبال الطلبات من منشأة محددة مع الاحتفاظ بحسابها وبياناتها.</p></div><span className="count-chip">{businesses.length} منشأة</span></div>{error&&<p className="form-error">{error}</p>}{notice&&<p className="form-success">{notice}</p>}<div className="zone-list">{businesses.map(b=><div className="zone-row" key={b.user_id}><div className="zone-main"><b>{b.business_name}</b><small>{b.business_type}{b.city?" • "+b.city:""}</small><span className={b.accepting_orders&&!b.service_paused?"ops-state on":"ops-state off"}>{b.accepting_orders&&!b.service_paused?"تستقبل طلبات":"متوقفة"}</span></div><div className="zone-controls"><button type="button" disabled={!!busy} onClick={()=>setState(b.user_id,{accepting_orders:!b.accepting_orders})}>{b.accepting_orders?"إيقاف الطلبات":"فتح الطلبات"}</button><button type="button" disabled={!!busy} onClick={()=>setState(b.user_id,{service_paused:!b.service_paused,pause_reason:b.service_paused?null:"إيقاف مؤقت من الإدارة"})}>{b.service_paused?"إلغاء الإيقاف المؤقت":"إيقاف مؤقت"}</button></div></div>)}</div>{!businesses.length&&<p className="muted">لا توجد منشآت معتمدة حتى الآن.</p>}</section>;
}
