"use client";
import Link from "next/link";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type JobCode="captain"|"marketer"|"content_creator"|"support_agent"|"field_coordinator";
const jobs:{code:JobCode;title:string;summary:string;requirements:string[]}[]=[
 {code:"captain",title:"كابتن توصيل",summary:"انضم إلى فريق التوصيل واستقبل مهامك عبر بوابة الكابتن.",requirements:["امتلاك دراجة نارية أو كهربائية أو وسيلة توصيل مناسبة","هاتف ذكي واتصال بالإنترنت","الالتزام بالسلامة ومواعيد العمل","الاستعداد للتحقق من الهوية والوثائق"]},
 {code:"marketer",title:"مسوّق ميداني ورقمي",summary:"خطط للحملات وساعد في توسيع شبكة المتاجر والعملاء.",requirements:["مهارات تواصل وتسويق","القدرة على إعداد أفكار وحملات ترويجية","معرفة باستخدام منصات التواصل ميزة إضافية"]},
 {code:"content_creator",title:"مقدّم/ة محتوى",summary:"إنتاج وتقديم محتوى مرئي يعرّف بخدمات مِرسال وعروضها.",requirements:["الارتياح أمام الكاميرا والتواصل الواضح","أفكار إبداعية وقدرة على تقديم فيديوهات قصيرة","إرفاق نماذج أعمال إن توفرت"]},
 {code:"support_agent",title:"موظف دعم العملاء",summary:"مساعدة العملاء ومتابعة الاستفسارات والبلاغات.",requirements:["أسلوب تواصل مهني ولبق","القدرة على استخدام الهاتف والحاسوب","الدقة في تسجيل ومتابعة الطلبات"]},
 {code:"field_coordinator",title:"منسق ميداني",summary:"متابعة العمليات والتواصل مع الكباتن والمنشآت ميدانياً.",requirements:["مهارات تنظيم ومتابعة","التواصل والعمل ضمن فريق","معرفة بالمناطق المحلية ميزة إضافية"]}
];
const steps=["الوظيفة","المتطلبات","بياناتك الشخصية","موقعك","حول الوظيفة"];
export function CareersApplication(){
 const [step,setStep]=useState(0),[job,setJob]=useState<JobCode>("captain"),[confirmed,setConfirmed]=useState(false);
 const [values,setValues]=useState({full_name:"",phone:"",email:"",country:"فلسطين",city:"",work_area:"",address:"",skills:"",experience:"",availability:"",portfolio_url:"",transport:"",camera:"",marketing:""});
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[submitted,setSubmitted]=useState<{id:string;job_title:string;status:string}|null>(null);
 const update=(key:keyof typeof values,value:string)=>setValues(v=>({...v,[key]:value}));
 async function submit(){
  setBusy(true);setError("");
  try{
   const supabase=createSupabaseBrowserClient();
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){setError("سجّل الدخول أو أنشئ حساب مواطن أولاً، ثم ارجع لإكمال طلب التوظيف.");return;}
   const {data,error:invokeError}=await supabase.functions.invoke("mersal-api",{body:{action:"job.submit_application",payload:{job_code:job,...values,requirements_confirmed:confirmed,answers:{transport:values.transport,camera:values.camera,marketing:values.marketing}}}});
   if(invokeError)throw new Error(invokeError.message);
   if(data?.error)throw new Error(String(data.error));
   setSubmitted(data.data);
  }catch(e){setError(e instanceof Error?e.message:"تعذر إرسال الطلب.");}
  finally{setBusy(false);}
 }
 const selected=jobs.find(x=>x.code===job)!;
 if(submitted)return <section className="career-success"><span className="career-success-mark">✓</span><span className="eyebrow">تم استلام طلبك</span><h2>طلبك وصل إلى فريق مِرسال</h2><p>تم تسجيل طلبك لوظيفة <b>{submitted.job_title}</b>. يمكنك الاحتفاظ برقم الطلب للمتابعة.</p><code>{submitted.id}</code><Link className="btn btn-primary" href="/login">العودة إلى حسابك</Link></section>;
 return <div className="career-layout">
  <aside className="career-aside"><span className="eyebrow">انضم إلى فريقنا</span><h1>فرصتك تبدأ مع مِرسال</h1><p>قدّم طلبك من جوالك عبر خمس خطوات واضحة. سيصل الطلب إلى فريق التوظيف للمراجعة، ولا يعني الإرسال قبولاً تلقائياً.</p><div className="career-benefit"> <b>5 خطوات سهلة</b><span>بياناتك، موقعك، ومعلومات الوظيفة في نموذج واحد.</span></div><div className="career-benefit"><b>متابعة واضحة</b><span>يتم حفظ حالة الطلب وملاحظات المراجعة في حسابك.</span></div><Link href="/login" className="career-login-link">لديك حساب؟ تسجيل الدخول</Link></aside>
  <section className="career-card">
   <div className="career-steps">{steps.map((label,i)=><div className={i===step?"career-step active":i<step?"career-step done":"career-step"} key={label}><span>{i<step?"✓":i+1}</span><small>{label}</small></div>)}</div>
   <div className="career-progress"><span style={{width:((step+1)/5*100)+"%"}}/></div>
   <div className="career-step-heading"><span>خطوة {step+1} من 5</span><h2>{["اختر الوظيفة","المتطلبات والشروط","بياناتك الشخصية","موقعك","حول الوظيفة"][step]}</h2><p>{["اختر الوظيفة التي تناسب خبراتك واهتماماتك.","راجع متطلبات الدور وأخبرنا عن مهاراتك.","معلومات التواصل الأساسية.","حدد مكان إقامتك والعمل المناسب.","أكمل بعض التفاصيل التي تساعدنا على تقييم طلبك."][step]}</p></div>
   {step===0&&<div className="career-job-grid">{jobs.map(x=><button type="button" key={x.code} onClick={()=>setJob(x.code)} className={job===x.code?"career-job selected":"career-job"}><span className="career-job-check">{job===x.code?"✓":"＋"}</span><b>{x.title}</b><p>{x.summary}</p><small>{x.requirements.length} متطلبات أساسية</small></button>)}</div>}
   {step===1&&<div className="career-fields"><div className="career-requirements"><h3>متطلبات {selected.title}</h3>{selected.requirements.map(r=><p key={r}>• {r}</p>)}</div><label>المهارات والخبرات ذات الصلة<textarea value={values.skills} onChange={e=>update("skills",e.target.value)} rows={3} placeholder="اكتب المهارات التي تمتلكها..."/></label><label>خبراتك السابقة<textarea value={values.experience} onChange={e=>update("experience",e.target.value)} rows={3} placeholder="اذكر خبراتك أو اكتب لا يوجد."/></label><label className="career-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> أؤكد أنني قرأت متطلبات الوظيفة وأوافق على مراجعة بياناتي لغرض التوظيف.</label></div>}
   {step===2&&<div className="career-fields two"><label>الاسم الكامل *<input value={values.full_name} onChange={e=>update("full_name",e.target.value)} required/></label><label>رقم الجوال *<input value={values.phone} onChange={e=>update("phone",e.target.value)} required inputMode="tel"/></label><label>البريد الإلكتروني<input value={values.email} onChange={e=>update("email",e.target.value)} type="email"/></label></div>}
   {step===3&&<div className="career-fields two"><label>الدولة *<input value={values.country} onChange={e=>update("country",e.target.value)} required/></label><label>المدينة *<input value={values.city} onChange={e=>update("city",e.target.value)} required placeholder="مثال: غزة"/></label><label>المنطقة أو الحي<input value={values.work_area} onChange={e=>update("work_area",e.target.value)}/></label><label>العنوان التفصيلي<input value={values.address} onChange={e=>update("address",e.target.value)}/></label></div>}
   {step===4&&<div className="career-fields"><label>متى يمكنك العمل؟<select value={values.availability} onChange={e=>update("availability",e.target.value)}><option value="">اختر التوفر</option><option>دوام كامل</option><option>دوام جزئي</option><option>مرن حسب المهام</option><option>مسائي</option></select></label>{job==="captain"&&<label>نوع وسيلة التوصيل<input value={values.transport} onChange={e=>update("transport",e.target.value)} placeholder="دراجة نارية / كهربائية / أخرى"/></label>}{job==="content_creator"&&<label>خبرتك أمام الكاميرا<textarea rows={2} value={values.camera} onChange={e=>update("camera",e.target.value)} placeholder="حدثنا عن تجربتك..."/></label>}{job==="marketer"&&<label>خبرتك في التسويق والإعلانات<textarea rows={2} value={values.marketing} onChange={e=>update("marketing",e.target.value)} placeholder="ما الحملات أو المنصات التي عملت عليها؟"/></label>}<label>رابط نماذج أعمال أو حساب مهني (اختياري)<input type="url" value={values.portfolio_url} onChange={e=>update("portfolio_url",e.target.value)} placeholder="https://..."/></label><p className="career-privacy-note">بإرسال الطلب، توافق على استخدام بياناتك لمراجعة طلب التوظيف والتواصل معك بشأنه.</p></div>}
   {error&&<p className="form-error career-error" role="alert">{error}{error.includes("سجّل الدخول")&&<Link href="/login"> فتح صفحة الدخول</Link>}</p>}
   <div className="career-actions">{step>0&&<button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>setStep(s=>s-1)}>السابق</button>}{step<4?<button type="button" className="btn btn-primary" onClick={()=>{setError("");if(step===1&&!confirmed){setError("يرجى تأكيد قراءة متطلبات الوظيفة.");return;}if(step===2&&(!values.full_name.trim()||values.phone.trim().length<6)){setError("أدخل الاسم الكامل ورقم جوال صحيح.");return;}if(step===3&&(!values.country.trim()||!values.city.trim())){setError("أدخل الدولة والمدينة.");return;}setStep(s=>s+1);}}>الخطوة التالية ←</button>:<button type="button" className="btn btn-primary" disabled={busy||!values.availability} onClick={submit}>{busy?"جارٍ إرسال الطلب...":"إرسال طلب التوظيف"}</button>}</div>
  </section>
 </div>;
}
