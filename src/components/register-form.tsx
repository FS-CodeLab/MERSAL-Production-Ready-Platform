"use client";
import {FormEvent,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
import {normalizePalestinePhone} from "@/lib/phone";
export function RegisterForm(){
 const router=useRouter();const [name,setName]=useState("");const [phone,setPhone]=useState("");const [password,setPassword]=useState("");const [confirmPassword,setConfirmPassword]=useState("");
 const [terms,setTerms]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [needsOtp,setNeedsOtp]=useState(false);const [otp,setOtp]=useState("");
 const next=new URLSearchParams(typeof window!=="undefined"?window.location.search:"").get("next")==="/apply"?"/apply":"/customer";
 function validatePhone(){
  const digits=phone.replace(/\\D/g,"");const local=digits.startsWith("970")||digits.startsWith("972")?digits.slice(3):digits;
  if(!/^0?(59|56)\\d{7}$/.test(local))throw new Error("أدخل رقم جوال فلسطيني صحيح يبدأ بـ 059 أو 056.");
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   validatePhone();
   if(name.trim().split(/\\s+/).length<2)throw new Error("أدخل الاسم الكامل كما يظهر في الهوية.");
   if(password.length<8)throw new Error("كلمة المرور يجب ألا تقل عن 8 أحرف.");
   if(password!==confirmPassword)throw new Error("كلمتا المرور غير متطابقتين.");
   if(!terms)throw new Error("يجب الموافقة على الشروط والأحكام للمتابعة.");
   const supabase=createSupabaseBrowserClient();
   const normalized=normalizePalestinePhone(phone);
   const {data,error}=await supabase.auth.signUp({phone:normalized,password,options:{data:{full_name:name.trim(),phone:normalized}}});
   if(error)throw error;
   if(data.session){router.replace(next);router.refresh();return;}
   setNeedsOtp(true);setNotice("تم إنشاء طلب الحساب. أرسلنا رمز تحقق إلى رقم جوالك؛ أدخل الرمز لإكمال التسجيل والدخول تلقائيًا.");
  }catch(e){
   const message=e instanceof Error?e.message:"تعذر إنشاء الحساب.";
   setError(/phone signups are disabled|phone provider is disabled/i.test(message)
    ?"تسجيل الحسابات برقم الجوال غير مفعّل في إعدادات مِرسال بعد. يلزم تفعيل Phone Signups من Supabase ثم إعداد مزوّد SMS للتحقق."
    :message);
  }
  finally{setBusy(false);}
 }
 async function verifyPhone(){
  setBusy(true);setError("");setNotice("");
  try{
   const supabase=createSupabaseBrowserClient();
   const {data,error}=await supabase.auth.verifyOtp({phone:normalizePalestinePhone(phone),token:otp.trim(),type:"sms"});
   if(error)throw error;
   if(!data.session)throw new Error("تم التحقق لكن لم تُنشأ جلسة دخول. حاول تسجيل الدخول برقم الجوال وكلمة المرور.");
   router.replace(next);router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"تعذر التحقق من رقم الجوال.");}
  finally{setBusy(false);}
 }
 return <form className="auth-form" onSubmit={submit}>
  <label>الاسم الكامل<input required minLength={3} maxLength={120} autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="الاسم كما يظهر في الهوية" disabled={needsOtp}/></label>
  <label>رقم الجوال — اسم المستخدم<input required minLength={10} maxLength={20} inputMode="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="059XXXXXXX أو 056XXXXXXX" disabled={needsOtp}/><small className="muted">لا نطلب بريدًا إلكترونيًا من المواطن.</small></label>
  <label>كلمة المرور<input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="8 أحرف على الأقل" disabled={needsOtp}/></label>
  <label>تأكيد كلمة المرور<input required type="password" minLength={8} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="أعد كتابة كلمة المرور" disabled={needsOtp}/></label>
  <label className="application-terms"><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)} disabled={needsOtp}/> أوافق على الشروط والأحكام وسياسة الخصوصية الخاصة بمِرسال.</label>
  {needsOtp&&<label>رمز التحقق المرسل إلى الجوال<input required inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)} placeholder="أدخل رمز SMS"/></label>}
  {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
  {needsOtp?<button type="button" className="btn btn-primary" disabled={busy||otp.trim().length<4} onClick={()=>void verifyPhone()}>{busy?"جارٍ التحقق…":"تأكيد رقم الجوال وتسجيل الدخول"}</button>:<button className="btn btn-primary" disabled={busy}>{busy?"جارٍ إنشاء الحساب…":"إنشاء حساب مواطن"}</button>}
  <div className="registration-steps"><b>خطوات التسجيل في مِرسال</b><ol><li>فتح تطبيق مِرسال.</li><li>الضغط على «إنشاء حساب جديد».</li><li>إدخال الاسم الكامل.</li><li>إدخال رقم الجوال 059 أو 056.</li><li>إدخال كلمة المرور.</li><li>تأكيد كلمة المرور.</li><li>الموافقة على الشروط والأحكام.</li><li>التحقق من رقم الهاتف حسب وسيلة التحقق المعتمدة.</li><li>إنشاء الحساب وتسجيل الدخول تلقائيًا.</li><li>الانتقال إلى الصفحة الرئيسية للمواطن.</li></ol><small>تسجيل الدخول لاحقًا: رقم الجوال وكلمة المرور فقط.</small></div>
  <p className="auth-foot">لديك حساب بالفعل؟ <Link href="/customer/login">تسجيل الدخول</Link></p>
 </form>;
}
