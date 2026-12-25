(() => {
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let pending=null;
  function ensure(){
    let m=document.getElementById("mersalAdminReviewModal");if(m)return m;
    m=document.createElement("div");m.id="mersalAdminReviewModal";
    m.style.cssText="display:none;position:fixed;inset:0;z-index:100000;background:rgba(2,10,22,.84);padding:18px;align-items:center;justify-content:center";
    m.innerHTML='<div style="width:min(520px,100%);background:#10243d;color:#fff;border:1px solid #c7aa67;border-radius:18px;padding:20px"><h3 id="mersalReviewTitle">مراجعة مالية</h3><p id="mersalReviewDescription" class="muted"></p><div id="mersalReviewRefWrap" style="display:none"><label>مرجع الدفع الخارجي (إلزامي)</label><input id="mersalReviewRef" autocomplete="off" placeholder="رقم مرجع مزود الدفع"></div><label>سبب / ملاحظة المراجعة</label><textarea id="mersalReviewReason" rows="3" placeholder="اكتب سبباً واضحاً"></textarea><div id="mersalReviewError" class="notice hidden"></div><div style="display:flex;gap:8px;margin-top:14px"><button id="mersalReviewSubmit">تأكيد الإجراء</button><button id="mersalReviewCancel" class="secondary">إلغاء</button></div></div>';
    document.body.appendChild(m);
    document.getElementById("mersalReviewCancel").onclick=close;
    document.getElementById("mersalReviewSubmit").onclick=submit;
    return m;
  }
  function open(kind,id,approve){
    const m=ensure();pending={kind,id,approve,role:arguments[3]};
    document.getElementById("mersalReviewTitle").textContent=kind==="topup"?(approve?"اعتماد طلب شحن":"رفض طلب شحن"):kind==="withdrawal"?(approve?"اعتماد وتنفيذ طلب سحب":"رفض طلب سحب"):(approve?"اعتماد طلب الانضمام":"رفض طلب الانضمام");
    document.getElementById("mersalReviewDescription").textContent=kind==="withdrawal"&&approve?"سيتم اعتماد الطلب ثم تسجيل الدفع فقط بعد إدخال مرجع حقيقي من مزود الدفع.":kind==="application"?"سيتم تحديث حالة طلب الحساب المهني وتسجيل القرار.":"سيتم تسجيل القرار في سجل التدقيق.";
    document.getElementById("mersalReviewRefWrap").style.display=kind==="withdrawal"&&approve?"block":"none";
    document.getElementById("mersalReviewRef").value="";
    document.getElementById("mersalReviewReason").value="";
    document.getElementById("mersalReviewError").classList.add("hidden");
    document.getElementById("mersalReviewSubmit").disabled=false;
    m.style.display="flex";
  }
  function close(){const m=document.getElementById("mersalAdminReviewModal");if(m)m.style.display="none";pending=null;}
  async function submit(){
    if(!pending)return;
    const reason=document.getElementById("mersalReviewReason").value.trim();
    const reference=document.getElementById("mersalReviewRef").value.trim();
    const error=document.getElementById("mersalReviewError"),btn=document.getElementById("mersalReviewSubmit");
    if(reason.length<5&&!(pending.kind==="application"&&pending.approve)){error.textContent="اكتب سبباً واضحاً لا يقل عن 5 أحرف.";error.classList.remove("hidden");return;}
    if(pending.kind==="withdrawal"&&pending.approve&&reference.length<4){error.textContent="مرجع الدفع الخارجي إلزامي لإتمام السحب.";error.classList.remove("hidden");return;}
    btn.disabled=true;
    try{
      if(pending.kind==="application"){
        const {error:e}=await Mersal.db.rpc("admin_review_professional_application",{p_user_id:pending.id,p_role:pending.role,p_approve:pending.approve,p_reason:reason||null});
        if(e)throw e;
      }else if(pending.kind==="topup"){
        const {error:e}=await Mersal.db.rpc("admin_review_topup",{p_request_id:pending.id,p_approve:pending.approve,p_note:reason});
        if(e)throw e;
      }else if(pending.approve){
        const {error:e1}=await Mersal.db.rpc("admin_review_withdrawal",{p_request_id:pending.id,p_action:"approve",p_note:reason});
        if(e1)throw e1;
        const {error:e2}=await Mersal.db.rpc("admin_complete_withdrawal",{p_request_id:pending.id,p_provider_reference:reference});
        if(e2)throw e2;
      }else{
        const {error:e}=await Mersal.db.rpc("admin_review_withdrawal",{p_request_id:pending.id,p_action:"reject",p_note:reason});
        if(e)throw e;
      }
      close();
      const a=document.getElementById("alert");if(a){a.textContent="تم تنفيذ القرار وتسجيله في سجل التدقيق.";a.classList.remove("hidden","error");}
      if(typeof window.refresh==="function")await window.refresh();
    }catch(e){error.textContent=e.message||"تعذر تنفيذ العملية";error.classList.remove("hidden");btn.disabled=false;}
  }
  window.reviewApplication=(userId,role,approved)=>open("application",userId,approved===true,role);
  window.__reviewApplicationV4=(userId,role,approved)=>open("application",userId,approved===true,role);
  window.__reviewTopupV4=(id,approved)=>open("topup",id,approved===true);
  window.__reviewWithdrawalV4=(id,paid)=>open("withdrawal",id,paid===true);
  window.openReceipt=async(encodedPath)=>{
    try{
      const path=decodeURIComponent(encodedPath||"");if(!path)throw new Error("لا يوجد مرفق إيصال لهذا الطلب");
      const {data,error}=await Mersal.db.storage.from("topup-receipts").createSignedUrl(path,3600);if(error)throw error;
      const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;z-index:100005;background:#020a16dd;display:flex;align-items:center;justify-content:center;padding:18px";
      modal.innerHTML='<div style="width:min(420px,100%);background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:20px"><h3>إيصال الشحن</h3><p>الرابط مؤقت وصالح لمدة ساعة.</p><a href="'+String(data.signedUrl).replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'" target="_blank" rel="noopener">فتح الإيصال في نافذة جديدة</a><div style="margin-top:16px"><button id="mersalReceiptClose">إغلاق</button></div></div>';
      document.body.appendChild(modal);modal.querySelector("#mersalReceiptClose").onclick=()=>modal.remove();
    }catch(e){const a=document.getElementById("alert");if(a){a.textContent=e.message;a.classList.remove("hidden");a.classList.add("error");}}
  };
  window.reviewTopup=(id,approved)=>open("topup",id,approved===true);
  window.reviewWithdrawal=(id,paid)=>open("withdrawal",id,paid===true);
})();