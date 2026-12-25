(() => {
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=v=>new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(Number(v||0));
 const labels={pending:"بانتظار قبول المنشأة",accepted:"تم قبول الطلب",preparing:"قيد التجهيز",ready_for_pickup:"جاهز للاستلام",assigned:"تم إسناده لكابتن",picked_up:"استلمه الكابتن",on_the_way:"في الطريق",delivered:"تم التسليم",rejected:"مرفوض",cancelled:"ملغي"};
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
   const next=o.status==="pending"?"accepted":o.status==="accepted"?"preparing":o.status==="preparing"?"ready_for_pickup":null;
   return '<article class="item"><strong>طلب '+esc(o.order_number||o.id.slice(0,8))+'</strong><small>'+esc(labels[o.status]||o.status)+' · '+new Date(o.created_at).toLocaleString("ar")+'</small><p>الإجمالي: '+money(o.total)+' · المستحق للمنشأة: '+money(o.merchant_due)+'</p><p>'+esc(o.delivery_address||"")+'</p>'+(next?'<div class="toolbar">'+statusButton(o,next,({accepted:"قبول الطلب",preparing:"بدء التجهيز",ready_for_pickup:"جاهز للاستلام"})[next])+(o.status==="pending"?statusButton(o,"rejected","رفض الطلب",'class="secondary"'):"")+'</div>':'')+'</article>';
  }).join(""):'<div class="empty">لا توجد طلبات واردة.</div>';
 }
 function renderCaptain(){
  const host=$("ordersList");if(!host)return;
  const offers=data.dispatch_offers||[];
  const offerHtml=offers.map(x=>{const o=x.orders||{};return '<article class="item"><strong>عرض توصيل #'+esc(o.order_number||String(x.order_id||"").slice(0,8))+'</strong><small>طلب جاهز للاستلام · '+new Date(x.notified_at||Date.now()).toLocaleString("ar")+'</small><p>الاستلام: '+esc(o.pickup_address||"—")+'</p><p>التسليم: '+esc(o.delivery_address||"—")+'</p><p>أجرة التوصيل: '+money(o.delivery_fee)+'</p><button type="button" data-accept-dispatch="'+esc(x.order_id)+'">قبول عرض التوصيل</button></article>';}).join("");
  const assignedHtml=(data.orders||[]).map(o=>{
   const next=o.status==="assigned"?"picked_up":o.status==="picked_up"?"on_the_way":o.status==="on_the_way"?"delivered":null;
   const action=next?statusButton(o,next,({picked_up:"استلام الطلب من المنشأة",on_the_way:"بدء التوصيل",delivered:"تأكيد التسليم"})[next]):"";
   return '<article class="item"><strong>توصيلة '+esc(o.order_number||o.id.slice(0,8))+'</strong><small>'+esc(labels[o.status]||o.status)+' · '+new Date(o.created_at).toLocaleString("ar")+'</small><p>أجرة التوصيل: '+money(o.delivery_fee)+' · مستحق الكابتن: '+money(o.captain_due??o.captain_earning)+'</p><p>'+esc(o.delivery_address||"")+'</p>'+action+'</article>';
  }).join("");
  host.innerHTML=offerHtml+assignedHtml||'<div class="empty">لا توجد عروض أو توصيلات مسندة إليك حالياً.</div>';
 }
 function renderAdmin(){
  const host=$("ordersList");if(!host)return;
  const captains=(data.users||[]).filter(u=>(u.roles||[]).includes("captain")&&u.account_status==="active");
  host.innerHTML=(data.orders||[]).length?data.orders.map(o=>{
   const select='<select data-captain-for="'+esc(o.id)+'"><option value="">اختر كابتن معتمداً</option>'+captains.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.full_name||c.phone||c.id)+'</option>').join("")+'</select>';
   return '<article class="item"><strong>طلب '+esc(o.order_number||o.id.slice(0,8))+'</strong><small>'+esc(labels[o.status]||o.status)+' · '+new Date(o.created_at).toLocaleString("ar")+'</small><p>الإجمالي: '+money(o.total)+' · العنوان: '+esc(o.delivery_address||"—")+'</p>'+(o.status==="ready_for_pickup"&&!o.captain_id?select+'<button type="button" data-assign-order="'+esc(o.id)+'">إسناد الطلب للكابتن</button>':o.captain_id?'<span class="pill">تم إسناده</span>':"")+'</article>';
  }).join(""):'<div class="empty">لا توجد طلبات مسجلة حتى الآن.</div>';
 }
 function toast(message,error=false){
  let el=document.getElementById("mersalOpsToast");
  if(!el){el=document.createElement("div");el.id="mersalOpsToast";el.style.cssText="position:fixed;bottom:20px;left:20px;z-index:100002;max-width:min(420px,90vw);padding:12px 16px;border-radius:12px;background:#10243d;color:#fff;border:1px solid #c8ad70;box-shadow:0 8px 30px #0005";document.body.appendChild(el);}
  el.textContent=message;el.style.borderColor=error?"#d97757":"#c8ad70";el.style.display="block";clearTimeout(el._timer);el._timer=setTimeout(()=>el.style.display="none",5000);
 }
 function askDecision(title,description,needReason=false){
  return new Promise(resolve=>{
   const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;z-index:100003;background:#020a16dd;display:flex;align-items:center;justify-content:center;padding:18px";
   modal.innerHTML='<div style="width:min(460px,100%);background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:20px"><h3>'+title+'</h3><p>'+description+'</p>'+(needReason?'<label>سبب الإجراء</label><textarea id="m27DecisionReason" rows="3" style="width:100%"></textarea>':'')+'<div style="display:flex;gap:8px;margin-top:14px"><button id="m27DecisionOk">تأكيد</button><button id="m27DecisionCancel" class="secondary">رجوع</button></div><p id="m27DecisionError" style="color:#e59b7c"></p></div>';
   document.body.appendChild(modal);
   const finish=value=>{modal.remove();resolve(value);};
   modal.querySelector("#m27DecisionCancel").onclick=()=>finish({confirmed:false});
   modal.querySelector("#m27DecisionOk").onclick=()=>{const reason=modal.querySelector("#m27DecisionReason")?.value.trim()||"";if(needReason&&reason.length<5){modal.querySelector("#m27DecisionError").textContent="اكتب سبباً لا يقل عن 5 أحرف.";return;}finish({confirmed:true,reason});};
  });
 }
 function askDeliveryCode(){
  return new Promise(resolve=>{
   const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;z-index:100008;background:#020a16dd;display:flex;align-items:center;justify-content:center;padding:18px";
   modal.innerHTML='<div style="width:min(420px,100%);background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:20px"><h3>التحقق من التسليم</h3><p>اطلب من العميل رمز التسليم الظاهر في حسابه ثم أدخله هنا.</p><input id="mersalDeliveryCodeInput" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" style="width:100%;text-align:center;letter-spacing:5px;font-size:22px"><p id="mersalDeliveryCodeError" style="color:#e59b7c"></p><div style="display:flex;gap:8px;margin-top:14px"><button id="mersalDeliveryCodeConfirm">تحقق من الرمز</button><button id="mersalDeliveryCodeCancel" class="secondary">إلغاء</button></div></div>';
   document.body.appendChild(modal);const input=modal.querySelector("#mersalDeliveryCodeInput");const finish=v=>{modal.remove();resolve(v);};
   modal.querySelector("#mersalDeliveryCodeCancel").onclick=()=>finish(null);
   modal.querySelector("#mersalDeliveryCodeConfirm").onclick=()=>{const code=input.value.replace(/\D/g,"");if(!/^\d{6}$/.test(code)){modal.querySelector("#mersalDeliveryCodeError").textContent="أدخل رمزاً مكوناً من 6 أرقام.";return;}finish(code);};
   input.focus();
  });
 }
 async function changeStatus(id,status){
  let reason="";
  if(status==="rejected"){const result=await askDecision("رفض الطلب","سيتم تسجيل سبب الرفض وإشعار الأطراف.",true);if(!result.confirmed)return;reason=result.reason;}
  if(status==="delivered"){const code=await askDeliveryCode();if(!code)return;const verification=await Mersal.v4.verifyDeliveryCode(id,code);if(!verification?.success){toast("رمز التسليم غير صحيح. المحاولات المتبقية: "+Number(verification?.attempts_remaining??0),true);return;}}
  try{await Mersal.api("professional.update_order_status",{order_id:id,status,reason,cash_collected_confirmed:false});await load()}
  catch(e){toast(e.message||"تعذر تحديث حالة الطلب",true)}
 }
 document.addEventListener("click",async e=>{
  const dispatch=e.target.closest("[data-accept-dispatch]");
  if(dispatch){dispatch.disabled=true;try{await Mersal.api("captain.accept_dispatch",{order_id:dispatch.dataset.acceptDispatch});toast("تم قبول عرض التوصيل وإسناد الطلب إليك.");await load();}catch(err){toast(err.message||"تعذر قبول عرض التوصيل",true);dispatch.disabled=false;}return;}
  const b=e.target.closest("[data-order-id]");
  if(b){await changeStatus(b.dataset.orderId,b.dataset.next);return}
  const a=e.target.closest("[data-assign-order]");
  if(a){const id=a.dataset.assignOrder,sel=document.querySelector('[data-captain-for="'+CSS.escape(id)+'"]');if(!sel?.value){toast("اختر الكابتن أولاً",true);return}
   try{await Mersal.api("admin.assign_captain",{order_id:id,captain_id:sel.value});await load()}catch(err){toast(err.message||"تعذر إسناد الطلب",true)}}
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