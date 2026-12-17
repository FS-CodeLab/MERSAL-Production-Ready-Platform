"use client";
import {useEffect,useState} from "react";
type InstallPromptEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:"accepted"|"dismissed"}>};
export function PwaRegister(){
 const [installEvent,setInstallEvent]=useState<InstallPromptEvent|null>(null);
 const [installing,setInstalling]=useState(false);
 useEffect(()=>{
  if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).catch(()=>{});
  const capture=(event:Event)=>{event.preventDefault();setInstallEvent(event as InstallPromptEvent);};
  window.addEventListener("beforeinstallprompt",capture);
  return()=>window.removeEventListener("beforeinstallprompt",capture);
 },[]);
 async function install(){
  if(!installEvent)return;
  setInstalling(true);
  try{await installEvent.prompt();await installEvent.userChoice;setInstallEvent(null);}
  finally{setInstalling(false);}
 }
 return installEvent?<button type="button" className="pwa-install-button" onClick={install} disabled={installing}>{installing?"جارٍ التثبيت...":"تثبيت تطبيق مِرسال"}</button>:null;
}
