import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getSessionContext, portalForRoles } from "@/lib/auth";
export default async function LoginPage(){const session=await getSessionContext();if(session)redirect(portalForRoles(session.roles));return <main className="auth-page" dir="rtl"><section className="auth-card"><div className="auth-brand"><span className="brand-mark">م</span><h1>مِرسال</h1><p>طريقك الأسرع للوصول</p></div><LoginForm/><div className="auth-foot">منصة مِرسال للنقليات والخدمات اللوجستية</div></section></main>}
