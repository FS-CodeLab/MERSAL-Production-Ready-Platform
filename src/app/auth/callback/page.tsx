"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const allowedTypes: EmailOtpType[] = ["invite", "signup", "magiclink", "recovery", "email_change", "email"];

export default function AuthCallbackPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    let active = true;
    async function prepare() {
      const supabase = createSupabaseBrowserClient();
      const params = new URLSearchParams(window.location.search);
      const tokenHash = params.get("token_hash");
      const rawType = params.get("type");

      if (tokenHash && rawType && allowedTypes.includes(rawType as EmailOtpType)) {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: rawType as EmailOtpType,
        });
        if (verifyError) {
          if (active) {
            setError("تعذر التحقق من رابط الدعوة. قد يكون الرابط منتهي الصلاحية أو سبق استخدامه. اطلب دعوة جديدة من الإدارة.");
            setReady(true);
          }
          return;
        }
      }

      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;
      if (sessionError || !data.session) {
        setError("لم يتم العثور على جلسة صالحة. افتح أحدث رابط دعوة وصلك عبر البريد، وتأكد أن وجهة الدعوة هي /auth/callback.");
      } else {
        setEmail(data.session.user.email || "");
        // Remove one-time credentials from the visible URL after the SDK has consumed them.
        window.history.replaceState(null, "", window.location.pathname);
      }
      setReady(true);
    }
    void prepare();
    return () => { active = false; };
  }, []);

  async function setInitialPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) {
      setError("يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.");
      return;
    }
    if (password !== confirmation) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }
    setBusy(true);
    setError("");
    const supabase = createSupabaseBrowserClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message || "تعذر حفظ كلمة المرور.");
      setBusy(false);
      return;
    }
    setBusy(false);
    router.replace("/auth/complete");
  }

  if (!ready) {
    return <main className="auth-page" dir="rtl"><section className="auth-card"><div className="auth-brand"><span className="brand-mark">م</span><h1>مِرسال</h1><p>جارٍ التحقق من رابط الدعوة بأمان…</p></div></section></main>;
  }

  return (
    <main className="auth-page" dir="rtl">
      <section className="auth-card">
        <div className="auth-brand"><span className="brand-mark">م</span><h1>تفعيل حساب الإدارة</h1><p>أنشئ كلمة مرورك الخاصة لإكمال التسجيل في مِرسال.</p></div>
        {error ? <p className="form-error" role="alert">{error}</p> : (
          <form className="auth-form" onSubmit={setInitialPassword}>
            <label>البريد الإلكتروني<input type="email" value={email} readOnly autoComplete="email" /></label>
            <label>كلمة المرور الجديدة<input type="password" value={password} onChange={event=>setPassword(event.target.value)} minLength={8} autoComplete="new-password" required /></label>
            <label>تأكيد كلمة المرور<input type="password" value={confirmation} onChange={event=>setConfirmation(event.target.value)} minLength={8} autoComplete="new-password" required /></label>
            <button className="btn btn-primary" disabled={busy}>{busy ? "جارٍ حفظ كلمة المرور…" : "حفظ كلمة المرور وإكمال التفعيل"}</button>
          </form>
        )}
        <div className="auth-foot">لن تُمنح صلاحيات الإدارة إلا بعد التحقق من الحساب واعتماد دور المدير في قاعدة البيانات.</div>
      </section>
    </main>
  );
}
