(() => {
 const path=location.pathname.toLowerCase();
 const role=path.includes("/captain/")?"captain":path.includes("/business/")?"merchant":"citizen";
 if(path.includes("/admin/"))return;
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 let active=null,channel=null;
 function setup(){
  if($("mersalSupportCenter"))return;
  const main=$("app");if(!main)return;
  const panel=document.createElement("section");panel.id="mersalSupportCenter";panel.className="card";panel.style.marginTop="18px";
  panel.innerHTML='<div class="section-title"><h2>مركز المحادثات مع إدارة مِرسال</h2><button id="msSupportReload" class="secondary">تحديث</button></div><div class="v4-two" style="display:grid;grid-template-columns:1fr 1.3fr;gap:14px"><div><label>موضوع المحادثة الجديدة</label><input id="msSupportSubject" placeholder="اكتب موضوع طلب المساعدة"><button id="msSupportCreate">فتح محادثة جديدة</button><button id="msSupportComplaint" class="secondary" style="margin-top:8px">تقديم شكوى أو نزاع</button><div id="msSupportList" class="list"></div></div><div><h3 id="msSupportTitle">اختر محادثة</h3><div id="msSupportMessages" class="list"></div><label>رسالتك</label><textarea id="msSupportBody" rows="3" placeholder="اكتب رسالتك للإدارة"></textarea><label>مرفقات (حتى 5 ميغابايت لكل ملف)</label><input id="msSupportFiles" type="file" multiple accept="image/*,.pdf"><div class="v4-actions"><button id="msSupportSend">إرسال الرسالة</button><button id="msSupportClose" class="secondary">إغلاق المحادثة</button></div><div id="msSupportMsg" class="notice hidden"></div></div></div>';
  main.appendChild(panel);
  $("msSupportReload").onclick=loadList;$("msSupportCreate").onclick=createConversation;$("msSupportComplaint").onclick=createComplaint;$("msSupportSend").onclick=sendMessage;$("msSupportClose").onclick=closeConversation;
  if(!main.classList.contains("hidden"))loadList();
  const observer=new MutationObserver(()=>{if(!main.classList.contains("hidden"))loadList();});observer.observe(main,{attributes:true,attributeFilter:["class"]});
  if(Mersal.db?.channel){
   channel=Mersal.db.channel("mersal-support-"+role).on("postgres_changes",{event:"*",schema:"public",table:"support_messages"},e=>{if(active&&e.new?.conversation_id===active.id)loadMessages(active.id);loadList();}).subscribe();
  }
 }
 async function loadList(){
  if(!await Mersal.session())return;
  try{
   const rows=await Mersal.v4.supportList();
   $("msSupportList").innerHTML=rows.map(c=>'<button class="item" data-ms-conv="'+esc(c.id)+'" style="width:100%;text-align:right"><b>'+esc(c.subject)+'</b><small>'+esc(c.status)+' · '+new Date(c.updated_at).toLocaleString("ar")+'</small></button>').join("")||'<div class="empty">لا توجد محادثات بعد.</div>';
   $("msSupportList").querySelectorAll("[data-ms-conv]").forEach(b=>b.onclick=()=>openConversation(rows.find(c=>c.id===b.dataset.msConv)));
  }catch(e){showMessage(e.message,true);}
 }
 async function createComplaint(){
  try{
   const d=await Mersal.api("dashboard"),orders=d.orders||[];
   const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;z-index:100010;background:#020a16dd;display:flex;align-items:center;justify-content:center;padding:18px";
   modal.innerHTML='<div style="width:min(520px,100%);background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:20px"><h3>تقديم شكوى أو نزاع</h3><label>الطلب المرتبط (اختياري)</label><select id="msComplaintOrder"><option value="">شكوى عامة</option>'+orders.map(o=>'<option value="'+esc(o.id)+'">#'+esc(o.order_number||String(o.id).slice(0,8))+' · '+esc(o.status||"")+'</option>').join("")+'</select><label>نوع الشكوى</label><select id="msComplaintCategory"><option value="delivery">توصيل أو تأخير</option><option value="payment">مشكلة مالية أو دفع</option><option value="missing_item">منتج ناقص</option><option value="wrong_item">منتج غير مطابق</option><option value="merchant">شكوى على المنشأة</option><option value="captain">شكوى على الكابتن</option><option value="other">أخرى</option></select><label>تفاصيل الشكوى</label><textarea id="msComplaintDescription" rows="4" placeholder="اشرح المشكلة بالتفصيل (10 أحرف على الأقل)"></textarea><p id="msComplaintError"></p><div style="display:flex;gap:8px;margin-top:12px"><button id="msComplaintSubmit">إرسال الشكوى</button><button id="msComplaintCancel" class="secondary">إلغاء</button></div></div>';
   document.body.appendChild(modal);modal.querySelector("#msComplaintCancel").onclick=()=>modal.remove();
   modal.querySelector("#msComplaintSubmit").onclick=async()=>{const btn=modal.querySelector("#msComplaintSubmit"),desc=modal.querySelector("#msComplaintDescription").value.trim();if(desc.length<10){modal.querySelector("#msComplaintError").textContent="اكتب تفاصيل لا تقل عن 10 أحرف.";return;}btn.disabled=true;try{const result=await Mersal.v4.createComplaint(modal.querySelector("#msComplaintOrder").value||null,modal.querySelector("#msComplaintCategory").value,desc,null);modal.remove();showMessage("تم تسجيل الشكوى بنجاح. رقم المتابعة: "+String(result.complaint_id||"").slice(0,8));}catch(e){modal.querySelector("#msComplaintError").textContent=e.message;btn.disabled=false;}};
  }catch(e){showMessage(e.message,true);}
 }
 async function createConversation(){
  const subject=$("msSupportSubject").value.trim();if(subject.length<3)return showMessage("اكتب موضوعاً واضحاً للمحادثة.",true);
  try{const c=await Mersal.v4.supportCreate(subject,role);$("msSupportSubject").value="";await loadList();await openConversation(c);}
  catch(e){showMessage(e.message,true);}
 }
 async function openConversation(c){
  if(!c)return;active=c;$("msSupportTitle").textContent=c.subject+" · "+c.status;
  $("msSupportClose").disabled=c.status==="closed";$("msSupportSend").disabled=c.status==="closed";
  await loadMessages(c.id);try{await Mersal.v4.supportMarkRead(c.id);}catch(_){}
 }
 async function loadMessages(id){
  try{
   const rows=await Mersal.v4.supportMessages(id);
   const blocks=[];
   for(const m of rows){
    let attachments="";
    for(const a of (m.attachments||[])){
     try{const {data,error}=await Mersal.db.storage.from("support-attachments").createSignedUrl(a.path,3600);if(!error&&data?.signedUrl)attachments+='<a target="_blank" rel="noopener" href="'+esc(data.signedUrl)+'">'+esc(a.name||"مرفق")+'</a> ';}
     catch(_){}
    }
    blocks.push('<div class="item"><p>'+esc(m.body)+'</p>'+(attachments?'<div>'+attachments+'</div>':'')+'<small>'+new Date(m.created_at).toLocaleString("ar")+'</small></div>');
   }
   $("msSupportMessages").innerHTML=blocks.join("")||'<div class="empty">ابدأ المحادثة برسالة جديدة.</div>';
   $("msSupportMessages").scrollTop=$("msSupportMessages").scrollHeight;
  }catch(e){showMessage(e.message,true);}
 }
 async function sendMessage(){
  if(!active)return showMessage("افتح محادثة أولاً.",true);
  const body=$("msSupportBody").value.trim(),files=[...($("msSupportFiles").files||[])];
  if(!body&&!files.length)return;
  try{
   const attachments=[];
   for(const file of files)attachments.push(await Mersal.v4.supportUpload(active.id,file));
   await Mersal.v4.supportSend(active.id,body||"تم إرسال مرفق.",attachments);
   $("msSupportBody").value="";$("msSupportFiles").value="";await loadMessages(active.id);await loadList();
  }catch(e){showMessage(e.message,true);}
 }
 async function closeConversation(){
  if(!active)return;
  try{await Mersal.v4.closeSupport(active.id);active.status="closed";await openConversation(active);await loadList();showMessage("تم إغلاق المحادثة.");}
  catch(e){showMessage(e.message,true);}
 }
 function showMessage(t,error=false){const el=$("msSupportMsg");if(!el)return;el.textContent=t;el.classList.remove("hidden");el.classList.toggle("error",error);}
 window.addEventListener("DOMContentLoaded",setup);window.addEventListener("load",()=>setTimeout(setup,250));
})();