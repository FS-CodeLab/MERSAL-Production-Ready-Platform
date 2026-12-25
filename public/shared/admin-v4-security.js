(() => {
  if (!location.pathname.startsWith("/admin")) return;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const status = (id, message, error=false) => {
    const el=$(id); if(!el)return; el.textContent=message; el.classList.remove("hidden"); el.classList.toggle("error",!!error);
  };
  let currentPermissionUser=null, currentConversation=null, supportChannel=null, supportAgentsCache=[], supportConversations=[];
  const styles = document.createElement("style");
  styles.textContent = `
    .v4-panel{display:none;margin:18px 0;padding:18px;border:1px solid rgba(212,175,55,.22);border-radius:18px;background:rgba(8,22,43,.7)}
    .v4-panel.active{display:block}.v4-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
    .v4-row{display:grid;grid-template-columns:minmax(180px,1fr) 150px;gap:12px;align-items:center;padding:12px;border-bottom:1px solid rgba(255,255,255,.08)}
    .v4-row small{display:block;opacity:.65;direction:ltr;text-align:right}.v4-row select,.v4-row input,.v4-panel input,.v4-panel textarea,.v4-panel select{width:100%;box-sizing:border-box}
    .v4-list{display:grid;gap:10px;margin-top:14px}.v4-card{border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:13px;background:rgba(255,255,255,.035)}
    .v4-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.v4-muted{opacity:.68;font-size:12px}
    .v4-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:700px){.v4-two{grid-template-columns:1fr}.v4-row{grid-template-columns:1fr}}
  `;
  document.head.appendChild(styles);

  function addPanel(id,title,html){
    if($(id))return;
    const anchor=$("audit");
    if(!anchor)return;
    const section=document.createElement("section");
    section.id=id;section.className="v4-panel";
    section.innerHTML="<div class='section-title'><h2>"+title+"</h2></div>"+html;
    anchor.insertAdjacentElement("afterend",section);
  }
  function setup(){
    const app=$("app"); if(!app || app.dataset.v4SecurityReady==="1")return;
    const nav=app.querySelector(".tabs"); if(!nav)return;
    app.dataset.v4SecurityReady="1";
    const paymentSection=$("paymentMethods");if(paymentSection){const heading=paymentSection.querySelector("h2");if(heading)heading.textContent="مزودات الدفع والتحويل";const legacyForm=paymentSection.querySelector(".card");if(legacyForm&&legacyForm.querySelector("#pmName"))legacyForm.style.display="none";}

    [
      ["v4Permissions","صلاحيات الحسابات"],["v4Identity","توثيق الهوية"],
      ["v4Support","مركز المحادثات"],["v4Dispatch","التوزيع الذكي"],["v4Health","صحة النظام"],["v4Markup","هوامش المنتجات"],["v4Complaints","الشكاوى والنزاعات"],["v4Releases","إصدارات التطبيق"]
    ].forEach(([id,label])=>{
      const a=document.createElement("a");a.href="#"+id;a.textContent=label;a.dataset.v4tab=id;nav.appendChild(a);
    });
    addPanel("v4Permissions","مركز الصلاحيات التفصيلية",`
      <div class="v4-grid">
        <div><label>الحساب المستهدف</label><select id="v4PermUser"><option value="">تحميل الحسابات...</option></select></div>
        <div><label>سبب التعديل (إلزامي)</label><input id="v4PermReason" placeholder="سبب واضح لا يقل عن 5 أحرف"></div>
      </div>
      <div id="v4PermUserInfo" class="v4-muted" style="margin:12px 0"></div><div id="v4EmployeeRoleControls" class="v4-actions"></div>
      <div id="v4PermList" class="v4-list"></div>
      <div class="v4-actions"><button id="v4PermSave">حفظ تغييرات الصلاحيات</button><button class="secondary" id="v4PermReload">إعادة تحميل</button></div>
      <div id="v4PermMsg" class="notice hidden"></div>`);
    addPanel("v4Identity","مراجعة الهويات",`
      <p class="v4-muted">لا تظهر أرقام الهوية كاملة. يعرض النظام آخر أربعة أرقام فقط.</p>
      <label>سبب المراجعة</label><input id="v4IdentityReason" placeholder="اكتب سبب القرار، 5 أحرف على الأقل"><div class="v4-actions"><button id="v4IdentityReload">تحديث القائمة</button></div>
      <div id="v4IdentityList" class="v4-list"></div><div id="v4IdentityMsg" class="notice hidden"></div>`);
    addPanel("v4Support","مركز المحادثات والدعم",`
      <div class="v4-two"><div><h3>المحادثات</h3><div id="v4SupportList" class="v4-list"></div></div>
      <div><h3 id="v4SupportTitle">اختر محادثة</h3><div class="v4-grid"><div><label>الموظف المسؤول</label><select id="v4SupportAssignee"><option value="">غير معيّن</option></select></div><div><label>الأولوية</label><select id="v4SupportPriority"><option value="low">منخفضة</option><option value="normal" selected>عادية</option><option value="high">عالية</option><option value="urgent">عاجلة</option></select></div></div><button class="secondary" id="v4SupportAssign">تعيين المحادثة</button><div id="v4SupportMessages" class="v4-list"></div>
      <label>الرد</label><textarea id="v4SupportReply" rows="3" placeholder="اكتب الرد"></textarea><label>مرفقات</label><input id="v4SupportFiles" type="file" multiple accept="image/*,.pdf">
      <div class="v4-actions"><button id="v4SupportSend">إرسال</button><button class="secondary" id="v4SupportClose">إغلاق المحادثة</button></div>
      <div id="v4SupportMsg" class="notice hidden"></div></div></div>`);
    addPanel("v4Dispatch","مركز التوزيع الذكي",`
      <div class="v4-grid">
        <div><label>الطلب الجاهز للاستلام</label><select id="v4DispatchOrder"><option value="">تحميل الطلبات...</option></select></div>
        <div><label>طريقة الإرسال</label><select id="v4DispatchMode"><option value="all">جميع الكباتن المتاحين</option><option value="limited">عدد محدد</option><option value="zones">مناطق محددة</option><option value="manual">اختيار كباتن يدوياً</option></select></div>
        <div id="v4DispatchLimitWrap" style="display:none"><label>عدد الكباتن</label><input id="v4DispatchLimit" type="number" min="1" max="100" value="10"></div>
      </div>
      <div id="v4DispatchZonesWrap" style="display:none"><h3>مناطق التوزيع</h3><div id="v4DispatchZones" class="v4-grid"></div></div>
      <div id="v4DispatchCaptainsWrap" style="display:none"><h3>الكباتن المتاحون</h3><div id="v4DispatchCaptains" class="v4-grid"></div></div>
      <div class="v4-grid"><div><label>إسناد مباشر إلى كابتن</label><select id="v4DispatchDirectCaptain"><option value="">اختر كابتناً متاحاً</option></select><button class="secondary" id="v4DispatchDirectAssign">إسناد مباشر</button></div><div class="v4-actions"><button id="v4DispatchSubmit">إرسال عروض التوصيل</button><button class="secondary" id="v4DispatchReload">تحديث البيانات</button></div></div>
      <div id="v4DispatchMsg" class="notice hidden"></div>
      <h3 style="margin-top:16px">خريطة الكباتن المتاحين</h3>
      <div id="v4DispatchMap" style="height:320px;border-radius:14px;overflow:hidden;background:#e8edf2"></div>
      <div id="v4DispatchCandidates" class="v4-list" style="margin-top:12px"></div>`);
    addPanel("v4Health","مراقبة صحة النظام",`
      <div class="v4-actions"><button id="v4HealthReload">تحديث مؤشرات النظام</button></div>
      <div id="v4HealthSummary" class="v4-grid"></div>
      <h3 style="margin-top:16px">حالة مزودات الخدمات</h3><div id="v4HealthProviders" class="v4-list"></div>
      <div id="v4HealthMsg" class="notice hidden"></div>`);
    addPanel("v4Markup","إدارة هوامش المنتجات",`
      <p class="v4-muted">يُضاف هامش المنصة إلى سعر المنتج ويظهر للمواطن ضمن سعر المنتج، بينما تبقى أجرة التوصيل منفصلة.</p>
      <label>سبب التعديل</label><input id="v4MarkupReason" placeholder="سبب تعديل هامش المنتج">
      <button class="secondary" id="v4MarkupReload">تحديث المنتجات</button>
      <div id="v4MarkupList" class="v4-list"></div>
      <div id="v4MarkupMsg" class="notice hidden"></div>`);
    addPanel("v4Complaints","إدارة الشكاوى والنزاعات",`
      <div class="v4-actions"><button id="v4ComplaintsReload">تحديث الشكاوى</button></div>
      <div id="v4ComplaintsList" class="v4-list"></div>
      <div id="v4ComplaintsMsg" class="notice hidden"></div>`);
    addPanel("v4Releases","إدارة إصدارات التطبيق",`
      <div class="v4-grid">
        <div><label>البوابة</label><select id="v4ReleasePortal"><option value="all">جميع البوابات</option><option value="citizen">المواطن</option><option value="captain">الكابتن</option><option value="merchant">المطعم / التاجر</option><option value="admin">الإدارة</option></select></div>
        <div><label>رقم الإصدار</label><input id="v4ReleaseVersion" placeholder="4.1.0"></div>
        <div><label>الحد الأدنى للإصدار</label><input id="v4ReleaseMin" placeholder="4.0.0"></div>
        <div><label>عنوان التحديث</label><input id="v4ReleaseTitle" placeholder="تحسينات الأمان والأداء"></div>
      </div>
      <label>ملاحظات الإصدار</label><textarea id="v4ReleaseNotes" rows="3"></textarea>
      <label><input id="v4ReleaseMandatory" type="checkbox" style="width:auto"> تحديث إلزامي بعد التحقق من النشر</label>
      <div class="v4-actions"><button id="v4ReleaseCreate">إنشاء مسودة إصدار</button><button class="secondary" id="v4ReleaseReload">تحديث القائمة</button></div>
      <p class="v4-muted">لا يمكن نشر إصدار قبل التحقق الفعلي من نشر Vercel ورابطه؛ إنشاء المسودة لا يفرض تحديثاً على المستخدمين.</p>
      <div id="v4ReleaseList" class="v4-list"></div><div id="v4ReleaseMsg" class="notice hidden"></div>`);

    nav.addEventListener("click",ev=>{
      const a=ev.target.closest("a[data-v4tab]");if(!a)return;
      ev.preventDefault();app.querySelectorAll(".v4-panel").forEach(p=>p.classList.remove("active"));
      const target=$(a.dataset.v4tab);if(target)target.classList.add("active");
      history.replaceState(null,"","#"+a.dataset.v4tab);
      if(a.dataset.v4tab==="v4Identity")loadIdentities();
      if(a.dataset.v4tab==="v4Support")loadSupport();
      if(a.dataset.v4tab==="v4Dispatch")loadDispatch();
      if(a.dataset.v4tab==="v4Health")loadHealth();
      if(a.dataset.v4tab==="v4Markup")loadProductMarkup();
      if(a.dataset.v4tab==="v4Complaints")loadComplaints();
      if(a.dataset.v4tab==="v4Releases")loadReleases();
    });
    $("v4PermUser").addEventListener("change",()=>loadPermissions($("v4PermUser").value));
    $("v4PermReload").addEventListener("click",()=>loadPermissions($("v4PermUser").value));
    $("v4PermSave").addEventListener("click",savePermissions);
    $("v4IdentityReload").addEventListener("click",loadIdentities);
    $("v4SupportSend").addEventListener("click",sendSupport);
    $("v4SupportClose").addEventListener("click",closeSupport);
    $("v4DispatchReload").addEventListener("click",loadDispatch);
    $("v4DispatchSubmit").addEventListener("click",dispatchOrder);
    $("v4DispatchDirectAssign").addEventListener("click",directAssignCaptain);
    $("v4DispatchMode").addEventListener("change",renderDispatchMode);
    $("v4HealthReload").addEventListener("click",loadHealth);
    $("v4MarkupReload").addEventListener("click",loadProductMarkup);
    $("v4ComplaintsReload").addEventListener("click",loadComplaints);
    $("v4SupportAssign").addEventListener("click",assignSupport);
    $("v4ReleaseReload").addEventListener("click",loadReleases);
    $("v4ReleaseCreate").addEventListener("click",createRelease);
    if(!app.classList.contains("hidden"))loadPermissionUsers();
    if(location.hash==="#v4Identity"){$("v4Identity").classList.add("active");loadIdentities();}
    else if(location.hash==="#v4Support"){$("v4Support").classList.add("active");loadSupport();}
    else if(location.hash==="#v4Dispatch"){$("v4Dispatch").classList.add("active");loadDispatch();}
    else if(location.hash==="#v4Health"){$("v4Health").classList.add("active");loadHealth();}
    else if(location.hash==="#v4Markup"){$("v4Markup").classList.add("active");loadProductMarkup();}
    else if(location.hash==="#v4Complaints"){$("v4Complaints").classList.add("active");loadComplaints();}
    else if(location.hash==="#v4Releases"){$("v4Releases").classList.add("active");loadReleases();}
  }

  async function loadPermissionUsers(){
    try{
      const {data,error}=await Mersal.db.from("profiles").select("id,full_name,phone").order("created_at",{ascending:false}).limit(500);
      if(error)throw error;
      const select=$("v4PermUser");select.innerHTML='<option value="">اختر حساباً</option>';
      (data||[]).forEach(u=>{const o=document.createElement("option");o.value=u.id;o.textContent=(u.full_name||"حساب")+(u.phone?" · "+u.phone:"")+" · "+u.id.slice(0,8);select.appendChild(o);});
      if(!data?.length)status("v4PermMsg","لا توجد حسابات متاحة للعرض.",true);
    }catch(e){status("v4PermMsg","تعذر تحميل الحسابات: "+e.message,true);}
  }
  async function loadPermissions(userId){
    if(!userId)return;
    try{
      const d=await Mersal.v4.adminPermissions(userId);currentPermissionUser=d;
      $("v4PermUserInfo").textContent=(d.user.full_name||"")+" · "+(d.user.phone||"")+" · "+(d.roles||[]).map(x=>x.role+(x.approved?"":" (معلق)")).join("، ");
      const employeeRole=(d.roles||[]).find(x=>x.role==="employee");
      const employeeButton=document.createElement("button");employeeButton.type="button";
      employeeButton.textContent=employeeRole?(employeeRole.approved?"تعليق دور الموظف":"اعتماد دور الموظف"):"منح دور موظف";
      employeeButton.onclick=async()=>{const reason=$("v4PermReason").value.trim();if(reason.length<5)return status("v4PermMsg","اكتب سبب منح أو تغيير دور الموظف (5 أحرف على الأقل).",true);employeeButton.disabled=true;try{await Mersal.v4.setEmployeeRole(userId,!employeeRole||!employeeRole.approved,reason);status("v4PermMsg","تم تحديث دور الموظف وتسجيل السبب.");await loadPermissions(userId);}catch(e){status("v4PermMsg","تعذر تحديث الدور: "+e.message,true);}finally{employeeButton.disabled=false;}};
      const blockButton=document.createElement("button");blockButton.type="button";blockButton.className="secondary";
      const isBlocked=!!d.user.blocked_at;blockButton.textContent=isBlocked?"رفع الحظر عن الحساب والرقم":"حظر الحساب ورقم الجوال";
      blockButton.onclick=async()=>{const reason=$("v4PermReason").value.trim();if(!isBlocked&&reason.length<5)return status("v4PermMsg","اكتب سبب الحظر (5 أحرف على الأقل).",true);blockButton.disabled=true;try{if(isBlocked)await Mersal.v4.unblockUser(userId);else await Mersal.v4.blockUser(userId,d.user.phone,reason);status("v4PermMsg",isBlocked?"تم رفع الحظر.":"تم حظر الحساب ورقم الجوال ومنع التسجيل به.");await loadPermissions(userId);}catch(e){status("v4PermMsg","تعذر تحديث الحظر: "+e.message,true);}finally{blockButton.disabled=false;}};
      $("v4EmployeeRoleControls").replaceChildren(employeeButton,blockButton);
      const overrides=new Map((d.overrides||[]).map(x=>[x.permission_key,x]));
      const defaults=new Set((d.defaults||[]).filter(x=>x.enabled).map(x=>x.permission_key));
      const roles=(d.roles||[]).filter(x=>x.approved).map(x=>x.role);
      $("v4PermList").innerHTML=(d.permissions||[]).map(p=>{
        const ov=overrides.get(p.permission_key);const def=defaults.has(p.permission_key)||defaults.has("*")||roles.includes("admin");
        const value=ov?.effect||"inherit";
        return `<div class="v4-row" data-key="${esc(p.permission_key)}"><div><b>${esc(p.description)}</b><small>${esc(p.permission_key)} · ${esc(p.risk_level)}</small><span class="v4-muted">${def?"مسموحة حسب الدور":"غير مفعلة افتراضياً"} ${ov?"· يوجد استثناء":" "}</span></div><select class="v4-effect"><option value="inherit" ${value==="inherit"?"selected":""}>حسب الدور</option><option value="allow" ${value==="allow"?"selected":""}>سماح صريح</option><option value="deny" ${value==="deny"?"selected":""}>منع صريح</option></select></div>`;
      }).join("");
      status("v4PermMsg","تم تحميل مصفوفة الصلاحيات.",false);
    }catch(e){status("v4PermMsg","تعذر تحميل الصلاحيات: "+e.message,true);}
  }
  async function savePermissions(){
    const userId=$("v4PermUser").value,reason=$("v4PermReason").value.trim();
    if(!userId||reason.length<5){status("v4PermMsg","اختر حساباً واكتب سبباً واضحاً لا يقل عن 5 أحرف.",true);return;}
    const rows=[...$("v4PermList").querySelectorAll(".v4-row")];
    const btn=$("v4PermSave");btn.disabled=true;
    try{
      for(const row of rows){
        const key=row.dataset.key,select=row.querySelector(".v4-effect");
        const old=(currentPermissionUser.overrides||[]).find(x=>x.permission_key===key)?.effect||"inherit";
        if(select.value!==old)await Mersal.v4.setPermission(userId,key,select.value,reason);
      }
      status("v4PermMsg","تم حفظ التغييرات وتسجيلها في سجل التدقيق.");
      await loadPermissions(userId);
    }catch(e){status("v4PermMsg","تعذر حفظ بعض الصلاحيات: "+e.message,true);}
    finally{btn.disabled=false;}
  }

  async function loadIdentities(){
    try{
      const d=await Mersal.v4.adminIdentities();const identities=d.identities||[],changes=d.changes||[],documents=d.documents||[];
      const rows=[];
      identities.forEach(x=>rows.push(`<div class="v4-card"><b>${esc(x.full_name||"حساب غير مسمى")}</b><div class="v4-muted">${esc(x.phone||"")} · ${esc(x.identity_type)} · ****${esc(x.last4)} · ${esc(x.status)}</div><div class="v4-actions"><button data-identity-user="${esc(x.user_id)}" data-identity-type="${esc(x.identity_type)}" data-identity-approve="1">اعتماد الهوية</button><button class="secondary" data-identity-user="${esc(x.user_id)}" data-identity-type="${esc(x.identity_type)}" data-identity-approve="0">رفض</button></div></div>`));
      changes.forEach(x=>rows.push(`<div class="v4-card"><b>طلب تصحيح هوية · ${esc(x.full_name||"")}</b><div class="v4-muted">${esc(x.phone||"")} · ****${esc(x.new_last4)} · ${esc(x.reason||"")}</div><div class="v4-actions"><button data-identity-change="${esc(x.id)}" data-identity-approve="1">اعتماد التغيير</button><button class="secondary" data-identity-change="${esc(x.id)}" data-identity-approve="0">رفض التغيير</button></div></div>`));
      documents.forEach(x=>rows.push(`<div class="v4-card"><b>مستند هوية · ${esc(x.full_name||"")}</b><div class="v4-muted">${esc(x.phone||"")} · ${esc(x.identity_type)} · ${esc(x.document_side)} · ${Math.round(Number(x.file_size||0)/1024)} KB</div><div class="v4-actions"><button class="secondary" data-identity-doc-view="${esc(x.storage_path)}">عرض المستند</button><button data-identity-doc="${esc(x.id)}" data-identity-approve="1">اعتماد المستند</button><button class="secondary" data-identity-doc="${esc(x.id)}" data-identity-approve="0">رفض المستند</button></div></div>`));
      $("v4IdentityList").innerHTML=rows.join("")||'<div class="v4-card">لا توجد هويات بانتظار المراجعة.</div>';
      $("v4IdentityList").querySelectorAll("button[data-identity-user]").forEach(b=>b.addEventListener("click",()=>reviewIdentity(b.dataset.identityUser,b.dataset.identityType,b.dataset.identityApprove==="1")));
      $("v4IdentityList").querySelectorAll("button[data-identity-change]").forEach(b=>b.addEventListener("click",()=>reviewIdentityChange(b.dataset.identityChange,b.dataset.identityApprove==="1")));
      $("v4IdentityList").querySelectorAll("button[data-identity-doc-view]").forEach(b=>b.addEventListener("click",()=>viewIdentityDocument(b.dataset.identityDocView)));
      $("v4IdentityList").querySelectorAll("button[data-identity-doc]").forEach(b=>b.addEventListener("click",()=>reviewIdentityDocument(b.dataset.identityDoc,b.dataset.identityApprove==="1")));
    }catch(e){status("v4IdentityMsg","تعذر تحميل الهويات: "+e.message,true);}
  }
  async function reviewIdentity(userId,type,approve){
    const reason=$("v4IdentityReason").value.trim();if(reason.length<5)return status("v4IdentityMsg","اكتب سبب المراجعة أولاً (5 أحرف على الأقل).",true);
    try{await Mersal.v4.reviewIdentity(userId,type,approve,reason);status("v4IdentityMsg",approve?"تم اعتماد الهوية.":"تم رفض الهوية.");await loadIdentities();}
    catch(e){status("v4IdentityMsg","تعذر تنفيذ المراجعة: "+e.message,true);}
  }
  async function viewIdentityDocument(path){
    try{const {data,error}=await Mersal.db.storage.from("identity-documents").createSignedUrl(path,3600);if(error)throw error;
      const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;z-index:100006;background:#020a16dd;display:flex;align-items:center;justify-content:center;padding:18px";
      modal.innerHTML='<div style="width:min(420px,100%);background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:20px"><h3>مستند الهوية</h3><p>الرابط مؤقت وصالح لمدة ساعة.</p><a href="'+String(data.signedUrl).replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'" target="_blank" rel="noopener">فتح المستند</a><div style="margin-top:16px"><button id="v4IdentityDocClose">إغلاق</button></div></div>';
      document.body.appendChild(modal);modal.querySelector("#v4IdentityDocClose").onclick=()=>modal.remove();
    }catch(e){status("v4IdentityMsg","تعذر فتح المستند: "+e.message,true);}
  }
  async function reviewIdentityDocument(id,approve){
    const reason=$("v4IdentityReason").value.trim();if(reason.length<5)return status("v4IdentityMsg","اكتب سبب مراجعة المستند (5 أحرف على الأقل).",true);
    try{await Mersal.v4.reviewIdentityDocument(id,approve,reason);status("v4IdentityMsg",approve?"تم اعتماد المستند.":"تم رفض المستند.");await loadIdentities();}
    catch(e){status("v4IdentityMsg","تعذر مراجعة المستند: "+e.message,true);}
  }
  async function reviewIdentityChange(id,approve){
    const reason=$("v4IdentityReason").value.trim();if(reason.length<5)return status("v4IdentityMsg","اكتب سبب المراجعة أولاً (5 أحرف على الأقل).",true);
    try{await Mersal.v4.reviewIdentityChange(id,approve,reason);status("v4IdentityMsg","تم تحديث طلب تصحيح الهوية.");await loadIdentities();}
    catch(e){status("v4IdentityMsg","تعذر تنفيذ المراجعة: "+e.message,true);}
  }

  async function loadSupport(){
    try{
      const rows=await Mersal.v4.supportList();
      supportConversations=rows;if(!supportAgentsCache.length){supportAgentsCache=await Mersal.v4.supportAgents();$("v4SupportAssignee").innerHTML='<option value="">غير معيّن</option>'+supportAgentsCache.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.full_name||a.phone||a.id)+'</option>').join("");}
      $("v4SupportList").innerHTML=rows.map(c=>`<button class="v4-card" data-support-id="${esc(c.id)}" style="text-align:right;width:100%"><b>${esc(c.subject)}</b><div class="v4-muted">${esc(c.status)} · ${esc(c.priority)} · ${new Date(c.updated_at).toLocaleString("ar")}</div></button>`).join("")||'<div class="v4-card">لا توجد محادثات.</div>';
      $("v4SupportList").querySelectorAll("[data-support-id]").forEach(b=>b.addEventListener("click",()=>openSupport(b.dataset.supportId,b.querySelector("b").textContent)));
    }catch(e){status("v4SupportMsg","تعذر تحميل المحادثات: "+e.message,true);}
  }
  async function openSupport(id,title){
    currentConversation=id;$("v4SupportTitle").textContent=title;const selected=supportConversations.find(c=>c.id===id);$("v4SupportAssignee").value=selected?.assigned_to||"";$("v4SupportPriority").value=selected?.priority||"normal";
    try{
      const rows=await Mersal.v4.supportMessages(id),rendered=[];
      for(const m of rows){let links="";for(const a of (Array.isArray(m.attachments)?m.attachments:[])){try{const {data,error}=await Mersal.db.storage.from("support-attachments").createSignedUrl(a.path,3600);if(!error)links+='<p><a href="'+esc(data.signedUrl)+'" target="_blank" rel="noopener">'+esc(a.name||"مرفق")+'</a></p>';}catch(_){}}rendered.push(`<div class="v4-card"><div>${esc(m.body)}</div>${links}<div class="v4-muted">${new Date(m.created_at).toLocaleString("ar")}</div></div>`);}
      $("v4SupportMessages").innerHTML=rendered.join("")||'<div class="v4-muted">لا توجد رسائل بعد.</div>';
      await loadSupport();
    }catch(e){status("v4SupportMsg","تعذر تحميل الرسائل: "+e.message,true);}
  }
  async function assignSupport(){
    if(!currentConversation)return status("v4SupportMsg","اختر محادثة أولاً.",true);
    try{await Mersal.v4.assignSupport(currentConversation,$("v4SupportAssignee").value,$("v4SupportPriority").value);status("v4SupportMsg","تم تحديث الموظف المسؤول والأولوية.");await loadSupport();}
    catch(e){status("v4SupportMsg","تعذر تعيين المحادثة: "+e.message,true);}
  }
  async function sendSupport(){
    if(!currentConversation)return status("v4SupportMsg","اختر محادثة أولاً.",true);
    const body=$("v4SupportReply").value.trim(),files=[...($("v4SupportFiles").files||[])];if(!body&&!files.length)return;
    try{const attachments=[];for(const file of files)attachments.push(await Mersal.v4.supportUpload(currentConversation,file));await Mersal.v4.supportSend(currentConversation,body||"تم إرسال مرفق.",attachments);$("v4SupportReply").value="";$("v4SupportFiles").value="";await openSupport(currentConversation,$("v4SupportTitle").textContent);}
    catch(e){status("v4SupportMsg","تعذر إرسال الرسالة: "+e.message,true);}
  }
  async function closeSupport(){
    if(!currentConversation)return;
    try{await Mersal.v4.closeSupport(currentConversation);status("v4SupportMsg","تم إغلاق المحادثة.");currentConversation=null;await loadSupport();}
    catch(e){status("v4SupportMsg","تعذر إغلاق المحادثة: "+e.message,true);}
  }

  let dispatchCandidatesCache=[],dispatchZonesCache=[],dispatchMap=null,dispatchMarkers=[];
  function renderDispatchMode(){
    const mode=$("v4DispatchMode").value;
    $("v4DispatchLimitWrap").style.display=mode==="limited"?"block":"none";
    $("v4DispatchZonesWrap").style.display=mode==="zones"?"block":"none";
    $("v4DispatchCaptainsWrap").style.display=mode==="manual"?"block":"none";
  }
  async function ensureDispatchMap(){
    if(window.L)return;
    await new Promise((resolve,reject)=>{
      if(!document.querySelector('link[data-mersal-leaflet]')){const css=document.createElement("link");css.rel="stylesheet";css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";css.dataset.mersalLeaflet="1";document.head.appendChild(css);}
      const js=document.createElement("script");js.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";js.onload=resolve;js.onerror=()=>reject(new Error("تعذر تحميل مكتبة الخريطة"));document.head.appendChild(js);
    });
  }
  async function renderDispatchMap(){
    const el=$("v4DispatchMap");
    try{await ensureDispatchMap();if(!dispatchMap){dispatchMap=L.map(el).setView([31.5,34.47],12);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(dispatchMap);}
      dispatchMarkers.forEach(m=>m.remove());dispatchMarkers=[];
      const located=dispatchCandidatesCache.filter(c=>Number.isFinite(Number(c.latitude))&&Number.isFinite(Number(c.longitude)));
      located.forEach(c=>dispatchMarkers.push(L.marker([Number(c.latitude),Number(c.longitude)]).addTo(dispatchMap).bindPopup("<b>"+esc(c.full_name||"كابتن")+"</b><br>"+esc(c.phone||"")+"<br>متاح")));
      if(located.length)dispatchMap.fitBounds(L.featureGroup(dispatchMarkers).getBounds().pad(0.18));else dispatchMap.setView([31.5,34.47],12);
      setTimeout(()=>dispatchMap.invalidateSize(),120);
    }catch(e){el.innerHTML='<div style="padding:16px;color:#334">الخريطة غير متاحة حالياً. استخدم قائمة الكباتن أدناه.</div>';}
  }
  async function loadDispatch(){
    try{
      const d=await Mersal.api("dashboard"),orders=(d.orders||[]).filter(o=>o.status==="ready_for_pickup");
      $("v4DispatchOrder").innerHTML='<option value="">اختر طلباً معلّقاً</option>'+orders.map(o=>'<option value="'+esc(o.id)+'">#'+esc(o.order_number||String(o.id).slice(0,8))+' · '+esc(o.total||"")+' ₪ · '+esc(o.merchant_name||o.merchant?.name||"منشأة")+'</option>').join("");
      const [zones,captains]=await Promise.all([
        Mersal.db.from("delivery_zones").select("id,name").eq("is_active",true).order("name"),
        Mersal.v4.dispatchCandidates()
      ]);
      if(zones.error)throw zones.error;dispatchZonesCache=zones.data||[];dispatchCandidatesCache=captains||[];
      $("v4DispatchZones").innerHTML=dispatchZonesCache.map(z=>'<label class="v4-card"><input type="checkbox" data-dispatch-zone value="'+esc(z.id)+'"> '+esc(z.name)+'</label>').join("")||'<div class="v4-muted">لا توجد مناطق مفعلة.</div>';
      $("v4DispatchDirectCaptain").innerHTML='<option value="">اختر كابتناً متاحاً</option>'+dispatchCandidatesCache.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.full_name||c.phone||c.id)+'</option>').join("");
      $("v4DispatchCaptains").innerHTML=dispatchCandidatesCache.map(c=>'<label class="v4-card"><input type="checkbox" data-dispatch-captain value="'+esc(c.id)+'"> <b>'+esc(c.full_name||"كابتن")+'</b><div class="v4-muted">'+esc(c.phone||"")+' · '+(c.is_sharing?"موقع مباشر":"بدون مشاركة موقع")+'</div></label>').join("")||'<div class="v4-muted">لا يوجد كباتن متاحون حالياً. يجب على الكابتن تفعيل حالة التوفر.</div>';
      $("v4DispatchCandidates").innerHTML=dispatchCandidatesCache.map(c=>'<div class="v4-card"><b>'+esc(c.full_name||"كابتن")+'</b><div class="v4-muted">'+esc(c.phone||"")+' · '+(c.is_sharing?"موقع مباشر":"الموقع غير مشارك")+'</div></div>').join("");
      renderDispatchMode();await renderDispatchMap();status("v4DispatchMsg","تم تحديث الطلبات والكباتن المتاحين.");
    }catch(e){status("v4DispatchMsg","تعذر تحميل بيانات التوزيع: "+e.message,true);}
  }
  async function directAssignCaptain(){
    const orderId=$("v4DispatchOrder").value,captainId=$("v4DispatchDirectCaptain").value;
    if(!orderId||!captainId)return status("v4DispatchMsg","اختر الطلب والكابتن أولاً.",true);
    const btn=$("v4DispatchDirectAssign");btn.disabled=true;
    try{await Mersal.api("admin.assign_captain",{order_id:orderId,captain_id:captainId});status("v4DispatchMsg","تم إسناد الطلب مباشرة للكابتن.");await loadDispatch();}
    catch(e){status("v4DispatchMsg","تعذر الإسناد المباشر: "+e.message,true);}finally{btn.disabled=false;}
  }
  async function dispatchOrder(){
    const orderId=$("v4DispatchOrder").value,mode=$("v4DispatchMode").value;
    if(!orderId)return status("v4DispatchMsg","اختر الطلب أولاً.",true);
    const zoneIds=[...$("v4DispatchZones").querySelectorAll("input:checked")].map(x=>x.value);
    const captainIds=[...$("v4DispatchCaptains").querySelectorAll("input:checked")].map(x=>x.value);
    const limit=Number($("v4DispatchLimit").value||0);
    if(mode==="zones"&&!zoneIds.length)return status("v4DispatchMsg","اختر منطقة واحدة على الأقل.",true);
    if(mode==="manual"&&!captainIds.length)return status("v4DispatchMsg","اختر كابتناً واحداً على الأقل.",true);
    if(mode==="limited"&&!(limit>=1&&limit<=100))return status("v4DispatchMsg","أدخل عدداً بين 1 و100.",true);
    const btn=$("v4DispatchSubmit");btn.disabled=true;
    try{const result=await Mersal.api("admin.dispatch_order",{order_id:orderId,mode,limit:mode==="limited"?limit:null,zone_ids:mode==="zones"?zoneIds:[],captain_ids:mode==="manual"?captainIds:[]});
      status("v4DispatchMsg","تم إرسال عروض التوصيل إلى "+Number(result?.notified_captains||0)+" كابتن.");await loadDispatch();
    }catch(e){status("v4DispatchMsg","تعذر إرسال الطلب: "+e.message,true);}finally{btn.disabled=false;}
  }
  async function loadHealth(){
    try{
      const d=await Mersal.v4.systemHealth();
      const cards=[
       ["قاعدة البيانات",d.database==="ok"?"متصلة":"غير متاحة"],
       ["الحسابات",Number(d.profiles_count||0)],
       ["الطلبات",Number(d.orders_count||0)],
       ["طلبات الشحن المعلقة",Number(d.pending_topups||0)],
       ["طلبات السحب المعلقة",Number(d.pending_withdrawals||0)],
       ["الكباتن المتاحون",Number(d.available_captains||0)],
       ["اشتراكات الإشعارات",Number(d.push_subscriptions||0)],
       ["الإشعارات غير المقروءة",Number(d.unread_notifications||0)],["منتجات منخفضة المخزون",Number(d.low_stock_products||0)]
      ];
      $("v4HealthSummary").innerHTML=cards.map(x=>'<div class="v4-card"><div class="v4-muted">'+esc(x[0])+'</div><strong>'+esc(x[1])+'</strong></div>').join("");
      $("v4HealthProviders").innerHTML=(d.providers||[]).map(p=>'<div class="v4-card"><b>'+esc(p.display_name||p.provider_key)+'</b><div class="v4-muted">'+esc(p.category||"")+' · '+esc(p.environment||"")+'</div><div>'+(p.is_enabled?"مفعّل":"معطّل")+' · '+esc(p.connection_status||"غير معروف")+'</div></div>').join("")||'<div class="v4-muted">لا توجد مزودات مسجلة.</div>';
      status("v4HealthMsg","آخر فحص: "+new Date(d.generated_at).toLocaleString("ar"));
    }catch(e){status("v4HealthMsg","تعذر قراءة مؤشرات النظام: "+e.message,true);}
  }
  async function loadProductMarkup(){
    try{
      const rows=await Mersal.v4.productsForMarkup();
      $("v4MarkupList").innerHTML=(rows||[]).map(p=>`<div class="v4-card"><b>${esc(p.name)}</b><div class="v4-muted">${esc(p.merchant_name||"منشأة")} · سعر المنشأة: ${Number(p.price||0).toFixed(2)} ₪ · ${p.is_available?"متاح":"موقوف"}</div><label>هامش المنصة بالشيكل</label><input type="number" min="0" max="1000" step="0.01" value="${Number(p.platform_markup||0)}" data-markup-value="${esc(p.id)}"><button data-markup-save="${esc(p.id)}">حفظ الهامش</button></div>`).join("")||'<div class="v4-muted">لا توجد منتجات.</div>';
      $("v4MarkupList").querySelectorAll("[data-markup-save]").forEach(b=>b.addEventListener("click",()=>saveProductMarkup(b.dataset.markupSave)));
      status("v4MarkupMsg","تم تحميل "+(rows||[]).length+" منتجاً.");
    }catch(e){status("v4MarkupMsg","تعذر تحميل المنتجات: "+e.message,true);}
  }
  async function saveProductMarkup(id){
    const input=$("v4MarkupList").querySelector('[data-markup-value="'+CSS.escape(id)+'"]');
    const markup=Number(input?.value),reason=$("v4MarkupReason").value.trim();
    if(!Number.isFinite(markup)||markup<0||markup>1000)return status("v4MarkupMsg","أدخل هامشاً صحيحاً بين 0 و1000 شيكل.",true);
    if(reason.length<4)return status("v4MarkupMsg","اكتب سبب تعديل الهامش.",true);
    try{await Mersal.v4.setProductMarkup(id,markup,reason);status("v4MarkupMsg","تم تحديث هامش المنتج.");await loadProductMarkup();}
    catch(e){status("v4MarkupMsg","تعذر تحديث الهامش: "+e.message,true);}
  }
  async function loadComplaints(){
    try{
      const rows=await Mersal.v4.adminComplaints();
      $("v4ComplaintsList").innerHTML=(rows||[]).map(c=>`<div class="v4-card"><div class="v4-actions"><b>${esc(c.category)} · ${esc(c.status)}</b><span class="v4-muted">${new Date(c.created_at).toLocaleString("ar")}</span></div><p>المبلّغ: ${esc(c.reporter_name||c.reporter_id)} · رقم الشكوى: ${esc(c.id)}</p><p>الطلب: ${esc(c.order_id||"شكوى عامة")}</p><p>${esc(c.description)}</p><p class="v4-muted">الطرف المستهدف: ${esc(c.target_name||"غير محدد")}</p><textarea rows="2" data-complaint-resolution="${esc(c.id)}" placeholder="اكتب القرار أو الإجراء المتخذ"></textarea><div class="v4-actions"><button data-complaint-resolve="${esc(c.id)}" data-status="resolved">اعتماد الحل</button><button class="secondary" data-complaint-resolve="${esc(c.id)}" data-status="rejected">رفض الشكوى</button></div><small class="v4-muted">${esc(c.resolution||"لا يوجد قرار مسجل")}</small></div>`).join("")||'<div class="v4-muted">لا توجد شكاوى حالياً.</div>';
      $("v4ComplaintsList").querySelectorAll("[data-complaint-resolve]").forEach(b=>b.addEventListener("click",()=>resolveComplaint(b.dataset.complaintResolve,b.dataset.status)));
      status("v4ComplaintsMsg","تم تحميل "+(rows||[]).length+" شكوى.");
    }catch(e){status("v4ComplaintsMsg","تعذر تحميل الشكاوى: "+e.message,true);}
  }
  async function resolveComplaint(id,nextStatus){
    const input=$("v4ComplaintsList").querySelector('[data-complaint-resolution="'+CSS.escape(id)+'"]'),resolution=input?.value.trim();
    if(!resolution||resolution.length<4)return status("v4ComplaintsMsg","اكتب قراراً واضحاً قبل اعتماد الشكوى.",true);
    try{await Mersal.v4.resolveComplaint(id,nextStatus,resolution);status("v4ComplaintsMsg","تم تحديث الشكوى.");await loadComplaints();}
    catch(e){status("v4ComplaintsMsg","تعذر تحديث الشكوى: "+e.message,true);}
  }
  async function loadReleases(){
    try{
      const rows=await Mersal.v4.adminReleases();
      $("v4ReleaseList").innerHTML=rows.map(r=>`<div class="v4-card"><b>${esc(r.title)} · ${esc(r.version)}</b><div class="v4-muted">${esc(r.target_portal)} · ${esc(r.status)} · ${r.mandatory?"إلزامي":"اختياري"}</div><div>${esc(r.release_notes)}</div><div class="v4-muted">${r.deployment_ready?"تم التحقق من النشر":"لم يتم التحقق من النشر بعد"}</div></div>`).join("")||'<div class="v4-card">لا توجد إصدارات بعد.</div>';
    }catch(e){status("v4ReleaseMsg","تعذر تحميل الإصدارات: "+e.message,true);}
  }
  async function createRelease(){
    const payload={
      target_portal:$("v4ReleasePortal").value,version:$("v4ReleaseVersion").value.trim(),
      minimum_version:$("v4ReleaseMin").value.trim()||null,title:$("v4ReleaseTitle").value.trim(),
      release_notes:$("v4ReleaseNotes").value.trim(),mandatory:$("v4ReleaseMandatory").checked,
      deployment_ready:false,deployment_url:null
    };
    if(!payload.version||!payload.title)return status("v4ReleaseMsg","أدخل رقم الإصدار وعنوانه.",true);
    try{await Mersal.v4.createRelease(payload);status("v4ReleaseMsg","تم إنشاء مسودة الإصدار. لن يتم فرض التحديث قبل التحقق من نشر Vercel.");await loadReleases();}
    catch(e){status("v4ReleaseMsg","تعذر إنشاء الإصدار: "+e.message,true);}
  }

  const providerObserver=new MutationObserver(()=>attachProviderPreflight());providerObserver.observe(document.body,{childList:true,subtree:true});
  let permissionUsersLoaded=false;
  function attachProviderPreflight(){
    const save=$("providerSave"),id=$("providerId");
    if(!save||!id||$("v4ProviderPreflight"))return;
    const btn=document.createElement("button");btn.type="button";btn.id="v4ProviderPreflight";btn.className="secondary";btn.textContent="فحص إعدادات المزود";
    save.insertAdjacentElement("afterend",btn);
    const note=document.createElement("p");note.id="v4ProviderPreflightMsg";note.className="v4-muted";btn.insertAdjacentElement("afterend",note);
    btn.onclick=async()=>{if(!id.value.trim()){note.textContent="أدخل معرّف المزود أولاً.";return;}btn.disabled=true;try{const r=await Mersal.v4.providerPreflight(id.value.trim());note.textContent=(r?.message||"تم فحص الإعدادات.")+" هذا الفحص لا يثبت نجاح الاتصال الخارجي أو الدفع.";note.style.color=r?.configuration_ready?"#6fcf97":"#e6b66c";}catch(e){note.textContent=e.message;note.style.color="#d97757";}finally{btn.disabled=false;}};
  }
  const observer=new MutationObserver(()=>{if($("app")&&!$("app").classList.contains("hidden")){setup();attachProviderPreflight();if(!permissionUsersLoaded){permissionUsersLoaded=true;loadPermissionUsers();}}});
  window.addEventListener("DOMContentLoaded",()=>{const app=$("app");if(app)observer.observe(app,{attributes:true,attributeFilter:["class"]});setup();});
  window.addEventListener("load",()=>setTimeout(()=>{setup();attachProviderPreflight();if($("app")&&!$("app").classList.contains("hidden")&&!permissionUsersLoaded){permissionUsersLoaded=true;loadPermissionUsers();}},250));
})();