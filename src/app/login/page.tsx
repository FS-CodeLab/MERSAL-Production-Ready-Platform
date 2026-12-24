import Link from "next/link";
const portals=[
 {href:"/citizen",title:"بوابة المواطن",description:"طلباتك ومحفظتك وبياناتك الشخصية",mark:"01"},
 {href:"/captain",title:"بوابة الكابتن",description:"التوصيلات والأرباح وحساب الكابتن",mark:"02"},
 {href:"/business",title:"بوابة المطعم والمتجر",description:"طلبات المنشأة ومنتجاتها ومستحقاتها",mark:"03"},
 {href:"/admin",title:"مركز الإدارة",description:"إدارة الحسابات والطلبات والعمليات",mark:"04"}
];
export default function LoginPage(){return <main className="auth-page" dir="rtl"><section className="auth-split"><aside className="auth-brand-panel"><span className="brand-mark">م</span><h1>مِرسال</h1><p>طريقك الأسرع للوصول</p><small>كل حساب له بوابته وصلاحياته</small></aside><div className="auth-form-panel"><span className="eyebrow">اختر مساحة الدخول</span><h2>بوابات مِرسال المستقلة</h2><p className="auth-description">اختر نوع حسابك. سيتم التحقق من الصلاحيات قبل عرض أي بيانات.</p><div className="portal-grid">{portals.map(p=><Link key={p.href} className="portal-card" href={p.href}><span>{p.mark}</span><b>{p.title}</b><small>{p.description}</small><i>←</i></Link>)}</div><p className="auth-foot"><Link href="/">العودة للرئيسية</Link> · <Link href="/register">إنشاء حساب مواطن</Link></p></div></section></main>}
