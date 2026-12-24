(() => {
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=v=>new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(Number(v||0));
 const labels={pending:"بانتظار قبول المنشأة",accepted:"تم قبول الطلب",preparing:"قيد التجهيز",ready:"جاهز للاستلام",assigned:"تم إسناده لكابتن",picked_up:"استلمه الكابتن",on_the_way:"في الطريق",delivered:"تم التسليم",rejected:"مرفوض",cancelled:"ملغي"};
 let data=null;
 async function load(){data=await Mersal.api("dashboard");render();}
 function render(){
  const path=location.pathname;
  if(path.includes("/business/")||document.title.includes("بوابة المنشأة"))renderBusiness();
  else if(path.includes("/captain/")||document.title.includes("حساب الكابتن"))renderCaptain();
  else if(path.includes("/admin/")||document.title.includes("مركز الإدارة"))renderAdmin();
 }
 function statusButton(order,next,label,extra=""){
  return '<button type="button" data-order-id="'+esc(order.id)+'" data-next="'+next+'" '+extra+'>'+label+'</button>';
 }
 function renderBusiness(){
  const host=$("ordersList");if(!host)return;
  host.innerHTML=(data.orders||[]).length?data.orders.map(o=>{
   const next=o.status==="pending"?"accepted":o.status==="accepted"?"preparing":o.status==="preparing"?"ready":null;
   return '<article class="item"><strong>طلب '+esc(o.order_number||o.id.slice(0,8))+'</strong><small>'+esc(labels[o.status]||o.status)+' · '+new Date(o.created_at).toLocaleString("ar")+'</small><p>الإجمالي: '+money(o.total)+' · المستحق للمنشأة: '+money(o.merchant_due)+'</p><p>'+esc(o.delivery_address||"")+'</p>'+(next?'<div class="toolbar">'+statusButton(o,next,({accepted:"قبول الطلب",preparing:"بدء التجهيز",ready:"جاهز للاستلام"})[next])+(o.status==="pending"?statusButton(o,"rejected","رفض الطلب",'class="secondary"'):"")+'</div>':'')+'</article>';
  }).join(""):'<div class="empty">لا توجد طلبات واردة.</div>';
 }
 function renderCaptain(){
  const host=$("ordersList");if(!host)return;
  host.innerHTML=(data.orders||[]).length?data.orders.map(o=>{
   const next=o.status==="assigned"?"picked_up":o.status==="picked_up"?"on_the_way":o.status==="on_the_way"?"delivered":null;
   const action=next?statusButton(o,next,({picked_up:"استلام الطلب من المنشأة",on_the_way:"بدء التوصيل",delivered:"تأكيد التسليم واستلام النقد"})[next]):"";
   return '<article class="item"><strong>توصيلة '+esc(o.order_number||o.id.slice(0,8))+'</strong><small>'+esc(labels[o.status]||o.status)+' · '+new Date(o.created_at).toLocaleString("ar")+'</small><p>أجرة التوصيل: '+money(o.delivery_fee)+' · مستحق الكابتن: '+money(o.captain_due??o.captain_earning)+'</p><p>'+esc(o.delivery_address||"")+'</p>'+action+'</article>';
  }).join(""):'<div class="empty">لا توجد توصيلات مسندة إليك حالياً.</div>';
 }
 function renderAdmin(){
  const host=$("ordersList");if(!host)return;
  const captains=(data.users||[]).filter(u=>(u.roles||[]).includes("captain")&&u.account_status==="active");
  host.innerHTML=(data.orders||[]).length?data.orders.map(o=>{
   const select='<select data-captain-for="'+esc(o.id)+'"><option value="">اختر كابتن معتمداً</option>'+captains.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.full_name||c.phone||c.id)+'</option>').join("")+'</select>';
   return '<article class="item"><strong>طلب '+esc(o.order_number||o.id.slice(0,8))+'</strong><small>'+esc(labels[o.status]||o.status)+' · '+new Date(o.created_at).toLocaleString("ar")+'</small><p>الإجمالي: '+money(o.total)+' · العنوان: '+esc(o.delivery_address||"—")+'</p>'+(o.status==="ready"&&!o.captain_id?select+'<button type="button" data-assign-order="'+esc(o.id)+'">إسناد الطلب للكابتن</button>':o.captain_id?'<span class="pill">تم إسناده</span>':"")+'</article>';
  }).join(""):'<div class="empty">لا توجد طلبات مسجلة حتى الآن.</div>';
 }
 async function changeStatus(id,status){
  let confirmed=true;
  if(status==="rejected")confirmed=confirm("هل تريد رفض هذا الطلب؟");
  if(status==="delivered")confirmed=confirm("أؤكد أنني استلمت كامل المبلغ النقدي من العميل وأن الطلب سُلّم؟");
  if(!confirmed)return;
  try{await Mersal.api("professional.update_order_status",{order_id:id,status,cash_collected_confirmed:status==="delivered"});await load()}
  catch(e){alert(e.message||"تعذر تحديث حالة الطلب")}
 }
 document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-order-id]");
  if(b){await changeStatus(b.dataset.orderId,b.dataset.next);return}
  const a=e.target.closest("[data-assign-order]");
  if(a){const id=a.dataset.assignOrder,sel=document.querySelector('[data-captain-for="'+CSS.escape(id)+'"]');if(!sel?.value){alert("اختر الكابتن أولاً");return}
   try{await Mersal.api("admin.assign_captain",{order_id:id,captain_id:sel.value});await load()}catch(err){alert(err.message||"تعذر إسناد الطلب")}}
 });
 function start(){
  if(!window.Mersal||window.__mersalOpsWrapped)return;
  const old=window.refresh;
  if(typeof old==="function")window.refresh=async function(){const r=await old.apply(this,arguments);try{await load()}catch(e){console.warn(e)}return r};
  window.__mersalOpsWrapped=true;
  Mersal.session().then(s=>{if(s)load().catch(e=>console.warn(e))});
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();