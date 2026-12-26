"use client";
import {FormEvent,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
function normalizePhone(input:string){let value=input.trim().replace(/[\s()-]/g,"");if(/^00/.test(value))value="+"+value.slice(2);if(/^0(5[69]\d{7})$/.test(value))value="+970"+value.slice(1);else if(/^970(5[69]\d{7})$/.test(value))value="+"+value;if(!/^\+9705[69]\d{7}$/.test(value))throw new Error("أدخل رقم جوال فلسطيني صحيحاً يبدأ بـ 059 أو 056.");return value;}
export function LoginForm(){
 const router=useRouter();const [phone,setPhone]=useState("");const [password,setPassword]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");try{
  const supabase=createSupabaseBrowserClient();const normalized=normalizePhone(phone);
  const {data,error}=await supabase.auth.signInWithPassword({phone:normalized,password});if(error)throw error;
  const {data:roles,error:rolesError}=await supabase.from("user_roles").select("role,approved").eq("user_id",data.user.id);if(rolesError)throw rolesError;
  const names=(roles||[]).filter((r:any)=>r.approved||r.role==="admin").map((r:any)=>r.role);
  router.replace(names.includes("admin")?"/admin/ops/security":names.includes("captain")?"/captain":names.includes("merchant")?"/business":"/citizen");router.refresh();
 }catch(e){setError(e instanceof Error?e.message:"تعذر تسجيل الدخول. تحقق من رقم الجوال وكلمة المرور.");}finally{setBusy(false);}}
 return <form className="auth-form" onSubmit={submit}>
  <label>رقم الجوال<input required type="tel" inputMode="tel" autoComplete="username" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="059xxxxxxx أو 056xxxxxxx"/></label>
  <label>كلمة المرور<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="كلمة المرور"/></label>
  {error&&<p className="form-error" role="alert">{error}</p>}
  <button className="btn btn-primary" disabled={busy}>{busy?"جارٍ تسجيل الدخول…":"تسجيل الدخول"}</button>
  <p className="auth-foot">ليس لديك حساب؟ <Link href="/register">إنشاء حساب مواطن</Link></p>
 </form>;
}