(() => {
 const $=id=>document.getElementById(id);let watchId=null,lastSent=0,available=false,sharing=false;
 function say(text,error=false){const el=$("mersalCaptainLocationStatus");if(!el)return;el.textContent=text;el.classList.remove("hidden","error","success");el.classList.add(error?"error":"success");}
 function render(){
  if($("mersalCaptainAvailability"))$("mersalCaptainAvailability").checked=available;
  if($("mersalCaptainShare"))$("mersalCaptainShare").checked=sharing;
  if($("mersalCaptainShare"))$("mersalCaptainShare").disabled=!available;
 }
 function stopWatch(){if(watchId!==null&&navigator.geolocation)navigator.geolocation.clearWatch(watchId);watchId=null;}
 async function startWatch(){
  if(!navigator.geolocation)throw new Error("المتصفح لا يدعم تحديد الموقع");
  if(!available)throw new Error("فعّل حالة التوفر أولاً");
  if(!sharing)return;
  stopWatch();
  watchId=navigator.geolocation.watchPosition(async pos=>{
   const now=Date.now();if(now-lastSent<30000)return;lastSent=now;
   try{await Mersal.v4.updateCaptainLocation(pos.coords.latitude,pos.coords.longitude,pos.coords.accuracy);say("مشاركة الموقع مفعّلة أثناء التوفر.");}
   catch(e){say(e.message||"تعذر تحديث الموقع.",true);}
  },err=>say(err.code===1?"لم تسمح بمشاركة الموقع.":"تعذر تحديد الموقع حالياً.",true),{enableHighAccuracy:true,maximumAge:15000,timeout:15000});
 }
 async function load(){
  try{const d=await Mersal.v4.captainAvailability();available=!!d.is_available;sharing=!!d.is_sharing;render();if(sharing)await startWatch();}
  catch(e){say(e.message||"تعذر تحميل حالة التوفر.",true);}
 }
 function setup(){
  if($("mersalCaptainLocationPanel"))return;const home=$("home");if(!home)return;
  const panel=document.createElement("section");panel.id="mersalCaptainLocationPanel";panel.className="card";panel.style.marginTop="16px";
  panel.innerHTML='<h3>التوفر ومشاركة الموقع</h3><label style="display:flex;gap:10px;align-items:center"><input id="mersalCaptainAvailability" type="checkbox"> متاح لاستقبال طلبات التوصيل</label><label style="display:flex;gap:10px;align-items:center;margin-top:10px"><input id="mersalCaptainShare" type="checkbox" disabled> مشاركة موقعي مع الإدارة أثناء التوفر</label><p class="muted">مشاركة الموقع اختيارية. لا يتم تحديث موقعك إلا بعد موافقتك، ويظهر للإدارة أثناء التوفر فقط.</p><p id="mersalCaptainLocationStatus" class="notice hidden"></p>';
  home.appendChild(panel);
  $("mersalCaptainAvailability").onchange=async e=>{
   try{await Mersal.v4.setCaptainAvailability(e.target.checked);available=e.target.checked;if(!available){sharing=false;stopWatch();await Mersal.v4.clearCaptainLocation();}render();say(available?"أصبحت متاحاً لاستقبال الطلبات.":"تم إيقاف استقبال الطلبات.");}
   catch(err){e.target.checked=available;say(err.message,true);}
  };
  $("mersalCaptainShare").onchange=async e=>{
   try{if(e.target.checked&&!available)throw new Error("فعّل حالة التوفر أولاً");sharing=e.target.checked;if(sharing){await startWatch();say("تم تفعيل مشاركة الموقع. اسمح للمتصفح بالوصول إلى الموقع.");}else{stopWatch();await Mersal.v4.clearCaptainLocation();say("تم إيقاف مشاركة الموقع.");}render();}
   catch(err){sharing=false;stopWatch();e.target.checked=false;render();say(err.message,true);}
  };
  load();
 }
 const base=window.refresh;if(typeof base==="function")window.refresh=async function(){const r=await base.apply(this,arguments);await load();return r;};
 window.addEventListener("DOMContentLoaded",setup);window.addEventListener("load",()=>setTimeout(setup,300));
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stopWatch();else if(sharing)startWatch().catch(e=>say(e.message,true));});
})();