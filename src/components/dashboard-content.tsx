import Link from "next/link";
import { ArrowUpLeft, CircleAlert, Clock3, PackageCheck, Wallet, ShieldCheck, Settings2 } from "lucide-react";
import { callMersalApi } from "@/lib/api";

type DashboardData = {
  profile?: { full_name?: string; account_status?: string; account_status_reason?: string | null; account_status_until?: string | null };
  roles?: string[];
  employee_permissions?: string[];
  wallet?: { balance: number; currency: string } | null;
  orders?: Array<{ id: string; status: string; total: number; created_at: string }>;
  products?: Array<{ id: string; name: string; price: number; active: boolean }>;
  stats?: { users: number; orders: number };
  topups?: Array<{ id: string; amount: number; status: string; created_at: string }>;
  withdrawals?: Array<{ id: string; amount: number; status: string; created_at: string }>;
  applications?: Array<{ id: string; full_name: string; application_type: string; created_at: string }>;
  operational_settings?: Record<string, unknown>;
};

const money = (value: number, currency = "ILS") => new Intl.NumberFormat("ar-PS", { style: "currency", currency }).format(value || 0);
const statusLabels: Record<string, string> = {
  pending_payment: "بانتظار الدفع", placed: "جديد", accepted: "تم القبول", preparing: "قيد التجهيز",
  ready_for_pickup: "جاهز للاستلام", assigned: "تم إسناد الكابتن", picked_up: "تم الاستلام",
  on_the_way: "في الطريق", delivered: "تم التسليم", completed: "مكتمل", cancelled: "ملغي",
  rejected: "مرفوض", refunded: "مسترد"
};

