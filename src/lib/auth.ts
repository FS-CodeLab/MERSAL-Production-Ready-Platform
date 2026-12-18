import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/roles";
export type { AppRole } from "@/lib/roles";
export { portalForRoles } from "@/lib/roles";

export type SessionProfile = { id: string; full_name: string; phone: string | null; email: string | null };
export type SessionContext = { userId: string; profile: SessionProfile | null; roles: AppRole[]; employeePermissions: string[] };

export async function getSessionContext(): Promise<SessionContext | null> {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const [{ data: profile }, { data: roleRows, error: roleError }] = await Promise.all([
    supabase.from("profiles").select("id,full_name,phone,email").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id)
  ]);
  if (roleError) throw new Error("تعذر التحقق من صلاحيات الحساب. راجع سياسات RLS في Supabase.");
  const roles = (roleRows || []).map((r: { role: AppRole }) => r.role);
  let employeePermissions: string[] = [];
  if (roles.includes("employee") && !roles.includes("admin")) {
    const { data: grants, error: grantsError } = await supabase.from("employee_permission_grants")
      .select("permission_key").eq("user_id", user.id).eq("active", true);
    if (grantsError) throw new Error("تعذر تحميل صلاحيات الموظف.");
    employeePermissions = (grants || []).map((grant: { permission_key: string }) => grant.permission_key);
  }
  return {
    userId: user.id,
    profile: profile as SessionProfile | null,
    roles,
    employeePermissions
  };
}

export async function requireRoles(allowed: AppRole[]) {
  const session = await getSessionContext();
  if (!session) redirect(allowed.length===1&&allowed[0]==="citizen"?"/customer/login":allowed.includes("admin")?"/admin/login":"/portal/login");
  if (!session.roles.some(role => allowed.includes(role))) redirect("/unauthorized");
  return session;
}

