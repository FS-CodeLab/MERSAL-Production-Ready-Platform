(() => {
 const $=id=>document.getElementById(id);
 function toast(text,error=false){const el=$("transferMsg");if(el){el.textContent=text;el.classList.remove("hidden","error","success");el.classList.add(error?"error":"success");}}
 function confirmTransfer(name,amount){
  return new Promise(resolve=>{
   const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;z-index:100007;background:#020a16dd;display:flex;align-items:center;justify-content:center;padding:18px";
   modal.innerHTML='<div style="width:min(440px,100%);background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:20px"><h3>تأكيد التحويل الداخلي</h3><p>سيتم تحويل <b>'+amount.toFixed(2)+' شيكل</b> إلى:</p><p style="font-size:18px"><b>'+String(name||"مستخدم مِرسال").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))+'</b></p><p class="muted">تحقق من الاسم قبل تأكيد العملية. التحويل بعد تنفيذه لا يمكن التراجع عنه إلا بعملية عكس معتمدة.</p><div style="display:flex;gap:8px"><button id="m27TransferConfirm">تأكيد التحويل</button><button id="m27TransferCancel" class="secondary">رجوع</button></div></div>';
   document.body.appendChild(modal);const finish=v=>{modal.remove();resolve(v);};modal.querySelector("#m27TransferConfirm").onclick=()=>finish(true);modal.querySelector("#m27TransferCancel").onclick=()=>finish(false);
  });
 }
 window.transfer=async()=>{
  try{
   const phone=Mersal.normalizePhone($("transferPhone")?.value||""),amount=Number($("transferAmount")?.value),note=$("transferNote")?.value?.trim()||"";
   if(!phone||!(amount>0))throw new Error("أدخل رقم جوال صحيحاً ومبلغاً أكبر من صفر");
   const found=await Mersal.api("wallet.lookup_recipient",{phone});
   if(!found?.user_id)throw new Error("لم نعثر على مستفيد لديه محفظة نشطة");
   const {data:{user}}=await Mersal.db.auth.getUser();if(found.user_id===user?.id)throw new Error("لا يمكنك التحويل إلى محفظتك نفسها");
   if(!await confirmTransfer(found.full_name,amount))return;
   const result=await Mersal.api("wallet.transfer",{phone,amount,note,expected_recipient_id:found.user_id,idempotency_key:crypto.randomUUID()});
   toast(result?.message||"تم تنفيذ التحويل بنجاح.");
   $("transferPhone").value="";$("transferAmount").value="";if($("transferNote"))$("transferNote").value="";
   if(window.refresh)await window.refresh();
  }catch(e){toast(e.message||"تعذر تنفيذ التحويل",true);}
 };
})();