export async function DashboardContent({ kind }: { kind: "customer" | "portal" | "admin" }) {
  let data: DashboardData;
  try {
    data = await callMersalApi<DashboardData>({ action: "dashboard" });
  } catch (e) {
    return <div className="notice notice-error"><CircleAlert /><div><b>تعذر تحميل بيانات اللوحة</b><p>{e instanceof Error ? e.message : "حدث خطأ غير متوقع."}</p><small>تأكد من اتصال خدمات مِرسال ومراجعة صلاحيات الحساب.</small></div></div>;
  }

  const orders = data.orders || [];
  const activeStatuses = new Set(["placed","accepted","preparing","ready_for_pickup","assigned","picked_up","on_the_way"]);
  const activeOrders = orders.filter(order => activeStatuses.has(order.status));
  const completedOrders = orders.filter(order => ["delivered","completed"].includes(order.status));
  const pendingOrders = orders.filter(order => ["placed","pending_payment"].includes(order.status));
  const latestActiveOrder = activeOrders[0];
  const isAdmin = kind === "admin" && (data.roles || []).includes("admin");
  const isEmployee = kind === "admin" && (data.roles || []).includes("employee") && !isAdmin;
  const grants = new Set(data.employee_permissions || []);
  const employeeLinks = [
    ...(grants.has("orders.read")||grants.has("orders.assign")||grants.has("orders.manage")?[["إدارة الطلبات","/admin/orders"] as [string,string]]:[]),
    ...(grants.has("users.manage")?[["المستخدمون","/admin/users"] as [string,string]]:[]),
    ...(grants.has("businesses.manage")||grants.has("applications.review")||grants.has("captains.review")||grants.has("businesses.review")?[["المنشآت والكباتن","/admin/businesses"] as [string,string]]:[]),
    ...(grants.has("finance.read")||grants.has("finance.approve")?[["المحاسبة","/admin/accounting"],["المدفوعات","/admin/payments"] as [string,string]]:[]),
    ...(grants.has("documents.review")?[["مراجعة الوثائق","/admin/documents"] as [string,string]]:[]),
    ...(grants.has("coupons.manage")?[["الكوبونات","/admin/coupons"] as [string,string]]:[]),
    ...(grants.has("support.manage")?[["الدعم","/admin/support"] as [string,string]]:[]),
    ...(grants.has("settings.manage")?[["الإعدادات التشغيلية","/admin/settings"] as [string,string]]:[])
  ] as Array<[string,string]>;
  const quickLinks = (isEmployee ? employeeLinks : kind === "customer"
    ? [["اكتشف المتاجر", "/customer/discover"], ["طلباتي", "/customer/orders"], ["محفظتي", "/customer/wallet"]]
    : kind === "portal"
      ? [["إدارة الطلبات", "/portal/orders"], ["المنتجات", "/portal/products"], ["المحفظة والمستحقات", "/portal/wallet"]]
      : [
          ["إدارة الطلبات", "/admin/orders"], ["المستخدمون", "/admin/users"],
          ["المنشآت والكباتن", "/admin/businesses"], ["المحاسبة", "/admin/accounting"],
          ["مزودو الدفع", "/admin/payments"], ["الكوبونات", "/admin/coupons"],
          ["الدعم", "/admin/support"], ["الصلاحيات والتدقيق", "/admin/security"],
          ["إعدادات المنصة", "/admin/settings"]
        ]) as Array<[string, string]>;

  return <div className="dashboard-stack">
    <div className="welcome-panel">
      <div><span className="eyebrow">مِرسال • طريقك الأسرع للوصول</span><h2>{isAdmin ? "مركز التحكم والإدارة" : isEmployee ? "مساحة الموظف وصلاحياته" : kind === "portal" ? "مساحة العمل والتشغيل" : "كل خدماتك في مكان واحد"}</h2><p>{isAdmin ? "متابعة العمليات والطلبات والعمليات المالية من مركز موحد، ببيانات مباشرة من قاعدة مِرسال." : isEmployee ? "تظهر هنا الخدمات والبيانات المسموح بها وفق الصلاحيات التي منحها لك مدير النظام." : kind === "portal" ? "إدارة نشاطك وطلباتك ومستحقاتك من بوابة واحدة." : "تصفح الخدمات واطلب ما تحتاجه وتابع طلباتك بسهولة."}</p></div>
      <div className="welcome-emblem">مِرسال</div>
    </div>

    {data.profile?.account_status === "warned" && <div className="account-notice account-notice-warning"><b>تنبيه من إدارة مِرسال</b><span>{data.profile.account_status_reason || "يوجد تنبيه إداري على حسابك. يرجى مراجعة الدعم."}</span></div>}
    {data.profile?.account_status === "suspended" && <div className="account-notice account-notice-danger"><b>حسابك موقوف مؤقتًا</b><span>{data.profile.account_status_reason || "تم تعليق العمليات على حسابك من إدارة مِرسال."}</span></div>}

    <div className="metric-grid">
      {isAdmin ? <>
        <Metric label="إجمالي الحسابات" value={String(data.stats?.users ?? "—")} icon={<Wallet />} />
        <Metric label="إجمالي الطلبات" value={String(data.stats?.orders ?? "—")} icon={<PackageCheck />} />
        <Metric label="الطلبات النشطة" value={String(activeOrders.length)} icon={<Clock3 />} />
        <Metric label="طلبات الانضمام المعلقة" value={String(data.applications?.length ?? "—")} icon={<ShieldCheck />} />
        <Metric label="طلبات الشحن المعلقة" value={String(data.topups?.length ?? "—")} icon={<Clock3 />} />
        <Metric label="طلبات السحب المعلقة" value={String(data.withdrawals?.length ?? "—")} icon={<Wallet />} />
      </> : isEmployee ? <>
        <Metric label="الطلبات المسموح بعرضها" value={String(orders.length)} icon={<PackageCheck />} />
        <Metric label="الصلاحيات المفعّلة" value={String(grants.size)} icon={<ShieldCheck />} />
        <Metric label="آخر تحديث" value="مباشر من النظام" icon={<Clock3 />} />
      </> : <>
        <Metric label="رصيد المحفظة" value={data.wallet ? money(data.wallet.balance, data.wallet.currency) : "غير متاحة"} icon={<Wallet />} />
        <Metric label="طلبات قيد التنفيذ" value={String(activeOrders.length)} icon={<PackageCheck />} />
        <Metric label="طلبات مكتملة" value={String(completedOrders.length)} icon={<ShieldCheck />} />
        <Metric label="بانتظار المتابعة" value={String(pendingOrders.length)} icon={<Clock3 />} />
      </>}
    </div>

    <div className="section-heading"><div><h3>الوصول السريع</h3><p>انتقل مباشرة إلى الخدمات المتاحة حسب صلاحياتك.</p></div></div>
    <div className="quick-grid">{quickLinks.map(([label, href]) => <Link className="quick-card" href={href} key={href}><span>{label}</span><ArrowUpLeft size={18} /></Link>)}</div>
    {isEmployee && quickLinks.length === 0 && <div className="panel-card"><h3>لا توجد صلاحيات تشغيلية بعد</h3><p className="muted">يرجى التواصل مع مدير النظام لمنحك الصلاحيات المناسبة لمهامك.</p></div>}

    {isAdmin && <>
      <div className="section-heading"><div><h3>حالة تشغيل المنصة</h3><p>الحالة المعروضة مأخوذة من إعدادات Supabase الحالية، ولا يتم افتراض قيم غير مسجلة.</p></div><Settings2 size={19} /></div>
      <div className="data-grid">
        <SettingStatus label="استقبال الطلبات" value={data.operational_settings?.platform_orders_enabled} />
        <SettingStatus label="الدفع النقدي" value={data.operational_settings?.cash_on_delivery_enabled} />
        <SettingStatus label="الدفع من المحفظة" value={data.operational_settings?.wallet_payments_enabled} />
        <SettingStatus label="الشحن اليدوي" value={data.operational_settings?.manual_topups_enabled} />
        <SettingStatus label="الدفع الإلكتروني" value={data.operational_settings?.online_payments_enabled} />
        <SettingStatus label="التحويلات الخارجية" value={data.operational_settings?.external_transfers_enabled} />
      </div>

      <div className="section-heading"><div><h3>طلبات تحتاج مراجعة</h3><p>سجلات فعلية واردة من قاعدة البيانات.</p></div></div>
      <div className="data-grid">
        <DataList title="طلبات الانضمام" rows={(data.applications || []).map(x => ({ id: x.id, title: x.full_name, detail: x.application_type, amount: "" }))} />
        <DataList title="طلبات الشحن" rows={(data.topups || []).map(x => ({ id: x.id, title: "طلب شحن", detail: new Date(x.created_at).toLocaleDateString("ar-PS"), amount: money(x.amount) }))} />
        <DataList title="طلبات السحب" rows={(data.withdrawals || []).map(x => ({ id: x.id, title: "طلب سحب", detail: new Date(x.created_at).toLocaleDateString("ar-PS"), amount: money(x.amount) }))} />
      </div>
    </>}

    {kind === "customer" && <section className="customer-next-step panel-card">
      <div className="customer-next-copy">
        <span className="eyebrow">تجربة مِرسال</span>
        <h3>{latestActiveOrder ? "طلبك يتقدم خطوة بخطوة" : "جاهز لطلبك القادم؟"}</h3>
        <p>{latestActiveOrder ? "تابع آخر طلب نشط لديك من لوحة الطلبات، وستجد تفاصيل الحالة والتواصل في صفحة طلباتي." : "اكتشف المتاجر والخدمات المتاحة وابدأ طلبك من مكان واحد."}</p>
        <div className="customer-next-actions">
          <Link className="btn btn-primary" href={latestActiveOrder ? "/customer/orders" : "/customer/discover"}>{latestActiveOrder ? "متابعة طلباتي" : "اكتشف المتاجر وابدأ الطلب"}</Link>
          <Link className="btn btn-secondary" href="/customer/wallet">عرض المحفظة</Link>
        </div>
      </div>
      {latestActiveOrder ? <div className="customer-active-order">
        <span className="customer-order-kicker">آخر طلب نشط</span>
        <strong>#{(latestActiveOrder.id || "").slice(0,8).toUpperCase()}</strong>
        <span className="state-pill">{statusLabels[latestActiveOrder.status] || latestActiveOrder.status}</span>
        <b>{money(latestActiveOrder.total)}</b>
        <small>{new Date(latestActiveOrder.created_at).toLocaleString("ar-PS")}</small>
      </div> : <div className="customer-next-emblem" aria-hidden="true">مِرسال</div>}
    </section>}

    {isAdmin && <section className="admin-operations-overview">
      <div className="section-heading"><div><h3>مؤشرات حركة الطلبات</h3><p>ملخص مشتق من الطلبات التي أعادتها خدمة لوحة التحكم لهذا الحساب.</p></div></div>
      <div className="admin-status-grid">
        <div className="admin-status-card"><span>بانتظار الإجراء</span><strong>{pendingOrders.length}</strong></div>
        <div className="admin-status-card"><span>قيد التنفيذ</span><strong>{activeOrders.length}</strong></div>
        <div className="admin-status-card"><span>مكتملة</span><strong>{completedOrders.length}</strong></div>
        <div className="admin-status-card"><span>ملغاة أو مرفوضة</span><strong>{orders.filter(order=>["cancelled","rejected"].includes(order.status)).length}</strong></div>
      </div>
    </section>}

    <div className="section-heading"><div><h3>أحدث الطلبات</h3><p>آخر الطلبات التي يسمح حسابك بالاطلاع عليها.</p></div><Link href={kind === "admin" ? "/admin/orders" : kind === "portal" ? "/portal/orders" : "/customer/orders"}>عرض الكل</Link></div>
    <div className="table-wrap"><table><thead><tr><th>رقم الطلب</th><th>الحالة</th><th>الإجمالي</th><th>التاريخ</th></tr></thead><tbody>{orders.length ? orders.slice(0, 8).map(o => <tr key={o.id}><td className="mono">{o.id.slice(0, 8).toUpperCase()}</td><td><span className="state-pill">{statusLabels[o.status] || o.status}</span></td><td>{money(o.total)}</td><td>{new Date(o.created_at).toLocaleDateString("ar-PS")}</td></tr>) : <tr><td colSpan={4} className="empty-cell">لا توجد طلبات لعرضها حاليًا.</td></tr>}</tbody></table></div>
  </div>;
}

function Metric({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <div className="metric-card"><span className="metric-icon">{icon}</span><span className="metric-label">{label}</span><strong>{value}</strong></div>;
}

function SettingStatus({ label, value }: { label: string; value: unknown }) {
  const state = value === true ? "مفعّل" : value === false ? "متوقف" : "غير مضبوط";
  const className = value === true ? "ops-state on" : value === false ? "ops-state off" : "ops-state warn";
  return <div className="panel-card"><h4>{label}</h4><span className={className}>{state}</span></div>;
}

function DataList({ title, rows }: { title: string; rows: Array<{ id: string; title: string; detail: string; amount: string }> }) {
  return <div className="panel-card"><h4>{title}</h4>{rows.length ? rows.slice(0, 5).map(x => <div className="mini-row" key={x.id}><div><b>{x.title}</b><small>{x.detail}</small></div><strong>{x.amount}</strong></div>) : <p className="muted">لا توجد عناصر معلقة.</p>}</div>;
}
