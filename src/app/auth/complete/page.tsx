import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";

export default async function AuthCompletePage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (session.roles.includes("admin")) redirect("/admin");

  return (
    <main className="auth-page" dir="rtl">
      <section className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">م</span>
          <h1>اكتمل التسجيل</h1>
          <p>تم التحقق من البريد وحفظ كلمة المرور بنجاح.</p>
        </div>
        <div className="panel-card">
          <h3>الحساب بانتظار اعتماد صلاحية الإدارة</h3>
          <p className="muted">حسابك موجود في مِرسال، لكن الوصول إلى لوحة الإدارة لا يُفتح إلا بعد اعتماد دور المدير من قاعدة البيانات. هذه الخطوة تحمي لوحة التحكم من منح الصلاحيات اعتمادًا على رابط البريد وحده.</p>
          <p className="muted">بعد اعتماد الصلاحية، سجّل الدخول بالبريد وكلمة المرور التي أنشأتها.</p>
        </div>
        <Link className="btn btn-primary" href="/login" style={{display:"block",textAlign:"center",marginTop:18}}>الانتقال إلى تسجيل الدخول</Link>
        <div className="auth-foot">مِرسال للنقليات والخدمات اللوجستية • طريقك الأسرع للوصول</div>
      </section>
    </main>
  );
}
