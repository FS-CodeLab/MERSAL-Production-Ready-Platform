"use client";
import {FormEvent,useState} from "react";
import {useRouter} from "next/navigation";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
import {normalizePalestinePhone} from "@/lib/phone";
import {portalForRoles,type AppRole} from "@/lib/roles";
export function CitizenPhoneLoginForm(){
 const router=useRouter();const [phone,setPhone]=useState("");const [password,setPassword]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");try{const supabase=createSupabaseBrowserClient();const {error:authError}=await supabase.auth.signInWithPassword({phone:normalizePalestinePhone(phone),password});if(authError)throw authError;const {data,error:roleError}=await supabase.functions.invoke("mersal-api",{body:{action:"me"}});if(roleError||data?.error||!Array.isArray(data?.data?.roles))throw new Error(data?.error||roleError?.message||"تعذر التحقق من صلاحيات الحساب.");const roles=data.data.roles as AppRole[];if(!roles.includes("citizen"))throw new Error("هذا الحساب ليس حساب مواطن.");router.replace(portalForRoles(roles));router.refresh();}catch(e){setError(e instanceof Error?e.message:"تعذر تسجيل الدخول.");}finally{setBusy(false);}}
 return <form className="auth-form" onSubmit={submit}><label>رقم الجوال<input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="مثال: 059XXXXXXX"/></label><label>كلمة المرور<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="أدخل كلمة المرور"/></label>{error&&<p className="form-error" role="alert">{error}</p>}<button className="btn btn-primary" disabled={busy}>{busy?"جارٍ تسجيل الدخول…":"دخول إلى حساب المواطن"}</button></form>;
}
