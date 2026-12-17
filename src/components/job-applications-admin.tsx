"use client";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
type Application={id:string;user_id:string;job_title:string;job_code:string;full_name:string;phone:string;email:string|null;country:string;city:string;work_area:string|null;skills:string|null;experience:string|null;availability:string|null;portfolio_url:string|null;answers:Record<string,string>;status:string;review_reason:string|null;created_at:string};
const labels:Record<string,string>={pending:"جديد",under_review:"قيد المراجعة",accepted:"مقبول",rejected:"مرفوض"};
export function JobApplicationsAdmin({initial}:{initial:Application[]}){
 const [rows,setRows]=useState(initial),[reason,setReason]=useState<Record<string,string>>({}),[busy,setBusy]=useState(""),[error,setError]=useState("");
 async function review(id:string,status:"under_review"|"accepted"|"rejected"){
  setBusy(id);setError("");
  try{const supabase=createSupabaseBrowserClient();const {data,error:e}=await supabase.functions.invoke("mersal-api",{body:{action:"job.review_application",application_id:id,status,reason:reason[id]||""}});if(e)throw e;if(data?.error)throw new Error(data.error);setRows(old=>old.map(x=>x.id===id?{...x,status,review_reason:reason[id]||null}:x));}
  catch(e){setError(e instanceof Error?e.message:"تعذر تحديث الطلب.");}
  finally{setBusy("");}
 }
 return <div className="job-admin-list">{error&&<p className="form-error">{error}</p>}{rows.length===0?<div className="panel-card"><h3>لا توجد طلبات توظيف</h3><p className="muted">ستظهر الطلبات الجديدة هنا عند إرسالها.</p></div>:rows.map(x=><article className="job-admin-card" key={x.id}><div className="job-admin-top"><div><span className="eyebrow">{x.job_title}</span><h3>{x.full_name}</h3><p>{x.phone} {x.email?"• "+x.email:""}</p><small>{x.city}، {x.country}{x.work_area?" • "+x.work_area:""}</small></div><span className={"job-status "+x.status}>{labels[x.status]||x.status}</span></div><div className="job-admin-details"><p><b>المهارات:</b> {x.skills||"—"}</p><p><b>الخبرة:</b> {x.experience||"—"}</p><p><b>التوفر:</b> {x.availability||"—"}</p><p><b>رابط الأعمال:</b> {x.portfolio_url?<a href={x.portfolio_url} target="_blank" rel="noreferrer">فتح الرابط</a>:"—"}</p></div><label className="job-reason-label">ملاحظة المراجعة<input value={reason[x.id]??x.review_reason??""} onChange={e=>setReason(v=>({...v,[x.id]:e.target.value}))} placeholder="سبب أو ملاحظة للمتقدم"/></label><div className="job-admin-actions"><button className="btn btn-secondary" disabled={!!busy} onClick={()=>review(x.id,"under_review")}>قيد المراجعة</button><button className="btn btn-primary" disabled={!!busy} onClick={()=>review(x.id,"accepted")}>قبول</button><button className="btn btn-danger" disabled={!!busy||!(reason[x.id]??x.review_reason??"").trim()} onClick={()=>review(x.id,"rejected")}>رفض مع السبب</button></div></article>)}</div>;
}
