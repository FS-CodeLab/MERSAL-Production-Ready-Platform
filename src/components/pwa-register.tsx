"use client";
import {useEffect,useState} from "react";
type InstallPromptEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:"accepted"|"dismissed"}>};
export function PwaRegister(){
 const [installEvent,setInstallEvent]=useState<InstallPromptEvent|null>(null);
 const [installing,setInstalling]=useState(false);
 useEffect(()=>{
  let active=true;let reloading=false;
  const reloadOnce=()=>{if(reloading)return;reloading=true;window.location.reload();};
  let registration:ServiceWorkerRegistration|undefined;
  const onControllerChange=()=>reloadOnce();
  if("serviceWorker"in navigator){
   navigator.serviceWorker.addEventListener("controllerchange",onControllerChange);
   void navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).then(async value=>{
    registration=value;
    await registration.update().catch(()=>{});
    if(registration.waiting)registration.waiting.postMessage({type:"SKIP_WAITING"});
   }).catch(()=>{});
  }
  const checkVersion=async()=>{
   try{
    const response=await fetch("/api/version",{cache:"no-store",headers:{"Cache-Control":"no-cache"}});
    if(!response.ok)return;
    const payload=await response.json() as {version?:string};
    const version=String(payload.version||"");
    if(!version||!active)return;
    const key="mersal-installed-version";
    const previous=window.localStorage.getItem(key);
    if(!previous){window.localStorage.setItem(key,version);return;}
    if(previous!==version){
     window.localStorage.setItem(key,version);
     if(registration){await registration.update().catch(()=>{});if(registration.waiting)registration.waiting.postMessage({type:"SKIP_WAITING"});}
     reloadOnce();
    }
   }catch{}
  };
  void checkVersion();
  const interval=window.setInterval(()=>void checkVersion(),90000);
  const onFocus=()=>{if(document.visibilityState==="visible")void checkVersion();};
  document.addEventListener("visibilitychange",onFocus);
  const capture=(event:Event)=>{event.preventDefault();setInstallEvent(event as InstallPromptEvent);};
  window.addEventListener("beforeinstallprompt",capture);
  return()=>{active=false;window.clearInterval(interval);document.removeEventListener("visibilitychange",onFocus);window.removeEventListener("beforeinstallprompt",capture);if("serviceWorker"in navigator)navigator.serviceWorker.removeEventListener("controllerchange",onControllerChange);};
 },[]);
 async function install(){
  if(!installEvent)return;
  setInstalling(true);
  try{await installEvent.prompt();await installEvent.userChoice;setInstallEvent(null);}
  finally{setInstalling(false);}
 }
 return installEvent?<button type="button" className="pwa-install-button" onClick={install} disabled={installing}>{installing?"جارٍ التثبيت...":"تثبيت تطبيق مِرسال"}</button>:null;
}
