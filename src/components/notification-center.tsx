"use client";
import {useCallback,useEffect,useState} from "react";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
import type {RealtimeChannel} from "@supabase/supabase-js";
declare global{interface Window{webkitAudioContext?:typeof AudioContext}}
export function NotificationCenter(){
 const [sound,setSound]=useState(false);
 const play=useCallback(()=>{try{const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;const ctx=new Ctx();const osc=ctx.createOscillator();const gain=ctx.createGain();osc.type="sine";osc.frequency.setValueAtTime(880,ctx.currentTime);osc.frequency.exponentialRampToValueAtTime(660,ctx.currentTime+.16);gain.gain.setValueAtTime(.0001,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.12,ctx.currentTime+.02);gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.25);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.26);osc.onended=()=>void ctx.close();}catch{}},[]);
 const deliver=useCallback((title:string,body:string)=>{if(sound)play();if(document.hidden&&"Notification"in window&&Notification.permission==="granted")new Notification(title,{body,tag:"mersal-notification"});},[sound,play]);
 useEffect(()=>{
  setSound(window.localStorage.getItem("mersal-notification-sound")==="on");
  let active=true;let channel:RealtimeChannel|null=null;
  const supabase=createSupabaseBrowserClient();
  void supabase.auth.getUser().then(({data})=>{
   if(!active||!data.user)return;
   channel=supabase.channel("mersal-notifications-"+data.user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"user_notifications",filter:"user_id=eq."+data.user.id},payload=>{
    const row=payload.new as {title?:string;body?:string};
    deliver(row.title||"تنبيه من مِرسال",row.body||"لديك تحديث جديد.");
   }).subscribe();
  });
  return()=>{active=false;if(channel)void supabase.removeChannel(channel);};
 },[deliver]);
 async function enableSound(){window.localStorage.setItem("mersal-notification-sound","on");setSound(true);play();if("Notification"in window&&Notification.permission==="default")await Notification.requestPermission();}
 return <button className={"mersal-sound-toggle "+(sound?"enabled":"")} type="button" onClick={()=>void enableSound()} title="تفعيل صوت إشعارات مِرسال">{sound?"🔔 الصوت مفعّل":"♬ تفعيل صوت التنبيهات"}</button>;
}
