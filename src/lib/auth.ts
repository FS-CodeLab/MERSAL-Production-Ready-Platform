import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
export async function requireRoles(allowed:string[]){
  const supabase=await createSupabaseServerClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/register");
  const {data:rows,error}=await supabase.from("user_roles").select("role").eq("user_id",user.id);
  if(error||!(rows||[]).some((row:any)=>allowed.includes(row.role))) redirect("/");
  return user;
}
