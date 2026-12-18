import Link from "next/link";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {getSessionContext} from "@/lib/auth";
export default async function CustomerApplicationsPage(){
 const session=await getSessionContext();
 const supabase=await createSupabaseServerClient();
 const {data:applications,error}=await supabase.from("professional_applications")
  .select("id,application_type,full_name,phone,business_name,vehicle_type,city,work_zone,address,status,review_reason,created_at,reviewed_at")
  .eq("user_id",session!.userId).order("created_at",{ascending:false});
 const statusLabel=(status:string)=>status==="pending"?"قيد المراجعة":status==="approved"?"تمت الموافقة":status==="rejected"?"مرفوض":"غير معروف";
 return <div className="dashboard-stack" dir="rtl">
  <div className="page-intro"><span className="eyebrow">حساب المواطن</span><h2>طلبات الانضمام المهنية</h2><p>تابع طلبات انضمامك ككابتن أو منشأة، واطّلع على قرار الإدارة وسبب الرفض إن وجد.</p></div>
  {error?<div className="panel-card"><p className="form-error">تعذر تحميل طلباتك حاليًا. حاول تحديث الصفحة.</p></div>:applications?.length?applications.map(app=><article className="panel-card application-status-card" key={app.id}>
   <div className="application-status-head"><div><span className="eyebrow">{app.application_type==="captain"?"طلب كابتن توصيل":"طلب منشأة تجارية"}</span><h3>{app.business_name||app.full_name}</h3><small>{new Date(app.created_at).toLocaleString("ar-PS",{dateStyle:"medium",timeStyle:"short"})}</small></div><span className={"application-status-pill "+app.status}>{statusLabel(app.status)}</span></div>
   <div className="application-status-details"><span>المحافظة: {app.city||"—"}</span><span>المنطقة: {app.work_zone||"—"}</span><span>العنوان: {app.address||"—"}</span><span>رقم الطلب: {app.id.slice(0,8).toUpperCase()}</span></div>
   {app.review_reason&&<p className="form-error">ملاحظة الإدارة: {app.review_reason}</p>}
   {app.status==="approved"&&<div className="form-success">تم اعتماد طلبك. <Link href={app.application_type==="captain"?"/portal/captain":"/portal/business"}>افتح بوابة التشغيل المخصصة لحسابك</Link>.</div>}
  </article>):<div className="panel-card"><h3>لا توجد طلبات انضمام بعد</h3><p className="muted">إذا كنت ترغب بالانضمام إلى شبكة مِرسال، أرسل طلبك ككابتن أو منشأة.</p><Link className="btn btn-primary" href="/apply">إنشاء طلب انضمام</Link></div>}
 </div>;
}
