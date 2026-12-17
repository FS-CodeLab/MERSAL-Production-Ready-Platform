"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { portalForRoles, type AppRole } from "@/lib/roles";

export default function Home() {
  const router = useRouter();
  const [message, setMessage] = useState("جارٍ فتح بوابة مِرسال بأمان…");

  useEffect(() => {
    let active = true;
    async function routeUser() {
      // Supabase's default invite link can return to the Site URL with tokens in the URL fragment.
      // Preserve that fragment and hand it to the dedicated callback page before any login redirect.
      const hash = window.location.hash;
      if (/(^|&)type=(invite|recovery)(?:&|$)/.test(hash.replace(/^#/, ""))) {
        router.replace("/auth/callback" + hash);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;
      if (sessionError || !session) {
        router.replace("/login");
        return;
      }

      const { data, error } = await supabase.functions.invoke("mersal-api", { body: { action: "me" } });
      if (!active) return;
      if (error || data?.error || !Array.isArray(data?.data?.roles)) {
        setMessage("تعذر تحميل صلاحيات الحساب. حاول تسجيل الدخول مجددًا.");
        return;
      }
      router.replace(portalForRoles(data.data.roles as AppRole[]));
    }
    void routeUser();
    return () => { active = false; };
  }, [router]);

  return <main className="auth-page" dir="rtl"><section className="auth-card"><div className="auth-brand"><span className="brand-mark">م</span><h1>مِرسال</h1><p>{message}</p></div></section></main>;
}
