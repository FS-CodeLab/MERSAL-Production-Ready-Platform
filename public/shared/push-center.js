(() => {
 if(location.pathname.includes("/admin/"))return;
 const $=id=>document.getElementById(id);
 function base64ToBytes(base64){const padding="=".repeat((4-base64.length%4)%4);const raw=atob((base64+padding).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));}
 function setup(){
  if($("mersalPushCenter"))return;const app=$("app");if(!app)return;
  const panel=document.createElement("section");panel.id="mersalPushCenter";panel.className="card";panel.style.marginTop="16px";
  panel.innerHTML='<h3>إشعارات مِرسال</h3><p>فعّل الإشعارات على هذا الجهاز لتلقي تحديثات الطلبات والتنبيهات عند تهيئة خدمة الإرسال.</p><button id="mersalPushEnable">تفعيل إشعارات هذا الجهاز</button><p id="mersalPushStatus" class="notice hidden"></p>';
  app.appendChild(panel);
  $("mersalPushEnable").onclick=enable;
 }
 async function enable(){
  const btn=$("mersalPushEnable"),out=$("mersalPushStatus");
  const say=(t,e=false)=>{out.textContent=t;out.classList.remove("hidden","error");if(e)out.classList.add("error");};
  if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window))return say("هذا المتصفح لا يدعم إشعارات الويب. يمكنك استخدام إشعارات التطبيق داخل الصفحة.",true);
  btn.disabled=true;
  try{
   let permission=Notification.permission;if(permission==="default")permission=await Notification.requestPermission();
   if(permission!=="granted")throw new Error("لم يتم السماح بالإشعارات من إعدادات المتصفح");
   const config=await Mersal.v4.pushConfig();
   if(!config?.vapid_public_key)throw new Error("مزود Web Push غير مهيأ بعد. اطلب من الإدارة إعداد VAPID العام والخاص.");
   const registration=await navigator.serviceWorker.register("/sw.js",{scope:"/"});
   let subscription=await registration.pushManager.getSubscription();
   if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64ToBytes(config.vapid_public_key)});
   await Mersal.v4.savePushSubscription(subscription);
   say("تم تسجيل اشتراك هذا الجهاز. يلزم تفعيل خدمة الإرسال على الخادم حتى تصل الإشعارات الفعلية.");
  }catch(e){say(e.message||"تعذر تفعيل الإشعارات.",true);}
  finally{btn.disabled=false;}
 }
 window.addEventListener("DOMContentLoaded",setup);window.addEventListener("load",()=>setTimeout(setup,250));
})();