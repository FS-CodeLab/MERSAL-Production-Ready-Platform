"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
export function SignOutButton() {
 const [busy,setBusy]=useState(false); const router=useRouter();
 return <button className="icon-button" disabled={busy} title="تسجيل الخروج" onClick={async()=>{setBusy(true);await createSupabaseBrowserClient().auth.signOut();router.replace("/login");router.refresh();}}>
 <LogOut size={18}/><span>خروج</span></button>;
}
