"use client";
import { FormEvent,useEffect,useMemo,useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { ProductForm } from "@/components/portal-actions";
type Order={id:string;order_number:string|null;status:string;total:number;merchant_due:number|null;items_total:number;payment_status?:string|null;created_at:string;delivery_address:string|null;notes:string|null;order_items?:Array<{id:string;product_name_snapshot:string;quantity:number;merchant_line_total:number;line_total:number}>};
type Hour={day_of_week:number;opens_at:string|null;closes_at:string|null;is_closed:boolean;delivery_enabled:boolean;pickup_enabled:boolean};
type Staff={id:string;full_name:string;phone:string;staff_role:string;shift_start:string|null;shift_end:string|null;work_days:number[];active:boolean};
type Conversation={id:string;customer_id:string;customer_name:string;order_id:string|null;subject:string|null;status:string;last_message_at:string};
type Message={id:string;conversation_id:string;sender_id:string;sender_role:string;message:string;created_at:string;read_at:string|null};
const days=["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const statusNames:Record<string,string>={pending:"طلب جديد",placed:"طلب جديد",assigned:"تم تعيين كابتن",accepted:"تم القبول",preparing:"قيد التجهيز",ready:"جاهز للاستلام",rejected:"مرفوض",picked_up:"تم الاستلام",on_the_way:"في الطريق",delivered:"تم التسليم",cancelled:"ملغي"};
async function act(payload:Record<string,unknown>){const supabase=createSupabaseBrowserClient();const {data,error}=await supabase.functions.invoke("mersal-api",{body:payload});if(error)throw new Error(error.message);if(data?.error)throw new Error(String(data.error));return data?.data;}
function beep(){if(typeof AudioContext==="undefined")return;const ctx=new AudioContext();const osc=ctx.createOscillator();const gain=ctx.createGain();osc.type="sine";osc.frequency.value=880;gain.gain.setValueAtTime(.001,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.12,ctx.currentTime+.02);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.28);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.3);osc.onended=()=>ctx.close();}
const money=(n:number)=>new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(Number(n||0));
export function BusinessWorkspace({businessId,businessName,initialOrders,products,initialHours,initialStaff,analytics,initialConversations,initialMessages}:{businessId:string;businessName:string;initialOrders:Order[];products:Array<{id:string;name:string;price:number;active:boolean;category:string|null}>;initialHours:Hour[];initialStaff:Staff[];analytics:{today_orders:number;today_revenue:number;average_order:number;orders_30_days:number};initialConversations:Conversation[];initialMessages:Message[]}){
 const router=useRouter();
 const [orders,setOrders]=useState(initialOrders),[hours,setHours]=useState<Hour[]>(Array.from({length:7},(_,day)=>initialHours.find(x=>x.day_of_week===day)||{day_of_week:day,opens_at:"09:00",closes_at:"17:00",is_closed:true,delivery_enabled:true,pickup_enabled:false}));
 const [staff,setStaff]=useState(initialStaff),[conversations]=useState(initialConversations),[messages,setMessages]=useState(initialMessages);
 const [sound,setSound]=useState(false),[live,setLive]=useState(false),[toast,setToast]=useState(""),[busy,setBusy]=useState(""),[error,setError]=useState("");
 const [activeConversation,setActiveConversation]=useState(initialConversations[0]?.id||""),[messageText,setMessageText]=useState("");
 const [staffDays,setStaffDays]=useState<number[]>([0,1,2,3,4,5,6]);
 const [staffForm,setStaffForm]=useState({full_name:"",phone:"",staff_role:"operator",shift_start:"09:00",shift_end:"17:00"});
 const activeMessages=useMemo(()=>messages.filter(x=>x.conversation_id===activeConversation).slice().reverse(),[messages,activeConversation]);
 useEffect(()=>{
  const supabase=createSupabaseBrowserClient();
  const channel=supabase.channel("mersal-business-orders-"+businessId).on("postgres_changes",{event:"*",schema:"public",table:"orders",filter:"business_id=eq."+businessId},payload=>{
   const incoming=payload.new as Order;
   if(payload.eventType==="INSERT"){
    setOrders(old=>[incoming,...old.filter(x=>x.id!==incoming.id)]);
    setToast("وصل طلب جديد إلى "+businessName);
    if(sound)beep();
   }else{
    setOrders(old=>old.map(x=>x.id===incoming.id?{...x,...incoming}:x));
    setToast("تم تحديث حالة أحد الطلبات.");
   }
  }).subscribe(status=>setLive(status==="SUBSCRIBED"));
  return()=>{supabase.removeChannel(channel);};
 },[businessId,businessName,sound]);
 async function changeOrder(order:Order,status:"accepted"|"rejected"|"preparing"|"ready"){
  setBusy(order.id);setError("");
  try{await act({action:"professional.update_order_status",order_id:order.id,status,note:status==="rejected"?"رفض من لوحة المنشأة":null});setOrders(old=>old.map(x=>x.id===order.id?{...x,status}:x));router.refresh();}
  catch(e){setError(e instanceof Error?e.message:"تعذر تحديث الطلب.");}
  finally{setBusy("");}
 }
 async function saveHours(){
  setBusy("hours");setError("");
  try{const result=await act({action:"business.save_hours",hours});setHours(result as Hour[]);setToast("تم حفظ ساعات العمل وخيارات الخدمة.");}
  catch(e){setError(e instanceof Error?e.message:"تعذر حفظ ساعات العمل.");}
  finally{setBusy("");}
 }
 async function addStaff(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy("staff");setError("");
  try{const result=await act({action:"business.save_staff",...staffForm,work_days:staffDays});setStaff(old=>[result as Staff,...old]);setStaffForm({full_name:"",phone:"",staff_role:"operator",shift_start:"09:00",shift_end:"17:00"});setToast("تمت إضافة الموظف.");}
  catch(e){setError(e instanceof Error?e.message:"تعذر حفظ الموظف.");}
  finally{setBusy("");}
 }
 async function toggleStaff(item:Staff){
  setBusy(item.id);setError("");
  try{await act({action:"business.set_staff_status",id:item.id,active:!item.active});setStaff(old=>old.map(x=>x.id===item.id?{...x,active:!x.active}:x));}
  catch(e){setError(e instanceof Error?e.message:"تعذر تحديث الموظف.");}
  finally{setBusy("");}
 }
 async function sendMessage(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!activeConversation||!messageText.trim())return;setBusy("message");setError("");
  try{const result=await act({action:"business.send_message",conversation_id:activeConversation,message:messageText});setMessages(old=>[...old,result as Message]);setMessageText("");}
  catch(e){setError(e instanceof Error?e.message:"تعذر إرسال الرسالة.");}
  finally{setBusy("");}
 }
 const updateHour=(day:number,key:keyof Hour,value:unknown)=>setHours(old=>old.map(x=>x.day_of_week===day?{...x,[key]:value}:x));
 return <div className="dashboard-stack business-workspace">
  <div className="welcome-panel"><div><span className="eyebrow">بوابة المنشآت • مِرسال</span><h2>{businessName||"إدارة منشأتك"}</h2><p>الطلبات والمنتجات والموظفون وساعات العمل من لوحة واحدة.</p></div><div className="business-live"><span className={live?"live-dot":"live-dot off"}/>{live?"متصل بالطلبات اللحظية":"جاري الاتصال بالتحديثات"}</div></div>
  {toast&&<div className="business-toast" role="status">{toast}<button onClick={()=>setToast("")}>إغلاق</button></div>}
  {error&&<p className="form-error" role="alert">{error}</p>}
  <div className="business-metrics"><div className="metric-card"><span className="metric-label">إيرادات المنشأة اليوم</span><strong>{money(analytics.today_revenue)}</strong></div><div className="metric-card"><span className="metric-label">طلبات اليوم</span><strong>{analytics.today_orders}</strong></div><div className="metric-card"><span className="metric-label">متوسط قيمة الطلب اليوم</span><strong>{money(analytics.average_order)}</strong></div><div className="metric-card"><span className="metric-label">طلبات آخر 30 يوماً</span><strong>{analytics.orders_30_days}</strong></div></div>
  <section className="panel-card business-order-panel"><div className="business-section-title"><div><h3>الطلبات الواردة</h3><p className="muted">تظهر الطلبات الجديدة فور وصولها عند اتصال التحديثات اللحظية.</p></div><button className={sound?"btn btn-primary":"btn btn-secondary"} onClick={()=>{setSound(x=>!x);if(!sound)beep();}}>{sound?"إيقاف التنبيه الصوتي":"تفعيل التنبيه الصوتي"}</button></div>
   {orders.length===0?<p className="muted">لا توجد طلبات حالياً.</p>:<div className="business-order-list">{orders.slice(0,20).map(o=><article className="business-order" key={o.id}><div><b>طلب {o.order_number||o.id.slice(0,8)}</b><span className="state-pill">{statusNames[o.status]||o.status}</span><small>{new Date(o.created_at).toLocaleString("ar-PS")}</small><small>{o.delivery_address||"لا يوجد عنوان توصيل"}</small>{(o.order_items||[]).map(item=><small key={item.id}>• {item.product_name_snapshot} × {item.quantity}</small>)}{o.notes&&<small>ملاحظة: {o.notes}</small>}</div><div className="business-order-total"><strong>{money(Number(o.merchant_due??o.items_total??o.total))}</strong>{o.status==="pending"&&<div className="business-order-actions"><button className="btn btn-primary" disabled={!!busy} onClick={()=>changeOrder(o,"accepted")}>قبول</button><button className="btn btn-danger" disabled={!!busy} onClick={()=>changeOrder(o,"rejected")}>رفض</button></div>}{o.status==="accepted"&&<button className="btn btn-primary" disabled={!!busy} onClick={()=>changeOrder(o,"preparing")}>بدء التجهيز</button>}{o.status==="preparing"&&<button className="btn btn-primary" disabled={!!busy} onClick={()=>changeOrder(o,"ready")}>جاهز للاستلام</button>}</div></article>)}</div>}
  </section>
  <div className="business-two-col">
   <section className="panel-card"><div className="business-section-title"><div><h3>ساعات العمل وخيارات الخدمة</h3><p className="muted">اضبط أوقات كل يوم والتوصيل أو الاستلام.</p></div><button className="btn btn-primary" disabled={busy==="hours"} onClick={saveHours}>{busy==="hours"?"جارٍ الحفظ...":"حفظ الساعات"}</button></div><div className="business-hours">{hours.map(h=><div className="business-hour-row" key={h.day_of_week}><b>{days[h.day_of_week]}</b><label className="inline-check"><input type="checkbox" checked={!h.is_closed} onChange={e=>updateHour(h.day_of_week,"is_closed",!e.target.checked)}/> مفتوح</label><input aria-label={"فتح "+days[h.day_of_week]} type="time" disabled={h.is_closed} value={h.opens_at||""} onChange={e=>updateHour(h.day_of_week,"opens_at",e.target.value)}/><input aria-label={"إغلاق "+days[h.day_of_week]} type="time" disabled={h.is_closed} value={h.closes_at||""} onChange={e=>updateHour(h.day_of_week,"closes_at",e.target.value)}/><label className="inline-check"><input type="checkbox" checked={h.delivery_enabled} onChange={e=>updateHour(h.day_of_week,"delivery_enabled",e.target.checked)}/> توصيل</label><label className="inline-check"><input type="checkbox" checked={h.pickup_enabled} onChange={e=>updateHour(h.day_of_week,"pickup_enabled",e.target.checked)}/> استلام</label></div>)}</div></section>
   <section className="panel-card"><h3>الموظفون والورديات</h3><form className="business-staff-form" onSubmit={addStaff}><label>اسم الموظف<input required value={staffForm.full_name} onChange={e=>setStaffForm(x=>({...x,full_name:e.target.value}))}/></label><label>رقم الهاتف<input required value={staffForm.phone} onChange={e=>setStaffForm(x=>({...x,phone:e.target.value}))}/></label><label>الدور<select value={staffForm.staff_role} onChange={e=>setStaffForm(x=>({...x,staff_role:e.target.value}))}><option value="manager">مدير</option><option value="operator">مشغّل طلبات</option><option value="cashier">كاشير</option><option value="kitchen">مطبخ</option><option value="viewer">مشاهد</option></select></label><div className="business-shift-fields"><label>بداية الوردية<input type="time" value={staffForm.shift_start} onChange={e=>setStaffForm(x=>({...x,shift_start:e.target.value}))}/></label><label>نهاية الوردية<input type="time" value={staffForm.shift_end} onChange={e=>setStaffForm(x=>({...x,shift_end:e.target.value}))}/></label></div><div className="business-day-picks">{days.map((d,i)=><label key={d}><input type="checkbox" checked={staffDays.includes(i)} onChange={e=>setStaffDays(old=>e.target.checked?[...old,i]:old.filter(x=>x!==i))}/>{d}</label>)}</div><button className="btn btn-primary" disabled={busy==="staff"}>{busy==="staff"?"جارٍ الحفظ...":"إضافة الموظف"}</button></form><div className="business-staff-list">{staff.length===0?<p className="muted">لم تتم إضافة موظفين بعد.</p>:staff.map(x=><div className="business-staff-row" key={x.id}><div><b>{x.full_name}</b><small>{x.phone} • {x.staff_role} • {x.shift_start||"—"}–{x.shift_end||"—"}</small></div><button className="btn btn-secondary" disabled={!!busy} onClick={()=>toggleStaff(x)}>{x.active?"تعطيل":"تفعيل"}</button></div>)}</div></section>
  </div>
  <div className="business-two-col">
   <section className="panel-card"><h3>قائمة المنتجات</h3><p className="muted">المنتجات المسجلة في قاعدة بيانات منشأتك.</p>{products.length===0?<p className="muted">لا توجد منتجات حتى الآن.</p>:<div className="business-product-list">{products.map(x=><div key={x.id}><b>{x.name}</b><span>{money(x.price)}</span><small>{x.category||"بدون تصنيف"} • {x.active?"نشط":"متوقف"}</small></div>)}</div>}<ProductForm/></section>
   <section className="panel-card"><h3>رسائل العملاء</h3><p className="muted">محادثات مرتبطة بعملائك وطلباتك.</p>{conversations.length===0?<p className="muted">لا توجد محادثات حالياً.</p>:<><div className="business-conversations">{conversations.map(c=><button className={activeConversation===c.id?"active":""} key={c.id} onClick={()=>setActiveConversation(c.id)}><b>{c.customer_name}</b><small>{c.subject||"محادثة مع المنشأة"}</small></button>)}</div><div className="business-messages">{activeMessages.map(m=><div className={m.sender_role==="business"?"message-own":"message-other"} key={m.id}><p>{m.message}</p><small>{new Date(m.created_at).toLocaleString("ar-PS")}</small></div>)}</div><form className="business-message-form" onSubmit={sendMessage}><input value={messageText} onChange={e=>setMessageText(e.target.value)} placeholder="اكتب رسالة للعميل..." maxLength={4000}/><button className="btn btn-primary" disabled={busy==="message"||!messageText.trim()}>إرسال</button></form></>}</section>
  </div>
 </div>;
}
