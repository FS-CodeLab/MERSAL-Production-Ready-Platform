import Link from "next/link";
export default function Unauthorized(){return <main className="auth-page" dir="rtl"><section className="auth-card"><h1>لا توجد صلاحية دخول</h1><p>هذا الحساب لا يملك دورًا مفعّلًا لفتح هذه البوابة. تواصل مع إدارة مِرسال.</p><Link className="btn btn-primary" href="/login">العودة لتسجيل الدخول</Link></section></main>}
