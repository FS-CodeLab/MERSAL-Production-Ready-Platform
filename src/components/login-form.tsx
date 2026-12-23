"use client";
import { FormEvent,useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { portalForRoles,type AppRole } from "@/lib/roles";
import { normalizePalestinePhone } from "@/lib/phone";
import Link from "next/link";

export function LoginForm(){
 const router=useRouter();
 const [phone,setPhone]=useState("");
 const [password,setPassword]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");
  try{
   const normalized=normalizePalestinePhone(phone);
   if(!/^\+970(59|56)\d{7}$/.test(normalized))throw new Error("أدخل رقم جوال فلسطيني صحيح يبدأ بـ 059 أو 056.");
   const supabase=createSupabaseBrowserClient();
   const {error:signInError}=await supabase.auth.signInWithPassword({phone:normalized,password});
   if(signInError)throw signInError;
   const {data,error:roleError}=await supabase.functions.invoke("mersal-api",{body:{action:"me"}});
   if(roleError||data?.error||!Array.isArray(data?.data?.roles)||data.data.roles.length===0)throw new Error(data?.error||roleError?.message||"تعذر تحميل صلاحيات الحساب.");
   router.replace(portalForRoles(data.data.roles as AppRole[]));
   router.refresh();
  }catch(e){
   const message=e instanceof Error?e.message:"تعذر تسجيل الدخول.";
   setError(/invalid login credentials/i.test(message)?"رقم الجوال أو كلمة المرور غير صحيحة.":message);
  }finally{setBusy(false);}
 }

 return <form className="auth-form" onSubmit={submit}>
  <label>رقم الجوال<input type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="059XXXXXXX أو 056XXXXXXX"/></label>
  <label>كلمة المرور<input type="password" autoComplete="current-password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)} placeholder="أدخل كلمة المرور"/></label>
  {error&&<p className="form-error" role="alert">{error}</p>}
  <button className="btn btn-primary" disabled={busy}>{busy?"جارٍ تسجيل الدخول...":"تسجيل الدخول"}</button>
  <p className="auth-foot">تحتاج إلى حساب جديد؟ <Link href="/register">إنشاء حساب مواطن</Link></p>
 </form>;
}
