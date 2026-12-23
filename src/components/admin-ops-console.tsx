"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";

type Section="security"|"passwords"|"payments"|"operations"|"deployment";
const nav:[Section,string,string][]=[
 ["security","تدقيق أمان قاعدة البيانات","/admin/ops/security"],
 ["passwords","حماية كلمات المرور","/admin/ops/passwords"],
 ["payments","الدفع الإلكتروني","/admin/ops/payments"],
 ["operations","اختبار الطلبات والتسويات","/admin/ops/operations"],
 ["deployment","النشر والإصدارات","/admin/ops/deployment"]
];
const titles:Record<Section,{title:string;desc:string;icon:string}> = {
 security:{title:"مركز تدقيق أمان قاعدة البيانات",desc:"مراجعة دوال SECURITY DEFINER وصلاحيات تنفيذها ومسارات البحث والحواجز الأمنية.",icon:"◈"},
 passwords:{title:"حماية كلمات المرور",desc:"مراجعة إعداد حماية كلمات المرور المسربة وخطوات اعتمادها في Supabase Auth.",icon:"⌑"},
 payments:{title:"مركز الدفع الإلكتروني",desc:"متابعة جاهزية Jawwal Pay وPalPay وفحص الإعدادات دون تفعيل أي مزود غير معتمد.",icon:"₪"},
 operations:{title:"اختبار الطلبات والتسويات المالية",desc:"فحوصات سلامة الطلبات ودفتر الأستاذ والمحافظ والتسويات.",icon:"↗"},
 deployment:{title:"مركز النشر والإصدارات",desc:"متابعة بناء الإنتاج وروابط Vercel ومستودع GitHub.",icon:"⇧"}
};
function Status({children,kind="warn"}:{children:React.ReactNode;kind?:"ok"|"warn"|"bad"}){return <span className={"status "+kind}>{children}</span>}
export function AdminOpsConsole({section}:{section:Section}){
 const [data,setData]=useState<any>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState("");
 const meta=titles[section];
 const load=useCallback(async()=>{
  setLoading(true);setError("");setNotice("");
  try{
   const supabase=createSupabaseBrowserClient();
   const access=await supabase.functions.invoke("mersal-ops",{body:{action:"access.check"}});
   if(access.error)throw new Error(access.error.message);
   if(access.data?.error)throw new Error(String(access.data.error));
   const action=section==="security"?"security.audit":section==="operations"?"operations.integrity":section==="payments"?"payments.status":null;
   if(action){const result=await supabase.functions.invoke("mersal-ops",{body:{action}});if(result.error)throw new Error(result.error.message);if(result.data?.error)throw new Error(String(result.data.error));setData(result.data?.data??null);}
   else setData({authorized:true});
  }catch(e){setError(e instanceof Error?e.message:"تعذر تحميل الصفحة.");}finally{setLoading(false);}
 },[section]);
 useEffect(()=>{void load();},[load]);
 async function preflight(code:string){
  setBusy(code);setNotice("");setError("");
  try{
   const supabase=createSupabaseBrowserClient();
   const {data:result,error:invokeError}=await supabase.functions.invoke("mersal-api",{body:{action:"admin.preflight_payment_provider",provider_code:code}});
   if(invokeError)throw new Error(invokeError.message);
   if(result?.error)throw new Error(String(result.error));
   setNotice(result?.data?.message||"تم تنفيذ فحص الإعدادات.");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"تعذر فحص المزود.");}finally{setBusy("");}
 }
 return <main className="ops-shell" dir="rtl">
  <header className="ops-head"><Link href="/" className="ops-brand">مِرسال<small>MERSAL CONTROL CENTER</small></Link><Link className="ops-link" href="/">العودة للموقع ↗</Link></header>
  <section className="ops-title"><span className="eyebrow">مركز التحكم التشغيلي والأمني</span><h1>{meta.icon} {meta.title}</h1><p>{meta.desc}</p></section>
  <nav className="ops-nav">{nav.map(([key,label,url])=><Link key={key} href={url} className={section===key?"active":""}>{label}</Link>)}</nav>
  {loading?<div className="ops-panel ops-loading">جارٍ التحقق من صلاحيات الإدارة وتحميل البيانات…</div>:error?<div className="ops-panel"><p className="ops-error">{error}</p><div className="ops-actions"><Link className="ops-button" href="/login">تسجيل الدخول</Link><button className="ops-button" onClick={()=>void load()}>إعادة المحاولة</button></div></div>:<>
   {notice&&<div className="ops-note success">{notice}</div>}
   {section==="security"&&<SecurityView data={data}/>}
   {section==="passwords"&&<PasswordView/>}
   {section==="payments"&&<PaymentsView data={data} busy={busy} onPreflight={preflight}/>}
   {section==="operations"&&<OperationsView data={data}/>}
   {section==="deployment"&&<DeploymentView/>}
  </>}
  <footer>مِرسال — مركز الإدارة العليا · تصميم وتنفيذ: م. فراس محمد سحويل</footer>
 </main>
}
function SecurityView({data}:{data:any}){
 const rows=data?.functions||[];
 return <><section className="ops-grid">
  <div className="ops-stat"><b>{data?.total_security_definer_functions??"—"}</b><span>دوال SECURITY DEFINER</span></div>
  <div className="ops-stat"><b>{data?.authenticated_executable??"—"}</b><span>متاحة للمستخدم المسجل</span></div>
  <div className="ops-stat"><b>{data?.anon_executable??"—"}</b><span>متاحة للزائر غير المسجل</span></div>
  <div className="ops-stat"><b>{data?.manual_review??"—"}</b><span>تحتاج مراجعة يدوية إضافية</span></div>
 </section><section className="ops-panel"><h2>نتيجة تدقيق الدوال</h2><p className="ops-muted">وجود SECURITY DEFINER ليس ثغرة بحد ذاته. نراجع صلاحية التنفيذ والحواجز داخل الدالة. بعض الدوال الإدارية محمية بفحص المدير، وبعض دوال النظام داخلية أو للقراءة المحدودة.</p><div className="ops-table-wrap"><table className="ops-table"><thead><tr><th>الدالة</th><th>تنفيذ authenticated</th><th>تنفيذ anon</th><th>حارس المستخدم</th><th>حارس الإدارة</th><th>التصنيف</th></tr></thead><tbody>{rows.map((r:any)=><tr key={r.name}><td><b>{r.name}</b><div className="ops-muted">{r.arguments||"بدون معاملات"}</div></td><td><Status kind={r.authenticated_can_execute?"warn":"ok"}>{r.authenticated_can_execute?"نعم":"لا"}</Status></td><td><Status kind={r.anon_can_execute?"bad":"ok"}>{r.anon_can_execute?"نعم":"لا"}</Status></td><td>{r.has_auth_uid_guard?"موجود":"غير مباشر / غير مطلوب"}</td><td>{r.has_admin_guard?"موجود":"غير مطلوب"}</td><td><Status kind={r.classification==="manual_review"?"warn":"ok"}>{r.classification==="admin_guarded"?"محمية للمدير":r.classification==="caller_or_delegated_guarded"?"تحقق مستخدم / دالة تابعة":r.classification==="caller_guarded"?"تحقق مستخدم":r.classification==="internal_only"?"داخلية":r.classification==="read_only_public_state"?"قراءة محدودة":"مراجعة إضافية"}</Status></td></tr>)}</tbody></table></div><div className="ops-note" style={{marginTop:16}}>تمت إضافة فحص صريح للمستخدم المسجل إلى دالتي إنشاء الطلب وتحديث حالته. كما أن تحذير Supabase يشير إلى إتاحة دوال SECURITY DEFINER للمستخدمين المسجلين، ولا يثبت وحده وجود استغلال؛ لذلك لا نسحب صلاحيات RPC المستخدمة في التشغيل عشوائياً.</div></section></>
}
function PasswordView(){
 return <><section className="ops-grid"><div className="ops-stat"><b>غير مفعّلة</b><span>حماية كلمات المرور المسربة</span></div><div className="ops-stat"><b>Auth</b><span>إعدادات المصادقة</span></div><div className="ops-stat"><b>HIBP</b><span>قاعدة كلمات المرور المكشوفة</span></div><div className="ops-stat"><b>OTP</b><span>لم يتم تغييره حسب الطلب</span></div></section><section className="ops-panel"><h2>حماية كلمات المرور المسربة</h2><div className="ops-note danger">أظهر فحص Supabase أن ميزة Leaked Password Protection غير مفعّلة. لم أغيّر إعدادات OTP أو مزود الرسائل.</div><p className="ops-muted">هذه الميزة تُرفض بها كلمات المرور التي ظهرت في تسريبات معروفة. إعدادها يتم من Supabase Auth وليس عبر SQL، ولا تتوفر ضمن اتصال الإدارة الحالي صلاحية مباشرة لتغيير إعداد Auth؛ لذلك لن أزعم تفعيلها دون تأكيد من المنصة.</p><div className="ops-actions"><a className="ops-button" href="https://supabase.com/dashboard/project/bihcnvhqqtpymhfshdzr/auth/providers?provider=Email" target="_blank" rel="noreferrer">فتح إعدادات Supabase Auth ↗</a><a className="ops-link" href="https://supabase.com/docs/guides/auth/password-security" target="_blank" rel="noreferrer">شرح الحماية الرسمية</a></div><p className="ops-muted">المسار الحالي: Authentication ← Sign In / Providers ← Email ← فعّل Prevent use of leaked passwords ثم احفظ وأعد تشغيل Security Advisor. هذه الميزة متاحة في خطط Supabase Pro وما فوق؛ إذا كان المشروع على Free فلن يظهر خيار التفعيل، ويمكن تقوية الحد الأدنى لطول كلمة المرور ومتطلبات الأحرف كبديل. لا يتطلب ذلك تغيير إعدادات OTP.</p></section></>
}
function PaymentsView({data,busy,onPreflight}:{data:any;busy:string;onPreflight:(code:string)=>void}){
 const providers=data||[];
 const known=[{provider_code:"jawwal_pay",display_name:"Jawwal Pay"},{provider_code:"palpay",display_name:"PalPay"}];
 const rows=known.map(k=>providers.find((p:any)=>p.provider_code===k.provider_code)||k);
 const [provider,setProvider]=useState("jawwal_pay");
 const selected=rows.find((p:any)=>p.provider_code===provider)||rows[0];
 const [endpoint,setEndpoint]=useState(selected?.endpoint_url||"");
 const [merchant,setMerchant]=useState(selected?.merchant_id||"");
 const [publicKey,setPublicKey]=useState(selected?.public_key||"");
 const [secret,setSecret]=useState("");
 const [mode,setMode]=useState(selected?.mode||"sandbox");
 const [saving,setSaving]=useState(false);
 const [notice,setNotice]=useState("");
 const [formError,setFormError]=useState("");
 function choose(code:string){
  setProvider(code);const row=rows.find((p:any)=>p.provider_code===code);
  setEndpoint(row?.endpoint_url||"");setMerchant(row?.merchant_id||"");setPublicKey(row?.public_key||"");setSecret("");setMode(row?.mode||"sandbox");setNotice("");setFormError("");
 }
 async function save(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setSaving(true);setNotice("");setFormError("");
  try{
   if(!endpoint.startsWith("https://"))throw new Error("يجب إدخال عنوان API الرسمي الذي يقدمه مزود الخدمة ويبدأ بـ https://");
   if(!merchant.trim()||!publicKey.trim()||!secret.trim())throw new Error("أدخل معرّف التاجر والمفتاح العام والسر الرسمي من المزود.");
   const supabase=createSupabaseBrowserClient();
   const {data:result,error}=await supabase.functions.invoke("mersal-api",{body:{action:"admin.save_payment_provider",provider_code:provider,endpoint_url:endpoint.trim(),merchant_id:merchant.trim(),public_key:publicKey.trim(),api_secret:secret,mode}});
   if(error)throw new Error(error.message);
   if(result?.error)throw new Error(String(result.error));
   setSecret("");setNotice("تم حفظ الإعدادات. السر لا يُعرض مرة أخرى، ويظل المزود متوقفاً حتى اعتماد موائم API واختبار الاتصال الرسمي.");
  }catch(e){setFormError(e instanceof Error?e.message:"تعذر حفظ إعدادات المزود.");}
  finally{setSaving(false);}
 }
 return <><section className="ops-grid"><div className="ops-stat"><b>{rows.filter((p:any)=>p.enabled).length}</b><span>مزود مفعل</span></div><div className="ops-stat"><b>{rows.filter((p:any)=>p.adapter_status==="ready").length}</b><span>موائم معتمد</span></div><div className="ops-stat"><b>{rows.filter((p:any)=>p.secret_configured).length}</b><span>أسرار مخزنة</span></div><div className="ops-stat"><b>{rows.length}</b><span>مزود ضمن الخطة</span></div></section>
 <section className="ops-panel"><h2>حالة مزودي الدفع</h2><div className="ops-table-wrap"><table className="ops-table"><thead><tr><th>المزود</th><th>البيئة</th><th>بيانات التاجر</th><th>السر</th><th>حالة الموائم</th><th>التشغيل</th><th>الفحص</th></tr></thead><tbody>{rows.map((p:any)=><tr key={p.provider_code}><td><b>{p.display_name}</b></td><td>{p.mode||"—"}</td><td>{p.endpoint_configured&&p.merchant_configured?"موجودة":"تحتاج إعداداً"}</td><td><Status kind={p.secret_configured?"ok":"warn"}>{p.secret_configured?"موجود":"غير موجود"}</Status></td><td><Status kind={p.adapter_status==="ready"?"ok":"warn"}>{p.adapter_status||"بانتظار الموائم الرسمي"}</Status></td><td><Status kind={p.enabled?"ok":"warn"}>{p.enabled?"مفعل":"متوقف"}</Status></td><td><button className="ops-button" disabled={!!busy} onClick={()=>onPreflight(p.provider_code)}>{busy===p.provider_code?"جارٍ الفحص…":"فحص الإعداد"}</button></td></tr>)}</tbody></table></div></section>
 <section className="ops-panel"><h2>إعداد حساب مزود الدفع</h2><p className="ops-muted">أدخل بيانات الاعتماد الرسمية فقط بعد استلامها من المزود. تُرسل المفاتيح إلى الخادم وتُشفّر قبل التخزين؛ لا تظهر قيمة السر بعد الحفظ.</p>
 <form onSubmit={save} className="ops-form">
  <label>مزود الخدمة<select value={provider} onChange={e=>choose(e.target.value)}><option value="jawwal_pay">Jawwal Pay</option><option value="palpay">PalPay</option></select></label>
  <label>بيئة التشغيل<select value={mode} onChange={e=>setMode(e.target.value)}><option value="sandbox">Sandbox / اختبار</option><option value="production">Production / إنتاج</option></select></label>
  <label className="span-all">عنوان API الرسمي<input required type="url" value={endpoint} onChange={e=>setEndpoint(e.target.value)} placeholder="https://..." dir="ltr"/></label>
  <label>معرّف التاجر<input required value={merchant} onChange={e=>setMerchant(e.target.value)} autoComplete="off"/></label>
  <label>المفتاح العام<input required value={publicKey} onChange={e=>setPublicKey(e.target.value)} autoComplete="off" dir="ltr"/></label>
  <label className="span-all">المفتاح السري الرسمي<input required type="password" value={secret} onChange={e=>setSecret(e.target.value)} autoComplete="new-password" dir="ltr" placeholder="لن يُعرض بعد الحفظ"/></label>
  {formError&&<p className="form-error span-all">{formError}</p>}{notice&&<p className="form-success span-all">{notice}</p>}
  <div className="ops-actions span-all"><button className="ops-button" disabled={saving}>{saving?"جارٍ الحفظ والتشفير…":"حفظ بيانات المزود مشفّرة"}</button></div>
 </form>
 <div className="ops-note danger" style={{marginTop:16}}>حفظ المفاتيح لا يعني أن الدفع أصبح جاهزاً. يلزم موائم API معتمد، وتوقيع Webhook موثوق، واختبار Sandbox ثم موافقة المزود على الإنتاج. لا تُفعّل الدفع قبل اجتياز هذه المراحل.</div>
 </section></>
}
function OperationsView({data}:{data:any}){
 const orders=data?.orders||{};
 const providers=data?.payment_providers||[];
 return <><section className="ops-grid"><div className="ops-stat"><b>{orders.total??0}</b><span>إجمالي الطلبات</span></div><div className="ops-stat"><b>{orders.delivered_unsettled??0}</b><span>طلبات مسلّمة غير مسوّاة</span></div><div className="ops-stat"><b>{data?.unbalanced_journal_entries??0}</b><span>قيود غير متوازنة</span></div><div className="ops-stat"><b>{data?.journal_entries??0}</b><span>قيود دفتر الأستاذ</span></div></section><section className="ops-panel"><h2>فحص سلامة التشغيل والمحاسبة</h2><div className="ops-grid"><div className="ops-stat"><b>{data?.businesses??0}</b><span>منشآت معتمدة</span></div><div className="ops-stat"><b>{data?.captains??0}</b><span>كباتن معتمدون</span></div><div className="ops-stat"><b>{data?.products??0}</b><span>منتجات</span></div><div className="ops-stat"><b>{data?.wallet_transactions??0}</b><span>حركات محافظ</span></div></div><div className="ops-note" style={{marginTop:16}}>هذه نتائج فحص سلامة حقيقية للبيانات الحالية وليست طلبات تجريبية. لا توجد حالياً طلبات أو منشآت أو كباتن أو منتجات في جداول التشغيل، لذلك لا يمكن إثبات دورة طلب حقيقية أو تسوية فعلية دون إنشاء بيانات اختبار معتمدة. لم أضف طلبات وهمية أو قيوداً مالية تجريبية.</div><h3>قائمة اختبارات دورة الطلب المطلوبة</h3><ul className="ops-muted"><li>إنشاء طلب من مواطن حقيقي والتحقق من مفتاح منع التكرار.</li><li>قبول المنشأة ورفضها مع حفظ سبب الرفض.</li><li>تعيين كابتن معتمد وتسجيل الاستلام والتسليم.</li><li>التحقق من توزيع حصة المنشأة والكابتن والمنصة.</li><li>مطابقة قيود اليومية ومنع التسوية المكررة.</li><li>اختبار الإلغاء والاسترداد وفشل الدفع.</li></ul></section></>
}
function DeploymentView(){
 return <><section className="ops-grid"><div className="ops-stat"><b>GitHub</b><span>المستودع المصدر</span></div><div className="ops-stat"><b>Vercel</b><span>بيئة الإنتاج</span></div><div className="ops-stat"><b>Next.js</b><span>إطار الواجهة</span></div><div className="ops-stat"><b>Supabase</b><span>قاعدة البيانات</span></div></section><section className="ops-panel"><h2>النشر والإصدارات</h2><div className="ops-note danger">آخر سجل نشر تمت مراجعته فشل لأن مشروع Next.js لم يكن يحتوي على Root Layout. تمت إضافة أساس التطبيق وملفات الإعداد والـ Root Layout لإصلاح سبب الفشل، ويجب اعتماد حالة البناء الجديدة قبل اعتبار الإنتاج جاهزاً.</div><div className="ops-actions"><a className="ops-button" href="https://github.com/FS-CodeLab/MERSAL-Production-Ready-Platform" target="_blank" rel="noreferrer">فتح مستودع GitHub ↗</a><a className="ops-button" href="https://vercel.com/fras57112-5935s-projects/mersal-production-ready-platform" target="_blank" rel="noreferrer">فتح مشروع Vercel ↗</a><a className="ops-link" href="https://supabase.com/dashboard/project/bihcnvhqqtpymhfshdzr" target="_blank" rel="noreferrer">قاعدة Supabase ↗</a></div><p className="ops-muted">لا تعتبر أي نسخة منشورة حتى يظهر READY في Vercel ويتم فتح رابط الإنتاج واختبار صفحات البوابات.</p></section></>
}
