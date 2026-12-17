import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AppRole = "citizen" | "captain" | "business" | "employee" | "admin";
export type SessionProfile = { id: string; full_name: string; phone: string | null; email: string | null };
export type SessionContext = { userId: string; profile: SessionProfile | null; roles: AppRole[] };

export async function getSessionContext(): Promise<SessionContext | null> {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const [{ data: profile }, { data: roleRows, error: roleError }] = await Promise.all([
    supabase.from("profiles").select("id,full_name,phone,email").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id)
  ]);
  if (roleError) throw new Error("تعذر التحقق من صلاحيات الحساب. راجع سياسات RLS في Supabase.");
  return {
    userId: user.id,
    profile: profile as SessionProfile | null,
    roles: (roleRows || []).map((r: { role: AppRole }) => r.role)
  };
}

export async function requireRoles(allowed: AppRole[]) {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!session.roles.some(role => allowed.includes(role))) redirect("/unauthorized");
  return session;
}

export function portalForRoles(roles: AppRole[]) {
  if (roles.includes("admin") || roles.includes("employee")) return "/admin";
  if (roles.includes("captain") || roles.includes("business")) return "/portal";
  if (roles.includes("citizen")) return "/customer";
  return "/unauthorized";
}
