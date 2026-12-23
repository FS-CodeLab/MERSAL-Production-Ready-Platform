import Link from "next/link";

const services = [
  { n: "01", icon: "⌂", title: "مطاعم ومقاهٍ", desc: "اكتشف خيارات الطعام واطلب ما تحب من مكان واحد." },
  { n: "02", icon: "▣", title: "متاجر وتسوق", desc: "تسوّق احتياجاتك ومنتجاتك مع تجربة طلب واضحة." },
  { n: "03", icon: "↗", title: "توصيل سريع", desc: "اطلب التوصيل وتابع حالة رحلتك خطوة بخطوة." },
  { n: "04", icon: "◇", title: "خدمات متنوعة", desc: "خدمات يومية تصل إليك بسهولة عبر مِرسال." },
];

const steps = [
  ["01", "اختر ما تحتاجه", "تصفح المتاجر والخدمات وحدد طلبك."],
  ["02", "أكد تفاصيل الطلب", "راجع العنوان والتكلفة وطريقة الدفع المتاحة."],
  ["03", "تابع حتى الاستلام", "راقب تحديثات الطلب واستلمه من الكابتن."],
];

export default function HomePage() {
  return (
    <main className="mersal-site">
      <div className="announcement"><span className="announcement-dot" /> منصة واحدة للتسوق والتوصيل والخدمات <span className="announcement-sep">✦</span> <span>مِرسال… طريقك الأسرع للوصول.</span></div>
      <header className="site-header">
        <Link className="site-brand" href="/" aria-label="مِرسال الصفحة الرئيسية">
          <span className="brand-symbol"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M7 48 25 15l10 18 9-13 13 28H7Z" fill="currentColor"/><path d="m18 48 16-22 7 10 8-11" fill="none" stroke="#D7AD65" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/><circle cx="48" cy="12" r="5" fill="#D7AD65"/></svg></span>
          <span className="brand-words"><strong>مِرسال</strong><small>MERSAL LOGISTICS</small></span>
        </Link>
        <nav className="site-nav" aria-label="التنقل الرئيسي">
          <a href="#services">خدماتنا</a><a href="#how">كيف يعمل</a><a href="#portals">بوابات مِرسال</a>
        </nav>
        <div className="header-actions"><Link className="header-login" href="/login">تسجيل الدخول</Link><Link className="button button-gold button-small" href="/register">ابدأ الآن <span>←</span></Link></div>
      </header>

      <section className="hero-section">
        <div className="hero-copy">
          <div className="hero-kicker"><span>✦</span> وجهتك اليومية… صارت أقرب</div>
          <h1>كل ما تحتاجه،<br/><em>يصل إليك.</em></h1>
          <p className="hero-description">من المطاعم والمتاجر إلى خدمات التوصيل؛ تجربة رقمية متكاملة تجمع احتياجاتك في مكان واحد، وتقرّب المسافة بينك وبين ما تحب.</p>
          <div className="hero-buttons"><Link className="button button-navy" href="/register">ابدأ تجربتك <span>←</span></Link><Link className="button button-outline" href="#services">اكتشف خدماتنا</Link></div>
          <div className="hero-trust"><span className="trust-icon">✓</span><span>تجربة سهلة وواضحة</span><i/><span>خدمات في مكان واحد</span></div>
        </div>
        <div className="hero-visual" aria-label="هوية مِرسال البصرية">
          <div className="visual-glow"/>
          <div className="visual-route route-one"/><div className="visual-route route-two"/>
          <div className="visual-pin pin-top">✦</div><div className="visual-pin pin-bottom">⌖</div>
          <div className="visual-main-card"><div className="visual-card-top"><span className="mini-brand">مِرسال <small>MERSAL</small></span><span className="live-pill"><i/> رحلتك تبدأ هنا</span></div><div className="visual-emblem"><svg viewBox="0 0 160 140"><path d="M13 112 56 28l26 48 22-33 44 69H13Z" fill="#23334D"/><path d="m35 112 45-62 17 26 25-35" fill="none" stroke="#D7AD65" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/><circle cx="126" cy="24" r="10" fill="#D7AD65"/></svg></div><h2>مِرسال</h2><p>طريقك الأسرع للوصول</p><div className="visual-card-bottom"><span>تسوّق</span><b>·</b><span>اطلب</span><b>·</b><span>استلم</span></div></div>
          <div className="floating-chip chip-top"><span>↗</span><div><b>طلبك أقرب</b><small>بخطوات بسيطة</small></div></div>
          <div className="floating-chip chip-bottom"><span>✓</span><div><b>تجربة متكاملة</b><small>من البداية للنهاية</small></div></div>
          <div className="visual-orbit orbit-a"/><div className="visual-orbit orbit-b"/>
        </div>
        <div className="hero-bottom-label"><span>01 / 03</span><span className="label-line"/><span>THE SMART WAY TO MOVE</span></div>
      </section>

      <section className="service-section" id="services">
        <div className="section-heading"><div><span className="section-kicker">خدمات مِرسال</span><h2>كل احتياجاتك، <em>في مكان واحد.</em></h2></div><p>من طلبك الأول إلى وصوله لبابك، صممنا تجربة تساعدك تنجز يومك براحة وسهولة.</p></div>
        <div className="service-grid">{services.map((s) => <article className="service-card" key={s.n}><div className="service-card-head"><span className="service-icon">{s.icon}</span><span className="service-number">{s.n}</span></div><h3>{s.title}</h3><p>{s.desc}</p><Link href="/register" aria-label={`ابدأ ${s.title}`}>اكتشف الخدمة <span>←</span></Link></article>)}</div>
      </section>

      <section className="how-section" id="how"><div className="how-intro"><span className="section-kicker">بكل بساطة</span><h2>ثلاث خطوات،<br/><em>وتكون وصلت.</em></h2><p>لا تعقيد ولا خطوات كثيرة. تجربة مريحة وواضحة من اختيار الخدمة حتى استلام طلبك.</p><Link className="text-link" href="/register">أنشئ حسابك الآن ←</Link></div><div className="steps-list">{steps.map(([n,t,d])=><article className="step-item" key={n}><span className="step-number">{n}</span><div><h3>{t}</h3><p>{d}</p></div><span className="step-arrow">↙</span></article>)}</div></section>

      <section className="portal-section" id="portals"><div className="portal-copy"><span className="section-kicker">منظومة واحدة</span><h2>لكل شريك في الرحلة،<br/><em>مساحته الخاصة.</em></h2><p>تجربة منظمة للمواطنين والتجار والكباتن، وإدارة مركزية لمتابعة المنظومة.</p></div><div className="portal-grid"><Link href="/register" className="portal-card"><span>01</span><b>بوابة المواطن</b><small>تصفح واطلب وتابع طلباتك</small><i>←</i></Link><Link href="/apply" className="portal-card"><span>02</span><b>بوابة التاجر</b><small>اعرض خدماتك وأدر طلباتك</small><i>←</i></Link><Link href="/apply" className="portal-card"><span>03</span><b>بوابة الكابتن</b><small>انضم لفريق التوصيل</small><i>←</i></Link><Link href="/login" className="portal-card portal-card-dark"><span>04</span><b>مركز الإدارة</b><small>إدارة ومتابعة العمليات</small><i>←</i></Link></div></section>

      <section className="closing-cta"><div className="cta-mark">م</div><div><span className="section-kicker">جاهز تبدأ؟</span><h2>خلّي مشوارك <em>أسهل مع مِرسال.</em></h2><p>ابدأ اليوم واكتشف تجربة أقرب لاحتياجاتك.</p></div><Link className="button button-gold" href="/register">ابدأ الآن <span>←</span></Link></section>
      <footer className="site-footer"><div className="footer-top"><Link className="site-brand footer-brand" href="/"><span className="brand-symbol"><svg viewBox="0 0 64 64"><path d="M7 48 25 15l10 18 9-13 13 28H7Z" fill="currentColor"/><path d="m18 48 16-22 7 10 8-11" fill="none" stroke="#D7AD65" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/></svg></span><span className="brand-words"><strong>مِرسال</strong><small>MERSAL LOGISTICS</small></span></Link><p>مِرسال… طريقك الأسرع للوصول.</p><div className="footer-links"><Link href="/register">حساب جديد</Link><Link href="/login">تسجيل الدخول</Link><Link href="/apply">انضم إلينا</Link></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} مِرسال. جميع الحقوق محفوظة.</span><span>تصميم وتنفيذ: م. فراس محمد سحويل</span></div></footer>
    </main>
  );
}
