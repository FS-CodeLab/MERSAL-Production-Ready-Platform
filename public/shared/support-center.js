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
  panel.innerHTML='<div class="section-title"><h2>مركز المحادثات مع إدارة مِرسال</h2><button id="msSupportReload" class="secondary">تحديث</button></div><div class="v4-two" style="display:grid;grid-template-columns:1fr 1.3fr;gap:14px"><div><label>موضوع المحادثة الجديدة</label><input id="msSupportSubject" placeholder="اكتب موضوع طلب المساعدة"><button id="msSupportCreate">فتح محادثة جديدة</button><div id="msSupportList" class="list"></div></div><div><h3 id="msSupportTitle">اختر محادثة</h3><div id="msSupportMessages" class="list"></div><label>رسالتك</label><textarea id="msSupportBody" rows="3" placeholder="اكتب رسالتك للإدارة"></textarea><label>مرفقات (حتى 5 ميغابايت لكل ملف)</label><input id="msSupportFiles" type="file" multiple accept="image/*,.pdf"><div class="v4-actions"><button id="msSupportSend">إرسال الرسالة</button><button id="msSupportClose" class="secondary">إغلاق المحادثة</button></div><div id="msSupportMsg" class="notice hidden"></div></div></div>';
  main.appendChild(panel);
  $("msSupportReload").onclick=loadList;$("msSupportCreate").onclick=createConversation;$("msSupportSend").onclick=sendMessage;$("msSupportClose").onclick=closeConversation;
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