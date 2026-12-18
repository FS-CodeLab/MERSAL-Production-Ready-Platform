"use client";
import {useEffect,useState} from "react";
function base64ToBytes(value:string){
  const padding="=".repeat((4-value.length%4)%4);
  const raw=atob((value+padding).replace(/-/g,"+").replace(/_/g,"/"));
  return Uint8Array.from([...raw].map(char=>char.charCodeAt(0)));
}
export function PushNotificationControl(){
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [enabled,setEnabled]=useState(false);
  const [permission,setPermission]=useState<NotificationPermission>("default");
  function refreshPermission(){
    if(!("Notification" in window)){setMessage("هذا المتصفح لا يدعم إشعارات الويب.");return;}
    setPermission(Notification.permission);
    setMessage(Notification.permission==="granted"?"إذن الإشعارات مسموح. يمكنك تفعيل الاشتراك الآن.":Notification.permission==="denied"?"الإذن مرفوض من المتصفح. غيّر إعداد الموقع إلى سماح ثم اضغط تحديث الحالة.":"لم يُحسم الإذن بعد. اضغط تفعيل الإشعارات لعرض طلب السماح.");
  }
  useEffect(()=>{
    let active=true;
    if("Notification" in window)setPermission(Notification.permission);
    if("serviceWorker" in navigator)navigator.serviceWorker.ready.then(registration=>registration.pushManager.getSubscription()).then(subscription=>{if(active&&subscription)setEnabled(true);}).catch(()=>{});
    return()=>{active=false;};
  },[]);
  async function enable(){
    setBusy(true);setMessage("");
    try{
      if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window))throw new Error("متصفحك لا يدعم إشعارات تطبيق مِرسال.");
      let permissionValue=Notification.permission;
      if(permissionValue==="denied"){
        setPermission(permissionValue);
        throw new Error("الإشعارات محظورة من إعدادات الموقع. في Chrome: اضغط رمز الإعدادات بجانب عنوان الموقع، ثم إعدادات الموقع، ثم الإشعارات واختر سماح. أعد تحميل الصفحة واضغط «تحديث حالة الإذن».");
      }
      if(permissionValue==="default")permissionValue=await Notification.requestPermission();
      setPermission(permissionValue);
      if(permissionValue!=="granted")throw new Error("لم تمنح إذن الإشعارات. اسمح بها من إعدادات الموقع ثم حاول مجددًا.");
      const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if(!publicKey)throw new Error("لم يتم إعداد مفتاح الإشعارات العام على الخادم.");
      const registration=await navigator.serviceWorker.ready;
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64ToBytes(publicKey)});
      const response=await fetch("/api/push/subscribe",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({subscription:subscription.toJSON()})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||"تعذر حفظ اشتراك الإشعارات.");
      setEnabled(true);setMessage("تم حفظ اشتراك الإشعارات لهذا الجهاز. يعتمد وصول التنبيهات الفعلية أيضًا على اكتمال إعداد خادم الإرسال.");
    }catch(error){setMessage(error instanceof Error?error.message:"تعذر تفعيل الإشعارات.");}
    finally{setBusy(false);}
  }
  async function disable(){
    setBusy(true);setMessage("");
    try{
      const registration=await navigator.serviceWorker.ready;
      const subscription=await registration.pushManager.getSubscription();
      if(subscription){
        const response=await fetch("/api/push/subscribe",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({endpoint:subscription.endpoint})});
        if(!response.ok)throw new Error("تعذر إلغاء اشتراك الخادم.");
        await subscription.unsubscribe();
      }
      setEnabled(false);setMessage("تم إيقاف اشتراك إشعارات هذا الجهاز.");
    }catch(error){setMessage(error instanceof Error?error.message:"تعذر إيقاف الإشعارات.");}
    finally{setBusy(false);}
  }
  const permissionLabel=permission==="granted"?"الإذن مسموح":permission==="denied"?"الإذن محظور":"بانتظار الإذن";
  return <section className="panel-card device-permission-card"><div><span className="eyebrow">ابقَ على اتصال</span><h3>إشعارات مِرسال</h3><p className="muted">تنبيهات الطلبات وحالة التوصيل والحركات المهمة. يلزم السماح من المتصفح، كما يلزم اكتمال إعداد خادم الإرسال حتى تصل التنبيهات الفعلية.</p><small className="permission-state">حالة إذن المتصفح: {permissionLabel}</small></div><div className="permission-actions"><button className="btn btn-primary" type="button" disabled={busy} onClick={enabled?disable:enable}>{busy?"جارٍ التنفيذ...":enabled?"إيقاف إشعارات هذا الجهاز":permission==="denied"?"عرض تعليمات السماح":"تفعيل الإشعارات"}</button><button className="btn btn-secondary" type="button" disabled={busy} onClick={refreshPermission}>تحديث حالة الإذن</button></div>{message&&<p className="form-hint" role="status">{message}</p>}</section>;
}
export function LocationShareControl(){
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [coords,setCoords]=useState<{latitude:number;longitude:number;accuracy:number}|null>(null);
  async function share(){
    setBusy(true);setMessage("");
    try{
      if(!("geolocation" in navigator))throw new Error("تحديد الموقع غير مدعوم في هذا المتصفح.");
      const position=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000,maximumAge:10000}));
      const point={latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy};
      const {createSupabaseBrowserClient}=await import("@/lib/supabase/browser");
      const supabase=createSupabaseBrowserClient();
      const {data:{user}}=await supabase.auth.getUser();
      if(!user)throw new Error("انتهت الجلسة. سجّل الدخول مجددًا.");
      const {error}=await supabase.from("user_location_shares").upsert({user_id:user.id,latitude:point.latitude,longitude:point.longitude,accuracy_meters:point.accuracy,captured_at:new Date().toISOString(),expires_at:new Date(Date.now()+24*60*60*1000).toISOString()});
      if(error)throw new Error(error.message);
      setCoords(point);setMessage("تمت مشاركة موقعك الحالي لمدة 24 ساعة. يمكنك إلغاء المشاركة في أي وقت.");
    }catch(error){
      const code=(error as GeolocationPositionError)?.code;
      setMessage(code===1?"لم تمنح إذن الموقع. اسمح بالوصول للموقع من إعدادات الجهاز والمتصفح.":error instanceof Error?error.message:"تعذر تحديد الموقع.");
    }finally{setBusy(false);}
  }
  async function revoke(){
    setBusy(true);
    try{
      const {createSupabaseBrowserClient}=await import("@/lib/supabase/browser");
      const supabase=createSupabaseBrowserClient();
      const {data:{user}}=await supabase.auth.getUser();
      if(user){const {error}=await supabase.from("user_location_shares").delete().eq("user_id",user.id);if(error)throw error;}
      setCoords(null);setMessage("تم إلغاء مشاركة موقعك.");
    }catch(error){setMessage(error instanceof Error?error.message:"تعذر إلغاء مشاركة الموقع.");}
    finally{setBusy(false);}
  }
  return <section className="panel-card device-permission-card"><div><span className="eyebrow">صلاحيات الجهاز</span><h3>مشاركة موقعي الحالي</h3><p className="muted">لا نطلب موقعك إلا عند ضغطك على الزر. تحفظ آخر نقطة لمدة 24 ساعة، ويمكنك إلغاء المشاركة فورًا.</p>{coords&&<small>دقة تقريبية: {Math.round(coords.accuracy)} متر • {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}</small>}</div><div className="permission-actions"><button type="button" className="btn btn-primary" disabled={busy} onClick={share}>{busy?"جارٍ تحديد الموقع...":"السماح وتحديد موقعي"}</button>{coords&&<button type="button" className="btn btn-secondary" disabled={busy} onClick={revoke}>إلغاء المشاركة</button>}</div>{message&&<p className="form-hint" role="status">{message}</p>}</section>;
}
