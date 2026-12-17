import { callMersalApi } from "@/lib/api";
import { CircleAlert } from "lucide-react";
const configs:Record<string,{title:string;description:string;rows:string[]}>={
 orders:{title:"إدارة الطلبات",description:"الطلبات المرتبطة بحسابك وصلاحياتك.",rows:["رقم الطلب","الحالة","الإجمالي","تاريخ الإنشاء"]},
 products:{title:"المنتجات والمخزون",description:"إدارة كتالوج المنشأة والمنتجات النشطة.",rows:["اسم المنتج","التصنيف","السعر","الحالة"]},
 wallet:{title:"المحفظة والحركات",description:"عرض الرصيد والحركات المسجلة في محفظتك.",rows:["الوصف","نوع الحركة","المبلغ","التاريخ"]},
 discover:{title:"اكتشف المتاجر",description:"المنشآت والمنتجات المتاحة للطلب.",rows:["المنتج","المنشأة","التصنيف","السعر"]},
 addresses:{title:"عناويني",description:"إدارة عناوين التوصيل المحفوظة." ,rows:[]},
 business:{title:"إدارة المنشأة",description:"بيانات نشاطك ومنتجاتك وطلباتك.",rows:[]},
 captain:{title:"مهام التوصيل",description:"طلبات التوصيل المسندة إلى حسابك.",rows:[]},
 subscriptions:{title:"الاشتراكات",description:"إدارة باقة المنشأة وحالة الاشتراك.",rows:[]},
 users:{title:"المستخدمون",description:"إدارة الحسابات والأدوار وفق صلاحيات الإدارة.",rows:[]},
 businesses:{title:"المنشآت والكباتن",description:"مراجعة حسابات مقدمي الخدمات وطلبات الانضمام.",rows:[]},
 accounting:{title:"المحاسبة والتسويات",description:"وحدة المحاسبة المزدوجة والتسويات المالية.",rows:[]},
 payments:{title:"مزودو الدفع",description:"إعدادات الدفع وعمليات المزودين وسجلات المطابقة.",rows:[]},
 coupons:{title:"الكوبونات والعروض",description:"إدارة رموز الخصم وقواعد استخدامها.",rows:[]},
 support:{title:"الدعم الفني",description:"متابعة طلبات الدعم وملاحظات المستخدمين.",rows:[]},
 security:{title:"الصلاحيات وسجل التدقيق",description:"مراجعة أدوار المستخدمين والأحداث الحساسة.",rows:[]},
 settings:{title:"إعدادات المنصة",description:"إعدادات التشغيل العامة والمناطق والتسعير.",rows:[]}
};
export async function ModulePage({module}:{module:string}) {
 const c=configs[module]||{title:"الخدمة",description:"",rows:[]};
 let result:Record<string,unknown>={};
 try { result=await callMersalApi({action:"dashboard"}); }
 catch(e){return <div className="notice notice-error"><CircleAlert/><div><b>تعذر تحميل بيانات الخدمة</b><p>{e instanceof Error?e.message:"حدث خطأ."}</p></div></div>}
 const listKey=module==="orders"?"orders":module==="products"||module==="discover"?"products":module==="wallet"?"transactions":module==="users"?"stats":module==="businesses"?"applications":module==="accounting"?"wallet":"";
 const rows=listKey?(result[listKey] as Record<string,unknown>[]|undefined)||[]:[];
 return <div className="dashboard-stack"><div className="page-intro"><span className="eyebrow">خدمات مِرسال</span><h2>{c.title}</h2><p>{c.description}</p></div>
 {rows.length>0?<div className="table-wrap"><table><thead><tr>{c.rows.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={String(r.id||i)}><td>{String(r.name||r.description||r.id||"—")}</td><td>{String(r.status||r.category||r.kind||"—")}</td><td>{String(r.total??r.price??r.amount??"—")}</td><td>{String(r.created_at||r.active||"—")}</td></tr>)}</tbody></table></div>:<div className="panel-card"><h3>الوحدة ضمن هيكل مِرسال الجديد</h3><p className="muted">سيتم تفعيل عمليات هذه الوحدة بعد مطابقة مخطط قاعدة البيانات الحالي واعتماد مسارات الكتابة الآمنة. لم يتم عرض بيانات تجريبية أو تنفيذ تغييرات على حسابك.</p></div>}
 </div>;
}
