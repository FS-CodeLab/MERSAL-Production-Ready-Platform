"use client";
import {FormEvent,useMemo,useState} from "react";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";

type Method={id:string;name:string;account_name:string|null;account_number:string|null;instructions:string|null;logo_path?:string|null};
type Topup={id:string;user_id:string;full_name?:string;phone?:string|null;amount:number;method_id:string|null;receipt_path:string;reference:string|null;status:string;created_at:string};

function api(payload:Record<string,unknown>){const supabase=createSupabaseBrowserClient();return supabase.functions.invoke("mersal-api",{body:payload});}
function logoUrl(path:string|null|undefined){if(!path)return "";return createSupabaseBrowserClient().storage.from("payment-method-logos").getPublicUrl(path).data.publicUrl;}

export function CustomerWalletTopup({wallet,paymentMethods}:{wallet:{balance:number;currency:string}|null;paymentMethods:Method[]}){
 const [methodId,setMethodId]=useState(paymentMethods[0]?.id||"");const [amount,setAmount]=useState("");const [reference,setReference]=useState("");const [receipt,setReceipt]=useState<File|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const selected=paymentMethods.find(x=>x.id===methodId);
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");setNotice("");let path="";try{if(!selected)throw new Error("اختر حساب التحويل أولاً.");if(!receipt)throw new Error("أرفق صورة إيصال التحويل.");if(!/^image\/(png|jpeg|webp)$/.test(receipt.type)&&receipt.type!=="application/pdf")throw new Error("ارفع صورة PNG أو JPG أو WEBP أو ملف PDF.");if(receipt.size>8*1024*1024)throw new Error("الحد الأعلى لحجم الإيصال 8 ميجابايت.");const supabase=createSupabaseBrowserClient();const {data:{user},error:userError}=await supabase.auth.getUser();if(userError||!user)throw new Error("انتهت الجلسة، سجّل الدخول مجددًا.");path=user.id+"/"+crypto.randomUUID()+"-"+receipt.name.replace(/[^\p{L}\p{N}._-]/gu,"_");const uploaded=await supabase.storage.from("topup-receipts").upload(path,receipt,{contentType:receipt.type,upsert:false});if(uploaded.error)throw uploaded.error;const {data,error:apiError}=await api({action:"citizen.submit_topup",amount:Number(amount),method_id:methodId,receipt_path:path,reference:reference.trim()||null});if(apiError)throw apiError;if(data?.error)throw new Error(String(data.error));setNotice("تم إرسال طلب شحن المحفظة بنجاح. سيظهر الرصيد بعد مراجعة الإدارة واعتماد الإيصال.");window.dispatchEvent(new CustomEvent("mersal:toast",{detail:{title:"تم إرسال طلب الشحن",body:"وصل طلبك إلى إدارة مِرسال للمراجعة."}}));setAmount("");setReference("");setReceipt(null);(e.currentTarget as HTMLFormElement).reset();}catch(x){if(path){const supabase=createSupabaseBrowserClient();await supabase.storage.from("topup-receipts").remove([path]).catch(()=>{});}setError(x instanceof Error?x.message:"تعذر إرسال طلب الشحن.");}finally{setBusy(false);}}
 return <div className="wallet-topup-layout">
  <section className="panel-card topup-balance"><span className="metric-label">رصيد محفظتك الحالي</span><strong>{wallet?new Intl.NumberFormat("ar-PS",{style:"currency",currency:wallet.currency||"ILS"}).format(wallet.balance):"غير متاح"}</strong><p>يتم إضافة الرصيد بعد مراجعة الإيصال واعتماد الطلب من الإدارة.</p></section>
  <form className="panel-card action-form" onSubmit={submit}>
   <h3>شحن محفظة مِرسال</h3><p className="muted">اختر وسيلة التحويل، حوّل المبلغ إلى الحساب الظاهر، ثم أرفق الإيصال لإرساله إلى الإدارة.</p>
   <label>حساب التحويل</label>
   {paymentMethods.length===0?<p className="notice notice-error">لا توجد حسابات تحويل مفعّلة حاليًا. يرجى مراجعة الإدارة.</p>:<div className="topup-method-grid">{paymentMethods.map(m=><button type="button" key={m.id} className={"topup-method-card "+(methodId===m.id?"selected":"")} onClick={()=>setMethodId(m.id)}>{m.logo_path&&<img src={logoUrl(m.logo_path)} alt={m.name}/>}<b>{m.name}</b><span>{m.account_name||"حساب التحويل"}</span><strong>{m.account_number||"—"}</strong>{m.instructions&&<small>{m.instructions}</small>}</button>)}</div>}
   <label>المبلغ المراد شحنه (₪)<input type="number" min="1" step="0.01" required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="مثال: 100"/></label>
   <label>رقم مرجع التحويل (اختياري)<input value={reference} onChange={e=>setReference(e.target.value)} maxLength={120} placeholder="رقم العملية من تطبيق الدفع"/></label>
   <label>إرفاق إيصال التحويل<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" required onChange={e=>setReceipt(e.target.files?.[0]||null)}/></label>
   {receipt&&<p className="muted">الملف المحدد: {receipt.name} • {(receipt.size/1024).toFixed(0)} KB</p>}
   {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
   <button className="btn btn-primary" disabled={busy||paymentMethods.length===0}>{busy?"جارٍ إرسال طلب الشحن…":"إرسال طلب الشحن للإدارة"}</button>
  </form>
 </div>;
}

export function AdminTopupReviewWorkspace({items,paymentMethods}:{items:Topup[];paymentMethods:Method[]}){
 const [busy,setBusy]=useState("");const [error,setError]=useState("");const [notice,setNotice]=useState("");const [reason,setReason]=useState<Record<string,string>>({});const [completed,setCompleted]=useState<string[]>([]);
 const methods=useMemo(()=>new Map(paymentMethods.map(m=>[m.id,m])),[paymentMethods]);
 async function openReceipt(item:Topup){setError("");try{const supabase=createSupabaseBrowserClient();const {data,error}=await supabase.storage.from("topup-receipts").createSignedUrl(item.receipt_path,180);if(error)throw error;window.open(data.signedUrl,"_blank","noopener,noreferrer");}catch(e){setError(e instanceof Error?e.message:"تعذر فتح الإيصال.");}}
 async function review(item:Topup,approved:boolean){if(!approved&&!reason[item.id]?.trim()){setError("اكتب سبب رفض طلب الشحن قبل التأكيد.");return;}setBusy(item.id);setError("");setNotice("");try{const {data,error}=await api({action:"admin.review_topup",request_id:item.id,approved,reason:approved?"تمت مطابقة الإيصال والتحويل":reason[item.id].trim()});if(error)throw error;if(data?.error)throw new Error(String(data.error));setNotice(approved?"تم اعتماد الشحن وتحديث محفظة المواطن.":"تم رفض الطلب مع تسجيل سبب الرفض.");setCompleted(old=>[...old,item.id]);window.dispatchEvent(new CustomEvent("mersal:toast",{detail:{title:"تمت مراجعة طلب الشحن",body:approved?"تم اعتماد الطلب وإضافة الرصيد.":"تم رفض الطلب وتسجيل السبب."}}));}catch(e){setError(e instanceof Error?e.message:"تعذرت مراجعة طلب الشحن.");}finally{setBusy("");}}
 return <section className="panel-card"><div className="section-heading"><div><h3>طلبات شحن المحافظ الواردة</h3><p>راجع صورة الإيصال وبيانات التحويل قبل اعتماد أي مبلغ.</p></div><span className="count-chip">{items.length} طلب معلق</span></div>
  {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
  {items.filter(item=>!completed.includes(item.id)).length===0?<p className="muted">لا توجد طلبات شحن معلقة حاليًا.</p>:items.filter(item=>!completed.includes(item.id)).map(item=>{const m=item.method_id?methods.get(item.method_id):undefined;return <article className="topup-review-card" key={item.id}>
   <div className="topup-review-head"><div><b>طلب شحن {new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(Number(item.amount))}</b><small>المواطن: {item.full_name||item.user_id} {item.phone? " • "+item.phone:""}</small><small>تاريخ الطلب: {new Date(item.created_at).toLocaleString("ar-PS")}</small></div><span className="state-pill">قيد المراجعة</span></div>
   <div className="topup-review-method">{m?.logo_path&&<img src={logoUrl(m.logo_path)} alt={m.name}/>}<div><b>{m?.name||"وسيلة دفع"}</b><small>{m?.account_name||""} • {m?.account_number||""}</small></div></div>
   {item.reference&&<p className="muted">مرجع التحويل: {item.reference}</p>}
   <div className="review-actions"><button type="button" onClick={()=>void openReceipt(item)}>عرض إيصال التحويل</button><button type="button" disabled={!!busy} onClick={()=>void review(item,true)}>اعتماد وإضافة الرصيد</button></div>
   <label>سبب الرفض عند الحاجة<input value={reason[item.id]||""} onChange={e=>setReason(x=>({...x,[item.id]:e.target.value}))} maxLength={500} placeholder="اكتب السبب قبل الضغط على رفض"/></label>
   <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={()=>void review(item,false)}>{busy===item.id?"جارٍ تنفيذ القرار…":"رفض الطلب"}</button>
  </article>})}
 </section>;
}
