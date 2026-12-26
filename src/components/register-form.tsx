"use client";
import {FormEvent,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
function normalizePhone(input:string){let value=input.trim().replace(/[\s()-]/g,"");if(/^00/.test(value))value="+"+value.slice(2);if(/^0(5[69]\d{7})$/.test(value))value="+970"+value.slice(1);else if(/^970(5[69]\d{7})$/.test(value))value="+"+value;if(!/^\+9705[69]\d{7}$/.test(value))throw new Error("أدخل رقم جوال فلسطيني صحيحاً يبدأ بـ 059 أو 056.");return value;}
export function RegisterForm(){
 const router=useRouter();const [name,setName]=useState("");const [phone,setPhone]=useState("");const [password,setPassword]=useState("");const [confirm,setConfirm]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");setNotice("");try{
  if(password.length<10)throw new Error("استخدم كلمة مرور من 10 أحرف على الأقل.");
  if(password!==confirm)throw new Error("كلمتا المرور غير متطابقتين.");
  const normalized=normalizePhone(phone);const supabase=createSupabaseBrowserClient();
  const {data,error}=await supabase.auth.signUp({phone:normalized,password,options:{data:{full_name:name.trim()}}});if(error)throw error;
  if(!data.session)throw new Error("لم تُنشأ جلسة دخول. يجب تعطيل تأكيد رقم الهاتف من إعدادات Supabase Auth حتى يعمل التسجيل دون OTP.");
  router.replace("/citizen");router.refresh();
 }catch(e){setError(e instanceof Error?e.message:"تعذر إنشاء الحساب.");}finally{setBusy(false);}}
 return <form className="auth-form" onSubmit={submit}>
  <label>الاسم الكامل<input required minLength={3} maxLength={120} autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="الاسم كما يظهر في الحساب"/></label>
  <label>رقم الجوال<input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="059xxxxxxx أو 056xxxxxxx"/></label>
  <label>كلمة المرور<input required type="password" minLength={10} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="10 أحرف على الأقل"/></label>
  <label>تأكيد كلمة المرور<input required type="password" minLength={10} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="أعد كتابة كلمة المرور"/></label>
  {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
  <button className="btn btn-primary" disabled={busy}>{busy?"جارٍ إنشاء الحساب…":"إنشاء حساب مواطن"}</button>
  <p className="auth-foot">لديك حساب بالفعل؟ <Link href="/login">تسجيل الدخول</Link></p>
 </form>;
}