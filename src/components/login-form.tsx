"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { portalForRoles, type AppRole } from "@/lib/auth";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const supabase = createSupabaseBrowserClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) { setError(signInError.message); setBusy(false); return; }
    const { data, error: roleError } = await supabase.functions.invoke("mersal-api", { body: { action: "me" } });
    if (roleError || data?.error) { setError(data?.error || roleError?.message || "تعذر تحميل صلاحيات الحساب."); setBusy(false); return; }
    router.replace(portalForRoles((data?.roles || []) as AppRole[])); router.refresh();
  }
  return <form className="auth-form" onSubmit={submit}>
    <label>البريد الإلكتروني<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" /></label>
    <label>كلمة المرور<input type="password" autoComplete="current-password" required minLength={6} value={password} onChange={e=>setPassword(e.target.value)} placeholder="أدخل كلمة المرور" /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="btn btn-primary" disabled={busy}>{busy ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}</button>
  </form>;
}
