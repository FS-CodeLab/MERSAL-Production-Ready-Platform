"use client";
import {useEffect,useState} from "react";
function base64ToBytes(value:string){
  const padding="=".repeat((4-value.length%4)%4);
  const raw=atob((value+padding).replace(/-/g,"+").replace(/_/g,"/"));
  return Uint8Array.from([...raw].map(char=>char.charCodeAt(0)));
}
export function PushNotificationControl(){
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [enabled,setEnabled]=useState(false);
  useEffect(()=>{let active=true;if("serviceWorker" in navigator)navigator.serviceWorker.ready.then(registration=>registration.pushManager.getSubscription()).then(subscription=>{if(active&&subscription)setEnabled(true);}).catch(()=>{});return()=>{active=false;};},[]);
  async function enable(){
    setBusy(true);setMessage("");
    try{
      if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window))throw new Error("متصفحك لا يدعم إشعارات PWA.");
      const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if(!publicKey)throw new Error("لم يتم إعداد مفتاح إشعارات مِرسال على الخادم.");
      const permission=await Notification.requestPermission();
      if(permission!=="granted")throw new Error("لم تسمح بالإشعارات. فعّلها من إعدادات المتصفح.");
      const registration=await navigator.serviceWorker.ready;
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64ToBytes(publicKey)});
      const response=await fetch("/api/push/subscribe",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({subscription:subscription.toJSON()})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"تعذر حفظ الاشتراك.");
      setEnabled(true);setMessage("تم تفعيل إشعارات مِرسال على هذا الجهاز.");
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
      setEnabled(false);setMessage("تم إيقاف إشعارات هذا الجهاز.");
    }catch(error){setMessage(error instanceof Error?error.message:"تعذر إيقاف الإشعارات.");}
    finally{setBusy(false);}
  }
  return <section className="panel-card device-permission-card"><div><span className="eyebrow">ابقَ على اتصال</span><h3>إشعارات مِرسال</h3><p className="muted">تنبيهات الطلبات وحالة التوصيل والحركات المهمة، حتى عند إغلاق التطبيق بعد تثبيته والسماح بالإشعارات.</p></div><button className="btn btn-primary" type="button" disabled={busy} onClick={enabled?disable:enable}>{busy?"جارٍ التنفيذ...":enabled?"إيقاف إشعارات هذا الجهاز":"تفعيل الإشعارات"}</button>{message&&<p className="form-hint" role="status">{message}</p>}</section>;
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
