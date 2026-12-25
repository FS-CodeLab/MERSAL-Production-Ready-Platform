(() => {
 const version="4.0.0";
 let waitingWorker=null;
 const path=location.pathname.toLowerCase();
 const portal=path.includes("/captain/")?"captain":path.includes("/business/")?"merchant":path.includes("/admin/")?"admin":"citizen";
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function show(title,body,mandatory=false,url=""){
  let box=document.getElementById("mersalPwaUpdate");if(!box){box=document.createElement("div");box.id="mersalPwaUpdate";box.style.cssText="position:fixed;inset:0;z-index:100001;background:rgba(3,12,25,.86);display:flex;align-items:center;justify-content:center;padding:18px";document.body.appendChild(box);}
  box.innerHTML='<div style="max-width:440px;width:100%;background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:22px"><h3>'+esc(title)+'</h3><p>'+esc(body)+'</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button id="mersalPwaUpdateNow">تحديث الآن</button>'+(mandatory?"":'<button id="mersalPwaLater" class="secondary">لاحقاً</button>')+'</div></div>';
  document.getElementById("mersalPwaUpdateNow").onclick=()=>{if(url){location.href=url;return;}if(waitingWorker){waitingWorker.postMessage({type:"SKIP_WAITING"});}else if(navigator.serviceWorker?.controller){location.reload();}else location.reload();};
  document.getElementById("mersalPwaLater")?.addEventListener("click",()=>box.remove());
 }
 function semver(v){return String(v||"0").split(".").map(x=>Number(x)||0);}
 function greater(a,b){const x=semver(a),y=semver(b);for(let i=0;i<3;i++){if((x[i]||0)>(y[i]||0))return true;if((x[i]||0)<(y[i]||0))return false;}return false;}
 async function checkRelease(){
  if(!window.Mersal?.v4)return;
  try{
   const r=await Mersal.v4.currentRelease(portal);if(!r)return;
   if(r.mandatory&&r.minimum_version&&greater(r.minimum_version,version)){
    show("تحديث إلزامي لمِرسال","يتطلب هذا الإصدار تحديث التطبيق إلى "+r.version+" قبل المتابعة.",true,r.deployment_url||"");return;
   }
   if(greater(r.version,version))show("تحديث جديد لمِرسال",r.title+" — "+(r.release_notes||"يتوفر إصدار جديد."),false,r.deployment_url||"");
  }catch(_){}
 }
 if("serviceWorker" in navigator){
  navigator.serviceWorker.register("/sw.js",{scope:"/"}).then(reg=>{
   if(reg.waiting){waitingWorker=reg.waiting;show("تحديث جاهز","يتوفر إصدار جديد من ملفات التطبيق.",false);}
   reg.addEventListener("updatefound",()=>{
    const worker=reg.installing;if(!worker)return;
    worker.addEventListener("statechange",()=>{if(worker.state==="installed"&&navigator.serviceWorker.controller){waitingWorker=worker;show("تحديث جاهز","تم تجهيز نسخة جديدة من مِرسال. أعد تحميل التطبيق لتطبيقها.",false);}});
   });
  }).catch(()=>{});
  navigator.serviceWorker.addEventListener("controllerchange",()=>location.reload());
 }
 checkRelease();
})();