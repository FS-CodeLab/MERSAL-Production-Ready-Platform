"use client";
import {FormEvent,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
export function LoginForm(){
 const router=useRouter();
 const [identifier,setIdentifier]=useState("");
 const [password,setPassword]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");
  try{
   const supabase=createSupabaseBrowserClient();
   const value=identifier.trim();
   const credentials=value.includes("@")?{email:value.toLowerCase(),password}:{phone:value,password};
   const {data,error}=await supabase.auth.signInWithPassword(credentials);
   if(error)throw error;
   const {data:roles}=await supabase.from("user_roles").select("role").eq("user_id",data.user.id);
   const names=(roles||[]).map((r:any)=>r.role);
   router.replace(names.includes("admin")?"/admin/ops/security":"/");
   router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"تعذر تسجيل الدخول. تحقق من البيانات وحاول مجدداً.");}
  finally{setBusy(false);}
 }
 return <form className="auth-form" onSubmit={submit}>
  <label>رقم الجوال أو البريد الإلكتروني<input required autoComplete="username" value={identifier} onChange={e=>setIdentifier(e.target.value)} placeholder="رقم الجوال أو البريد المسجل"/></label>
  <label>كلمة المرور<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="كلمة المرور"/></label>
  {error&&<p className="form-error" role="alert">{error}</p>}
  <button className="btn btn-primary" disabled={busy}>{busy?"جارٍ تسجيل الدخول…":"تسجيل الدخول"}</button>
  <p className="auth-foot">ليس لديك حساب؟ <Link href="/register">إنشاء حساب</Link></p>
 </form>;
}
