"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { normalizePalestinePhone } from "@/lib/phone";

type ActionResult={data?:unknown;error?:string};
async function runAction(payload:Record<string,unknown>):Promise<ActionResult>{
 const supabase=createSupabaseBrowserClient();
 const {data,error}=await supabase.functions.invoke("mersal-api",{body:payload});
 if(error){
  let serverMessage="";
  try{
   const context=(error as unknown as {context?:Response}).context;
   if(context&&typeof context.clone==="function"){
    const body=await context.clone().json().catch(()=>null);
    serverMessage=String(body?.error||body?.message||"");
   }
  }catch{}
  throw new Error(serverMessage||error.message||"تعذر الاتصال بخدمات مِرسال.");
 }
 if(data?.error)throw new Error(String(data.error));
 return data as ActionResult;
}
function ActionForm({title,children,onSubmit,button="حفظ"}:{title:string;children:React.ReactNode;onSubmit:(e:FormEvent<HTMLFormElement>)=>Promise<void>;button?:string}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [error,setError]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setMessage("");setError("");try{await onSubmit(e);setMessage("تم تنفيذ العملية بنجاح.");window.dispatchEvent(new CustomEvent("mersal:toast",{detail:{title:"تمت العملية بنجاح",body:"تم حفظ التغييرات في نظام مِرسال."}}));}catch(x){setError(x instanceof Error?x.message:"تعذر تنفيذ العملية.");}finally{setBusy(false);}}
 return <form className="panel-card action-form" onSubmit={submit}><h3>{title}</h3>{children}{error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}<button className="btn btn-primary" disabled={busy}>{busy?"جارٍ التنفيذ...":button}</button></form>;
}
export function ProductForm(){const router=useRouter();return <ActionForm title="إضافة منتج وإدارة المخزون" onSubmit={async e=>{const form=e.currentTarget;const f=new FormData(form);await runAction({action:"business.save_product",name:f.get("name"),category:f.get("category"),description:f.get("description"),price:Number(f.get("price")),track_inventory:f.get("track_inventory")==="on",stock_quantity:f.get("stock_quantity")===""?null:Number(f.get("stock_quantity")),low_stock_threshold:Number(f.get("low_stock_threshold")||5),unit_label:f.get("unit_label"),product_options:String(f.get("product_options")||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,30).map(name=>({name}))});form.reset();router.refresh();}}><label>اسم المنتج<input name="name" required maxLength={120}/></label><label>التصنيف<input name="category" maxLength={80}/></label><label>الوصف<textarea name="description" rows={2}/></label><label>السعر بالشيكل<input name="price" type="number" min="0.01" step="0.01" required/></label><label>وحدة القياس<input name="unit_label" placeholder="قطعة / كيلو / لتر"/></label><label className="checkbox-label"><input name="track_inventory" type="checkbox"/> تتبع المخزون</label><label>الكمية المتوفرة<input name="stock_quantity" type="number" min="0" step="1"/></label><label>تنبيه عند انخفاض المخزون<input name="low_stock_threshold" type="number" min="0" step="1" defaultValue="5"/></label><label>خيارات المنتج (خيار بكل سطر)<textarea name="product_options" rows={3} placeholder="الحجم: صغير، وسط، كبير\nاللون: أسود، أبيض"/></label></ActionForm>}
export function WalletTransferForm(){
 const router=useRouter();
 const [phone,setPhone]=useState("");const [amount,setAmount]=useState("");const [note,setNote]=useState("");
 const [recipient,setRecipient]=useState<{recipient_id:string;full_name:string;phone:string;roles:string[]}|null>(null);
 const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [message,setMessage]=useState("");
 async function lookup(){
  setBusy(true);setError("");setMessage("");setRecipient(null);
  try{const result=await runAction({action:"wallet.lookup_recipient",phone:normalizePalestinePhone(phone)});setRecipient(result.data as {recipient_id:string;full_name:string;phone:string;roles:string[]});}
  catch(e){setError(e instanceof Error?e.message:"تعذر التحقق من المستلم.");}
  finally{setBusy(false);}
 }
 async function transfer(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!recipient){setError("تحقق من اسم المستلم أولاً.");return;}
  setBusy(true);setError("");setMessage("");
  try{await runAction({action:"wallet.transfer",phone:recipient.phone,expected_recipient_id:recipient.recipient_id,amount:Number(amount),note});setMessage("تم تنفيذ التحويل بنجاح وتسجيله في كشف الحساب.");window.dispatchEvent(new CustomEvent("mersal:toast",{detail:{title:"تم التحويل بنجاح",body:"تم تسجيل التحويل في كشف المحفظة."}}));setPhone("");setAmount("");setNote("");setRecipient(null);router.refresh();}
  catch(e){setError(e instanceof Error?e.message:"تعذر تنفيذ التحويل.");}
  finally{setBusy(false);}
 }
 return <form className="panel-card action-form wallet-transfer-form" onSubmit={transfer}>
  <h3>تحويل داخلي آمن</h3>
  <p className="muted">حوّل من محفظتك إلى مواطن أو كابتن أو متجر داخل مِرسال. نعرض الاسم الكامل قبل خصم أي مبلغ.</p>
  <label>رقم هاتف المستلم<input value={phone} onChange={e=>{setPhone(e.target.value);setRecipient(null);}} required inputMode="tel" autoComplete="tel"/></label>
  <button type="button" className="btn btn-primary beneficiary-verify-button" disabled={busy||!phone.trim()} onClick={lookup}>{busy?"جارٍ التحقق...":"التحقق من اسم المستلم"}</button>
  {recipient&&<div className="transfer-recipient-confirm"><span>تأكد من هوية المستلم قبل التحويل</span><strong>{recipient.full_name}</strong><small>{recipient.phone} • {recipient.roles.map(role=>role==="citizen"?"مواطن":role==="captain"?"كابتن":"متجر").join(" / ")}</small></div>}
  <label>المبلغ بالشيكل<input value={amount} onChange={e=>setAmount(e.target.value)} type="number" min="0.01" step="0.01" required/></label>
  <label>ملاحظة (اختياري)<input value={note} onChange={e=>setNote(e.target.value)} maxLength={180}/></label>
  {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}
  <button className="btn btn-primary" disabled={busy||!recipient||!amount||Number(amount)<=0}>{busy?"جارٍ التنفيذ...":"تأكيد التحويل بعد مراجعة الاسم"}</button>
 </form>;
}
export function WithdrawalForm(){const router=useRouter();return <ActionForm title="طلب سحب مستحقات" button="إرسال طلب السحب" onSubmit={async e=>{const form=e.currentTarget;const f=new FormData(form);await runAction({action:"professional.request_withdrawal",amount:Number(f.get("amount")),provider:f.get("provider"),destination:f.get("destination")});form.reset();router.refresh();}}><label>المبلغ بالشيكل<input name="amount" type="number" min="0.01" step="0.01" required/></label><label>وسيلة الاستلام<input name="provider" required placeholder="PalPay / Jawwal Pay"/></label><label>رقم المحفظة أو الحساب<input name="destination" required/></label></ActionForm>}
export function OrderStatusForm(){const router=useRouter();return <ActionForm title="تحديث حالة طلب" button="تحديث الحالة" onSubmit={async e=>{const f=new FormData(e.currentTarget);await runAction({action:"professional.update_order_status",order_id:f.get("order_id"),status:f.get("status"),note:f.get("note"),cash_collected_confirmed:f.get("cash_collected_confirmed")==="on"});router.refresh();}}><label>معرّف الطلب<input name="order_id" required placeholder="UUID"/></label><label>الحالة الجديدة<select name="status" required><option value="accepted">تم القبول</option><option value="preparing">قيد التجهيز</option><option value="ready">جاهز للاستلام</option><option value="picked_up">تم الاستلام</option><option value="on_the_way">في الطريق</option><option value="delivered">تم التسليم</option></select></label><label>ملاحظة<input name="note" maxLength={200}/></label><label className="inline-check"><input type="checkbox" name="cash_collected_confirmed"/> أؤكد استلام المبلغ كاملاً نقدًا عند التسليم</label></ActionForm>}
export function AdminReviewQueue({items,kind}:{items:Array<Record<string,unknown>>;kind:"topup"|"application"|"withdrawal"}){const router=useRouter();const [busy,setBusy]=useState<string>("");const [error,setError]=useState("");const [reasons,setReasons]=useState<Record<string,string>>({});async function review(id:string,approved:boolean){const reason=(reasons[id]||"").trim();if(!approved&&kind==="application"&&!reason){setError("اكتب سبب رفض طلب الانضمام قبل تنفيذ الرفض.");return;}setBusy(id);setError("");try{if(kind==="topup")await runAction({action:"admin.review_topup",request_id:id,approved,reason:approved?"":reason||"مرفوض بعد المراجعة"});else if(kind==="application")await runAction({action:"admin.review_application",application_id:id,approved,reason:approved?"":reason});else await runAction({action:"admin.review_withdrawal",request_id:id,paid:approved,reason:approved?"":reason||"تعذر اعتماد السحب"});router.refresh();}catch(e){setError(e instanceof Error?e.message:"تعذر تنفيذ المراجعة.");}finally{setBusy("");}}
 return <div className="panel-card"><h3>{kind==="topup"?"مراجعة طلبات الشحن":kind==="application"?"مراجعة طلبات الانضمام":"مراجعة طلبات السحب"}</h3>{error&&<p className="form-error">{error}</p>}{items.length?items.map(item=>{const id=String(item.id);return <div className="review-row" key={id}><div><b>{String(item.business_name||item.full_name||item.user_id||"طلب مالي")}</b><small>{String(item.amount??item.application_type??"")} • {id.slice(0,8)}</small>{kind==="application"&&<small className="review-application-meta">{String(item.phone||"")} • {String(item.city||"")} • {String(item.address||"")}</small>}</div>{kind==="application"&&<label className="review-reason-field">سبب الرفض (مطلوب عند الرفض)<input value={reasons[id]||""} onChange={e=>setReasons(previous=>({...previous,[id]:e.target.value}))} maxLength={300} placeholder="اكتب سبب الرفض بوضوح"/></label>}<div className="review-actions"><button disabled={!!busy} onClick={()=>review(id,true)}>اعتماد</button><button disabled={!!busy} onClick={()=>review(id,false)}>رفض</button></div></div>}):<p className="muted">لا توجد طلبات معلقة.</p>}</div>}

export function ProductVariantForm({products}:{products:Array<{id:string;name:string}>}){
 const router=useRouter();
 return <ActionForm title="إضافة خيار أو صنف فرعي" button="حفظ الخيار" onSubmit={async e=>{const form=e.currentTarget;const f=new FormData(form);await runAction({action:"business.save_product_variant",product_id:f.get("product_id"),variant_name:f.get("variant_name"),option_group:f.get("option_group"),sku:f.get("sku"),price_delta:Number(f.get("price_delta")||0),stock_quantity:f.get("stock_quantity")===""?null:Number(f.get("stock_quantity"))});form.reset();router.refresh();}}>
 <label>المنتج<select name="product_id" required>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label>مجموعة الخيار<input name="option_group" placeholder="الحجم / اللون / الموديل" defaultValue="الخيار"/></label>
 <label>اسم الخيار<input name="variant_name" required placeholder="كبير / أسود / 128GB"/></label>
 <label>رمز SKU أو الباركود<input name="sku" maxLength={80}/></label>
 <label>فرق السعر بالشيكل<input name="price_delta" type="number" step="0.01" defaultValue="0"/></label>
 <label>مخزون هذا الخيار<input name="stock_quantity" type="number" min="0" step="1"/></label>
 </ActionForm>;
}
