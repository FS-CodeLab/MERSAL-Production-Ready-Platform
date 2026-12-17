import Link from "next/link";
import { LoginForm } from "@/components/login-form";
export function AuthEntry({title,description,register=false,apply=false}:{title:string;description:string;register?:boolean;apply?:boolean}){
 return <main className="auth-page" dir="rtl"><section className="auth-split">
  <aside className="auth-brand-panel"><img className="mersal-auth-logo" src="https://i.postimg.cc/ZYH8CRgX/Gemini-Generated-Image-8f89947a9bcbd28f-(1).jpg" alt="شعار منظومة مِرسال"/><h1>مِرسال</h1><p>طريقك الأسرع للوصول</p><div className="auth-orbit"><span>م</span></div><small>للنقليات والخدمات اللوجستية</small></aside>
  <div className="auth-form-panel"><span className="eyebrow">مرحبًا بك في مِرسال</span><h2>{title}</h2><p className="auth-description">{description}</p><LoginForm/><div className="auth-register-cta">{register&&<>مستخدم جديد؟ <Link href="/register">إنشاء حساب مواطن</Link></>}{apply&&<>تريد الانضمام إلى شبكة مِرسال؟ <Link href="/apply">قدّم ككابتن أو منشأة تجارية</Link></>}{!register&&!apply&&<>الدخول مخصص لحسابات الإدارة المعتمدة فقط.</>}</div></div>
 </section></main>
}
